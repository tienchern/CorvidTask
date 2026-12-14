"use client";

import React, { useState } from "react";
import { KeyRound, Lock, LogOut, Mail, ShieldAlert } from "lucide-react";
import {
  CardCornerFlourishes,
  FiligreeDivider,
} from "@/components/SilksongOrnaments";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface AuthGateProps {
  errorMessage: string;
  onSignedIn?: () => void;
}

export function AuthGate({ errorMessage }: AuthGateProps) {
  const [authMode, setAuthMode] = useState<"password" | "magic">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const supabase = createSupabaseBrowserClient();

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !email.trim()) return;
    setLoading(true);
    setStatus(null);

    if (authMode === "password") {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      setLoading(false);
      if (error) {
        setStatus(`Error: ${error.message}`);
      } else {
        window.location.reload();
      }
      return;
    }

    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    setLoading(false);
    if (error) {
      setStatus(`Error: ${error.message}`);
    } else {
      setStatus("Magic link dispatched. Check your inbox to sign in.");
    }
  };

  const handleOAuth = async (provider: "google" | "github") => {
    if (!supabase) return;
    setLoading(true);
    setStatus(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      setStatus(`Error: ${error.message}`);
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    window.location.reload();
  };

  const isAllowlistError = errorMessage.toLowerCase().includes("allowlist");

  return (
    <div className="relative z-10 flex min-h-screen items-center justify-center p-4">
      <div className="silk-card w-full max-w-md rounded-md p-7">
        <CardCornerFlourishes />
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#c9384a]/50 bg-[#c9384a]/15">
            <KeyRound className="h-5 w-5 text-[#e45063]" />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[#ece6d8]">
            Wishboard
          </h1>
          <p className="mt-1 text-xs text-[#9e9687]">
            Owner-restricted Quest &amp; Focus Ledger
          </p>
        </div>

        <FiligreeDivider className="my-5" />

        {!supabase ? (
          <div className="space-y-3 rounded border border-[#d9a648]/35 bg-[#d9a648]/10 p-4 text-xs text-[#f2cb79]">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="h-4 w-4" />
              Supabase Configuration Required
            </div>
            <p className="leading-relaxed text-[#ece6d8]/85">
              Set <code className="text-[#f2cb79]">NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
              <code className="text-[#f2cb79]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>,{" "}
              <code className="text-[#f2cb79]">SUPABASE_SERVICE_ROLE_KEY</code>, and{" "}
              <code className="text-[#f2cb79]">OWNER_EMAIL</code> in{" "}
              <code className="text-[#f2cb79]">.env.local</code> (or enable{" "}
              <code className="text-[#f2cb79]">DEV_BYPASS_AUTH=true</code> locally).
            </p>
          </div>
        ) : isAllowlistError ? (
          <div className="space-y-4 text-center">
            <p className="rounded border border-[#c9384a]/40 bg-[#c9384a]/10 p-3 text-xs text-[#f28a97]">
              {errorMessage}
            </p>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 rounded border border-[#dcd0b8]/25 px-4 py-2 text-xs text-[#ece6d8] hover:border-[#c9384a]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out &amp; Switch Account
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-1.5 rounded border border-[#dcd0b8]/12 bg-[#0b0d13] p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("password");
                  setStatus(null);
                }}
                className={`rounded-sm py-1.5 text-xs font-medium transition ${
                  authMode === "password"
                    ? "bg-[#c9384a]/25 text-[#ece6d8]"
                    : "text-[#9e9687] hover:text-[#ece6d8]"
                }`}
              >
                Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("magic");
                  setStatus(null);
                }}
                className={`rounded-sm py-1.5 text-xs font-medium transition ${
                  authMode === "magic"
                    ? "bg-[#c9384a]/25 text-[#ece6d8]"
                    : "text-[#9e9687] hover:text-[#ece6d8]"
                }`}
              >
                Magic Link
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] uppercase tracking-wider text-[#9e9687]">
                  Owner Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#656058]" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded border border-[#dcd0b8]/20 bg-[#0b0d13] py-2 pr-3 pl-9 text-sm text-[#ece6d8] placeholder-[#656058] focus:border-[#c9384a] focus:outline-none"
                    required
                  />
                </div>
              </div>

              {authMode === "password" && (
                <div>
                  <label className="mb-1 block text-[11px] uppercase tracking-wider text-[#9e9687]">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#656058]" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded border border-[#dcd0b8]/20 bg-[#0b0d13] py-2 pr-3 pl-9 text-sm text-[#ece6d8] placeholder-[#656058] focus:border-[#c9384a] focus:outline-none"
                      required
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded border border-[#e45063]/65 bg-[#c9384a] py-2.5 text-xs font-semibold uppercase tracking-wider text-[#ece6d8] transition hover:bg-[#d94457] disabled:opacity-50"
              >
                {loading
                  ? "Signing in..."
                  : authMode === "password"
                    ? "Sign In"
                    : "Send Magic Link"}
              </button>
            </form>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleOAuth("google")}
                className="rounded border border-[#dcd0b8]/20 bg-[#0b0d13] py-2 text-xs font-medium text-[#ece6d8] transition hover:border-[#dcd0b8]/45"
              >
                Google OAuth
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleOAuth("github")}
                className="rounded border border-[#dcd0b8]/20 bg-[#0b0d13] py-2 text-xs font-medium text-[#ece6d8] transition hover:border-[#dcd0b8]/45"
              >
                GitHub OAuth
              </button>
            </div>

            {status && (
              <p className="rounded border border-[#7ecad6]/35 bg-[#7ecad6]/10 p-2.5 text-center text-xs text-[#a6dee7]">
                {status}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
