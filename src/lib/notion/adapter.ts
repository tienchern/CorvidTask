import type { DefaultGameConfig, NotionPropertyMap, QuestType } from "@/lib/types";

export interface ExtractedNotionQuest {
  notionPageId: string;
  title: string;
  description: string | null;
  dueAt: string | null;
  isDone: boolean;
  isArchived: boolean;
  isTrashed: boolean;
  rawStatus: string | null;
  tags: string[];
  relationPageIds: string[];
  notionUrl: string | null;
  lastEditedAt: string | null;
  questType: QuestType;
}

type NotionPropertyValue = Record<string, unknown>;

export interface NotionPageLike {
  id: string;
  url?: string;
  archived?: boolean;
  in_trash?: boolean;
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

export function extractPlainText(items: unknown): string {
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

export function extractPageTitle(page: NotionPageLike): string {
  const props = page.properties ?? {};
  const anyTitle = Object.values(props).find((p) => p?.type === "title");
  if (anyTitle && Array.isArray(anyTitle.title)) {
    const text = extractPlainText(anyTitle.title);
    if (text) return text;
  }
  return "";
}

export function normalizeDueDate(start: string | null | undefined): string | null {
  if (start == null || typeof start !== "string" || start.trim().length === 0) {
    return null;
  }
  const trimmed = start.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T23:59:59.000Z`;
  }
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

const BOSS_TITLE_REGEX = /(?:midterm|final\s*exam|final:|\bexams?\b)/i;

export function inferQuestType(params: {
  title: string;
  sourceLabel?: string | null;
  defaultQuestType?: QuestType | null;
}): QuestType {
  const isAssignmentSource =
    typeof params.sourceLabel === "string" &&
    params.sourceLabel.toLowerCase().includes("assignment");

  if (isAssignmentSource && BOSS_TITLE_REGEX.test(params.title)) {
    return "boss";
  }

  return params.defaultQuestType ?? "side";
}

function collectTagsAndRelations(
  prop: NotionPropertyValue | undefined,
  tags: string[],
  relationPageIds: string[]
) {
  if (prop == null) return;
  if (Array.isArray(prop.multi_select)) {
    for (const opt of prop.multi_select) {
      const name = (opt as { name?: string })?.name;
      if (name && !tags.includes(name)) tags.push(name);
    }
  } else if (prop.select && typeof prop.select === "object") {
    const name = (prop.select as { name?: string })?.name;
    if (name && !tags.includes(name)) tags.push(name);
  } else if (Array.isArray(prop.relation)) {
    for (const rel of prop.relation) {
      const id = (rel as { id?: string })?.id;
      if (id && !relationPageIds.includes(id)) relationPageIds.push(id);
    }
  }
}

export function extractNotionPageFields(
  page: NotionPageLike,
  propertyMap: NotionPropertyMap,
  defaultGameConfig?: DefaultGameConfig | null,
  sourceLabel?: string | null
): ExtractedNotionQuest {
  const props = page.properties ?? {};

  // Title
  const titleProp = getPropertyIgnoreCase(props, propertyMap.title);
  let title = "";
  if (titleProp != null) {
    if (Array.isArray(titleProp.title)) {
      title = extractPlainText(titleProp.title);
    } else if (Array.isArray(titleProp.rich_text)) {
      title = extractPlainText(titleProp.rich_text);
    }
  }
  if (!title) {
    title = extractPageTitle(page);
  }
  if (!title) {
    title = "Untitled Wish";
  }

  // Description
  let description: string | null = null;
  const descProp = getPropertyIgnoreCase(props, propertyMap.description);
  if (descProp != null && Array.isArray(descProp.rich_text)) {
    const text = extractPlainText(descProp.rich_text);
    description = text || null;
  }

  // Due Date
  let dueAt: string | null = null;
  const dueProp = getPropertyIgnoreCase(props, propertyMap.due_date);
  if (dueProp != null && dueProp.date != null && typeof dueProp.date === "object") {
    const start = (dueProp.date as { start?: string | null }).start;
    dueAt = normalizeDueDate(start);
  }

  // Status
  let rawStatus: string | null = null;
  const statusProp = getPropertyIgnoreCase(props, propertyMap.status);
  if (statusProp != null) {
    const detectedType =
      propertyMap.status_type ??
      (typeof statusProp.type === "string" ? statusProp.type : undefined);
    if (detectedType === "checkbox" || typeof statusProp.checkbox === "boolean") {
      rawStatus = statusProp.checkbox ? "true" : "false";
    } else if (
      detectedType === "select" ||
      (statusProp.select != null && typeof statusProp.select === "object")
    ) {
      rawStatus =
        (statusProp.select as { name?: string } | null)?.name ?? null;
    } else if (statusProp.status != null && typeof statusProp.status === "object") {
      rawStatus =
        (statusProp.status as { name?: string } | null)?.name ?? null;
    }
  }

  const doneValues = (
    Array.isArray(propertyMap.done_values) && propertyMap.done_values.length > 0
      ? propertyMap.done_values
      : ["Done", "Completed", "Complete", "true", "✓"]
  ).map((v) => v.toLowerCase());

  const isDone = rawStatus != null ? doneValues.includes(rawStatus.toLowerCase()) : false;

  // Archived / In Trash
  const archivedPropName =
    propertyMap.archived != null ? propertyMap.archived : "Archived";
  const archivedProp = getPropertyIgnoreCase(props, archivedPropName);
  const archivedCheckbox =
    archivedProp != null &&
    typeof archivedProp.checkbox === "boolean" &&
    archivedProp.checkbox === true;
  const isTrashed = page.in_trash === true;
  const isArchived = page.archived === true || isTrashed || archivedCheckbox;

  // Tags & Course / Project / Category relations
  const tags: string[] = [];
  const relationPageIds: string[] = [];

  if (Array.isArray(defaultGameConfig?.tags)) {
    for (const t of defaultGameConfig.tags) {
      if (typeof t === "string" && !tags.includes(t)) tags.push(t);
    }
  }

  collectTagsAndRelations(getPropertyIgnoreCase(props, propertyMap.tags), tags, relationPageIds);
  for (const extraPropName of ["Course", "Project", "Category"]) {
    collectTagsAndRelations(getPropertyIgnoreCase(props, extraPropName), tags, relationPageIds);
  }

  // URL
  let notionUrl: string | null = page.url ?? null;
  const urlProp = getPropertyIgnoreCase(props, propertyMap.url);
  if (urlProp != null && typeof urlProp.url === "string" && urlProp.url) {
    notionUrl = urlProp.url;
  }

  return {
    notionPageId: page.id,
    title,
    description,
    dueAt,
    isDone,
    isArchived,
    isTrashed,
    rawStatus,
    tags,
    relationPageIds,
    notionUrl,
    lastEditedAt: page.last_edited_time ?? null,
    questType: inferQuestType({
      title,
      sourceLabel,
      defaultQuestType: defaultGameConfig?.quest_type ?? "side",
    }),
  };
}

export function buildNotionPropertyPayload(
  fields: {
    title?: string;
    description?: string | null;
    due_at?: string | null;
    tags?: string[];
    isDone?: boolean;
    isArchived?: boolean;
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

  if (fields.isArchived !== undefined && isMappedKey(propertyMap.archived)) {
    properties[propertyMap.archived] = {
      checkbox: fields.isArchived,
    };
  }

  return properties;
}
