import type { QuestRecurrence, RecurrenceFrequency } from "@/lib/types";

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function createDefaultRecurrence(timezone?: string): QuestRecurrence {
  let detectedTz = timezone;
  let offset = 0;
  try {
    if (!detectedTz && typeof Intl !== "undefined") {
      detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    }
    offset = new Date().getTimezoneOffset();
  } catch {
    detectedTz = "UTC";
  }

  return {
    enabled: true,
    frequency: "daily",
    interval: 1,
    days_of_week: [1, 2, 3, 4, 5],
    day_of_month: new Date().getDate(),
    reset_time: "04:00",
    timezone: detectedTz || "UTC",
    tz_offset_minutes: offset,
  };
}

function parseResetTime(raw?: string | null): { hour: number; minute: number; normalized: string } {
  const match = typeof raw === "string" ? raw.trim().match(/^(\d{1,2}):(\d{2})$/) : null;
  if (!match) {
    return { hour: 4, minute: 0, normalized: "04:00" };
  }
  const hour = Math.min(23, Math.max(0, Number(match[1])));
  const minute = Math.min(59, Math.max(0, Number(match[2])));
  return {
    hour,
    minute,
    normalized: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
  };
}

function isValidTimeZone(tz?: string | null): tz is string {
  if (!tz || typeof tz !== "string") return false;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function normalizeRecurrence(
  raw?: Partial<QuestRecurrence> | null
): QuestRecurrence {
  const freq: RecurrenceFrequency =
    raw?.frequency === "weekly" || raw?.frequency === "monthly"
      ? raw.frequency
      : "daily";

  const interval = Math.min(365, Math.max(1, Math.round(Number(raw?.interval ?? 1) || 1)));
  const time = parseResetTime(raw?.reset_time);

  const days = Array.isArray(raw?.days_of_week)
    ? Array.from(
        new Set(
          raw.days_of_week
            .map((d) => Math.round(Number(d)))
            .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        )
      ).sort((a, b) => a - b)
    : [];

  const dayOfMonth = Math.min(
    31,
    Math.max(1, Math.round(Number(raw?.day_of_month ?? 1) || 1))
  );

  const timezone = isValidTimeZone(raw?.timezone) ? raw.timezone : undefined;
  const tzOffset =
    typeof raw?.tz_offset_minutes === "number" && Number.isFinite(raw.tz_offset_minutes)
      ? Math.round(raw.tz_offset_minutes)
      : undefined;

  return {
    enabled: raw?.enabled !== false,
    frequency: freq,
    interval,
    ...(freq === "weekly"
      ? { days_of_week: days.length > 0 ? days : [1, 2, 3, 4, 5] }
      : days.length > 0
        ? { days_of_week: days }
        : {}),
    ...(freq === "monthly" ? { day_of_month: dayOfMonth } : {}),
    reset_time: time.normalized,
    ...(timezone ? { timezone } : {}),
    ...(tzOffset !== undefined ? { tz_offset_minutes: tzOffset } : {}),
  };
}

interface LocalDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
}

function getLocalParts(
  utcMs: number,
  timezone?: string,
  tzOffsetMinutes?: number
): LocalDateParts {
  if (isValidTimeZone(timezone)) {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    });
    const parts = formatter.formatToParts(new Date(utcMs));
    const lookup: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== "literal") lookup[p.type] = p.value;
    }
    const hourRaw = Number(lookup.hour);
    return {
      year: Number(lookup.year),
      month: Number(lookup.month),
      day: Number(lookup.day),
      hour: hourRaw === 24 ? 0 : hourRaw,
      minute: Number(lookup.minute),
      weekday: WEEKDAY_MAP[lookup.weekday] ?? new Date(utcMs).getUTCDay(),
    };
  }

  // Fallback using fixed tz_offset_minutes (same convention as Date.getTimezoneOffset: UTC - local)
  const offsetMs = (tzOffsetMinutes ?? 0) * 60_000;
  const shifted = new Date(utcMs - offsetMs);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    weekday: shifted.getUTCDay(),
  };
}

function localPartsToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timezone?: string,
  tzOffsetMinutes?: number
): number {
  const desiredWallMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  if (!isValidTimeZone(timezone)) {
    const offsetMs = (tzOffsetMinutes ?? 0) * 60_000;
    return desiredWallMs + offsetMs;
  }

  let guess = desiredWallMs;
  for (let i = 0; i < 3; i++) {
    const actual = getLocalParts(guess, timezone, tzOffsetMinutes);
    const actualWallMs = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      0,
      0
    );
    const diff = desiredWallMs - actualWallMs;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

function addCalendarDays(
  year: number,
  month: number,
  day: number,
  deltaDays: number
): { year: number; month: number; day: number; weekday: number } {
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
  };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function computeNextRecurrenceAt(
  completedAtIso: string,
  rawRecurrence: QuestRecurrence
): string | null {
  const rec = normalizeRecurrence(rawRecurrence);
  if (!rec.enabled) return null;

  const completedMs = Date.parse(completedAtIso);
  if (Number.isNaN(completedMs)) return null;

  const { hour: rHour, minute: rMin } = parseResetTime(rec.reset_time);
  const completedLocal = getLocalParts(
    completedMs,
    rec.timezone,
    rec.tz_offset_minutes
  );
  const sameDayResetMs = localPartsToUtcMs(
    completedLocal.year,
    completedLocal.month,
    completedLocal.day,
    rHour,
    rMin,
    rec.timezone,
    rec.tz_offset_minutes
  );

  // If completed before today's reset time, we're still finishing yesterday's cycle.
  const completedBeforeTodayReset = completedMs < sameDayResetMs;

  if (rec.frequency === "daily") {
    const anchorOffset = completedBeforeTodayReset ? -1 : 0;
    let targetOffset = anchorOffset + rec.interval;
    let candidate = addCalendarDays(
      completedLocal.year,
      completedLocal.month,
      completedLocal.day,
      targetOffset
    );
    let candidateMs = localPartsToUtcMs(
      candidate.year,
      candidate.month,
      candidate.day,
      rHour,
      rMin,
      rec.timezone,
      rec.tz_offset_minutes
    );
    while (candidateMs <= completedMs) {
      targetOffset += rec.interval;
      candidate = addCalendarDays(
        completedLocal.year,
        completedLocal.month,
        completedLocal.day,
        targetOffset
      );
      candidateMs = localPartsToUtcMs(
        candidate.year,
        candidate.month,
        candidate.day,
        rHour,
        rMin,
        rec.timezone,
        rec.tz_offset_minutes
      );
    }
    return new Date(candidateMs).toISOString();
  }

  if (rec.frequency === "weekly") {
    const allowedDays = new Set(
      rec.days_of_week && rec.days_of_week.length > 0
        ? rec.days_of_week
        : [completedLocal.weekday]
    );

    const anchorDay = addCalendarDays(
      completedLocal.year,
      completedLocal.month,
      completedLocal.day,
      completedBeforeTodayReset ? -1 : 0
    );
    // Sunday-aligned week start epoch day
    const anchorEpochDay = Math.floor(
      Date.UTC(anchorDay.year, anchorDay.month - 1, anchorDay.day) / 86_400_000
    );
    const anchorWeekStartDay = anchorEpochDay - anchorDay.weekday;

    for (let offset = 0; offset <= 366 * 2; offset++) {
      const candidate = addCalendarDays(
        completedLocal.year,
        completedLocal.month,
        completedLocal.day,
        offset
      );
      if (!allowedDays.has(candidate.weekday)) continue;

      if (rec.interval > 1) {
        const candidateEpochDay = Math.floor(
          Date.UTC(candidate.year, candidate.month - 1, candidate.day) / 86_400_000
        );
        const candidateWeekStartDay = candidateEpochDay - candidate.weekday;
        const weeksDiff = Math.round((candidateWeekStartDay - anchorWeekStartDay) / 7);
        if (weeksDiff < 0 || weeksDiff % rec.interval !== 0) continue;
      }

      const candidateMs = localPartsToUtcMs(
        candidate.year,
        candidate.month,
        candidate.day,
        rHour,
        rMin,
        rec.timezone,
        rec.tz_offset_minutes
      );
      if (candidateMs > completedMs) {
        return new Date(candidateMs).toISOString();
      }
    }
    return null;
  }

  // Monthly
  const targetDay = rec.day_of_month ?? completedLocal.day;
  const currentMonthClampedDay = Math.min(
    targetDay,
    daysInMonth(completedLocal.year, completedLocal.month)
  );
  const thisMonthResetMs = localPartsToUtcMs(
    completedLocal.year,
    completedLocal.month,
    currentMonthClampedDay,
    rHour,
    rMin,
    rec.timezone,
    rec.tz_offset_minutes
  );

  let monthStep = completedMs < thisMonthResetMs ? 0 : rec.interval;
  for (let guard = 0; guard < 24; guard++) {
    const totalMonths =
      completedLocal.year * 12 + (completedLocal.month - 1) + monthStep;
    const year = Math.floor(totalMonths / 12);
    const month = (totalMonths % 12) + 1;
    const day = Math.min(targetDay, daysInMonth(year, month));
    const candidateMs = localPartsToUtcMs(
      year,
      month,
      day,
      rHour,
      rMin,
      rec.timezone,
      rec.tz_offset_minutes
    );
    if (candidateMs > completedMs) {
      return new Date(candidateMs).toISOString();
    }
    monthStep += rec.interval;
  }
  return null;
}

export function advanceRecurringDueAt(
  oldDueAt: string | null | undefined,
  resetAtIso: string,
  rawRecurrence?: QuestRecurrence | null
): string | null {
  if (!oldDueAt) return null;
  const oldMs = Date.parse(oldDueAt);
  const resetMs = Date.parse(resetAtIso);
  if (Number.isNaN(oldMs) || Number.isNaN(resetMs)) return oldDueAt;

  const rec = normalizeRecurrence(rawRecurrence);
  const oldLocal = getLocalParts(oldMs, rec.timezone, rec.tz_offset_minutes);
  const resetLocal = getLocalParts(resetMs, rec.timezone, rec.tz_offset_minutes);

  let nextDueMs = localPartsToUtcMs(
    resetLocal.year,
    resetLocal.month,
    resetLocal.day,
    oldLocal.hour,
    oldLocal.minute,
    rec.timezone,
    rec.tz_offset_minutes
  );

  // If the due time-of-day is earlier than the reset time-of-day, shift by +1 day
  // so the reactivated task is not immediately overdue when it spawns.
  if (nextDueMs < resetMs) {
    const nextDay = addCalendarDays(
      resetLocal.year,
      resetLocal.month,
      resetLocal.day,
      1
    );
    nextDueMs = localPartsToUtcMs(
      nextDay.year,
      nextDay.month,
      nextDay.day,
      oldLocal.hour,
      oldLocal.minute,
      rec.timezone,
      rec.tz_offset_minutes
    );
  }

  return new Date(nextDueMs).toISOString();
}

export function formatRecurrenceSummary(
  recurrence?: QuestRecurrence | null,
  compact = false
): string {
  if (!recurrence) {
    return compact ? "Every day" : "Every day at 00:00 UTC";
  }
  const rec = normalizeRecurrence(recurrence);
  if (!rec.enabled) {
    return compact ? "One-time" : "One-time (auto-repeat paused)";
  }

  const timeLabel = rec.reset_time;
  if (rec.frequency === "daily") {
    const freqText =
      rec.interval === 1 ? "Every day" : `Every ${rec.interval} days`;
    return compact ? freqText : `${freqText} at ${timeLabel}`;
  }

  if (rec.frequency === "weekly") {
    const days = (rec.days_of_week ?? [])
      .map((d) => WEEKDAY_SHORT[d])
      .filter(Boolean);
    const daysText =
      days.length === 7
        ? "Every day"
        : days.length === 5 &&
            rec.days_of_week?.join(",") === "1,2,3,4,5"
          ? "Weekdays"
          : days.length === 2 && rec.days_of_week?.join(",") === "0,6"
            ? "Weekends"
            : days.join(", ");
    const prefix = rec.interval === 1 ? "" : `Every ${rec.interval}w · `;
    return compact
      ? `${prefix}${daysText}`
      : `${prefix}${daysText} at ${timeLabel}`;
  }

  const dom = rec.day_of_month ?? 1;
  const prefix = rec.interval === 1 ? "Monthly" : `Every ${rec.interval} mo`;
  return compact
    ? `${prefix} (Day ${dom})`
    : `${prefix} on Day ${dom} at ${timeLabel}`;
}
