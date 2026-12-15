"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Backpack,
  Check,
  Coffee,
  Gamepad2,
  Gem,
  Heart,
  Pencil,
  Plus,
  Shield,
  Sparkles,
  Store,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  CardCornerFlourishes,
  FiligreeDivider,
  RosaryIcon,
  ShellMasks,
} from "@/components/SilksongOrnaments";
import type { PlayerStateRecord, RewardCatalogItem } from "@/lib/types";

type RewardCategory = "irl" | "relic" | "consumable";
type RewardEffectType =
  | "irl_treat"
  | "heal_full"
  | "streak_shield"
  | "rosary_boost"
  | "xp_boost";

interface RewardInput {
  title: string;
  description: string;
  cost_rosaries: number;
  category: RewardCategory;
  icon?: string;
  effect_type?: RewardEffectType;
  effect_value?: number;
}

interface ShrineRewardsTabProps {
  playerState: PlayerStateRecord;
  busy: boolean;
  onRedeem: (rewardId: string) => Promise<void>;
  onUseItem: (entryId: string) => Promise<void>;
  onAddCustomReward: (input: RewardInput) => Promise<void>;
  onUpdateReward: (rewardId: string, patch: Partial<RewardInput>) => Promise<void>;
  onDeleteReward: (rewardId: string) => Promise<void>;
  onReorderRewards: (orderedIds: string[]) => Promise<void>;
}

function RewardIcon({ icon }: { icon?: string }) {
  switch (icon) {
    case "coffee":
      return <Coffee className="h-4 w-4 text-[#d9a648]" />;
    case "gamepad":
      return <Gamepad2 className="h-4 w-4 text-[#7ecad6]" />;
    case "heart":
      return <Heart className="h-4 w-4 text-[#e45063]" />;
    case "shield":
      return <Shield className="h-4 w-4 text-[#ece6d8]" />;
    case "gem":
      return <Gem className="h-4 w-4 text-[#d9a648]" />;
    case "zap":
      return <Zap className="h-4 w-4 text-[#7ecad6]" />;
    default:
      return <Sparkles className="h-4 w-4 text-[#d9a648]" />;
  }
}

export function ShrineRewardsTab({
  playerState,
  busy,
  onRedeem,
  onUseItem,
  onAddCustomReward,
  onUpdateReward,
  onDeleteReward,
  onReorderRewards,
}: ShrineRewardsTabProps) {
  const { stats, inventory, config } = playerState;

  // Create form state
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [cost, setCost] = useState(60);
  const [category, setCategory] = useState<RewardCategory>("irl");
  const [effectType, setEffectType] = useState<RewardEffectType>("irl_treat");
  const [icon, setIcon] = useState("sparkles");

  // Inline edit state
  const [manageMode, setManageMode] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCost, setEditCost] = useState(50);
  const [editCategory, setEditCategory] = useState<RewardCategory>("irl");
  const [editEffectType, setEditEffectType] = useState<RewardEffectType>("irl_treat");
  const [editIcon, setEditIcon] = useState("sparkles");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const xpPct = Math.min(
    100,
    Math.round((stats.xp / Math.max(1, stats.xp_to_next)) * 100)
  );

  const handleCategoryChange = (nextCat: RewardCategory, isEdit: boolean) => {
    const defaultEff: RewardEffectType =
      nextCat === "irl"
        ? "irl_treat"
        : nextCat === "consumable"
          ? "heal_full"
          : "rosary_boost";
    if (isEdit) {
      setEditCategory(nextCat);
      setEditEffectType(defaultEff);
    } else {
      setCategory(nextCat);
      setEffectType(defaultEff);
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onAddCustomReward({
      title: title.trim(),
      description: description.trim() || "Personal reward.",
      cost_rosaries: Number(cost) || 50,
      category,
      icon,
      effect_type: effectType,
    });
    setTitle("");
    setDescription("");
    setCost(60);
    setCategory("irl");
    setEffectType("irl_treat");
    setIcon("sparkles");
    setShowCustomForm(false);
  };

  const startEditing = (item: RewardCatalogItem) => {
    setConfirmDeleteId(null);
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditDescription(item.description);
    setEditCost(item.cost_rosaries);
    setEditCategory(item.category);
    setEditEffectType(item.effect?.type ?? "irl_treat");
    setEditIcon(item.icon ?? "sparkles");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editTitle.trim()) return;
    await onUpdateReward(editingId, {
      title: editTitle.trim(),
      description: editDescription.trim(),
      cost_rosaries: Math.max(5, Math.round(Number(editCost) || 50)),
      category: editCategory,
      icon: editIcon,
      effect_type: editEffectType,
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      {/* Character Chronicle */}
      <div className="silk-card rounded-md p-5">
        <CardCornerFlourishes />
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="rounded border border-[#d9a648]/45 bg-[#d9a648]/15 px-2 py-0.5 font-mono text-xs font-semibold text-[#f2cb79]">
                LV. {stats.level}
              </span>
              <h1 className="font-display text-xl font-bold text-[#ece6d8]">
                {stats.rank_title ?? "Apprentice"}
              </h1>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4">
              <ShellMasks hp={stats.hp} maxHp={stats.max_hp} />
              <div className="flex items-center gap-1.5 font-mono text-sm font-semibold text-[#d9a648]">
                <RosaryIcon className="h-4 w-4" />
                {stats.rosaries} Rosaries
              </div>
              <div className="font-mono text-xs text-[#9e9687]">
                Streak: <span className="text-[#ece6d8]">{stats.streak_days}d</span>
              </div>
            </div>
          </div>

          <div className="w-full md:w-72">
            <div className="mb-1 flex items-center justify-between font-mono text-xs">
              <span className="text-[#9e9687]">Soul &amp; Mastery</span>
              <span className="text-[#7ecad6]">
                {stats.xp} / {stats.xp_to_next} XP
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-black/70">
              <div
                className="h-full bg-gradient-to-r from-[#7ecad6] to-[#ece6d8] transition-all duration-500"
                style={{ width: `${xpPct}%` }}
              />
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-2 text-center font-mono text-[11px]">
              <div className="rounded border border-[#dcd0b8]/10 bg-[#0b0d13]/70 py-1">
                <span className="block text-[#ece6d8]">{stats.quests_completed}</span>
                <span className="text-[10px] text-[#9e9687]">Wishes</span>
              </div>
              <div className="rounded border border-[#dcd0b8]/10 bg-[#0b0d13]/70 py-1">
                <span className="block text-[#f2cb79]">{stats.bosses_vanquished}</span>
                <span className="text-[10px] text-[#9e9687]">Bosses</span>
              </div>
              <div className="rounded border border-[#dcd0b8]/10 bg-[#0b0d13]/70 py-1">
                <span className="block text-[#e45063]">{stats.pomodoros_completed}</span>
                <span className="text-[10px] text-[#9e9687]">Focus</span>
              </div>
            </div>
          </div>
        </div>

        {inventory.buffs.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#dcd0b8]/10 pt-3">
            <span className="text-[11px] uppercase tracking-wider text-[#9e9687]">
              Active Relics:
            </span>
            {inventory.buffs.map((b) => (
              <span
                key={b.id}
                className="rounded border border-[#7ecad6]/40 bg-[#7ecad6]/10 px-2 py-0.5 text-[11px] text-[#a6dee7]"
              >
                {b.label} ({b.remaining_uses} left)
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Reward Shrine (Catalog) */}
        <section className="space-y-3 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-[#ece6d8]">
              <Store className="h-4 w-4 text-[#d9a648]" />
              Reward Shrine
            </h2>
            <div className="flex items-center gap-2">
              {config.rewards_catalog.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setManageMode((prev) => {
                      const next = !prev;
                      if (!next) {
                        setEditingId(null);
                        setConfirmDeleteId(null);
                      }
                      return next;
                    });
                  }}
                  className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs transition ${
                    manageMode
                      ? "border-[#7ecad6]/60 bg-[#7ecad6]/15 text-[#a6dee7]"
                      : "border-[#dcd0b8]/20 text-[#9e9687] hover:border-[#dcd0b8]/45 hover:text-[#ece6d8]"
                  }`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {manageMode ? "Done" : "Manage"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowCustomForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded border border-[#dcd0b8]/20 px-2.5 py-1 text-xs text-[#ece6d8] transition hover:border-[#d9a648]/60"
              >
                <Plus className="h-3.5 w-3.5" />
                Forge Reward
              </button>
            </div>
          </div>

          {showCustomForm && (
            <form
              onSubmit={handleCreateCustom}
              className="silk-card space-y-3 rounded-md p-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Reward title (e.g., Boba Run)"
                  className="sm:col-span-2 rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-3 py-1.5 text-xs text-[#ece6d8] focus:border-[#d9a648] focus:outline-none"
                  required
                />
                <input
                  type="number"
                  min={5}
                  max={10000}
                  value={cost}
                  onChange={(e) => setCost(Number(e.target.value))}
                  className="rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-3 py-1.5 font-mono text-xs text-[#d9a648] focus:border-[#d9a648] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <select
                  value={category}
                  onChange={(e) =>
                    handleCategoryChange(e.target.value as RewardCategory, false)
                  }
                  className="rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-2.5 py-1.5 text-xs text-[#ece6d8]"
                >
                  <option value="irl">IRL Treat</option>
                  <option value="consumable">Consumable</option>
                  <option value="relic">Relic</option>
                </select>
                <select
                  value={effectType}
                  onChange={(e) => setEffectType(e.target.value as RewardEffectType)}
                  className="rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-2.5 py-1.5 text-xs text-[#ece6d8]"
                >
                  <option value="irl_treat">IRL Claim</option>
                  <option value="heal_full">Restore Full HP</option>
                  <option value="streak_shield">Overdue Shield</option>
                  <option value="rosary_boost">+35% Rosaries (3x)</option>
                  <option value="xp_boost">+40% XP (3x)</option>
                </select>
                <select
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  className="rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-2.5 py-1.5 text-xs text-[#ece6d8]"
                >
                  <option value="sparkles">Sparkles</option>
                  <option value="coffee">Coffee</option>
                  <option value="gamepad">Leisure</option>
                  <option value="heart">Vitality</option>
                  <option value="shield">Shield</option>
                  <option value="gem">Gem</option>
                  <option value="zap">Boost</option>
                </select>
              </div>

              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Description of your reward..."
                className="w-full rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-3 py-1.5 text-xs text-[#ece6d8] focus:border-[#d9a648] focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCustomForm(false)}
                  className="px-3 py-1 text-xs text-[#9e9687]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded border border-[#d9a648]/60 bg-[#d9a648]/20 px-3 py-1 text-xs font-semibold text-[#f2cb79]"
                >
                  Add to Shrine
                </button>
              </div>
            </form>
          )}

          {config.rewards_catalog.length === 0 ? (
            <div className="silk-card rounded-md p-6 text-center text-xs text-[#9e9687]">
              No rewards in the Shrine yet. Click <strong>Forge Reward</strong> above to add one.
            </div>
          ) : (
            <div className="space-y-2.5">
              {config.rewards_catalog.map((item: RewardCatalogItem, index: number) => {
                const canAfford = stats.rosaries >= item.cost_rosaries;
                const isEditing = manageMode && editingId === item.id;
                const isConfirmingDelete = manageMode && confirmDeleteId === item.id;
                const moveItem = (delta: -1 | 1) => {
                  const targetIdx = index + delta;
                  if (targetIdx < 0 || targetIdx >= config.rewards_catalog.length) return;
                  const ids = config.rewards_catalog.map((r) => r.id);
                  const [moved] = ids.splice(index, 1);
                  ids.splice(targetIdx, 0, moved);
                  void onReorderRewards(ids);
                };

                if (isEditing) {
                  return (
                    <form
                      key={item.id}
                      onSubmit={handleSaveEdit}
                      className="silk-card space-y-3 rounded-md border-[#d9a648]/45 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-xs font-semibold uppercase tracking-wider text-[#f2cb79]">
                          Edit Reward
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="text-[#9e9687] hover:text-[#ece6d8]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="sm:col-span-2 rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-2.5 py-1.5 text-xs text-[#ece6d8] focus:border-[#d9a648] focus:outline-none"
                          required
                        />
                        <input
                          type="number"
                          min={5}
                          max={10000}
                          value={editCost}
                          onChange={(e) => setEditCost(Number(e.target.value))}
                          className="rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-2.5 py-1.5 font-mono text-xs text-[#d9a648] focus:border-[#d9a648] focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <select
                          value={editCategory}
                          onChange={(e) =>
                            handleCategoryChange(e.target.value as RewardCategory, true)
                          }
                          className="rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-2 py-1.5 text-xs text-[#ece6d8]"
                        >
                          <option value="irl">IRL Treat</option>
                          <option value="consumable">Consumable</option>
                          <option value="relic">Relic</option>
                        </select>
                        <select
                          value={editEffectType}
                          onChange={(e) =>
                            setEditEffectType(e.target.value as RewardEffectType)
                          }
                          className="rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-2 py-1.5 text-xs text-[#ece6d8]"
                        >
                          <option value="irl_treat">IRL Claim</option>
                          <option value="heal_full">Restore Full HP</option>
                          <option value="streak_shield">Overdue Shield</option>
                          <option value="rosary_boost">+35% Rosaries (3x)</option>
                          <option value="xp_boost">+40% XP (3x)</option>
                        </select>
                        <select
                          value={editIcon}
                          onChange={(e) => setEditIcon(e.target.value)}
                          className="rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-2 py-1.5 text-xs text-[#ece6d8]"
                        >
                          <option value="sparkles">Sparkles</option>
                          <option value="coffee">Coffee</option>
                          <option value="gamepad">Leisure</option>
                          <option value="heart">Vitality</option>
                          <option value="shield">Shield</option>
                          <option value="gem">Gem</option>
                          <option value="zap">Boost</option>
                        </select>
                      </div>

                      <input
                        type="text"
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Reward description..."
                        className="w-full rounded border border-[#dcd0b8]/20 bg-[#0b0d13] px-2.5 py-1.5 text-xs text-[#ece6d8] focus:border-[#d9a648] focus:outline-none"
                      />

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded border border-[#dcd0b8]/20 px-3 py-1 text-xs text-[#9e9687]"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="inline-flex items-center gap-1 rounded border border-[#4da87b]/60 bg-[#4da87b]/20 px-3 py-1 text-xs font-semibold text-[#82d9ad]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Save
                        </button>
                      </div>
                    </form>
                  );
                }

                return (
                  <div
                    key={item.id}
                    className="silk-card silk-card-hover flex flex-wrap items-center justify-between gap-3 rounded-md p-3.5"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[#dcd0b8]/15 bg-[#0b0d13]">
                        <RewardIcon icon={item.icon} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-sm font-semibold text-[#ece6d8]">
                            {item.title}
                          </h3>
                          <span className="rounded border border-[#dcd0b8]/15 px-1.5 py-0.2 text-[10px] uppercase text-[#9e9687]">
                            {item.category}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#9e9687]">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {manageMode && (
                        <>
                          <button
                            type="button"
                            disabled={busy || index === 0}
                            onClick={() => moveItem(-1)}
                            className="rounded border border-[#dcd0b8]/15 p-1.5 text-[#9e9687] transition hover:border-[#dcd0b8]/40 hover:text-[#ece6d8] disabled:opacity-30"
                            title="Move up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy || index === config.rewards_catalog.length - 1}
                            onClick={() => moveItem(1)}
                            className="rounded border border-[#dcd0b8]/15 p-1.5 text-[#9e9687] transition hover:border-[#dcd0b8]/40 hover:text-[#ece6d8] disabled:opacity-30"
                            title="Move down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => startEditing(item)}
                            className="rounded border border-[#dcd0b8]/15 p-1.5 text-[#9e9687] transition hover:border-[#dcd0b8]/40 hover:text-[#ece6d8]"
                            title="Edit reward"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>

                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  await onDeleteReward(item.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded border border-[#e45063]/65 bg-[#c9384a]/25 px-2 py-1 text-[11px] font-semibold text-[#f28a97] hover:bg-[#c9384a]/40"
                              >
                                Remove
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded border border-[#dcd0b8]/15 p-1 text-[#9e9687] hover:text-[#ece6d8]"
                                title="Cancel delete"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="rounded border border-[#dcd0b8]/15 p-1.5 text-[#9e9687] transition hover:border-[#c9384a]/60 hover:text-[#e45063]"
                              title="Delete reward"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        disabled={busy || !canAfford}
                        onClick={() => onRedeem(item.id)}
                        className={`inline-flex items-center gap-1.5 rounded border px-3 py-1.5 font-mono text-xs font-semibold transition ${
                          canAfford
                            ? "border-[#d9a648]/60 bg-[#d9a648]/15 text-[#f2cb79] hover:bg-[#d9a648]/25"
                            : "cursor-not-allowed border-[#dcd0b8]/10 bg-white/5 text-[#656058]"
                        }`}
                      >
                        <RosaryIcon className="h-3.5 w-3.5" />
                        {item.cost_rosaries}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Satchel (Inventory) */}
        <section className="space-y-3 lg:col-span-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-[#ece6d8]">
            <Backpack className="h-4 w-4 text-[#7ecad6]" />
            Satchel
          </h2>
          <FiligreeDivider />

          {inventory.items.length === 0 ? (
            <div className="silk-card rounded-md p-6 text-center text-xs text-[#9e9687]">
              Your satchel is empty. Exchange Rosaries at the Reward Shrine to store treats and perks here.
            </div>
          ) : (
            <div className="space-y-2.5">
              {inventory.items.map((entry) => (
                <div
                  key={entry.id}
                  className="silk-card flex items-center justify-between gap-3 rounded-md p-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-semibold text-[#ece6d8]">
                        {entry.title}
                      </span>
                      <span className="rounded bg-[#7ecad6]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#7ecad6]">
                        x{entry.quantity}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#9e9687]">
                      {entry.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUseItem(entry.id)}
                    className="shrink-0 rounded border border-[#4da87b]/55 bg-[#4da87b]/20 px-3 py-1.5 text-xs font-semibold text-[#82d9ad] transition hover:bg-[#4da87b]/30"
                  >
                    {entry.category === "irl" ? "Claim" : "Equip / Use"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
