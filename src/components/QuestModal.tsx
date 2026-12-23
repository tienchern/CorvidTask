"use client";

import React, { useEffect, useState } from "react";
import { Repeat, Trash2, X } from "lucide-react";
import { ChecklistEditor } from "@/components/ChecklistEditor";
import { CardCornerFlourishes } from "@/components/SilksongOrnaments";
import { WorkingWindowEditor } from "@/components/WorkingWindowEditor";
import { getDifficultyMultiplier } from "@/lib/game/mechanics";
import {
  createDefaultRecurrence,
  formatRecurrenceSummary,
  normalizeRecurrence,
} from "@/lib/game/recurrence";
import { formatQuestOptionLabel } from "@/lib/quest-labels";
import type {
  NotionSourceRecord,
  QuestChecklistItem,
  QuestRecurrence,
  QuestRecord,
  QuestType,
  RecurrenceFrequency,
} from "@/lib/types";

interface QuestModalProps {
  open: boolean;
  quest: QuestRecord | null;
  sources: NotionSourceRecord[];
  bossQuests: QuestRecord[];
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    title: string;
    description: string | null;
    quest_type: QuestType;
    due_at: string | null;
    tags: string[];
    difficulty: number;
    boss_max_hp?: number;
    boss_hp?: number;
    parent_boss_id?: string | null;
    recurrence?: QuestRecurrence | null;
    lead_days?: number | null;
    start_at?: string | null;
    pinned?: boolean;
    checklist?: QuestChecklistItem[];
    push_to_notion_source_id?: string | null;
  }) => Promise<void>;
  onDelete?: (quest: QuestRecord) => Promise<void>;
}

const WEEKDAY_BUTTONS = [
  { day: 0, label: "Sun" },
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
];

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
  bossQuests,
  onClose,
  onSave,
  onDelete,
}: QuestModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [questType, setQuestType] = useState<QuestType>("side");
  const [difficulty, setDifficulty] = useState(2);
  const [bossMaxHp, setBossMaxHp] = useState(250);
  const [bossHp, setBossHp] = useState(250);
  const [hpCustomized, setHpCustomized] = useState(false);
  const [parentBossId, setParentBossId] = useState<string>("");
  const [recurrence, setRecurrence] = useState<QuestRecurrence>(() =>
    createDefaultRecurrence()
  );
  const [dueLocal, setDueLocal] = useState("");
  const [leadDays, setLeadDays] = useState<number | null>(null);
  const [startAt, setStartAt] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [checklist, setChecklist] = useState<QuestChecklistItem[]>([]);
  const [tagsText, setTagsText] = useState("");
  const [pushSourceId, setPushSourceId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmDelete(false);
    setDeleting(false);
    if (quest) {
      const diff = Number(quest.game_data?.difficulty ?? 2);
      const defMax = 50 + diff * 50;
      const maxHp = Number(quest.game_data?.boss_max_hp ?? defMax);
      const curHp = Number(quest.game_data?.boss_hp ?? maxHp);
      setTitle(quest.title);
      setDescription(quest.description ?? "");
      setQuestType(quest.quest_type || "side");
      setDifficulty(diff);
      setBossMaxHp(maxHp);
      setBossHp(curHp);
      setHpCustomized(quest.game_data?.boss_max_hp != null);
      setParentBossId(
        typeof quest.game_data?.parent_boss_id === "string"
          ? quest.game_data.parent_boss_id
          : ""
      );
      setRecurrence(
        quest.game_data?.recurrence
          ? normalizeRecurrence({
              ...quest.game_data.recurrence,
              timezone:
                quest.game_data.recurrence.timezone ??
                createDefaultRecurrence().timezone,
              tz_offset_minutes:
                quest.game_data.recurrence.tz_offset_minutes ??
                new Date().getTimezoneOffset(),
            })
          : createDefaultRecurrence()
      );
      setDueLocal(toDatetimeLocal(quest.due_at));
      setLeadDays(
        typeof quest.game_data?.lead_days === "number"
          ? quest.game_data.lead_days
          : null
      );
      setStartAt(
        typeof quest.game_data?.start_at === "string"
          ? quest.game_data.start_at
          : null
      );
      setPinned(Boolean(quest.game_data?.pinned));
      setChecklist(
        Array.isArray(quest.game_data?.checklist) ? quest.game_data.checklist : []
      );
      setTagsText((quest.tags ?? []).join(", "));
      setPushSourceId("");
    } else {
      setTitle("");
      setDescription("");
      setQuestType("side");
      setDifficulty(2);
      setBossMaxHp(150);
      setBossHp(150);
      setHpCustomized(false);
      setParentBossId("");
      setRecurrence(createDefaultRecurrence());
      setDueLocal("");
      setLeadDays(null);
      setStartAt(null);
      setPinned(false);
      setChecklist([]);
      setTagsText("");
      setPushSourceId("");
    }
  }, [open, quest]);

  if (!open) return null;

  const handleDifficultyChange = (d: number) => {
    setDifficulty(d);
    if (!hpCustomized) {
      const nextDefault = 50 + d * 50;
      setBossMaxHp(nextDefault);
      setBossHp(nextDefault);
    }
  };

  const handleQuestTypeChange = (nextType: QuestType) => {
    setQuestType(nextType);
    if (nextType === "boss" && !hpCustomized) {
      const nextDefault = 50 + difficulty * 50;
      setBossMaxHp(nextDefault);
      setBossHp(nextDefault);
    }
  };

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

      const safeMaxHp = Math.max(10, Math.round(Number(bossMaxHp) || 100));
      const safeCurHp = quest
        ? Math.max(0, Math.min(safeMaxHp, Math.round(Number(bossHp) || 0)))
        : safeMaxHp;

      const hadChecklist =
        Array.isArray(quest?.game_data?.checklist) &&
        quest.game_data.checklist.length > 0;

      await onSave({
        ...(quest ? { id: quest.id } : {}),
        title: title.trim(),
        description: description.trim() ? description.trim() : null,
        quest_type: questType,
        due_at: dueIso,
        tags,
        difficulty,
        lead_days: leadDays,
        start_at: startAt,
        pinned,
        ...(checklist.length > 0 || hadChecklist ? { checklist } : {}),
        ...(questType === "boss"
          ? { boss_max_hp: safeMaxHp, boss_hp: safeCurHp, parent_boss_id: null, recurrence: null }
          : questType === "daily"
            ? {
                parent_boss_id: parentBossId || null,
                recurrence: normalizeRecurrence({
                  ...recurrence,
                  timezone:
                    recurrence.timezone ?? createDefaultRecurrence().timezone,
                  tz_offset_minutes: new Date().getTimezoneOffset(),
                }),
              }
            : { parent_boss_id: parentBossId || null, recurrence: null }),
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
      <div className="silk-card relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-md p-6">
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
                onChange={(e) => handleQuestTypeChange(e.target.value)}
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
                    onClick={() => handleDifficultyChange(d)}
                    className={`h-3.5 w-3.5 rotate-45 border transition ${
                      d <= difficulty
                        ? "border-[#e45063] bg-[#c9384a]"
                        : "border-[#dcd0b8]/25 bg-transparent hover:border-[#dcd0b8]/50"
                    }`}
                    title={`Difficulty ${d}`}
                  />
                ))}
                <span className="ml-auto font-mono text-xs text-[#9e9687]">
                  x{getDifficultyMultiplier(difficulty).toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {questType === "daily" && (
            <div className="space-y-3 rounded border border-[#7ecad6]/25 bg-[#0b0d13]/75 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Repeat className="h-3.5 w-3.5 text-[#7ecad6]" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7ecad6]">
                    Recurrence Schedule
                  </span>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#ece6d8]">
                  <input
                    type="checkbox"
                    checked={recurrence.enabled}
                    onChange={(e) =>
                      setRecurrence((prev) => ({
                        ...prev,
                        enabled: e.target.checked,
                      }))
                    }
                    className="h-3.5 w-3.5 accent-[#7ecad6]"
                  />
                  <span>Auto-repeat</span>
                </label>
              </div>

              {recurrence.enabled ? (
                <div className="space-y-3">
                  {/* Cadence & Interval */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-[#9e9687]">
                        Cadence
                      </label>
                      <div className="grid grid-cols-3 gap-1">
                        {(["daily", "weekly", "monthly"] as RecurrenceFrequency[]).map(
                          (freq) => (
                            <button
                              key={freq}
                              type="button"
                              onClick={() =>
                                setRecurrence((prev) => ({
                                  ...prev,
                                  frequency: freq,
                                }))
                              }
                              className={`rounded border py-1.5 text-[11px] font-medium capitalize transition ${
                                recurrence.frequency === freq
                                  ? "border-[#7ecad6]/65 bg-[#7ecad6]/18 text-[#a6dee7]"
                                  : "border-[#dcd0b8]/15 bg-[#11131a] text-[#9e9687] hover:text-[#ece6d8]"
                              }`}
                            >
                              {freq}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] text-[#9e9687]">
                        Repeat Every
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={recurrence.interval}
                          onChange={(e) =>
                            setRecurrence((prev) => ({
                              ...prev,
                              interval: Math.max(1, Number(e.target.value) || 1),
                            }))
                          }
                          className="w-20 rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2.5 py-1.5 font-mono text-xs text-[#ece6d8] focus:border-[#7ecad6] focus:outline-none"
                        />
                        <span className="text-xs text-[#9e9687]">
                          {recurrence.frequency === "daily"
                            ? recurrence.interval === 1
                              ? "day"
                              : "days"
                            : recurrence.frequency === "weekly"
                              ? recurrence.interval === 1
                                ? "week"
                                : "weeks"
                              : recurrence.interval === 1
                                ? "month"
                                : "months"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Weekly Days */}
                  {recurrence.frequency === "weekly" && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#9e9687]">On Days</span>
                        <div className="flex gap-2 text-[10px]">
                          <button
                            type="button"
                            onClick={() =>
                              setRecurrence((prev) => ({
                                ...prev,
                                days_of_week: [1, 2, 3, 4, 5],
                              }))
                            }
                            className="text-[#7ecad6] hover:underline"
                          >
                            Weekdays
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRecurrence((prev) => ({
                                ...prev,
                                days_of_week: [0, 6],
                              }))
                            }
                            className="text-[#7ecad6] hover:underline"
                          >
                            Weekends
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRecurrence((prev) => ({
                                ...prev,
                                days_of_week: [0, 1, 2, 3, 4, 5, 6],
                              }))
                            }
                            className="text-[#7ecad6] hover:underline"
                          >
                            All
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-7 gap-1">
                        {WEEKDAY_BUTTONS.map(({ day, label }) => {
                          const selected = (recurrence.days_of_week ?? []).includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() =>
                                setRecurrence((prev) => {
                                  const cur = prev.days_of_week ?? [];
                                  const next = cur.includes(day)
                                    ? cur.length > 1
                                      ? cur.filter((d) => d !== day)
                                      : cur
                                    : [...cur, day].sort((a, b) => a - b);
                                  return { ...prev, days_of_week: next };
                                })
                              }
                              className={`rounded border py-1 text-[11px] font-medium transition ${
                                selected
                                  ? "border-[#7ecad6]/65 bg-[#7ecad6]/20 text-[#a6dee7]"
                                  : "border-[#dcd0b8]/15 bg-[#11131a] text-[#9e9687] hover:text-[#ece6d8]"
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Monthly Day */}
                  {recurrence.frequency === "monthly" && (
                    <div>
                      <label className="mb-1 block text-[11px] text-[#9e9687]">
                        Day of Month (1–31)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={recurrence.day_of_month ?? 1}
                        onChange={(e) =>
                          setRecurrence((prev) => ({
                            ...prev,
                            day_of_month: Math.min(
                              31,
                              Math.max(1, Number(e.target.value) || 1)
                            ),
                          }))
                        }
                        className="w-24 rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2.5 py-1.5 font-mono text-xs text-[#ece6d8] focus:border-[#7ecad6] focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Reset Time + Preview */}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <label className="mb-1 block text-[11px] text-[#9e9687]">
                        Resets At ({recurrence.timezone || "Local"})
                      </label>
                      <input
                        type="time"
                        value={recurrence.reset_time}
                        onChange={(e) =>
                          setRecurrence((prev) => ({
                            ...prev,
                            reset_time: e.target.value || "04:00",
                          }))
                        }
                        className="rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2.5 py-1.5 font-mono text-xs text-[#ece6d8] focus:border-[#7ecad6] focus:outline-none"
                      />
                    </div>
                    <p className="rounded border border-[#dcd0b8]/12 bg-[#11131a]/80 px-2.5 py-1.5 font-mono text-[11px] text-[#a6dee7]">
                      {formatRecurrenceSummary(recurrence)}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-[#9e9687]">
                  Auto-repeat is paused. This Daily Rite will stay fulfilled until manually reopened.
                </p>
              )}
            </div>
          )}

          {questType === "boss" ? (
            <div className="grid grid-cols-1 gap-3 rounded border border-[#d9a648]/25 bg-[#0b0d13]/70 p-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] uppercase tracking-wider text-[#f2cb79]">
                  Boss Max HP
                </label>
                <input
                  type="number"
                  min={10}
                  max={10000}
                  value={bossMaxHp}
                  onChange={(e) => {
                    const nextMax = Math.max(1, Number(e.target.value) || 10);
                    setHpCustomized(true);
                    setBossMaxHp(nextMax);
                    if (!quest) setBossHp(nextMax);
                  }}
                  className="w-full rounded border border-[#dcd0b8]/20 bg-[#11131a] px-3 py-1.5 font-mono text-sm text-[#ece6d8] focus:border-[#d9a648] focus:outline-none"
                />
              </div>
              {quest && (
                <div>
                  <label className="mb-1 block text-[11px] uppercase tracking-wider text-[#9e9687]">
                    Current HP
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={bossMaxHp}
                    value={bossHp}
                    onChange={(e) => setBossHp(Number(e.target.value))}
                    className="w-full rounded border border-[#dcd0b8]/20 bg-[#11131a] px-3 py-1.5 font-mono text-sm text-[#ece6d8] focus:border-[#d9a648] focus:outline-none"
                  />
                </div>
              )}
            </div>
          ) : (
            bossQuests.length > 0 && (
              <div>
                <label className="mb-1 block text-xs uppercase tracking-wider text-[#9e9687]">
                  Link Under Boss Trial (Subtask)
                </label>
                <select
                  value={parentBossId}
                  onChange={(e) => setParentBossId(e.target.value)}
                  className="w-full rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-3 py-2 text-sm text-[#ece6d8] focus:border-[#d9a648] focus:outline-none"
                >
                  <option value="">None (Standalone Wish)</option>
                  {bossQuests
                    .filter((b) => b.id !== quest?.id)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {formatQuestOptionLabel(b, { includeType: false })}
                      </option>
                    ))}
                </select>
              </div>
            )
          )}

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

          <WorkingWindowEditor
            questType={questType}
            difficulty={difficulty}
            dueAt={dueLocal ? new Date(dueLocal).toISOString() : null}
            leadDays={leadDays}
            startAt={startAt}
            pinned={pinned}
            onChange={(next) => {
              setLeadDays(next.lead_days);
              setStartAt(next.start_at);
              if (next.pinned !== undefined) setPinned(next.pinned);
            }}
          />

          <ChecklistEditor
            items={checklist}
            onChange={setChecklist}
            resetKey={`${open}-${quest?.id ?? "new"}`}
          />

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
                <option value="">Native Quest (Wishboard Only)</option>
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

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div>
              {quest && onDelete && (
                !confirmDelete ? (
                  <button
                    type="button"
                    disabled={submitting || deleting}
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded border border-[#dcd0b8]/20 px-3 py-2 text-xs uppercase tracking-wider text-[#9e9687] transition hover:border-[#c9384a]/60 hover:text-[#e45063] disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {quest.source === "notion" ? "Delete & Archive" : "Delete"}
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={submitting || deleting}
                      onClick={async () => {
                        setDeleting(true);
                        setError(null);
                        try {
                          await onDelete(quest);
                          onClose();
                        } catch (err) {
                          setError(
                            err instanceof Error
                              ? err.message
                              : "Could not delete quest."
                          );
                        } finally {
                          setDeleting(false);
                        }
                      }}
                      className="rounded border border-[#e45063]/70 bg-[#c9384a]/25 px-3 py-2 text-xs font-semibold text-[#f28a97] hover:bg-[#c9384a]/40 disabled:opacity-50"
                    >
                      {deleting
                        ? "Deleting..."
                        : quest.source === "notion"
                          ? "Confirm Delete (Archives in Notion)"
                          : "Confirm Delete"}
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => setConfirmDelete(false)}
                      className="rounded border border-[#dcd0b8]/15 px-2.5 py-2 text-xs text-[#9e9687]"
                    >
                      Keep
                    </button>
                  </div>
                )
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={submitting || deleting}
                onClick={onClose}
                className="rounded border border-[#dcd0b8]/20 px-4 py-2 text-xs uppercase tracking-wider text-[#9e9687] transition hover:border-[#dcd0b8]/40 hover:text-[#ece6d8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || deleting}
                className="rounded border border-[#e45063]/60 bg-[#c9384a] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[#ece6d8] transition hover:bg-[#d94457] disabled:opacity-50"
              >
                {submitting ? "Inscribing..." : quest ? "Save Changes" : "Inscribe Wish"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
