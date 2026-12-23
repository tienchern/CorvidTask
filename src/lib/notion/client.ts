import { Client } from "@notionhq/client";
import {
  buildNotionPropertyPayload,
  extractPageTitle,
  type NotionPageLike,
} from "@/lib/notion/adapter";
import type { NotionPropertyMap } from "@/lib/types";

export function getNotionClient(): Client | null {
  const apiKey = process.env.NOTION_API_KEY;
  if (!apiKey) return null;
  return new Client({ auth: apiKey });
}

export async function queryNotionDatabasePages(params: {
  notionDbId: string;
  sinceIso?: string | null;
}): Promise<NotionPageLike[]> {
  const notion = getNotionClient();
  if (!notion) {
    throw new Error("NOTION_API_KEY is not configured.");
  }

  const pages: NotionPageLike[] = [];
  let cursor: string | undefined = undefined;

  do {
    const response = await notion.databases.query({
      database_id: params.notionDbId,
      start_cursor: cursor,
      page_size: 100,
      ...(params.sinceIso
        ? {
            filter: {
              timestamp: "last_edited_time",
              last_edited_time: {
                after: params.sinceIso,
              },
            },
          }
        : {}),
    });

    for (const item of response.results) {
      if ("properties" in item) {
        pages.push(item as unknown as NotionPageLike);
      }
    }

    cursor = response.has_more ? (response.next_cursor ?? undefined) : undefined;
  } while (cursor);

  return pages;
}

export async function queryNotionDatabaseLivePageIds(
  notionDbId: string
): Promise<Set<string>> {
  const notion = getNotionClient();
  if (!notion) {
    throw new Error("NOTION_API_KEY is not configured.");
  }

  const ids = new Set<string>();
  let cursor: string | undefined = undefined;

  do {
    const response = await notion.databases.query({
      database_id: notionDbId,
      start_cursor: cursor,
      page_size: 100,
    });

    for (const item of response.results) {
      const page = item as unknown as NotionPageLike;
      if (page.archived !== true && page.in_trash !== true) {
        ids.add(page.id);
      }
    }

    cursor = response.has_more ? (response.next_cursor ?? undefined) : undefined;
  } while (cursor);

  return ids;
}

export async function fetchNotionPageTitle(pageId: string): Promise<string | null> {
  const notion = getNotionClient();
  if (!notion) return null;

  try {
    const page = (await notion.pages.retrieve({
      page_id: pageId,
    })) as unknown as NotionPageLike;
    const title = extractPageTitle(page);
    return title || null;
  } catch {
    return null;
  }
}

export async function createNotionPage(params: {
  notionDbId: string;
  propertyMap: NotionPropertyMap;
  title: string;
  description?: string | null;
  due_at?: string | null;
  tags?: string[];
}): Promise<NotionPageLike> {
  const notion = getNotionClient();
  if (!notion) {
    throw new Error("NOTION_API_KEY is not configured.");
  }

  const properties = buildNotionPropertyPayload(
    {
      title: params.title,
      description: params.description,
      due_at: params.due_at,
      tags: params.tags,
      isDone: false,
    },
    params.propertyMap
  );

  const created = await notion.pages.create({
    parent: { database_id: params.notionDbId },
    properties: properties as Parameters<Client["pages"]["create"]>[0]["properties"],
  });

  return created as unknown as NotionPageLike;
}

export async function updateNotionPage(params: {
  notionPageId: string;
  propertyMap: NotionPropertyMap;
  fields: {
    title?: string;
    description?: string | null;
    due_at?: string | null;
    tags?: string[];
    isDone?: boolean;
    isArchived?: boolean;
  };
}): Promise<NotionPageLike> {
  const notion = getNotionClient();
  if (!notion) {
    throw new Error("NOTION_API_KEY is not configured.");
  }

  const properties = buildNotionPropertyPayload(params.fields, params.propertyMap);
  const hasArchiveFlag = params.fields.isArchived !== undefined;
  if (Object.keys(properties).length === 0 && !hasArchiveFlag) {
    return { id: params.notionPageId };
  }

  const payload: Parameters<Client["pages"]["update"]>[0] = {
    page_id: params.notionPageId,
  };
  if (Object.keys(properties).length > 0) {
    payload.properties =
      properties as Parameters<Client["pages"]["update"]>[0]["properties"];
  }
  if (hasArchiveFlag) {
    payload.archived = params.fields.isArchived;
  }

  const updated = await notion.pages.update(payload);

  return updated as unknown as NotionPageLike;
}
