import { normalizeQuestGameData } from "@/lib/game/mechanics";
import { extractNotionPageFields } from "@/lib/notion/adapter";
import {
  fetchNotionPageTitle,
  queryNotionDatabaseLivePageIds,
  queryNotionDatabasePages,
  updateNotionPage,
} from "@/lib/notion/client";
import {
  appendEvent,
  completeQuest,
  ServiceError,
} from "@/lib/server/quest-service";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type {
  EventActor,
  NotionSourceRecord,
  QuestRecord,
} from "@/lib/types";

export interface SyncRunResult {
  created: number;
  updated: number;
  deleted: number;
  skipped: number;
  completed_from_notion: number;
  pushed_pending: number;
  synced_at: string;
  errors: Array<{ source_id?: string; quest_id?: string; message: string }>;
}

export async function syncNotionSources(params?: {
  sourceId?: string;
  actor?: EventActor;
}): Promise<SyncRunResult> {
  const actor: EventActor = params?.actor ?? "sync";
  const supabase = getSupabaseAdmin();

  let sourceQuery = supabase
    .from("notion_sources")
    .select("*")
    .eq("sync_enabled", true);

  if (params?.sourceId) {
    sourceQuery = sourceQuery.eq("id", params.sourceId);
  }

  const { data: sourcesData, error: srcError } = await sourceQuery;
  if (srcError) {
    throw new ServiceError(`Failed to load notion_sources: ${srcError.message}`, 500);
  }

  const sources = (sourcesData ?? []) as NotionSourceRecord[];
  const runTimestamp = new Date().toISOString();
  const result: SyncRunResult = {
    created: 0,
    updated: 0,
    deleted: 0,
    skipped: 0,
    completed_from_notion: 0,
    pushed_pending: 0,
    synced_at: runTimestamp,
    errors: [],
  };

  // Per-sync-run cache for Notion relation page titles (e.g., Course names)
  const relationTitleCache = new Map<string, string | null>();

  async function resolveRelationTitles(pageIds: string[]): Promise<string[]> {
    const titles: string[] = [];
    for (const id of pageIds) {
      let cached = relationTitleCache.get(id);
      if (cached === undefined) {
        cached = await fetchNotionPageTitle(id);
        relationTitleCache.set(id, cached);
      }
      if (cached && !titles.includes(cached)) {
        titles.push(cached);
      }
    }
    return titles;
  }

  // 1. Retry any pending failed pushes first
  const { data: failedPushQuests } = await supabase
    .from("quests")
    .select("*")
    .eq("source", "notion")
    .not("game_data->>last_notion_push_error", "is", null);

  const sourceMap = new Map(sources.map((s) => [s.id, s]));

  for (const qRow of (failedPushQuests ?? []) as QuestRecord[]) {
    if (!qRow.notion_page_id || !qRow.notion_source_id) continue;
    const src = sourceMap.get(qRow.notion_source_id);
    if (!src) continue;
    try {
      await updateNotionPage({
        notionPageId: qRow.notion_page_id,
        propertyMap: src.property_map,
        fields: {
          title: qRow.title,
          description: qRow.description,
          due_at: qRow.due_at,
          tags: qRow.tags,
          isDone: qRow.status === "completed",
        },
      });
      await supabase
        .from("quests")
        .update({
          game_data: {
            ...qRow.game_data,
            last_notion_push_error: null,
          },
        })
        .eq("id", qRow.id);
      result.pushed_pending += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      result.errors.push({ source_id: src.id, quest_id: qRow.id, message: msg });
    }
  }

  // 2. Incremental pull + deleted-page pruning per enabled Notion DB
  for (const source of sources) {
    const syncStartedIso = new Date().toISOString();
    try {
      const pages = await queryNotionDatabasePages({
        notionDbId: source.notion_db_id,
        sinceIso: source.last_synced_at,
      });

      const isInitialSync = source.last_synced_at == null;

      for (const page of pages) {
        const extracted = extractNotionPageFields(
          page,
          source.property_map,
          source.default_game_config,
          source.label
        );

        const relationTitles = await resolveRelationTitles(extracted.relationPageIds);
        const resolvedTags = [...extracted.tags];
        for (const rt of relationTitles) {
          if (!resolvedTags.includes(rt)) resolvedTags.push(rt);
        }

        const { data: existingRow } = await supabase
          .from("quests")
          .select("*")
          .eq("notion_page_id", extracted.notionPageId)
          .maybeSingle();

        const existing = existingRow as QuestRecord | null;

        // Archived / Trashed pages: never insert new, and archive existing active without HP penalty
        if (extracted.isArchived) {
          if (!existing) {
            result.skipped += 1;
            continue;
          }
          if (existing.status === "active") {
            const { error: archErr } = await supabase
              .from("quests")
              .update({
                status: "archived",
                notion_last_edited_at: extracted.lastEditedAt,
              })
              .eq("id", existing.id);
            if (archErr) {
              result.errors.push({
                source_id: source.id,
                quest_id: existing.id,
                message: `Failed archiving quest ${existing.id}: ${archErr.message}`,
              });
            } else {
              result.updated += 1;
            }
          } else {
            result.skipped += 1;
          }
          continue;
        }

        if (!existing) {
          // On initial sync, skip items that are already completed
          if (isInitialSync && extracted.isDone) {
            result.skipped += 1;
            continue;
          }

          const initialGameData = normalizeQuestGameData(extracted.questType, {
            difficulty: source.default_game_config?.difficulty,
            notion_url: extracted.notionUrl,
          });

          const { data: inserted, error: insertErr } = await supabase
            .from("quests")
            .insert({
              source: "notion",
              notion_page_id: extracted.notionPageId,
              notion_source_id: source.id,
              title: extracted.title,
              description: extracted.description,
              status: "active",
              due_at: extracted.dueAt,
              tags: resolvedTags,
              quest_type: extracted.questType,
              game_data: initialGameData,
              notion_last_edited_at: extracted.lastEditedAt,
              completed_at: null,
            })
            .select("*")
            .single();

          if (insertErr || !inserted) {
            result.errors.push({
              source_id: source.id,
              message: `Failed inserting Notion page ${extracted.notionPageId}: ${insertErr?.message ?? "unknown"}`,
            });
            continue;
          }

          result.created += 1;

          // Incremental pull saw a newly created item that is already done -> trigger completion hook
          if (extracted.isDone) {
            await completeQuest((inserted as QuestRecord).id, "sync", {
              skipNotionPush: true,
            });
            result.completed_from_notion += 1;
          }
        } else {
          const mergedGameData = {
            ...existing.game_data,
            notion_url: extracted.notionUrl ?? existing.game_data?.notion_url ?? null,
          };

          const shouldReopen =
            !extracted.isDone && existing.status === "completed";

          const { error: updErr } = await supabase
            .from("quests")
            .update({
              notion_source_id: source.id,
              title: extracted.title,
              description: extracted.description ?? existing.description,
              due_at: extracted.dueAt,
              tags: resolvedTags,
              quest_type:
                extracted.questType === "boss" ? "boss" : existing.quest_type,
              notion_last_edited_at: extracted.lastEditedAt,
              game_data: mergedGameData,
              ...(shouldReopen ? { status: "active", completed_at: null } : {}),
            })
            .eq("id", existing.id);

          if (updErr) {
            result.errors.push({
              source_id: source.id,
              quest_id: existing.id,
              message: `Failed updating quest ${existing.id}: ${updErr.message}`,
            });
            continue;
          }

          result.updated += 1;

          if (extracted.isDone && existing.status !== "completed") {
            const completion = await completeQuest(existing.id, "sync", {
              skipNotionPush: true,
            });
            if (!completion.alreadyCompleted) {
              result.completed_from_notion += 1;
            }
          }
        }
      }

      // Prune rows in quests whose notion_page_id is no longer present in Notion (deleted/trashed)
      const { data: localRows } = await supabase
        .from("quests")
        .select("id, notion_page_id")
        .eq("source", "notion")
        .eq("notion_source_id", source.id);

      if (localRows && localRows.length > 0) {
        const liveIds = await queryNotionDatabaseLivePageIds(source.notion_db_id);
        const toDeleteIds = localRows
          .filter(
            (r) =>
              typeof r.notion_page_id === "string" &&
              !liveIds.has(r.notion_page_id)
          )
          .map((r) => r.id as string);

        if (toDeleteIds.length > 0) {
          const { error: delErr } = await supabase
            .from("quests")
            .delete()
            .in("id", toDeleteIds);

          if (delErr) {
            result.errors.push({
              source_id: source.id,
              message: `Failed pruning deleted Notion quests: ${delErr.message}`,
            });
          } else {
            result.deleted += toDeleteIds.length;
          }
        }
      }

      await supabase
        .from("notion_sources")
        .update({ last_synced_at: syncStartedIso })
        .eq("id", source.id);

      result.synced_at = syncStartedIso;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      result.errors.push({ source_id: source.id, message });
    }
  }

  await appendEvent({
    eventType: "sync_run",
    actor,
    payload: {
      sources_checked: sources.length,
      ...result,
    },
  });

  return result;
}
