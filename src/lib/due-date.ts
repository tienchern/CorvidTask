function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toLocalDateString(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseLocalDateString(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d;
}

export function isDateOnlyDueAt(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return d.getHours() === 23 && d.getMinutes() === 59 && d.getSeconds() === 59;
}

export function parseDueDateParts(iso: string | null | undefined): {
  date: string;
  time: string;
  hasTime: boolean;
} {
  if (!iso) return { date: "", time: "", hasTime: false };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: "", time: "", hasTime: false };

  const date = toLocalDateString(d);
  if (d.getHours() === 23 && d.getMinutes() === 59 && d.getSeconds() === 59) {
    return { date, time: "", hasTime: false };
  }

  return {
    date,
    time: `${pad2(d.getHours())}:${pad2(d.getMinutes())}`,
    hasTime: true,
  };
}

/**
 * Combines a local YYYY-MM-DD date string and an optional HH:MM time string
 * into an ISO UTC timestamp. Date-only values use 23:59:59.000 local time so
 * they stay distinct from an explicit 23:59 (:00) time choice and don't go
 * overdue before the end of the selected day.
 */
export function combineDueDateParts(
  dateStr: string,
  timeStr: string
): string | null {
  if (!dateStr) return null;
  const base = parseLocalDateString(dateStr);
  if (!base) return null;

  const trimmedTime = timeStr.trim();
  if (!trimmedTime) {
    return new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate(),
      23,
      59,
      59,
      0
    ).toISOString();
  }

  const timeMatch = /^(\d{2}):(\d{2})$/.exec(trimmedTime);
  if (!timeMatch) {
    return new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate(),
      23,
      59,
      59,
      0
    ).toISOString();
  }

  const hours = Number(timeMatch[1]);
  const minutes = Number(timeMatch[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;

  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    hours,
    minutes,
    0,
    0
  ).toISOString();
}

export function formatDueDateLabel(dateStr: string, timeStr: string): string {
  const base = parseLocalDateString(dateStr);
  if (!base) return "";

  const dateLabel = base.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const trimmedTime = timeStr.trim();
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(trimmedTime);
  if (!timeMatch) return dateLabel;

  const hours = Number(timeMatch[1]);
  const minutes = Number(timeMatch[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return dateLabel;

  const withTime = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    hours,
    minutes,
    0,
    0
  );
  const timeLabel = withTime.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  return `${dateLabel} · ${timeLabel}`;
}

export function formatDueDateDisplay(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  if (isDateOnlyDueAt(iso)) {
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export interface CalendarGridDay {
  dateStr: string;
  day: number;
  inMonth: boolean;
}

export function getCalendarGridDays(
  year: number,
  monthIndex: number
): CalendarGridDay[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startDayOfWeek = firstOfMonth.getDay(); // 0 (Sun) - 6 (Sat)
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((startDayOfWeek + daysInMonth) / 7) * 7;

  const cells: CalendarGridDay[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    const d = new Date(year, monthIndex, 1 - startDayOfWeek + i);
    cells.push({
      dateStr: toLocalDateString(d),
      day: d.getDate(),
      inMonth: d.getMonth() === monthIndex && d.getFullYear() === year,
    });
  }
  return cells;
}
