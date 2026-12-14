import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { completeQuest } from "@/lib/server/quest-service";
import { handleRouteError, requireOwnerAuth } from "@/lib/server/route-helpers";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOwnerAuth();
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const result = await completeQuest(id, "user");
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
