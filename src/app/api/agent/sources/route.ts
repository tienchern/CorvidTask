import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { listNotionSources, upsertNotionSource } from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireAgentAuth,
} from "@/lib/server/route-helpers";
import { upsertNotionSourceSchema } from "@/lib/server/schemas";

export async function GET(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const sources = await listNotionSources();
    return apiOk(sources);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const body = await parseJsonBody(req, upsertNotionSourceSchema);
    const saved = await upsertNotionSource(body);
    return apiOk(saved, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
