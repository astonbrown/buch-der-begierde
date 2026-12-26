-- ============================================================================
-- 0001_align_schema.sql  —  Buch der Begierde · Book of Desire
-- Schema-Angleichung: Code  <->  Supabase
--
-- Einmal im Supabase-Dashboard ausführen:  SQL Editor  ->  New query  ->  Run.
-- Idempotent geschrieben (kann mehrfach ausgeführt werden, ohne Fehler zu
-- werfen): alle Spalten/Tabellen/Policy Verwendung von IF NOT EXISTS bzw.
-- DROP ... IF EXISTS.
--
-- Hintergrund:
--   * Der Frontend-Code (public/js/db.js, public/index.html) arbeitet gegen
--     die Tabelle `readers` mit der Identitätsspalte `cookie_id`.
--   * Die manuell angelegte `readers`-Tabelle fehlt jedoch nochan mehreren
--     Spalten, die db.js schreibt (id, user_id, last_active, fragmente,
--     aktuelle_seite, memory_state, eingaben).
--   * `device_diagnostics` (Geräteanalyse, analyse.html) fehlte komplett.
--
-- Hinweis RLS: Die Policies unten sind bewusst permissiv für `anon`
-- (Einfügen/Lesen/Schreiben), damit die anonyme Identität funktioniert —
-- analog zur eigenen device_diagnostics-Policy ("Allow anonymous inserts").
-- Für strengere Leserinnen-Privatsphäre später auf
--   USING (auth.uid() = user_id)
-- umstellen, sobald Anonymous-Sign-In + user_id verlässlich gefüllt sind.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) readers — Identitäts- & Fortschrittstabelle (Master-Prompt 12.1)
-- ----------------------------------------------------------------------------
create table if not exists public.readers (
  id uuid default gen_random_uuid(),
  cookie_id text,
  language varchar(15),
  status text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Fehlende Spalten ergänzen (idempotent).
alter table public.readers add column if not exists id uuid default gen_random_uuid();
alter table public.readers add column if not exists user_id uuid;
alter table public.readers add column if not exists last_active timestamptz;
alter table public.readers add column if not exists fragmente jsonb;
alter table public.readers add column if not exists aktuelle_seite integer;
alter table public.readers add column if not exists memory_state jsonb;
alter table public.readers add column if not exists eingaben jsonb;
-- Master-Prompt 12.1 (logical model) — optional, aber consistent halten:
alter table public.readers add column if not exists pseudonym text;
alter table public.readers add column if not exists completed_story_count integer default 0;
alter table public.readers add column if not exists contribution_unlocked_at timestamptz;

-- Primärschlüssel auf id (nur setzen, falls noch keiner existiert).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.readers'::regclass and contype = 'p'
  ) then
    alter table public.readers add constraint readers_pkey primary key (id);
  end if;
end $$;

-- Eindeutige Cookie-Identität (Schutz gegen Doppelzeilen bei Race).
create unique index if not exists readers_cookie_id_key
  on public.readers (cookie_id);

-- ----------------------------------------------------------------------------
-- 2) device_diagnostics — Geräteanalyse (analyse.html)
-- ----------------------------------------------------------------------------
create table if not exists public.device_diagnostics (
  id uuid default gen_random_uuid() primary key,
  created_at timestamptz default now() not null,
  status text,
  apis_supported smallint,
  apis_total smallint,
  browser text,
  os text,
  language varchar(15),
  cookies_enabled boolean,
  is_online boolean,
  screen_width integer,
  screen_height integer,
  viewport_width integer,
  viewport_height integer,
  color_depth smallint,
  pixel_ratio numeric(4,2),
  orientation varchar(20),
  cpu_cores smallint,
  ram_gb numeric(5,1),
  connection_type varchar(20),
  downlink_mbps numeric(6,2)
);

-- ----------------------------------------------------------------------------
-- 3) Row Level Security
-- ----------------------------------------------------------------------------
alter table public.readers enable row level security;
alter table public.device_diagnostics enable row level security;

-- Explizite Rechte (unabhängig von Default-Privileges):
grant select, insert, update on public.readers to anon, authenticated;
grant insert on public.device_diagnostics to anon, authenticated;

-- readers: anon darf eigene Zeile anlegen/lesen/aktualisieren (permissiv).
-- Bewusst OHNE DELETE-Policy: Memory-Reset läuft als Soft-UPDATE (siehe db.js
-- clearMemoryState) — entspricht der Projektentscheidung.
drop policy if exists "readers_anon_select" on public.readers;
create policy "readers_anon_select"
  on public.readers for select
  to anon, authenticated using (true);

drop policy if exists "readers_anon_insert" on public.readers;
create policy "readers_anon_insert"
  on public.readers for insert
  to anon, authenticated with check (true);

drop policy if exists "readers_anon_update" on public.readers;
create policy "readers_anon_update"
  on public.readers for update
  to anon, authenticated using (true) with check (true);

-- device_diagnostics: Jeder Besucher darf Diagnosedaten einfügen (INSERT),
-- aber keine fremden Daten lesen (keine SELECT-Policy für anon).
drop policy if exists "Allow anonymous inserts" on public.device_diagnostics;
create policy "Allow anonymous inserts"
  on public.device_diagnostics
  for insert
  to anon, authenticated
  with check (true);