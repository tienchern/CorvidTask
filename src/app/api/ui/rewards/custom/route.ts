import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { addCustomRewardToCatalog } from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireOwnerAuth,
} from "@/lib/server/route-helpers";
import { createCustomRewardSchema } from "@/lib/server/schemas";

export async function POST(req: NextRequest) {
  const auth = await requireOwnerAuth();
  if (!auth.ok) return auth.response;

  try {
    const body = await parseJsonBody(req, createCustomRewardSchema);
    const result = await addCustomRewardToCatalog(body, "user");
    return apiOk(result, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
