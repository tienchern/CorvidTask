"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ListChecks, Plus, Trash2, X } from "lucide-react";
import type { QuestChecklistItem } from "@/lib/types";

interface ChecklistEditorProps {
  items: QuestChecklistItem[];
  onChange: (next: QuestChecklistItem[]) => void;
  resetKey?: string;
}

export function ChecklistEditor({
  items,
  onChange,
  resetKey,
}: ChecklistEditorProps) {
  const [expanded, setExpanded] = useState(items.length > 0);
  const [draftText, setDraftText] = useState("");
  const prevResetKeyRef = useRef(resetKey);

  useEffect(() => {
    if (prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey;
      setExpanded(items.length > 0);
      setDraftText("");
    }
  }, [resetKey, items.length]);

  const handleAddStep = () => {
    const text = draftText.trim();
    if (!text) return;
    const next: QuestChecklistItem[] = [
      ...items,
      {
        id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text,
        done: false,
      },
    ];
    setDraftText("");
    onChange(next);
  };

  if (!expanded && items.length === 0) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="inline-flex items-center gap-1.5 rounded border border-dashed border-[#dcd0b8]/20 bg-[#0b0d13]/50 px-3 py-1.5 text-xs text-[#9e9687] transition hover:border-[#7ecad6]/50 hover:text-[#a6dee7]"
      >
        <ListChecks className="h-3.5 w-3.5" />
        + Add Checklist
      </button>
    );
  }

  const doneCount = items.filter((c) => c.done).length;

  return (
    <div className="rounded border border-[#dcd0b8]/15 bg-[#0b0d13]/80 p-3">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 font-medium text-[#ece6d8]">
          <ListChecks className="h-3.5 w-3.5 text-[#7ecad6]" />
          Checklist
          {items.length > 0 && (
            <span className="font-mono text-[#7ecad6]">
              ({doneCount}/{items.length})
            </span>
          )}
        </span>

        <button
          type="button"
          onClick={() => {
            setDraftText("");
            setExpanded(false);
            if (items.length > 0) onChange([]);
          }}
          className="inline-flex items-center gap-1 text-[11px] text-[#9e9687] transition hover:text-[#e45063]"
          title={items.length > 0 ? "Clear and remove checklist" : "Hide checklist"}
        >
          <Trash2 className="h-3 w-3" />
          {items.length > 0 ? "Clear" : "Hide"}
        </button>
      </div>

      {items.length > 0 && (
        <div className="mb-2.5 space-y-1.5">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 rounded border border-[#dcd0b8]/10 bg-[#11131a] px-2.5 py-1.5 text-xs"
            >
              <button
                type="button"
                onClick={() =>
                  onChange(
                    items.map((c) =>
                      c.id === item.id ? { ...c, done: !c.done } : c
                    )
                  )
                }
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border ${
                    item.done
                      ? "border-[#4da87b]/70 bg-[#4da87b]/25 text-[#82d9ad]"
                      : "border-[#dcd0b8]/25 bg-black/30"
                  }`}
                >
                  {item.done && <Check className="h-3 w-3" />}
                </span>
                <span
                  className={`truncate ${
                    item.done ? "text-[#9e9687] line-through" : "text-[#ece6d8]"
                  }`}
                >
                  {item.text}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onChange(items.filter((c) => c.id !== item.id))}
                className="rounded p-0.5 text-[#656058] hover:text-[#e45063]"
                title="Remove item"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-1.5">
        <input
          type="text"
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddStep();
            }
          }}
          placeholder="Add step (e.g. Drop off package)..."
          className="min-w-0 flex-1 rounded border border-[#dcd0b8]/15 bg-[#11131a] px-2.5 py-1.5 text-xs text-[#ece6d8] placeholder-[#656058] focus:border-[#7ecad6] focus:outline-none"
        />
        <button
          type="button"
          disabled={!draftText.trim()}
          onClick={handleAddStep}
          className="inline-flex items-center gap-1 rounded border border-[#7ecad6]/40 bg-[#7ecad6]/15 px-2.5 py-1 text-xs font-medium text-[#a6dee7] transition hover:bg-[#7ecad6]/25 disabled:opacity-40"
        >
          <Plus className="h-3 w-3" />
          Add
        </button>
      </div>
    </div>
  );
}
