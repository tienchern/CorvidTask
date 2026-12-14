import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { resetPlayerState } from "@/lib/server/quest-service";
import { handleRouteError, requireAgentAuth } from "@/lib/server/route-helpers";

export async function POST(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const updated = await resetPlayerState("hermes");
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
