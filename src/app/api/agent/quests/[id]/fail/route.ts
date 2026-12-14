import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { failQuest } from "@/lib/server/quest-service";
import { handleRouteError, requireAgentAuth } from "@/lib/server/route-helpers";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const { id } = await context.params;
    const result = await failQuest(id, "hermes");
    return apiOk(result, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
