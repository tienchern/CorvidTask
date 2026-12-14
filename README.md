# Wishboard & Loom — Gamified Quest & Notion-Synced Task App

A dark, moody gamified **Wishboard**, **Loom** Pomodoro focus timer, **Reward Shrine**, and two-way **Notion** sync engine built with **Next.js (App Router, TypeScript)**, **Supabase (Postgres + Auth)**, and a dedicated **Hermes Agent API (`/api/agent/*`)**.

---

## 1. Architecture & Data Model

### Server-Authoritative Design
All game state math, quest transitions, Pomodoro sessions, reward redemptions, and Notion syncs execute inside Next.js API routes using `SUPABASE_SERVICE_ROLE_KEY`. Row Level Security (RLS) is enabled on all Postgres tables with no public/anon write policies—neither the browser UI (`/api/ui/*`) nor external agents (`/api/agent/*`) write directly to the database.

### Postgres Tables (`supabase/migrations/001_initial_schema.sql`)
- **`notion_sources`**: Dynamic Notion DB registry (`notion_db_id`, `label`, `property_map` JSONB, `default_game_config` JSONB, `sync_enabled`, `last_synced_at`).
- **`quests`**: Unified store for both `native` quests and `notion`-synced items (`source`, `notion_page_id`, `notion_source_id`, `title`, `description`, `status`, `due_at`, `tags`, `quest_type`, `game_data` JSONB, `notion_last_edited_at`, `completed_at`).
- **`player_state`**: Single-user extensible game state stored in three JSONB columns:
  - `stats`: `level`, `xp`, `xp_to_next`, `hp`, `max_hp`, `rosaries`, `silk`, `max_silk`, `streak_days`, `best_streak_days`, `quests_completed`, `bosses_vanquished`, `pomodoros_completed`, `focus_minutes_total`, `rank_title`, `last_active_date`, `last_daily_reset_date`, `last_tick_at`.
  - `inventory`: `items` (owned unredeemed treats/consumables/relics) and `buffs` (equipped multi-use effects).
  - `config`: Pomodoro durations, `active_pomodoro` server timestamp state, `rewards_catalog`, `overdue_hp_penalty`, `daily_reset_hour`, and `freeze_mode`.
- **`event_log`**: Append-only audit log (`event_type`, `actor` in `user | hermes | sync | cron`, `quest_id`, `payload` JSONB, `created_at`).

---

## 2. Game Mechanics

### Quest Archetypes & Difficulty Scaling
Quests have 4 primary types and a **1★–5★ difficulty scale** (`0.50x` to `3.50x`, a 7× spread):

| Difficulty | Multiplier |
| :--- | :--- |
| ★☆☆☆☆ (1★) | `0.50x` |
| ★★☆☆☆ (2★) | `1.00x` (baseline) |
| ★★★☆☆ (3★) | `1.60x` |
| ★★★★☆ (4★) | `2.40x` |
| ★★★★★ (5★) | `3.50x` |

Base rewards at **2★ (`1.00x`)**:

| Quest Type | Label | Base XP | Base Rosaries | Base Silk | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `daily` | Daily Rite | 20 | 10 | 10 | Native dailies auto-reset to `active` on the next UTC day's tick |
| `side` | Side Wish | 50 | 30 | 15 | Standard tasks & synced items |
| `main` | Main Wish | 140 | 90 | 30 | Major objectives (e.g. `224 XP / 144 Rosaries` at 3★) |
| `boss` | Boss Trial | 320 | 220 | 50 | Defaults to `boss_max_hp = 50 + difficulty × 50` (modifiable per Boss); clearing heals `+1 HP` |

- **Forsaking / Failing (`fail`):** Deals `1 HP` damage (`daily`/`side`) or `2 HP` (`main`/`boss`), unless absorbed by an active **Aegis Charm**.
- **Boss HP Cycle Behavior:** When a bound Loom focus session reduces a Boss Trial's `boss_hp` to `0`, it triggers a **Boss Cycle Break** (`+40 XP`, `+30 Rosaries`, `+15 Silk` bonus), increments `boss_cycles_completed`, and resets `boss_hp` back to `boss_max_hp`. The Boss task stays `active` (and does **not** push `"✓"` to Notion) until you manually fulfill/complete it.
- **Boss Subtasks (`parent_boss_id`):** Main and Side quests can be linked under a Boss Trial (`game_data.parent_boss_id`). Boss cards display a `Subtasks: X/Y` progress pill that expands into a list of clickable links to jump to, fulfill, or unlink subtasks.

### Progression, Vitality (`HP`), Rosaries, & Silk
- **XP & Leveling:** XP needed for the next level is `round(100 × 1.22^(level - 1))` (`100 XP` for Lv 1 → 2). Leveling up grants `+1 max_hp` (capped at `12`), restores `hp = max_hp` and `silk = max_silk`, and updates `rank_title`:
  - Lv 1–2: **Apprentice** · Lv 3–5: **Wayfarer** · Lv 6–9: **Vanguard** · Lv 10–14: **Ascendant** · Lv 15+: **Sovereign**
- **Vitality (`HP`) Depletion:** Starts at `5/5`. If `hp <= 0`, you enter recovery: `15%` of your `rosaries` are lost and `hp` resets to `max(2, floor(max_hp / 2))`.
- **Rosaries:** Spendable currency used in the **Reward Shrine**.
- **Silk & Silk Arts:** Focus Charge meter (`0` to `max_silk` = `100`) earned from quests and Loom cycles and refilled on level-up. Spend Silk in the HUD or **Loom → Silk Arts** (or `POST /api/agent/silk`):
  - **Bind Vitality (`50 Silk`):** Restore `+1 HP` when below `max_hp` (also available via `POST /api/agent/bind`).
  - **Rosary Surge (`40 Silk`):** Grants `+35% Rosaries` on your next 2 quest or Focus completions.
  - **Insight Surge (`40 Silk`):** Grants `+40% XP` on your next 2 quest or Focus completions.
  - **Boss Rend (`60 Silk`):** Deals `35 HP` damage directly to an active Boss Trial (triggering a Boss Cycle Break if depleted).

### Loom (Pomodoro Focus Timer)
- **Server-Persisted Timer:** Starting a session records `active_pomodoro` (`mode`, `duration_minutes`, `started_at`, `ends_at`, optional `quest_id`) in `player_state.config` so timers survive page reloads and device switches.
- **Focus Rewards** (scaled by `durationMinutes / 25`, accurately previewed in **Projected Yield** including active buffs and upcoming Boss Cycle Break bonuses):
  - `max(8, round(30 × ratio))` XP, `max(5, round(20 × ratio))` Rosaries, and `max(6, round(20 × ratio))` Silk (HP healing uses Silk Bind / consumables rather than passive timer completion).
  - **Bound Quest Work Log:** Increments `game_data.pomodoro_sessions_completed`, `game_data.pomodoro_minutes_logged`, and appends a timestamped entry to `game_data.work_log` (expandable directly on each task card), plus logs a `pomodoro_completed` event with `quest_id` in `event_log`. For `boss` quests, deals `max(15, round(durationMinutes × 1.6))` Boss HP damage (`40` damage per 25m session).
- **Breaks:** Short and Long breaks grant `+5 Silk`.

### Reward Shrine & Satchel
- **Manageable Catalog:** Add custom rewards (**Forge Reward**), edit existing titles/costs/categories/effects/icons, or delete rewards (**Manage** toggle in UI or `/api/agent/rewards*`).
- **Default Items:**
  - *IRL Treats:* **Artisan Brew** (`45`), **Leisure Hour** (`90`), **Feast Night** (`220`)
  - *Consumables / Relics:* **Vitality Tonic** (`40`, full HP heal), **Aegis Charm** (`75`, 1-use `streak_shield`), **Gilded Brooch** (`85`, `+35% Rosaries` for 3 completions), **Focus Lens** (`95`, `+40% XP` for 3 completions).
- Purchased items wait in your **Satchel** (`inventory.items`) until you click **Claim** or **Equip / Use**.

### Streaks, Daily Engine Tick, & Freeze Mode
- **Streaks:** Completing any quest or Focus session updates `streak_days` once per UTC day.
- **Tick (`POST /api/agent/tick`):** Idempotent periodic check that resets yesterday's completed `native` dailies back to `active`, checks missed streak days (broken unless shielded by an `Aegis Charm`), and applies `1 HP` penalty once per newly overdue active quest (`game_data.overdue_penalized_at`).
- **Freeze Mode:** Activated from the top HUD **Freeze** button or `POST /api/agent/freeze` (with optional `reason` and auto-resume `until` date). While active, `tick` skips streak breaks, daily resets, and overdue HP penalties.

---

## 3. Notion Sync Engine

- **Schema-Agnostic Mapping:** `notion_sources.property_map` supports custom column names including empty-string `""` status columns (e.g. `select` with `"✓"`). Date-only `YYYY-MM-DD` due dates normalize to `YYYY-MM-DDT23:59:59.000Z`.
- **Assignments & Relations:** Resolves `Course`, `Project`, and `Category` relation page titles (cached per sync run) into `tags`, and auto-tags `Assignments` titles matching `midterm`, `final exam`, `final:`, or `exam` as `quest_type = 'boss'`.
- **Archived, Backfill, & Pruning:**
  - Pages with `archived`, `in_trash`, or an `Archived` checkbox set to `true` are never inserted new, and existing `active` rows are marked `archived` without HP penalty.
  - On initial sync (`last_synced_at == null`), already-completed (`"✓"`) rows are skipped so historical tasks do not inflate stats.
  - Deleted/trashed Notion pages are pruned from `quests` without altering `player_state`.
- **Two-Way Push:** Completing, reopening, or editing a `source = 'notion'` quest in the UI or via `PATCH /api/agent/quests/:id` pushes changes back to Notion asynchronously (recording any API error in `event_log` without failing the action).

---

## 4. Setup & Deployment

### 1. Supabase Database
Run [supabase/migrations/001_initial_schema.sql](supabase/migrations/001_initial_schema.sql) in your Supabase SQL Editor.

### 2. Environment Variables
Copy [.env.example](.env.example) to `.env.local` (and configure the same keys in Vercel):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OWNER_EMAIL` and/or `OWNER_USER_ID` (single-owner allowlist)
- `NOTION_API_KEY` (share target Notion DBs with your integration)
- `HERMES_API_KEY` (generate with `openssl rand -hex 32`)
- `NEXT_PUBLIC_APP_URL` (`http://localhost:3000` locally, or your `https://*.vercel.app` domain)

For local UI previewing before configuring Supabase Auth, set `DEV_BYPASS_AUTH=true` in `.env.local` (ignored in production).

### 3. Run Locally & Verify
```bash
npm install
npm run test
npm run typecheck
npm run lint
npm run build
npm run dev
```

---

## 5. Hermes Agent API (`/api/agent/*`)
Authenticate all requests with `Authorization: Bearer <HERMES_API_KEY>`. All endpoints return `{ "ok": true, "data": ... }` or `{ "ok": false, "error": "..." }`:

- `GET /api/agent/health` — DB connectivity & `last_synced_at` per Notion source
- `GET /api/agent/state` — `player_state` + `active_count`, `due_today_count`, `overdue_count`
- `PATCH /api/agent/state` — Deep-merge partial `stats`, `inventory`, or `config`
- `POST /api/agent/state/reset` — Reset `stats` to Lv 1 defaults & clear `inventory` (preserving `config`)
- `GET /api/agent/quests` — Filter by `status`, `source`, `quest_type`, `tag`, `due_before`, `limit`
- `POST /api/agent/quests` — Create native quest or push to Notion (`push_to_notion_source_id`)
- `DELETE /api/agent/quests?source=notion` — Clear all Notion quests (optional `&reset_hp=true`)
- `POST /api/agent/quests/upsert-notion` — Batch/single upsert from external Notion sync (skips rewards on initial completed/archived)
- `POST /api/agent/quests/delete-notion` — Delete Notion quests by `{ notion_page_ids: string[] }`
- `PATCH /api/agent/quests/:id` | `DELETE /api/agent/quests/:id`
- `POST /api/agent/quests/:id/complete` | `POST /api/agent/quests/:id/fail`
- `GET /api/agent/rewards` | `POST /api/agent/rewards`
- `PATCH /api/agent/rewards/:id` | `DELETE /api/agent/rewards/:id`
- `POST /api/agent/rewards/redeem` | `POST /api/agent/rewards/use`
- `POST /api/agent/sync/notion` — Manual incremental pull + prune + pending push retry
- `GET /api/agent/sources` | `POST /api/agent/sources`
- `POST /api/agent/tick` — Daily reset, streak check, and overdue check
- `POST /api/agent/bind` — Spend 50 Silk to mend `+1 HP`
- `POST /api/agent/silk` — Cast any Silk Art (`{ ability_id, quest_id? }`)
- `POST /api/agent/freeze` — Toggle Vacation/Freeze Mode (`{ enabled, reason?, until? }`)
- `GET /api/agent/events` — Recent `event_log` rows (`limit`, `since`)
