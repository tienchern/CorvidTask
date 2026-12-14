import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import {
  getAgentStateSummary,
  patchPlayerState,
} from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireAgentAuth,
} from "@/lib/server/route-helpers";
import { patchPlayerStateSchema } from "@/lib/server/schemas";

export async function GET(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const summary = await getAgentStateSummary();
    return apiOk(summary);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const body = await parseJsonBody(req, patchPlayerStateSchema);
    const updated = await patchPlayerState(body, "hermes");
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
