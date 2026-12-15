"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Clock,
  ExternalLink,
  Flame,
  History,
  Link2,
  ListChecks,
  Pencil,
  Repeat,
  RotateCcw,
  Skull,
  Swords,
  Unlink,
  X,
} from "lucide-react";
import {
  CardCornerFlourishes,
  FiligreeDivider,
  QuestSealBadge,
  RosaryIcon,
} from "@/components/SilksongOrnaments";
import { WorkingWindowEditor } from "@/components/WorkingWindowEditor";
import { computeQuestRewards } from "@/lib/game/mechanics";
import { formatRecurrenceSummary } from "@/lib/game/recurrence";
import {
  formatQuestOptionLabel,
  getQuestAffiliation,
} from "@/lib/quest-labels";
import type { QuestChecklistItem, QuestRecord } from "@/lib/types";

interface QuestDetailModalProps {
  quest: QuestRecord | null;
  allQuests: QuestRecord[];
  busyId: string | null;
  onClose: () => void;
  onSelectQuest: (questId: string) => void;
  onEdit: (quest: QuestRecord) => void;
  onStartFocus: (quest: QuestRecord) => void;
  onComplete: (questId: string) => Promise<void> | void;
  onFail: (questId: string) => Promise<void> | void;
  onReopen: (questId: string) => Promise<void> | void;
  onLinkSubtask: (childId: string, bossId: string | null) => Promise<void>;
  onUpdateChecklist: (questId: string, checklist: QuestChecklistItem[]) => Promise<void> | void;
  onUpdateWorkingWindow: (
    questId: string,
    patch: { lead_days: number | null; start_at: string | null; pinned?: boolean }
  ) => Promise<void> | void;
}

export function QuestDetailModal({
  quest,
  allQuests,
  busyId,
  onClose,
  onSelectQuest,
  onEdit,
  onStartFocus,
  onComplete,
  onFail,
  onReopen,
  onLinkSubtask,
  onUpdateChecklist,
  onUpdateWorkingWindow,
}: QuestDetailModalProps) {
  const [confirmForfeit, setConfirmForfeit] = useState(false);
  const [newStepText, setNewStepText] = useState("");

  useEffect(() => {
    setConfirmForfeit(false);
    setNewStepText("");
  }, [quest?.id]);

  if (!quest) return null;

  const isBusy = busyId === quest.id;
  const isBoss = quest.quest_type === "boss";
  const reward = computeQuestRewards(quest);
  const difficulty = Math.min(
    5,
    Math.max(1, Number(quest.game_data?.difficulty ?? 2))
  );
  const bossHp = Number(quest.game_data?.boss_hp ?? 0);
  const bossMaxHp = Number(quest.game_data?.boss_max_hp ?? 100);
  const bossCycles = Number(quest.game_data?.boss_cycles_completed ?? 0);
  const bossPct =
    bossMaxHp > 0 ? Math.max(0, Math.min(100, (bossHp / bossMaxHp) * 100)) : 0;

  const notionUrl =
    typeof quest.game_data?.notion_url === "string"
      ? quest.game_data.notion_url
      : null;
  const pushErr =
    typeof quest.game_data?.last_notion_push_error === "string"
      ? quest.game_data.last_notion_push_error
      : null;

  const parentBoss =
    typeof quest.game_data?.parent_boss_id === "string"
      ? allQuests.find((q) => q.id === quest.game_data.parent_boss_id) ?? null
      : null;

  const subtasks = isBoss
    ? allQuests.filter(
        (q) => q.status !== "archived" && q.game_data?.parent_boss_id === quest.id
      )
    : [];
  const completedSubtasks = subtasks.filter((s) => s.status === "completed").length;

  const linkableTasks = isBoss
    ? allQuests.filter(
        (q) =>
          q.status === "active" &&
          (q.quest_type === "main" || q.quest_type === "side") &&
          q.game_data?.parent_boss_id !== quest.id
      )
    : [];

  const sessionsCount = Number(quest.game_data?.pomodoro_sessions_completed ?? 0);
  const minutesLogged = Number(quest.game_data?.pomodoro_minutes_logged ?? 0);
  const workLog = Array.isArray(quest.game_data?.work_log)
    ? quest.game_data.work_log
    : [];

  const forfeitDamage =
    quest.quest_type === "main" || quest.quest_type === "boss" ? 2 : 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="silk-card relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-md p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <CardCornerFlourishes />

        {/* Header Meta & Close */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <QuestSealBadge questType={quest.quest_type} />
            <span
              className={`rounded-sm border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                quest.source === "notion"
                  ? "border-[#dcd0b8]/25 bg-white/5 text-[#ece6d8]"
                  : "border-[#dcd0b8]/12 bg-transparent text-[#9e9687]"
              }`}
            >
              {quest.source}
            </span>
            <span className="rounded-sm border border-[#dcd0b8]/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#9e9687]">
              {quest.status}
            </span>
            {notionUrl && (
              <a
                href={notionUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-[#7ecad6] transition hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Notion
              </a>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#9e9687] transition hover:bg-white/5 hover:text-[#ece6d8]"
            aria-label="Close detail modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Title & Difficulty */}
        <div className="mt-3">
          <h2
            className={`font-display text-xl font-bold leading-snug ${
              quest.status === "completed"
                ? "text-[#9e9687] line-through"
                : "text-[#ece6d8]"
            }`}
          >
            {quest.title}
          </h2>

          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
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
            {quest.due_at && (
              <span className="inline-flex items-center gap-1 font-mono text-[#9e9687]">
                <Clock className="h-3.5 w-3.5" />
                Due: {new Date(quest.due_at).toLocaleString()}
              </span>
            )}
          </div>

          {parentBoss && (
            <button
              type="button"
              onClick={() => onSelectQuest(parentBoss.id)}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded border border-[#d9a648]/35 bg-[#d9a648]/10 px-2.5 py-1 text-xs text-[#f2cb79] transition hover:bg-[#d9a648]/20"
            >
              <Link2 className="h-3.5 w-3.5" />
              Subtask of: {formatQuestOptionLabel(parentBoss, { includeType: false })}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <FiligreeDivider className="my-4" />

        {/* Body Details */}
        <div className="space-y-4">
          {quest.description && (
            <div>
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#9e9687]">
                Details / Lore
              </div>
              <p className="whitespace-pre-wrap rounded border border-[#dcd0b8]/10 bg-[#0b0d13]/70 p-3 text-xs leading-relaxed text-[#ece6d8]/90">
                {quest.description}
              </p>
            </div>
          )}

          {/* Rewards & Tags */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#dcd0b8]/12 bg-[#0b0d13]/70 px-3 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-3 font-mono">
              <span className="text-[#7ecad6]">+{reward.xp} XP</span>
              <span className="inline-flex items-center gap-1 text-[#d9a648]">
                <RosaryIcon className="h-3.5 w-3.5" />+{reward.rosaries}
              </span>
              <span className="inline-flex items-center gap-1 text-[#ece6d8]">
                <Flame className="h-3.5 w-3.5 text-[#e45063]" />+{reward.silk} Silk
              </span>
            </div>

            {(quest.tags ?? []).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {quest.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded border border-[#dcd0b8]/15 bg-[#11131a] px-2 py-0.5 text-[10px] text-[#9e9687]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Daily Recurrence Schedule */}
          {quest.quest_type === "daily" && (
            <div className="rounded border border-[#7ecad6]/25 bg-[#0b0d13]/75 px-3 py-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#7ecad6]">
                  <Repeat className="h-3.5 w-3.5" />
                  {formatRecurrenceSummary(quest.game_data?.recurrence)}
                </span>
                {quest.game_data?.recurrence?.timezone && (
                  <span className="font-mono text-[10px] text-[#9e9687]">
                    {quest.game_data.recurrence.timezone}
                  </span>
                )}
              </div>
              {quest.status === "completed" && quest.game_data?.next_recurrence_at && (
                <p className="mt-1 font-mono text-[11px] text-[#9e9687]">
                  Next reset: {new Date(quest.game_data.next_recurrence_at).toLocaleString()}
                </p>
              )}
            </div>
          )}

          {/* Working Window Controls */}
          {quest.quest_type !== "daily" && (
            <WorkingWindowEditor
              questType={quest.quest_type}
              difficulty={difficulty}
              dueAt={quest.due_at}
              leadDays={
                typeof quest.game_data?.lead_days === "number"
                  ? quest.game_data.lead_days
                  : null
              }
              startAt={
                typeof quest.game_data?.start_at === "string"
                  ? quest.game_data.start_at
                  : null
              }
              pinned={Boolean(quest.game_data?.pinned)}
              compact
              onChange={(next) => {
                void onUpdateWorkingWindow(quest.id, next);
              }}
            />
          )}

          {/* Inline Checklist (lightweight steps inside one quest) */}
          {(() => {
            const checklist = Array.isArray(quest.game_data?.checklist)
              ? quest.game_data.checklist
              : [];
            const doneCount = checklist.filter((c) => c.done).length;
            const handleAddStep = (e: React.FormEvent) => {
              e.preventDefault();
              const text = newStepText.trim();
              if (!text) return;
              const next: QuestChecklistItem[] = [
                ...checklist,
                {
                  id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  text,
                  done: false,
                },
              ];
              setNewStepText("");
              void onUpdateChecklist(quest.id, next);
            };
            return (
              <div className="rounded border border-[#dcd0b8]/15 bg-[#0b0d13]/80 p-3">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-[#ece6d8]">
                    <ListChecks className="h-3.5 w-3.5 text-[#7ecad6]" />
                    Checklist
                  </span>
                  {checklist.length > 0 && (
                    <span className="font-mono text-[#7ecad6]">
                      {doneCount}/{checklist.length}
                    </span>
                  )}
                </div>

                {checklist.length > 0 && (
                  <div className="mb-2.5 space-y-1.5">
                    {checklist.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded border border-[#dcd0b8]/10 bg-[#11131a] px-2.5 py-1.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const next = checklist.map((c) =>
                              c.id === item.id ? { ...c, done: !c.done } : c
                            );
                            void onUpdateChecklist(quest.id, next);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border ${
                              item.done
                                ? "border-[#4da87b]/70 bg-[#4da87b]/25 text-[#82d9ad]"
                                : "border-[#dcd0b8]/25 bg-black/30"
                            }`}
                          >
                            {item.done && <Check className="h-3 w-3" />}
                          </span>
                          <span
                            className={`truncate ${
                              item.done ? "text-[#9e9687] line-through" : "text-[#ece6d8]"
                            }`}
                          >
                            {item.text}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = checklist.filter((c) => c.id !== item.id);
                            void onUpdateChecklist(quest.id, next);
                          }}
                          className="rounded p-0.5 text-[#656058] hover:text-[#e45063]"
                          title="Remove item"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleAddStep} className="flex gap-1.5">
                  <input
                    type="text"
                    value={newStepText}
                    onChange={(e) => setNewStepText(e.target.value)}
                    placeholder="Add quick step (e.g. Drop off package)..."
                    className="min-w-0 flex-1 rounded border border-[#dcd0b8]/15 bg-[#11131a] px-2.5 py-1.5 text-xs text-[#ece6d8] placeholder-[#656058] focus:border-[#7ecad6] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!newStepText.trim()}
                    className="rounded border border-[#7ecad6]/40 bg-[#7ecad6]/15 px-2.5 py-1 text-xs font-medium text-[#a6dee7] transition hover:bg-[#7ecad6]/25 disabled:opacity-40"
                  >
                    Add
                  </button>
                </form>
              </div>
            );
          })()}

          {/* Boss HP & Subtasks */}
          {isBoss && (
            <div className="space-y-3">
              {quest.status === "active" && (
                <div className="rounded border border-[#d9a648]/30 bg-[#0b0d13]/80 p-3">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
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
                  <p className="mt-1.5 text-[11px] text-[#9e9687]">
                    Loom focus chips HP; reaching 0 HP grants a Cycle Break bonus and resets the bar without completing the task.
                  </p>
                </div>
              )}

              <div className="rounded border border-[#dcd0b8]/15 bg-[#0b0d13]/80 p-3">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-[#ece6d8]">
                    <ListChecks className="h-3.5 w-3.5 text-[#7ecad6]" />
                    Linked Subtasks
                  </span>
                  <span className="font-mono text-[#7ecad6]">
                    {completedSubtasks}/{subtasks.length}
                  </span>
                </div>

                {subtasks.length === 0 ? (
                  <p className="text-xs text-[#9e9687]">
                    No subtasks linked yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {subtasks.map((sub) => {
                      const subAffiliation = getQuestAffiliation(sub);
                      return (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-2 rounded border border-[#dcd0b8]/10 bg-[#11131a] px-2.5 py-1.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectQuest(sub.id)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left transition hover:text-[#7ecad6]"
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
                          {subAffiliation && (
                            <span className="shrink-0 rounded border border-[#dcd0b8]/15 bg-[#0b0d13]/80 px-1.5 py-0.2 font-mono text-[10px] text-[#9e9687]">
                              {subAffiliation}
                            </span>
                          )}
                          <ArrowUpRight className="h-3 w-3 shrink-0 text-[#9e9687]" />
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          {sub.status === "active" && (
                            <button
                              type="button"
                              disabled={busyId === sub.id}
                              onClick={() => void onComplete(sub.id)}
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
                      );
                    })}
                  </div>
                )}

                {linkableTasks.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        void onLinkSubtask(e.target.value, quest.id);
                      }
                    }}
                    className="mt-2.5 w-full rounded border border-[#dcd0b8]/15 bg-[#11131a] px-2.5 py-1.5 text-xs text-[#9e9687] focus:border-[#7ecad6] focus:outline-none"
                  >
                    <option value="">+ Link a Main or Side Wish...</option>
                    {linkableTasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {formatQuestOptionLabel(t)}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}

          {/* Loom Work Log */}
          {(sessionsCount > 0 || workLog.length > 0) && (
            <div className="rounded border border-[#7ecad6]/25 bg-[#0b0d13]/80 p-3">
              <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#a6dee7]">
                <span className="flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5" />
                  Loom Work Log
                </span>
                <span className="font-mono text-[11px]">
                  {sessionsCount} focus · {minutesLogged}m
                </span>
              </div>
              {workLog.length > 0 && (
                <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                  {workLog.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#dcd0b8]/10 bg-[#11131a] px-2.5 py-1.5 font-mono text-[11px]"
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
            <div className="flex items-center gap-2 rounded border border-[#d9a648]/30 bg-[#d9a648]/10 px-3 py-2 text-xs text-[#f2cb79]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Notion push pending: {pushErr}</span>
            </div>
          )}
        </div>

        {/* Action Footer */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#dcd0b8]/12 pt-4">
          {quest.status === "active" ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {!confirmForfeit ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setConfirmForfeit(true)}
                    className="inline-flex items-center gap-1.5 rounded border border-[#dcd0b8]/20 px-3 py-2 text-xs text-[#9e9687] transition hover:border-[#c9384a]/60 hover:text-[#e45063]"
                  >
                    <Skull className="h-3.5 w-3.5" />
                    Forfeit
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        await onFail(quest.id);
                        onClose();
                      }}
                      className="rounded border border-[#e45063]/70 bg-[#c9384a]/25 px-3 py-2 text-xs font-semibold text-[#f28a97] hover:bg-[#c9384a]/40"
                    >
                      Confirm Quit (-{forfeitDamage} HP)
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmForfeit(false)}
                      className="rounded border border-[#dcd0b8]/15 px-2.5 py-2 text-xs text-[#9e9687]"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    onClose();
                    onEdit(quest);
                  }}
                  className="inline-flex items-center gap-1.5 rounded border border-[#dcd0b8]/20 px-3 py-2 text-xs text-[#ece6d8] transition hover:border-[#dcd0b8]/45"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    onClose();
                    onStartFocus(quest);
                  }}
                  className="inline-flex items-center gap-1.5 rounded border border-[#7ecad6]/45 bg-[#7ecad6]/15 px-3.5 py-2 text-xs font-medium text-[#a6dee7] transition hover:bg-[#7ecad6]/25"
                >
                  <Flame className="h-3.5 w-3.5" />
                  Start Focus
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={async () => {
                    await onComplete(quest.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded border border-[#4da87b]/60 bg-[#4da87b]/25 px-4 py-2 text-xs font-semibold text-[#82d9ad] transition hover:bg-[#4da87b]/35 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  Fulfill
                </button>
              </div>
            </>
          ) : (
            <div className="flex w-full items-center justify-end gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  onClose();
                  onEdit(quest);
                }}
                className="inline-flex items-center gap-1.5 rounded border border-[#dcd0b8]/20 px-3 py-2 text-xs text-[#ece6d8] transition hover:border-[#dcd0b8]/45"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={async () => {
                  await onReopen(quest.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded border border-[#7ecad6]/45 bg-[#7ecad6]/15 px-4 py-2 text-xs font-medium text-[#a6dee7] transition hover:bg-[#7ecad6]/25"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reopen
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
