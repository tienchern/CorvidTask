import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import {
  handleRouteError,
  parseJsonBody,
  requireAgentAuth,
} from "@/lib/server/route-helpers";
import { syncNotionBodySchema } from "@/lib/server/schemas";
import { syncNotionSources } from "@/lib/server/sync-service";

export async function POST(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const body = await parseJsonBody(req, syncNotionBodySchema);
    const result = await syncNotionSources({
      sourceId: body.source_id,
      actor: "hermes",
    });
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
