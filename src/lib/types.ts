export type QuestSource = "notion" | "native";
export type QuestStatus = "active" | "completed" | "failed" | "archived";
export type QuestType = "main" | "side" | "daily" | "boss" | string;
export type EventActor = "user" | "hermes" | "sync" | "cron";
export type RecurrenceFrequency = "daily" | "weekly" | "monthly";

export interface QuestRecurrence {
  enabled: boolean;
  frequency: RecurrenceFrequency;
  interval: number;
  days_of_week?: number[]; // 0 (Sun) - 6 (Sat)
  day_of_month?: number; // 1 - 31
  reset_time: string; // "HH:MM" (24h local time)
  timezone?: string;
  tz_offset_minutes?: number;
}

export interface NotionPropertyMap {
  title: string;
  due_date?: string | null;
  status?: string | null;
  status_type?: "status" | "select" | "checkbox";
  done_values?: string[];
  active_value?: string;
  done_value?: string;
  tags?: string | null;
  url?: string | null;
  description?: string | null;
  archived?: string | null;
}

export interface DefaultGameConfig {
  quest_type?: QuestType;
  difficulty?: number;
  tags?: string[];
  [key: string]: unknown;
}

export interface NotionSourceRecord {
  id: string;
  notion_db_id: string;
  label: string;
  property_map: NotionPropertyMap;
  default_game_config: DefaultGameConfig;
  sync_enabled: boolean;
  last_synced_at: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface QuestWorkLogEntry {
  id: string;
  completed_at: string;
  duration_minutes: number;
  mode: "focus" | "short_break" | "long_break";
  boss_damage?: number;
  boss_cycle_broken?: boolean;
  xp_earned?: number;
  rosaries_earned?: number;
}

export interface QuestChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface QuestGameData {
  difficulty?: number;
  xp_reward?: number;
  rosary_reward?: number;
  silk_reward?: number;
  boss_hp?: number;
  boss_max_hp?: number;
  boss_cycles_completed?: number;
  parent_boss_id?: string | null;
  checklist?: QuestChecklistItem[];
  pomodoro_sessions_completed?: number;
  pomodoro_minutes_logged?: number;
  work_log?: QuestWorkLogEntry[];
  recurrence?: QuestRecurrence | null;
  next_recurrence_at?: string | null;
  last_recurred_at?: string | null;
  start_at?: string | null;
  lead_days?: number | null;
  triaged?: boolean;
  pinned?: boolean;
  notion_url?: string | null;
  last_notion_push_error?: string | null;
  overdue_penalized_at?: string | null;
  [key: string]: unknown;
}

export interface QuestRecord {
  id: string;
  source: QuestSource;
  notion_page_id: string | null;
  notion_source_id: string | null;
  title: string;
  description: string | null;
  status: QuestStatus;
  due_at: string | null;
  tags: string[];
  quest_type: QuestType;
  game_data: QuestGameData;
  notion_last_edited_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlayerStats {
  level: number;
  xp: number;
  xp_to_next: number;
  hp: number;
  max_hp: number;
  rosaries: number;
  silk: number;
  max_silk: number;
  streak_days: number;
  best_streak_days: number;
  quests_completed: number;
  bosses_vanquished: number;
  pomodoros_completed: number;
  focus_minutes_total: number;
  last_tick_at?: string | null;
  last_daily_reset_date?: string | null;
  last_active_date?: string | null;
  rank_title?: string;
  [key: string]: unknown;
}

export interface RewardEffect {
  type: "heal_full" | "streak_shield" | "rosary_boost" | "xp_boost" | "irl_treat";
  value?: number;
}

export interface RewardCatalogItem {
  id: string;
  title: string;
  description: string;
  cost_rosaries: number;
  category: "irl" | "relic" | "consumable";
  icon?: string;
  effect?: RewardEffect;
}

export interface InventoryEntry {
  id: string;
  reward_id: string;
  title: string;
  description: string;
  category: "irl" | "relic" | "consumable";
  quantity: number;
  acquired_at: string;
  effect?: RewardEffect;
}

export type SilkAbilityId = "bind_heal" | "rosary_surge" | "xp_surge" | "boss_rend";

export interface SilkAbilityDef {
  id: SilkAbilityId;
  title: string;
  description: string;
  cost_silk: number;
}

export interface ActiveBuff {
  id: string;
  type: "streak_shield" | "rosary_boost" | "xp_boost";
  label: string;
  remaining_uses: number;
  multiplier?: number;
}

export interface PlayerInventory {
  items: InventoryEntry[];
  buffs: ActiveBuff[];
  [key: string]: unknown;
}

export interface ActivePomodoroState {
  id: string;
  mode: "focus" | "short_break" | "long_break";
  duration_minutes: number;
  started_at: string;
  ends_at: string;
  quest_id: string | null;
  quest_title?: string | null;
}

export interface FreezeModeConfig {
  enabled: boolean;
  frozen_at: string | null;
  until: string | null;
  reason: string | null;
}

export interface PlayerConfig {
  pomodoro_focus_minutes: number;
  pomodoro_short_break_minutes: number;
  pomodoro_long_break_minutes: number;
  active_pomodoro: ActivePomodoroState | null;
  rewards_catalog: RewardCatalogItem[];
  overdue_hp_penalty: number;
  daily_reset_hour: number;
  freeze_mode: FreezeModeConfig;
  [key: string]: unknown;
}

export interface PlayerStateRecord {
  id: string;
  stats: PlayerStats;
  inventory: PlayerInventory;
  config: PlayerConfig;
  updated_at: string;
}

export interface EventLogRecord {
  id: string;
  event_type: string;
  actor: EventActor;
  quest_id: string | null;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiError {
  ok: false;
  error: string;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;
