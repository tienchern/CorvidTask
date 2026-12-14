import { describe, expect, it } from "vitest";
import {
  applyEngineTick,
  applyPomodoroCompletion,
  applyQuestCompletion,
  applyQuestFailure,
  computeQuestRewards,
  consumeInventoryEntry,
  deleteRewardFromCatalogList,
  hydratePlayerState,
  normalizeQuestGameData,
  redeemRewardFromCatalog,
  updateRewardInCatalogList,
} from "@/lib/game/mechanics";
import type { QuestRecord } from "@/lib/types";

function makeQuest(overrides: Partial<QuestRecord> = {}): QuestRecord {
  return {
    id: "q-1",
    source: "native",
    notion_page_id: null,
    notion_source_id: null,
    title: "Test Quest",
    description: null,
    status: "active",
    due_at: null,
    tags: [],
    quest_type: "side",
    game_data: { difficulty: 2 },
    notion_last_edited_at: null,
    completed_at: null,
    created_at: "2026-12-13T10:00:00.000Z",
    updated_at: "2026-12-13T10:00:00.000Z",
    ...overrides,
  };
}

describe("Game Mechanics Engine", () => {
  it("computes scaled rewards by quest type and difficulty", () => {
    const daily = computeQuestRewards({ quest_type: "daily", game_data: { difficulty: 1 } });
    const boss = computeQuestRewards({ quest_type: "boss", game_data: { difficulty: 4 } });

    expect(daily).toEqual({ xp: 25, rosaries: 15, silk: 12 });
    expect(boss.xp).toBeGreaterThan(daily.xp * 5);
    expect(boss.rosaries).toBeGreaterThan(150);
  });

  it("levels up player, increases max HP, and upgrades rank title", () => {
    const base = hydratePlayerState(null);
    base.stats.xp = 80;
    base.stats.hp = 2;

    const mainQuest = makeQuest({ quest_type: "main", game_data: { difficulty: 3 } });
    const res = applyQuestCompletion(
      { stats: base.stats, inventory: base.inventory },
      mainQuest,
      "2026-12-13T12:00:00.000Z"
    );

    expect(res.leveledUp).toBe(true);
    expect(res.nextStats.level).toBe(2);
    expect(res.nextStats.max_hp).toBe(6);
    expect(res.nextStats.hp).toBe(6); // Full restore on level up
    expect(res.nextStats.quests_completed).toBe(1);
    expect(res.nextStats.streak_days).toBe(1);
  });

  it("applies boss damage during Pomodoro focus and flags defeat at 0 HP", () => {
    const base = hydratePlayerState(null);
    base.stats.hp = 3;

    const bossQuest = makeQuest({
      quest_type: "boss",
      game_data: normalizeQuestGameData("boss", { difficulty: 1, boss_hp: 30, boss_max_hp: 100 }),
    });

    const res = applyPomodoroCompletion(
      { stats: base.stats, inventory: base.inventory },
      {
        mode: "focus",
        durationMinutes: 25,
        boundQuest: bossQuest,
        nowIso: "2026-12-13T12:00:00.000Z",
      }
    );

    expect(res.rewards.xp).toBeGreaterThan(0);
    expect(res.rewards.rosaries).toBeGreaterThan(0);
    expect(res.rewards.hpHealed).toBe(1);
    expect(res.nextStats.hp).toBe(4);
    expect(res.bossDamage).toBe(40);
    expect(res.nextQuestGameData?.boss_hp).toBe(0);
    expect(res.bossDefeated).toBe(true);
  });

  it("redeems rewards from catalog and equips shield buff to absorb quest failure", () => {
    const base = hydratePlayerState(null);
    base.stats.rosaries = 100;

    const redeemed = redeemRewardFromCatalog(base, "relic-fractured-mask", "2026-12-13T12:00:00.000Z");
    expect(redeemed.ok).toBe(true);
    if (!redeemed.ok) return;

    expect(redeemed.nextStats.rosaries).toBe(25);
    expect(redeemed.nextInventory.items).toHaveLength(1);

    const used = consumeInventoryEntry(
      { stats: redeemed.nextStats, inventory: redeemed.nextInventory },
      redeemed.entry.id
    );
    expect(used.ok).toBe(true);
    if (!used.ok) return;

    expect(used.nextInventory.buffs).toHaveLength(1);

    const failRes = applyQuestFailure(
      { stats: used.nextStats, inventory: used.nextInventory },
      makeQuest({ quest_type: "boss" })
    );
    expect(failRes.shielded).toBe(true);
    expect(failRes.damage).toBe(0);
    expect(failRes.nextStats.hp).toBe(base.stats.hp);
    expect(failRes.nextInventory.buffs).toHaveLength(0);
  });

  it("runs idempotent tick for overdue penalties and daily resets", () => {
    const base = hydratePlayerState(null);
    base.stats.last_daily_reset_date = "2026-12-12";
    base.stats.last_active_date = "2026-12-12";
    base.stats.streak_days = 4;

    const quests: QuestRecord[] = [
      makeQuest({
        id: "overdue-1",
        status: "active",
        due_at: "2026-12-12T10:00:00.000Z",
      }),
      makeQuest({
        id: "daily-1",
        quest_type: "daily",
        status: "completed",
        completed_at: "2026-12-12T18:00:00.000Z",
      }),
    ];

    const firstTick = applyEngineTick(base, quests, "2026-12-13T09:00:00.000Z");
    expect(firstTick.summary.overdue_penalized).toBe(1);
    expect(firstTick.summary.dailies_reset).toBe(1);
    expect(firstTick.nextStats.hp).toBe(4);
    expect(firstTick.nextStats.streak_days).toBe(4);

    // Apply overdue update and run tick again -> should NOT double-penalize
    quests[0].game_data = firstTick.overdueQuestUpdates[0].game_data;
    const secondTick = applyEngineTick(
      { stats: firstTick.nextStats, inventory: firstTick.nextInventory, config: base.config },
      quests,
      "2026-12-13T10:00:00.000Z"
    );
    expect(secondTick.summary.overdue_penalized).toBe(0);
    expect(secondTick.nextStats.hp).toBe(4);
  });

  it("updates and deletes rewards in catalog and preserves empty catalog on hydrate", () => {
    const base = hydratePlayerState(null);
    const updated = updateRewardInCatalogList(base.config.rewards_catalog, "irl-tea-ritual", {
      title: "Matcha Latte",
      cost_rosaries: 35,
      category: "irl",
    });

    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.reward.title).toBe("Matcha Latte");
    expect(updated.reward.cost_rosaries).toBe(35);

    const deleted = deleteRewardFromCatalogList(updated.nextCatalog, "irl-tea-ritual");
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(deleted.nextCatalog.some((r) => r.id === "irl-tea-ritual")).toBe(false);

    const hydratedEmpty = hydratePlayerState({
      config: { ...base.config, rewards_catalog: [] },
    });
    expect(hydratedEmpty.config.rewards_catalog).toEqual([]);
  });
});
