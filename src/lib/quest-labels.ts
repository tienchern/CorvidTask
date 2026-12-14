import type { QuestRecord } from "@/lib/types";

export function getQuestAffiliation(
  quest: Pick<QuestRecord, "tags" | "game_data">
): string | null {
  const explicitCourse =
    typeof quest.game_data?.course === "string"
      ? quest.game_data.course.trim()
      : "";
  if (explicitCourse) return explicitCourse;

  const tags = Array.isArray(quest.tags)
    ? quest.tags
        .map((t) => (typeof t === "string" ? t.trim() : ""))
        .filter(Boolean)
    : [];
  if (tags.length === 0) return null;

  return tags.slice(0, 2).join(", ");
}

export function formatQuestOptionLabel(
  quest: Pick<QuestRecord, "title" | "quest_type" | "tags" | "game_data">,
  options?: { includeType?: boolean }
): string {
  const includeType = options?.includeType ?? true;
  const prefix = includeType ? `[${quest.quest_type.toUpperCase()}] ` : "";
  const affiliation = getQuestAffiliation(quest);
  return affiliation
    ? `${prefix}${quest.title} — ${affiliation}`
    : `${prefix}${quest.title}`;
}
