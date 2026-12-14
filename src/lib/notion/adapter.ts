import type { DefaultGameConfig, NotionPropertyMap, QuestType } from "@/lib/types";

export interface ExtractedNotionQuest {
  notionPageId: string;
  title: string;
  description: string | null;
  dueAt: string | null;
  isDone: boolean;
  rawStatus: string | null;
  tags: string[];
  notionUrl: string | null;
  lastEditedAt: string | null;
  questType: QuestType;
}

type NotionPropertyValue = Record<string, unknown>;

export interface NotionPageLike {
  id: string;
  url?: string;
  last_edited_time?: string;
  properties?: Record<string, NotionPropertyValue>;
}

function isMappedKey(value: string | null | undefined): value is string {
  return value != null && typeof value === "string";
}

function getPropertyIgnoreCase(
  properties: Record<string, NotionPropertyValue> | undefined,
  name: string | null | undefined
): NotionPropertyValue | undefined {
  if (properties == null || !isMappedKey(name)) return undefined;
  if (Object.prototype.hasOwnProperty.call(properties, name) && properties[name] != null) {
    return properties[name];
  }
  const lower = name.toLowerCase();
  const key = Object.keys(properties).find((k) => k.toLowerCase() === lower);
  return key != null ? properties[key] : undefined;
}

function extractPlainText(items: unknown): string {
  if (!Array.isArray(items)) return "";
  return items
    .map((item) => {
      if (item && typeof item === "object" && "plain_text" in item) {
        return String((item as { plain_text?: unknown }).plain_text ?? "");
      }
      return "";
    })
    .join("")
    .trim();
}

function normalizeDueDate(start: string | null | undefined): string | null {
  if (!start) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(start)) {
    return new Date(`${start}T23:59:59.000Z`).toISOString();
  }
  const parsed = Date.parse(start);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

export function extractNotionPageFields(
  page: NotionPageLike,
  propertyMap: NotionPropertyMap,
  defaultGameConfig?: DefaultGameConfig | null
): ExtractedNotionQuest {
  const props = page.properties ?? {};

  // Title
  const titleProp = getPropertyIgnoreCase(props, propertyMap.title);
  let title = "";
  if (titleProp) {
    if (Array.isArray(titleProp.title)) {
      title = extractPlainText(titleProp.title);
    } else if (Array.isArray(titleProp.rich_text)) {
      title = extractPlainText(titleProp.rich_text);
    }
  }
  if (!title) {
    // Fallback to any property of type "title"
    const anyTitle = Object.values(props).find((p) => p?.type === "title");
    if (anyTitle && Array.isArray(anyTitle.title)) {
      title = extractPlainText(anyTitle.title);
    }
  }
  if (!title) {
    title = "Untitled Wish";
  }

  // Description
  let description: string | null = null;
  const descProp = getPropertyIgnoreCase(props, propertyMap.description);
  if (descProp && Array.isArray(descProp.rich_text)) {
    const text = extractPlainText(descProp.rich_text);
    description = text || null;
  }

  // Due Date
  let dueAt: string | null = null;
  const dueProp = getPropertyIgnoreCase(props, propertyMap.due_date);
  if (dueProp && dueProp.date && typeof dueProp.date === "object") {
    const start = (dueProp.date as { start?: string | null }).start;
    dueAt = normalizeDueDate(start);
  }

  // Status
  let rawStatus: string | null = null;
  const statusProp = getPropertyIgnoreCase(props, propertyMap.status);
  if (statusProp) {
    const detectedType =
      propertyMap.status_type ??
      (typeof statusProp.type === "string" ? statusProp.type : undefined);
    if (detectedType === "checkbox" || typeof statusProp.checkbox === "boolean") {
      rawStatus = statusProp.checkbox ? "true" : "false";
    } else if (
      detectedType === "select" ||
      (statusProp.select && typeof statusProp.select === "object")
    ) {
      rawStatus =
        (statusProp.select as { name?: string } | null)?.name ?? null;
    } else if (statusProp.status && typeof statusProp.status === "object") {
      rawStatus =
        (statusProp.status as { name?: string } | null)?.name ?? null;
    }
  }

  const doneValues = (
    propertyMap.done_values && propertyMap.done_values.length > 0
      ? propertyMap.done_values
      : ["Done", "Completed", "Complete", "true"]
  ).map((v) => v.toLowerCase());

  const isDone = rawStatus ? doneValues.includes(rawStatus.toLowerCase()) : false;

  // Tags
  const tags: string[] = [];
  if (Array.isArray(defaultGameConfig?.tags)) {
    for (const t of defaultGameConfig.tags) {
      if (typeof t === "string" && !tags.includes(t)) tags.push(t);
    }
  }
  const tagsProp = getPropertyIgnoreCase(props, propertyMap.tags);
  if (tagsProp) {
    if (Array.isArray(tagsProp.multi_select)) {
      for (const opt of tagsProp.multi_select) {
        const name = (opt as { name?: string })?.name;
        if (name && !tags.includes(name)) tags.push(name);
      }
    } else if (tagsProp.select && typeof tagsProp.select === "object") {
      const name = (tagsProp.select as { name?: string })?.name;
      if (name && !tags.includes(name)) tags.push(name);
    }
  }

  // URL
  let notionUrl: string | null = page.url ?? null;
  const urlProp = getPropertyIgnoreCase(props, propertyMap.url);
  if (urlProp && typeof urlProp.url === "string" && urlProp.url) {
    notionUrl = urlProp.url;
  }

  return {
    notionPageId: page.id,
    title,
    description,
    dueAt,
    isDone,
    rawStatus,
    tags,
    notionUrl,
    lastEditedAt: page.last_edited_time ?? null,
    questType: defaultGameConfig?.quest_type ?? "side",
  };
}

export function buildNotionPropertyPayload(
  fields: {
    title?: string;
    description?: string | null;
    due_at?: string | null;
    tags?: string[];
    isDone?: boolean;
  },
  propertyMap: NotionPropertyMap
): Record<string, unknown> {
  const properties: Record<string, unknown> = {};

  if (fields.title !== undefined && isMappedKey(propertyMap.title)) {
    properties[propertyMap.title] = {
      title: [{ text: { content: fields.title } }],
    };
  }

  if (fields.description !== undefined && isMappedKey(propertyMap.description)) {
    properties[propertyMap.description] = {
      rich_text: fields.description
        ? [{ text: { content: fields.description.slice(0, 2000) } }]
        : [],
    };
  }

  if (fields.due_at !== undefined && isMappedKey(propertyMap.due_date)) {
    properties[propertyMap.due_date] = {
      date: fields.due_at ? { start: fields.due_at } : null,
    };
  }

  if (fields.tags !== undefined && isMappedKey(propertyMap.tags)) {
    properties[propertyMap.tags] = {
      multi_select: fields.tags.map((name) => ({ name })),
    };
  }

  if (fields.isDone !== undefined && isMappedKey(propertyMap.status)) {
    const statusType = propertyMap.status_type ?? "status";
    if (statusType === "checkbox") {
      properties[propertyMap.status] = {
        checkbox: fields.isDone,
      };
    } else if (statusType === "select") {
      const targetName = fields.isDone
        ? propertyMap.done_value ?? propertyMap.done_values?.[0] ?? "Done"
        : propertyMap.active_value ?? "To Do";
      properties[propertyMap.status] = {
        select: { name: targetName },
      };
    } else {
      const targetName = fields.isDone
        ? propertyMap.done_value ?? propertyMap.done_values?.[0] ?? "Done"
        : propertyMap.active_value ?? "To Do";
      properties[propertyMap.status] = {
        status: { name: targetName },
      };
    }
  }

  return properties;
}
