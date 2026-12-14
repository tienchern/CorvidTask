import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import {
  constantTimeEquals,
  isOwnerAllowed,
  verifyAgentBearerToken,
} from "@/lib/auth";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

describe("Auth & Security", () => {
  it("performs constant-time comparison accurately", () => {
    expect(constantTimeEquals("secret-key-123", "secret-key-123")).toBe(true);
    expect(constantTimeEquals("secret-key-123", "secret-key-124")).toBe(false);
    expect(constantTimeEquals("short", "much-longer-token")).toBe(false);
  });

  it("verifies /api/agent/* Bearer token against HERMES_API_KEY", () => {
    process.env.HERMES_API_KEY = "hermes-super-secret";

    const missing = new NextRequest("http://localhost:3000/api/agent/health");
    expect(verifyAgentBearerToken(missing).authorized).toBe(false);

    const wrong = new NextRequest("http://localhost:3000/api/agent/health", {
      headers: { authorization: "Bearer wrong-key" },
    });
    expect(verifyAgentBearerToken(wrong).authorized).toBe(false);

    const valid = new NextRequest("http://localhost:3000/api/agent/health", {
      headers: { authorization: "Bearer hermes-super-secret" },
    });
    expect(verifyAgentBearerToken(valid).authorized).toBe(true);
  });

  it("enforces single-owner email and user ID allowlist", () => {
    process.env.OWNER_EMAIL = "Owner@Example.com";
    process.env.OWNER_USER_ID = "user-uuid-1";

    expect(isOwnerAllowed({ id: "other", email: "owner@example.com" })).toBe(true);
    expect(isOwnerAllowed({ id: "user-uuid-1", email: "other@example.com" })).toBe(true);
    expect(isOwnerAllowed({ id: "other", email: "intruder@example.com" })).toBe(false);
  });
});
