import type { NextRequest } from "next/server";
import { apiOk } from "@/lib/api-response";
import { castSilkAbility } from "@/lib/server/quest-service";
import {
  handleRouteError,
  parseJsonBody,
  requireAgentAuth,
} from "@/lib/server/route-helpers";
import { silkAbilitySchema } from "@/lib/server/schemas";

export async function POST(req: NextRequest) {
  const denied = requireAgentAuth(req);
  if (denied) return denied;

  try {
    const body = await parseJsonBody(req, silkAbilitySchema);
    const result = await castSilkAbility(body, "hermes");
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
