import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { setFreezeMode } from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireAgentAuth,
} from "@/lib/server/route-helpers";
import { freezeModeSchema } from "@/lib/server/schemas";

export async function POST(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const body = await parseJsonBody(req, freezeModeSchema);
    const playerState = await setFreezeMode(body, "hermes");
    return apiOk({ playerState });
  } catch (err) {
    return handleRouteError(err);
  }
}
