import type {
  PlayerConfig,
  PlayerInventory,
  PlayerStats,
  RewardCatalogItem,
} from "@/lib/types";

export const DEFAULT_REWARDS_CATALOG: RewardCatalogItem[] = [
  {
    id: "irl-tea-ritual",
    title: "Bellhart Brew",
    description: "Claim a guilt-free artisan coffee, tea, or sweet treat IRL.",
    cost_rosaries: 45,
    category: "irl",
    icon: "coffee",
    effect: { type: "irl_treat" },
  },
  {
    id: "irl-leisure-hour",
    title: "Bench Rest (1 Hour)",
    description: "One full hour of guilt-free gaming, anime, or leisure.",
    cost_rosaries: 90,
    category: "irl",
    icon: "gamepad",
    effect: { type: "irl_treat" },
  },
  {
    id: "irl-feast-night",
    title: "Citadel Feast",
    description: "Order your favorite takeout or enjoy a special meal reward.",
    cost_rosaries: 220,
    category: "irl",
    icon: "sparkles",
    effect: { type: "irl_treat" },
  },
  {
    id: "relic-mask-shard",
    title: "Shell Balm",
    description: "Consume to mend all fractured Shell Masks back to full HP.",
    cost_rosaries: 40,
    category: "consumable",
    icon: "heart",
    effect: { type: "heal_full" },
  },
  {
    id: "relic-fractured-mask",
    title: "Fractured Mask",
    description: "Absorbs the next overdue HP penalty or streak break automatically.",
    cost_rosaries: 75,
    category: "relic",
    icon: "shield",
    effect: { type: "streak_shield", value: 1 },
  },
  {
    id: "relic-magnetite-brooch",
    title: "Magnetite Brooch",
    description: "+35% Rosary yield on your next 3 completed quests or Pomodoros.",
    cost_rosaries: 85,
    category: "relic",
    icon: "gem",
    effect: { type: "rosary_boost", value: 3 },
  },
  {
    id: "relic-silk-spool",
    title: "Gilded Silk Spool",
    description: "+40% XP earned on your next 3 completed quests or Pomodoros.",
    cost_rosaries: 95,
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
  rank_title: "Mossbound Pilgrim",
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
};
