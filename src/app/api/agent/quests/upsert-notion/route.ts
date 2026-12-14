import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { upsertNotionQuests } from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireAgentAuth,
} from "@/lib/server/route-helpers";
import { upsertNotionQuestsBodySchema } from "@/lib/server/schemas";

export async function POST(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const body = await parseJsonBody(req, upsertNotionQuestsBodySchema);
    const items = "items" in body ? body.items : [body];
    const result = await upsertNotionQuests(items, "hermes");
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
