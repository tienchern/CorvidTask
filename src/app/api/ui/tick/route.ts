import { apiOk } from "@/lib/api-response";
import { runEngineTick } from "@/lib/server/quest-service";
import { handleRouteError, requireOwnerAuth } from "@/lib/server/route-helpers";

export async function POST() {
  const auth = await requireOwnerAuth();
  if (!auth.ok) return auth.response;

  try {
    const result = await runEngineTick("user");
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
