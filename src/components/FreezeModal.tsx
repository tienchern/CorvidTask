"use client";

import React, { useState } from "react";
import { Snowflake, X } from "lucide-react";
import { CardCornerFlourishes } from "@/components/SilksongOrnaments";

interface FreezeModalProps {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onActivate: (input: { reason: string | null; until: string | null }) => Promise<void>;
}

export function FreezeModal({
  open,
  busy,
  onClose,
  onActivate,
}: FreezeModalProps) {
  const [reason, setReason] = useState("");
  const [untilDate, setUntilDate] = useState("");

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const untilIso = untilDate
      ? new Date(`${untilDate}T23:59:59`).toISOString()
      : null;
    await onActivate({
      reason: reason.trim() ? reason.trim() : null,
      until: untilIso,
    });
    setReason("");
    setUntilDate("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="silk-card relative w-full max-w-md rounded-md border-[#7ecad6]/35 p-6">
        <CardCornerFlourishes />
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Snowflake className="h-5 w-5 text-[#7ecad6]" />
            <h2 className="font-display text-lg font-semibold text-[#ece6d8]">
              Freeze Wishboard
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#9e9687] transition hover:bg-white/5 hover:text-[#ece6d8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 text-xs leading-relaxed text-[#9e9687]">
          Pause streak decay, daily resets, and overdue Vitality penalties while you are away on vacation or other commitments. You can unfreeze anytime.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs uppercase tracking-wider text-[#9e9687]">
              Reason (Optional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Vacation, Finals Week, Travel"
              className="w-full rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-3 py-2 text-sm text-[#ece6d8] placeholder-[#656058] focus:border-[#7ecad6] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs uppercase tracking-wider text-[#9e9687]">
              Auto-Resume Date (Optional)
            </label>
            <input
              type="date"
              value={untilDate}
              onChange={(e) => setUntilDate(e.target.value)}
              className="w-full rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-3 py-2 text-sm text-[#ece6d8] focus:border-[#7ecad6] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#dcd0b8]/20 px-4 py-2 text-xs uppercase tracking-wider text-[#9e9687]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded border border-[#7ecad6]/65 bg-[#7ecad6]/20 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#a6dee7] transition hover:bg-[#7ecad6]/30 disabled:opacity-50"
            >
              <Snowflake className="h-3.5 w-3.5" />
              {busy ? "Freezing..." : "Activate Freeze"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
