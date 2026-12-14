"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flame,
  History,
  Link2,
  ListChecks,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Skull,
  Sparkles,
  Swords,
  Unlink,
} from "lucide-react";
import {
  CardCornerFlourishes,
  FiligreeDivider,
  QuestSealBadge,
  RosaryIcon,
} from "@/components/SilksongOrnaments";
import { computeQuestRewards } from "@/lib/game/mechanics";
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

  const [expandedSubtasksFor, setExpandedSubtasksFor] = useState<Record<string, boolean>>({});
  const [expandedWorkLogFor, setExpandedWorkLogFor] = useState<Record<string, boolean>>({});
  const [highlightedQuestId, setHighlightedQuestId] = useState<string | null>(null);

  const questMap = useMemo(() => new Map(quests.map((q) => [q.id, q])), [quests]);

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

  const linkableTasks = useMemo(
    () =>
      quests.filter(
        (q) =>
          q.status === "active" &&
          q.quest_type !== "boss" &&
          (q.quest_type === "main" || q.quest_type === "side")
      ),
    [quests]
  );

  const filtered = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    return quests.filter((q) => {
      if (statusFilter !== "all" && q.status !== statusFilter) return false;
      if (typeFilter !== "all" && q.quest_type !== typeFilter) return false;
      if (sourceFilter !== "all" && q.source !== sourceFilter) return false;
      if (qLower) {
        const hay = `${q.title} ${q.description ?? ""} ${(q.tags ?? []).join(" ")}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });
  }, [quests, statusFilter, typeFilter, sourceFilter, search]);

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

  const jumpToQuest = (targetId: string) => {
    const target = questMap.get(targetId);
    if (!target) return;
    setSearch("");
    setSourceFilter("all");
    setTypeFilter("all");
    if (statusFilter !== "all" && statusFilter !== target.status) {
      setStatusFilter("all");
    }
    setHighlightedQuestId(targetId);
    setTimeout(() => {
      const el = document.getElementById(`quest-card-${targetId}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
    setTimeout(() => {
      setHighlightedQuestId((prev) => (prev === targetId ? null : prev));
    }, 2800);
  };

  return (
    <div className="space-y-5">
      {/* Header & CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[#ece6d8]">
            Wishboard
          </h1>
          <p className="text-xs text-[#9e9687]">
            Bind focus to clear Boss Trials, uphold Daily Rites, and fulfill Wishes.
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
          </div>
        </div>
      </div>

      <FiligreeDivider />

      {/* Quest Cards Grid */}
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
            const bossCycles = Number(q.game_data?.boss_cycles_completed ?? 0);
            const bossPct =
              bossMaxHp > 0 ? Math.max(0, Math.min(100, (bossHp / bossMaxHp) * 100)) : 0;
            const isBusy = busyId === q.id;
            const notionUrl =
              typeof q.game_data?.notion_url === "string"
                ? q.game_data.notion_url
                : null;
            const pushErr =
              typeof q.game_data?.last_notion_push_error === "string"
                ? q.game_data.last_notion_push_error
                : null;

            const subtasks = isBoss ? subtasksByBoss.get(q.id) ?? [] : [];
            const completedSubtasks = subtasks.filter((s) => s.status === "completed").length;
            const subtasksExpanded = Boolean(expandedSubtasksFor[q.id]);

            const parentBoss =
              typeof q.game_data?.parent_boss_id === "string"
                ? questMap.get(q.game_data.parent_boss_id) ?? null
                : null;

            const sessionsCount = Number(q.game_data?.pomodoro_sessions_completed ?? 0);
            const minutesLogged = Number(q.game_data?.pomodoro_minutes_logged ?? 0);
            const workLog = Array.isArray(q.game_data?.work_log) ? q.game_data.work_log : [];
            const workLogExpanded = Boolean(expandedWorkLogFor[q.id]);
            const isHighlighted = highlightedQuestId === q.id;

            return (
              <article
                id={`quest-card-${q.id}`}
                key={q.id}
                className={`silk-card silk-card-hover flex flex-col justify-between rounded-md p-4 transition-all ${
                  isHighlighted
                    ? "ring-2 ring-[#7ecad6] shadow-[0_0_24px_-4px_rgba(126,202,214,0.55)]"
                    : ""
                } ${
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
                  {/* Top Meta Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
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
                      {notionUrl && (
                        <a
                          href={notionUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#9e9687] transition hover:text-[#ece6d8]"
                          title="Open in Notion"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>

                    {/* Difficulty Diamonds */}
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

                  {/* Title & Description */}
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
                    {q.description && (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#9e9687]">
                        {q.description}
                      </p>
                    )}
                    {parentBoss && (
                      <button
                        type="button"
                        onClick={() => jumpToQuest(parentBoss.id)}
                        className="mt-1.5 inline-flex items-center gap-1 rounded border border-[#d9a648]/30 bg-[#d9a648]/10 px-2 py-0.5 text-[11px] text-[#f2cb79] transition hover:bg-[#d9a648]/20"
                      >
                        <Link2 className="h-3 w-3" />
                        Subtask of: {parentBoss.title}
                      </button>
                    )}
                  </div>

                  {/* Boss HP Bar & Linked Subtasks */}
                  {isBoss && (
                    <div className="space-y-2">
                      {q.status === "active" && (
                        <div className="rounded border border-[#d9a648]/25 bg-[#0b0d13]/80 p-2.5">
                          <div className="mb-1 flex items-center justify-between text-[11px]">
                            <span className="flex items-center gap-1.5 font-medium uppercase tracking-wider text-[#f2cb79]">
                              <Swords className="h-3.5 w-3.5" />
                              Boss HP
                              {bossCycles > 0 && (
                                <span className="rounded bg-[#d9a648]/20 px-1.5 py-0.2 font-mono text-[10px]">
                                  Cycle {bossCycles + 1}
                                </span>
                              )}
                            </span>
                            <span className="font-mono text-[#ece6d8]">
                              {bossHp} / {bossMaxHp} HP
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-black/70">
                            <div
                              className="h-full bg-gradient-to-r from-[#c9384a] via-[#e45063] to-[#d9a648] transition-all duration-500"
                              style={{ width: `${bossPct}%` }}
                            />
                          </div>
                          <p className="mt-1 text-[10px] text-[#9e9687]">
                            Loom focus chips HP; reaching 0 HP awards a cycle bonus and resets the bar.
                          </p>
                        </div>
                      )}

                      {/* Subtasks 3/5 Toggle Pill */}
                      <div className="rounded border border-[#dcd0b8]/14 bg-[#0b0d13]/75">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSubtasksFor((prev) => ({
                              ...prev,
                              [q.id]: !prev[q.id],
                            }))
                          }
                          className="flex w-full items-center justify-between px-3 py-2 text-xs transition hover:bg-white/[0.03]"
                        >
                          <span className="flex items-center gap-1.5 font-medium text-[#ece6d8]">
                            <ListChecks className="h-3.5 w-3.5 text-[#7ecad6]" />
                            Subtasks
                          </span>
                          <span className="flex items-center gap-2 font-mono text-xs text-[#7ecad6]">
                            <span>
                              {completedSubtasks}/{subtasks.length}
                            </span>
                            {subtasksExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5 text-[#9e9687]" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5 text-[#9e9687]" />
                            )}
                          </span>
                        </button>

                        {subtasksExpanded && (
                          <div className="space-y-2 border-t border-[#dcd0b8]/10 p-2.5">
                            {subtasks.length === 0 ? (
                              <p className="text-[11px] text-[#9e9687]">
                                No linked subtasks yet. Link existing Main or Side wishes below.
                              </p>
                            ) : (
                              <div className="space-y-1.5">
                                {subtasks.map((sub) => (
                                  <div
                                    key={sub.id}
                                    className="flex items-center justify-between gap-2 rounded border border-[#dcd0b8]/10 bg-[#11131a] px-2.5 py-1.5 text-xs"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => jumpToQuest(sub.id)}
                                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left transition hover:text-[#7ecad6]"
                                      title="Jump to subtask on Wishboard"
                                    >
                                      <span
                                        className={`h-2 w-2 shrink-0 rotate-45 ${
                                          sub.status === "completed"
                                            ? "bg-[#4da87b]"
                                            : sub.status === "failed"
                                              ? "bg-[#c9384a]"
                                              : "bg-[#7ecad6]"
                                        }`}
                                      />
                                      <span
                                        className={`truncate ${
                                          sub.status === "completed"
                                            ? "text-[#9e9687] line-through"
                                            : "text-[#ece6d8]"
                                        }`}
                                      >
                                        {sub.title}
                                      </span>
                                      <ArrowUpRight className="h-3 w-3 shrink-0 text-[#9e9687]" />
                                    </button>

                                    <div className="flex shrink-0 items-center gap-1">
                                      {sub.status === "active" && (
                                        <button
                                          type="button"
                                          disabled={busyId === sub.id}
                                          onClick={() => onCompleteQuest(sub.id)}
                                          className="rounded border border-[#4da87b]/45 bg-[#4da87b]/15 p-1 text-[#82d9ad] hover:bg-[#4da87b]/30"
                                          title="Fulfill subtask"
                                        >
                                          <Check className="h-3 w-3" />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={busyId === sub.id}
                                        onClick={() => void onLinkSubtask(sub.id, null)}
                                        className="rounded border border-[#dcd0b8]/15 p-1 text-[#9e9687] hover:border-[#c9384a]/50 hover:text-[#e45063]"
                                        title="Unlink subtask"
                                      >
                                        <Unlink className="h-3 w-3" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Link existing Main/Side task selector */}
                            {linkableTasks.some(
                              (t) => t.game_data?.parent_boss_id !== q.id
                            ) && (
                              <select
                                value=""
                                onChange={(e) => {
                                  if (e.target.value) {
                                    void onLinkSubtask(e.target.value, q.id);
                                  }
                                }}
                                className="w-full rounded border border-[#dcd0b8]/15 bg-[#11131a] px-2.5 py-1.5 text-[11px] text-[#9e9687] focus:border-[#7ecad6] focus:outline-none"
                              >
                                <option value="">+ Link a Main or Side Wish...</option>
                                {linkableTasks
                                  .filter((t) => t.game_data?.parent_boss_id !== q.id)
                                  .map((t) => (
                                    <option key={t.id} value={t.id}>
                                      [{t.quest_type.toUpperCase()}] {t.title}
                                    </option>
                                  ))}
                              </select>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Tags, Due, & Focus Work Log Pill */}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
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
                    {(sessionsCount > 0 || workLog.length > 0) && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedWorkLogFor((prev) => ({
                            ...prev,
                            [q.id]: !prev[q.id],
                          }))
                        }
                        className="inline-flex items-center gap-1 rounded border border-[#7ecad6]/30 bg-[#7ecad6]/10 px-1.5 py-0.5 font-mono text-[#7ecad6] transition hover:bg-[#7ecad6]/20"
                        title="Toggle Loom work log"
                      >
                        <History className="h-3 w-3" />
                        {sessionsCount} focus{minutesLogged > 0 ? ` · ${minutesLogged}m` : ""}
                      </button>
                    )}
                    {(q.tags ?? []).map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-[#dcd0b8]/12 bg-[#0b0d13]/70 px-1.5 py-0.5 text-[10px] text-[#9e9687]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>

                  {/* Expandable Loom Work Log */}
                  {workLogExpanded && (
                    <div className="rounded border border-[#7ecad6]/25 bg-[#0b0d13]/85 p-2.5">
                      <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[#a6dee7]">
                        <span className="flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5" />
                          Work Log ({minutesLogged}m total)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedWorkLogFor((prev) => ({ ...prev, [q.id]: false }))
                          }
                          className="text-[10px] text-[#9e9687] hover:text-[#ece6d8]"
                        >
                          Hide
                        </button>
                      </div>
                      {workLog.length === 0 ? (
                        <p className="text-[11px] text-[#9e9687]">
                          {sessionsCount} session(s) logged ({minutesLogged}m). Future Loom sessions will list timestamps here.
                        </p>
                      ) : (
                        <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                          {workLog.map((entry) => (
                            <div
                              key={entry.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#dcd0b8]/10 bg-[#11131a] px-2 py-1 font-mono text-[10px]"
                            >
                              <span className="text-[#ece6d8]">
                                {entry.duration_minutes}m focus
                                {entry.boss_damage ? ` · -${entry.boss_damage} HP` : ""}
                                {entry.boss_cycle_broken ? " · Cycle Break!" : ""}
                              </span>
                              <span className="text-[#9e9687]">
                                {new Date(entry.completed_at).toLocaleString([], {
                                  month: "short",
                                  day: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {pushErr && (
                    <div className="flex items-center gap-1.5 rounded border border-[#d9a648]/30 bg-[#d9a648]/10 px-2 py-1 text-[11px] text-[#f2cb79]">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Notion push pending: {pushErr}</span>
                    </div>
                  )}
                </div>

                {/* Footer: Rewards & Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#dcd0b8]/10 pt-3">
                  <div className="flex items-center gap-2.5 font-mono text-[11px]">
                    <span className="text-[#7ecad6]">+{reward.xp} XP</span>
                    <span className="inline-flex items-center gap-1 text-[#d9a648]">
                      <RosaryIcon className="h-3.5 w-3.5" />
                      {reward.rosaries}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {q.status === "active" ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onBindPomodoro(q)}
                          className="inline-flex items-center gap-1 rounded border border-[#7ecad6]/35 bg-[#7ecad6]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#a6dee7] transition hover:bg-[#7ecad6]/20"
                          title="Bind Loom Pomodoro to this Wish"
                        >
                          <Flame className="h-3.5 w-3.5" />
                          Focus
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onEditQuest(q)}
                          className="rounded border border-[#dcd0b8]/15 p-1.5 text-[#9e9687] transition hover:border-[#dcd0b8]/35 hover:text-[#ece6d8]"
                          title="Edit Wish"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onFailQuest(q.id)}
                          className="rounded border border-[#dcd0b8]/15 p-1.5 text-[#9e9687] transition hover:border-[#c9384a]/60 hover:text-[#e45063]"
                          title="Forsake Wish (Lose Vitality)"
                        >
                          <Skull className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onCompleteQuest(q.id)}
                          className="inline-flex items-center gap-1 rounded border border-[#4da87b]/55 bg-[#4da87b]/20 px-2.5 py-1.5 text-[11px] font-semibold text-[#82d9ad] transition hover:bg-[#4da87b]/30 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Fulfill
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onReopenQuest(q.id)}
                        className="inline-flex items-center gap-1 rounded border border-[#dcd0b8]/20 px-2.5 py-1.5 text-[11px] text-[#9e9687] transition hover:border-[#dcd0b8]/40 hover:text-[#ece6d8]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reopen
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
