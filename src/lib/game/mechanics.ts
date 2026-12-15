import {
  DEFAULT_PLAYER_CONFIG,
  DEFAULT_PLAYER_INVENTORY,
  DEFAULT_PLAYER_STATS,
  SILK_ABILITIES,
} from "@/lib/game/defaults";
import {
  advanceRecurringDueAt,
  computeNextRecurrenceAt,
  normalizeRecurrence,
} from "@/lib/game/recurrence";
import type {
  ActiveBuff,
  ActivePomodoroState,
  InventoryEntry,
  PlayerConfig,
  PlayerInventory,
  PlayerStateRecord,
  PlayerStats,
  QuestGameData,
  QuestRecord,
  QuestType,
  RewardCatalogItem,
  SilkAbilityId,
} from "@/lib/types";

export function xpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.round(160 * Math.pow(1.22, safeLevel - 1));
}

export function maxHpForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.min(10, 5 + Math.floor((safeLevel - 1) / 3));
}

export function maxSilkForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.min(150, 100 + Math.floor((safeLevel - 1) / 3) * 10);
}

export function getRankTitle(level: number): string {
  if (level >= 15) return "Sovereign";
  if (level >= 10) return "Ascendant";
  if (level >= 6) return "Vanguard";
  if (level >= 3) return "Wayfarer";
  return "Apprentice";
}

export function hydratePlayerState(raw: Partial<PlayerStateRecord> | null | undefined): {
  stats: PlayerStats;
  inventory: PlayerInventory;
  config: PlayerConfig;
} {
  const stats: PlayerStats = {
    ...DEFAULT_PLAYER_STATS,
    ...(raw?.stats ?? {}),
  };
  stats.xp_to_next = stats.xp_to_next || xpRequiredForLevel(stats.level);
  stats.rank_title = stats.rank_title || getRankTitle(stats.level);

  const inventory: PlayerInventory = {
    ...DEFAULT_PLAYER_INVENTORY,
    ...(raw?.inventory ?? {}),
    items: Array.isArray(raw?.inventory?.items) ? [...raw.inventory.items] : [],
    buffs: Array.isArray(raw?.inventory?.buffs) ? [...raw.inventory.buffs] : [],
  };

  const config: PlayerConfig = {
    ...DEFAULT_PLAYER_CONFIG,
    ...(raw?.config ?? {}),
    rewards_catalog: Array.isArray(raw?.config?.rewards_catalog)
      ? [...raw.config.rewards_catalog]
      : [...DEFAULT_PLAYER_CONFIG.rewards_catalog],
    freeze_mode: {
      ...DEFAULT_PLAYER_CONFIG.freeze_mode,
      ...(raw?.config?.freeze_mode ?? {}),
    },
  };

  return { stats, inventory, config };
}

export function normalizeQuestGameData(
  questType: QuestType,
  gameData?: QuestGameData | null
): QuestGameData {
  const next: QuestGameData = { ...(gameData ?? {}) };
  const defaultDiff = questType === "boss" ? 3 : 2;

  const difficulty = Math.min(
    5,
    Math.max(1, Number(next.difficulty ?? defaultDiff) || defaultDiff)
  );
  next.difficulty = difficulty;

  if (questType === "boss") {
    const defaultMaxHp = 50 + difficulty * 50;
    const maxHp = Math.max(
      10,
      Math.round(Number(next.boss_max_hp ?? defaultMaxHp) || defaultMaxHp)
    );
    next.boss_max_hp = maxHp;
    if (next.boss_hp === undefined || next.boss_hp === null) {
      next.boss_hp = maxHp;
    } else {
      next.boss_hp = Math.max(0, Math.min(maxHp, Math.round(Number(next.boss_hp))));
    }
    if (next.boss_cycles_completed !== undefined) {
      next.boss_cycles_completed = Math.max(
        0,
        Math.round(Number(next.boss_cycles_completed) || 0)
      );
    }
  } else if (questType === "daily") {
    if (next.recurrence) {
      next.recurrence = normalizeRecurrence(next.recurrence);
    }
  } else {
    if ("next_recurrence_at" in next) {
      delete next.next_recurrence_at;
    }
  }

  return next;
}

export interface RecurringQuestResetUpdate {
  id: string;
  due_at?: string | null;
  game_data: QuestGameData;
}

export function collectDueRecurringQuests(
  quests: QuestRecord[],
  nowIso: string,
  options?: { includeLegacyOnNewDay?: boolean }
): RecurringQuestResetUpdate[] {
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(nowMs)) return [];
  const today = toUtcDateKey(nowIso);
  const updates: RecurringQuestResetUpdate[] = [];

  for (const q of quests) {
    if (
      q.source !== "native" ||
      q.quest_type !== "daily" ||
      q.status !== "completed"
    ) {
      continue;
    }

    const rec = q.game_data?.recurrence;
    if (rec) {
      if (!rec.enabled) continue;
      const nextAt =
        typeof q.game_data?.next_recurrence_at === "string" &&
        q.game_data.next_recurrence_at
          ? q.game_data.next_recurrence_at
          : computeNextRecurrenceAt(q.completed_at ?? nowIso, rec);
      if (!nextAt) continue;
      const nextMs = Date.parse(nextAt);
      if (Number.isNaN(nextMs) || nextMs > nowMs) continue;

      const resetChecklist =
        Array.isArray(q.game_data?.checklist) && q.game_data.checklist.length > 0
          ? {
              checklist: q.game_data.checklist.map((item) => ({
                ...item,
                done: false,
              })),
            }
          : {};

      const nextDueAt = q.due_at
        ? advanceRecurringDueAt(q.due_at, nextAt, rec)
        : undefined;
      updates.push({
        id: q.id,
        ...(nextDueAt !== undefined ? { due_at: nextDueAt } : {}),
        game_data: {
          ...q.game_data,
          ...resetChecklist,
          next_recurrence_at: null,
          overdue_penalized_at: null,
          last_recurred_at: nowIso,
        },
      });
    } else if (
      options?.includeLegacyOnNewDay &&
      (!q.completed_at || toUtcDateKey(q.completed_at) < today)
    ) {
      const resetChecklist =
        Array.isArray(q.game_data?.checklist) && q.game_data.checklist.length > 0
          ? {
              checklist: q.game_data.checklist.map((item) => ({
                ...item,
                done: false,
              })),
            }
          : {};

      updates.push({
        id: q.id,
        game_data: {
          ...q.game_data,
          ...resetChecklist,
          overdue_penalized_at: null,
          last_recurred_at: nowIso,
        },
      });
    }
  }

  return updates;
}

export const DIFFICULTY_MULTIPLIERS: Record<number, number> = {
  1: 0.5,
  2: 1.0,
  3: 1.6,
  4: 2.4,
  5: 3.5,
};

export function getDifficultyMultiplier(difficulty: number): number {
  const clamped = Math.min(5, Math.max(1, Math.round(difficulty || 2)));
  return DIFFICULTY_MULTIPLIERS[clamped] ?? 1.0;
}

export function computeQuestRewards(quest: {
  quest_type: QuestType;
  game_data?: QuestGameData | null;
}): { xp: number; rosaries: number; silk: number } {
  const data = quest.game_data ?? {};
  const diff = Math.min(5, Math.max(1, Number(data.difficulty ?? 2) || 2));
  const multiplier = getDifficultyMultiplier(diff);

  const baseByType: Record<string, { xp: number; rosaries: number; silk: number }> = {
    daily: { xp: 20, rosaries: 15, silk: 10 },
    side: { xp: 50, rosaries: 25, silk: 15 },
    main: { xp: 140, rosaries: 65, silk: 30 },
    boss: { xp: 320, rosaries: 180, silk: 50 },
  };

  const base = baseByType[quest.quest_type] ?? baseByType.side;
  return {
    xp:
      typeof data.xp_reward === "number" && data.xp_reward >= 0
        ? Math.round(data.xp_reward)
        : Math.max(1, Math.round(base.xp * multiplier)),
    rosaries:
      typeof data.rosary_reward === "number" && data.rosary_reward >= 0
        ? Math.round(data.rosary_reward)
        : Math.max(1, Math.round(base.rosaries * multiplier)),
    silk:
      typeof data.silk_reward === "number" && data.silk_reward >= 0
        ? Math.round(data.silk_reward)
        : Math.max(1, Math.round(base.silk * multiplier)),
  };
}

function addOrExtendBuff(
  buffs: ActiveBuff[],
  incoming: Omit<ActiveBuff, "id">
): ActiveBuff[] {
  const existingIdx = buffs.findIndex((b) => b.type === incoming.type);
  if (existingIdx !== -1) {
    return buffs.map((b, i) =>
      i === existingIdx
        ? {
            ...b,
            label: incoming.label,
            remaining_uses: b.remaining_uses + incoming.remaining_uses,
            multiplier:
              incoming.multiplier != null
                ? Math.max(b.multiplier ?? 0, incoming.multiplier)
                : b.multiplier,
          }
        : b
    );
  }
  return [
    ...buffs,
    {
      id: `buff-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      ...incoming,
    },
  ];
}

export function computeElapsedPomodoroMinutes(
  active: Pick<ActivePomodoroState, "duration_minutes" | "started_at" | "ends_at">,
  nowIso: string
): number {
  const startedMs = Date.parse(active.started_at);
  const endsMs = Date.parse(active.ends_at);
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(startedMs) || Number.isNaN(nowMs)) {
    return active.duration_minutes;
  }
  // Allow up to 2s clock skew when an un-cancelled timer finishes naturally
  if (!Number.isNaN(endsMs) && nowMs >= endsMs - 2000) {
    return active.duration_minutes;
  }
  const elapsedMins = Math.floor(Math.max(0, nowMs - startedMs) / 60_000);
  return Math.min(active.duration_minutes, elapsedMins);
}

export function computeBasePomodoroRewards(durationMinutes: number): {
  xp: number;
  rosaries: number;
  silk: number;
  bossDamage: number;
} {
  const safeMinutes = Math.max(0, Math.floor(durationMinutes));
  if (safeMinutes <= 0) {
    return { xp: 0, rosaries: 0, silk: 0, bossDamage: 0 };
  }
  const ratio = safeMinutes / 25;
  return {
    xp: Math.max(1, Math.round(30 * ratio)),
    rosaries: Math.max(1, Math.round(20 * ratio)),
    silk: Math.max(1, Math.round(20 * ratio)),
    bossDamage: Math.max(1, Math.round(safeMinutes * 1.6)),
  };
}

export function applyBossDamage(
  currentHp: number,
  maxHp: number,
  damage: number
): {
  nextHp: number;
  cyclesBroken: number;
  cycleBonusXp: number;
  cycleBonusRosaries: number;
  cycleBonusSilk: number;
} {
  const safeMaxHp = Math.max(10, Math.round(maxHp || 100));
  const safeCurrentHp = Math.max(0, Math.min(safeMaxHp, Math.round(currentHp)));
  const safeDamage = Math.max(0, Math.round(damage));

  if (safeDamage <= 0) {
    return {
      nextHp: safeCurrentHp,
      cyclesBroken: 0,
      cycleBonusXp: 0,
      cycleBonusRosaries: 0,
      cycleBonusSilk: 0,
    };
  }

  let rem = safeCurrentHp - safeDamage;
  let cyclesBroken = 0;
  while (rem <= 0) {
    cyclesBroken += 1;
    rem += safeMaxHp;
  }

  return {
    nextHp: rem,
    cyclesBroken,
    cycleBonusXp: cyclesBroken * 40,
    cycleBonusRosaries: cyclesBroken * 30,
    cycleBonusSilk: cyclesBroken * 15,
  };
}

export function previewPomodoroYield(
  state: { inventory: PlayerInventory },
  params: {
    mode: "focus" | "short_break" | "long_break";
    durationMinutes: number;
    boundQuest?: QuestRecord | null;
  }
): {
  xp: number;
  rosaries: number;
  silk: number;
  bossDamage: number;
  willBreakBossCycle: boolean;
  bossCyclesBroken: number;
  appliedBuffs: string[];
} {
  if (params.mode !== "focus") {
    return {
      xp: 0,
      rosaries: 0,
      silk: 5,
      bossDamage: 0,
      willBreakBossCycle: false,
      bossCyclesBroken: 0,
      appliedBuffs: [],
    };
  }

  const base = computeBasePomodoroRewards(params.durationMinutes);
  const boosted = consumeBoostBuffs(state.inventory.buffs, base.xp, base.rosaries);
  let xp = boosted.xp;
  let rosaries = boosted.rosaries;
  let silk = base.silk;
  let bossDamage = 0;
  let willBreakBossCycle = false;
  let bossCyclesBroken = 0;

  if (
    params.boundQuest &&
    params.boundQuest.status === "active" &&
    params.boundQuest.quest_type === "boss"
  ) {
    const qData = normalizeQuestGameData("boss", params.boundQuest.game_data);
    if (typeof qData.boss_hp === "number") {
      bossDamage = base.bossDamage;
      const dmgResult = applyBossDamage(
        qData.boss_hp,
        qData.boss_max_hp ?? 100,
        bossDamage
      );
      if (dmgResult.cyclesBroken > 0) {
        willBreakBossCycle = true;
        bossCyclesBroken = dmgResult.cyclesBroken;
        xp += dmgResult.cycleBonusXp;
        rosaries += dmgResult.cycleBonusRosaries;
        silk += dmgResult.cycleBonusSilk;
      }
    }
  }

  return {
    xp,
    rosaries,
    silk,
    bossDamage,
    willBreakBossCycle,
    bossCyclesBroken,
    appliedBuffs: boosted.appliedBuffs,
  };
}

function consumeBoostBuffs(
  buffs: ActiveBuff[],
  baseXp: number,
  baseRosaries: number
): { xp: number; rosaries: number; nextBuffs: ActiveBuff[]; appliedBuffs: string[] } {
  let xp = baseXp;
  let rosaries = baseRosaries;
  const appliedBuffs: string[] = [];
  const nextBuffs: ActiveBuff[] = [];

  for (const buff of buffs) {
    if (buff.type === "xp_boost" && buff.remaining_uses > 0) {
      const mult = buff.multiplier ?? 1.4;
      xp = Math.round(xp * mult);
      appliedBuffs.push(buff.label);
      if (buff.remaining_uses - 1 > 0) {
        nextBuffs.push({ ...buff, remaining_uses: buff.remaining_uses - 1 });
      }
      continue;
    }
    if (buff.type === "rosary_boost" && buff.remaining_uses > 0) {
      const mult = buff.multiplier ?? 1.35;
      rosaries = Math.round(rosaries * mult);
      appliedBuffs.push(buff.label);
      if (buff.remaining_uses - 1 > 0) {
        nextBuffs.push({ ...buff, remaining_uses: buff.remaining_uses - 1 });
      }
      continue;
    }
    nextBuffs.push(buff);
  }

  return { xp, rosaries, nextBuffs, appliedBuffs };
}

function applyXpAndLevelUps(stats: PlayerStats, gainedXp: number): {
  nextStats: PlayerStats;
  leveledUp: boolean;
  levelsGained: number;
} {
  const next: PlayerStats = { ...stats };
  next.xp += gainedXp;
  let levelsGained = 0;

  while (next.xp >= next.xp_to_next) {
    next.xp -= next.xp_to_next;
    next.level += 1;
    levelsGained += 1;
    next.xp_to_next = xpRequiredForLevel(next.level);
    next.max_hp = Math.max(next.max_hp, maxHpForLevel(next.level));
    next.hp = next.max_hp;
    next.max_silk = Math.max(next.max_silk, maxSilkForLevel(next.level));
    next.silk = next.max_silk;
    next.rank_title = getRankTitle(next.level);
  }

  return {
    nextStats: next,
    leveledUp: levelsGained > 0,
    levelsGained,
  };
}

function toUtcDateKey(iso: string): string {
  return iso.slice(0, 10);
}

function isPreviousUtcDay(prevDate: string | null | undefined, currentDate: string): boolean {
  if (!prevDate) return false;
  const prevMs = Date.parse(`${prevDate}T00:00:00.000Z`);
  const curMs = Date.parse(`${currentDate}T00:00:00.000Z`);
  return Math.round((curMs - prevMs) / 86_400_000) === 1;
}

function updateStreakForActivity(stats: PlayerStats, nowIso: string): PlayerStats {
  const today = toUtcDateKey(nowIso);
  const next = { ...stats };
  if (next.last_active_date === today) {
    return next;
  }
  if (isPreviousUtcDay(next.last_active_date, today) || !next.last_active_date) {
    next.streak_days = (next.streak_days || 0) + 1;
  } else {
    next.streak_days = 1;
  }
  next.best_streak_days = Math.max(next.best_streak_days || 0, next.streak_days);
  next.last_active_date = today;
  return next;
}

function applyHpDamage(
  stats: PlayerStats,
  inventory: PlayerInventory,
  damage: number
): {
  nextStats: PlayerStats;
  nextInventory: PlayerInventory;
  shielded: boolean;
  shellFractured: boolean;
  rosariesLost: number;
} {
  if (damage <= 0) {
    return {
      nextStats: stats,
      nextInventory: inventory,
      shielded: false,
      shellFractured: false,
      rosariesLost: 0,
    };
  }

  const shieldIdx = inventory.buffs.findIndex(
    (b) => b.type === "streak_shield" && b.remaining_uses > 0
  );
  if (shieldIdx !== -1) {
    const nextBuffs = inventory.buffs
      .map((b, i) =>
        i === shieldIdx ? { ...b, remaining_uses: b.remaining_uses - 1 } : b
      )
      .filter((b) => b.remaining_uses > 0);
    return {
      nextStats: stats,
      nextInventory: { ...inventory, buffs: nextBuffs },
      shielded: true,
      shellFractured: false,
      rosariesLost: 0,
    };
  }

  const next = { ...stats };
  next.hp = next.hp - damage;
  if (next.hp <= 0) {
    const rosariesLost = Math.floor(next.rosaries * 0.15);
    next.rosaries = Math.max(0, next.rosaries - rosariesLost);
    next.hp = Math.max(2, Math.floor(next.max_hp / 2));
    return {
      nextStats: next,
      nextInventory: inventory,
      shielded: false,
      shellFractured: true,
      rosariesLost,
    };
  }

  return {
    nextStats: next,
    nextInventory: inventory,
    shielded: false,
    shellFractured: false,
    rosariesLost: 0,
  };
}

export function applyQuestCompletion(
  state: { stats: PlayerStats; inventory: PlayerInventory },
  quest: Pick<QuestRecord, "quest_type" | "game_data">,
  nowIso: string
): {
  nextStats: PlayerStats;
  nextInventory: PlayerInventory;
  rewards: { xp: number; rosaries: number; silk: number; appliedBuffs: string[] };
  leveledUp: boolean;
  levelsGained: number;
} {
  const base = computeQuestRewards(quest);
  const boosted = consumeBoostBuffs(state.inventory.buffs, base.xp, base.rosaries);

  let nextStats = updateStreakForActivity(state.stats, nowIso);
  nextStats.rosaries += boosted.rosaries;
  nextStats.silk = Math.min(nextStats.max_silk, nextStats.silk + base.silk);
  nextStats.quests_completed += 1;
  if (quest.quest_type === "boss") {
    nextStats.bosses_vanquished += 1;
    nextStats.hp = Math.min(nextStats.max_hp, nextStats.hp + 1);
  }

  const lvl = applyXpAndLevelUps(nextStats, boosted.xp);
  nextStats = lvl.nextStats;

  return {
    nextStats,
    nextInventory: {
      ...state.inventory,
      buffs: boosted.nextBuffs,
    },
    rewards: {
      xp: boosted.xp,
      rosaries: boosted.rosaries,
      silk: base.silk,
      appliedBuffs: boosted.appliedBuffs,
    },
    leveledUp: lvl.leveledUp,
    levelsGained: lvl.levelsGained,
  };
}

export function applyQuestFailure(
  state: { stats: PlayerStats; inventory: PlayerInventory },
  quest: Pick<QuestRecord, "quest_type">
): {
  nextStats: PlayerStats;
  nextInventory: PlayerInventory;
  damage: number;
  shielded: boolean;
  shellFractured: boolean;
  rosariesLost: number;
} {
  const damage = quest.quest_type === "main" || quest.quest_type === "boss" ? 2 : 1;
  const dmgResult = applyHpDamage(state.stats, state.inventory, damage);
  return {
    ...dmgResult,
    damage: dmgResult.shielded ? 0 : damage,
  };
}

export function applyPomodoroCompletion(
  state: { stats: PlayerStats; inventory: PlayerInventory },
  params: {
    mode: "focus" | "short_break" | "long_break";
    durationMinutes: number;
    scheduledDurationMinutes?: number;
    boundQuest?: QuestRecord | null;
    nowIso: string;
  }
): {
  nextStats: PlayerStats;
  nextInventory: PlayerInventory;
  rewards: { xp: number; rosaries: number; silk: number; hpHealed: number; appliedBuffs: string[] };
  leveledUp: boolean;
  bossDamage: number;
  nextQuestGameData: QuestGameData | null;
  bossCycleBroken: boolean;
  bossCyclesBroken: number;
} {
  const elapsedMinutes = Math.max(0, Math.floor(params.durationMinutes));

  if (elapsedMinutes <= 0) {
    return {
      nextStats: { ...state.stats },
      nextInventory: state.inventory,
      rewards: { xp: 0, rosaries: 0, silk: 0, hpHealed: 0, appliedBuffs: [] },
      leveledUp: false,
      bossDamage: 0,
      nextQuestGameData: null,
      bossCycleBroken: false,
      bossCyclesBroken: 0,
    };
  }

  if (params.mode !== "focus") {
    const nextStats = { ...state.stats };
    const scheduled = Math.max(1, params.scheduledDurationMinutes ?? elapsedMinutes);
    const silkGain =
      elapsedMinutes >= scheduled
        ? 5
        : Math.max(1, Math.floor(5 * (elapsedMinutes / scheduled)));
    nextStats.silk = Math.min(nextStats.max_silk, nextStats.silk + silkGain);
    return {
      nextStats,
      nextInventory: state.inventory,
      rewards: { xp: 0, rosaries: 0, silk: silkGain, hpHealed: 0, appliedBuffs: [] },
      leveledUp: false,
      bossDamage: 0,
      nextQuestGameData: null,
      bossCycleBroken: false,
      bossCyclesBroken: 0,
    };
  }

  const base = computeBasePomodoroRewards(elapsedMinutes);
  const boosted = consumeBoostBuffs(state.inventory.buffs, base.xp, base.rosaries);

  let nextStats = updateStreakForActivity(state.stats, params.nowIso);
  nextStats.rosaries += boosted.rosaries;
  nextStats.silk = Math.min(nextStats.max_silk, nextStats.silk + base.silk);
  nextStats.pomodoros_completed += 1;
  nextStats.focus_minutes_total += elapsedMinutes;

  const hpHealed = 0;

  let totalXpEarned = boosted.xp;
  let totalRosariesEarned = boosted.rosaries;
  let totalSilkEarned = base.silk;

  let bossDamage = 0;
  let nextQuestGameData: QuestGameData | null = null;
  let bossCycleBroken = false;
  let bossCyclesBroken = 0;

  if (params.boundQuest && params.boundQuest.status === "active") {
    const qData = normalizeQuestGameData(
      params.boundQuest.quest_type,
      params.boundQuest.game_data
    );
    qData.pomodoro_sessions_completed = (qData.pomodoro_sessions_completed ?? 0) + 1;
    qData.pomodoro_minutes_logged =
      (qData.pomodoro_minutes_logged ?? 0) + elapsedMinutes;

    if (params.boundQuest.quest_type === "boss" && typeof qData.boss_hp === "number") {
      bossDamage = base.bossDamage;
      const dmgResult = applyBossDamage(
        qData.boss_hp,
        qData.boss_max_hp ?? 100,
        bossDamage
      );
      qData.boss_hp = dmgResult.nextHp;
      if (dmgResult.cyclesBroken > 0) {
        bossCycleBroken = true;
        bossCyclesBroken = dmgResult.cyclesBroken;
        qData.boss_cycles_completed =
          (qData.boss_cycles_completed ?? 0) + dmgResult.cyclesBroken;

        totalXpEarned += dmgResult.cycleBonusXp;
        totalRosariesEarned += dmgResult.cycleBonusRosaries;
        totalSilkEarned += dmgResult.cycleBonusSilk;
        nextStats.rosaries += dmgResult.cycleBonusRosaries;
        nextStats.silk = Math.min(
          nextStats.max_silk,
          nextStats.silk + dmgResult.cycleBonusSilk
        );
      }
    }

    const existingLog = Array.isArray(qData.work_log) ? qData.work_log : [];
    const newEntry = {
      id: `wl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      completed_at: params.nowIso,
      duration_minutes: elapsedMinutes,
      mode: params.mode,
      ...(bossDamage > 0 ? { boss_damage: bossDamage } : {}),
      ...(bossCycleBroken ? { boss_cycle_broken: true } : {}),
      xp_earned: totalXpEarned,
      rosaries_earned: totalRosariesEarned,
    };
    qData.work_log = [newEntry, ...existingLog].slice(0, 50);

    nextQuestGameData = qData;
  }

  const lvl = applyXpAndLevelUps(nextStats, totalXpEarned);
  nextStats = lvl.nextStats;

  return {
    nextStats,
    nextInventory: {
      ...state.inventory,
      buffs: boosted.nextBuffs,
    },
    rewards: {
      xp: totalXpEarned,
      rosaries: totalRosariesEarned,
      silk: totalSilkEarned,
      hpHealed,
      appliedBuffs: boosted.appliedBuffs,
    },
    leveledUp: lvl.leveledUp,
    bossDamage,
    nextQuestGameData,
    bossCycleBroken,
    bossCyclesBroken,
  };
}

export const BIND_SILK_COST = 50;

export function applySilkBind(stats: PlayerStats): {
  ok: true;
  nextStats: PlayerStats;
  silkSpent: number;
  hpHealed: number;
} | { ok: false; error: string } {
  if (stats.hp >= stats.max_hp) {
    return { ok: false, error: "Vitality is already full." };
  }
  if (stats.silk < BIND_SILK_COST) {
    return {
      ok: false,
      error: `Not enough Silk to Bind (requires ${BIND_SILK_COST} Silk).`,
    };
  }
  const nextStats: PlayerStats = {
    ...stats,
    silk: stats.silk - BIND_SILK_COST,
    hp: Math.min(stats.max_hp, stats.hp + 1),
  };
  return {
    ok: true,
    nextStats,
    silkSpent: BIND_SILK_COST,
    hpHealed: 1,
  };
}

export function applySilkAbility(
  state: { stats: PlayerStats; inventory: PlayerInventory },
  params: {
    abilityId: SilkAbilityId;
    targetQuest?: QuestRecord | null;
    nowIso: string;
  }
):
  | {
      ok: true;
      nextStats: PlayerStats;
      nextInventory: PlayerInventory;
      silkSpent: number;
      summary: string;
      nextQuestGameData: QuestGameData | null;
      bossDamage: number;
      bossCycleBroken: boolean;
    }
  | { ok: false; error: string } {
  const def = SILK_ABILITIES.find((a) => a.id === params.abilityId);
  if (!def) {
    return { ok: false, error: "Unknown Silk ability." };
  }

  if (params.abilityId === "bind_heal") {
    const bind = applySilkBind(state.stats);
    if (!bind.ok) return bind;
    return {
      ok: true,
      nextStats: bind.nextStats,
      nextInventory: state.inventory,
      silkSpent: bind.silkSpent,
      summary: `Bound ${bind.silkSpent} Silk to restore +${bind.hpHealed} HP.`,
      nextQuestGameData: null,
      bossDamage: 0,
      bossCycleBroken: false,
    };
  }

  if (state.stats.silk < def.cost_silk) {
    return {
      ok: false,
      error: `Need ${def.cost_silk} Silk for ${def.title} (${state.stats.silk}/${def.cost_silk}).`,
    };
  }

  // boss_rend
  if (
    !params.targetQuest ||
    params.targetQuest.status !== "active" ||
    params.targetQuest.quest_type !== "boss"
  ) {
    return {
      ok: false,
      error: "Select an active Boss Trial to cast Boss Rend.",
    };
  }

  const qData = normalizeQuestGameData("boss", params.targetQuest.game_data);
  const bossDamage = 35;
  const dmgResult = applyBossDamage(
    qData.boss_hp ?? qData.boss_max_hp ?? 100,
    qData.boss_max_hp ?? 100,
    bossDamage
  );
  let nextStats: PlayerStats = {
    ...state.stats,
    silk: state.stats.silk - def.cost_silk,
  };
  let bossCycleBroken = false;

  qData.boss_hp = dmgResult.nextHp;
  if (dmgResult.cyclesBroken > 0) {
    bossCycleBroken = true;
    qData.boss_cycles_completed =
      (qData.boss_cycles_completed ?? 0) + dmgResult.cyclesBroken;
    nextStats.rosaries += dmgResult.cycleBonusRosaries;
    nextStats.silk = Math.min(
      nextStats.max_silk,
      nextStats.silk + dmgResult.cycleBonusSilk
    );
    nextStats = applyXpAndLevelUps(nextStats, dmgResult.cycleBonusXp).nextStats;
  }

  return {
    ok: true,
    nextStats,
    nextInventory: state.inventory,
    silkSpent: def.cost_silk,
    summary: bossCycleBroken
      ? dmgResult.cyclesBroken > 1
        ? `Boss Rend dealt -${bossDamage} HP and broke ${dmgResult.cyclesBroken} Boss Cycles! (+${dmgResult.cycleBonusXp} XP, +${dmgResult.cycleBonusRosaries} Rosaries)`
        : `Boss Rend dealt -${bossDamage} HP and broke Boss Cycle #${qData.boss_cycles_completed}! (+${dmgResult.cycleBonusXp} XP, +${dmgResult.cycleBonusRosaries} Rosaries)`
      : `Boss Rend dealt -${bossDamage} HP to ${params.targetQuest.title}.`,
    nextQuestGameData: qData,
    bossDamage,
    bossCycleBroken,
  };
}

export function redeemRewardFromCatalog(
  state: { stats: PlayerStats; inventory: PlayerInventory; config: PlayerConfig },
  rewardId: string,
  nowIso: string
): {
  ok: true;
  nextStats: PlayerStats;
  nextInventory: PlayerInventory;
  reward: RewardCatalogItem;
  entry: InventoryEntry;
} | { ok: false; error: string } {
  const reward = state.config.rewards_catalog.find((r) => r.id === rewardId);
  if (!reward) {
    return { ok: false, error: "Reward not found in catalog." };
  }
  if (state.stats.rosaries < reward.cost_rosaries) {
    return {
      ok: false,
      error: `Insufficient Rosaries (${state.stats.rosaries}/${reward.cost_rosaries}).`,
    };
  }

  const nextStats: PlayerStats = {
    ...state.stats,
    rosaries: state.stats.rosaries - reward.cost_rosaries,
  };

  const items = [...state.inventory.items];
  const existingIdx = items.findIndex((i) => i.reward_id === reward.id);
  let entry: InventoryEntry;
  if (existingIdx !== -1) {
    entry = {
      ...items[existingIdx],
      quantity: items[existingIdx].quantity + 1,
      acquired_at: nowIso,
    };
    items[existingIdx] = entry;
  } else {
    entry = {
      id: `${reward.id}-${Date.now()}`,
      reward_id: reward.id,
      title: reward.title,
      description: reward.description,
      category: reward.category,
      quantity: 1,
      acquired_at: nowIso,
      effect: reward.effect,
    };
    items.unshift(entry);
  }

  return {
    ok: true,
    nextStats,
    nextInventory: {
      ...state.inventory,
      items,
    },
    reward,
    entry,
  };
}

export function consumeInventoryEntry(
  state: { stats: PlayerStats; inventory: PlayerInventory },
  entryId: string
): {
  ok: true;
  nextStats: PlayerStats;
  nextInventory: PlayerInventory;
  usedItem: InventoryEntry;
  effectSummary: string;
} | { ok: false; error: string } {
  const idx = state.inventory.items.findIndex((i) => i.id === entryId);
  if (idx === -1) {
    return { ok: false, error: "Inventory item not found." };
  }
  const item = state.inventory.items[idx];
  const nextItems = state.inventory.items
    .map((entry, i) =>
      i === idx ? { ...entry, quantity: entry.quantity - 1 } : entry
    )
    .filter((entry) => entry.quantity > 0);

  const nextStats = { ...state.stats };
  let nextBuffs = [...state.inventory.buffs];
  let effectSummary = `Claimed ${item.title}.`;

  const eff = item.effect;
  if (eff?.type === "heal_full") {
    nextStats.hp = nextStats.max_hp;
    effectSummary = `Restored Vitality to full (${nextStats.hp}/${nextStats.max_hp}).`;
  } else if (eff?.type === "streak_shield") {
    nextBuffs = addOrExtendBuff(nextBuffs, {
      type: "streak_shield",
      label: item.title,
      remaining_uses: eff.value ?? 1,
    });
    effectSummary = "Aegis Charm equipped: next overdue penalty or streak break will be absorbed.";
  } else if (eff?.type === "rosary_boost") {
    nextBuffs = addOrExtendBuff(nextBuffs, {
      type: "rosary_boost",
      label: item.title,
      remaining_uses: eff.value ?? 3,
      multiplier: 1.35,
    });
    effectSummary = "Gilded Brooch equipped: +35% Rosaries for next 3 completions.";
  } else if (eff?.type === "xp_boost") {
    nextBuffs = addOrExtendBuff(nextBuffs, {
      type: "xp_boost",
      label: item.title,
      remaining_uses: eff.value ?? 3,
      multiplier: 1.4,
    });
    effectSummary = "Focus Lens equipped: +40% XP for next 3 completions.";
  }

  return {
    ok: true,
    nextStats,
    nextInventory: {
      ...state.inventory,
      items: nextItems,
      buffs: nextBuffs,
    },
    usedItem: item,
    effectSummary,
  };
}

export function applyEngineTick(
  state: { stats: PlayerStats; inventory: PlayerInventory; config: PlayerConfig },
  quests: QuestRecord[],
  nowIso: string
): {
  nextStats: PlayerStats;
  nextInventory: PlayerInventory;
  nextFreezeMode: PlayerConfig["freeze_mode"];
  overdueQuestUpdates: Array<{ id: string; game_data: QuestGameData }>;
  dailyQuestResets: string[];
  dailyQuestResetUpdates: RecurringQuestResetUpdate[];
  summary: {
    frozen: boolean;
    auto_unfrozen: boolean;
    overdue_penalized: number;
    shielded_penalties: number;
    dailies_reset: number;
    streak_broken: boolean;
    hp_delta: number;
  };
} {
  let nextStats = { ...state.stats };
  let nextInventory = {
    ...state.inventory,
    buffs: [...state.inventory.buffs],
    items: [...state.inventory.items],
  };

  const startHp = nextStats.hp;
  const nowMs = Date.parse(nowIso);
  const today = toUtcDateKey(nowIso);

  let nextFreezeMode = { ...state.config.freeze_mode };
  let autoUnfrozen = false;

  if (nextFreezeMode.enabled && nextFreezeMode.until) {
    const untilMs = Date.parse(nextFreezeMode.until);
    if (!Number.isNaN(untilMs) && untilMs <= nowMs) {
      nextFreezeMode = {
        enabled: false,
        frozen_at: null,
        until: null,
        reason: null,
      };
      autoUnfrozen = true;
      if (nextStats.streak_days > 0) {
        nextStats.last_active_date = today;
      }
      nextStats.last_daily_reset_date = today;
    }
  }

  if (nextFreezeMode.enabled) {
    if (nextStats.streak_days > 0) {
      nextStats.last_active_date = today;
    }
    nextStats.last_daily_reset_date = today;
    nextStats.last_tick_at = nowIso;

    return {
      nextStats,
      nextInventory,
      nextFreezeMode,
      overdueQuestUpdates: [],
      dailyQuestResets: [],
      dailyQuestResetUpdates: [],
      summary: {
        frozen: true,
        auto_unfrozen: false,
        overdue_penalized: 0,
        shielded_penalties: 0,
        dailies_reset: 0,
        streak_broken: false,
        hp_delta: 0,
      },
    };
  }

  let overduePenalized = 0;
  let shieldedPenalties = 0;
  let streakBroken = false;
  const overdueQuestUpdates: Array<{ id: string; game_data: QuestGameData }> = [];

  // 1. Check daily reset & streak continuity
  const isNewUtcDay = nextStats.last_daily_reset_date !== today;
  if (isNewUtcDay) {
    if (
      nextStats.last_active_date &&
      nextStats.last_active_date !== today &&
      !isPreviousUtcDay(nextStats.last_active_date, today) &&
      nextStats.streak_days > 0
    ) {
      const shieldIdx = nextInventory.buffs.findIndex(
        (b) => b.type === "streak_shield" && b.remaining_uses > 0
      );
      if (shieldIdx !== -1) {
        nextInventory.buffs = nextInventory.buffs
          .map((b, i) =>
            i === shieldIdx ? { ...b, remaining_uses: b.remaining_uses - 1 } : b
          )
          .filter((b) => b.remaining_uses > 0);
        shieldedPenalties += 1;
      } else {
        nextStats.streak_days = 0;
        streakBroken = true;
      }
    }

    nextStats.last_daily_reset_date = today;
  }

  const dailyQuestResetUpdates = collectDueRecurringQuests(quests, nowIso, {
    includeLegacyOnNewDay: isNewUtcDay,
  });
  const dailyQuestResets = dailyQuestResetUpdates.map((u) => u.id);

  // 2. Check newly overdue active quests (idempotent via game_data.overdue_penalized_at)
  const penalty = Math.max(0, state.config.overdue_hp_penalty ?? 1);
  for (const q of quests) {
    if (q.status !== "active" || !q.due_at) continue;
    const dueMs = Date.parse(q.due_at);
    if (Number.isNaN(dueMs) || dueMs >= nowMs) continue;
    if (q.game_data?.overdue_penalized_at) continue;

    const dmg = applyHpDamage(nextStats, nextInventory, penalty);
    nextStats = dmg.nextStats;
    nextInventory = dmg.nextInventory;
    if (dmg.shielded) {
      shieldedPenalties += 1;
    } else if (penalty > 0) {
      overduePenalized += 1;
    }

    overdueQuestUpdates.push({
      id: q.id,
      game_data: {
        ...q.game_data,
        overdue_penalized_at: nowIso,
      },
    });
  }

  nextStats.last_tick_at = nowIso;

  return {
    nextStats,
    nextInventory,
    nextFreezeMode,
    overdueQuestUpdates,
    dailyQuestResets,
    dailyQuestResetUpdates,
    summary: {
      frozen: false,
      auto_unfrozen: autoUnfrozen,
      overdue_penalized: overduePenalized,
      shielded_penalties: shieldedPenalties,
      dailies_reset: dailyQuestResets.length,
      streak_broken: streakBroken,
      hp_delta: nextStats.hp - startHp,
    },
  };
}

export function buildRewardEffect(
  category: "irl" | "relic" | "consumable",
  effectType?: "irl_treat" | "heal_full" | "streak_shield" | "rosary_boost" | "xp_boost",
  effectValue?: number
): RewardCatalogItem["effect"] {
  const chosen =
    effectType ??
    (category === "irl"
      ? "irl_treat"
      : category === "consumable"
        ? "heal_full"
        : "rosary_boost");

  if (chosen === "streak_shield") {
    return { type: "streak_shield", value: Math.max(1, effectValue ?? 1) };
  }
  if (chosen === "rosary_boost" || chosen === "xp_boost") {
    return { type: chosen, value: Math.max(1, effectValue ?? 3) };
  }
  return { type: chosen };
}

export function updateRewardInCatalogList(
  catalog: RewardCatalogItem[],
  rewardId: string,
  patch: {
    title?: string;
    description?: string;
    cost_rosaries?: number;
    category?: "irl" | "relic" | "consumable";
    icon?: string;
    effect_type?: "irl_treat" | "heal_full" | "streak_shield" | "rosary_boost" | "xp_boost";
    effect_value?: number;
  }
): { ok: true; nextCatalog: RewardCatalogItem[]; reward: RewardCatalogItem } | { ok: false; error: string } {
  const idx = catalog.findIndex((item) => item.id === rewardId);
  if (idx === -1) {
    return { ok: false, error: "Reward not found in Shrine catalog." };
  }

  const existing = catalog[idx];
  const nextCategory = patch.category ?? existing.category;
  const nextEffect =
    patch.effect_type !== undefined || patch.category !== undefined || patch.effect_value !== undefined
      ? buildRewardEffect(
          nextCategory,
          patch.effect_type ?? (patch.category ? undefined : existing.effect?.type),
          patch.effect_value ?? existing.effect?.value
        )
      : existing.effect;

  const updated: RewardCatalogItem = {
    ...existing,
    ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
    ...(patch.description !== undefined ? { description: patch.description.trim() } : {}),
    ...(patch.cost_rosaries !== undefined
      ? { cost_rosaries: Math.max(5, Math.round(patch.cost_rosaries)) }
      : {}),
    category: nextCategory,
    ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
    effect: nextEffect,
  };

  const nextCatalog = catalog.map((item, i) => (i === idx ? updated : item));
  return { ok: true, nextCatalog, reward: updated };
}

export function deleteRewardFromCatalogList(
  catalog: RewardCatalogItem[],
  rewardId: string
): { ok: true; nextCatalog: RewardCatalogItem[]; removed: RewardCatalogItem } | { ok: false; error: string } {
  const removed = catalog.find((item) => item.id === rewardId);
  if (!removed) {
    return { ok: false, error: "Reward not found in Shrine catalog." };
  }
  return {
    ok: true,
    nextCatalog: catalog.filter((item) => item.id !== rewardId),
    removed,
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function deepMergeRecord<T extends Record<string, unknown>>(
  base: T,
  patch: Record<string, unknown>
): T {
  const result: Record<string, unknown> = { ...base };
  for (const [key, val] of Object.entries(patch)) {
    if (val === undefined) continue;
    if (isPlainRecord(val) && isPlainRecord(result[key])) {
      result[key] = deepMergeRecord(
        result[key] as Record<string, unknown>,
        val
      );
    } else {
      result[key] = val;
    }
  }
  return result as T;
}

export function buildResetStats(): PlayerStats {
  return {
    level: 1,
    xp: 0,
    xp_to_next: xpRequiredForLevel(1),
    hp: 5,
    max_hp: 5,
    rosaries: 0,
    silk: 0,
    max_silk: 100,
    streak_days: 0,
    best_streak_days: 0,
    quests_completed: 0,
    bosses_vanquished: 0,
    pomodoros_completed: 0,
    focus_minutes_total: 0,
    last_tick_at: null,
    last_daily_reset_date: null,
    last_active_date: null,
    rank_title: "Apprentice",
  };
}
