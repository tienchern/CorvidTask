import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { consumeInventoryItem } from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireAgentAuth,
} from "@/lib/server/route-helpers";
import { consumeInventorySchema } from "@/lib/server/schemas";

export async function POST(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const body = await parseJsonBody(req, consumeInventorySchema);
    const result = await consumeInventoryItem(body.entry_id, "hermes");
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
