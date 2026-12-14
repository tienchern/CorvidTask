import crypto from "crypto";
import type { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export function constantTimeEquals(a: string, b: string): boolean {
  const digestA = crypto.createHash("sha256").update(a, "utf8").digest();
  const digestB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function verifyAgentBearerToken(req: NextRequest): {
  authorized: boolean;
  error?: string;
} {
  const expected = process.env.HERMES_API_KEY;
  if (!expected) {
    return { authorized: false, error: "Server HERMES_API_KEY is not configured." };
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) {
    return { authorized: false, error: "Missing or malformed Authorization Bearer token." };
  }

  const provided = match[1].trim();
  if (!constantTimeEquals(provided, expected)) {
    return { authorized: false, error: "Invalid Bearer token." };
  }

  return { authorized: true };
}

export function isOwnerAllowed(user: {
  id: string;
  email?: string | null;
}): boolean {
  const allowedEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const allowedUserId = process.env.OWNER_USER_ID?.trim();

  if (!allowedEmail && !allowedUserId) {
    return false;
  }

  if (allowedUserId && user.id === allowedUserId) {
    return true;
  }

  if (allowedEmail && user.email && user.email.toLowerCase() === allowedEmail) {
    return true;
  }

  return false;
}

export async function verifyOwnerSession(): Promise<{
  authorized: boolean;
  userId?: string;
  email?: string | null;
  devBypass?: boolean;
  error?: string;
}> {
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.DEV_BYPASS_AUTH === "true"
  ) {
    return {
      authorized: true,
      userId: "dev-owner",
      email: process.env.OWNER_EMAIL ?? "dev@local",
      devBypass: true,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      authorized: false,
      error: "Supabase environment variables are not configured.",
    };
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { authorized: false, error: "Authentication required." };
  }

  if (!isOwnerAllowed(user)) {
    return {
      authorized: false,
      error: "Account is not on the owner allowlist.",
    };
  }

  return {
    authorized: true,
    userId: user.id,
    email: user.email ?? null,
  };
}
