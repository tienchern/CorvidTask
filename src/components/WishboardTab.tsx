"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  ExternalLink,
  Flame,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Skull,
  Sparkles,
  Swords,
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
}: WishboardTabProps) {
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<QuestStatus | "all">("active");
  const [sourceFilter, setSourceFilter] = useState<"all" | "notion" | "native">("all");
  const [search, setSearch] = useState("");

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

            return (
              <article
                key={q.id}
                className={`silk-card silk-card-hover flex flex-col justify-between rounded-md p-4 ${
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
                  </div>

                  {/* Boss HP Bar */}
                  {isBoss && q.status === "active" && (
                    <div className="rounded border border-[#d9a648]/25 bg-[#0b0d13]/80 p-2.5">
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="flex items-center gap-1 font-medium uppercase tracking-wider text-[#f2cb79]">
                          <Swords className="h-3.5 w-3.5" />
                          Boss Resolve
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
                        Complete Loom Pomodoros bound to this trial to reduce its HP.
                      </p>
                    </div>
                  )}

                  {/* Tags & Due */}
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
                    {(q.game_data?.pomodoro_sessions_completed ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1 font-mono text-[#7ecad6]">
                        <Flame className="h-3 w-3" />
                        {q.game_data.pomodoro_sessions_completed} focus
                      </span>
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
