import { apiOk } from "@/lib/api-response";
import {
  ensurePlayerState,
  listEvents,
  listNotionSources,
  listQuests,
} from "@/lib/server/quest-service";
import { handleRouteError, requireOwnerAuth } from "@/lib/server/route-helpers";

export async function GET() {
  const auth = await requireOwnerAuth();
  if (!auth.ok) return auth.response;

  try {
    const [playerState, quests, sources, events] = await Promise.all([
      ensurePlayerState(),
      listQuests({ status: "all", limit: 150 }),
      listNotionSources(),
      listEvents({ limit: 40 }),
    ]);

    return apiOk({
      user: {
        id: auth.auth.userId,
        email: auth.auth.email,
        devBypass: Boolean(auth.auth.devBypass),
      },
      playerState,
      quests,
      sources,
      events,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
