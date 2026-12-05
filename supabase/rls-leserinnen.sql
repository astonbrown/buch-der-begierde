-- ============================================================
-- RLS für public.leserinnen — Buch der Begierde (v0.6.0)
-- Projekt: mntjworywbkfpwvakieq
--
-- VORAUSSETZUNG (einmalig im Dashboard):
--   Authentication → Sign In / Providers → Anonymous → Enable
--   (Ohne Anonymous Sign-In kann auth.uid() nie gesetzt werden —
--    die App läuft dann weiterhin im Graceful-Fallback lokal.)
--
-- DANACH dieses Skript im SQL Editor ausführen.
--
-- Wirkung:
--   - Jeder Browser erhält eine anonyme Auth-IDentität (auth.uid()).
--   - Zeilen sind nur für den Eigentümer lesbar/schreibbar.
--   - Alte Zeilen (user_id = NULL) werden für alle Clients
--     unsichtbar — gewollt: sie waren vorher öffentlich lesbar.
--     Wer seine alten Eingaben behält, muss sie einmalig von Hand
--     dem neuen user_id zuordnen (Service-Role-Key).
-- ============================================================

-- 1) Spalte für die Eigentümer-Zuordnung
alter table if exists public.leserinnen
    add column if not exists user_id uuid;

-- Index für schnelle Eigentümer-Abfragen
create index if not exists leserinnen_user_id_idx
    on public.leserinnen (user_id);

-- 2) RLS aktivieren
alter table public.leserinnen enable row level security;

-- 3) Alle vorhandenen Policies der Tabelle entfernen
--    (idempotent; öffnet nichts, schließt nur alte/weite zu)
do $$
declare p record;
begin
    for p in
        select policyname
        from pg_policies
        where schemaname = 'public' and tablename = 'leserinnen'
    loop
        execute format('drop policy if exists %I on public.leserinnen', p.policyname);
    end loop;
end $$;

-- 4) Strict per-user policies: nur eigene Zeilen
create policy leserinnen_select_own on public.leserinnen
    for select
    using (auth.uid() = user_id);

create policy leserinnen_insert_own on public.leserinnen
    for insert
    with check (auth.uid() = user_id);

create policy leserinnen_update_own on public.leserinnen
    for update
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

-- 5) Keine Delete-Policy bewusst:
--    Löschen soll mit dem öffentlichen Anon-Key nicht möglich sein.

-- ============================================================
-- Verifikation (optional, nach dem Ausführen):
--   select policyname, cmd from pg_policies
--   where schemaname = 'public' and tablename = 'leserinnen';
-- Erwartet: drei Policies (select/insert/update), keine offene.
-- ============================================================