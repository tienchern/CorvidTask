import type { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api-response";
import {
  clearQuestsBySource,
  createQuest,
  listQuests,
} from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireAgentAuth,
} from "@/lib/server/route-helpers";
import { createQuestSchema } from "@/lib/server/schemas";
import type { QuestStatus } from "@/lib/types";

export async function GET(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") as QuestStatus | null;
    const source = searchParams.get("source") as "notion" | "native" | null;
    const questType = searchParams.get("quest_type");
    const tag = searchParams.get("tag");
    const dueBefore = searchParams.get("due_before");
    const limitParam = searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : 50;

    const quests = await listQuests({
      ...(status ? { status } : {}),
      ...(source ? { source } : {}),
      ...(questType ? { quest_type: questType } : {}),
      ...(tag ? { tag } : {}),
      ...(dueBefore ? { due_before: dueBefore } : {}),
      limit: Number.isFinite(limit) ? limit : 50,
    });

    return apiOk(quests);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const body = await parseJsonBody(req, createQuestSchema);
    const created = await createQuest(body, "hermes");
    return apiOk(created, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const { searchParams } = new URL(req.url);
    const source = searchParams.get("source");
    if (source !== "notion") {
      return apiError("Query parameter source=notion is required.", 400);
    }
    const resetHp = searchParams.get("reset_hp") === "true";
    const result = await clearQuestsBySource("notion", { resetHp }, "hermes");
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
