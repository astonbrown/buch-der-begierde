-- ============================================================================
-- 0002_eintraege_zaehler.sql  —  Buch der Begierde · Book of Desire
-- Eintrags-Zähler: wie oft wurde ein Cookie bereits verzeichnet?
--
-- Einmal im Supabase-Dashboard ausführen:  SQL Editor  ->  New query  ->  Run.
-- Idempotent geschrieben (kann mehrfach ausgeführt werden, ohne Fehler zu
-- werfen): alle Änderungen mit IF NOT EXISTS / CREATE OR REPLACE.
--
-- Hintergrund:
--   * Die Einstiegsseite (public/index.html) soll nach dem Zählerstand
--     grüssen:
--       1 Eintrag   ->  "Hallo Gast"
--       >1 Einträge ->  "Hallo Leserin"
--   * Gezählt wird ATOMAR in der RPC-Funktion registriere_besuch():
--     pro Aufruf wird der Zähler für genau dieses Cookie um 1 erhöht
--     (Upsert auf dem Unique-Index readers_cookie_id_key aus 0001 —
--     damit gibt es genau eine Zeile pro Cookie, der Zähler steht
--     als Spalte `eintraege` in dieser Zeile).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Zählerspalte (+ defensive Ergänzungen, falls die Tabelle vor 0001 existierte)
-- ----------------------------------------------------------------------------
alter table public.readers add column if not exists eintraege integer not null default 0;
alter table public.readers add column if not exists updated_at timestamptz default now();
alter table public.readers add column if not exists last_active timestamptz;

-- Der Upsert unten braucht den Unique-Index auf cookie_id (aus 0001).
create unique index if not exists readers_cookie_id_key
  on public.readers (cookie_id);

-- ----------------------------------------------------------------------------
-- 2) RPC: Eintrag zählen — pro Aufruf +1 für das übergebene Cookie
-- ----------------------------------------------------------------------------
-- security definer: umgeht RLS bewusst. Die Funktion kann nur die eine Zeile
-- erhöhen, die durch den übergebenen Cookie-Wert identifiziert wird (Unique-
-- Index) — fremde Zeilen bleiben unberührt.
create or replace function public.registriere_besuch(p_cookie_id text)
returns integer
language sql
security definer
set search_path = public
as $$
  insert into public.readers (cookie_id, eintraege, last_active)
  values (p_cookie_id, 1, now())
  on conflict (cookie_id) do update
    set eintraege  = public.readers.eintraege + 1,
        last_active = now(),
        updated_at  = now()
  returning public.readers.eintraege;
$$;

grant execute on function public.registriere_besuch(text) to anon, authenticated;