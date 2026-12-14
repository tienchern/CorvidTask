import { apiOk } from "@/lib/api-response";
import { cancelPomodoroSession } from "@/lib/server/quest-service";
import { handleRouteError, requireOwnerAuth } from "@/lib/server/route-helpers";

export async function POST() {
  const auth = await requireOwnerAuth();
  if (!auth.ok) return auth.response;

  try {
    const playerState = await cancelPomodoroSession("user");
    return apiOk({ playerState });
  } catch (err) {
    return handleRouteError(err);
  }
}
