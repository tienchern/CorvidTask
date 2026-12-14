import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { deleteQuestById, updateQuest } from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireAgentAuth,
} from "@/lib/server/route-helpers";
import { patchQuestSchema } from "@/lib/server/schemas";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const { id } = await context.params;
    const body = await parseJsonBody(req, patchQuestSchema);
    const result = await updateQuest(id, body, "hermes");
    return apiOk(result.quest);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const { id } = await context.params;
    const result = await deleteQuestById(id, "hermes");
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
