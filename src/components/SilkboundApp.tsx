"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Database,
  Flame,
  Inbox,
  LogOut,
  ScrollText,
  Snowflake,
  Sparkles,
  Store,
  Timer,
} from "lucide-react";
import { AuthGate } from "@/components/AuthGate";
import { ChronicleSyncTab } from "@/components/ChronicleSyncTab";
import { FreezeModal } from "@/components/FreezeModal";
import {
  IncomingQuestsTab,
  type IncomingAcceptPayload,
} from "@/components/IncomingQuestsTab";
import { LoomPomodoroTab } from "@/components/LoomPomodoroTab";
import { QuestModal } from "@/components/QuestModal";
import { ShrineRewardsTab } from "@/components/ShrineRewardsTab";
import { RosaryIcon, ShellMasks } from "@/components/SilksongOrnaments";
import { WishboardTab } from "@/components/WishboardTab";
import {
  getNotificationPermission,
  playBellChime,
  playTaskBell,
  requestNotificationPermission,
  showLoomNotification,
  unlockBellAudio,
} from "@/lib/notifications";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  EventLogRecord,
  NotionSourceRecord,
  PlayerStateRecord,
  QuestChecklistItem,
  QuestRecurrence,
  QuestRecord,
  QuestType,
  SilkAbilityId,
} from "@/lib/types";

type NavTab = "wishboard" | "incoming" | "loom" | "shrine" | "chronicle";

interface ToastMessage {
  id: number;
  title: string;
  detail?: string;
  tone?: "crimson" | "gold" | "cyan" | "moss";
}

const DEFAULT_PAGE_TITLE = "Wishboard — Focus & Quest Ledger";

async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers ?? {}),
    },
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    const err = new Error(json.error ?? `Request failed (${res.status})`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return json.data as T;
}

export function SilkboundApp() {
  const [tab, setTab] = useState<NavTab>("wishboard");
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [devBypass, setDevBypass] = useState(false);

  const [playerState, setPlayerState] = useState<PlayerStateRecord | null>(null);
  const [quests, setQuests] = useState<QuestRecord[]>([]);
  const [sources, setSources] = useState<NotionSourceRecord[]>([]);
  const [events, setEvents] = useState<EventLogRecord[]>([]);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [globalBusy, setGlobalBusy] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingQuest, setEditingQuest] = useState<QuestRecord | null>(null);
  const [freezeModalOpen, setFreezeModalOpen] = useState(false);
  const [lastSyncSummary, setLastSyncSummary] = useState<{
    created: number;
    updated: number;
    deleted: number;
    synced_at: string;
  } | null>(null);

  // Pomodoro state
  const [pomoMode, setPomoMode] = useState<"focus" | "short_break" | "long_break">(
    "focus"
  );
  const [customMinutes, setCustomMinutes] = useState(25);
  const [boundQuestId, setBoundQuestId] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | "unsupported"
  >("unsupported");
  const [tabAlertTitle, setTabAlertTitle] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const autoCompletedRef = useRef<string | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (title: string, detail?: string, tone: ToastMessage["tone"] = "cyan") => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, title, detail, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const handleActionError = useCallback(
    (title: string, err: unknown) => {
      const status = (err as { status?: number } | null)?.status;
      const msg = err instanceof Error ? err.message : "Request failed";
      if (status === 401) {
        setAuthError(msg);
        return;
      }
      pushToast(title, msg, "crimson");
    },
    [pushToast]
  );

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await apiFetch<{
        user: { id: string; email: string | null; devBypass: boolean };
        playerState: PlayerStateRecord;
        quests: QuestRecord[];
        sources: NotionSourceRecord[];
        events: EventLogRecord[];
      }>("/api/ui/bootstrap");

      setAuthError(null);
      setUserEmail(data.user.email);
      setDevBypass(data.user.devBypass);
      setPlayerState(data.playerState);
      setQuests(data.quests);
      setSources(data.sources);
      setEvents(data.events);
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401) {
        setAuthError(err instanceof Error ? err.message : "Authentication required.");
      } else {
        pushToast(
          "Sanctuary Load Warning",
          err instanceof Error ? err.message : "Could not load state",
          "crimson"
        );
      }
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadBootstrap();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    setNotificationPermission(getNotificationPermission());
    try {
      const stored = window.localStorage.getItem("loom_notifications_enabled_v1");
      if (stored === "false") {
        setNotificationsEnabled(false);
      }
    } catch {
      // Ignore storage errors
    }

    const syncVisibilityAndPerm = () => {
      setNotificationPermission(getNotificationPermission());
      if (!document.hidden) {
        setTabAlertTitle(null);
      }
    };
    window.addEventListener("focus", syncVisibilityAndPerm);
    document.addEventListener("visibilitychange", syncVisibilityAndPerm);
    return () => {
      window.removeEventListener("focus", syncVisibilityAndPerm);
      document.removeEventListener("visibilitychange", syncVisibilityAndPerm);
    };
  }, [loadBootstrap]);

  const activePomodoro = playerState?.config.active_pomodoro ?? null;

  const handleToggleNotifications = useCallback(async () => {
    const current = getNotificationPermission();
    setNotificationPermission(current);

    if (current === "unsupported") {
      pushToast(
        "Notifications Unsupported",
        "Your browser does not support desktop or PWA alerts.",
        "crimson"
      );
      return;
    }

    if (current === "denied") {
      pushToast(
        "Notifications Blocked",
        "Enable notification permissions in your browser site settings.",
        "crimson"
      );
      return;
    }

    if (current === "default") {
      const nextPerm = await requestNotificationPermission();
      setNotificationPermission(nextPerm);
      if (nextPerm === "granted") {
        setNotificationsEnabled(true);
        try {
          window.localStorage.setItem("loom_notifications_enabled_v1", "true");
        } catch {
          // Ignore storage errors
        }
        const sent = await showLoomNotification({
          title: "Loom Alerts Enabled",
          body: "You'll receive a notification whenever a Loom timer finishes.",
          tag: "wishboard-loom-test",
        });
        pushToast(
          "Loom Alerts Enabled",
          sent.ok
            ? "System notifications are now active."
            : sent.error ?? "Permission granted, test alert skipped.",
          sent.ok ? "gold" : "cyan"
        );
      } else {
        pushToast(
          "Permission Not Granted",
          "Browser alerts remain off until allowed.",
          "crimson"
        );
      }
      return;
    }

    setNotificationsEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("loom_notifications_enabled_v1", String(next));
      } catch {
        // Ignore storage errors
      }
      pushToast(
        next ? "Loom Alerts On" : "Loom Alerts Muted",
        next
          ? "Browser notifications will fire when Loom finishes."
          : "Only in-app toasts and chime (if enabled) will run.",
        "cyan"
      );
      return next;
    });
  }, [pushToast]);

  const handleTestNotification = useCallback(async () => {
    unlockBellAudio();
    if (soundEnabled) playBellChime();
    const res = await showLoomNotification({
      title: "Loom Test Alert",
      body: "Notifications are working. You'll be alerted when sessions end.",
      tag: `wishboard-loom-test-${Date.now()}`,
    });
    if (res.ok) {
      pushToast(
        "Test Notification Sent",
        "If no banner appeared, check Windows Focus Assist / OS notification settings.",
        "gold"
      );
    } else {
      pushToast("Notification Failed", res.error ?? "Permission not granted.", "crimson");
    }
  }, [soundEnabled, pushToast]);

  const handleCompletePomodoro = useCallback(async () => {
    setGlobalBusy(true);
    try {
      const res = await apiFetch<{
        playerState: PlayerStateRecord;
        boundQuest: QuestRecord | null;
        elapsedMinutes: number;
        rewards: {
          xp: number;
          rosaries: number;
          silk: number;
          hpHealed: number;
        };
        bossDamage: number;
        bossCycleBroken: boolean;
        bossCyclesBroken?: number;
        bossCyclesCompleted: number;
        leveledUp: boolean;
      }>("/api/ui/pomodoro/complete", {
        method: "POST",
        body: JSON.stringify({}),
      });

      setPlayerState(res.playerState);
      if (res.elapsedMinutes <= 0) {
        pushToast(
          "Session Ended (< 1m)",
          "0 full minutes elapsed — no rewards granted.",
          "crimson"
        );
        await loadBootstrap();
        return;
      }

      if (soundEnabled) playBellChime();
      const parts = [`+${res.rewards.xp} XP`, `+${res.rewards.rosaries} Rosaries`];
      if (res.rewards.silk > 0) parts.push(`+${res.rewards.silk} Silk`);
      if (res.rewards.hpHealed > 0) parts.push(`+${res.rewards.hpHealed} HP`);
      if (res.bossDamage > 0) parts.push(`-${res.bossDamage} Boss HP`);
      const cyclesBrokenCount = res.bossCyclesBroken ?? (res.bossCycleBroken ? 1 : 0);
      if (cyclesBrokenCount > 1) {
        parts.push(`${cyclesBrokenCount}× Cycles Broken`);
      } else if (res.bossCycleBroken) {
        parts.push(`Cycle #${res.bossCyclesCompleted} Reset`);
      }

      const noteTitle =
        cyclesBrokenCount > 1
          ? `${cyclesBrokenCount}× Boss Cycles Broken!`
          : res.bossCycleBroken
            ? `Boss Cycle #${res.bossCyclesCompleted} Broken!`
            : res.leveledUp
              ? `Reached Level ${res.playerState.stats.level}!`
              : activePomodoro?.mode === "short_break"
                ? "Short Break Complete"
                : activePomodoro?.mode === "long_break"
                  ? "Long Break Complete"
                  : "Focus Session Complete";

      const detailLine = res.boundQuest
        ? `${res.boundQuest.title} — ${parts.join(" • ")}`
        : parts.join(" • ");

      pushToast(
        noteTitle,
        parts.join(" • "),
        res.bossCycleBroken || res.leveledUp ? "gold" : "cyan"
      );

      if (notificationsEnabled && getNotificationPermission() === "granted") {
        void showLoomNotification({
          title: noteTitle,
          body: detailLine,
          tag: `wishboard-loom-complete-${Date.now()}`,
        });
      }

      if (typeof document !== "undefined" && document.hidden) {
        setTabAlertTitle(`🔔 ${noteTitle}`);
      }

      await loadBootstrap();
    } catch (err) {
      handleActionError("Pomodoro Claim Failed", err);
    } finally {
      setGlobalBusy(false);
    }
  }, [
    soundEnabled,
    notificationsEnabled,
    activePomodoro?.mode,
    pushToast,
    loadBootstrap,
    handleActionError,
  ]);

  // Countdown tick for active server-authoritative Pomodoro
  useEffect(() => {
    if (!activePomodoro) {
      setRemainingSeconds(0);
      autoCompletedRef.current = null;
      return;
    }

    const computeRemaining = () => {
      const endMs = Date.parse(activePomodoro.ends_at);
      return Math.max(0, Math.ceil((endMs - Date.now()) / 1000));
    };

    const tickTimer = () => {
      const rem = computeRemaining();
      setRemainingSeconds(rem);
      if (rem === 0 && autoCompletedRef.current !== activePomodoro.id) {
        autoCompletedRef.current = activePomodoro.id;
        void handleCompletePomodoro();
      }
    };

    tickTimer();
    const interval = setInterval(tickTimer, 1000);
    document.addEventListener("visibilitychange", tickTimer);

    // Web Worker ticker is immune to background-tab timer throttling in desktop browsers
    let worker: Worker | null = null;
    let workerUrl: string | null = null;
    if (typeof Worker !== "undefined" && typeof Blob !== "undefined") {
      try {
        const blob = new Blob(
          ["setInterval(() => postMessage('tick'), 1000);"],
          { type: "application/javascript" }
        );
        workerUrl = URL.createObjectURL(blob);
        worker = new Worker(workerUrl);
        worker.onmessage = () => tickTimer();
      } catch {
        worker = null;
      }
    }

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tickTimer);
      if (worker) worker.terminate();
      if (workerUrl) URL.revokeObjectURL(workerUrl);
    };
  }, [activePomodoro, handleCompletePomodoro]);

  // Live countdown & completion alert in browser tab title
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (activePomodoro && remainingSeconds > 0) {
      const mins = Math.floor(remainingSeconds / 60);
      const secs = remainingSeconds % 60;
      const clock = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
      const modeLabel =
        activePomodoro.mode === "focus"
          ? "Focus"
          : activePomodoro.mode === "short_break"
            ? "Break"
            : "Long Break";
      document.title = `[${clock}] ${modeLabel} — Wishboard`;
    } else if (tabAlertTitle) {
      document.title = `${tabAlertTitle} — Wishboard`;
    } else {
      document.title = DEFAULT_PAGE_TITLE;
    }
  }, [activePomodoro, remainingSeconds, tabAlertTitle]);

  const activeQuests = useMemo(
    () => quests.filter((q) => q.status === "active"),
    [quests]
  );

  const activeBossQuests = useMemo(
    () => quests.filter((q) => q.status === "active" && q.quest_type === "boss"),
    [quests]
  );

  const incomingQuests = useMemo(
    () =>
      quests.filter(
        (q) =>
          q.source === "notion" &&
          q.status === "active" &&
          q.game_data?.triaged !== true
      ),
    [quests]
  );

  const latestSyncedAt = useMemo(() => {
    let latestMs = 0;
    let latestIso: string | null = null;
    for (const s of sources) {
      if (!s.last_synced_at) continue;
      const ms = Date.parse(s.last_synced_at);
      if (!Number.isNaN(ms) && ms > latestMs) {
        latestMs = ms;
        latestIso = s.last_synced_at;
      }
    }
    if (lastSyncSummary?.synced_at) {
      const ms = Date.parse(lastSyncSummary.synced_at);
      if (!Number.isNaN(ms) && ms >= latestMs) {
        latestIso = lastSyncSummary.synced_at;
      }
    }
    return latestIso;
  }, [sources, lastSyncSummary]);

  const handleSaveQuest = async (payload: {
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
  }) => {
    const gameDataPatch: Record<string, unknown> = {
      difficulty: payload.difficulty,
    };
    if (payload.boss_max_hp !== undefined) gameDataPatch.boss_max_hp = payload.boss_max_hp;
    if (payload.boss_hp !== undefined) gameDataPatch.boss_hp = payload.boss_hp;
    if (payload.parent_boss_id !== undefined) {
      gameDataPatch.parent_boss_id = payload.parent_boss_id;
    }
    if (payload.recurrence !== undefined) {
      gameDataPatch.recurrence = payload.recurrence;
    }
    if (payload.lead_days !== undefined) {
      gameDataPatch.lead_days = payload.lead_days;
    }
    if (payload.start_at !== undefined) {
      gameDataPatch.start_at = payload.start_at;
    }
    if (payload.pinned !== undefined) {
      gameDataPatch.pinned = payload.pinned;
    }
    if (payload.checklist !== undefined) {
      gameDataPatch.checklist = payload.checklist;
    }

    if (payload.id) {
      await apiFetch(`/api/ui/quests/${payload.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: payload.title,
          description: payload.description,
          quest_type: payload.quest_type,
          due_at: payload.due_at,
          tags: payload.tags,
          game_data: gameDataPatch,
        }),
      });
      pushToast("Wish Amended", payload.title, "cyan");
    } else {
      await apiFetch("/api/ui/quests", {
        method: "POST",
        body: JSON.stringify({
          title: payload.title,
          description: payload.description,
          quest_type: payload.quest_type,
          due_at: payload.due_at,
          tags: payload.tags,
          game_data: gameDataPatch,
          push_to_notion_source_id: payload.push_to_notion_source_id ?? null,
        }),
      });
      pushToast("Wish Inscribed", payload.title, "gold");
    }
    await loadBootstrap();
  };

  const handleLinkSubtask = async (childId: string, bossId: string | null) => {
    setBusyId(childId);
    try {
      await apiFetch(`/api/ui/quests/${childId}`, {
        method: "PATCH",
        body: JSON.stringify({
          game_data: { parent_boss_id: bossId },
        }),
      });
      pushToast(
        bossId ? "Subtask Linked" : "Subtask Unlinked",
        bossId ? "Added under Boss Trial." : "Removed from Boss Trial.",
        "cyan"
      );
      await loadBootstrap();
    } catch (err) {
      handleActionError("Could Not Link Subtask", err);
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateChecklist = async (
    questId: string,
    checklist: QuestChecklistItem[]
  ) => {
    setQuests((prev) =>
      prev.map((q) =>
        q.id === questId
          ? { ...q, game_data: { ...q.game_data, checklist } }
          : q
      )
    );
    try {
      await apiFetch(`/api/ui/quests/${questId}`, {
        method: "PATCH",
        body: JSON.stringify({
          game_data: { checklist },
        }),
      });
    } catch (err) {
      handleActionError("Could Not Update Checklist", err);
      await loadBootstrap();
    }
  };

  const handleDeleteQuest = async (quest: QuestRecord) => {
    setGlobalBusy(true);
    try {
      const res = await apiFetch<{
        archived: 1;
        id: string;
        notion_archived: boolean;
        notion_error?: string;
      }>(`/api/ui/quests/${quest.id}`, {
        method: "DELETE",
      });
      setQuests((prev) => prev.filter((q) => q.id !== quest.id));
      setEditingQuest((prev) => (prev?.id === quest.id ? null : prev));
      if (res.notion_error) {
        pushToast(
          "Quest Archived Locally",
          `Notion archive failed: ${res.notion_error}`,
          "gold"
        );
      } else {
        pushToast(
          "Quest Archived",
          res.notion_archived
            ? `${quest.title} archived in Notion (no HP loss)`
            : `${quest.title} archived (no HP loss)`,
          "moss"
        );
      }
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleUpdateWorkingWindow = async (
    questId: string,
    patch: { lead_days: number | null; start_at: string | null; pinned?: boolean }
  ) => {
    setQuests((prev) =>
      prev.map((q) =>
        q.id === questId
          ? {
              ...q,
              game_data: {
                ...q.game_data,
                lead_days: patch.lead_days,
                start_at: patch.start_at,
                ...(patch.pinned !== undefined ? { pinned: patch.pinned } : {}),
              },
            }
          : q
      )
    );
    try {
      await apiFetch(`/api/ui/quests/${questId}`, {
        method: "PATCH",
        body: JSON.stringify({
          game_data: {
            lead_days: patch.lead_days,
            start_at: patch.start_at,
            ...(patch.pinned !== undefined ? { pinned: patch.pinned } : {}),
          },
        }),
      });
    } catch (err) {
      handleActionError("Could Not Update Working Window", err);
      await loadBootstrap();
    }
  };

  const handleAcceptIncomingQuest = async (
    payload: IncomingAcceptPayload,
    title: string
  ) => {
    setBusyId(payload.id);
    try {
      await apiFetch(`/api/ui/quests/${payload.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          quest_type: payload.quest_type,
          game_data: payload.game_data,
        }),
      });
      pushToast("Wish Triaged", title, "moss");
      await loadBootstrap();
    } catch (err) {
      handleActionError("Could Not Accept Wish", err);
    } finally {
      setBusyId(null);
    }
  };

  const handleAcceptAllIncomingQuests = async (
    payloads: IncomingAcceptPayload[]
  ) => {
    if (payloads.length === 0) return;
    setGlobalBusy(true);
    try {
      await Promise.all(
        payloads.map((p) =>
          apiFetch(`/api/ui/quests/${p.id}`, {
            method: "PATCH",
            body: JSON.stringify({
              quest_type: p.quest_type,
              game_data: p.game_data,
            }),
          })
        )
      );
      pushToast(
        "Incoming Cleared",
        `Accepted ${payloads.length} Notion ${payloads.length === 1 ? "wish" : "wishes"}.`,
        "moss"
      );
      await loadBootstrap();
    } catch (err) {
      handleActionError("Bulk Triage Failed", err);
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleCompleteQuest = async (questId: string) => {
    if (soundEnabled) unlockBellAudio();
    setBusyId(questId);
    try {
      const res = await apiFetch<{
        quest: QuestRecord;
        playerState: PlayerStateRecord;
        alreadyCompleted: boolean;
        rewards?: { xp: number; rosaries: number; silk: number };
        leveledUp?: boolean;
      }>(`/api/ui/quests/${questId}/complete`, { method: "POST" });

      setPlayerState(res.playerState);
      if (!res.alreadyCompleted && res.rewards) {
        if (soundEnabled) playTaskBell();
        pushToast(
          res.leveledUp
            ? `Level ${res.playerState.stats.level} Reached!`
            : `Fulfilled: ${res.quest.title}`,
          `+${res.rewards.xp} XP • +${res.rewards.rosaries} Rosaries`,
          res.leveledUp ? "gold" : "moss"
        );
      }
      await loadBootstrap();
    } catch (err) {
      handleActionError("Completion Failed", err);
    } finally {
      setBusyId(null);
    }
  };

  const handleFailQuest = async (questId: string) => {
    setBusyId(questId);
    try {
      const res = await apiFetch<{
        quest: QuestRecord;
        playerState: PlayerStateRecord;
        damage: number;
        shielded: boolean;
        shellFractured: boolean;
      }>(`/api/ui/quests/${questId}/fail`, { method: "POST" });
      setPlayerState(res.playerState);
      pushToast(
        res.shielded
          ? "Aegis Charm Absorbed Damage"
          : res.shellFractured
            ? "Vitality Depleted!"
            : "Wish Forsaken",
        res.shielded
          ? "Charm protected your Vitality."
          : `Lost ${res.damage} Vitality.`,
        "crimson"
      );
      await loadBootstrap();
    } catch (err) {
      handleActionError("Action Failed", err);
    } finally {
      setBusyId(null);
    }
  };

  const handleReopenQuest = async (questId: string) => {
    setBusyId(questId);
    try {
      await apiFetch(`/api/ui/quests/${questId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "active" }),
      });
      pushToast("Wish Reopened", "Returned to the active Wishboard.", "cyan");
      await loadBootstrap();
    } catch (err) {
      handleActionError("Reopen Failed", err);
    } finally {
      setBusyId(null);
    }
  };

  const handleBindPomodoro = (quest: QuestRecord) => {
    setBoundQuestId(quest.id);
    setPomoMode("focus");
    setCustomMinutes(playerState?.config.pomodoro_focus_minutes ?? 25);
    setTab("loom");
  };

  const handleSelectPomoMode = (mode: "focus" | "short_break" | "long_break") => {
    setPomoMode(mode);
    const cfg = playerState?.config;
    if (!cfg) return;
    setCustomMinutes(
      mode === "focus"
        ? cfg.pomodoro_focus_minutes
        : mode === "short_break"
          ? cfg.pomodoro_short_break_minutes
          : cfg.pomodoro_long_break_minutes
    );
  };

  const handleStartPomodoro = async () => {
    unlockBellAudio();
    setTabAlertTitle(null);
    if (notificationsEnabled && getNotificationPermission() === "default") {
      void requestNotificationPermission().then((perm) => {
        setNotificationPermission(perm);
      });
    }
    setGlobalBusy(true);
    try {
      const safeMinutes = Math.min(180, Math.max(1, Math.round(customMinutes || 25)));
      const res = await apiFetch<{ playerState: PlayerStateRecord }>(
        "/api/ui/pomodoro/start",
        {
          method: "POST",
          body: JSON.stringify({
            mode: pomoMode,
            duration_minutes: safeMinutes,
            quest_id: boundQuestId || null,
          }),
        }
      );
      const started = res.playerState.config.active_pomodoro;
      if (started) {
        setRemainingSeconds(
          Math.max(1, Math.ceil((Date.parse(started.ends_at) - Date.now()) / 1000))
        );
      }
      setPlayerState(res.playerState);
      pushToast("Loom Started", `${safeMinutes}m ${pomoMode.replace("_", " ")}`, "cyan");
    } catch (err) {
      handleActionError("Could Not Start Loom", err);
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleCancelPomodoro = async () => {
    setGlobalBusy(true);
    try {
      const res = await apiFetch<{ playerState: PlayerStateRecord }>(
        "/api/ui/pomodoro/cancel",
        { method: "POST" }
      );
      setPlayerState(res.playerState);
      pushToast("Session Cancelled", "Focus session ended early.", "crimson");
    } catch (err) {
      handleActionError("Could Not Cancel Loom", err);
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleRedeemReward = async (rewardId: string) => {
    setGlobalBusy(true);
    try {
      const res = await apiFetch<{
        playerState: PlayerStateRecord;
        reward: { title: string; cost_rosaries: number };
      }>("/api/ui/rewards/redeem", {
        method: "POST",
        body: JSON.stringify({ reward_id: rewardId }),
      });
      setPlayerState(res.playerState);
      pushToast(
        `Acquired: ${res.reward.title}`,
        `Spent ${res.reward.cost_rosaries} Rosaries`,
        "gold"
      );
      await loadBootstrap();
    } catch (err) {
      handleActionError("Redemption Blocked", err);
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleUseInventory = async (entryId: string) => {
    setGlobalBusy(true);
    try {
      const res = await apiFetch<{
        playerState: PlayerStateRecord;
        effectSummary: string;
      }>("/api/ui/rewards/use", {
        method: "POST",
        body: JSON.stringify({ entry_id: entryId }),
      });
      setPlayerState(res.playerState);
      pushToast("Reward Claimed", res.effectSummary, "moss");
      await loadBootstrap();
    } catch (err) {
      handleActionError("Could Not Use Item", err);
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleAddCustomReward = async (input: {
    title: string;
    description: string;
    cost_rosaries: number;
    category: "irl" | "relic" | "consumable";
    icon?: string;
    effect_type?: "irl_treat" | "heal_full" | "streak_shield" | "rosary_boost" | "xp_boost";
    effect_value?: number;
  }) => {
    setGlobalBusy(true);
    try {
      const res = await apiFetch<{ playerState: PlayerStateRecord }>(
        "/api/ui/rewards/custom",
        {
          method: "POST",
          body: JSON.stringify(input),
        }
      );
      setPlayerState(res.playerState);
      pushToast("Reward Forged", input.title, "gold");
      await loadBootstrap();
    } catch (err) {
      handleActionError("Could Not Add Reward", err);
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleUpdateReward = async (
    rewardId: string,
    patch: {
      title?: string;
      description?: string;
      cost_rosaries?: number;
      category?: "irl" | "relic" | "consumable";
      icon?: string;
      effect_type?: "irl_treat" | "heal_full" | "streak_shield" | "rosary_boost" | "xp_boost";
      effect_value?: number;
    }
  ) => {
    setGlobalBusy(true);
    try {
      const res = await apiFetch<{
        playerState: PlayerStateRecord;
        reward: { title: string };
      }>(`/api/ui/rewards/${rewardId}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setPlayerState(res.playerState);
      pushToast("Reward Updated", res.reward.title, "cyan");
      await loadBootstrap();
    } catch (err) {
      handleActionError("Could Not Update Reward", err);
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleDeleteReward = async (rewardId: string) => {
    setGlobalBusy(true);
    try {
      const res = await apiFetch<{
        playerState: PlayerStateRecord;
        removed: { title: string };
      }>(`/api/ui/rewards/${rewardId}`, {
        method: "DELETE",
      });
      setPlayerState(res.playerState);
      pushToast("Reward Removed", res.removed.title, "crimson");
      await loadBootstrap();
    } catch (err) {
      handleActionError("Could Not Remove Reward", err);
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleReorderRewards = async (orderedIds: string[]) => {
    if (!playerState) return;
    const current = playerState.config.rewards_catalog;
    const byId = new Map(current.map((item) => [item.id, item]));
    const nextCatalog = orderedIds
      .map((id) => byId.get(id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    setPlayerState({
      ...playerState,
      config: { ...playerState.config, rewards_catalog: nextCatalog },
    });
    try {
      const res = await apiFetch<{ playerState: PlayerStateRecord }>(
        "/api/ui/rewards/reorder",
        {
          method: "POST",
          body: JSON.stringify({ ordered_ids: orderedIds }),
        }
      );
      setPlayerState(res.playerState);
    } catch (err) {
      handleActionError("Could Not Reorder Rewards", err);
      await loadBootstrap();
    }
  };

  const handleSyncNotion = async (sourceId?: string) => {
    setGlobalBusy(true);
    try {
      const res = await apiFetch<{
        created: number;
        updated: number;
        deleted: number;
        completed_from_notion: number;
        synced_at: string;
        errors: Array<{ message: string }>;
      }>("/api/ui/sync/notion", {
        method: "POST",
        body: JSON.stringify(sourceId ? { source_id: sourceId } : {}),
      });
      setLastSyncSummary({
        created: res.created,
        updated: res.updated,
        deleted: res.deleted,
        synced_at: res.synced_at,
      });
      pushToast(
        "Notion Sync Complete",
        `+${res.created} created • ${res.updated} updated • ${res.deleted} deleted`,
        res.errors.length > 0 ? "gold" : "cyan"
      );
      await loadBootstrap();
    } catch (err) {
      handleActionError("Notion Sync Error", err);
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleRunTick = async () => {
    setGlobalBusy(true);
    try {
      const res = await apiFetch<{
        summary: {
          frozen?: boolean;
          overdue_penalized: number;
          dailies_reset: number;
        };
      }>("/api/ui/tick", { method: "POST" });
      pushToast(
        res.summary.frozen ? "App Frozen (Tick Skipped)" : "Engine Tick Applied",
        res.summary.frozen
          ? "Streak and Vitality protected while Freeze Mode is active."
          : `${res.summary.dailies_reset} dailies reset, ${res.summary.overdue_penalized} overdue checked`,
        res.summary.frozen ? "cyan" : "gold"
      );
      await loadBootstrap();
    } catch (err) {
      handleActionError("Tick Failed", err);
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleSetFreezeMode = async (input: {
    enabled: boolean;
    reason?: string | null;
    until?: string | null;
  }) => {
    setGlobalBusy(true);
    try {
      const res = await apiFetch<{ playerState: PlayerStateRecord }>("/api/ui/freeze", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setPlayerState(res.playerState);
      pushToast(
        input.enabled ? "Freeze Mode Activated" : "Wishboard Resumed",
        input.enabled
          ? "Streaks and Vitality are protected while you're away."
          : "Daily rites and deadlines are active again.",
        input.enabled ? "cyan" : "moss"
      );
      await loadBootstrap();
    } catch (err) {
      handleActionError("Freeze Update Failed", err);
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleBindSilk = async () => {
    setGlobalBusy(true);
    try {
      const res = await apiFetch<{
        playerState: PlayerStateRecord;
        silkSpent: number;
        hpHealed: number;
      }>("/api/ui/bind", {
        method: "POST",
      });
      setPlayerState(res.playerState);
      pushToast(
        "Silk Bound",
        `+${res.hpHealed} Vitality (-${res.silkSpent} Silk)`,
        "cyan"
      );
      await loadBootstrap();
    } catch (err) {
      handleActionError("Could Not Bind Silk", err);
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleCastSilkAbility = async (
    abilityId: SilkAbilityId,
    questId?: string | null
  ) => {
    setGlobalBusy(true);
    try {
      const res = await apiFetch<{
        playerState: PlayerStateRecord;
        targetQuest: QuestRecord | null;
        silkSpent: number;
        summary: string;
        bossDamage: number;
        bossCycleBroken: boolean;
      }>("/api/ui/silk", {
        method: "POST",
        body: JSON.stringify({
          ability_id: abilityId,
          ...(questId ? { quest_id: questId } : {}),
        }),
      });
      setPlayerState(res.playerState);
      pushToast(
        res.bossCycleBroken ? "Boss Cycle Broken!" : "Silk Woven",
        res.summary,
        res.bossCycleBroken ? "gold" : "cyan"
      );
      await loadBootstrap();
    } catch (err) {
      handleActionError("Could Not Cast Silk Art", err);
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleSaveSource = async (payload: {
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
  }) => {
    setGlobalBusy(true);
    try {
      await apiFetch("/api/ui/sources", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      pushToast("Notion DB Registered", payload.label, "cyan");
      await loadBootstrap();
    } catch (err) {
      handleActionError("Could Not Save Source", err);
    } finally {
      setGlobalBusy(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    window.location.reload();
  };

  if (loading) {
    return (
      <div className="relative z-10 flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-[#dcd0b8]/20 border-t-[#e45063]" />
          <p className="mt-4 font-display text-sm tracking-widest text-[#9e9687]">
            LOADING WISHBOARD...
          </p>
        </div>
      </div>
    );
  }

  if (authError || !playerState) {
    return <AuthGate errorMessage={authError ?? "Authentication required."} />;
  }

  const { stats } = playerState;
  const xpPct = Math.min(
    100,
    Math.round((stats.xp / Math.max(1, stats.xp_to_next)) * 100)
  );
  const silkPct = Math.min(
    100,
    Math.round((stats.silk / Math.max(1, stats.max_silk)) * 100)
  );
  const canBind = stats.silk >= 50 && stats.hp < stats.max_hp;

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "wishboard", label: "Wishboard", icon: ScrollText },
    { id: "incoming", label: "Incoming", icon: Inbox },
    { id: "loom", label: "Loom", icon: Timer },
    { id: "shrine", label: "Shrine", icon: Store },
    { id: "chronicle", label: "Sync & Log", icon: Database },
  ];

  const miniMins = Math.floor(remainingSeconds / 60);
  const miniSecs = remainingSeconds % 60;

  return (
    <div className="relative z-10 flex min-h-screen flex-col pb-20 md:flex-row md:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-[#dcd0b8]/12 bg-[#0b0c12]/90 p-5 md:flex">
        <div className="space-y-6">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded border border-[#c9384a]/60 bg-[#c9384a]/15">
                <Sparkles className="h-4 w-4 text-[#e45063]" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold tracking-wider text-[#ece6d8]">
                  WISHBOARD
                </h2>
                <p className="text-[10px] uppercase tracking-widest text-[#9e9687]">
                  Tasks &amp; Loom
                </p>
              </div>
            </div>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center gap-3 rounded border px-3.5 py-2.5 text-xs font-medium tracking-wide transition ${
                    active
                      ? "border-[#c9384a]/60 bg-[#c9384a]/18 text-[#ece6d8]"
                      : "border-transparent text-[#9e9687] hover:border-[#dcd0b8]/15 hover:bg-white/[0.03] hover:text-[#ece6d8]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {item.id === "incoming" && incomingQuests.length > 0 && (
                    <span className="ml-auto rounded-full border border-[#d9a648]/45 bg-[#d9a648]/18 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-[#f2cb79]">
                      {incomingQuests.length}
                    </span>
                  )}
                  {item.id === "loom" && activePomodoro && (
                    <span className="ml-auto h-2 w-2 animate-pulse rounded-full bg-[#e45063]" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-[#dcd0b8]/10 pt-4 text-xs">
          <div className="truncate text-[11px] text-[#9e9687]">
            {devBypass ? "Local Dev Preview" : userEmail}
          </div>
          {!devBypass && (
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 text-[11px] text-[#9e9687] transition hover:text-[#e45063]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Leave Sanctuary
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex flex-1 flex-col">
        {/* Top Pilgrim Status HUD */}
        <header className="sticky top-0 z-30 border-b border-[#dcd0b8]/12 bg-[#08090d]/90 px-4 py-3 backdrop-blur-md md:px-7">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 sm:gap-5">
              <ShellMasks hp={stats.hp} maxHp={stats.max_hp} />

              <div className="flex items-center gap-2">
                <span className="rounded border border-[#d9a648]/40 bg-[#d9a648]/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#f2cb79]">
                  LV.{stats.level}
                </span>
                <div className="w-24 sm:w-32">
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-[#7ecad6] transition-all duration-500"
                      style={{ width: `${xpPct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2" title={`Silk Spool: ${stats.silk}/${stats.max_silk} (50 Silk to Bind +1 HP)`}>
                <span className="font-mono text-[11px] text-[#ece6d8]">
                  SILK {stats.silk}/{stats.max_silk}
                </span>
                <div className="w-16 sm:w-20">
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-[#ece6d8] transition-all duration-500"
                      style={{ width: `${silkPct}%` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={globalBusy || !canBind}
                  onClick={() => void handleBindSilk()}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] transition ${
                    canBind
                      ? "border-[#ece6d8]/70 bg-[#ece6d8]/15 text-[#ece6d8] shadow-[0_0_10px_rgba(236,230,216,0.2)] hover:bg-[#ece6d8]/25"
                      : "cursor-not-allowed border-[#dcd0b8]/15 bg-[#11131a] text-[#9e9687]/60"
                  }`}
                  title={
                    stats.hp >= stats.max_hp
                      ? "Vitality is already full"
                      : stats.silk < 50
                        ? `Need 50 Silk to Bind (${stats.silk}/50)`
                        : "Bind 50 Silk to mend +1 HP"
                  }
                >
                  <Sparkles className="h-3 w-3" />
                  Bind
                </button>
              </div>
            </div>

            <div className="flex items-center gap-4 font-mono text-xs">
              <span
                className="inline-flex items-center gap-1.5 text-[#d9a648]"
                title="Rosaries"
              >
                <RosaryIcon className="h-4 w-4" />
                {stats.rosaries}
              </span>
              <span
                className="inline-flex items-center gap-1 text-[#e45063]"
                title="Daily Streak"
              >
                <Flame className="h-3.5 w-3.5" />
                {stats.streak_days}d
              </span>
              <button
                type="button"
                disabled={globalBusy}
                onClick={() => {
                  if (playerState.config.freeze_mode?.enabled) {
                    void handleSetFreezeMode({ enabled: false });
                  } else {
                    setFreezeModalOpen(true);
                  }
                }}
                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-sans transition ${
                  playerState.config.freeze_mode?.enabled
                    ? "border-[#7ecad6]/60 bg-[#7ecad6]/20 text-[#a6dee7]"
                    : "border-[#dcd0b8]/18 bg-[#11131a] text-[#9e9687] hover:border-[#7ecad6]/45 hover:text-[#a6dee7]"
                }`}
                title={
                  playerState.config.freeze_mode?.enabled
                    ? "Freeze Mode active — click to resume"
                    : "Freeze app for vacation or commitments"
                }
              >
                <Snowflake className="h-3.5 w-3.5" />
                <span>{playerState.config.freeze_mode?.enabled ? "Frozen" : "Freeze"}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Freeze Mode Banner */}
        {playerState.config.freeze_mode?.enabled && (
          <div className="border-b border-[#7ecad6]/35 bg-[#7ecad6]/12 px-4 py-2">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[#a6dee7]">
                <Snowflake className="h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong>Freeze Mode Active</strong> — Streak &amp; Vitality protected
                  {playerState.config.freeze_mode.reason
                    ? ` (${playerState.config.freeze_mode.reason})`
                    : ""}
                  {playerState.config.freeze_mode.until
                    ? ` until ${new Date(
                        playerState.config.freeze_mode.until
                      ).toLocaleDateString()}`
                    : ""}
                  .
                </span>
              </div>
              <button
                type="button"
                disabled={globalBusy}
                onClick={() => void handleSetFreezeMode({ enabled: false })}
                className="rounded border border-[#7ecad6]/50 px-2.5 py-0.5 text-[11px] font-medium text-[#ece6d8] hover:bg-[#7ecad6]/20"
              >
                Unfreeze
              </button>
            </div>
          </div>
        )}

        {/* Active Mini-Pomodoro Banner when browsing other tabs */}
        {activePomodoro && tab !== "loom" && (
          <div className="border-b border-[#c9384a]/40 bg-[#c9384a]/15 px-4 py-2">
            <div className="mx-auto flex max-w-6xl items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#e45063]" />
                <span className="font-mono font-semibold text-[#ece6d8]">
                  {String(miniMins).padStart(2, "0")}:{String(miniSecs).padStart(2, "0")}
                </span>
                <span className="truncate text-[#ece6d8]/80">
                  {activePomodoro.quest_title
                    ? `Focus: ${activePomodoro.quest_title}`
                    : "Loom Active"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTab("loom")}
                className="rounded border border-[#dcd0b8]/30 px-2.5 py-0.5 text-[11px] text-[#ece6d8] hover:bg-white/10"
              >
                Open Loom
              </button>
            </div>
          </div>
        )}

        {/* Active View */}
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-7">
          {tab === "wishboard" && (
            <WishboardTab
              quests={quests}
              busyId={busyId}
              syncBusy={globalBusy}
              hasNotionSources={sources.some((s) => s.sync_enabled)}
              latestSyncedAt={latestSyncedAt}
              lastSyncSummary={lastSyncSummary}
              onSyncNotion={() => void handleSyncNotion()}
              onNewQuest={() => {
                setEditingQuest(null);
                setModalOpen(true);
              }}
              onEditQuest={(q) => {
                setEditingQuest(q);
                setModalOpen(true);
              }}
              onCompleteQuest={handleCompleteQuest}
              onFailQuest={handleFailQuest}
              onReopenQuest={handleReopenQuest}
              onBindPomodoro={handleBindPomodoro}
              onLinkSubtask={handleLinkSubtask}
              onUpdateChecklist={handleUpdateChecklist}
              onUpdateWorkingWindow={handleUpdateWorkingWindow}
            />
          )}

          {tab === "incoming" && (
            <IncomingQuestsTab
              incomingQuests={incomingQuests}
              busyId={busyId}
              bulkBusy={globalBusy}
              onAcceptOne={handleAcceptIncomingQuest}
              onAcceptAll={handleAcceptAllIncomingQuests}
            />
          )}

          {tab === "loom" && (
            <LoomPomodoroTab
              activePomodoro={activePomodoro}
              remainingSeconds={remainingSeconds}
              selectedMode={pomoMode}
              customMinutes={customMinutes}
              boundQuestId={boundQuestId}
              activeQuests={activeQuests}
              playerState={playerState}
              soundEnabled={soundEnabled}
              notificationsEnabled={notificationsEnabled}
              notificationPermission={notificationPermission}
              busy={globalBusy}
              onSelectMode={handleSelectPomoMode}
              onChangeCustomMinutes={setCustomMinutes}
              onChangeBoundQuest={setBoundQuestId}
              onToggleSound={() => {
                setSoundEnabled((s) => {
                  const next = !s;
                  if (next) unlockBellAudio();
                  return next;
                });
              }}
              onToggleNotifications={() => void handleToggleNotifications()}
              onTestNotification={() => void handleTestNotification()}
              onStart={handleStartPomodoro}
              onComplete={handleCompletePomodoro}
              onCancel={handleCancelPomodoro}
              onCastSilkAbility={handleCastSilkAbility}
            />
          )}

          {tab === "shrine" && (
            <ShrineRewardsTab
              playerState={playerState}
              busy={globalBusy}
              onRedeem={handleRedeemReward}
              onUseItem={handleUseInventory}
              onAddCustomReward={handleAddCustomReward}
              onUpdateReward={handleUpdateReward}
              onDeleteReward={handleDeleteReward}
              onReorderRewards={handleReorderRewards}
            />
          )}

          {tab === "chronicle" && (
            <ChronicleSyncTab
              sources={sources}
              events={events}
              busy={globalBusy}
              latestSyncedAt={latestSyncedAt}
              lastSyncSummary={lastSyncSummary}
              onSyncNotion={handleSyncNotion}
              onRunTick={handleRunTick}
              onSaveSource={handleSaveSource}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav (PWA) */}
      <nav className="fixed right-0 bottom-0 left-0 z-40 grid grid-cols-5 border-t border-[#dcd0b8]/15 bg-[#0b0c12]/95 backdrop-blur-md md:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium ${
                active ? "text-[#ece6d8]" : "text-[#9e9687]"
              }`}
            >
              {active && (
                <span className="absolute top-0 h-0.5 w-8 bg-[#e45063]" />
              )}
              <span className="relative">
                <Icon className={`h-4 w-4 ${active ? "text-[#e45063]" : ""}`} />
                {item.id === "incoming" && incomingQuests.length > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 rounded-full bg-[#d9a648] px-1 font-mono text-[9px] font-bold text-[#08090d]">
                    {incomingQuests.length}
                  </span>
                )}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Quest Create/Edit Modal */}
      <QuestModal
        open={modalOpen}
        quest={editingQuest}
        sources={sources}
        bossQuests={activeBossQuests}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveQuest}
        onDelete={handleDeleteQuest}
      />

      {/* Freeze Mode Modal */}
      <FreezeModal
        open={freezeModalOpen}
        busy={globalBusy}
        onClose={() => setFreezeModalOpen(false)}
        onActivate={(input) => handleSetFreezeMode({ enabled: true, ...input })}
      />

      {/* Toast Stack */}
      <div className="pointer-events-none fixed right-4 bottom-20 z-50 flex flex-col gap-2 md:bottom-5">
        {toasts.map((t) => {
          const borderTone =
            t.tone === "gold"
              ? "border-[#d9a648]/60"
              : t.tone === "crimson"
                ? "border-[#e45063]/60"
                : t.tone === "moss"
                  ? "border-[#4da87b]/60"
                  : "border-[#7ecad6]/60";
          return (
            <div
              key={t.id}
              className={`silk-card pointer-events-auto min-w-[240px] rounded border px-4 py-2.5 shadow-xl ${borderTone}`}
            >
              <div className="font-display text-xs font-semibold text-[#ece6d8]">
                {t.title}
              </div>
              {t.detail && (
                <div className="mt-0.5 font-mono text-[11px] text-[#9e9687]">
                  {t.detail}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
