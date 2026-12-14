"use client";

import React, { useState } from "react";
import {
  Activity,
  Bot,
  Database,
  Plus,
  RefreshCw,
  TimerReset,
} from "lucide-react";
import { CardCornerFlourishes, FiligreeDivider } from "@/components/SilksongOrnaments";
import type { EventLogRecord, NotionSourceRecord } from "@/lib/types";

interface ChronicleSyncTabProps {
  sources: NotionSourceRecord[];
  events: EventLogRecord[];
  busy: boolean;
  latestSyncedAt: string | null;
  lastSyncSummary: {
    created: number;
    updated: number;
    deleted: number;
    synced_at: string;
  } | null;
  onSyncNotion: (sourceId?: string) => Promise<void>;
  onRunTick: () => Promise<void>;
  onSaveSource: (payload: {
    notion_db_id: string;
    label: string;
    property_map: {
      title: string;
      due_date?: string | null;
      status?: string | null;
      status_type?: "status" | "select" | "checkbox";
      done_values?: string[];
      active_value?: string;
      done_value?: string;
      tags?: string | null;
      url?: string | null;
    };
    default_game_config?: { quest_type?: string; difficulty?: number };
    sync_enabled?: boolean;
  }) => Promise<void>;
}

export function ChronicleSyncTab({
  sources,
  events,
  busy,
  latestSyncedAt,
  lastSyncSummary,
  onSyncNotion,
  onRunTick,
  onSaveSource,
}: ChronicleSyncTabProps) {
  const [showAddSource, setShowAddSource] = useState(false);
  const [notionDbId, setNotionDbId] = useState("");
  const [label, setLabel] = useState("");
  const [titleProp, setTitleProp] = useState("Name");
  const [dueProp, setDueProp] = useState("Due");
  const [statusProp, setStatusProp] = useState("Status");
  const [statusType, setStatusType] = useState<"status" | "select" | "checkbox">("status");
  const [doneValues, setDoneValues] = useState("Done, Completed");
  const [activeValue, setActiveValue] = useState("To Do");
  const [tagsProp, setTagsProp] = useState("Tags");
  const [defaultQuestType, setDefaultQuestType] = useState("side");

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notionDbId.trim() || !label.trim()) return;
    await onSaveSource({
      notion_db_id: notionDbId.trim(),
      label: label.trim(),
      property_map: {
        title: titleProp.trim() || "Name",
        due_date: dueProp.trim() || null,
        status: statusProp.trim() || null,
        status_type: statusType,
        done_values: doneValues
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        active_value: activeValue.trim() || "To Do",
        done_value:
          doneValues
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)[0] || "Done",
        tags: tagsProp.trim() || null,
      },
      default_game_config: {
        quest_type: defaultQuestType,
        difficulty: defaultQuestType === "boss" ? 4 : defaultQuestType === "main" ? 3 : 2,
      },
      sync_enabled: true,
    });
    setShowAddSource(false);
    setNotionDbId("");
    setLabel("");
  };

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[#ece6d8]">
            Chronicle &amp; Notion Ledger
          </h1>
          <p className="text-xs text-[#9e9687]">
            Manage dynamic Notion database mappings, trigger syncs, and audit Hermes events.
          </p>
          {(latestSyncedAt || lastSyncSummary) && (
            <p className="mt-1 font-mono text-[11px] text-[#7ecad6]/85">
              {latestSyncedAt
                ? `Latest sync: ${new Date(latestSyncedAt).toLocaleString()}`
                : ""}
              {lastSyncSummary
                ? ` · +${lastSyncSummary.created} created, ${lastSyncSummary.updated} updated, ${lastSyncSummary.deleted} deleted`
                : ""}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onRunTick()}
            className="inline-flex items-center gap-1.5 rounded border border-[#dcd0b8]/20 bg-[#141721] px-3 py-2 text-xs text-[#ece6d8] transition hover:border-[#d9a648]/50 disabled:opacity-50"
          >
            <TimerReset className="h-3.5 w-3.5 text-[#d9a648]" />
            Run Engine Tick
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onSyncNotion()}
            className="inline-flex items-center gap-1.5 rounded border border-[#7ecad6]/50 bg-[#7ecad6]/15 px-4 py-2 text-xs font-semibold text-[#a6dee7] transition hover:bg-[#7ecad6]/25 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
            Sync All Notion
          </button>
        </div>
      </div>

      {/* Notion Sources Registry */}
      <section className="silk-card rounded-md p-5">
        <CardCornerFlourishes />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#ece6d8]">
            <Database className="h-4 w-4 text-[#7ecad6]" />
            Registered Notion Databases ({sources.length})
          </h2>
          <button
            type="button"
            onClick={() => setShowAddSource((v) => !v)}
            className="inline-flex items-center gap-1 rounded border border-[#dcd0b8]/20 px-2.5 py-1 text-xs text-[#ece6d8] transition hover:border-[#7ecad6]/60"
          >
            <Plus className="h-3.5 w-3.5" />
            Connect DB
          </button>
        </div>

        {showAddSource && (
          <form
            onSubmit={handleAddSource}
            className="mb-5 space-y-3 rounded border border-[#dcd0b8]/15 bg-[#0b0d13]/85 p-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[10px] uppercase text-[#9e9687]">
                  Label (e.g. Assignments)
                </label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Assignments"
                  className="w-full rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2.5 py-1.5 text-xs text-[#ece6d8]"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase text-[#9e9687]">
                  Notion Database ID
                </label>
                <input
                  type="text"
                  value={notionDbId}
                  onChange={(e) => setNotionDbId(e.target.value)}
                  placeholder="32-char UUID from Notion URL"
                  className="w-full rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2.5 py-1.5 font-mono text-xs text-[#ece6d8]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[10px] uppercase text-[#9e9687]">
                  Title Column
                </label>
                <input
                  type="text"
                  value={titleProp}
                  onChange={(e) => setTitleProp(e.target.value)}
                  className="w-full rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2.5 py-1.5 text-xs text-[#ece6d8]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase text-[#9e9687]">
                  Due Date Column
                </label>
                <input
                  type="text"
                  value={dueProp}
                  onChange={(e) => setDueProp(e.target.value)}
                  className="w-full rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2.5 py-1.5 text-xs text-[#ece6d8]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase text-[#9e9687]">
                  Status Column
                </label>
                <input
                  type="text"
                  value={statusProp}
                  onChange={(e) => setStatusProp(e.target.value)}
                  className="w-full rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2.5 py-1.5 text-xs text-[#ece6d8]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase text-[#9e9687]">
                  Status Type
                </label>
                <select
                  value={statusType}
                  onChange={(e) =>
                    setStatusType(e.target.value as "status" | "select" | "checkbox")
                  }
                  className="w-full rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2.5 py-1.5 text-xs text-[#ece6d8]"
                >
                  <option value="status">status</option>
                  <option value="select">select</option>
                  <option value="checkbox">checkbox</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[10px] uppercase text-[#9e9687]">
                  Done Values (comma-separated)
                </label>
                <input
                  type="text"
                  value={doneValues}
                  onChange={(e) => setDoneValues(e.target.value)}
                  className="w-full rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2.5 py-1.5 text-xs text-[#ece6d8]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase text-[#9e9687]">
                  Tags Column
                </label>
                <input
                  type="text"
                  value={tagsProp}
                  onChange={(e) => setTagsProp(e.target.value)}
                  className="w-full rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2.5 py-1.5 text-xs text-[#ece6d8]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase text-[#9e9687]">
                  Default Quest Type
                </label>
                <select
                  value={defaultQuestType}
                  onChange={(e) => setDefaultQuestType(e.target.value)}
                  className="w-full rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2.5 py-1.5 text-xs text-[#ece6d8]"
                >
                  <option value="side">side</option>
                  <option value="main">main</option>
                  <option value="daily">daily</option>
                  <option value="boss">boss</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-[#9e9687]">
                Active status fallback when reopened:{" "}
                <input
                  type="text"
                  value={activeValue}
                  onChange={(e) => setActiveValue(e.target.value)}
                  className="ml-1 w-24 rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2 py-0.5 text-xs text-[#ece6d8]"
                />
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddSource(false)}
                  className="px-3 py-1 text-xs text-[#9e9687]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded border border-[#7ecad6]/60 bg-[#7ecad6]/20 px-3 py-1 text-xs font-semibold text-[#a6dee7]"
                >
                  Register DB
                </button>
              </div>
            </div>
          </form>
        )}

        {sources.length === 0 ? (
          <p className="text-xs text-[#9e9687]">
            No Notion databases registered yet. Connect a Notion DB above or via{" "}
            <code className="text-[#ece6d8]">POST /api/agent/sources</code>.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sources.map((src) => (
              <div
                key={src.id}
                className="rounded border border-[#dcd0b8]/12 bg-[#0b0d13]/80 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-[#ece6d8]">
                      {src.label}
                    </h3>
                    <p className="font-mono text-[11px] text-[#9e9687]">
                      DB: {src.notion_db_id}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onSyncNotion(src.id)}
                    className="rounded border border-[#dcd0b8]/20 px-2.5 py-1 text-[11px] text-[#a6dee7] hover:border-[#7ecad6]/60"
                  >
                    Sync
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-[#9e9687]">
                  <span>Title: {src.property_map?.title}</span>
                  {src.property_map?.status != null &&
                    typeof src.property_map.status === "string" && (
                      <span>
                        Status:{" "}
                        {src.property_map.status === "" ? '""' : src.property_map.status}
                      </span>
                    )}
                  <span>
                    Last Sync:{" "}
                    {src.last_synced_at
                      ? new Date(src.last_synced_at).toLocaleString()
                      : "Never"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Event Log Feed */}
        <section className="silk-card rounded-md p-5 lg:col-span-8">
          <CardCornerFlourishes />
          <h2 className="mb-3 flex items-center gap-2 font-display text-base font-semibold text-[#ece6d8]">
            <Activity className="h-4 w-4 text-[#e45063]" />
            Event Chronicle
          </h2>
          <FiligreeDivider className="mb-3" />
          <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
            {events.length === 0 ? (
              <p className="text-xs text-[#9e9687]">No events logged yet.</p>
            ) : (
              events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-3 rounded border border-[#dcd0b8]/10 bg-[#0b0d13]/75 px-3 py-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[#ece6d8]">
                        {ev.event_type}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.2 font-mono text-[10px] uppercase ${
                          ev.actor === "hermes"
                            ? "bg-[#c9384a]/20 text-[#f28a97]"
                            : ev.actor === "sync"
                              ? "bg-[#7ecad6]/15 text-[#a6dee7]"
                              : ev.actor === "cron"
                                ? "bg-[#d9a648]/15 text-[#f2cb79]"
                                : "bg-white/10 text-[#ece6d8]"
                        }`}
                      >
                        {ev.actor}
                      </span>
                    </div>
                    {Object.keys(ev.payload ?? {}).length > 0 && (
                      <p className="font-mono text-[11px] text-[#9e9687] break-all">
                        {JSON.stringify(ev.payload)}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-[#656058]">
                    {new Date(ev.created_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Hermes Bot Handoff Card */}
        <section className="silk-card rounded-md p-5 lg:col-span-4">
          <CardCornerFlourishes />
          <h2 className="mb-2 flex items-center gap-2 font-display text-base font-semibold text-[#ece6d8]">
            <Bot className="h-4 w-4 text-[#f2cb79]" />
            Hermes Agent API
          </h2>
          <p className="text-xs leading-relaxed text-[#9e9687]">
            Authenticate with{" "}
            <code className="rounded bg-black/50 px-1 py-0.5 text-[#ece6d8]">
              Authorization: Bearer &lt;HERMES_API_KEY&gt;
            </code>
            .
          </p>
          <ul className="mt-3 space-y-1.5 font-mono text-[11px] text-[#9e9687]">
            <li>GET /api/agent/health</li>
            <li>GET|PATCH /api/agent/state</li>
            <li>POST /api/agent/state/reset</li>
            <li>GET|POST|DELETE /api/agent/quests</li>
            <li>POST /api/agent/quests/upsert-notion</li>
            <li>POST /api/agent/quests/delete-notion</li>
            <li>PATCH|DELETE /api/agent/quests/:id</li>
            <li>POST /api/agent/quests/:id/complete</li>
            <li>POST /api/agent/quests/:id/fail</li>
            <li>GET|POST /api/agent/rewards</li>
            <li>PATCH|DELETE /api/agent/rewards/:id</li>
            <li>POST /api/agent/rewards/redeem</li>
            <li>POST /api/agent/rewards/use</li>
            <li>POST /api/agent/sync/notion</li>
            <li>GET|POST /api/agent/sources</li>
            <li>POST /api/agent/tick</li>
            <li>POST /api/agent/bind</li>
            <li>POST /api/agent/silk</li>
            <li>POST /api/agent/freeze</li>
            <li>GET /api/agent/events</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
