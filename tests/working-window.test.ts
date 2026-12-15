import { describe, expect, it } from "vitest";
import {
  buildNewNotionInsertGameData,
  mergeNotionGameDataForExisting,
} from "@/lib/server/quest-service";
import {
  formatStartsInBadge,
  getDefaultLeadDays,
  getEffectiveStartAt,
  isQuestInWorkingWindow,
} from "@/lib/working-window";
import type { QuestRecord } from "@/lib/types";

function makeQuest(overrides: Partial<QuestRecord> = {}): QuestRecord {
  return {
    id: "q-ww-1",
    source: "native",
    notion_page_id: null,
    notion_source_id: null,
    title: "Test Working Quest",
    description: null,
    status: "active",
    due_at: "2026-12-25T12:00:00.000Z",
    tags: [],
    quest_type: "main",
    game_data: { difficulty: 2 },
    notion_last_edited_at: null,
    completed_at: null,
    created_at: "2026-12-01T10:00:00.000Z",
    updated_at: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

describe("Dynamic Working Period", () => {
  it("computes default lead days based on quest_type and difficulty", () => {
    expect(getDefaultLeadDays("side", 5)).toBe(3);
    expect(getDefaultLeadDays("main", 1)).toBe(4);
    expect(getDefaultLeadDays("main", 2)).toBe(4);
    expect(getDefaultLeadDays("main", 3)).toBe(7);
    expect(getDefaultLeadDays("main", 4)).toBe(14);
    expect(getDefaultLeadDays("main", 5)).toBe(14);
    expect(getDefaultLeadDays("boss", 2)).toBe(14);
    expect(getDefaultLeadDays("boss", 3)).toBe(15);
    expect(getDefaultLeadDays("boss", 5)).toBe(25);
  });

  it("computes getEffectiveStartAt honoring explicit start_at, then lead_days, then automatic defaults", () => {
    const withStartAt = makeQuest({
      due_at: "2026-12-25T12:00:00.000Z",
      game_data: {
        difficulty: 2,
        lead_days: 10,
        start_at: "2026-12-10T08:00:00.000Z",
      },
    });
    expect(getEffectiveStartAt(withStartAt)).toBe("2026-12-10T08:00:00.000Z");

    const withLeadDays = makeQuest({
      due_at: "2026-12-25T12:00:00.000Z",
      game_data: { difficulty: 2, lead_days: 10 },
    });
    expect(getEffectiveStartAt(withLeadDays)).toBe("2026-12-15T12:00:00.000Z");

    const withDefaultBoss = makeQuest({
      quest_type: "boss",
      due_at: "2026-12-30T12:00:00.000Z",
      game_data: { difficulty: 4 }, // 20d
    });
    expect(getEffectiveStartAt(withDefaultBoss)).toBe("2026-12-10T12:00:00.000Z");

    const withoutDue = makeQuest({ due_at: null, game_data: {} });
    expect(getEffectiveStartAt(withoutDue)).toBeNull();
  });

  it("evaluates Working window inclusion rules and Starts in Xd badges", () => {
    const nowMs = Date.parse("2026-12-15T12:00:00.000Z");

    // Main diff 2 due Dec 25 -> auto start Dec 21 -> NOT in working window on Dec 15
    const futureMain = makeQuest({
      due_at: "2026-12-25T12:00:00.000Z",
      game_data: { difficulty: 2 },
    });
    expect(isQuestInWorkingWindow(futureMain, nowMs)).toBe(false);
    expect(formatStartsInBadge(futureMain, nowMs)).toBe("Starts in 6d");

    // Pinned puts it in Working window
    expect(
      isQuestInWorkingWindow(
        { ...futureMain, game_data: { ...futureMain.game_data, pinned: true } },
        nowMs
      )
    ).toBe(true);

    // Focus logged puts it in Working window
    expect(
      isQuestInWorkingWindow(
        {
          ...futureMain,
          game_data: { ...futureMain.game_data, pomodoro_minutes_logged: 25 },
        },
        nowMs
      )
    ).toBe(true);

    // Daily quests and undated quests (without custom start_at) are always in Working window
    expect(
      isQuestInWorkingWindow(
        makeQuest({ quest_type: "daily", due_at: "2026-12-30T12:00:00.000Z" }),
        nowMs
      )
    ).toBe(true);
    expect(isQuestInWorkingWindow(makeQuest({ due_at: null }), nowMs)).toBe(true);

    // Undated quest WITH future custom start_at stays hidden from Working until start_at (unless pinned)
    const undatedFutureStart = makeQuest({
      due_at: null,
      game_data: { start_at: "2026-12-20T00:00:00.000Z" },
    });
    expect(isQuestInWorkingWindow(undatedFutureStart, nowMs)).toBe(false);
    expect(formatStartsInBadge(undatedFutureStart, nowMs)).toBe("Starts in 5d");
    expect(
      isQuestInWorkingWindow(
        {
          ...undatedFutureStart,
          game_data: { ...undatedFutureStart.game_data, pinned: true },
        },
        nowMs
      )
    ).toBe(true);
    expect(
      isQuestInWorkingWindow(
        makeQuest({
          due_at: null,
          game_data: { start_at: "2026-12-15T08:00:00.000Z" },
        }),
        nowMs
      )
    ).toBe(true);

    // Overdue quests are always in Working window
    expect(
      isQuestInWorkingWindow(
        makeQuest({
          due_at: "2026-12-14T12:00:00.000Z",
          game_data: { start_at: "2026-12-20T00:00:00.000Z" },
        }),
        nowMs
      )
    ).toBe(true);
  });

  it("preserves manual overrides in upsert-notion updates while initializing triaged:false on inserts", () => {
    const inserted = buildNewNotionInsertGameData("main", 2, {
      difficulty: 4,
      lead_days: 10,
      start_at: "2026-12-10T00:00:00.000Z",
      notion_url: "https://notion.so/new-page",
    });
    expect(inserted).toMatchObject({
      difficulty: 4,
      lead_days: 10,
      start_at: "2026-12-10T00:00:00.000Z",
      notion_url: "https://notion.so/new-page",
      triaged: false,
    });

    const merged = mergeNotionGameDataForExisting(
      {
        quest_type: "boss",
        game_data: {
          difficulty: 5,
          lead_days: 21,
          start_at: "2026-12-01T00:00:00.000Z",
          triaged: true,
          pinned: true,
          boss_hp: 120,
          boss_max_hp: 300,
          notion_url: "https://notion.so/old-url",
        },
      },
      {
        difficulty: 2,
        lead_days: 3,
        start_at: "2026-12-20T00:00:00.000Z",
        triaged: false,
        pinned: false,
        notion_url: "https://notion.so/updated-url",
      }
    );

    expect(merged).toMatchObject({
      difficulty: 5,
      lead_days: 21,
      start_at: "2026-12-01T00:00:00.000Z",
      triaged: true,
      pinned: true,
      boss_hp: 120,
      boss_max_hp: 300,
      notion_url: "https://notion.so/updated-url",
    });
  });
});
