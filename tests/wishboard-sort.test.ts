import { describe, expect, it } from "vitest";
import {
  countCustomSortControls,
  DEFAULT_WISHBOARD_SORT,
  filterAndSortQuests,
} from "@/lib/wishboard-sort";
import type { QuestRecord } from "@/lib/types";

function makeQuest(overrides: Partial<QuestRecord> & { id: string; title: string }): QuestRecord {
  return {
    source: "native",
    notion_page_id: null,
    notion_source_id: null,
    description: null,
    status: "active",
    due_at: null,
    tags: [],
    quest_type: "main",
    game_data: { difficulty: 2 },
    notion_last_edited_at: null,
    completed_at: null,
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-01T10:00:00Z",
    ...overrides,
  };
}

describe("filterAndSortQuests", () => {
  const nowMs = Date.parse("2026-12-13T12:00:00Z");

  const sampleQuests: QuestRecord[] = [
    makeQuest({
      id: "overdue-side",
      title: "Overdue Errand",
      quest_type: "side",
      due_at: "2026-12-12T12:00:00Z",
      tags: ["errands"],
      game_data: { difficulty: 1 },
    }),
    makeQuest({
      id: "boss-later",
      title: "Final Exam",
      quest_type: "boss",
      due_at: "2026-12-18T12:00:00Z",
      tags: ["CS101", "exam"],
      game_data: { difficulty: 5, pomodoro_minutes_logged: 90 },
    }),
    makeQuest({
      id: "main-soon",
      title: "Read Chapter 4",
      quest_type: "main",
      due_at: "2026-12-13T20:00:00Z",
      tags: ["CS101"],
      game_data: { difficulty: 3, parent_boss_id: "boss-later", pomodoro_minutes_logged: 25 },
    }),
    makeQuest({
      id: "nodue-hard",
      title: "Clean Archive",
      quest_type: "main",
      due_at: null,
      tags: ["home"],
      game_data: { difficulty: 4 },
    }),
  ];

  it("pins overdue quests first and places undated quests last by default", () => {
    const res = filterAndSortQuests(sampleQuests, {
      statusFilter: "active",
      typeFilter: "all",
      sourceFilter: "all",
      search: "",
      sortConfig: DEFAULT_WISHBOARD_SORT,
      nowMs,
    });
    expect(res.map((q) => q.id)).toEqual([
      "overdue-side",
      "main-soon",
      "boss-later",
      "nodue-hard",
    ]);
  });

  it("supports pinning boss quests first and sorting by difficulty descending", () => {
    const res = filterAndSortQuests(sampleQuests, {
      statusFilter: "active",
      typeFilter: "all",
      sourceFilter: "all",
      search: "",
      sortConfig: {
        ...DEFAULT_WISHBOARD_SORT,
        pinOverdueFirst: false,
        pinBossFirst: true,
        primaryField: "difficulty",
        primaryDirection: "desc",
      },
      nowMs,
    });
    expect(res.map((q) => q.id)).toEqual([
      "boss-later",
      "nodue-hard",
      "main-soon",
      "overdue-side",
    ]);
  });

  it("filters by due window, minimum difficulty, tag, and subtask scope", () => {
    const dueToday = filterAndSortQuests(sampleQuests, {
      statusFilter: "active",
      typeFilter: "all",
      sourceFilter: "all",
      search: "",
      sortConfig: { ...DEFAULT_WISHBOARD_SORT, dueWindow: "today" },
      nowMs,
    });
    expect(dueToday.map((q) => q.id)).toEqual(["overdue-side", "main-soon"]);

    const tagAndMinDiff = filterAndSortQuests(sampleQuests, {
      statusFilter: "active",
      typeFilter: "all",
      sourceFilter: "all",
      search: "",
      sortConfig: {
        ...DEFAULT_WISHBOARD_SORT,
        selectedTag: "cs101",
        minDifficulty: 4,
      },
      nowMs,
    });
    expect(tagAndMinDiff.map((q) => q.id)).toEqual(["boss-later"]);

    const hideSubtasks = filterAndSortQuests(sampleQuests, {
      statusFilter: "active",
      typeFilter: "all",
      sourceFilter: "all",
      search: "",
      sortConfig: { ...DEFAULT_WISHBOARD_SORT, subtaskScope: "hide_subtasks" },
      nowMs,
    });
    expect(hideSubtasks.map((q) => q.id)).not.toContain("main-soon");
  });

  it("counts customized sort and filter settings accurately", () => {
    expect(countCustomSortControls(DEFAULT_WISHBOARD_SORT)).toBe(0);
    expect(
      countCustomSortControls({
        ...DEFAULT_WISHBOARD_SORT,
        primaryField: "xp",
        pinBossFirst: true,
        selectedTag: "CS101",
      })
    ).toBe(3);
  });

  it("filters Working window (and legacy actionable alias) using dynamic start dates", () => {
    const withFarFuture = [
      ...sampleQuests,
      makeQuest({
        id: "far-future",
        title: "January Project",
        quest_type: "main",
        due_at: "2026-12-30T12:00:00Z",
        game_data: { difficulty: 2 }, // starts Dec 26 (> Dec 13)
      }),
      makeQuest({
        id: "far-future-started",
        title: "Early Research",
        quest_type: "main",
        due_at: "2026-12-30T12:00:00Z",
        game_data: { difficulty: 2, lead_days: 20 }, // starts Dec 10 (<= Dec 13)
      }),
    ];
    const working = filterAndSortQuests(withFarFuture, {
      statusFilter: "active",
      typeFilter: "all",
      sourceFilter: "all",
      search: "",
      sortConfig: { ...DEFAULT_WISHBOARD_SORT, dueWindow: "working" },
      nowMs,
    });
    expect(working.map((q) => q.id)).not.toContain("far-future");
    expect(working.map((q) => q.id)).toContain("far-future-started");
    expect(working.map((q) => q.id)).toContain("overdue-side");
    expect(working.map((q) => q.id)).toContain("boss-later");
    expect(working.map((q) => q.id)).toContain("nodue-hard");

    const aliased = filterAndSortQuests(withFarFuture, {
      statusFilter: "active",
      typeFilter: "all",
      sourceFilter: "all",
      search: "",
      sortConfig: { ...DEFAULT_WISHBOARD_SORT, dueWindow: "actionable" },
      nowMs,
    });
    expect(aliased.map((q) => q.id)).toEqual(working.map((q) => q.id));
  });

  it("hides archived quests when statusFilter is all", () => {
    const withStatuses = [
      ...sampleQuests,
      makeQuest({ id: "done-q", title: "Done Quest", status: "completed" }),
      makeQuest({ id: "failed-q", title: "Failed Quest", status: "failed" }),
      makeQuest({ id: "arch-q", title: "Archived Quest", status: "archived" }),
    ];
    const allRes = filterAndSortQuests(withStatuses, {
      statusFilter: "all",
      typeFilter: "all",
      sourceFilter: "all",
      search: "",
      sortConfig: { ...DEFAULT_WISHBOARD_SORT, dueWindow: "all" },
      nowMs,
    });
    expect(allRes.map((q) => q.id)).not.toContain("arch-q");
    expect(allRes.map((q) => q.id)).toContain("done-q");
    expect(allRes.map((q) => q.id)).toContain("failed-q");
  });
});
