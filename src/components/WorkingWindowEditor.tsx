"use client";

import React, { useState } from "react";
import { CalendarClock, Pin } from "lucide-react";
import {
  formatWorkingWindowPreview,
  getDefaultLeadDays,
} from "@/lib/working-window";
import type { QuestType } from "@/lib/types";

const LEAD_PRESETS = [2, 4, 7, 14, 30] as const;

interface WorkingWindowEditorProps {
  questType: QuestType;
  difficulty: number;
  dueAt: string | null;
  leadDays: number | null;
  startAt: string | null;
  pinned?: boolean;
  compact?: boolean;
  onChange: (next: {
    lead_days: number | null;
    start_at: string | null;
    pinned?: boolean;
  }) => void;
}

function isoToDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dateInputToIso(dateStr: string): string | null {
  if (!dateStr) return null;
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = parts;
  return new Date(y, m - 1, d, 0, 0, 0, 0).toISOString();
}

export function WorkingWindowEditor({
  questType,
  difficulty,
  dueAt,
  leadDays,
  startAt,
  pinned = false,
  compact = false,
  onChange,
}: WorkingWindowEditorProps) {
  const [customExpanded, setCustomExpanded] = useState(Boolean(startAt));
  const isCustomActive = Boolean(startAt) || customExpanded;
  const isAuto = !isCustomActive && leadDays == null;
  const defaultLead = getDefaultLeadDays(questType, difficulty);
  const previewText = formatWorkingWindowPreview({
    quest_type: questType,
    due_at: dueAt,
    difficulty,
    lead_days: leadDays,
    start_at: startAt,
  });

  return (
    <div
      className={`rounded border border-[#dcd0b8]/15 bg-[#0b0d13]/75 ${
        compact ? "space-y-2 p-2.5" : "space-y-2.5 p-3"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9e9687]">
          <CalendarClock className="h-3.5 w-3.5 text-[#7ecad6]" />
          Working Window
        </span>
        <button
          type="button"
          onClick={() =>
            onChange({
              lead_days: leadDays,
              start_at: startAt,
              pinned: !pinned,
            })
          }
          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] transition ${
            pinned
              ? "border-[#d9a648]/60 bg-[#d9a648]/18 text-[#f2cb79]"
              : "border-[#dcd0b8]/15 bg-[#11131a] text-[#9e9687] hover:text-[#ece6d8]"
          }`}
          title="Always show in the Working view regardless of start date"
        >
          <Pin className="h-2.5 w-2.5" />
          {pinned ? "Pinned" : "Pin"}
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => {
            setCustomExpanded(false);
            onChange({ lead_days: null, start_at: null, pinned });
          }}
          className={`rounded border px-2 py-1 font-mono text-[11px] transition ${
            isAuto
              ? "border-[#7ecad6]/65 bg-[#7ecad6]/18 text-[#a6dee7]"
              : "border-[#dcd0b8]/15 bg-[#11131a] text-[#9e9687] hover:text-[#ece6d8]"
          }`}
          title={`Automatic default: ${defaultLead}d before due date`}
        >
          Auto ({defaultLead}d)
        </button>

        {LEAD_PRESETS.map((days) => {
          const active = !isCustomActive && leadDays === days;
          return (
            <button
              key={days}
              type="button"
              onClick={() => {
                setCustomExpanded(false);
                onChange({ lead_days: days, start_at: null, pinned });
              }}
              className={`rounded border px-2 py-1 font-mono text-[11px] transition ${
                active
                  ? "border-[#7ecad6]/65 bg-[#7ecad6]/18 text-[#a6dee7]"
                  : "border-[#dcd0b8]/15 bg-[#11131a] text-[#9e9687] hover:text-[#ece6d8]"
              }`}
            >
              {days}d
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setCustomExpanded((prev) => !prev)}
          className={`rounded border px-2 py-1 font-mono text-[11px] transition ${
            isCustomActive
              ? "border-[#d9a648]/65 bg-[#d9a648]/18 text-[#f2cb79]"
              : "border-[#dcd0b8]/15 bg-[#11131a] text-[#9e9687] hover:text-[#ece6d8]"
          }`}
        >
          Custom Start Date
        </button>
      </div>

      {isCustomActive && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <input
            type="date"
            value={isoToDateInput(startAt)}
            onChange={(e) => {
              const iso = dateInputToIso(e.target.value);
              onChange({ lead_days: leadDays, start_at: iso, pinned });
            }}
            className="rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2.5 py-1 font-mono text-xs text-[#ece6d8] focus:border-[#d9a648] focus:outline-none"
          />
          {startAt && (
            <button
              type="button"
              onClick={() => {
                setCustomExpanded(false);
                onChange({ lead_days: leadDays, start_at: null, pinned });
              }}
              className="text-[11px] text-[#9e9687] hover:text-[#e45063]"
            >
              Clear date
            </button>
          )}
        </div>
      )}

      <p className="font-mono text-[11px] text-[#7ecad6]/90">{previewText}</p>
    </div>
  );
}
