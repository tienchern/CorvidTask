"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  X,
} from "lucide-react";
import {
  formatDueDateLabel,
  getCalendarGridDays,
  parseLocalDateString,
  toLocalDateString,
} from "@/lib/due-date";

interface DueDatePickerProps {
  date: string;
  time: string;
  onChange: (next: { date: string; time: string }) => void;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function DueDatePicker({ date, time, onChange }: DueDatePickerProps) {
  const [open, setOpen] = useState(false);

  const initialView = useMemo(() => {
    const parsed = parseLocalDateString(date) ?? new Date();
    return { year: parsed.getFullYear(), month: parsed.getMonth() };
  }, [date]);

  const [viewYear, setViewYear] = useState(initialView.year);
  const [viewMonth, setViewMonth] = useState(initialView.month);

  const todayStr = toLocalDateString(new Date());
  const gridDays = useMemo(
    () => getCalendarGridDays(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const monthTitle = useMemo(
    () =>
      new Date(viewYear, viewMonth, 1).toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      }),
    [viewYear, viewMonth]
  );

  const toggleOpen = () => {
    if (!open) {
      const target = parseLocalDateString(date) ?? new Date();
      setViewYear(target.getFullYear());
      setViewMonth(target.getMonth());
    }
    setOpen((prev) => !prev);
  };

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const selectDate = (dateStr: string) => {
    onChange({ date: dateStr, time });
    const parsed = parseLocalDateString(dateStr);
    if (parsed) {
      setViewYear(parsed.getFullYear());
      setViewMonth(parsed.getMonth());
    }
  };

  const selectQuickOffset = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    selectDate(toLocalDateString(d));
  };

  const handleClear = () => {
    onChange({ date: "", time: "" });
  };

  const displayLabel = date ? formatDueDateLabel(date, time) : "";

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleOpen}
          aria-expanded={open}
          className={`flex min-w-0 flex-1 items-center gap-2 rounded border px-3 py-2 text-left text-sm transition ${
            open
              ? "border-[#c9384a] bg-[#0b0d13] text-[#ece6d8]"
              : "border-[#dcd0b8]/20 bg-[#0b0d13] text-[#ece6d8] hover:border-[#dcd0b8]/40"
          }`}
        >
          <Calendar
            className={`h-4 w-4 shrink-0 ${
              date ? "text-[#d9a648]" : "text-[#9e9687]"
            }`}
          />
          <span
            className={`truncate ${
              displayLabel ? "text-[#ece6d8]" : "text-[#656058]"
            }`}
          >
            {displayLabel || "Select a due date (optional)"}
          </span>
        </button>

        {date && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded border border-[#dcd0b8]/20 bg-[#0b0d13] text-[#9e9687] transition hover:border-[#c9384a]/50 hover:text-[#e45063]"
            aria-label="Clear due date"
            title="Clear due date"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {open && (
        <div className="space-y-3 rounded border border-[#dcd0b8]/18 bg-[#0b0d13]/95 p-3 shadow-lg">
          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: "Today", offset: 0 },
              { label: "Tomorrow", offset: 1 },
              { label: "+7 Days", offset: 7 },
            ].map((preset) => {
              const target = new Date();
              target.setDate(target.getDate() + preset.offset);
              const presetStr = toLocalDateString(target);
              const active = date === presetStr;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => selectQuickOffset(preset.offset)}
                  className={`rounded border px-2 py-1 font-mono text-[11px] transition ${
                    active
                      ? "border-[#c9384a]/70 bg-[#c9384a]/20 text-[#ece6d8]"
                      : "border-[#dcd0b8]/15 bg-[#11131a] text-[#9e9687] hover:border-[#dcd0b8]/35 hover:text-[#ece6d8]"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            {date && (
              <button
                type="button"
                onClick={handleClear}
                className="ml-auto font-mono text-[11px] text-[#9e9687] transition hover:text-[#e45063]"
              >
                No deadline
              </button>
            )}
          </div>

          {/* Month Header */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="rounded border border-[#dcd0b8]/15 bg-[#11131a] p-1 text-[#9e9687] transition hover:border-[#dcd0b8]/35 hover:text-[#ece6d8]"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-display text-sm font-semibold tracking-wide text-[#ece6d8]">
              {monthTitle}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="rounded border border-[#dcd0b8]/15 bg-[#11131a] p-1 text-[#9e9687] transition hover:border-[#dcd0b8]/35 hover:text-[#ece6d8]"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center font-mono text-[10px] uppercase tracking-wider text-[#9e9687]">
            {WEEKDAYS.map((wd) => (
              <span key={wd} className="py-1">
                {wd}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1">
            {gridDays.map((cell) => {
              const isSelected = date === cell.dateStr;
              const isToday = todayStr === cell.dateStr;
              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => selectDate(cell.dateStr)}
                  aria-label={cell.dateStr}
                  aria-pressed={isSelected}
                  className={`flex h-9 items-center justify-center rounded font-mono text-xs transition ${
                    isSelected
                      ? "border border-[#e45063]/80 bg-[#c9384a] font-semibold text-[#ece6d8] shadow-[0_0_12px_-4px_rgba(201,56,74,0.85)]"
                      : isToday
                        ? "border border-[#7ecad6]/65 bg-[#7ecad6]/12 font-semibold text-[#a6dee7] hover:bg-[#7ecad6]/22"
                        : cell.inMonth
                          ? "border border-transparent text-[#ece6d8] hover:border-[#dcd0b8]/25 hover:bg-white/5"
                          : "border border-transparent text-[#656058] hover:border-[#dcd0b8]/15 hover:text-[#9e9687]"
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          {/* Done Footer */}
          <div className="flex justify-end border-t border-[#dcd0b8]/10 pt-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded border border-[#dcd0b8]/20 bg-[#11131a] px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-[#ece6d8] transition hover:border-[#dcd0b8]/40"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Optional Time Row */}
      {date && (
        <div className="flex flex-wrap items-center gap-2">
          {time ? (
            <>
              <div className="inline-flex items-center gap-1.5 rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-2.5 py-1.5">
                <Clock className="h-3.5 w-3.5 text-[#7ecad6]" />
                <input
                  type="time"
                  value={time}
                  onChange={(e) => onChange({ date, time: e.target.value })}
                  aria-label="Due time"
                  className="bg-transparent font-mono text-xs text-[#ece6d8] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => onChange({ date, time: "" })}
                className="text-[11px] text-[#9e9687] transition hover:text-[#e45063]"
              >
                Remove time
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onChange({ date, time: "17:00" })}
              className="inline-flex items-center gap-1.5 rounded border border-[#dcd0b8]/15 bg-[#0b0d13]/70 px-2.5 py-1 text-[11px] text-[#9e9687] transition hover:border-[#7ecad6]/45 hover:text-[#a6dee7]"
            >
              <Clock className="h-3 w-3" />
              Add time (optional)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
