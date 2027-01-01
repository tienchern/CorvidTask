import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { archiveQuestById, updateQuest } from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireOwnerAuth,
} from "@/lib/server/route-helpers";
import { patchQuestSchema } from "@/lib/server/schemas";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOwnerAuth();
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const body = await parseJsonBody(req, patchQuestSchema);
    const result = await updateQuest(id, body, "user");
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOwnerAuth();
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const result = await archiveQuestById(id, "user", { archiveInNotion: true });
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
