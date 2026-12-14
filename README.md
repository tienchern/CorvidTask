# Wishboard & Loom — Gamified Quest & Notion-Synced Task App

A dark, moody gamified Wishboard, Loom Pomodoro focus timer, reward shrine, and two-way Notion sync engine built with **Next.js (App Router, TypeScript)**, **Supabase (Postgres + Auth)**, and a dedicated **Hermes Agent API (`/api/agent/*`)**.

## Features

- **Server-Authoritative Architecture**: All game state math, quest transitions, Pomodoro rewards, and Notion syncs run in Next.js API routes using `SUPABASE_SERVICE_ROLE_KEY`. Browser UI and agents never write directly to Postgres.
- **Dark Wishboard UI**: Slate-obsidian aesthetic with Vitality gems, Rosaries (currency), XP progression, and 4 quest archetypes:
  - **Main Wish (`main`)**: High-reward major objectives.
  - **Boss Trial (`boss`)**: High-difficulty tasks with a **Boss HP** bar damaged by bound Pomodoro sessions.
  - **Daily Rite (`daily`)**: Streak-building daily habits auto-reset on daily `/api/agent/tick`.
  - **Side Wish (`side`)**: Standard tasks & Notion items.
- **Loom (Pomodoro System)**: Server-tracked Focus, Short Break, and Long Break cycles bound to active wishes. Completing focus cycles awards XP, Rosaries, restores Vitality (`>=20m`), and reduces Boss HP.
- **Reward Shrine & Satchel**: Redeem Rosaries for customizable IRL rewards (coffee, gaming hour, feast) or perks (*Vitality Tonic*, *Aegis Charm* shield, *Gilded Brooch*, *Focus Lens*).
- **Flexible Notion Sync Engine**: Schema-agnostic `notion_sources` registry with incremental pulls (`last_edited_time > last_synced_at`) and non-blocking two-way pushes.
- **PWA Ready**: Web manifest, standalone mobile layout, and service worker (`/sw.js`) for phone home-screen installation.

## Setup

### 1. Supabase Database
Run the SQL migration in [supabase/migrations/001_initial_schema.sql](supabase/migrations/001_initial_schema.sql) in your Supabase SQL Editor to create `notion_sources`, `quests`, `player_state`, `event_log`, triggers, and strict RLS policies.

### 2. Environment Variables
Copy `.env.example` to `.env.local` and configure:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OWNER_EMAIL` and/or `OWNER_USER_ID` (single-owner allowlist)
- `NOTION_API_KEY` (Notion integration token; share target Notion DBs with your integration)
- `HERMES_API_KEY` (generate with `openssl rand -hex 32`)

For local UI previewing before configuring Supabase OAuth/Magic Link, you may temporarily set `DEV_BYPASS_AUTH=true` in `.env.local` (ignored in production).

### 3. Run Locally & Verify
```bash
npm install
npm run test
npm run typecheck
npm run build
npm run dev
```

## Hermes Agent API (`/api/agent/*`)
Authenticate requests with `Authorization: Bearer <HERMES_API_KEY>`:
- `GET /api/agent/health`
- `GET /api/agent/state` | `PATCH /api/agent/state` | `POST /api/agent/state/reset`
- `GET /api/agent/quests` | `POST /api/agent/quests` | `DELETE /api/agent/quests?source=notion`
- `POST /api/agent/quests/upsert-notion` | `POST /api/agent/quests/delete-notion`
- `PATCH /api/agent/quests/:id` | `DELETE /api/agent/quests/:id`
- `POST /api/agent/quests/:id/complete`
- `POST /api/agent/quests/:id/fail`
- `GET /api/agent/rewards` | `POST /api/agent/rewards`
- `PATCH /api/agent/rewards/:id` | `DELETE /api/agent/rewards/:id`
- `POST /api/agent/rewards/redeem` | `POST /api/agent/rewards/use`
- `POST /api/agent/sync/notion`
- `GET /api/agent/sources` | `POST /api/agent/sources`
- `POST /api/agent/tick` | `POST /api/agent/freeze`
- `GET /api/agent/events`
