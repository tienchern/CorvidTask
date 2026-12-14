import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api-response";
import { verifyAgentBearerToken, verifyOwnerSession } from "@/lib/auth";
import { ServiceError } from "@/lib/server/quest-service";

export function requireAgentAuth(req: NextRequest) {
  const auth = verifyAgentBearerToken(req);
  if (!auth.authorized) {
    return apiError(auth.error ?? "Unauthorized", 401);
  }
  return null;
}

export async function requireOwnerAuth() {
  const auth = await verifyOwnerSession();
  if (!auth.authorized) {
    return { ok: false as const, response: apiError(auth.error ?? "Unauthorized", 401) };
  }
  return { ok: true as const, auth };
}

export function handleRouteError(err: unknown) {
  if (err instanceof ServiceError) {
    return apiError(err.message, err.status);
  }
  if (err instanceof z.ZodError) {
    const issue = err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    return apiError(`Validation error: ${issue}`, 400);
  }
  const message = err instanceof Error ? err.message : "Internal server error";
  return apiError(message, 500);
}

export async function parseJsonBody<T extends z.ZodTypeAny>(
  req: NextRequest,
  schema: T
): Promise<z.infer<T>> {
  let raw: unknown = {};
  const text = await req.text();
  if (text.trim().length > 0) {
    try {
      raw = JSON.parse(text);
    } catch {
      throw new ServiceError("Invalid JSON request body.", 400);
    }
  }
  return schema.parse(raw);
}
