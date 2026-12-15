import type { QuestGameData, QuestRecord, QuestType } from "@/lib/types";

const DAY_MS = 86_400_000;

function clampDifficulty(raw: unknown): number {
  const n = Number(raw ?? 2);
  if (Number.isNaN(n)) return 2;
  return Math.min(5, Math.max(1, Math.round(n)));
}

export function getDefaultLeadDays(
  questType: QuestType,
  difficultyRaw?: unknown
): number {
  const diff = clampDifficulty(difficultyRaw);
  if (questType === "boss") {
    return Math.max(14, diff * 5);
  }
  if (questType === "main") {
    if (diff <= 2) return 4;
    if (diff === 3) return 7;
    return 14;
  }
  // side & fallback
  return 3;
}

export function getEffectiveLeadDays(
  quest: Pick<QuestRecord, "quest_type" | "game_data">
): number {
  const explicit = quest.game_data?.lead_days;
  if (typeof explicit === "number" && Number.isFinite(explicit) && explicit >= 0) {
    return explicit;
  }
  return getDefaultLeadDays(quest.quest_type, quest.game_data?.difficulty);
}

export function getEffectiveStartAt(
  quest: Pick<QuestRecord, "quest_type" | "due_at" | "game_data">
): string | null {
  const explicitStart = quest.game_data?.start_at;
  if (typeof explicitStart === "string" && explicitStart.trim()) {
    const ms = Date.parse(explicitStart);
    if (!Number.isNaN(ms)) {
      return new Date(ms).toISOString();
    }
  }

  if (!quest.due_at) return null;
  const dueMs = Date.parse(quest.due_at);
  if (Number.isNaN(dueMs)) return null;

  const leadDays = getEffectiveLeadDays(quest);
  return new Date(dueMs - leadDays * DAY_MS).toISOString();
}

export function isQuestInWorkingWindow(
  quest: Pick<QuestRecord, "quest_type" | "due_at" | "game_data">,
  nowMs: number = Date.now()
): boolean {
  if (quest.game_data?.pinned === true) {
    return true;
  }

  if (Number(quest.game_data?.pomodoro_minutes_logged ?? 0) > 0) {
    return true;
  }

  if (quest.quest_type === "daily") {
    return true;
  }

  if (quest.due_at) {
    const dueMs = Date.parse(quest.due_at);
    if (!Number.isNaN(dueMs) && dueMs < nowMs) {
      return true;
    }
  }

  const effectiveStart = getEffectiveStartAt(quest);
  if (effectiveStart) {
    const startMs = Date.parse(effectiveStart);
    if (!Number.isNaN(startMs)) {
      return nowMs >= startMs;
    }
  }

  return quest.due_at == null;
}

export function formatStartsInBadge(
  quest: Pick<QuestRecord, "quest_type" | "due_at" | "game_data">,
  nowMs: number = Date.now()
): string | null {
  const effectiveStart = getEffectiveStartAt(quest);
  if (!effectiveStart) return null;
  const startMs = Date.parse(effectiveStart);
  if (Number.isNaN(startMs) || startMs <= nowMs) return null;
  const days = Math.max(1, Math.ceil((startMs - nowMs) / DAY_MS));
  return `Starts in ${days}d`;
}

export function formatWorkingWindowPreview(
  input: {
    quest_type: QuestType;
    due_at: string | null;
    difficulty?: number;
    lead_days?: number | null;
    start_at?: string | null;
  },
  nowMs: number = Date.now()
): string {
  const gameData: QuestGameData = {
    difficulty: input.difficulty ?? 2,
    lead_days: input.lead_days ?? null,
    start_at: input.start_at ?? null,
  };
  const effectiveStart = getEffectiveStartAt({
    quest_type: input.quest_type,
    due_at: input.due_at,
    game_data: gameData,
  });

  if (input.quest_type === "daily") {
    return "Always active (Daily Rite)";
  }
  if (!effectiveStart) {
    return input.due_at
      ? "Active immediately"
      : "Active immediately (no deadline set)";
  }
  const startMs = Date.parse(effectiveStart);
  const dateLabel = new Date(startMs).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  if (startMs <= nowMs) {
    return `Active now (started ${dateLabel})`;
  }
  const days = Math.max(1, Math.ceil((startMs - nowMs) / DAY_MS));
  return `Starts ${dateLabel} (in ${days}d)`;
}
