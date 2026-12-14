import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import {
  handleRouteError,
  parseJsonBody,
  requireOwnerAuth,
} from "@/lib/server/route-helpers";
import { syncNotionBodySchema } from "@/lib/server/schemas";
import { syncNotionSources } from "@/lib/server/sync-service";

export async function POST(req: NextRequest) {
  const auth = await requireOwnerAuth();
  if (!auth.ok) return auth.response;

  try {
    const body = await parseJsonBody(req, syncNotionBodySchema);
    const result = await syncNotionSources({
      sourceId: body.source_id,
      actor: "user",
    });
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
