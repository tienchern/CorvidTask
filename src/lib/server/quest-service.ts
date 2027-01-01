import {
  applyEngineTick,
  applyPomodoroCompletion,
  applyQuestCompletion,
  applyQuestFailure,
  applySilkAbility,
  applySilkBind,
  buildResetStats,
  buildRewardEffect,
  collectDueRecurringQuests,
  computeElapsedPomodoroMinutes,
  consumeInventoryEntry,
  deepMergeRecord,
  deleteRewardFromCatalogList,
  hydratePlayerState,
  normalizeQuestGameData,
  redeemRewardFromCatalog,
  updateRewardInCatalogList,
} from "@/lib/game/mechanics";
import { computeNextRecurrenceAt } from "@/lib/game/recurrence";
import { createNotionPage, updateNotionPage } from "@/lib/notion/client";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type {
  ActivePomodoroState,
  DefaultGameConfig,
  EventActor,
  EventLogRecord,
  NotionPropertyMap,
  NotionSourceRecord,
  PlayerStateRecord,
  QuestGameData,
  QuestRecord,
  QuestStatus,
  QuestType,
  RewardCatalogItem,
  SilkAbilityId,
} from "@/lib/types";

export class ServiceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function appendEvent(params: {
  eventType: string;
  actor: EventActor;
  questId?: string | null;
  payload?: Record<string, unknown>;
}) {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("event_log").insert({
    event_type: params.eventType,
    actor: params.actor,
    quest_id: params.questId ?? null,
    payload: params.payload ?? {},
  });
  if (error) {
    console.error("[event_log] insert error:", error.message);
  }
}

export async function ensurePlayerState(): Promise<PlayerStateRecord> {
  const supabase = getSupabaseAdmin();
  const { data: rows, error } = await supabase
    .from("player_state")
    .select("*")
    .order("updated_at", { ascending: true })
    .limit(1);

  if (error) {
    throw new ServiceError(`Failed to load player_state: ${error.message}`, 500);
  }

  if (rows && rows.length > 0) {
    const row = rows[0] as PlayerStateRecord;
    const hydrated = hydratePlayerState(row);
    return {
      ...row,
      stats: hydrated.stats,
      inventory: hydrated.inventory,
      config: hydrated.config,
    };
  }

  const initial = hydratePlayerState(null);
  const { data: created, error: insertError } = await supabase
    .from("player_state")
    .insert({
      stats: initial.stats,
      inventory: initial.inventory,
      config: initial.config,
    })
    .select("*")
    .single();

  if (insertError || !created) {
    throw new ServiceError(
      `Failed to initialize player_state: ${insertError?.message ?? "unknown"}`,
      500
    );
  }

  return created as PlayerStateRecord;
}

export async function savePlayerState(
  id: string,
  patch: Partial<Pick<PlayerStateRecord, "stats" | "inventory" | "config">>
): Promise<PlayerStateRecord> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("player_state")
    .update({
      ...(patch.stats !== undefined ? { stats: patch.stats } : {}),
      ...(patch.inventory !== undefined ? { inventory: patch.inventory } : {}),
      ...(patch.config !== undefined ? { config: patch.config } : {}),
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error || !data) {
    throw new ServiceError(
      `Failed to save player_state: ${error?.message ?? "unknown"}`,
      500
    );
  }

  const hydrated = hydratePlayerState(data as PlayerStateRecord);
  return {
    ...(data as PlayerStateRecord),
    stats: hydrated.stats,
    inventory: hydrated.inventory,
    config: hydrated.config,
  };
}

export async function listQuests(filters?: {
  status?: QuestStatus | "all";
  excludeArchived?: boolean;
  source?: "notion" | "native" | "all";
  quest_type?: string;
  tag?: string;
  due_before?: string;
  limit?: number;
}): Promise<QuestRecord[]> {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from("quests")
    .select("*")
    .order("due_at", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (filters?.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  } else if (filters?.excludeArchived) {
    query = query.neq("status", "archived");
  }
  if (filters?.source && filters.source !== "all") {
    query = query.eq("source", filters.source);
  }
  if (filters?.quest_type && filters.quest_type !== "all") {
    query = query.eq("quest_type", filters.quest_type);
  }
  if (filters?.tag) {
    query = query.contains("tags", [filters.tag]);
  }
  if (filters?.due_before) {
    query = query.lte("due_at", filters.due_before);
  }

  const limit = Math.min(200, Math.max(1, filters?.limit ?? 50));
  query = query.limit(limit);

  const { data, error } = await query;
  if (error) {
    throw new ServiceError(`Failed to list quests: ${error.message}`, 500);
  }
  return (data ?? []) as QuestRecord[];
}

export async function getQuestById(id: string): Promise<QuestRecord | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("quests")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new ServiceError(`Failed to fetch quest: ${error.message}`, 500);
  }
  return (data as QuestRecord | null) ?? null;
}

export function triggerNonBlockingNotionPush(
  quest: QuestRecord,
  fields: {
    title?: string;
    description?: string | null;
    due_at?: string | null;
    tags?: string[];
    isDone?: boolean;
    isArchived?: boolean;
  },
  actor: EventActor
) {
  if (quest.source !== "notion" || !quest.notion_page_id || !quest.notion_source_id) {
    return;
  }

  const runPush = async () => {
    const supabase = getSupabaseAdmin();
    try {
      const { data: src, error: srcErr } = await supabase
        .from("notion_sources")
        .select("*")
        .eq("id", quest.notion_source_id)
        .maybeSingle();

      if (srcErr || !src) {
        throw new Error(srcErr?.message ?? "Notion source mapping not found.");
      }

      const source = src as NotionSourceRecord;
      const updated = await updateNotionPage({
        notionPageId: quest.notion_page_id!,
        propertyMap: source.property_map,
        fields,
      });

      await supabase
        .from("quests")
        .update({
          notion_last_edited_at: updated.last_edited_time ?? new Date().toISOString(),
          game_data: {
            ...quest.game_data,
            last_notion_push_error: null,
          },
        })
        .eq("id", quest.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await appendEvent({
        eventType: "notion_push_error",
        actor,
        questId: quest.id,
        payload: {
          notion_page_id: quest.notion_page_id,
          error: message,
          attempted_fields: fields,
        },
      });
      await supabase
        .from("quests")
        .update({
          game_data: {
            ...quest.game_data,
            last_notion_push_error: message,
          },
        })
        .eq("id", quest.id);
    }
  };

  // Fire asynchronously without blocking the user or agent response
  void runPush();
}

export async function createQuest(
  input: {
    title: string;
    description?: string | null;
    due_at?: string | null;
    tags?: string[];
    quest_type?: QuestType;
    game_data?: QuestGameData;
    push_to_notion_source_id?: string | null;
  },
  actor: EventActor
): Promise<QuestRecord> {
  const supabase = getSupabaseAdmin();
  const questType = input.quest_type ?? "side";
  let gameData = normalizeQuestGameData(questType, input.game_data);

  let source: "native" | "notion" = "native";
  let notionPageId: string | null = null;
  let notionSourceId: string | null = null;
  let notionLastEditedAt: string | null = null;

  if (input.push_to_notion_source_id) {
    const { data: srcRow, error: srcErr } = await supabase
      .from("notion_sources")
      .select("*")
      .eq("id", input.push_to_notion_source_id)
      .maybeSingle();

    if (srcErr || !srcRow) {
      throw new ServiceError("Target Notion source not found.", 404);
    }

    const notionSource = srcRow as NotionSourceRecord;
    const createdPage = await createNotionPage({
      notionDbId: notionSource.notion_db_id,
      propertyMap: notionSource.property_map,
      title: input.title,
      description: input.description ?? null,
      due_at: input.due_at ?? null,
      tags: input.tags ?? [],
    });

    source = "notion";
    notionPageId = createdPage.id;
    notionSourceId = notionSource.id;
    notionLastEditedAt = createdPage.last_edited_time ?? new Date().toISOString();
    gameData = {
      ...gameData,
      notion_url: createdPage.url ?? null,
    };
  }

  const { data: created, error } = await supabase
    .from("quests")
    .insert({
      source,
      notion_page_id: notionPageId,
      notion_source_id: notionSourceId,
      title: input.title.trim(),
      description: input.description ?? null,
      status: "active",
      due_at: input.due_at ?? null,
      tags: input.tags ?? [],
      quest_type: questType,
      game_data: gameData,
      notion_last_edited_at: notionLastEditedAt,
    })
    .select("*")
    .single();

  if (error || !created) {
    throw new ServiceError(
      `Failed to create quest: ${error?.message ?? "unknown"}`,
      500
    );
  }

  const quest = created as QuestRecord;
  await appendEvent({
    eventType: "quest_created",
    actor,
    questId: quest.id,
    payload: {
      title: quest.title,
      source: quest.source,
      quest_type: quest.quest_type,
      notion_page_id: quest.notion_page_id,
    },
  });

  return quest;
}

export async function updateQuest(
  id: string,
  patch: Partial<{
    title: string;
    description: string | null;
    due_at: string | null;
    tags: string[];
    quest_type: QuestType;
    game_data: QuestGameData;
    status: QuestStatus;
  }>,
  actor: EventActor
): Promise<{
  quest: QuestRecord;
  playerState?: PlayerStateRecord;
}> {
  const existing = await getQuestById(id);
  if (!existing) {
    throw new ServiceError("Quest not found.", 404);
  }

  if (patch.status === "completed" && existing.status !== "completed") {
    const res = await completeQuest(id, actor);
    // Apply any additional metadata edits alongside completion
    const hasMetaPatch =
      patch.title !== undefined ||
      patch.description !== undefined ||
      patch.due_at !== undefined ||
      patch.tags !== undefined ||
      patch.quest_type !== undefined ||
      patch.game_data !== undefined;
    if (!hasMetaPatch) {
      return { quest: res.quest, playerState: res.playerState };
    }
  }

  if (patch.status === "failed" && existing.status !== "failed") {
    const res = await failQuest(id, actor);
    return { quest: res.quest, playerState: res.playerState };
  }

  const nextType = patch.quest_type ?? existing.quest_type;
  let mergedGameData =
    patch.game_data !== undefined || patch.quest_type !== undefined
      ? normalizeQuestGameData(nextType, {
          ...existing.game_data,
          ...(patch.game_data ?? {}),
        })
      : { ...existing.game_data };

  const resultingStatus = patch.status ?? existing.status;
  if (patch.status === "active") {
    mergedGameData = {
      ...mergedGameData,
      next_recurrence_at: null,
      overdue_penalized_at: null,
    };
  } else if (
    resultingStatus === "completed" &&
    nextType === "daily" &&
    existing.source === "native" &&
    (patch.game_data !== undefined || patch.quest_type !== undefined)
  ) {
    if (mergedGameData.recurrence?.enabled) {
      mergedGameData = {
        ...mergedGameData,
        next_recurrence_at: computeNextRecurrenceAt(
          existing.completed_at ?? new Date().toISOString(),
          mergedGameData.recurrence
        ),
      };
    } else if (mergedGameData.recurrence && !mergedGameData.recurrence.enabled) {
      mergedGameData = {
        ...mergedGameData,
        next_recurrence_at: null,
      };
    }
  }

  const updateFields: Record<string, unknown> = {};
  if (patch.title !== undefined) updateFields.title = patch.title.trim();
  if (patch.description !== undefined) updateFields.description = patch.description;
  if (patch.due_at !== undefined) updateFields.due_at = patch.due_at;
  if (patch.tags !== undefined) updateFields.tags = patch.tags;
  if (patch.quest_type !== undefined) updateFields.quest_type = patch.quest_type;
  if (
    patch.game_data !== undefined ||
    patch.quest_type !== undefined ||
    patch.status === "active"
  ) {
    updateFields.game_data = mergedGameData;
  }
  if (patch.status !== undefined) {
    updateFields.status = patch.status;
    if (patch.status === "active") {
      updateFields.completed_at = null;
    }
  }

  const supabase = getSupabaseAdmin();
  const { data: updated, error } = await supabase
    .from("quests")
    .update(updateFields)
    .eq("id", id)
    .select("*")
    .single();

  if (error || !updated) {
    throw new ServiceError(
      `Failed to update quest: ${error?.message ?? "unknown"}`,
      500
    );
  }

  const quest = updated as QuestRecord;

  await appendEvent({
    eventType: "quest_updated",
    actor,
    questId: quest.id,
    payload: { updated_fields: Object.keys(updateFields) },
  });

  if (quest.source === "notion") {
    triggerNonBlockingNotionPush(
      quest,
      {
        ...(patch.title !== undefined ? { title: quest.title } : {}),
        ...(patch.description !== undefined ? { description: quest.description } : {}),
        ...(patch.due_at !== undefined ? { due_at: quest.due_at } : {}),
        ...(patch.tags !== undefined ? { tags: quest.tags } : {}),
        ...(patch.status !== undefined ? { isDone: quest.status === "completed" } : {}),
      },
      actor
    );
  }

  return { quest };
}

export async function completeQuest(
  id: string,
  actor: EventActor,
  options?: { skipNotionPush?: boolean }
): Promise<{
  quest: QuestRecord;
  playerState: PlayerStateRecord;
  alreadyCompleted: boolean;
  rewards?: { xp: number; rosaries: number; silk: number; appliedBuffs: string[] };
  leveledUp?: boolean;
}> {
  const existing = await getQuestById(id);
  if (!existing) {
    throw new ServiceError("Quest not found.", 404);
  }

  const playerState = await ensurePlayerState();

  if (existing.status === "completed") {
    return {
      quest: existing,
      playerState,
      alreadyCompleted: true,
    };
  }

  const nowIso = new Date().toISOString();
  const nextGameData: QuestGameData = { ...existing.game_data };
  if (existing.quest_type === "boss" && typeof nextGameData.boss_hp === "number") {
    nextGameData.boss_hp = 0;
  }
  if (existing.quest_type === "daily" && existing.source === "native") {
    if (nextGameData.recurrence?.enabled) {
      nextGameData.next_recurrence_at = computeNextRecurrenceAt(
        nowIso,
        nextGameData.recurrence
      );
    } else if (nextGameData.recurrence) {
      nextGameData.next_recurrence_at = null;
    }
  }

  const supabase = getSupabaseAdmin();
  const { data: updatedQuest, error } = await supabase
    .from("quests")
    .update({
      status: "completed",
      completed_at: nowIso,
      game_data: nextGameData,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error || !updatedQuest) {
    throw new ServiceError(
      `Failed to complete quest: ${error?.message ?? "unknown"}`,
      500
    );
  }

  const outcome = applyQuestCompletion(
    { stats: playerState.stats, inventory: playerState.inventory },
    updatedQuest as QuestRecord,
    nowIso
  );

  const savedPlayer = await savePlayerState(playerState.id, {
    stats: outcome.nextStats,
    inventory: outcome.nextInventory,
  });

  await appendEvent({
    eventType: "quest_completed",
    actor,
    questId: id,
    payload: {
      title: existing.title,
      quest_type: existing.quest_type,
      rewards: outcome.rewards,
      leveled_up: outcome.leveledUp,
      new_level: savedPlayer.stats.level,
    },
  });

  const quest = updatedQuest as QuestRecord;
  if (quest.source === "notion" && !options?.skipNotionPush) {
    triggerNonBlockingNotionPush(quest, { isDone: true }, actor);
  }

  return {
    quest,
    playerState: savedPlayer,
    alreadyCompleted: false,
    rewards: outcome.rewards,
    leveledUp: outcome.leveledUp,
  };
}

export async function failQuest(
  id: string,
  actor: EventActor
): Promise<{
  quest: QuestRecord;
  playerState: PlayerStateRecord;
  alreadyFailed: boolean;
  damage: number;
  shielded: boolean;
  shellFractured: boolean;
}> {
  const existing = await getQuestById(id);
  if (!existing) {
    throw new ServiceError("Quest not found.", 404);
  }

  const playerState = await ensurePlayerState();

  if (existing.status === "failed") {
    return {
      quest: existing,
      playerState,
      alreadyFailed: true,
      damage: 0,
      shielded: false,
      shellFractured: false,
    };
  }

  const supabase = getSupabaseAdmin();
  const { data: updatedQuest, error } = await supabase
    .from("quests")
    .update({ status: "failed" })
    .eq("id", id)
    .select("*")
    .single();

  if (error || !updatedQuest) {
    throw new ServiceError(
      `Failed to mark quest failed: ${error?.message ?? "unknown"}`,
      500
    );
  }

  const outcome = applyQuestFailure(
    { stats: playerState.stats, inventory: playerState.inventory },
    updatedQuest as QuestRecord
  );

  const savedPlayer = await savePlayerState(playerState.id, {
    stats: outcome.nextStats,
    inventory: outcome.nextInventory,
  });

  await appendEvent({
    eventType: "quest_failed",
    actor,
    questId: id,
    payload: {
      title: existing.title,
      quest_type: existing.quest_type,
      damage: outcome.damage,
      shielded: outcome.shielded,
      shell_fractured: outcome.shellFractured,
      rosaries_lost: outcome.rosariesLost,
    },
  });

  const quest = updatedQuest as QuestRecord;
  if (quest.source === "notion") {
    triggerNonBlockingNotionPush(quest, { isArchived: true }, actor);
  }

  return {
    quest,
    playerState: savedPlayer,
    alreadyFailed: false,
    damage: outcome.damage,
    shielded: outcome.shielded,
    shellFractured: outcome.shellFractured,
  };
}

export async function startPomodoroSession(
  input: {
    mode: "focus" | "short_break" | "long_break";
    duration_minutes?: number;
    quest_id?: string | null;
  },
  actor: EventActor
): Promise<PlayerStateRecord> {
  const playerState = await ensurePlayerState();
  const defaultDuration =
    input.mode === "focus"
      ? playerState.config.pomodoro_focus_minutes
      : input.mode === "short_break"
        ? playerState.config.pomodoro_short_break_minutes
        : playerState.config.pomodoro_long_break_minutes;

  const durationMinutes = Math.min(
    180,
    Math.max(1, Math.round(input.duration_minutes ?? defaultDuration))
  );

  let questTitle: string | null = null;
  let questId: string | null = input.quest_id ?? null;
  if (questId) {
    const q = await getQuestById(questId);
    if (!q || q.status !== "active") {
      questId = null;
    } else {
      questTitle = q.title;
    }
  }

  const now = Date.now();
  const activePomodoro: ActivePomodoroState = {
    id: `pomo-${now}`,
    mode: input.mode,
    duration_minutes: durationMinutes,
    started_at: new Date(now).toISOString(),
    ends_at: new Date(now + durationMinutes * 60_000).toISOString(),
    quest_id: questId,
    quest_title: questTitle,
  };

  const saved = await savePlayerState(playerState.id, {
    config: {
      ...playerState.config,
      active_pomodoro: activePomodoro,
    },
  });

  await appendEvent({
    eventType: "pomodoro_started",
    actor,
    questId,
    payload: {
      mode: input.mode,
      duration_minutes: durationMinutes,
      quest_title: questTitle,
    },
  });

  return saved;
}

export async function completePomodoroSession(
  input: {
    mode?: "focus" | "short_break" | "long_break";
    duration_minutes?: number;
    quest_id?: string | null;
  },
  actor: EventActor
): Promise<{
  playerState: PlayerStateRecord;
  boundQuest: QuestRecord | null;
  elapsedMinutes: number;
  rewards: { xp: number; rosaries: number; silk: number; hpHealed: number; appliedBuffs: string[] };
  bossDamage: number;
  bossCycleBroken: boolean;
  bossCyclesBroken: number;
  bossCyclesCompleted: number;
  leveledUp: boolean;
}> {
  const playerState = await ensurePlayerState();
  const active = playerState.config.active_pomodoro;
  const nowIso = new Date().toISOString();

  const mode = input.mode ?? active?.mode ?? "focus";
  const scheduledDuration = active?.duration_minutes ?? Math.min(
    180,
    Math.max(
      1,
      Math.round(input.duration_minutes ?? playerState.config.pomodoro_focus_minutes)
    )
  );
  const durationMinutes = active
    ? computeElapsedPomodoroMinutes(active, nowIso)
    : Math.min(
        180,
        Math.max(
          1,
          Math.round(input.duration_minutes ?? playerState.config.pomodoro_focus_minutes)
        )
      );
  const questId = input.quest_id !== undefined ? input.quest_id : (active?.quest_id ?? null);

  let boundQuest = questId ? await getQuestById(questId) : null;

  const outcome = applyPomodoroCompletion(
    { stats: playerState.stats, inventory: playerState.inventory },
    {
      mode,
      durationMinutes,
      scheduledDurationMinutes: scheduledDuration,
      boundQuest,
      nowIso,
    }
  );

  const savedPlayer = await savePlayerState(playerState.id, {
    stats: outcome.nextStats,
    inventory: outcome.nextInventory,
    config: {
      ...playerState.config,
      active_pomodoro: null,
    },
  });

  if (boundQuest && outcome.nextQuestGameData) {
    const supabase = getSupabaseAdmin();
    const { data: updatedQ } = await supabase
      .from("quests")
      .update({ game_data: outcome.nextQuestGameData })
      .eq("id", boundQuest.id)
      .select("*")
      .single();
    if (updatedQ) {
      boundQuest = updatedQ as QuestRecord;
    }
  }

  await appendEvent({
    eventType: durationMinutes > 0 ? "pomodoro_completed" : "pomodoro_cancelled",
    actor,
    questId: boundQuest?.id ?? null,
    payload: {
      mode,
      duration_minutes: durationMinutes,
      scheduled_duration_minutes: scheduledDuration,
      rewards: outcome.rewards,
      boss_damage: outcome.bossDamage,
      boss_cycle_broken: outcome.bossCycleBroken,
      boss_cycles_completed: outcome.nextQuestGameData?.boss_cycles_completed ?? 0,
      leveled_up: outcome.leveledUp,
    },
  });

  return {
    playerState: savedPlayer,
    boundQuest,
    elapsedMinutes: durationMinutes,
    rewards: outcome.rewards,
    bossDamage: outcome.bossDamage,
    bossCycleBroken: outcome.bossCycleBroken,
    bossCyclesBroken: outcome.bossCyclesBroken,
    bossCyclesCompleted: outcome.nextQuestGameData?.boss_cycles_completed ?? 0,
    leveledUp: outcome.leveledUp,
  };
}

export async function cancelPomodoroSession(actor: EventActor): Promise<PlayerStateRecord> {
  const playerState = await ensurePlayerState();
  const active = playerState.config.active_pomodoro;
  const saved = await savePlayerState(playerState.id, {
    config: {
      ...playerState.config,
      active_pomodoro: null,
    },
  });

  if (active) {
    await appendEvent({
      eventType: "pomodoro_cancelled",
      actor,
      questId: active.quest_id,
      payload: {
        mode: active.mode,
        duration_minutes: active.duration_minutes,
      },
    });
  }

  return saved;
}

export async function redeemReward(
  rewardId: string,
  actor: EventActor
): Promise<{
  playerState: PlayerStateRecord;
  reward: RewardCatalogItem;
}> {
  const playerState = await ensurePlayerState();
  const nowIso = new Date().toISOString();
  const res = redeemRewardFromCatalog(
    {
      stats: playerState.stats,
      inventory: playerState.inventory,
      config: playerState.config,
    },
    rewardId,
    nowIso
  );

  if (!res.ok) {
    throw new ServiceError(res.error, 400);
  }

  const saved = await savePlayerState(playerState.id, {
    stats: res.nextStats,
    inventory: res.nextInventory,
  });

  await appendEvent({
    eventType: "reward_redeemed",
    actor,
    payload: {
      reward_id: res.reward.id,
      title: res.reward.title,
      cost_rosaries: res.reward.cost_rosaries,
      category: res.reward.category,
    },
  });

  return { playerState: saved, reward: res.reward };
}

export async function consumeInventoryItem(
  entryId: string,
  actor: EventActor
): Promise<{
  playerState: PlayerStateRecord;
  effectSummary: string;
}> {
  const playerState = await ensurePlayerState();
  const res = consumeInventoryEntry(
    { stats: playerState.stats, inventory: playerState.inventory },
    entryId
  );

  if (!res.ok) {
    throw new ServiceError(res.error, 404);
  }

  const saved = await savePlayerState(playerState.id, {
    stats: res.nextStats,
    inventory: res.nextInventory,
  });

  await appendEvent({
    eventType: "reward_claimed",
    actor,
    payload: {
      entry_id: entryId,
      title: res.usedItem.title,
      category: res.usedItem.category,
      effect_summary: res.effectSummary,
    },
  });

  return { playerState: saved, effectSummary: res.effectSummary };
}

export async function addCustomRewardToCatalog(
  input: {
    title: string;
    description: string;
    cost_rosaries: number;
    category?: "irl" | "relic" | "consumable";
    icon?: string;
    effect_type?: "irl_treat" | "heal_full" | "streak_shield" | "rosary_boost" | "xp_boost";
    effect_value?: number;
  },
  actor: EventActor
): Promise<{ playerState: PlayerStateRecord; reward: RewardCatalogItem }> {
  const playerState = await ensurePlayerState();
  const category = input.category ?? "irl";
  const reward: RewardCatalogItem = {
    id: `custom-${Date.now()}`,
    title: input.title.trim(),
    description: input.description.trim() || "Personal reward.",
    cost_rosaries: Math.max(5, Math.round(input.cost_rosaries)),
    category,
    icon: input.icon ?? (category === "irl" ? "sparkles" : category === "consumable" ? "heart" : "gem"),
    effect: buildRewardEffect(category, input.effect_type, input.effect_value),
  };

  const saved = await savePlayerState(playerState.id, {
    config: {
      ...playerState.config,
      rewards_catalog: [...playerState.config.rewards_catalog, reward],
    },
  });

  await appendEvent({
    eventType: "reward_catalog_added",
    actor,
    payload: {
      reward_id: reward.id,
      title: reward.title,
      cost_rosaries: reward.cost_rosaries,
      category: reward.category,
    },
  });

  return { playerState: saved, reward };
}

export async function updateRewardInCatalog(
  rewardId: string,
  patch: {
    title?: string;
    description?: string;
    cost_rosaries?: number;
    category?: "irl" | "relic" | "consumable";
    icon?: string;
    effect_type?: "irl_treat" | "heal_full" | "streak_shield" | "rosary_boost" | "xp_boost";
    effect_value?: number;
  },
  actor: EventActor
): Promise<{ playerState: PlayerStateRecord; reward: RewardCatalogItem }> {
  const playerState = await ensurePlayerState();
  const res = updateRewardInCatalogList(
    playerState.config.rewards_catalog,
    rewardId,
    patch
  );

  if (!res.ok) {
    throw new ServiceError(res.error, 404);
  }

  const saved = await savePlayerState(playerState.id, {
    config: {
      ...playerState.config,
      rewards_catalog: res.nextCatalog,
    },
  });

  await appendEvent({
    eventType: "reward_catalog_updated",
    actor,
    payload: {
      reward_id: res.reward.id,
      title: res.reward.title,
      cost_rosaries: res.reward.cost_rosaries,
    },
  });

  return { playerState: saved, reward: res.reward };
}

export async function deleteRewardFromCatalog(
  rewardId: string,
  actor: EventActor
): Promise<{ playerState: PlayerStateRecord; removed: RewardCatalogItem }> {
  const playerState = await ensurePlayerState();
  const res = deleteRewardFromCatalogList(
    playerState.config.rewards_catalog,
    rewardId
  );

  if (!res.ok) {
    throw new ServiceError(res.error, 404);
  }

  const saved = await savePlayerState(playerState.id, {
    config: {
      ...playerState.config,
      rewards_catalog: res.nextCatalog,
    },
  });

  await appendEvent({
    eventType: "reward_catalog_deleted",
    actor,
    payload: {
      reward_id: res.removed.id,
      title: res.removed.title,
    },
  });

  return { playerState: saved, removed: res.removed };
}

export async function reorderRewardsCatalog(
  orderedIds: string[],
  actor: EventActor
): Promise<{ playerState: PlayerStateRecord }> {
  const playerState = await ensurePlayerState();
  const current = playerState.config.rewards_catalog;
  const byId = new Map(current.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const nextCatalog: RewardCatalogItem[] = [];

  for (const id of orderedIds) {
    const item = byId.get(id);
    if (item && !seen.has(id)) {
      nextCatalog.push(item);
      seen.add(id);
    }
  }
  for (const item of current) {
    if (!seen.has(item.id)) {
      nextCatalog.push(item);
    }
  }

  const saved = await savePlayerState(playerState.id, {
    config: {
      ...playerState.config,
      rewards_catalog: nextCatalog,
    },
  });

  await appendEvent({
    eventType: "rewards_reordered",
    actor,
    payload: {
      ordered_ids: nextCatalog.map((i) => i.id),
    },
  });

  return { playerState: saved };
}

export async function runEngineTick(actor: EventActor) {
  const supabase = getSupabaseAdmin();
  const playerState = await ensurePlayerState();
  const nowIso = new Date().toISOString();

  const { data: questsRows, error: questsErr } = await supabase
    .from("quests")
    .select("*")
    .in("status", ["active", "completed"]);

  if (questsErr) {
    throw new ServiceError(`Failed to load quests for tick: ${questsErr.message}`, 500);
  }

  const quests = (questsRows ?? []) as QuestRecord[];
  const tick = applyEngineTick(
    {
      stats: playerState.stats,
      inventory: playerState.inventory,
      config: playerState.config,
    },
    quests,
    nowIso
  );

  for (const upd of tick.overdueQuestUpdates) {
    await supabase
      .from("quests")
      .update({ game_data: upd.game_data })
      .eq("id", upd.id);
  }

  for (const upd of tick.dailyQuestResetUpdates) {
    await supabase
      .from("quests")
      .update({
        status: "active",
        completed_at: null,
        game_data: upd.game_data,
        ...(upd.due_at !== undefined ? { due_at: upd.due_at } : {}),
      })
      .eq("id", upd.id);
  }

  const savedPlayer = await savePlayerState(playerState.id, {
    stats: tick.nextStats,
    inventory: tick.nextInventory,
    config: {
      ...playerState.config,
      freeze_mode: tick.nextFreezeMode,
    },
  });

  await appendEvent({
    eventType: "tick_run",
    actor,
    payload: tick.summary,
  });

  return {
    playerState: savedPlayer,
    summary: tick.summary,
  };
}

export async function processDueRecurringQuests(
  existingPlayerState?: PlayerStateRecord
): Promise<number> {
  const playerState = existingPlayerState ?? (await ensurePlayerState());
  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const freeze = playerState.config.freeze_mode;
  if (freeze.enabled) {
    const untilMs = freeze.until ? Date.parse(freeze.until) : NaN;
    if (!freeze.until || Number.isNaN(untilMs) || untilMs > nowMs) {
      return 0;
    }
  }

  const supabase = getSupabaseAdmin();
  const { data: rows, error } = await supabase
    .from("quests")
    .select("*")
    .eq("source", "native")
    .eq("quest_type", "daily")
    .eq("status", "completed");

  if (error || !rows || rows.length === 0) {
    return 0;
  }

  const updates = collectDueRecurringQuests(rows as QuestRecord[], nowIso, {
    includeLegacyOnNewDay: false,
  });

  if (updates.length === 0) return 0;

  for (const upd of updates) {
    await supabase
      .from("quests")
      .update({
        status: "active",
        completed_at: null,
        game_data: upd.game_data,
        ...(upd.due_at !== undefined ? { due_at: upd.due_at } : {}),
      })
      .eq("id", upd.id);
  }

  await appendEvent({
    eventType: "dailies_recurred",
    actor: "sync",
    payload: { count: updates.length, quest_ids: updates.map((u) => u.id) },
  });

  return updates.length;
}

export async function setFreezeMode(
  input: {
    enabled: boolean;
    reason?: string | null;
    until?: string | null;
  },
  actor: EventActor
): Promise<PlayerStateRecord> {
  const playerState = await ensurePlayerState();
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);

  const nextFreeze = input.enabled
    ? {
        enabled: true,
        frozen_at: nowIso,
        until: input.until ?? null,
        reason: input.reason?.trim() ? input.reason.trim() : null,
      }
    : {
        enabled: false,
        frozen_at: null,
        until: null,
        reason: null,
      };

  const nextStats = { ...playerState.stats };
  if (nextStats.streak_days > 0) {
    nextStats.last_active_date = today;
  }
  nextStats.last_daily_reset_date = today;

  const saved = await savePlayerState(playerState.id, {
    stats: nextStats,
    config: {
      ...playerState.config,
      freeze_mode: nextFreeze,
    },
  });

  await appendEvent({
    eventType: input.enabled ? "app_frozen" : "app_unfrozen",
    actor,
    payload: nextFreeze,
  });

  return saved;
}

export async function getAgentStateSummary() {
  const supabase = getSupabaseAdmin();
  const playerState = await ensurePlayerState();

  const { data: activeQuests, error } = await supabase
    .from("quests")
    .select("id, due_at")
    .eq("status", "active");

  if (error) {
    throw new ServiceError(`Failed to compute quest summary: ${error.message}`, 500);
  }

  const now = new Date();
  const endOfTodayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
  );

  let dueTodayCount = 0;
  let overdueCount = 0;

  for (const q of activeQuests ?? []) {
    if (!q.due_at) continue;
    const dueMs = Date.parse(q.due_at);
    if (Number.isNaN(dueMs)) continue;
    if (dueMs < now.getTime()) {
      overdueCount += 1;
    } else if (dueMs <= endOfTodayUtc.getTime()) {
      dueTodayCount += 1;
    }
  }

  return {
    player_state: playerState,
    summary: {
      active_count: activeQuests?.length ?? 0,
      due_today_count: dueTodayCount,
      overdue_count: overdueCount,
    },
  };
}

export async function listNotionSources(): Promise<NotionSourceRecord[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("notion_sources")
    .select("*")
    .order("label", { ascending: true });

  if (error) {
    throw new ServiceError(`Failed to list notion_sources: ${error.message}`, 500);
  }
  return (data ?? []) as NotionSourceRecord[];
}

export async function upsertNotionSource(input: {
  notion_db_id: string;
  label: string;
  property_map: NotionPropertyMap;
  default_game_config?: DefaultGameConfig;
  sync_enabled?: boolean;
}): Promise<NotionSourceRecord> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("notion_sources")
    .upsert(
      {
        notion_db_id: input.notion_db_id.trim(),
        label: input.label.trim(),
        property_map: input.property_map,
        default_game_config: input.default_game_config ?? {},
        sync_enabled: input.sync_enabled ?? true,
      },
      { onConflict: "notion_db_id" }
    )
    .select("*")
    .single();

  if (error || !data) {
    throw new ServiceError(
      `Failed to save notion_source: ${error?.message ?? "unknown"}`,
      500
    );
  }

  return data as NotionSourceRecord;
}

export async function listEvents(params?: {
  limit?: number;
  since?: string;
}): Promise<EventLogRecord[]> {
  const supabase = getSupabaseAdmin();
  const limit = Math.min(100, Math.max(1, params?.limit ?? 30));

  let query = supabase
    .from("event_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (params?.since) {
    query = query.gte("created_at", params.since);
  }

  const { data, error } = await query;
  if (error) {
    throw new ServiceError(`Failed to fetch events: ${error.message}`, 500);
  }
  return (data ?? []) as EventLogRecord[];
}

export async function getHealthStatus() {
  const supabase = getSupabaseAdmin();
  const { data: sources, error } = await supabase
    .from("notion_sources")
    .select("id, notion_db_id, label, sync_enabled, last_synced_at")
    .order("label", { ascending: true });

  if (error) {
    throw new ServiceError(`Database health check failed: ${error.message}`, 500);
  }

  return {
    status: "ok",
    db_connected: true,
    notion_configured: Boolean(process.env.NOTION_API_KEY),
    timestamp: new Date().toISOString(),
    notion_sources: sources ?? [],
  };
}

export interface UpsertNotionQuestInput {
  notion_page_id: string;
  notion_source_id?: string | null;
  title: string;
  description?: string | null;
  status: "active" | "completed" | "archived";
  due_at?: string | null;
  tags?: string[];
  quest_type?: QuestType;
  game_data?: QuestGameData;
  notion_last_edited_at?: string | null;
}

function sameTimestamp(a: string | null | undefined, b: string | null | undefined): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  const msA = Date.parse(a);
  const msB = Date.parse(b);
  if (!Number.isNaN(msA) && !Number.isNaN(msB)) {
    return msA === msB;
  }
  return a === b;
}

export function buildNewNotionInsertGameData(
  questType: QuestType,
  defaultDifficulty: number | undefined,
  incomingGameData?: QuestGameData | null
): QuestGameData {
  return normalizeQuestGameData(questType, {
    ...(defaultDifficulty !== undefined ? { difficulty: defaultDifficulty } : {}),
    ...(incomingGameData ?? {}),
    triaged: false,
  });
}

export function mergeNotionGameDataForExisting(
  existing: Pick<QuestRecord, "quest_type" | "game_data">,
  incomingGameData?: QuestGameData | null
): QuestGameData {
  const incomingClean: QuestGameData = { ...(incomingGameData ?? {}) };
  delete incomingClean.difficulty;
  delete incomingClean.lead_days;
  delete incomingClean.start_at;
  delete incomingClean.triaged;
  delete incomingClean.pinned;

  return normalizeQuestGameData(existing.quest_type, {
    ...incomingClean,
    ...existing.game_data,
    ...(incomingGameData?.notion_url !== undefined
      ? { notion_url: incomingGameData.notion_url }
      : {}),
  });
}

export async function upsertNotionQuests(
  items: UpsertNotionQuestInput[],
  actor: EventActor
): Promise<{ created: number; updated: number; skipped: number }> {
  const supabase = getSupabaseAdmin();
  let created = 0;
  let updated = 0;
  let skipped = 0;

  // Cache default_game_config for any referenced notion_source_id
  const sourceCache = new Map<string, NotionSourceRecord | null>();

  for (const item of items) {
    const { data: existingRow, error: fetchErr } = await supabase
      .from("quests")
      .select("*")
      .eq("notion_page_id", item.notion_page_id)
      .maybeSingle();

    if (fetchErr) {
      throw new ServiceError(`Failed querying notion_page_id: ${fetchErr.message}`, 500);
    }

    const existing = existingRow as QuestRecord | null;
    let sourceDefaults: NotionSourceRecord | null = null;
    if (item.notion_source_id != null) {
      if (sourceCache.has(item.notion_source_id)) {
        sourceDefaults = sourceCache.get(item.notion_source_id) ?? null;
      } else {
        const { data: srcRow } = await supabase
          .from("notion_sources")
          .select("*")
          .eq("id", item.notion_source_id)
          .maybeSingle();
        sourceDefaults = (srcRow as NotionSourceRecord | null) ?? null;
        sourceCache.set(item.notion_source_id, sourceDefaults);
      }
    }

    const nowIso = new Date().toISOString();

    if (!existing) {
      const questType =
        item.quest_type ?? sourceDefaults?.default_game_config?.quest_type ?? "side";
      const gameData = buildNewNotionInsertGameData(
        questType,
        sourceDefaults?.default_game_config?.difficulty,
        item.game_data
      );

      const { error: insertErr } = await supabase.from("quests").insert({
        source: "notion",
        notion_page_id: item.notion_page_id,
        notion_source_id: item.notion_source_id ?? null,
        title: item.title.trim(),
        description: item.description ?? null,
        status: item.status,
        due_at: item.due_at ?? null,
        tags: item.tags ?? [],
        quest_type: questType,
        game_data: gameData,
        notion_last_edited_at: item.notion_last_edited_at ?? null,
        // Never award XP/Rosaries when inserting already completed/archived items
        completed_at: item.status === "completed" ? nowIso : null,
      });

      if (insertErr) {
        throw new ServiceError(
          `Failed inserting Notion quest ${item.notion_page_id}: ${insertErr.message}`,
          500
        );
      }
      created += 1;
      continue;
    }

    const nextTitle = item.title.trim();
    const nextDescription =
      item.description !== undefined ? item.description : existing.description;
    const nextDueAt = item.due_at !== undefined ? item.due_at : existing.due_at;
    const nextTags = item.tags !== undefined ? item.tags : existing.tags;
    const nextQuestType = existing.quest_type;
    const nextSourceId =
      item.notion_source_id !== undefined
        ? item.notion_source_id
        : existing.notion_source_id;
    const nextEditedAt =
      item.notion_last_edited_at !== undefined
        ? item.notion_last_edited_at
        : existing.notion_last_edited_at;
    const nextGameData =
      item.game_data !== undefined
        ? mergeNotionGameDataForExisting(existing, item.game_data)
        : existing.game_data;

    const metadataChanged =
      existing.title !== nextTitle ||
      (existing.description ?? null) !== (nextDescription ?? null) ||
      !sameTimestamp(existing.due_at, nextDueAt) ||
      JSON.stringify(existing.tags ?? []) !== JSON.stringify(nextTags ?? []) ||
      (existing.notion_source_id ?? null) !== (nextSourceId ?? null) ||
      !sameTimestamp(existing.notion_last_edited_at, nextEditedAt) ||
      (item.game_data !== undefined &&
        JSON.stringify(existing.game_data ?? {}) !== JSON.stringify(nextGameData));

    const statusChanged = existing.status !== item.status;

    if (!metadataChanged && !statusChanged) {
      skipped += 1;
      continue;
    }

    // Transition from active -> completed triggers completion rewards once (without pushing back to Notion)
    const transitionedActiveToCompleted =
      existing.status === "active" && item.status === "completed";

    if (metadataChanged || !transitionedActiveToCompleted) {
      const updatePatch: Record<string, unknown> = {
        title: nextTitle,
        description: nextDescription,
        due_at: nextDueAt,
        tags: nextTags,
        quest_type: nextQuestType,
        notion_source_id: nextSourceId,
        notion_last_edited_at: nextEditedAt,
        game_data: nextGameData,
      };

      const preserveFailedOnNotionArchive =
        existing.status === "failed" && item.status === "archived";
      if (!transitionedActiveToCompleted && statusChanged && !preserveFailedOnNotionArchive) {
        updatePatch.status = item.status;
        if (item.status === "completed") {
          updatePatch.completed_at = existing.completed_at ?? nowIso;
        } else if (item.status === "active") {
          updatePatch.completed_at = null;
        }
      }

      const { error: updErr } = await supabase
        .from("quests")
        .update(updatePatch)
        .eq("id", existing.id);

      if (updErr) {
        throw new ServiceError(
          `Failed updating Notion quest ${existing.id}: ${updErr.message}`,
          500
        );
      }
    }

    if (transitionedActiveToCompleted) {
      await completeQuest(existing.id, actor, { skipNotionPush: true });
    }

    updated += 1;
  }

  await appendEvent({
    eventType: "notion_upsert_run",
    actor,
    payload: {
      total: items.length,
      created,
      updated,
      skipped,
    },
  });

  return { created, updated, skipped };
}

export async function clearQuestsBySource(
  source: "notion",
  options: { resetHp?: boolean },
  actor: EventActor
): Promise<{ deleted: number; hp_reset: boolean }> {
  const supabase = getSupabaseAdmin();
  const { data: deletedRows, error } = await supabase
    .from("quests")
    .delete()
    .eq("source", source)
    .select("id");

  if (error) {
    throw new ServiceError(`Failed deleting ${source} quests: ${error.message}`, 500);
  }

  let hpReset = false;
  if (options.resetHp) {
    const playerState = await ensurePlayerState();
    await savePlayerState(playerState.id, {
      stats: {
        ...playerState.stats,
        hp: playerState.stats.max_hp,
      },
    });
    hpReset = true;
  }

  const deletedCount = deletedRows?.length ?? 0;

  await appendEvent({
    eventType: "quests_cleared",
    actor,
    payload: {
      source,
      deleted: deletedCount,
      hp_reset: hpReset,
    },
  });

  return {
    deleted: deletedCount,
    hp_reset: hpReset,
  };
}

export async function archiveQuestById(
  id: string,
  actor: EventActor,
  options?: { archiveInNotion?: boolean }
): Promise<{
  archived: 1;
  id: string;
  notion_archived: boolean;
  notion_error?: string;
}> {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) {
    throw new ServiceError("Quest not found.", 404);
  }

  const supabase = getSupabaseAdmin();
  const { data: existing, error: fetchErr } = await supabase
    .from("quests")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr) {
    throw new ServiceError(`Failed to load quest: ${fetchErr.message}`, 500);
  }

  if (!existing) {
    throw new ServiceError("Quest not found.", 404);
  }

  const quest = existing as QuestRecord;
  let notionArchived = false;
  let notionError: string | undefined;

  if (
    options?.archiveInNotion &&
    quest.source === "notion" &&
    quest.notion_page_id &&
    quest.notion_source_id
  ) {
    try {
      const { data: src, error: srcErr } = await supabase
        .from("notion_sources")
        .select("*")
        .eq("id", quest.notion_source_id)
        .maybeSingle();

      if (srcErr || !src) {
        throw new Error(srcErr?.message ?? "Notion source mapping not found.");
      }

      const source = src as NotionSourceRecord;
      if (!source.property_map?.archived) {
        notionError = `No 'archived' checkbox property mapped for ${source.label}.`;
      } else {
        await updateNotionPage({
          notionPageId: quest.notion_page_id,
          propertyMap: source.property_map,
          fields: { isArchived: true },
        });
        notionArchived = true;
      }
    } catch (err) {
      notionError = err instanceof Error ? err.message : String(err);
      await appendEvent({
        eventType: "notion_push_error",
        actor,
        questId: quest.id,
        payload: {
          notion_page_id: quest.notion_page_id,
          error: notionError,
          attempted_fields: { isArchived: true },
        },
      });
    }
  }

  const nowIso = new Date().toISOString();
  const updatePayload: Record<string, unknown> = {
    status: "archived",
    updated_at: nowIso,
  };
  if (notionArchived) {
    updatePayload.notion_last_edited_at = nowIso;
  }

  const { data: updatedRows, error } = await supabase
    .from("quests")
    .update(updatePayload)
    .eq("id", id)
    .select("id, title, source");

  if (error) {
    throw new ServiceError(`Failed to archive quest: ${error.message}`, 500);
  }

  if (!updatedRows || updatedRows.length === 0) {
    throw new ServiceError("Quest not found.", 404);
  }

  const archived = updatedRows[0] as { id: string; title: string; source: string };

  await appendEvent({
    eventType: "quest_archived",
    actor,
    questId: archived.id,
    payload: {
      title: archived.title,
      source: archived.source,
      archived_in_notion: notionArchived,
      ...(notionError ? { notion_error: notionError } : {}),
    },
  });

  return {
    archived: 1,
    id: archived.id,
    notion_archived: notionArchived,
    ...(notionError ? { notion_error: notionError } : {}),
  };
}

export async function deleteQuestById(
  id: string,
  actor: EventActor,
  options?: { archiveInNotion?: boolean }
): Promise<{
  deleted: 1;
  id: string;
  notion_archived: boolean;
  notion_error?: string;
}> {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) {
    throw new ServiceError("Quest not found.", 404);
  }

  const supabase = getSupabaseAdmin();
  const { data: existing, error: fetchErr } = await supabase
    .from("quests")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr) {
    throw new ServiceError(`Failed to load quest: ${fetchErr.message}`, 500);
  }

  if (!existing) {
    throw new ServiceError("Quest not found.", 404);
  }

  const quest = existing as QuestRecord;
  let notionArchived = false;
  let notionError: string | undefined;

  if (
    options?.archiveInNotion &&
    quest.source === "notion" &&
    quest.notion_page_id &&
    quest.notion_source_id
  ) {
    try {
      const { data: src, error: srcErr } = await supabase
        .from("notion_sources")
        .select("*")
        .eq("id", quest.notion_source_id)
        .maybeSingle();

      if (srcErr || !src) {
        throw new Error(srcErr?.message ?? "Notion source mapping not found.");
      }

      const source = src as NotionSourceRecord;
      if (!source.property_map?.archived) {
        notionError = `No 'archived' checkbox property mapped for ${source.label}.`;
      } else {
        await updateNotionPage({
          notionPageId: quest.notion_page_id,
          propertyMap: source.property_map,
          fields: { isArchived: true },
        });
        notionArchived = true;
      }
    } catch (err) {
      notionError = err instanceof Error ? err.message : String(err);
      await appendEvent({
        eventType: "notion_push_error",
        actor,
        questId: quest.id,
        payload: {
          notion_page_id: quest.notion_page_id,
          error: notionError,
          attempted_fields: { isArchived: true },
        },
      });
    }
  }

  const { data: deletedRows, error } = await supabase
    .from("quests")
    .delete()
    .eq("id", id)
    .select("id, title, source");

  if (error) {
    throw new ServiceError(`Failed to delete quest: ${error.message}`, 500);
  }

  if (!deletedRows || deletedRows.length === 0) {
    throw new ServiceError("Quest not found.", 404);
  }

  const removed = deletedRows[0] as { id: string; title: string; source: string };

  await appendEvent({
    eventType: "quest_deleted",
    actor,
    questId: null,
    payload: {
      deleted_quest_id: removed.id,
      title: removed.title,
      source: removed.source,
      archived_in_notion: notionArchived,
      ...(notionError ? { notion_error: notionError } : {}),
    },
  });

  return {
    deleted: 1,
    id: removed.id,
    notion_archived: notionArchived,
    ...(notionError ? { notion_error: notionError } : {}),
  };
}

export async function deleteNotionQuestsByPageIds(
  notionPageIds: string[],
  actor: EventActor
): Promise<{ deleted: number }> {
  if (notionPageIds.length === 0) {
    return { deleted: 0 };
  }

  const supabase = getSupabaseAdmin();
  const { data: deletedRows, error } = await supabase
    .from("quests")
    .delete()
    .eq("source", "notion")
    .in("notion_page_id", notionPageIds)
    .select("id");

  if (error) {
    throw new ServiceError(
      `Failed to delete Notion quests: ${error.message}`,
      500
    );
  }

  const deletedCount = deletedRows?.length ?? 0;

  await appendEvent({
    eventType: "notion_quests_deleted",
    actor,
    questId: null,
    payload: {
      requested: notionPageIds.length,
      deleted: deletedCount,
    },
  });

  return { deleted: deletedCount };
}

export async function patchPlayerState(
  patch: {
    stats?: Record<string, unknown>;
    inventory?: Record<string, unknown>;
    config?: Record<string, unknown>;
  },
  actor: EventActor
): Promise<PlayerStateRecord> {
  const current = await ensurePlayerState();

  const nextStats = patch.stats
    ? deepMergeRecord(current.stats as Record<string, unknown>, patch.stats)
    : current.stats;
  const nextInventory = patch.inventory
    ? deepMergeRecord(current.inventory as Record<string, unknown>, patch.inventory)
    : current.inventory;
  const nextConfig = patch.config
    ? deepMergeRecord(current.config as Record<string, unknown>, patch.config)
    : current.config;

  const saved = await savePlayerState(current.id, {
    stats: nextStats as PlayerStateRecord["stats"],
    inventory: nextInventory as PlayerStateRecord["inventory"],
    config: nextConfig as PlayerStateRecord["config"],
  });

  await appendEvent({
    eventType: "state_patched",
    actor,
    payload: patch,
  });

  return saved;
}

export async function resetPlayerState(
  actor: EventActor
): Promise<PlayerStateRecord> {
  const current = await ensurePlayerState();
  const saved = await savePlayerState(current.id, {
    stats: buildResetStats(),
    inventory: { items: [], buffs: [] },
    config: current.config,
  });

  await appendEvent({
    eventType: "state_reset",
    actor,
    payload: {
      preserved_config: true,
    },
  });

  return saved;
}

export async function bindSilk(actor: EventActor): Promise<{
  playerState: PlayerStateRecord;
  silkSpent: number;
  hpHealed: number;
}> {
  const current = await ensurePlayerState();
  const outcome = applySilkBind(current.stats);
  if (!outcome.ok) {
    throw new ServiceError(outcome.error, 400);
  }

  const saved = await savePlayerState(current.id, {
    stats: outcome.nextStats,
    inventory: current.inventory,
    config: current.config,
  });

  await appendEvent({
    eventType: "silk_bound",
    actor,
    payload: {
      silk_spent: outcome.silkSpent,
      hp_healed: outcome.hpHealed,
      hp_after: saved.stats.hp,
      silk_after: saved.stats.silk,
    },
  });

  return {
    playerState: saved,
    silkSpent: outcome.silkSpent,
    hpHealed: outcome.hpHealed,
  };
}

export async function castSilkAbility(
  input: {
    ability_id: SilkAbilityId;
    quest_id?: string | null;
  },
  actor: EventActor
): Promise<{
  playerState: PlayerStateRecord;
  targetQuest: QuestRecord | null;
  silkSpent: number;
  summary: string;
  bossDamage: number;
  bossCycleBroken: boolean;
}> {
  const current = await ensurePlayerState();
  let targetQuest = input.quest_id ? await getQuestById(input.quest_id) : null;
  const nowIso = new Date().toISOString();

  const outcome = applySilkAbility(
    { stats: current.stats, inventory: current.inventory },
    {
      abilityId: input.ability_id,
      targetQuest,
      nowIso,
    }
  );

  if (!outcome.ok) {
    throw new ServiceError(outcome.error, 400);
  }

  const saved = await savePlayerState(current.id, {
    stats: outcome.nextStats,
    inventory: outcome.nextInventory,
    config: current.config,
  });

  if (targetQuest && outcome.nextQuestGameData) {
    const supabase = getSupabaseAdmin();
    const { data: updatedQ } = await supabase
      .from("quests")
      .update({ game_data: outcome.nextQuestGameData })
      .eq("id", targetQuest.id)
      .select("*")
      .single();
    if (updatedQ) {
      targetQuest = updatedQ as QuestRecord;
    }
  }

  await appendEvent({
    eventType: "silk_ability_cast",
    actor,
    questId: targetQuest?.id ?? null,
    payload: {
      ability_id: input.ability_id,
      silk_spent: outcome.silkSpent,
      summary: outcome.summary,
      boss_damage: outcome.bossDamage,
      boss_cycle_broken: outcome.bossCycleBroken,
    },
  });

  return {
    playerState: saved,
    targetQuest,
    silkSpent: outcome.silkSpent,
    summary: outcome.summary,
    bossDamage: outcome.bossDamage,
    bossCycleBroken: outcome.bossCycleBroken,
  };
}
