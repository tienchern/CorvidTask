"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  Inbox,
} from "lucide-react";
import {
  CardCornerFlourishes,
  FiligreeDivider,
  QuestSealBadge,
  RosaryIcon,
} from "@/components/SilksongOrnaments";
import { WorkingWindowEditor } from "@/components/WorkingWindowEditor";
import {
  computeQuestRewards,
  getDifficultyMultiplier,
} from "@/lib/game/mechanics";
import type { QuestRecord, QuestType } from "@/lib/types";

interface TriageDraft {
  quest_type: "main" | "boss" | "side";
  difficulty: number;
  lead_days: number | null;
  start_at: string | null;
  pinned: boolean;
}

export interface IncomingAcceptPayload {
  id: string;
  quest_type: QuestType;
  game_data: Record<string, unknown>;
}

interface IncomingQuestsTabProps {
  incomingQuests: QuestRecord[];
  busyId: string | null;
  bulkBusy: boolean;
  onAcceptOne: (payload: IncomingAcceptPayload, title: string) => Promise<void>;
  onAcceptAll: (payloads: IncomingAcceptPayload[]) => Promise<void>;
}

function getInitialDraft(quest: QuestRecord): TriageDraft {
  const qt =
    quest.quest_type === "boss" || quest.quest_type === "main"
      ? quest.quest_type
      : "side";
  const rawDiff = Number(quest.game_data?.difficulty ?? 2);
  const difficulty = Math.min(5, Math.max(1, Number.isNaN(rawDiff) ? 2 : rawDiff));
  return {
    quest_type: qt,
    difficulty,
    lead_days:
      typeof quest.game_data?.lead_days === "number"
        ? quest.game_data.lead_days
        : null,
    start_at:
      typeof quest.game_data?.start_at === "string"
        ? quest.game_data.start_at
        : null,
    pinned: Boolean(quest.game_data?.pinned),
  };
}

function toAcceptPayload(quest: QuestRecord, draft: TriageDraft): IncomingAcceptPayload {
  return {
    id: quest.id,
    quest_type: draft.quest_type,
    game_data: {
      ...quest.game_data,
      difficulty: draft.difficulty,
      lead_days: draft.lead_days,
      start_at: draft.start_at,
      pinned: draft.pinned,
      triaged: true,
    },
  };
}

export function IncomingQuestsTab({
  incomingQuests,
  busyId,
  bulkBusy,
  onAcceptOne,
  onAcceptAll,
}: IncomingQuestsTabProps) {
  const [drafts, setDrafts] = useState<Record<string, TriageDraft>>({});

  const sortedIncoming = useMemo(
    () =>
      [...incomingQuests].sort((a, b) => {
        const aDue = a.due_at ? Date.parse(a.due_at) : Infinity;
        const bDue = b.due_at ? Date.parse(b.due_at) : Infinity;
        if (aDue !== bDue) return aDue - bDue;
        return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
      }),
    [incomingQuests]
  );

  const getDraft = (q: QuestRecord): TriageDraft => drafts[q.id] ?? getInitialDraft(q);

  const updateDraft = (q: QuestRecord, patch: Partial<TriageDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [q.id]: {
        ...(prev[q.id] ?? getInitialDraft(q)),
        ...patch,
      },
    }));
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-wide text-[#ece6d8]">
              Incoming Quests
            </h1>
            <span className="rounded-full border border-[#d9a648]/45 bg-[#d9a648]/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#f2cb79]">
              {sortedIncoming.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#9e9687]">
            New Notion quests awaiting triage. Adjust type, difficulty, or Working Window before accepting—these remain visible on the main Wishboard.
          </p>
        </div>

        {sortedIncoming.length > 0 && (
          <button
            type="button"
            disabled={bulkBusy || busyId !== null}
            onClick={() =>
              void onAcceptAll(
                sortedIncoming.map((q) => toAcceptPayload(q, getDraft(q)))
              )
            }
            className="inline-flex items-center justify-center gap-2 rounded border border-[#4da87b]/60 bg-[#4da87b]/20 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#82d9ad] transition hover:bg-[#4da87b]/30 disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4" />
            {bulkBusy ? "Accepting..." : `Accept All (${sortedIncoming.length})`}
          </button>
        )}
      </div>

      <FiligreeDivider />

      {sortedIncoming.length === 0 ? (
        <div className="silk-card rounded-md p-10 text-center">
          <Inbox className="mx-auto mb-3 h-8 w-8 text-[#7ecad6]/65" />
          <p className="font-display text-base text-[#ece6d8]">
            Incoming queue is clear.
          </p>
          <p className="mt-1 text-xs text-[#9e9687]">
            Newly synced Notion tasks will appear here for quick difficulty and Working Window calibration.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {sortedIncoming.map((q) => {
            const draft = getDraft(q);
            const isBusy = bulkBusy || busyId === q.id;
            const previewReward = computeQuestRewards({
              quest_type: draft.quest_type,
              game_data: { difficulty: draft.difficulty },
            });
            const notionUrl =
              typeof q.game_data?.notion_url === "string"
                ? q.game_data.notion_url
                : null;

            return (
              <article key={q.id} className="silk-card relative rounded-md p-4">
                <CardCornerFlourishes />

                {/* Top Meta */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <QuestSealBadge questType={draft.quest_type} />
                    <span className="rounded-sm border border-[#dcd0b8]/25 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#ece6d8]">
                      notion
                    </span>
                    {notionUrl && (
                      <a
                        href={notionUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[#7ecad6] hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Open
                      </a>
                    )}
                  </div>

                  {q.due_at && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#9e9687]">
                      <Clock className="h-3 w-3" />
                      Due {new Date(q.due_at).toLocaleDateString()}
                    </span>
                  )}
                </div>

                {/* Title & Tags */}
                <div className="mt-2.5">
                  <h3 className="font-display text-base font-semibold text-[#ece6d8]">
                    {q.title}
                  </h3>
                  {(q.tags ?? []).length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {q.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded border border-[#dcd0b8]/12 bg-[#0b0d13]/70 px-1.5 py-0.5 text-[10px] text-[#9e9687]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Quick Quest Type & Difficulty Controls */}
                <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#9e9687]">
                      Quest Type
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {(["main", "boss", "side"] as const).map((qt) => {
                        const active = draft.quest_type === qt;
                        return (
                          <button
                            key={qt}
                            type="button"
                            onClick={() => updateDraft(q, { quest_type: qt })}
                            className={`rounded border py-1.5 text-[11px] font-medium capitalize transition ${
                              active
                                ? qt === "boss"
                                  ? "border-[#d9a648]/65 bg-[#d9a648]/18 text-[#f2cb79]"
                                  : "border-[#c9384a]/70 bg-[#c9384a]/20 text-[#ece6d8]"
                                : "border-[#dcd0b8]/15 bg-[#0b0d13] text-[#9e9687] hover:text-[#ece6d8]"
                            }`}
                          >
                            {qt}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#9e9687]">
                      Difficulty ({draft.difficulty}/5)
                    </label>
                    <div className="flex h-[32px] items-center gap-1.5 rounded border border-[#dcd0b8]/15 bg-[#0b0d13] px-2.5">
                      {[1, 2, 3, 4, 5].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => updateDraft(q, { difficulty: d })}
                          className={`h-3 w-3 rotate-45 border transition ${
                            d <= draft.difficulty
                              ? draft.quest_type === "boss"
                                ? "border-[#f2cb79] bg-[#d9a648]"
                                : "border-[#e45063] bg-[#c9384a]"
                              : "border-[#dcd0b8]/25 bg-transparent hover:border-[#dcd0b8]/50"
                          }`}
                          title={`Difficulty ${d}`}
                        />
                      ))}
                      <span className="ml-auto font-mono text-[11px] text-[#9e9687]">
                        x{getDifficultyMultiplier(draft.difficulty).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Working Window */}
                <div className="mt-3">
                  <WorkingWindowEditor
                    questType={draft.quest_type}
                    difficulty={draft.difficulty}
                    dueAt={q.due_at}
                    leadDays={draft.lead_days}
                    startAt={draft.start_at}
                    pinned={draft.pinned}
                    compact
                    onChange={(next) =>
                      updateDraft(q, {
                        lead_days: next.lead_days,
                        start_at: next.start_at,
                        ...(next.pinned !== undefined ? { pinned: next.pinned } : {}),
                      })
                    }
                  />
                </div>

                {/* Footer Reward Preview + Accept */}
                <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[#dcd0b8]/10 pt-3">
                  <div className="flex items-center gap-2.5 font-mono text-[11px]">
                    <span className="text-[#7ecad6]">+{previewReward.xp} XP</span>
                    <span className="inline-flex items-center gap-1 text-[#d9a648]">
                      <RosaryIcon className="h-3.5 w-3.5" />
                      {previewReward.rosaries}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void onAcceptOne(toAcceptPayload(q, draft), q.title)
                    }
                    className="inline-flex items-center gap-1.5 rounded border border-[#4da87b]/60 bg-[#4da87b]/25 px-3.5 py-1.5 text-xs font-semibold text-[#82d9ad] transition hover:bg-[#4da87b]/35 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Accept
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
