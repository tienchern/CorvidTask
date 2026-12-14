"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Clock,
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
import type { QuestRecord, QuestStatus } from "@/lib/types";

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
}: WishboardTabProps) {
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<QuestStatus | "all">("active");
  const [sourceFilter, setSourceFilter] = useState<"all" | "notion" | "native">("all");
  const [search, setSearch] = useState("");
  const [detailQuestId, setDetailQuestId] = useState<string | null>(null);
  const [sortModalOpen, setSortModalOpen] = useState(false);
  const [sortConfig, setSortConfig] = useState<WishboardSortConfig>(
    DEFAULT_WISHBOARD_SORT
  );

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("wishboard_sort_config_v1");
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WishboardSortConfig>;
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

  const customSortCount = useMemo(
    () => countCustomSortControls(sortConfig),
    [sortConfig]
  );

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

      {/* Filters */}
      <div className="silk-card rounded-md p-3.5">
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
                        <span className="inline-flex items-center gap-1 font-mono text-[#7ecad6]">
                          <ListChecks className="h-3 w-3" />
                          {completedSubtasks}/{subtasks.length}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/70">
                        <div
                          className="h-full bg-gradient-to-r from-[#c9384a] via-[#e45063] to-[#d9a648] transition-all duration-500"
                          style={{ width: `${bossPct}%` }}
                        />
                      </div>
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
