"use client";

import React, { useEffect } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Filter,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  CardCornerFlourishes,
  FiligreeDivider,
} from "@/components/SilksongOrnaments";
import {
  DEFAULT_WISHBOARD_SORT,
  SORT_FIELD_LABELS,
  type DueWindowFilter,
  type SubtaskScopeFilter,
  type WishboardSortConfig,
  type WishboardSortField,
} from "@/lib/wishboard-sort";

interface WishboardSortModalProps {
  open: boolean;
  config: WishboardSortConfig;
  availableTags: string[];
  matchCount: number;
  onChange: (next: WishboardSortConfig) => void;
  onReset: () => void;
  onClose: () => void;
}

const PRIMARY_FIELDS = Object.keys(SORT_FIELD_LABELS) as WishboardSortField[];

const DUE_WINDOW_OPTIONS: Array<{ value: DueWindowFilter; label: string }> = [
  { value: "all", label: "Any Deadline" },
  { value: "actionable", label: "Now (7d + Undated)" },
  { value: "overdue", label: "Overdue Only" },
  { value: "today", label: "Due Today" },
  { value: "week", label: "Next 7 Days" },
  { value: "has_due", label: "Has Deadline" },
  { value: "no_due", label: "No Deadline" },
];

const SUBTASK_SCOPE_OPTIONS: Array<{ value: SubtaskScopeFilter; label: string }> = [
  { value: "all", label: "All Quests" },
  { value: "hide_subtasks", label: "Hide Linked Subtasks" },
  { value: "only_subtasks", label: "Linked Subtasks Only" },
];

export function WishboardSortModal({
  open,
  config,
  availableTags,
  matchCount,
  onChange,
  onReset,
  onClose,
}: WishboardSortModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const primaryMeta = SORT_FIELD_LABELS[config.primaryField];
  const secondaryMeta =
    config.secondaryField !== "none"
      ? SORT_FIELD_LABELS[config.secondaryField]
      : null;

  const isDefault =
    JSON.stringify(config) === JSON.stringify(DEFAULT_WISHBOARD_SORT);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wishboard-sort-modal-title"
        className="silk-card relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-md p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <CardCornerFlourishes />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[#d9a648]">
              <SlidersHorizontal className="h-4 w-4" />
              <span className="font-mono text-[11px] uppercase tracking-wider">
                Wishboard Order
              </span>
            </div>
            <h2
              id="wishboard-sort-modal-title"
              className="mt-1 font-display text-xl font-bold text-[#ece6d8]"
            >
              Sorting & Granular Filters
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#9e9687] transition hover:bg-white/5 hover:text-[#ece6d8]"
            aria-label="Close sorting controls"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <FiligreeDivider className="my-4" />

        <div className="space-y-5">
          {/* Primary Sort */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#ece6d8]">
              <ArrowUpDown className="h-3.5 w-3.5 text-[#7ecad6]" />
              Primary Sort
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-[#9e9687]">
                  Sort By
                </label>
                <select
                  value={config.primaryField}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      primaryField: e.target.value as WishboardSortField,
                    })
                  }
                  className="w-full rounded border border-[#dcd0b8]/15 bg-[#0b0d13] px-2.5 py-2 text-xs text-[#ece6d8] focus:border-[#c9384a] focus:outline-none"
                >
                  {PRIMARY_FIELDS.map((field) => (
                    <option key={field} value={field}>
                      {SORT_FIELD_LABELS[field].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[#9e9687]">
                  Direction
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onChange({ ...config, primaryDirection: "asc" })
                    }
                    className={`inline-flex items-center justify-center gap-1 rounded border px-2 py-2 text-[11px] font-medium transition ${
                      config.primaryDirection === "asc"
                        ? "border-[#7ecad6]/60 bg-[#7ecad6]/15 text-[#a6dee7]"
                        : "border-[#dcd0b8]/15 bg-[#0b0d13] text-[#9e9687] hover:text-[#ece6d8]"
                    }`}
                  >
                    <ArrowUp className="h-3 w-3 shrink-0" />
                    <span className="truncate">{primaryMeta.ascLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({ ...config, primaryDirection: "desc" })
                    }
                    className={`inline-flex items-center justify-center gap-1 rounded border px-2 py-2 text-[11px] font-medium transition ${
                      config.primaryDirection === "desc"
                        ? "border-[#7ecad6]/60 bg-[#7ecad6]/15 text-[#a6dee7]"
                        : "border-[#dcd0b8]/15 bg-[#0b0d13] text-[#9e9687] hover:text-[#ece6d8]"
                    }`}
                  >
                    <ArrowDown className="h-3 w-3 shrink-0" />
                    <span className="truncate">{primaryMeta.descLabel}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Secondary Tie-Breaker */}
            <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-[#9e9687]">
                  Then By (Tie-Breaker)
                </label>
                <select
                  value={config.secondaryField}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      secondaryField: e.target.value as WishboardSortField | "none",
                    })
                  }
                  className="w-full rounded border border-[#dcd0b8]/15 bg-[#0b0d13] px-2.5 py-2 text-xs text-[#ece6d8] focus:border-[#c9384a] focus:outline-none"
                >
                  <option value="none">None (Title A → Z)</option>
                  {PRIMARY_FIELDS.map((field) => (
                    <option key={field} value={field}>
                      {SORT_FIELD_LABELS[field].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[#9e9687]">
                  Tie-Breaker Order
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={!secondaryMeta}
                    onClick={() =>
                      onChange({ ...config, secondaryDirection: "asc" })
                    }
                    className={`inline-flex items-center justify-center gap-1 rounded border px-2 py-2 text-[11px] font-medium transition disabled:opacity-40 ${
                      config.secondaryDirection === "asc" && secondaryMeta
                        ? "border-[#d9a648]/60 bg-[#d9a648]/15 text-[#f2cb79]"
                        : "border-[#dcd0b8]/15 bg-[#0b0d13] text-[#9e9687] hover:text-[#ece6d8]"
                    }`}
                  >
                    <ArrowUp className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      {secondaryMeta ? secondaryMeta.ascLabel : "Asc"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!secondaryMeta}
                    onClick={() =>
                      onChange({ ...config, secondaryDirection: "desc" })
                    }
                    className={`inline-flex items-center justify-center gap-1 rounded border px-2 py-2 text-[11px] font-medium transition disabled:opacity-40 ${
                      config.secondaryDirection === "desc" && secondaryMeta
                        ? "border-[#d9a648]/60 bg-[#d9a648]/15 text-[#f2cb79]"
                        : "border-[#dcd0b8]/15 bg-[#0b0d13] text-[#9e9687] hover:text-[#ece6d8]"
                    }`}
                  >
                    <ArrowDown className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      {secondaryMeta ? secondaryMeta.descLabel : "Desc"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Priority Pinning Toggles */}
          <section className="space-y-2 rounded border border-[#dcd0b8]/12 bg-[#0b0d13]/70 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9e9687]">
              Priority Pinning
            </p>
            <label className="flex cursor-pointer items-center justify-between gap-3 py-1 text-xs text-[#ece6d8]">
              <span>
                Pin overdue quests first
                <span className="block text-[11px] text-[#9e9687]">
                  Keep past-due active wishes at the top of the board
                </span>
              </span>
              <input
                type="checkbox"
                checked={config.pinOverdueFirst}
                onChange={(e) =>
                  onChange({ ...config, pinOverdueFirst: e.target.checked })
                }
                className="h-4 w-4 accent-[#c9384a]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[#dcd0b8]/10 pt-2 pb-1 text-xs text-[#ece6d8]">
              <span>
                Pin Boss Trials first
                <span className="block text-[11px] text-[#9e9687]">
                  Show multi-session Boss Trials ahead of other wishes
                </span>
              </span>
              <input
                type="checkbox"
                checked={config.pinBossFirst}
                onChange={(e) =>
                  onChange({ ...config, pinBossFirst: e.target.checked })
                }
                className="h-4 w-4 accent-[#d9a648]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[#dcd0b8]/10 pt-2 text-xs text-[#ece6d8]">
              <span>
                Place undated quests last
                <span className="block text-[11px] text-[#9e9687]">
                  Keep wishes without a deadline below dated ones when sorting by due date
                </span>
              </span>
              <input
                type="checkbox"
                checked={config.noDeadlineLast}
                onChange={(e) =>
                  onChange({ ...config, noDeadlineLast: e.target.checked })
                }
                className="h-4 w-4 accent-[#7ecad6]"
              />
            </label>
          </section>

          {/* Granular Filters */}
          <section className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#ece6d8]">
              <Filter className="h-3.5 w-3.5 text-[#d9a648]" />
              Granular Filters
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-[#9e9687]">
                  Due Window
                </label>
                <select
                  value={config.dueWindow}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      dueWindow: e.target.value as DueWindowFilter,
                    })
                  }
                  className="w-full rounded border border-[#dcd0b8]/15 bg-[#0b0d13] px-2.5 py-2 text-xs text-[#ece6d8] focus:border-[#c9384a] focus:outline-none"
                >
                  {DUE_WINDOW_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[#9e9687]">
                  Subtask Structure
                </label>
                <select
                  value={config.subtaskScope}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      subtaskScope: e.target.value as SubtaskScopeFilter,
                    })
                  }
                  className="w-full rounded border border-[#dcd0b8]/15 bg-[#0b0d13] px-2.5 py-2 text-xs text-[#ece6d8] focus:border-[#c9384a] focus:outline-none"
                >
                  {SUBTASK_SCOPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[#9e9687]">
                  Minimum Difficulty
                </label>
                <select
                  value={config.minDifficulty}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      minDifficulty: Number(e.target.value),
                    })
                  }
                  className="w-full rounded border border-[#dcd0b8]/15 bg-[#0b0d13] px-2.5 py-2 text-xs text-[#ece6d8] focus:border-[#c9384a] focus:outline-none"
                >
                  <option value={1}>Any Difficulty (1★+)</option>
                  <option value={2}>2★ and above</option>
                  <option value={3}>3★ and above</option>
                  <option value={4}>4★ and above</option>
                  <option value={5}>5★ only</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[#9e9687]">
                  Tag / Course
                </label>
                <select
                  value={config.selectedTag}
                  onChange={(e) =>
                    onChange({ ...config, selectedTag: e.target.value })
                  }
                  className="w-full rounded border border-[#dcd0b8]/15 bg-[#0b0d13] px-2.5 py-2 text-xs text-[#ece6d8] focus:border-[#c9384a] focus:outline-none"
                >
                  <option value="">All Tags ({availableTags.length})</option>
                  {availableTags.map((tag) => (
                    <option key={tag} value={tag}>
                      #{tag}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>
        </div>

        <FiligreeDivider className="my-5" />

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={isDefault}
              onClick={onReset}
              className="inline-flex items-center gap-1.5 rounded border border-[#dcd0b8]/20 px-3 py-1.5 text-xs text-[#9e9687] transition hover:border-[#dcd0b8]/40 hover:text-[#ece6d8] disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </button>
            <span className="font-mono text-[11px] text-[#9e9687]">
              {matchCount} {matchCount === 1 ? "wish" : "wishes"} shown
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#e45063]/60 bg-[#c9384a] px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#ece6d8] transition hover:bg-[#d94457]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
