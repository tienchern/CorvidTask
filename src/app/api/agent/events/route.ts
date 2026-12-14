import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { listEvents } from "@/lib/server/quest-service";
import { handleRouteError, requireAgentAuth } from "@/lib/server/route-helpers";

export async function GET(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const { searchParams } = new URL(req.url);
    const limitParam = searchParams.get("limit");
    const since = searchParams.get("since") ?? undefined;
    const limit = limitParam ? Number(limitParam) : 30;
    const events = await listEvents({
      limit: Number.isFinite(limit) ? limit : 30,
      since,
    });
    return apiOk(events);
  } catch (err) {
    return handleRouteError(err);
  }
}
