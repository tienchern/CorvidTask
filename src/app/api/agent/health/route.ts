import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { getHealthStatus } from "@/lib/server/quest-service";
import { handleRouteError, requireAgentAuth } from "@/lib/server/route-helpers";

export async function GET(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const health = await getHealthStatus();
    return apiOk(health);
  } catch (err) {
    return handleRouteError(err);
  }
}
