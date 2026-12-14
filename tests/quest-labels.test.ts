import { describe, expect, it } from "vitest";
import { formatQuestOptionLabel, getQuestAffiliation } from "@/lib/quest-labels";

describe("quest affiliation labels", () => {
  it("prefers explicit game_data.course over tags", () => {
    const label = formatQuestOptionLabel({
      title: "Midterm Review",
      quest_type: "boss",
      tags: ["exam", "study"],
      game_data: { course: "CS 101" },
    });
    expect(label).toBe("[BOSS] Midterm Review — CS 101");
  });

  it("falls back to up to two trimmed tags when course is in tags", () => {
    const label = formatQuestOptionLabel({
      title: "Problem Set 4",
      quest_type: "main",
      tags: [" MATH 241 ", "homework", "extra"],
      game_data: {},
    });
    expect(label).toBe("[MAIN] Problem Set 4 — MATH 241, homework");
  });

  it("omits affiliation separator when no course or tags exist", () => {
    expect(getQuestAffiliation({ tags: [], game_data: {} })).toBeNull();
    expect(
      formatQuestOptionLabel(
        {
          title: "Buy Groceries",
          quest_type: "side",
          tags: [],
          game_data: {},
        },
        { includeType: false }
      )
    ).toBe("Buy Groceries");
  });
});
