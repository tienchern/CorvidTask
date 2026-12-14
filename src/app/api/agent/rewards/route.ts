import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import {
  addCustomRewardToCatalog,
  ensurePlayerState,
} from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireAgentAuth,
} from "@/lib/server/route-helpers";
import { createCustomRewardSchema } from "@/lib/server/schemas";

export async function GET(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const playerState = await ensurePlayerState();
    return apiOk({
      rosaries: playerState.stats.rosaries,
      catalog: playerState.config.rewards_catalog,
      inventory: playerState.inventory,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const body = await parseJsonBody(req, createCustomRewardSchema);
    const result = await addCustomRewardToCatalog(body, "hermes");
    return apiOk(result, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
