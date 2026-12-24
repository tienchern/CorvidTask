"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Filter,
  Flame,
  Link2,
  ListChecks,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Swords,
} from "lucide-react";
import { QuestDetailModal } from "@/components/QuestDetailModal";
import { WishboardSortModal } from "@/components/WishboardSortModal";
import {
  CardCornerFlourishes,
  FiligreeDivider,
  QuestSealBadge,
  RosaryIcon,
} from "@/components/SilksongOrnaments";
import { computeQuestRewards } from "@/lib/game/mechanics";
import { formatRecurrenceSummary } from "@/lib/game/recurrence";
import {
  countCustomSortControls,
  DEFAULT_WISHBOARD_SORT,
  filterAndSortQuests,
  SORT_FIELD_LABELS,
  type WishboardSortConfig,
} from "@/lib/wishboard-sort";
import { formatStartsInBadge } from "@/lib/working-window";
import type { QuestChecklistItem, QuestRecord, QuestStatus } from "@/lib/types";

interface WishboardTabProps {
  quests: QuestRecord[];
  busyId: string | null;
  syncBusy: boolean;
  hasNotionSources: boolean;
  latestSyncedAt: string | null;
  lastSyncSummary: {
    created: number;
    updated: number;
    deleted: number;
    synced_at: string;
  } | null;
  onSyncNotion: () => void;
  onNewQuest: () => void;
  onEditQuest: (quest: QuestRecord) => void;
  onCompleteQuest: (questId: string) => void;
  onFailQuest: (questId: string) => void;
  onReopenQuest: (questId: string) => void;
  onBindPomodoro: (quest: QuestRecord) => void;
  onLinkSubtask: (childId: string, bossId: string | null) => Promise<void>;
  onUpdateChecklist: (questId: string, checklist: QuestChecklistItem[]) => Promise<void>;
  onUpdateWorkingWindow: (
    questId: string,
    patch: { lead_days: number | null; start_at: string | null; pinned?: boolean }
  ) => Promise<void>;
}

function formatDueRelative(dueAt: string | null): {
  label: string;
  overdue: boolean;
} {
  if (!dueAt) return { label: "No Deadline", overdue: false };
  const dueMs = Date.parse(dueAt);
  if (Number.isNaN(dueMs)) return { label: "Unknown", overdue: false };
  const diffMs = dueMs - Date.now();
  const overdue = diffMs < 0;
  const absHours = Math.round(Math.abs(diffMs) / 3_600_000);
  if (absHours < 1) {
    const mins = Math.max(1, Math.round(Math.abs(diffMs) / 60_000));
    return {
      label: overdue ? `${mins}m overdue` : `in ${mins}m`,
      overdue,
    };
  }
  if (absHours < 48) {
    return {
      label: overdue ? `${absHours}h overdue` : `in ${absHours}h`,
      overdue,
    };
  }
  const days = Math.round(absHours / 24);
  return {
    label: overdue ? `${days}d overdue` : `in ${days}d`,
    overdue,
  };
}

export function WishboardTab({
  quests,
  busyId,
  syncBusy,
  hasNotionSources,
  latestSyncedAt,
  lastSyncSummary,
  onSyncNotion,
  onNewQuest,
  onEditQuest,
  onCompleteQuest,
  onFailQuest,
  onReopenQuest,
  onBindPomodoro,
  onLinkSubtask,
  onUpdateChecklist,
  onUpdateWorkingWindow,
}: WishboardTabProps) {
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<QuestStatus | "all">("active");
  const [sourceFilter, setSourceFilter] = useState<"all" | "notion" | "native">("all");
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [detailQuestId, setDetailQuestId] = useState<string | null>(null);
  const [sortModalOpen, setSortModalOpen] = useState(false);
  const [expandedBossIds, setExpandedBossIds] = useState<Record<string, boolean>>({});
  const [sortConfig, setSortConfig] = useState<WishboardSortConfig>({
    ...DEFAULT_WISHBOARD_SORT,
    dueWindow: "working",
    subtaskScope: "hide_subtasks",
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("wishboard_sort_config_v1");
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WishboardSortConfig>;
        if (parsed.dueWindow === "actionable") {
          parsed.dueWindow = "working";
        }
        setSortConfig((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const updateSortConfig = (next: WishboardSortConfig) => {
    setSortConfig(next);
    try {
      window.localStorage.setItem("wishboard_sort_config_v1", JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const resetSortConfig = () => {
    updateSortConfig(DEFAULT_WISHBOARD_SORT);
  };

  const questMap = useMemo(() => new Map(quests.map((q) => [q.id, q])), [quests]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const q of quests) {
      for (const tag of q.tags ?? []) {
        if (tag && tag.trim()) set.add(tag.trim());
      }
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" })
    );
  }, [quests]);

  const subtasksByBoss = useMemo(() => {
    const map = new Map<string, QuestRecord[]>();
    for (const q of quests) {
      if (q.status === "archived") continue;
      const pid = q.game_data?.parent_boss_id;
      if (typeof pid === "string" && pid) {
        const list = map.get(pid) ?? [];
        list.push(q);
        map.set(pid, list);
      }
    }
    return map;
  }, [quests]);

  const filtered = useMemo(
    () =>
      filterAndSortQuests(quests, {
        statusFilter,
        typeFilter,
        sourceFilter,
        search,
        sortConfig,
      }),
    [quests, statusFilter, typeFilter, sourceFilter, search, sortConfig]
  );

  const laterCount = useMemo(() => {
    if (
      sortConfig.dueWindow !== "working" &&
      sortConfig.dueWindow !== "actionable"
    ) {
      return 0;
    }
    const allCount = filterAndSortQuests(quests, {
      statusFilter,
      typeFilter,
      sourceFilter,
      search,
      sortConfig: { ...sortConfig, dueWindow: "all" },
    }).length;
    return Math.max(0, allCount - filtered.length);
  }, [quests, statusFilter, typeFilter, sourceFilter, search, sortConfig, filtered.length]);

  const customSortCount = useMemo(
    () => countCustomSortControls(sortConfig),
    [sortConfig]
  );

  const activeFilterLabels = useMemo(() => {
    const labels: string[] = [];
    if (typeFilter !== "all") {
      const map: Record<string, string> = {
        main: "Main",
        boss: "Boss Trial",
        daily: "Daily Rite",
        side: "Side Wish",
      };
      labels.push(map[typeFilter] ?? typeFilter);
    }
    if (statusFilter !== "active") {
      const map: Record<string, string> = {
        completed: "Fulfilled",
        failed: "Forsaken",
        all: "All Statuses",
      };
      labels.push(map[statusFilter] ?? statusFilter);
    }
    if (sourceFilter !== "all") {
      labels.push(sourceFilter === "notion" ? "Notion" : "Native");
    }
    if (search.trim()) {
      labels.push(`"${search.trim()}"`);
    }
    if (sortConfig.dueWindow !== "working" && sortConfig.dueWindow !== "actionable") {
      const map: Record<string, string> = {
        all: "All Horizons",
        overdue: "Overdue",
        today: "Today",
        week: "Next 7d",
        has_due: "Has Deadline",
        no_due: "No Deadline",
      };
      labels.push(map[sortConfig.dueWindow] ?? sortConfig.dueWindow);
    }
    if (sortConfig.subtaskScope !== "hide_subtasks") {
      labels.push(sortConfig.subtaskScope === "all" ? "Flat" : "Subtasks Only");
    }
    if (sortConfig.minDifficulty > 1) {
      labels.push(`${sortConfig.minDifficulty}★+`);
    }
    if (sortConfig.selectedTag.trim()) {
      labels.push(`#${sortConfig.selectedTag.trim()}`);
    }
    return labels;
  }, [typeFilter, statusFilter, sourceFilter, search, sortConfig]);

  const counts = useMemo(() => {
    const active = quests.filter((q) => q.status === "active");
    return {
      all: active.length,
      main: active.filter((q) => q.quest_type === "main").length,
      boss: active.filter((q) => q.quest_type === "boss").length,
      daily: active.filter((q) => q.quest_type === "daily").length,
      side: active.filter((q) => q.quest_type === "side").length,
    };
  }, [quests]);

  const detailQuest = detailQuestId ? questMap.get(detailQuestId) ?? null : null;

  return (
    <div className="space-y-5">
      {/* Header & CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[#ece6d8]">
            Wishboard
          </h1>
          <p className="text-xs text-[#9e9687]">
            Click any wish to view details, link subtasks, start focus, edit, or forfeit.
          </p>
          {(latestSyncedAt || lastSyncSummary) && (
            <p className="mt-1 font-mono text-[11px] text-[#7ecad6]/85">
              {latestSyncedAt
                ? `Notion synced: ${new Date(latestSyncedAt).toLocaleString()}`
                : ""}
              {lastSyncSummary
                ? ` · +${lastSyncSummary.created} created, ${lastSyncSummary.updated} updated, ${lastSyncSummary.deleted} deleted`
                : ""}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasNotionSources && (
            <button
              type="button"
              disabled={syncBusy}
              onClick={onSyncNotion}
              className="inline-flex items-center justify-center gap-1.5 rounded border border-[#7ecad6]/45 bg-[#7ecad6]/12 px-3.5 py-2.5 text-xs font-medium text-[#a6dee7] transition hover:bg-[#7ecad6]/22 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncBusy ? "animate-spin" : ""}`} />
              Notion Sync
            </button>
          )}
          <button
            type="button"
            onClick={onNewQuest}
            className="inline-flex items-center justify-center gap-2 rounded border border-[#e45063]/60 bg-[#c9384a] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#ece6d8] shadow-[0_0_20px_-6px_rgba(201,56,74,0.7)] transition hover:bg-[#d94457]"
          >
            <Plus className="h-4 w-4" />
            Inscribe Wish
          </button>
        </div>
      </div>

      {/* Collapsible Filters */}
      <div className="silk-card rounded-md">
        <button
          type="button"
          onClick={() => setFiltersOpen((prev) => !prev)}
          aria-expanded={filtersOpen}
          aria-controls="wishboard-filters-panel"
          className="flex w-full items-center justify-between gap-3 rounded-md px-3.5 py-2.5 text-left transition hover:bg-white/[0.02]"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#ece6d8]">
              <Filter
                className={`h-3.5 w-3.5 transition-colors ${
                  filtersOpen || activeFilterLabels.length > 0
                    ? "text-[#d9a648]"
                    : "text-[#9e9687]"
                }`}
              />
              <span>Filters</span>
            </span>

            {activeFilterLabels.length > 0 && (
              <span className="rounded-full bg-[#d9a648]/20 px-1.5 py-0.5 font-mono text-[10px] leading-none text-[#f2cb79]">
                {activeFilterLabels.length}
              </span>
            )}

            {!filtersOpen && activeFilterLabels.length > 0 && (
              <div className="hidden min-w-0 flex-wrap items-center gap-1 sm:flex">
                {activeFilterLabels.slice(0, 3).map((label) => (
                  <span
                    key={label}
                    className="max-w-[140px] truncate rounded-sm border border-[#dcd0b8]/12 bg-[#0b0d13]/70 px-1.5 py-0.5 font-mono text-[10px] text-[#9e9687]"
                  >
                    {label}
                  </span>
                ))}
                {activeFilterLabels.length > 3 && (
                  <span className="font-mono text-[10px] text-[#656058]">
                    +{activeFilterLabels.length - 3}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <span className="font-mono text-[11px] text-[#9e9687]">
              {filtered.length} {filtered.length === 1 ? "wish" : "wishes"}
              {laterCount > 0 ? ` · ${laterCount} later` : ""}
            </span>
            <ChevronDown
              className={`h-4 w-4 text-[#9e9687] transition-transform duration-200 ${
                filtersOpen ? "rotate-180 text-[#ece6d8]" : ""
              }`}
            />
          </div>
        </button>

        <div
          id="wishboard-filters-panel"
          aria-hidden={!filtersOpen}
          className={`grid transition-[grid-template-rows,opacity,visibility] duration-200 ease-out ${
            filtersOpen
              ? "visible grid-rows-[1fr] opacity-100"
              : "invisible grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="overflow-hidden">
            <div className="border-t border-[#dcd0b8]/10 px-3.5 pt-3 pb-3.5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "all", label: `All Active (${counts.all})` },
                    { id: "main", label: `Main (${counts.main})` },
                    { id: "boss", label: `Boss Trial (${counts.boss})` },
                    { id: "daily", label: `Daily Rite (${counts.daily})` },
                    { id: "side", label: `Side Wish (${counts.side})` },
                  ].map((tab) => {
                    const active = typeFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setTypeFilter(tab.id)}
                        className={`rounded-sm border px-2.5 py-1.5 text-xs font-medium transition ${
                          active
                            ? "border-[#c9384a]/70 bg-[#c9384a]/20 text-[#ece6d8]"
                            : "border-[#dcd0b8]/12 bg-[#0b0d13]/70 text-[#9e9687] hover:border-[#dcd0b8]/30 hover:text-[#ece6d8]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:w-48 sm:flex-none">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#656058]" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search wishes..."
                      className="w-full rounded border border-[#dcd0b8]/15 bg-[#0b0d13] py-1.5 pr-3 pl-8 text-xs text-[#ece6d8] placeholder-[#656058] focus:border-[#c9384a] focus:outline-none"
                    />
                  </div>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as QuestStatus | "all")}
                    className="rounded border border-[#dcd0b8]/15 bg-[#0b0d13] px-2.5 py-1.5 text-xs text-[#ece6d8] focus:border-[#c9384a] focus:outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="completed">Fulfilled</option>
                    <option value="failed">Forsaken</option>
                    <option value="all">All Statuses</option>
                  </select>

                  <select
                    value={sourceFilter}
                    onChange={(e) =>
                      setSourceFilter(e.target.value as "all" | "notion" | "native")
                    }
                    className="rounded border border-[#dcd0b8]/15 bg-[#0b0d13] px-2.5 py-1.5 text-xs text-[#ece6d8] focus:border-[#c9384a] focus:outline-none"
                  >
                    <option value="all">All Sources</option>
                    <option value="notion">Notion</option>
                    <option value="native">Native</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setSortModalOpen(true)}
                    title={`Sort by ${SORT_FIELD_LABELS[sortConfig.primaryField].label}`}
                    className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium transition ${
                      customSortCount > 0
                        ? "border-[#d9a648]/55 bg-[#d9a648]/15 text-[#f2cb79] hover:bg-[#d9a648]/25"
                        : "border-[#dcd0b8]/15 bg-[#0b0d13] text-[#ece6d8] hover:border-[#dcd0b8]/35"
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Sort</span>
                    {customSortCount > 0 && (
                      <span className="rounded-full bg-[#d9a648]/25 px-1.5 py-0.2 font-mono text-[10px] text-[#f2cb79]">
                        {customSortCount}
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* Quick Horizon & Subtask Scope Bar */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#dcd0b8]/10 pt-2.5 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-[#9e9687]">
                    Horizon:
                  </span>
                  {[
                    { id: "working" as const, label: "Working" },
                    { id: "today" as const, label: "Today" },
                    { id: "all" as const, label: "All" },
                  ].map((h) => {
                    const active =
                      sortConfig.dueWindow === h.id ||
                      (h.id === "working" && sortConfig.dueWindow === "actionable");
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => updateSortConfig({ ...sortConfig, dueWindow: h.id })}
                        className={`rounded-sm border px-2 py-0.5 font-mono transition ${
                          active
                            ? "border-[#7ecad6]/65 bg-[#7ecad6]/18 text-[#a6dee7]"
                            : "border-[#dcd0b8]/12 bg-[#0b0d13]/70 text-[#9e9687] hover:border-[#dcd0b8]/30 hover:text-[#ece6d8]"
                        }`}
                      >
                        {h.label}
                      </button>
                    );
                  })}
                  {laterCount > 0 && (
                    <span className="ml-1 font-mono text-[10px] text-[#656058]">
                      ({laterCount} later hidden)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#9e9687]">
                    Subtasks:
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSortConfig({
                        ...sortConfig,
                        subtaskScope:
                          sortConfig.subtaskScope === "hide_subtasks"
                            ? "all"
                            : "hide_subtasks",
                      })
                    }
                    className={`rounded-sm border px-2 py-0.5 font-mono transition ${
                      sortConfig.subtaskScope === "hide_subtasks"
                        ? "border-[#d9a648]/55 bg-[#d9a648]/15 text-[#f2cb79]"
                        : "border-[#dcd0b8]/15 bg-[#0b0d13]/70 text-[#9e9687] hover:text-[#ece6d8]"
                    }`}
                    title={
                      sortConfig.subtaskScope === "hide_subtasks"
                        ? "Linked subtasks are nested inside Boss cards — click to show separately"
                        : "Showing linked subtasks as separate cards — click to nest"
                    }
                  >
                    {sortConfig.subtaskScope === "hide_subtasks" ? "Nested" : "Flat"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <FiligreeDivider />

      {/* Clean Quest Cards Grid */}
      {filtered.length === 0 ? (
        <div className="silk-card rounded-md p-10 text-center">
          <Sparkles className="mx-auto mb-3 h-7 w-7 text-[#d9a648]/60" />
          <p className="font-display text-base text-[#ece6d8]">
            The Wishboard is quiet.
          </p>
          <p className="mt-1 text-xs text-[#9e9687]">
            Inscribe a new Wish or synchronize your Notion ledgers to populate quests.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {filtered.map((q) => {
            const reward = computeQuestRewards(q);
            const difficulty = Math.min(
              5,
              Math.max(1, Number(q.game_data?.difficulty ?? 2))
            );
            const due = formatDueRelative(q.due_at);
            const isBoss = q.quest_type === "boss";
            const bossHp = Number(q.game_data?.boss_hp ?? 0);
            const bossMaxHp = Number(q.game_data?.boss_max_hp ?? 100);
            const bossPct =
              bossMaxHp > 0 ? Math.max(0, Math.min(100, (bossHp / bossMaxHp) * 100)) : 0;
            const isBusy = busyId === q.id;

            const subtasks = isBoss ? subtasksByBoss.get(q.id) ?? [] : [];
            const completedSubtasks = subtasks.filter((s) => s.status === "completed").length;

            const parentBoss =
              typeof q.game_data?.parent_boss_id === "string"
                ? questMap.get(q.game_data.parent_boss_id) ?? null
                : null;

            const sessionsCount = Number(q.game_data?.pomodoro_sessions_completed ?? 0);
            const minutesLogged = Number(q.game_data?.pomodoro_minutes_logged ?? 0);
            const checklist = Array.isArray(q.game_data?.checklist)
              ? q.game_data.checklist
              : [];
            const checklistDone = checklist.filter((c) => c.done).length;
            const bossExpanded = Boolean(expandedBossIds[q.id]);
            const startsInLabel =
              sortConfig.dueWindow === "all" && q.status === "active"
                ? formatStartsInBadge(q)
                : null;

            return (
              <article
                key={q.id}
                onClick={() => setDetailQuestId(q.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setDetailQuestId(q.id);
                  }
                }}
                className={`silk-card silk-card-hover flex cursor-pointer flex-col justify-between rounded-md p-4 text-left ${
                  q.status === "completed"
                    ? "opacity-75"
                    : q.status === "failed"
                      ? "border-[#c9384a]/30 opacity-70"
                      : isBoss
                        ? "border-[#d9a648]/35"
                        : ""
                }`}
              >
                <CardCornerFlourishes />

                <div className="space-y-2.5">
                  {/* Top Row */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <QuestSealBadge questType={q.quest_type} />
                      <span
                        className={`rounded-sm border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                          q.source === "notion"
                            ? "border-[#dcd0b8]/25 bg-white/5 text-[#ece6d8]"
                            : "border-[#dcd0b8]/12 bg-transparent text-[#9e9687]"
                        }`}
                      >
                        {q.source}
                      </span>
                    </div>

                    <div className="flex items-center gap-1" title={`Difficulty ${difficulty}/5`}>
                      {[1, 2, 3, 4, 5].map((d) => (
                        <span
                          key={d}
                          className={`h-2 w-2 rotate-45 ${
                            d <= difficulty
                              ? isBoss
                                ? "bg-[#d9a648]"
                                : "bg-[#c9384a]"
                              : "bg-[#dcd0b8]/15"
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Title */}
                  <div>
                    <h3
                      className={`font-display text-base font-semibold leading-snug ${
                        q.status === "completed"
                          ? "text-[#9e9687] line-through"
                          : "text-[#ece6d8]"
                      }`}
                    >
                      {q.title}
                    </h3>
                    {parentBoss && (
                      <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#f2cb79]/90">
                        <Link2 className="h-3 w-3" />
                        {parentBoss.title}
                      </span>
                    )}
                  </div>

                  {/* Compact Boss Bar + Subtasks Counter */}
                  {isBoss && q.status === "active" && (
                    <div className="space-y-1.5 pt-0.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1 text-[#f2cb79]">
                          <Swords className="h-3 w-3" />
                          {bossHp}/{bossMaxHp} HP
                        </span>
                        {subtasks.length > 0 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedBossIds((prev) => ({
                                ...prev,
                                [q.id]: !prev[q.id],
                              }));
                            }}
                            className="inline-flex items-center gap-1 rounded border border-[#7ecad6]/30 bg-[#7ecad6]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#a6dee7] transition hover:bg-[#7ecad6]/20"
                          >
                            {bossExpanded ? (
                              <ChevronDown className="h-3 w-3" />
                            ) : (
                              <ChevronRight className="h-3 w-3" />
                            )}
                            <ListChecks className="h-3 w-3" />
                            {completedSubtasks}/{subtasks.length}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-mono text-[#7ecad6]">
                            <ListChecks className="h-3 w-3" />
                            0/0
                          </span>
                        )}
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/70">
                        <div
                          className="h-full bg-gradient-to-r from-[#c9384a] via-[#e45063] to-[#d9a648] transition-all duration-500"
                          style={{ width: `${bossPct}%` }}
                        />
                      </div>

                      {bossExpanded && subtasks.length > 0 && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2 space-y-1 rounded border border-[#dcd0b8]/12 bg-[#0b0d13]/85 p-2"
                        >
                          {subtasks.map((sub) => (
                            <div
                              key={sub.id}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              <button
                                type="button"
                                onClick={() => setDetailQuestId(sub.id)}
                                className={`min-w-0 flex-1 truncate text-left hover:text-[#7ecad6] ${
                                  sub.status === "completed"
                                    ? "text-[#9e9687] line-through"
                                    : "text-[#ece6d8]"
                                }`}
                              >
                                {sub.title}
                              </button>
                              {sub.status === "active" && (
                                <button
                                  type="button"
                                  disabled={busyId === sub.id}
                                  onClick={() => onCompleteQuest(sub.id)}
                                  className="rounded border border-[#4da87b]/45 bg-[#4da87b]/15 p-0.5 text-[#82d9ad] hover:bg-[#4da87b]/30"
                                  title="Fulfill subtask"
                                >
                                  <Check className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Inline Checklist Preview (lightweight steps inside one quest) */}
                  {checklist.length > 0 && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="space-y-1 rounded border border-[#dcd0b8]/12 bg-[#0b0d13]/75 p-2"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#7ecad6]">
                        <span>Steps</span>
                        <span>
                          {checklistDone}/{checklist.length}
                        </span>
                      </div>
                      {checklist.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            const next = checklist.map((c) =>
                              c.id === item.id ? { ...c, done: !c.done } : c
                            );
                            void onUpdateChecklist(q.id, next);
                          }}
                          className="flex w-full items-center gap-2 text-left text-[11px]"
                        >
                          <span
                            className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border ${
                              item.done
                                ? "border-[#4da87b]/70 bg-[#4da87b]/25 text-[#82d9ad]"
                                : "border-[#dcd0b8]/25 bg-black/30"
                            }`}
                          >
                            {item.done && <Check className="h-2.5 w-2.5" />}
                          </span>
                          <span
                            className={`truncate ${
                              item.done
                                ? "text-[#9e9687] line-through"
                                : "text-[#ece6d8]"
                            }`}
                          >
                            {item.text}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Compact Meta Line */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {q.quest_type === "daily" && (
                      <span className="inline-flex items-center gap-1 font-mono text-[#7ecad6]/90">
                        <Repeat className="h-3 w-3" />
                        {formatRecurrenceSummary(q.game_data?.recurrence, true)}
                      </span>
                    )}
                    {q.due_at && (
                      <span
                        className={`inline-flex items-center gap-1 font-mono ${
                          due.overdue && q.status === "active"
                            ? "text-[#e45063]"
                            : "text-[#9e9687]"
                        }`}
                      >
                        <Clock className="h-3 w-3" />
                        {due.label}
                      </span>
                    )}
                    {startsInLabel && (
                      <span className="rounded border border-[#7ecad6]/30 bg-[#7ecad6]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#a6dee7]">
                        {startsInLabel}
                      </span>
                    )}
                    {sessionsCount > 0 && (
                      <span className="inline-flex items-center gap-1 font-mono text-[#7ecad6]">
                        <Flame className="h-3 w-3" />
                        {sessionsCount} · {minutesLogged}m
                      </span>
                    )}
                    {(q.tags ?? []).slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-[#dcd0b8]/12 bg-[#0b0d13]/70 px-1.5 py-0.5 text-[10px] text-[#9e9687]"
                      >
                        #{tag}
                      </span>
                    ))}
                    {(q.tags ?? []).length > 3 && (
                      <span className="text-[10px] text-[#656058]">
                        +{q.tags.length - 3}
                      </span>
                    )}
                  </div>
                </div>

                {/* Minimal Card Footer */}
                <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[#dcd0b8]/10 pt-2.5">
                  <div className="flex items-center gap-2.5 font-mono text-[11px]">
                    <span className="text-[#7ecad6]">+{reward.xp} XP</span>
                    <span className="inline-flex items-center gap-1 text-[#d9a648]">
                      <RosaryIcon className="h-3.5 w-3.5" />
                      {reward.rosaries}
                    </span>
                  </div>

                  {q.status === "active" ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCompleteQuest(q.id);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-[#4da87b]/55 bg-[#4da87b]/20 px-2.5 py-1 text-[11px] font-semibold text-[#82d9ad] transition hover:bg-[#4da87b]/30 disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Fulfill
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={(e) => {
                        e.stopPropagation();
                        onReopenQuest(q.id);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-[#dcd0b8]/20 px-2.5 py-1 text-[11px] text-[#9e9687] transition hover:border-[#dcd0b8]/40 hover:text-[#ece6d8]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reopen
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {laterCount > 0 && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => updateSortConfig({ ...sortConfig, dueWindow: "all" })}
            className="rounded border border-[#dcd0b8]/18 bg-[#11131a] px-3.5 py-1.5 font-mono text-[11px] text-[#9e9687] transition hover:border-[#7ecad6]/45 hover:text-[#a6dee7]"
          >
            Show {laterCount} upcoming (outside working window)
          </button>
        </div>
      )}

      {/* Task Detail Popup Modal */}
      <QuestDetailModal
        quest={detailQuest}
        allQuests={quests}
        busyId={busyId}
        onClose={() => setDetailQuestId(null)}
        onSelectQuest={(id) => setDetailQuestId(id)}
        onEdit={onEditQuest}
        onStartFocus={onBindPomodoro}
        onComplete={onCompleteQuest}
        onFail={onFailQuest}
        onReopen={onReopenQuest}
        onLinkSubtask={onLinkSubtask}
        onUpdateChecklist={onUpdateChecklist}
        onUpdateWorkingWindow={onUpdateWorkingWindow}
      />

      {/* Granular Sorting & Filters Popup Modal */}
      <WishboardSortModal
        open={sortModalOpen}
        config={sortConfig}
        availableTags={availableTags}
        matchCount={filtered.length}
        onChange={updateSortConfig}
        onReset={resetSortConfig}
        onClose={() => setSortModalOpen(false)}
      />
    </div>
  );
}
