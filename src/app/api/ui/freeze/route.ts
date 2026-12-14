import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { setFreezeMode } from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireOwnerAuth,
} from "@/lib/server/route-helpers";
import { freezeModeSchema } from "@/lib/server/schemas";

export async function POST(req: NextRequest) {
  const auth = await requireOwnerAuth();
  if (!auth.ok) return auth.response;

  try {
    const body = await parseJsonBody(req, freezeModeSchema);
    const playerState = await setFreezeMode(body, "user");
    return apiOk({ playerState });
  } catch (err) {
    return handleRouteError(err);
  }
}
