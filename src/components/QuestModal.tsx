"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { CardCornerFlourishes } from "@/components/SilksongOrnaments";
import { getDifficultyMultiplier } from "@/lib/game/mechanics";
import type { NotionSourceRecord, QuestRecord, QuestType } from "@/lib/types";

interface QuestModalProps {
  open: boolean;
  quest: QuestRecord | null;
  sources: NotionSourceRecord[];
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    title: string;
    description: string | null;
    quest_type: QuestType;
    due_at: string | null;
    tags: string[];
    difficulty: number;
    push_to_notion_source_id?: string | null;
  }) => Promise<void>;
}

function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function QuestModal({
  open,
  quest,
  sources,
  onClose,
  onSave,
}: QuestModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [questType, setQuestType] = useState<QuestType>("side");
  const [difficulty, setDifficulty] = useState(2);
  const [dueLocal, setDueLocal] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [pushSourceId, setPushSourceId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (quest) {
      setTitle(quest.title);
      setDescription(quest.description ?? "");
      setQuestType(quest.quest_type || "side");
      setDifficulty(Number(quest.game_data?.difficulty ?? 2));
      setDueLocal(toDatetimeLocal(quest.due_at));
      setTagsText((quest.tags ?? []).join(", "));
      setPushSourceId("");
    } else {
      setTitle("");
      setDescription("");
      setQuestType("side");
      setDifficulty(2);
      setDueLocal("");
      setTagsText("");
      setPushSourceId("");
    }
  }, [open, quest]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("A Wish requires a title.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const tags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const dueIso = dueLocal ? new Date(dueLocal).toISOString() : null;

      await onSave({
        ...(quest ? { id: quest.id } : {}),
        title: title.trim(),
        description: description.trim() ? description.trim() : null,
        quest_type: questType,
        due_at: dueIso,
        tags,
        difficulty,
        ...(!quest && pushSourceId
          ? { push_to_notion_source_id: pushSourceId }
          : {}),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save Wish.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="silk-card relative w-full max-w-lg rounded-md p-6">
        <CardCornerFlourishes />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-[#ece6d8]">
            {quest ? "Amend Inscribed Wish" : "Inscribe New Wish"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#9e9687] transition hover:bg-white/5 hover:text-[#ece6d8]"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs uppercase tracking-wider text-[#9e9687]">
              Wish Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Conquer Distributed Systems Lab 3"
              className="w-full rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-3 py-2 text-sm text-[#ece6d8] placeholder-[#656058] focus:border-[#c9384a] focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs uppercase tracking-wider text-[#9e9687]">
                Quest Type
              </label>
              <select
                value={questType}
                onChange={(e) => setQuestType(e.target.value)}
                className="w-full rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-3 py-2 text-sm text-[#ece6d8] focus:border-[#c9384a] focus:outline-none"
              >
                <option value="main">Main Wish</option>
                <option value="side">Side Wish</option>
                <option value="daily">Daily Rite</option>
                <option value="boss">Boss Trial</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs uppercase tracking-wider text-[#9e9687]">
                Difficulty ({difficulty}/5)
              </label>
              <div className="flex h-[38px] items-center gap-1.5 rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-3">
                {[1, 2, 3, 4, 5].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(d)}
                    className={`h-3.5 w-3.5 rotate-45 border transition ${
                      d <= difficulty
                        ? "border-[#e45063] bg-[#c9384a]"
                        : "border-[#dcd0b8]/25 bg-transparent hover:border-[#dcd0b8]/50"
                    }`}
                    title={`Difficulty ${d}`}
                  />
                ))}
                <span className="ml-auto font-mono text-xs text-[#9e9687]">
                  {questType === "boss"
                    ? `${50 + difficulty * 50} HP`
                    : `x${getDifficultyMultiplier(difficulty).toFixed(2)}`}
                </span>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs uppercase tracking-wider text-[#9e9687]">
              Lore / Notes
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Optional details, subtasks, or context..."
              className="w-full rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-3 py-2 text-sm text-[#ece6d8] placeholder-[#656058] focus:border-[#c9384a] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs uppercase tracking-wider text-[#9e9687]">
                Due Date
              </label>
              <input
                type="datetime-local"
                value={dueLocal}
                onChange={(e) => setDueLocal(e.target.value)}
                className="w-full rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-3 py-2 text-sm text-[#ece6d8] focus:border-[#c9384a] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs uppercase tracking-wider text-[#9e9687]">
                Tags (comma-separated)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="study, deep-work, errands"
                className="w-full rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-3 py-2 text-sm text-[#ece6d8] placeholder-[#656058] focus:border-[#c9384a] focus:outline-none"
              />
            </div>
          </div>

          {!quest && sources.length > 0 && (
            <div>
              <label className="mb-1 block text-xs uppercase tracking-wider text-[#9e9687]">
                Destination
              </label>
              <select
                value={pushSourceId}
                onChange={(e) => setPushSourceId(e.target.value)}
                className="w-full rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-3 py-2 text-sm text-[#ece6d8] focus:border-[#c9384a] focus:outline-none"
              >
                <option value="">Native Quest (Silkbound Only)</option>
                {sources
                  .filter((s) => s.sync_enabled)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      Push to Notion: {s.label}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {error && (
            <p className="rounded border border-[#c9384a]/40 bg-[#c9384a]/10 px-3 py-2 text-xs text-[#f28a97]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#dcd0b8]/20 px-4 py-2 text-xs uppercase tracking-wider text-[#9e9687] transition hover:border-[#dcd0b8]/40 hover:text-[#ece6d8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded border border-[#e45063]/60 bg-[#c9384a] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[#ece6d8] transition hover:bg-[#d94457] disabled:opacity-50"
            >
              {submitting ? "Inscribing..." : quest ? "Save Changes" : "Inscribe Wish"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
