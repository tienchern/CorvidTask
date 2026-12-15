"use client";

import React, { useMemo, useState } from "react";
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Flame,
  Heart,
  PauseCircle,
  Play,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import {
  CardCornerFlourishes,
  FiligreeDivider,
  RosaryIcon,
} from "@/components/SilksongOrnaments";
import { SILK_ABILITIES } from "@/lib/game/defaults";
import { previewPomodoroYield } from "@/lib/game/mechanics";
import {
  formatQuestOptionLabel,
  getQuestAffiliation,
} from "@/lib/quest-labels";
import type {
  ActivePomodoroState,
  PlayerStateRecord,
  QuestRecord,
  SilkAbilityId,
} from "@/lib/types";

interface LoomPomodoroTabProps {
  activePomodoro: ActivePomodoroState | null;
  remainingSeconds: number;
  selectedMode: "focus" | "short_break" | "long_break";
  customMinutes: number;
  boundQuestId: string;
  activeQuests: QuestRecord[];
  playerState: PlayerStateRecord;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
  notificationPermission: NotificationPermission | "unsupported";
  busy: boolean;
  onSelectMode: (mode: "focus" | "short_break" | "long_break") => void;
  onChangeCustomMinutes: (mins: number) => void;
  onChangeBoundQuest: (questId: string) => void;
  onToggleSound: () => void;
  onToggleNotifications: () => void;
  onTestNotification: () => void;
  onStart: () => void;
  onComplete: () => void;
  onCancel: () => void;
  onCastSilkAbility: (abilityId: SilkAbilityId, questId?: string | null) => Promise<void>;
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function LoomPomodoroTab({
  activePomodoro,
  remainingSeconds,
  selectedMode,
  customMinutes,
  boundQuestId,
  activeQuests,
  playerState,
  soundEnabled,
  notificationsEnabled,
  notificationPermission,
  busy,
  onSelectMode,
  onChangeCustomMinutes,
  onChangeBoundQuest,
  onToggleSound,
  onToggleNotifications,
  onTestNotification,
  onStart,
  onComplete,
  onCancel,
  onCastSilkAbility,
}: LoomPomodoroTabProps) {
  const { stats, inventory, config } = playerState;
  const effectiveMode = activePomodoro?.mode ?? selectedMode;
  const effectiveDuration =
    activePomodoro?.duration_minutes ?? customMinutes;
  const totalSeconds = effectiveDuration * 60;
  const displaySeconds = activePomodoro ? remainingSeconds : totalSeconds;
  const elapsedMinutes = activePomodoro
    ? Math.max(
        0,
        Math.min(effectiveDuration, Math.floor((totalSeconds - displaySeconds) / 60))
      )
    : 0;

  const progress =
    totalSeconds > 0
      ? Math.min(1, Math.max(0, (totalSeconds - displaySeconds) / totalSeconds))
      : 0;

  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - progress);

  const boundQuest = useMemo(() => {
    const targetId = activePomodoro?.quest_id ?? (boundQuestId || null);
    if (!targetId) return null;
    return activeQuests.find((q) => q.id === targetId) ?? null;
  }, [activePomodoro, boundQuestId, activeQuests]);

  const activeBosses = useMemo(
    () => activeQuests.filter((q) => q.quest_type === "boss"),
    [activeQuests]
  );

  const [rendBossId, setRendBossId] = useState<string>("");
  const targetBossForRend = useMemo(() => {
    if (boundQuest?.quest_type === "boss") return boundQuest;
    if (rendBossId) {
      const found = activeBosses.find((b) => b.id === rendBossId);
      if (found) return found;
    }
    return activeBosses[0] ?? null;
  }, [boundQuest, rendBossId, activeBosses]);

  const previewYield = useMemo(
    () =>
      previewPomodoroYield(
        { inventory },
        {
          mode: effectiveMode,
          durationMinutes: effectiveDuration,
          boundQuest,
        }
      ),
    [inventory, effectiveMode, effectiveDuration, boundQuest]
  );

  const isFocus = effectiveMode === "focus";
  const silkPct = Math.min(
    100,
    Math.round((stats.silk / Math.max(1, stats.max_silk)) * 100)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[#ece6d8]">
            Loom
          </h1>
          <p className="text-xs text-[#9e9687]">
            Complete focus cycles to earn XP, Rosaries, and Silk—then spend Silk to heal or surge payouts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {notificationPermission !== "unsupported" && (
            <button
              type="button"
              onClick={onToggleNotifications}
              title={
                notificationPermission === "denied"
                  ? "Allow notifications in browser site settings"
                  : "Toggle browser/OS notifications when Loom finishes"
              }
              className={`inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs transition ${
                notificationPermission === "granted" && notificationsEnabled
                  ? "border-[#d9a648]/45 bg-[#d9a648]/12 text-[#f2cb79] hover:bg-[#d9a648]/20"
                  : notificationPermission === "default"
                    ? "border-[#7ecad6]/40 bg-[#7ecad6]/10 text-[#a6dee7] hover:bg-[#7ecad6]/20"
                    : "border-[#dcd0b8]/20 bg-[#11131a] text-[#9e9687] hover:border-[#dcd0b8]/40 hover:text-[#ece6d8]"
              }`}
            >
              {notificationPermission === "denied" ? (
                <>
                  <BellOff className="h-3.5 w-3.5 text-[#e45063]" />
                  Alerts Blocked
                </>
              ) : notificationPermission === "default" ? (
                <>
                  <Bell className="h-3.5 w-3.5 text-[#7ecad6]" />
                  Enable Alerts
                </>
              ) : notificationsEnabled ? (
                <>
                  <BellRing className="h-3.5 w-3.5 text-[#d9a648]" />
                  Alerts On
                </>
              ) : (
                <>
                  <BellOff className="h-3.5 w-3.5" />
                  Alerts Off
                </>
              )}
            </button>
          )}

          {notificationPermission === "granted" && notificationsEnabled && (
            <button
              type="button"
              onClick={onTestNotification}
              className="rounded border border-[#dcd0b8]/20 bg-[#11131a] px-2.5 py-1.5 text-xs text-[#9e9687] transition hover:border-[#d9a648]/45 hover:text-[#f2cb79]"
              title="Send a test alert right now"
            >
              Test Alert
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSound}
            className="inline-flex items-center gap-1.5 rounded border border-[#dcd0b8]/20 bg-[#11131a] px-3 py-1.5 text-xs text-[#9e9687] transition hover:border-[#dcd0b8]/40 hover:text-[#ece6d8]"
          >
            {soundEnabled ? (
              <>
                <Volume2 className="h-3.5 w-3.5 text-[#7ecad6]" />
                Chime On
              </>
            ) : (
              <>
                <VolumeX className="h-3.5 w-3.5" />
                Muted
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Main Loom Timer Card */}
        <div className="silk-card rounded-md p-6 lg:col-span-7">
          <CardCornerFlourishes />

          {/* Mode Tabs */}
          <div className="mb-6 flex flex-wrap justify-center gap-2">
            {[
              {
                id: "focus" as const,
                label: "Focus",
                mins: config.pomodoro_focus_minutes,
              },
              {
                id: "short_break" as const,
                label: "Short Break",
                mins: config.pomodoro_short_break_minutes,
              },
              {
                id: "long_break" as const,
                label: "Long Break",
                mins: config.pomodoro_long_break_minutes,
              },
            ].map((m) => {
              const active = effectiveMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={Boolean(activePomodoro)}
                  onClick={() => onSelectMode(m.id)}
                  className={`rounded-sm border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed ${
                    active
                      ? m.id === "focus"
                        ? "border-[#c9384a]/70 bg-[#c9384a]/20 text-[#ece6d8]"
                        : "border-[#7ecad6]/65 bg-[#7ecad6]/15 text-[#ece6d8]"
                      : "border-[#dcd0b8]/12 bg-[#0b0d13]/70 text-[#9e9687] hover:text-[#ece6d8]"
                  }`}
                >
                  {m.label} ({m.mins}m)
                </button>
              );
            })}
          </div>

          {/* Circular Silk Ring */}
          <div className="relative mx-auto flex h-64 w-64 items-center justify-center">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 260 260">
              <circle
                cx="130"
                cy="130"
                r={radius}
                fill="none"
                stroke="rgba(220, 208, 184, 0.1)"
                strokeWidth="8"
              />
              <circle
                cx="130"
                cy="130"
                r={radius - 12}
                fill="none"
                stroke="rgba(220, 208, 184, 0.06)"
                strokeWidth="1"
                strokeDasharray="4 6"
              />
              <circle
                cx="130"
                cy="130"
                r={radius}
                fill="none"
                stroke={isFocus ? "#e45063" : "#7ecad6"}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeOffset}
                className="transition-all duration-700 ease-linear"
                style={{
                  filter: isFocus
                    ? "drop-shadow(0 0 12px rgba(228, 80, 99, 0.5))"
                    : "drop-shadow(0 0 12px rgba(126, 202, 214, 0.45))",
                }}
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9e9687]">
                {activePomodoro
                  ? isFocus
                    ? "Focusing"
                    : "On Break"
                  : "Ready"}
              </span>
              <span className="mt-1 font-mono text-5xl font-semibold tracking-tight text-[#ece6d8]">
                {formatClock(displaySeconds)}
              </span>
              {boundQuest && (
                <span className="mt-2 max-w-[175px] truncate rounded border border-[#dcd0b8]/15 bg-[#0b0d13]/80 px-2 py-0.5 text-[11px] text-[#f2cb79]">
                  {boundQuest.title}
                </span>
              )}
            </div>
          </div>

          {/* Duration Quick Presets when Idle */}
          {!activePomodoro && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
              {(isFocus ? [1, 15, 25, 45, 60] : [5, 10, 15, 20]).map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onChangeCustomMinutes(mins)}
                  className={`rounded border px-2.5 py-1 font-mono text-xs transition ${
                    customMinutes === mins
                      ? "border-[#d9a648]/60 bg-[#d9a648]/15 text-[#f2cb79]"
                      : "border-[#dcd0b8]/12 bg-[#0b0d13] text-[#9e9687] hover:text-[#ece6d8]"
                  }`}
                >
                  {mins}m
                </button>
              ))}
              <label className="ml-1 inline-flex items-center gap-1 rounded border border-[#dcd0b8]/15 bg-[#0b0d13] px-2 py-0.5 font-mono text-xs text-[#9e9687]">
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={customMinutes}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (!Number.isNaN(val)) {
                      onChangeCustomMinutes(Math.min(180, Math.max(1, Math.round(val))));
                    }
                  }}
                  aria-label="Custom minutes"
                  className="w-10 bg-transparent text-center text-[#ece6d8] focus:outline-none"
                />
                <span>m</span>
              </label>
            </div>
          )}

          {/* Action Buttons */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {!activePomodoro ? (
              <button
                type="button"
                disabled={busy}
                onClick={onStart}
                className="inline-flex items-center gap-2 rounded border border-[#e45063]/70 bg-[#c9384a] px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#ece6d8] shadow-[0_0_24px_-6px_rgba(201,56,74,0.75)] transition hover:bg-[#d94457] disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                Start {isFocus ? "Focus" : "Break"}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onComplete}
                  className="inline-flex items-center gap-2 rounded border border-[#4da87b]/65 bg-[#4da87b]/25 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#82d9ad] transition hover:bg-[#4da87b]/35 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {remainingSeconds === 0
                    ? "Claim Yield"
                    : `Finish & Claim (${elapsedMinutes}m)`}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onCancel}
                  className="inline-flex items-center gap-1.5 rounded border border-[#dcd0b8]/20 px-4 py-2.5 text-xs uppercase tracking-wider text-[#9e9687] transition hover:border-[#c9384a]/50 hover:text-[#e45063] disabled:opacity-50"
                >
                  <PauseCircle className="h-4 w-4" />
                  End Early
                </button>
              </>
            )}
          </div>
          {activePomodoro && remainingSeconds > 0 && (
            <p className="mt-2.5 text-center font-mono text-[11px] text-[#9e9687]">
              {elapsedMinutes === 0
                ? "< 1m elapsed — Finish & Claim yields 0 rewards until 1m passes."
                : `Pro-rated to ${elapsedMinutes}m / ${effectiveDuration}m if claimed early.`}
            </p>
          )}
        </div>

        {/* Right Side: Quest Binding, Projected Yield, & Silk Arts */}
        <div className="space-y-4 lg:col-span-5">
          <div className="silk-card rounded-md p-5">
            <CardCornerFlourishes />
            <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[#ece6d8]">
              Bind to Active Wish
            </h2>
            <p className="mt-1 text-xs text-[#9e9687]">
              Channel focus into a specific Wish. Boss Trials take HP damage and cycle with bonus loot at 0 HP.
            </p>

            <select
              value={activePomodoro?.quest_id ?? boundQuestId}
              disabled={Boolean(activePomodoro)}
              onChange={(e) => onChangeBoundQuest(e.target.value)}
              className="mt-3 w-full rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-3 py-2 text-xs text-[#ece6d8] focus:border-[#c9384a] focus:outline-none disabled:opacity-60"
            >
              <option value="">Free Focus (No Bound Wish)</option>
              {activeQuests.map((q) => (
                <option key={q.id} value={q.id}>
                  {formatQuestOptionLabel(q)}
                </option>
              ))}
            </select>

            {boundQuest && boundQuest.quest_type === "boss" && (
              <div className="mt-3 rounded border border-[#d9a648]/30 bg-[#0b0d13]/85 p-3">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="flex min-w-0 items-center gap-1.5 font-medium text-[#f2cb79]">
                    <Swords className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{boundQuest.title}</span>
                    {getQuestAffiliation(boundQuest) && (
                      <span className="shrink-0 rounded border border-[#d9a648]/30 bg-[#d9a648]/10 px-1.5 py-0.2 font-mono text-[10px] text-[#f2cb79]/90">
                        {getQuestAffiliation(boundQuest)}
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-[#ece6d8]">
                    {boundQuest.game_data?.boss_hp ?? 0} /{" "}
                    {boundQuest.game_data?.boss_max_hp ?? 100} HP
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-black/70">
                  <div
                    className="h-full bg-gradient-to-r from-[#c9384a] to-[#d9a648]"
                    style={{
                      width: `${
                        ((Number(boundQuest.game_data?.boss_hp ?? 0) /
                          Math.max(1, Number(boundQuest.game_data?.boss_max_hp ?? 100))) *
                          100)
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Projected Yield */}
          <div className="silk-card rounded-md p-5">
            <CardCornerFlourishes />
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[#ece6d8]">
                Projected Yield
              </h2>
              {previewYield.willBreakBossCycle && (
                <span className="rounded border border-[#d9a648]/50 bg-[#d9a648]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#f2cb79]">
                  {previewYield.bossCyclesBroken > 1
                    ? `+${previewYield.bossCyclesBroken}× Cycle Break`
                    : "+Cycle Break Bonus"}
                </span>
              )}
            </div>
            <FiligreeDivider className="my-3" />
            <div
              className={`grid gap-2.5 text-xs ${
                previewYield.bossDamage > 0 || (boundQuest && isFocus)
                  ? "grid-cols-2"
                  : "grid-cols-3"
              }`}
            >
              <div className="rounded border border-[#dcd0b8]/12 bg-[#0b0d13]/75 p-2.5">
                <div className="text-[10px] uppercase text-[#9e9687]">Experience</div>
                <div className="mt-0.5 flex items-center gap-1 font-mono text-sm font-semibold text-[#7ecad6]">
                  <Sparkles className="h-3.5 w-3.5" />+{previewYield.xp} XP
                </div>
              </div>
              <div className="rounded border border-[#dcd0b8]/12 bg-[#0b0d13]/75 p-2.5">
                <div className="text-[10px] uppercase text-[#9e9687]">Rosaries</div>
                <div className="mt-0.5 flex items-center gap-1 font-mono text-sm font-semibold text-[#d9a648]">
                  <RosaryIcon className="h-3.5 w-3.5" />+{previewYield.rosaries}
                </div>
              </div>
              <div className="rounded border border-[#dcd0b8]/12 bg-[#0b0d13]/75 p-2.5">
                <div className="text-[10px] uppercase text-[#9e9687]">Silk</div>
                <div className="mt-0.5 flex items-baseline gap-1.5 font-mono text-sm font-semibold text-[#ece6d8]">
                  <span className="inline-flex items-center gap-1">
                    <Flame className="h-3.5 w-3.5 text-[#e45063]" />+{previewYield.silk}
                  </span>
                  <span className="text-[10px] font-normal text-[#9e9687]">
                    → {Math.min(stats.max_silk, stats.silk + previewYield.silk)}/{stats.max_silk}
                  </span>
                </div>
              </div>
              {previewYield.bossDamage > 0 ? (
                <div className="rounded border border-[#dcd0b8]/12 bg-[#0b0d13]/75 p-2.5">
                  <div className="text-[10px] uppercase text-[#9e9687]">Boss Strike</div>
                  <div className="mt-0.5 flex items-center gap-1 font-mono text-sm font-semibold text-[#f2cb79]">
                    <Swords className="h-3.5 w-3.5" />-{previewYield.bossDamage} HP
                  </div>
                </div>
              ) : (
                boundQuest &&
                isFocus && (
                  <div className="rounded border border-[#dcd0b8]/12 bg-[#0b0d13]/75 p-2.5">
                    <div className="text-[10px] uppercase text-[#9e9687]">Work Log</div>
                    <div className="mt-0.5 flex items-center gap-1 font-mono text-sm font-semibold text-[#a6dee7]">
                      +{effectiveDuration}m
                    </div>
                  </div>
                )
              )}
            </div>
            {previewYield.appliedBuffs.length > 0 && (
              <p className="mt-2.5 font-mono text-[10px] text-[#7ecad6]">
                Boosted by: {previewYield.appliedBuffs.join(", ")}
              </p>
            )}
          </div>

          {/* Silk Arts Panel */}
          <div className="silk-card rounded-md p-5">
            <CardCornerFlourishes />
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[#ece6d8]">
                Silk Arts
              </h2>
              <span className="font-mono text-xs text-[#ece6d8]">
                {stats.silk} / {stats.max_silk} Silk
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/70">
              <div
                className="h-full bg-[#ece6d8] transition-all duration-500"
                style={{ width: `${silkPct}%` }}
              />
            </div>

            {inventory.buffs.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {inventory.buffs.map((b) => (
                  <span
                    key={b.id}
                    className="rounded border border-[#7ecad6]/40 bg-[#7ecad6]/10 px-2 py-0.5 font-mono text-[10px] text-[#a6dee7]"
                  >
                    {b.label} ({b.remaining_uses} left)
                  </span>
                ))}
              </div>
            )}

            <div className="mt-3 space-y-2">
              {SILK_ABILITIES.map((ability) => {
                const isBind = ability.id === "bind_heal";
                const isRend = ability.id === "boss_rend";
                const hpFull = stats.hp >= stats.max_hp;
                const noBoss = isRend && !targetBossForRend;
                const lacksSilk = stats.silk < ability.cost_silk;
                const disabled =
                  busy || lacksSilk || (isBind && hpFull) || noBoss;

                const Icon = isBind
                  ? Heart
                  : isRend
                    ? Swords
                    : Zap;

                return (
                  <div
                    key={ability.id}
                    className="flex flex-col gap-2 rounded border border-[#dcd0b8]/12 bg-[#0b0d13]/80 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#ece6d8]">
                          <Icon className="h-3.5 w-3.5 shrink-0 text-[#7ecad6]" />
                          <span>{ability.title}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#9e9687]">
                          {ability.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          void onCastSilkAbility(
                            ability.id,
                            isRend ? targetBossForRend?.id ?? null : null
                          )
                        }
                        className={`shrink-0 rounded border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition ${
                          !disabled
                            ? "border-[#ece6d8]/55 bg-[#ece6d8]/15 text-[#ece6d8] hover:bg-[#ece6d8]/25"
                            : "cursor-not-allowed border-[#dcd0b8]/10 bg-white/5 text-[#656058]"
                        }`}
                      >
                        {ability.cost_silk} Silk
                      </button>
                    </div>

                    {isRend && activeBosses.length > 0 && boundQuest?.quest_type !== "boss" && (
                      <select
                        value={targetBossForRend?.id ?? ""}
                        onChange={(e) => setRendBossId(e.target.value)}
                        className="w-full rounded border border-[#dcd0b8]/15 bg-[#11131a] px-2 py-1 text-[11px] text-[#9e9687] focus:border-[#d9a648] focus:outline-none"
                      >
                        {activeBosses.map((b) => (
                          <option key={b.id} value={b.id}>
                            Target: {formatQuestOptionLabel(b, { includeType: false })} (
                            {b.game_data?.boss_hp ?? 0}/
                            {b.game_data?.boss_max_hp ?? 100} HP)
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
