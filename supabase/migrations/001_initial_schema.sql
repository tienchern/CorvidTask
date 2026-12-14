-- Silkbound Quests — Initial Postgres Schema
-- Server-authoritative design: RLS enabled on all tables with no anon/authenticated write policies.
-- Next.js API routes use SUPABASE_SERVICE_ROLE_KEY server-side.

create extension if not exists pgcrypto;

-- 1. Dynamic Notion DB Registry
create table if not exists public.notion_sources (
  id uuid primary key default gen_random_uuid(),
  notion_db_id text not null unique,
  label text not null,
  property_map jsonb not null default '{}'::jsonb,
  default_game_config jsonb not null default '{}'::jsonb,
  sync_enabled boolean not null default true,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Unified Task / Quest Store
create table if not exists public.quests (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'native' check (source in ('notion', 'native')),
  notion_page_id text unique,
  notion_source_id uuid references public.notion_sources(id) on delete set null,
  title text not null,
  description text,
  status text not null default 'active' check (status in ('active', 'completed', 'failed', 'archived')),
  due_at timestamptz,
  tags text[] not null default '{}'::text[],
  quest_type text not null default 'side',
  game_data jsonb not null default '{}'::jsonb,
  notion_last_edited_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_quests_status_due on public.quests (status, due_at asc nulls last);
create index if not exists idx_quests_source on public.quests (source);
create index if not exists idx_quests_quest_type on public.quests (quest_type);
create index if not exists idx_quests_notion_source_id on public.quests (notion_source_id);
create index if not exists idx_quests_tags on public.quests using gin (tags);

-- 3. Single-User Extensible Game State
create table if not exists public.player_state (
  id uuid primary key default gen_random_uuid(),
  stats jsonb not null default '{}'::jsonb,
  inventory jsonb not null default '{"items":[],"buffs":[]}'::jsonb,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 4. Append-Only Audit & Mechanics History
create table if not exists public.event_log (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  actor text not null check (actor in ('user', 'hermes', 'sync', 'cron')),
  quest_id uuid references public.quests(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_event_log_created_at on public.event_log (created_at desc);
create index if not exists idx_event_log_quest_id on public.event_log (quest_id);
create index if not exists idx_event_log_event_type on public.event_log (event_type);

-- Updated-at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_notion_sources_updated_at on public.notion_sources;
create trigger trg_notion_sources_updated_at
  before update on public.notion_sources
  for each row execute function public.set_updated_at();

drop trigger if exists trg_quests_updated_at on public.quests;
create trigger trg_quests_updated_at
  before update on public.quests
  for each row execute function public.set_updated_at();

drop trigger if exists trg_player_state_updated_at on public.player_state;
create trigger trg_player_state_updated_at
  before update on public.player_state
  for each row execute function public.set_updated_at();

-- Strict Server-Authoritative RLS: block direct browser/anon access
alter table public.notion_sources enable row level security;
alter table public.quests enable row level security;
alter table public.player_state enable row level security;
alter table public.event_log enable row level security;
