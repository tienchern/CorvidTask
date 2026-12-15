import { describe, expect, it } from "vitest";
import { applyEngineTick, collectDueRecurringQuests, hydratePlayerState } from "@/lib/game/mechanics";
import {
  advanceRecurringDueAt,
  computeNextRecurrenceAt,
  formatRecurrenceSummary,
} from "@/lib/game/recurrence";
import type { QuestRecord } from "@/lib/types";

function makeDailyQuest(overrides?: Partial<QuestRecord>): QuestRecord {
  return {
    id: "daily-rec-1",
    source: "native",
    notion_page_id: null,
    notion_source_id: null,
    title: "Daily Practice",
    description: null,
    status: "completed",
    due_at: null,
    tags: [],
    quest_type: "daily",
    game_data: { difficulty: 1 },
    notion_last_edited_at: null,
    completed_at: "2026-12-13T18:00:00.000Z",
    created_at: "2026-12-01T10:00:00.000Z",
    updated_at: "2026-12-13T18:00:00.000Z",
    ...overrides,
  };
}

describe("recurring daily quests", () => {
  it("computes daily interval recurrences respecting local reset time", () => {
    // 10:00 AM PST on Sun Dec 13 = 18:00 UTC -> next reset at 04:00 AM PST on Dec 15 (+2 days)
    const nextIso = computeNextRecurrenceAt("2026-12-13T18:00:00.000Z", {
      enabled: true,
      frequency: "daily",
      interval: 2,
      reset_time: "04:00",
      timezone: "America/Los_Angeles",
    });
    expect(nextIso).toBe("2026-12-15T12:00:00.000Z");

    // Completed at 02:00 AM PST on Dec 13 (before 04:00 AM reset) with interval 1 -> resets same morning at 04:00 AM PST
    const sameMorning = computeNextRecurrenceAt("2026-12-13T10:00:00.000Z", {
      enabled: true,
      frequency: "daily",
      interval: 1,
      reset_time: "04:00",
      timezone: "America/Los_Angeles",
    });
    expect(sameMorning).toBe("2026-12-13T12:00:00.000Z");
  });

  it("computes weekly specific weekday recurrences", () => {
    // Completed Mon Dec 14 at 09:00 UTC; Mon/Wed/Fri at 08:00 UTC -> Wed Dec 16 at 08:00 UTC
    const nextWed = computeNextRecurrenceAt("2026-12-14T09:00:00.000Z", {
      enabled: true,
      frequency: "weekly",
      interval: 1,
      days_of_week: [1, 3, 5],
      reset_time: "08:00",
      timezone: "UTC",
    });
    expect(nextWed).toBe("2026-12-16T08:00:00.000Z");
  });

  it("computes monthly recurrences clamping short months", () => {
    // Jan 31 completed after reset -> Feb 28 (2026 non-leap year)
    const nextFeb = computeNextRecurrenceAt("2026-01-31T15:00:00.000Z", {
      enabled: true,
      frequency: "monthly",
      interval: 1,
      day_of_month: 31,
      reset_time: "06:00",
      timezone: "UTC",
    });
    expect(nextFeb).toBe("2026-02-28T06:00:00.000Z");
  });

  it("resets custom recurring dailies inside same UTC day once reset time passes and advances due_at", () => {
    const base = hydratePlayerState(null);
    base.stats.last_daily_reset_date = "2026-12-13";

    const quest = makeDailyQuest({
      due_at: "2026-12-13T23:59:00.000Z",
      completed_at: "2026-12-13T01:00:00.000Z",
      game_data: {
        difficulty: 2,
        overdue_penalized_at: "2026-12-13T00:30:00.000Z",
        recurrence: {
          enabled: true,
          frequency: "daily",
          interval: 1,
          reset_time: "08:00",
          timezone: "UTC",
        },
        next_recurrence_at: "2026-12-13T08:00:00.000Z",
      },
    });

    const beforeTick = applyEngineTick(base, [quest], "2026-12-13T07:59:00.000Z");
    expect(beforeTick.summary.dailies_reset).toBe(0);

    const afterTick = applyEngineTick(base, [quest], "2026-12-13T08:05:00.000Z");
    expect(afterTick.summary.dailies_reset).toBe(1);
    expect(afterTick.dailyQuestResetUpdates[0].due_at).toBe("2026-12-13T23:59:00.000Z");
    expect(afterTick.dailyQuestResetUpdates[0].game_data.next_recurrence_at).toBeNull();
    expect(afterTick.dailyQuestResetUpdates[0].game_data.overdue_penalized_at).toBeNull();

    // Paused recurrence never resets
    const paused = makeDailyQuest({
      game_data: {
        recurrence: {
          enabled: false,
          frequency: "daily",
          interval: 1,
          reset_time: "08:00",
          timezone: "UTC",
        },
      },
    });
    expect(collectDueRecurringQuests([paused], "2026-12-20T12:00:00.000Z")).toHaveLength(0);
  });

  it("advances due_at to next day if due time is earlier than reset time and formats summaries", () => {
    const shiftedDue = advanceRecurringDueAt(
      "2026-12-13T06:00:00.000Z",
      "2026-12-14T08:00:00.000Z",
      { enabled: true, frequency: "daily", interval: 1, reset_time: "08:00", timezone: "UTC" }
    );
    expect(shiftedDue).toBe("2026-12-15T06:00:00.000Z");

    expect(
      formatRecurrenceSummary({
        enabled: true,
        frequency: "weekly",
        interval: 1,
        days_of_week: [1, 3, 5],
        reset_time: "04:00",
      })
    ).toBe("Mon, Wed, Fri at 04:00");
  });

  it("resets checklist item done flags when a recurring daily quest reactivates", () => {
    const dailyWithChecklist = makeDailyQuest({
      completed_at: "2026-12-13T01:00:00.000Z",
      game_data: {
        difficulty: 1,
        checklist: [
          { id: "c1", text: "Warmup", done: true },
          { id: "c2", text: "Main set", done: true },
        ],
        recurrence: {
          enabled: true,
          frequency: "daily",
          interval: 1,
          reset_time: "08:00",
          timezone: "UTC",
        },
        next_recurrence_at: "2026-12-13T08:00:00.000Z",
      },
    });

    const resets = collectDueRecurringQuests(
      [dailyWithChecklist],
      "2026-12-13T09:00:00.000Z"
    );
    expect(resets).toHaveLength(1);
    expect(resets[0].game_data.checklist).toEqual([
      { id: "c1", text: "Warmup", done: false },
      { id: "c2", text: "Main set", done: false },
    ]);
  });
});
