# Silkbound — Gamified Quest & Notion-Synced Task App

A dark, *Hollow Knight: Silksong*-inspired gamified quest ledger, Pomodoro focus loom, reward shrine, and two-way Notion sync engine built with **Next.js (App Router, TypeScript)**, **Supabase (Postgres + Auth)**, and a dedicated **Hermes Agent API (`/api/agent/*`)**.

## Features

- **Server-Authoritative Architecture**: All game state math, quest transitions, Pomodoro rewards, and Notion syncs run in Next.js API routes using `SUPABASE_SERVICE_ROLE_KEY`. Browser UI and agents never write directly to Postgres.
- **Silksong Wishboard UI**: Dark obsidian aesthetic with ornate filigree, Shell Masks (HP), Rosaries (currency), Silk, XP progression, and 4 quest archetypes:
  - **Wayfarer (`main`)**: High-reward major objectives.
  - **Apex Trial (`boss`)**: High-difficulty tasks with a **Boss HP** bar damaged by bound Pomodoro sessions.
  - **Pilgrim Rite (`daily`)**: Streak-building daily habits auto-reset on daily `/api/agent/tick`.
  - **Side Wish (`side`)**: Standard tasks & Notion items.
- **The Silk Loom (Pomodoro System)**: Server-tracked Focus, Bench Rest, and Sanctuary Rest cycles bound to active quests. Completing focus cycles awards XP, Rosaries, Silk, heals 1 Shell Mask (>=20m), and deals Boss HP damage.
- **Bellhart Merchant & Satchel (Rewards)**: Redeem Rosaries for customizable IRL rewards (coffee, gaming hour, feast) or RPG relics (*Shell Balm*, *Fractured Mask* shield, *Magnetite Brooch*, *Gilded Silk Spool*).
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
- `GET /api/agent/state`
- `GET /api/agent/quests` | `POST /api/agent/quests`
- `PATCH /api/agent/quests/:id`
- `POST /api/agent/quests/:id/complete`
- `POST /api/agent/quests/:id/fail`
- `POST /api/agent/sync/notion`
- `GET /api/agent/sources` | `POST /api/agent/sources`
- `POST /api/agent/tick`
- `GET /api/agent/events`
