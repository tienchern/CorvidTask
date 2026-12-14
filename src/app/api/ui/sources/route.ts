import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { upsertNotionSource } from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireOwnerAuth,
} from "@/lib/server/route-helpers";
import { upsertNotionSourceSchema } from "@/lib/server/schemas";

export async function POST(req: NextRequest) {
  const auth = await requireOwnerAuth();
  if (!auth.ok) return auth.response;

  try {
    const body = await parseJsonBody(req, upsertNotionSourceSchema);
    const saved = await upsertNotionSource(body);
    return apiOk(saved, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
