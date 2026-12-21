import { computeQuestRewards } from "@/lib/game/mechanics";
import { isQuestInWorkingWindow } from "@/lib/working-window";
import type { QuestRecord, QuestStatus } from "@/lib/types";

export type WishboardSortField =
  | "due_at"
  | "difficulty"
  | "xp"
  | "rosaries"
  | "quest_type"
  | "focus_minutes"
  | "created_at"
  | "updated_at"
  | "title";

export type SortDirection = "asc" | "desc";

export type DueWindowFilter =
  | "all"
  | "working"
  | "actionable"
  | "overdue"
  | "today"
  | "week"
  | "has_due"
  | "no_due";

export type SubtaskScopeFilter = "all" | "hide_subtasks" | "only_subtasks";

export interface WishboardSortConfig {
  primaryField: WishboardSortField;
  primaryDirection: SortDirection;
  secondaryField: WishboardSortField | "none";
  secondaryDirection: SortDirection;
  pinOverdueFirst: boolean;
  pinBossFirst: boolean;
  noDeadlineLast: boolean;
  dueWindow: DueWindowFilter;
  minDifficulty: number; // 1..5, 1 means all
  selectedTag: string; // "" means all
  subtaskScope: SubtaskScopeFilter;
}

export const DEFAULT_WISHBOARD_SORT: WishboardSortConfig = {
  primaryField: "due_at",
  primaryDirection: "asc",
  secondaryField: "difficulty",
  secondaryDirection: "desc",
  pinOverdueFirst: true,
  pinBossFirst: false,
  noDeadlineLast: true,
  dueWindow: "all",
  minDifficulty: 1,
  selectedTag: "",
  subtaskScope: "all",
};

export const SORT_FIELD_LABELS: Record<
  WishboardSortField,
  { label: string; ascLabel: string; descLabel: string }
> = {
  due_at: { label: "Due Date", ascLabel: "Earliest First", descLabel: "Latest First" },
  difficulty: { label: "Difficulty", ascLabel: "1★ → 5★", descLabel: "5★ → 1★" },
  xp: { label: "XP Reward", ascLabel: "Lowest First", descLabel: "Highest First" },
  rosaries: { label: "Rosaries", ascLabel: "Lowest First", descLabel: "Highest First" },
  quest_type: { label: "Quest Type", ascLabel: "Boss → Side", descLabel: "Side → Boss" },
  focus_minutes: {
    label: "Focus Logged",
    ascLabel: "Least First",
    descLabel: "Most First",
  },
  created_at: { label: "Created Date", ascLabel: "Oldest First", descLabel: "Newest First" },
  updated_at: { label: "Last Updated", ascLabel: "Oldest First", descLabel: "Recently Updated" },
  title: { label: "Title", ascLabel: "A → Z", descLabel: "Z → A" },
};

const QUEST_TYPE_PRIORITY: Record<string, number> = {
  boss: 0,
  main: 1,
  daily: 2,
  side: 3,
};

function clampDifficulty(quest: QuestRecord): number {
  const raw = Number(quest.game_data?.difficulty ?? 2);
  if (Number.isNaN(raw)) return 2;
  return Math.min(5, Math.max(1, raw));
}

function parseTimestamp(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

function compareByField(
  a: QuestRecord,
  b: QuestRecord,
  field: WishboardSortField,
  direction: SortDirection,
  noDeadlineLast: boolean
): number {
  const dir = direction === "asc" ? 1 : -1;

  switch (field) {
    case "due_at": {
      const aDue = parseTimestamp(a.due_at);
      const bDue = parseTimestamp(b.due_at);
      if (aDue === null && bDue === null) return 0;
      if (aDue === null) return noDeadlineLast ? 1 : -1;
      if (bDue === null) return noDeadlineLast ? -1 : 1;
      return (aDue - bDue) * dir;
    }
    case "difficulty": {
      return (clampDifficulty(a) - clampDifficulty(b)) * dir;
    }
    case "xp": {
      return (computeQuestRewards(a).xp - computeQuestRewards(b).xp) * dir;
    }
    case "rosaries": {
      return (
        (computeQuestRewards(a).rosaries - computeQuestRewards(b).rosaries) * dir
      );
    }
    case "quest_type": {
      const aRank = QUEST_TYPE_PRIORITY[a.quest_type] ?? 99;
      const bRank = QUEST_TYPE_PRIORITY[b.quest_type] ?? 99;
      return (aRank - bRank) * dir;
    }
    case "focus_minutes": {
      const aMins = Number(a.game_data?.pomodoro_minutes_logged ?? 0);
      const bMins = Number(b.game_data?.pomodoro_minutes_logged ?? 0);
      return (aMins - bMins) * dir;
    }
    case "created_at": {
      const aMs = parseTimestamp(a.created_at) ?? 0;
      const bMs = parseTimestamp(b.created_at) ?? 0;
      return (aMs - bMs) * dir;
    }
    case "updated_at": {
      const aMs = parseTimestamp(a.updated_at) ?? 0;
      const bMs = parseTimestamp(b.updated_at) ?? 0;
      return (aMs - bMs) * dir;
    }
    case "title": {
      return a.title.localeCompare(b.title, undefined, { sensitivity: "base" }) * dir;
    }
  }
}

export function countCustomSortControls(config: WishboardSortConfig): number {
  let count = 0;
  if (
    config.primaryField !== DEFAULT_WISHBOARD_SORT.primaryField ||
    config.primaryDirection !== DEFAULT_WISHBOARD_SORT.primaryDirection
  ) {
    count += 1;
  }
  if (
    config.secondaryField !== DEFAULT_WISHBOARD_SORT.secondaryField ||
    config.secondaryDirection !== DEFAULT_WISHBOARD_SORT.secondaryDirection
  ) {
    count += 1;
  }
  if (config.pinOverdueFirst !== DEFAULT_WISHBOARD_SORT.pinOverdueFirst) count += 1;
  if (config.pinBossFirst !== DEFAULT_WISHBOARD_SORT.pinBossFirst) count += 1;
  if (config.noDeadlineLast !== DEFAULT_WISHBOARD_SORT.noDeadlineLast) count += 1;
  if (config.dueWindow !== "all") count += 1;
  if (config.minDifficulty > 1) count += 1;
  if (config.selectedTag.trim() !== "") count += 1;
  if (config.subtaskScope !== "all") count += 1;
  return count;
}

export interface WishboardFilterInput {
  statusFilter: QuestStatus | "all";
  typeFilter: string;
  sourceFilter: "all" | "notion" | "native";
  search: string;
  sortConfig: WishboardSortConfig;
  nowMs?: number;
}

export function filterAndSortQuests(
  quests: QuestRecord[],
  input: WishboardFilterInput
): QuestRecord[] {
  const {
    statusFilter,
    typeFilter,
    sourceFilter,
    search,
    sortConfig,
    nowMs = Date.now(),
  } = input;

  const qLower = search.trim().toLowerCase();
  const tagFilterLower = sortConfig.selectedTag.trim().toLowerCase();

  const endOfToday = new Date(nowMs);
  endOfToday.setHours(23, 59, 59, 999);
  const endOfTodayMs = endOfToday.getTime();
  const endOfWeekMs = nowMs + 7 * 24 * 60 * 60 * 1000;

  const filtered = quests.filter((q) => {
    if (statusFilter === "all") {
      if (q.status === "archived") return false;
    } else if (q.status !== statusFilter) {
      return false;
    }
    if (typeFilter !== "all" && q.quest_type !== typeFilter) return false;
    if (sourceFilter !== "all" && q.source !== sourceFilter) return false;

    if (qLower) {
      const hay = `${q.title} ${q.description ?? ""} ${(q.tags ?? []).join(" ")}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }

    if (sortConfig.minDifficulty > 1 && clampDifficulty(q) < sortConfig.minDifficulty) {
      return false;
    }

    if (tagFilterLower) {
      const hasTag = (q.tags ?? []).some((t) => t.toLowerCase() === tagFilterLower);
      if (!hasTag) return false;
    }

    const hasParentBoss =
      typeof q.game_data?.parent_boss_id === "string" &&
      q.game_data.parent_boss_id.length > 0;
    if (sortConfig.subtaskScope === "hide_subtasks" && hasParentBoss) return false;
    if (sortConfig.subtaskScope === "only_subtasks" && !hasParentBoss) return false;

    if (sortConfig.dueWindow !== "all") {
      const dueMs = parseTimestamp(q.due_at);
      switch (sortConfig.dueWindow) {
        case "working":
        case "actionable":
          if (!isQuestInWorkingWindow(q, nowMs)) return false;
          break;
        case "overdue":
          if (dueMs === null || dueMs >= nowMs || q.status !== "active") return false;
          break;
        case "today":
          if (dueMs === null || dueMs > endOfTodayMs) return false;
          break;
        case "week":
          if (dueMs === null || dueMs > endOfWeekMs) return false;
          break;
        case "has_due":
          if (dueMs === null) return false;
          break;
        case "no_due":
          if (dueMs !== null) return false;
          break;
      }
    }

    return true;
  });

  const isOverdueActive = (q: QuestRecord): boolean => {
    if (q.status !== "active") return false;
    const dueMs = parseTimestamp(q.due_at);
    return dueMs !== null && dueMs < nowMs;
  };

  return [...filtered].sort((a, b) => {
    if (sortConfig.pinOverdueFirst) {
      const aOver = isOverdueActive(a) ? 0 : 1;
      const bOver = isOverdueActive(b) ? 0 : 1;
      if (aOver !== bOver) return aOver - bOver;
    }

    if (sortConfig.pinBossFirst) {
      const aBoss = a.quest_type === "boss" ? 0 : 1;
      const bBoss = b.quest_type === "boss" ? 0 : 1;
      if (aBoss !== bBoss) return aBoss - bBoss;
    }

    const primaryCmp = compareByField(
      a,
      b,
      sortConfig.primaryField,
      sortConfig.primaryDirection,
      sortConfig.noDeadlineLast
    );
    if (primaryCmp !== 0) return primaryCmp;

    if (sortConfig.secondaryField !== "none") {
      const secondaryCmp = compareByField(
        a,
        b,
        sortConfig.secondaryField,
        sortConfig.secondaryDirection,
        sortConfig.noDeadlineLast
      );
      if (secondaryCmp !== 0) return secondaryCmp;
    }

    return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
  });
}
