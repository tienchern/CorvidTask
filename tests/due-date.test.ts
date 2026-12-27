import { describe, expect, it } from "vitest";
import {
  combineDueDateParts,
  formatDueDateDisplay,
  formatDueDateLabel,
  getCalendarGridDays,
  isDateOnlyDueAt,
  parseDueDateParts,
} from "@/lib/due-date";

describe("due-date helpers", () => {
  it("round-trips a date-only value without marking a time", () => {
    const iso = combineDueDateParts("2026-12-30", "");
    expect(iso).not.toBeNull();
    expect(isDateOnlyDueAt(iso)).toBe(true);

    const parsed = parseDueDateParts(iso);
    expect(parsed).toEqual({
      date: "2026-12-30",
      time: "",
      hasTime: false,
    });
  });

  it("sets date-only values to local end-of-day (23:59:59)", () => {
    const iso = combineDueDateParts("2026-12-30", "");
    const d = new Date(iso!);
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(11);
    expect(d.getDate()).toBe(30);
    expect(d.getHours()).toBe(23);
    expect(d.getMinutes()).toBe(59);
    expect(d.getSeconds()).toBe(59);
  });

  it("round-trips an explicit timed value including 23:59", () => {
    const afternoon = combineDueDateParts("2026-12-30", "14:30");
    expect(isDateOnlyDueAt(afternoon)).toBe(false);
    expect(parseDueDateParts(afternoon)).toEqual({
      date: "2026-12-30",
      time: "14:30",
      hasTime: true,
    });

    const lateNight = combineDueDateParts("2026-12-30", "23:59");
    expect(isDateOnlyDueAt(lateNight)).toBe(false);
    expect(parseDueDateParts(lateNight)).toEqual({
      date: "2026-12-30",
      time: "23:59",
      hasTime: true,
    });
  });

  it("returns null or empty parts for missing or invalid input", () => {
    expect(combineDueDateParts("", "")).toBeNull();
    expect(combineDueDateParts("", "10:00")).toBeNull();
    expect(combineDueDateParts("2026-02-31", "")).toBeNull();
    expect(combineDueDateParts("2026-12-30", "25:00")).toBeNull();
    expect(parseDueDateParts(null)).toEqual({
      date: "",
      time: "",
      hasTime: false,
    });
  });

  it("formats date-only labels without a time and timed labels with a separator", () => {
    const dateOnlyLabel = formatDueDateLabel("2026-12-30", "");
    expect(dateOnlyLabel).not.toContain("·");
    expect(dateOnlyLabel).toContain("2026");

    const timedLabel = formatDueDateLabel("2026-12-30", "14:30");
    expect(timedLabel).toContain("·");

    const dateOnlyIso = combineDueDateParts("2026-12-30", "");
    expect(formatDueDateDisplay(dateOnlyIso)).not.toMatch(/11:59|23:59/);
  });

  it("builds complete Sunday-to-Saturday calendar weeks", () => {
    // December 2026 starts on Tuesday (index 2) and has 31 days -> 35 cells (5 rows)
    const dec = getCalendarGridDays(2026, 11);
    expect(dec.length).toBe(35);
    expect(dec[0]).toEqual({ dateStr: "2026-11-29", day: 29, inMonth: false });
    expect(dec[2]).toEqual({ dateStr: "2026-12-01", day: 1, inMonth: true });
    expect(dec[32]).toEqual({ dateStr: "2026-12-31", day: 31, inMonth: true });
    expect(dec[34]).toEqual({ dateStr: "2027-01-02", day: 2, inMonth: false });
    expect(dec.filter((c) => c.inMonth).length).toBe(31);
  });
});
