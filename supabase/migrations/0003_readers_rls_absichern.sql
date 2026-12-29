-- ============================================================================
-- 0003_readers_rls_absichern.sql  —  Buch der Begierde · Book of Desire
-- Absicherung der Leser-Datenbank: Zugriff nur auf die eigene Identität
--
-- Einmal im Supabase-Dashboard ausführen:  SQL Editor  ->  New query  ->  Run.
-- Idempotent geschrieben (kann mehrfach ausgeführt werden, ohne Fehler zu
-- werfen): drop policy if exists / create index if not exists /
-- create or replace function.
--
-- Problem (aus 0001): Die Policies `readers_anon_select` und
-- `readers_anon_update` erlauben mit using (true) JEDEM anonymen Client das
-- Lesen und Ändern JEDER readers-Zeile. Über den öffentlichen Anon-Key wäre
-- somit auch das Lesen/Aendern fremder Leser-Daten möglich.
--
-- Lösung — warum Cookie-Identität per RLS NICHT erzwingbar ist:
--   * Der Anon-Key ist öffentlich (Frontend-Konfiguration) und der Browser
--     spricht die Supabase-REST-API direkt an. Ein Cookie wird dabei nie
--     an den Server übertragen — RLS/PostgREST sieht ausschließlich das JWT.
--   * Jeder Client könnte beliebige cookie_id-Werte senden; eine Policy
--     könnte diese nicht verifizieren. Die Cookie-Identität ist daher
--     Vertrauens-, keine Sicherheits-Grenze.
--   * Server-seitige Identität = Supabase Anonymous Sign-In: Jeder Browser
--     erhält eine vom Server signierte Identität (auth.uid() aus dem JWT),
--     die RLS sicher prüfen kann. Die Frontend-Codebasis (supabase.service.js)
--     ruft signInAnonymously bereits auf; diese Migration macht sie zur
--     Pflicht-Grundlage für alle Zeilenzugriffe.
--
-- WICHTIG — Projekteinstellung nötig (einmalig im Dashboard):
--   Authentication -> Sign In / Providers -> "Anonymous" AKTIVIEREN.
--   Solange Anonymous Sign-In deaktiviert ist, läuft die Website bewusst in den
--   lokalen Fallback-Modus (Ehrlichkeitsklausel aus config.service.js),
--   statt Daten fremden oder falschen Zeilen zuzuordnen.
--
-- Änderungen:
--   1. readers: permissive Anon-Policies (using true) ersetzt durch
--      Identitäts-Policies (select/insert/update nur bei user_id = auth.uid()).
--      Requests ohne JWT (Rolle `anon`) bekommen damit gar keine Policy und
--      damit default-deny — genau gewünscht.
--   2. Unique-Index auf user_id: eine Zeile pro Identität. (NULL-Werte sind
--      in Postgres Unique-Indizes beliebig oft erlaubt — Legacy-Zeilen ohne
--      user_id bleiben davon unberührt.)
--   3. RPC vereinnahme_leserin(p_cookie_id): übernimmt eine bestehende
--      Cookie-Zeile auf die Auth-Identität des Browsers (Migration der
--      bisherigen Daten + Recovery nach localStorage-Reset bei erhaltenem
--      Cookie). Vertrauensmodell: Wer den Cookie-Wert vorlegen kann, ist
--      diese Identität — genau wie im bisherigen Cookie-Modell; die Werte
--      sind hochrelevant (UUID bzw. ~36 Bit Zufall).
--   4. RPC registriere_besuch: verlangt jetzt auth.uid() (server-signierte
--      Identität) und zählt weiterhin cookie-keyed weiter (Bestandserhaltung:
--      vorhandene Zählerzeilen werden weitergeführt statt verwaist).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Unique-Index auf user_id — genau eine Zeile pro Identität
-- ----------------------------------------------------------------------------
-- Hinweis: Sollten bereits doppelte user_id-Werte existieren (z. B. aus
-- früheren anonymen Versuchen), schlägt die Index-Erstellung fehl. Dann erst
-- bereinigen: select user_id, count(*) from public.readers
-- where user_id is not null group by user_id having count(*) > 1;
create unique index if not exists readers_user_id_key
  on public.readers (user_id);

-- ----------------------------------------------------------------------------
-- 2) RLS-Policies: nur die eigene Zeile (Rolle `authenticated` = inkl.
--    Anonymous-Sign-In-Nutzer; Rolle `anon` ohne JWT bleibt default-deny)
-- ----------------------------------------------------------------------------
drop policy if exists "readers_anon_select" on public.readers;
drop policy if exists "readers_anon_insert" on public.readers;
drop policy if exists "readers_anon_update" on public.readers;

create policy "readers_own_select"
  on public.readers for select
  to authenticated using (user_id = auth.uid());

create policy "readers_own_insert"
  on public.readers for insert
  to authenticated with check (user_id = auth.uid());

create policy "readers_own_update"
  on public.readers for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- bewusst KEINE delete-Policy (Soft-Reset als UPDATE, wie in 0001 dokumentiert)

-- ----------------------------------------------------------------------------
-- 3) RPC: Cookie-Zeile auf die Auth-Identität vereinnahmen
-- ----------------------------------------------------------------------------
-- Übernimmt genau die Zeile, deren cookie_id übergeben wird (Unique-Index
-- readers_cookie_id_key garantiert: höchstens eine Zeile). So wandern
-- Bestandsdaten aus der Cookie-Zeit auf die server-signierte Identität,
-- und ein Browser mit gelöschtem localStorage (aber erhaltenem Cookie)
-- findet seine Zeile wieder.
create or replace function public.vereinnahme_leserin(p_cookie_id text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'vereinnahme_leserin benötigt eine identifizierte Identität (Anonymous Sign-In im Supabase-Dashboard aktivieren)';
  end if;
  if p_cookie_id is null or p_cookie_id = '' then
    raise exception 'vereinnahme_leserin benötigt eine Cookie-ID';
  end if;

  update public.readers
     set user_id = v_uid,
         updated_at = now()
   where cookie_id = p_cookie_id
   returning id into v_id;

  return v_id;
end;
$$;

grant execute on function public.vereinnahme_leserin(text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4) RPC: Eintrag zählen — jetzt mit server-signierter Identität
-- ----------------------------------------------------------------------------
-- Signature bleibt registriere_besuch(text) (Abwärtskompatibilität für
-- bestehende Aufrufer, z. B. entry-counter.js). Der übergebene cookie_id
-- bleibt Zeilenschlüssel (Bestandserhaltung); die Identität stammt jetzt
-- aber aus auth.uid() statt aus dem Client-Parameter.
-- (DROP vorangehend, damit der Sprachwechsel sql -> plpgsql universally
-- funktioniert; Execute-Grants werden direkt darunter neu gesetzt.)
drop function if exists public.registriere_besuch(text);
create function public.registriere_besuch(p_cookie_id text default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_cookie text;
  v_eintraege integer;
begin
  if v_uid is null then
    raise exception 'registriere_besuch benötigt eine identifizierte Identität (Anonymous Sign-In im Supabase-Dashboard aktivieren)';
  end if;

  -- Zeilenschlüssel bleibt die Cookie-ID: vorhandene Zählerzeilen werden
  -- weitergeführt; ohne Übergabe dient die Auth-Identität als Schlüssel.
  v_cookie := coalesce(nullif(p_cookie_id, ''), v_uid::text);

  insert into public.readers (user_id, cookie_id, eintraege, last_active)
  values (v_uid, v_cookie, 1, now())
  on conflict (cookie_id) do update
    set eintraege  = public.readers.eintraege + 1,
        last_active = now(),
        updated_at  = now()
  returning public.readers.eintraege into v_eintraege;

  return v_eintraege;
end;
$$;

grant execute on function public.registriere_besuch(text) to anon, authenticated;