import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import {
  deleteRewardFromCatalog,
  updateRewardInCatalog,
} from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireAgentAuth,
} from "@/lib/server/route-helpers";
import { updateRewardSchema } from "@/lib/server/schemas";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const { id } = await context.params;
    const body = await parseJsonBody(req, updateRewardSchema);
    const result = await updateRewardInCatalog(id, body, "hermes");
    return apiOk(result);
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
    const result = await deleteRewardFromCatalog(id, "hermes");
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
