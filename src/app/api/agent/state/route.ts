import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { getAgentStateSummary } from "@/lib/server/quest-service";
import { handleRouteError, requireAgentAuth } from "@/lib/server/route-helpers";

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
