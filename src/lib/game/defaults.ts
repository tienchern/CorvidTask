import type {
  PlayerConfig,
  PlayerInventory,
  PlayerStats,
  RewardCatalogItem,
  SilkAbilityDef,
} from "@/lib/types";

export const SILK_ABILITIES: SilkAbilityDef[] = [
  {
    id: "bind_heal",
    title: "Bind Vitality",
    description: "Mend +1 HP when below max Vitality.",
    cost_silk: 50,
  },
  {
    id: "rosary_surge",
    title: "Rosary Surge",
    description: "+35% Rosaries on your next 2 quest or Focus completions.",
    cost_silk: 40,
  },
  {
    id: "xp_surge",
    title: "Insight Surge",
    description: "+40% XP on your next 2 quest or Focus completions.",
    cost_silk: 40,
  },
  {
    id: "boss_rend",
    title: "Boss Rend",
    description: "Deal 35 HP damage directly to an active Boss Trial.",
    cost_silk: 60,
  },
];

export const DEFAULT_REWARDS_CATALOG: RewardCatalogItem[] = [
  {
    id: "irl-tea-ritual",
    title: "Artisan Brew",
    description: "Claim a guilt-free coffee, tea, or sweet treat IRL.",
    cost_rosaries: 110,
    category: "irl",
    icon: "coffee",
    effect: { type: "irl_treat" },
  },
  {
    id: "irl-leisure-hour",
    title: "Leisure Hour",
    description: "One full hour of guilt-free gaming, shows, or downtime.",
    cost_rosaries: 220,
    category: "irl",
    icon: "gamepad",
    effect: { type: "irl_treat" },
  },
  {
    id: "irl-feast-night",
    title: "Feast Night",
    description: "Order your favorite takeout or enjoy a special meal reward.",
    cost_rosaries: 500,
    category: "irl",
    icon: "sparkles",
    effect: { type: "irl_treat" },
  },
  {
    id: "relic-mask-shard",
    title: "Vitality Tonic",
    description: "Consume to restore your Vitality back to full HP.",
    cost_rosaries: 70,
    category: "consumable",
    icon: "heart",
    effect: { type: "heal_full" },
  },
  {
    id: "relic-fractured-mask",
    title: "Aegis Charm",
    description: "Absorbs the next overdue HP penalty or streak break automatically.",
    cost_rosaries: 55,
    category: "relic",
    icon: "shield",
    effect: { type: "streak_shield", value: 1 },
  },
  {
    id: "relic-magnetite-brooch",
    title: "Gilded Brooch",
    description: "+35% Rosary yield on your next 3 completed quests or Pomodoros.",
    cost_rosaries: 90,
    category: "relic",
    icon: "gem",
    effect: { type: "rosary_boost", value: 3 },
  },
  {
    id: "relic-silk-spool",
    title: "Focus Lens",
    description: "+40% XP earned on your next 3 completed quests or Pomodoros.",
    cost_rosaries: 75,
    category: "relic",
    icon: "zap",
    effect: { type: "xp_boost", value: 3 },
  },
];

export const DEFAULT_PLAYER_STATS: PlayerStats = {
  level: 1,
  xp: 0,
  xp_to_next: 100,
  hp: 5,
  max_hp: 5,
  rosaries: 50,
  silk: 30,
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

export const DEFAULT_PLAYER_INVENTORY: PlayerInventory = {
  items: [],
  buffs: [],
};

export const DEFAULT_PLAYER_CONFIG: PlayerConfig = {
  pomodoro_focus_minutes: 25,
  pomodoro_short_break_minutes: 5,
  pomodoro_long_break_minutes: 15,
  active_pomodoro: null,
  rewards_catalog: DEFAULT_REWARDS_CATALOG,
  overdue_hp_penalty: 1,
  daily_reset_hour: 4,
  freeze_mode: {
    enabled: false,
    frozen_at: null,
    until: null,
    reason: null,
  },
};
