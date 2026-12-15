import { z } from "zod";

export const createQuestSchema = z.object({
  title: z.string().min(1, "title is required").max(500),
  description: z.string().max(4000).nullable().optional(),
  due_at: z.string().datetime({ offset: true }).nullable().optional().or(z.string().min(1).nullable().optional()),
  tags: z.array(z.string().max(64)).max(25).optional(),
  quest_type: z.string().min(1).max(32).optional(),
  game_data: z.record(z.unknown()).optional(),
  push_to_notion_source_id: z.string().uuid().nullable().optional(),
});

export const patchQuestSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  description: z.string().max(4000).nullable().optional(),
  due_at: z.string().nullable().optional(),
  tags: z.array(z.string().max(64)).max(25).optional(),
  quest_type: z.string().min(1).max(32).optional(),
  game_data: z.record(z.unknown()).optional(),
  status: z.enum(["active", "completed", "failed", "archived"]).optional(),
});

export const upsertNotionSourceSchema = z.object({
  notion_db_id: z.string().min(1, "notion_db_id is required"),
  label: z.string().min(1, "label is required").max(120),
  property_map: z
    .object({
      title: z.string().min(1),
      due_date: z.string().nullable().optional(),
      status: z.string().nullable().optional(),
      status_type: z.enum(["status", "select", "checkbox"]).optional(),
      done_values: z.array(z.string()).optional(),
      active_value: z.string().optional(),
      done_value: z.string().optional(),
      tags: z.string().nullable().optional(),
      url: z.string().nullable().optional(),
      description: z.string().nullable().optional(),
      archived: z.string().nullable().optional(),
    })
    .passthrough(),
  default_game_config: z.record(z.unknown()).optional(),
  sync_enabled: z.boolean().optional(),
});

export const syncNotionBodySchema = z.object({
  source_id: z.string().uuid().optional(),
});

export const startPomodoroSchema = z.object({
  mode: z.enum(["focus", "short_break", "long_break"]).default("focus"),
  duration_minutes: z.number().int().min(1).max(180).optional(),
  quest_id: z.string().uuid().nullable().optional(),
});

export const completePomodoroSchema = z.object({
  mode: z.enum(["focus", "short_break", "long_break"]).optional(),
  duration_minutes: z.number().int().min(1).max(180).optional(),
  quest_id: z.string().uuid().nullable().optional(),
});

export const redeemRewardSchema = z.object({
  reward_id: z.string().min(1),
});

export const consumeInventorySchema = z.object({
  entry_id: z.string().min(1),
});

export const createCustomRewardSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(400).default(""),
  cost_rosaries: z.number().int().min(5).max(10000),
  category: z.enum(["irl", "relic", "consumable"]).default("irl"),
  icon: z.string().max(32).optional(),
  effect_type: z
    .enum(["irl_treat", "heal_full", "streak_shield", "rosary_boost", "xp_boost"])
    .optional(),
  effect_value: z.number().int().min(1).max(20).optional(),
});

export const updateRewardSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  description: z.string().max(400).optional(),
  cost_rosaries: z.number().int().min(5).max(10000).optional(),
  category: z.enum(["irl", "relic", "consumable"]).optional(),
  icon: z.string().max(32).optional(),
  effect_type: z
    .enum(["irl_treat", "heal_full", "streak_shield", "rosary_boost", "xp_boost"])
    .optional(),
  effect_value: z.number().int().min(1).max(20).optional(),
});

export const freezeModeSchema = z.object({
  enabled: z.boolean(),
  reason: z.string().max(160).nullable().optional(),
  until: z.string().nullable().optional(),
});

export const upsertNotionQuestItemSchema = z.object({
  notion_page_id: z.string().min(1, "notion_page_id is required"),
  notion_source_id: z.string().uuid().nullable().optional(),
  title: z.string().min(1, "title is required").max(500),
  description: z.string().max(4000).nullable().optional(),
  status: z.enum(["active", "completed", "archived"]).default("active"),
  due_at: z.string().nullable().optional(),
  tags: z.array(z.string().max(64)).max(50).optional(),
  quest_type: z.string().min(1).max(32).optional(),
  game_data: z.record(z.unknown()).optional(),
  notion_last_edited_at: z.string().nullable().optional(),
});

export const upsertNotionQuestsBodySchema = z.union([
  z.object({
    items: z.array(upsertNotionQuestItemSchema).max(500),
  }),
  upsertNotionQuestItemSchema,
]);

export const deleteNotionQuestsSchema = z.object({
  notion_page_ids: z.array(z.string().min(1)).max(500),
});

export const patchPlayerStateSchema = z.object({
  stats: z.record(z.unknown()).optional(),
  inventory: z
    .object({
      items: z.array(z.unknown()).optional(),
      buffs: z.array(z.unknown()).optional(),
    })
    .passthrough()
    .optional(),
  config: z.record(z.unknown()).optional(),
});

export const silkAbilitySchema = z.object({
  ability_id: z.enum(["bind_heal", "rosary_surge", "xp_surge", "boss_rend"]),
  quest_id: z.string().uuid().nullable().optional(),
});

export const reorderRewardsSchema = z.object({
  ordered_ids: z.array(z.string().min(1)).min(1),
});
