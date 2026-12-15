import { describe, expect, it } from "vitest";
import {
  applyBossDamage,
  applyEngineTick,
  applyPomodoroCompletion,
  applyQuestCompletion,
  applyQuestFailure,
  applySilkAbility,
  applySilkBind,
  buildResetStats,
  computeElapsedPomodoroMinutes,
  computeQuestRewards,
  consumeInventoryEntry,
  deepMergeRecord,
  deleteRewardFromCatalogList,
  hydratePlayerState,
  maxSilkForLevel,
  normalizeQuestGameData,
  previewPomodoroYield,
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
  it("computes scaled rewards by quest type and difficulty (0.5x at 1 star up to 3.5x at 5 stars)", () => {
    const daily = computeQuestRewards({ quest_type: "daily", game_data: { difficulty: 1 } });
    const side = computeQuestRewards({ quest_type: "side", game_data: { difficulty: 2 } });
    const main = computeQuestRewards({ quest_type: "main", game_data: { difficulty: 3 } });
    const boss4 = computeQuestRewards({ quest_type: "boss", game_data: { difficulty: 4 } });
    const boss5 = computeQuestRewards({ quest_type: "boss", game_data: { difficulty: 5 } });

    expect(daily).toEqual({ xp: 10, rosaries: 8, silk: 5 });
    expect(side).toEqual({ xp: 50, rosaries: 25, silk: 15 });
    expect(main).toEqual({ xp: 224, rosaries: 104, silk: 48 });
    expect(boss4).toEqual({ xp: 768, rosaries: 432, silk: 120 });
    expect(boss5).toEqual({ xp: 1120, rosaries: 630, silk: 175 });
  });

  it("levels up player, increases max HP at milestones, and upgrades rank title", () => {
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
    expect(res.nextStats.max_hp).toBe(5);
    expect(res.nextStats.hp).toBe(5); // Full restore on level up
    expect(res.nextStats.quests_completed).toBe(1);
    expect(res.nextStats.streak_days).toBe(1);

    // Reaching Lv. 4 grants +1 max_hp milestone and Wayfarer rank
    const lv3 = hydratePlayerState(null);
    lv3.stats.level = 3;
    lv3.stats.xp = 230;
    lv3.stats.xp_to_next = 238;
    const res4 = applyQuestCompletion(
      { stats: lv3.stats, inventory: lv3.inventory },
      mainQuest,
      "2026-12-13T13:00:00.000Z"
    );
    expect(res4.nextStats.level).toBe(4);
    expect(res4.nextStats.rank_title).toBe("Wayfarer");
    expect(res4.nextStats.max_hp).toBe(6);
    expect(res4.nextStats.hp).toBe(6);
    expect(res4.nextStats.max_silk).toBe(110);
    expect(res4.nextStats.silk).toBe(110);
    expect(maxSilkForLevel(1)).toBe(100);
    expect(maxSilkForLevel(15)).toBe(140);
    expect(maxSilkForLevel(16)).toBe(150);
    expect(maxSilkForLevel(30)).toBe(150);
  });

  it("cycles boss HP with bonus loot at 0 HP and logs focus work_log on the bound quest", () => {
    const base = hydratePlayerState(null);
    base.stats.hp = 3;

    const customBossData = normalizeQuestGameData("boss", {
      difficulty: 1,
      boss_hp: 30,
      boss_max_hp: 25,
    });
    // Custom boss_max_hp=25 clamps boss_hp to 25 (allows < 50 HP)
    expect(customBossData.boss_max_hp).toBe(25);
    expect(customBossData.boss_hp).toBe(25);

    const bossQuest = makeQuest({
      quest_type: "boss",
      game_data: customBossData,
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

    // 30 base XP + 40 cycle bonus = 70 XP; 20 base Rosaries + 30 cycle bonus = 50 Rosaries
    expect(res.rewards.xp).toBe(70);
    expect(res.rewards.rosaries).toBe(50);
    expect(res.rewards.hpHealed).toBe(0);
    expect(res.nextStats.hp).toBe(3);
    expect(res.bossDamage).toBe(40);
    expect(res.bossCycleBroken).toBe(true);
    expect(res.nextQuestGameData?.boss_cycles_completed).toBe(1);
    expect(res.nextQuestGameData?.boss_hp).toBe(10); // 25 - 40 => cycle 1 broken + 15 overflow carried over
    expect(res.nextQuestGameData?.work_log).toHaveLength(1);
    expect(res.nextQuestGameData?.work_log?.[0]).toMatchObject({
      duration_minutes: 25,
      mode: "focus",
      boss_damage: 40,
      boss_cycle_broken: true,
    });
  });

  it("redeems rewards from catalog and equips shield buff to absorb quest failure", () => {
    const base = hydratePlayerState(null);
    base.stats.rosaries = 100;

    const redeemed = redeemRewardFromCatalog(base, "relic-fractured-mask", "2026-12-13T12:00:00.000Z");
    expect(redeemed.ok).toBe(true);
    if (!redeemed.ok) return;

    expect(redeemed.nextStats.rosaries).toBe(45);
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

  it("protects streak and skips overdue HP penalties while Freeze Mode is active", () => {
    const base = hydratePlayerState(null);
    base.stats.streak_days = 9;
    base.stats.hp = 4;
    base.stats.last_active_date = "2026-12-10";
    base.stats.last_daily_reset_date = "2026-12-10";
    base.config.freeze_mode = {
      enabled: true,
      frozen_at: "2026-12-10T12:00:00.000Z",
      until: "2026-12-16T23:59:59.000Z",
      reason: "Vacation",
    };

    const overdueQuest = makeQuest({
      id: "overdue-vacay",
      status: "active",
      due_at: "2026-12-11T12:00:00.000Z",
    });

    // Multi-day jump during vacation freeze -> streak preserved, HP untouched
    const frozenTick = applyEngineTick(base, [overdueQuest], "2026-12-14T12:00:00.000Z");
    expect(frozenTick.summary.frozen).toBe(true);
    expect(frozenTick.summary.streak_broken).toBe(false);
    expect(frozenTick.summary.overdue_penalized).toBe(0);
    expect(frozenTick.nextStats.streak_days).toBe(9);
    expect(frozenTick.nextStats.hp).toBe(4);
    expect(frozenTick.nextFreezeMode.enabled).toBe(true);

    // Tick after auto-resume date -> unfreezes cleanly without breaking streak
    const resumeTick = applyEngineTick(
      { stats: frozenTick.nextStats, inventory: frozenTick.nextInventory, config: { ...base.config, freeze_mode: frozenTick.nextFreezeMode } },
      [],
      "2026-12-17T08:00:00.000Z"
    );
    expect(resumeTick.summary.frozen).toBe(false);
    expect(resumeTick.summary.auto_unfrozen).toBe(true);
    expect(resumeTick.nextFreezeMode.enabled).toBe(false);
    expect(resumeTick.nextStats.streak_days).toBe(9);
  });

  it("deep-merges state patches without wiping omitted keys and builds clean Level 1 reset stats", () => {
    const base = hydratePlayerState(null);
    const mergedConfig = deepMergeRecord(base.config as Record<string, unknown>, {
      freeze_mode: { reason: "Conference" },
      pomodoro_focus_minutes: 50,
    });

    expect((mergedConfig.freeze_mode as { enabled: boolean; reason: string }).enabled).toBe(false);
    expect((mergedConfig.freeze_mode as { enabled: boolean; reason: string }).reason).toBe("Conference");
    expect(mergedConfig.pomodoro_focus_minutes).toBe(50);
    expect(mergedConfig.pomodoro_short_break_minutes).toBe(5);

    const resetStats = buildResetStats();
    expect(resetStats).toEqual({
      level: 1,
      xp: 0,
      xp_to_next: 160,
      hp: 5,
      max_hp: 5,
      rosaries: 0,
      silk: 0,
      max_silk: 100,
      streak_days: 0,
      best_streak_days: 0,
      quests_completed: 0,
      bosses_vanquished: 0,
      pomodoros_completed: 0,
      focus_minutes_total: 0,
      last_tick_at: null,
      last_daily_reset_date: null,
      last_active_date: null,
      rank_title: "Apprentice",
    });
  });

  it("binds 50 Silk to heal +1 HP and rejects when HP is full or Silk is low", () => {
    const base = hydratePlayerState(null);
    base.stats.hp = 3;
    base.stats.silk = 65;

    const bound = applySilkBind(base.stats);
    expect(bound.ok).toBe(true);
    if (bound.ok) {
      expect(bound.hpHealed).toBe(1);
      expect(bound.silkSpent).toBe(50);
      expect(bound.nextStats.hp).toBe(4);
      expect(bound.nextStats.silk).toBe(15);

      const lowSilk = applySilkBind(bound.nextStats);
      expect(lowSilk.ok).toBe(false);
    }

    const fullHp = hydratePlayerState(null);
    fullHp.stats.silk = 100;
    const rejectedFull = applySilkBind(fullHp.stats);
    expect(rejectedFull.ok).toBe(false);
  });

  it("casts boss_rend and accurately previews Loom yield with buffs and cycle breaks", () => {
    const base = hydratePlayerState(null);
    base.stats.silk = 100;
    base.inventory.buffs = [
      {
        id: "buff-rosary-1",
        type: "rosary_boost",
        label: "Gilded Brooch",
        remaining_uses: 2,
        multiplier: 1.35,
      },
    ];

    // 1. Preview Loom yield on a Boss near 0 HP with Rosary buff active
    const bossQuest = makeQuest({
      quest_type: "boss",
      game_data: normalizeQuestGameData("boss", { boss_hp: 30, boss_max_hp: 100 }),
    });
    const preview = previewPomodoroYield(
      { inventory: base.inventory },
      { mode: "focus", durationMinutes: 25, boundQuest: bossQuest }
    );
    expect(preview.willBreakBossCycle).toBe(true);
    // 30 base XP + 40 cycle break = 70 XP; round(20 * 1.35) + 30 cycle break = 57 Rosaries
    expect(preview.xp).toBe(70);
    expect(preview.rosaries).toBe(57);
    expect(preview.silk).toBe(35);
    expect(preview.bossDamage).toBe(40);
    expect(preview.appliedBuffs).toContain("Gilded Brooch");

    // 2. Cast Boss Rend (60 Silk -> -35 Boss HP, breaks cycle on 30 HP boss)
    const rend = applySilkAbility(
      { stats: base.stats, inventory: base.inventory },
      { abilityId: "boss_rend", targetQuest: bossQuest, nowIso: "2026-12-13T12:01:00.000Z" }
    );
    expect(rend.ok).toBe(true);
    if (!rend.ok) return;
    expect(rend.nextStats.silk).toBe(55);
    expect(rend.bossDamage).toBe(35);
    expect(rend.bossCycleBroken).toBe(true);
    expect(rend.nextQuestGameData?.boss_hp).toBe(95); // 30 - 35 => 5 overflow carried into next cycle
    expect(rend.nextQuestGameData?.boss_cycles_completed).toBe(1);
  });

  it("scales Loom focus rewards linearly down to 1 minute without flat floors", () => {
    const base = hydratePlayerState(null);
    const boss = makeQuest({
      quest_type: "boss",
      game_data: normalizeQuestGameData("boss", { boss_hp: 100, boss_max_hp: 100 }),
    });

    const p1 = previewPomodoroYield(
      { inventory: base.inventory },
      { mode: "focus", durationMinutes: 1, boundQuest: boss }
    );
    const p3 = previewPomodoroYield(
      { inventory: base.inventory },
      { mode: "focus", durationMinutes: 3, boundQuest: boss }
    );
    const p5 = previewPomodoroYield(
      { inventory: base.inventory },
      { mode: "focus", durationMinutes: 5, boundQuest: boss }
    );
    const p25 = previewPomodoroYield(
      { inventory: base.inventory },
      { mode: "focus", durationMinutes: 25, boundQuest: boss }
    );

    expect(p1).toMatchObject({ xp: 1, rosaries: 1, silk: 1, bossDamage: 2 });
    expect(p3).toMatchObject({ xp: 4, rosaries: 2, silk: 2, bossDamage: 5 });
    expect(p5).toMatchObject({ xp: 6, rosaries: 4, silk: 4, bossDamage: 8 });
    expect(p25).toMatchObject({ xp: 30, rosaries: 20, silk: 20, bossDamage: 40 });
  });

  it("pro-rates elapsed Loom minutes rounded down and grants zero rewards under 1 minute", () => {
    const active = {
      duration_minutes: 25,
      started_at: "2026-12-14T10:00:00.000Z",
      ends_at: "2026-12-14T10:25:00.000Z",
    };

    // 45 seconds -> 0 full minutes
    expect(computeElapsedPomodoroMinutes(active, "2026-12-14T10:00:45.000Z")).toBe(0);
    // 12m 59s -> 12 full minutes (rounded down)
    expect(computeElapsedPomodoroMinutes(active, "2026-12-14T10:12:59.000Z")).toBe(12);
    // 24m 59s (within 2s of natural end) -> full 25 minutes
    expect(computeElapsedPomodoroMinutes(active, "2026-12-14T10:24:59.000Z")).toBe(25);
    // Claimed hours later -> capped at scheduled 25 minutes
    expect(computeElapsedPomodoroMinutes(active, "2026-12-14T14:00:00.000Z")).toBe(25);

    const base = hydratePlayerState(null);
    base.inventory.buffs = [
      {
        id: "buff-rosary-zero",
        type: "rosary_boost",
        label: "Gilded Brooch",
        remaining_uses: 2,
        multiplier: 1.35,
      },
    ];

    const zeroClaim = applyPomodoroCompletion(
      { stats: base.stats, inventory: base.inventory },
      {
        mode: "focus",
        durationMinutes: 0,
        boundQuest: makeQuest({ status: "active" }),
        nowIso: "2026-12-14T10:00:45.000Z",
      }
    );
    expect(zeroClaim.rewards).toEqual({
      xp: 0,
      rosaries: 0,
      silk: 0,
      hpHealed: 0,
      appliedBuffs: [],
    });
    expect(zeroClaim.nextStats.pomodoros_completed).toBe(0);
    expect(zeroClaim.nextInventory.buffs[0].remaining_uses).toBe(2);
    expect(zeroClaim.nextQuestGameData).toBeNull();
  });

  it("carries boss overkill damage across multiple cycles and awards per-cycle bonuses", () => {
    // Exact 0 landing resets cleanly to max_hp without dipping
    expect(applyBossDamage(40, 100, 40)).toEqual({
      nextHp: 100,
      cyclesBroken: 1,
      cycleBonusXp: 40,
      cycleBonusRosaries: 30,
      cycleBonusSilk: 15,
    });

    // 60m focus = 96 Boss damage against 25/25 HP => breaks 3 cycles (75 HP) + 21 overflow -> 4 HP remaining
    const base = hydratePlayerState(null);
    base.stats.silk = 0;
    const smallBoss = makeQuest({
      quest_type: "boss",
      game_data: normalizeQuestGameData("boss", { boss_hp: 25, boss_max_hp: 25 }),
    });

    const preview = previewPomodoroYield(
      { inventory: base.inventory },
      { mode: "focus", durationMinutes: 60, boundQuest: smallBoss }
    );
    // 60m base: 72 XP, 48 Rosaries, 48 Silk + 3x (40 XP, 30 Rosaries, 15 Silk)
    expect(preview.bossDamage).toBe(96);
    expect(preview.willBreakBossCycle).toBe(true);
    expect(preview.bossCyclesBroken).toBe(3);
    expect(preview.xp).toBe(192);
    expect(preview.rosaries).toBe(138);
    expect(preview.silk).toBe(93);

    const res = applyPomodoroCompletion(
      { stats: base.stats, inventory: base.inventory },
      {
        mode: "focus",
        durationMinutes: 60,
        boundQuest: smallBoss,
        nowIso: "2026-12-15T12:00:00.000Z",
      }
    );
    expect(res.bossCyclesBroken).toBe(3);
    expect(res.nextQuestGameData?.boss_cycles_completed).toBe(3);
    expect(res.nextQuestGameData?.boss_hp).toBe(4);
    expect(res.rewards.xp).toBe(192);
    expect(res.rewards.rosaries).toBe(138);
    expect(res.rewards.silk).toBe(93);
  });
});
