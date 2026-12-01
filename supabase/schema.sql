-- Run this once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
create table if not exists pledges (
  id text primary key,
  created_at timestamptz not null default now(),
  data jsonb not null
);

create table if not exists declines (
  id text primary key,
  created_at timestamptz not null default now(),
  data jsonb not null
);

-- The app talks to these tables only from its server, using the service key, so public access stays off.
alter table pledges enable row level security;
alter table declines enable row level security;

-- Settings that staff change in the app: AppCyclers' price table and the native-speaker translations.
create table if not exists kv (
  key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table kv enable row level security;
