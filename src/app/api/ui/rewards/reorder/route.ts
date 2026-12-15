import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { reorderRewardsCatalog } from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireOwnerAuth,
} from "@/lib/server/route-helpers";
import { reorderRewardsSchema } from "@/lib/server/schemas";

export async function POST(req: NextRequest) {
  const auth = await requireOwnerAuth();
  if (!auth.ok) return auth.response;

  try {
    const body = await parseJsonBody(req, reorderRewardsSchema);
    const result = await reorderRewardsCatalog(body.ordered_ids, "user");
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
