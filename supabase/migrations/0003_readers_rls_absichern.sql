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
--      Cookie). Sicherheits-Prädikat im UPDATE: nur Zeilen, die entweder
--      noch keiner user_id zugeordnet sind (user_id IS NULL) oder bereits
--      der aufrufenden auth.uid() gehören, werden übertragen. Zeilen mit
--      fremder user_id werden NIEMALS überschrieben; die Reaktion auf
--      "Cookie-ID existiert nicht" und "Cookie-ID gehört fremd" ist
--      identisch (return NULL) — kein Enumeration-Oracle.
--   4. RPC registriere_besuch: Zählerzeile ist jetzt server-seitig
--      identifiziert — genau eine Zeile pro auth.uid() (Unique-Index
--      readers_user_id_key) — statt client-gesteuert über cookie_id.
--      p_cookie_id bleibt für Abwärtskompatibilität erhalten und dient
--      ausschließlich der Bestandserhaltung: eine unverwaltete Legacy-
--      Zählerzeile aus der Cookie-Zeit (0002: user_id IS NULL) wird der
--      aufrufenden Identität zugeordnet. Zeilen mit fremder user_id werden
--      weder erfasst noch verändert. Trade-off: Ändert sich die anonyme
--      Identität, während der Cookie gleich bleibt (z. B. Fallback-Modus
--      ohne Persistenz von supabase-js), beginnt der Zähler für die neue
--      Identität bei 1 — die server-seitige Identität ist der Schlüssel.
--   5. EXECUTE-Rechte beider RPCs: PostgreSQL gewährt neuen Funktionen per
--      Default EXECUTE an PUBLIC; die Migration entzieht das bewusst
--      (revoke ... from public) und gewährt nur anon + authenticated.
--   6. Sicherheits-Testskript: supabase/tests/0003_security_test.sql
--      (alle Auftragsfälle T1–T9, im SQL-Editor des Dashboards ausführbar).
--   7. cookie_id: Primary-Key-Constraint entfernt (stammte aus der
--      manuellen Originalanlage der Tabelle, vor 0001; 0001 übersprang
--      seinen beabsichtigten PK auf id, weil er einen PK vorfand). Im
--      identitäts-keyed Modell ist cookie_id optional; Zählerzeilen von
--      registriere_besuch tragen cookie_id = NULL. Die Eindeutigkeit von
--      cookie_id sichert der Unique-Index readers_cookie_id_key.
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

-- cookie_id ist im identitäts-keyed Modell OPTIONAL: Der Zähler-RPC
-- registriere_besuch erzeugt identitäts-keyed Zählerzeilen mit
-- cookie_id = NULL (der Unique-Index readers_cookie_id_key erlaubt
-- multiple NULL-Werte). In der Originaltabelle (manuelle Anlage, vor 0001)
-- ist cookie_id jedoch Teil des Primary Key — PK-Spalten sind implizit
-- NOT NULL und blockieren NULL-Zeilen (Fehler 42P16 bei
-- 'alter column drop not null'). Deshalb: die PK, die cookie_id enthält,
-- wird entfernt; die Eindeutigkeit von cookie_id sichert der bestehende
-- Unique-Index readers_cookie_id_key weiterhin ab. Idempotent: wird die
-- PK einmal entfernt, ist cookie_id nullable und der Block ist ein No-op.
do $$
declare
  v_conname text;
begin
  select conname into v_conname
  from pg_constraint c
  where c.conrelid = 'public.readers'::regclass
    and c.contype = 'p'
    and exists (
      select 1
      from pg_attribute a
      where a.attrelid = 'public.readers'::regclass
        and a.attname = 'cookie_id'
        and a.attnum::text = any (
              string_to_array(regexp_replace(c.conkey::text, '[{}\s]+', ' ', 'g'), ' ')
        )
    )
  limit 1;

  if v_conname is not null then
    execute format('alter table public.readers drop constraint %I', v_conname);
  end if;
end
$$;

-- Falls cookie_id zusätzlich eine eigene Spalten-Constraint (nicht PK) trägt:
-- entfernen. No-op, wenn die Spalte bereits nullable ist.
alter table public.readers alter column cookie_id drop not null;

-- ----------------------------------------------------------------------------
-- 2) RLS-Policies: nur die eigene Zeile (Rolle `authenticated` = inkl.
--    Anonymous-Sign-In-Nutzer; Rolle `anon` ohne JWT bleibt default-deny)
-- ----------------------------------------------------------------------------
-- Idempotenz: CREATE POLICY kennt kein IF NOT EXISTS — deshalb jede Policy
-- erst per DROP IF EXISTS entfernen (auch die eigenen own_*-Policies aus
-- früheren 0003-Läufen).
drop policy if exists "readers_anon_select" on public.readers;
drop policy if exists "readers_anon_insert" on public.readers;
drop policy if exists "readers_anon_update" on public.readers;
drop policy if exists "readers_own_select" on public.readers;
drop policy if exists "readers_own_insert" on public.readers;
drop policy if exists "readers_own_update" on public.readers;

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
--
-- Sicherheit: SECURITY DEFINER umgeht die RLS-Policies — die Eigentums-
-- prüfung muss deshalb INNERHALB der Funktion stehen. Nur Zeilen mit
-- user_id IS NULL (unverwaltete Legacy-Zeile) oder user_id = auth.uid()
-- (bereits eigene Zeile) werden übertragen. Fremde Zeilen werden nicht
-- angefasst; "existiert nicht" und "ist fremd" reagieren identisch (NULL).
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

  begin
    update public.readers
       set user_id = v_uid,
           updated_at = now()
     where cookie_id = p_cookie_id
       and (user_id is null or user_id = v_uid)
     returning id into v_id;
  exception when unique_violation then
    -- Unique-Index readers_user_id_key: Die aufrufende Identität besitzt
    -- bereits eine eigene Zeile. Die Cookie-Zeile bleibt unverwaltete
    -- Kopie (kein Überschreiben, keine Doppelidentität); die eigene Zeile
    -- wird zurückgegeben, damit der Aufrufer stabil seine Identität findet.
    select id into v_id from public.readers where user_id = v_uid;
  end;

  -- v_id bleibt NULL, wenn die Cookie-Zeile fehlt ODER einer fremden
  -- Identität gehört — identische Antwort in beiden Fällen (kein Oracle).
  return v_id;
end;
$$;

-- EXECUTE-Rechte begrenzen: CREATE FUNCTION gewährt per Default PUBLIC;
-- das wird entzogen, nur anon + authenticated bleiben (anon scheitert
-- bewusst an der auth.uid()-Prüfung der Funktion).
revoke execute on function public.vereinnahme_leserin(text) from public;
grant execute on function public.vereinnahme_leserin(text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4) RPC: Eintrag zählen — Zählerzeile ist server-seitig identifiziert
-- ----------------------------------------------------------------------------
-- Signature bleibt registriere_besuch(text) (Abwärtskompatibilität für
-- bestehende Aufrufer, z. B. entry-counter.js).
--
-- Sicherheits-Entscheidung: p_cookie_id ist NICHT mehr der Zeilenschlüssel.
-- Der Zähler hängt an genau einer Zeile pro auth.uid() (Unique-Index
-- readers_user_id_key) — damit kann kein Aufrufer über einen client-
-- gesteuerten cookie_id-Wert die Zähler fremder Zeilen erhöhen und es
-- entsteht kein Konflikt mit fremden cookie_id-Zeilen. p_cookie_id dient
-- noch der Bestandserhaltung: eine unverwaltete Legacy-Zeile (user_id
-- IS NULL) aus der Cookie-Zeit wird der aufrufenden Identität zugeordnet.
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
  v_eintraege integer;
begin
  if v_uid is null then
    raise exception 'registriere_besuch benötigt eine identifizierte Identität (Anonymous Sign-In im Supabase-Dashboard aktivieren)';
  end if;

  -- Bestandserhaltung (dokumentiert, s. Header): unverwaltete Legacy-Zeile
  -- mit diesem Cookie-Wert an die eigene Identität anschließen. Nur Zeilen
  -- mit user_id IS NULL werden erfasst — fremde Zeilen niemals.
  if p_cookie_id is not null and p_cookie_id <> '' then
    begin
      update public.readers
         set user_id = v_uid,
             updated_at = now()
       where cookie_id = p_cookie_id
         and user_id is null;
      -- 0 Zeile: Cookie-ID existiert nicht ODER gehört einer fremden
      -- Identität — beides identisch, keine Informationspreisgabe.
    exception when unique_violation then
      -- Unique-Index readers_user_id_key: eigene Zeile existiert bereits;
      -- die Legacy-Zeile bleibt unverwaltete Kopie, gezählt wird weiter
      -- auf der eigenen Zeile.
      null;
    end;
  end if;

  -- Zählerzeile: genau eine pro auth.uid(). Mehrfacher Aufruf derselben
  -- Identität (auch mit wechselnden cookie_id-Werten) erhöht genau diese
  -- Zeile; neue Zeile ohne Konflikt-Anlass (cookie_id NULL ist im
  -- Unique-Index readers_cookie_id_key beliebig oft erlaubt).
  insert into public.readers (user_id, cookie_id, eintraege, last_active)
  values (v_uid, null, 1, now())
  on conflict (user_id) do update
    set eintraege  = public.readers.eintraege + 1,
        last_active = now(),
        updated_at  = now()
  returning public.readers.eintraege into v_eintraege;

  return v_eintraege;
end;
$$;

-- EXECUTE-Rechte begrenzen: wie bei vereinnahme_leserin (PUBLIC entziehen).
revoke execute on function public.registriere_besuch(text) from public;
grant execute on function public.registriere_besuch(text) to anon, authenticated;