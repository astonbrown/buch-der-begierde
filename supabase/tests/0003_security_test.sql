-- ============================================================================
-- 0003_security_test.sql — Sicherheitsprüfung der RPCs aus Migration 0003
--
-- Ausführung: Supabase-Dashboard -> SQL Editor -> New query -> Run
-- (als postgres). Voraussetzung: Migration 0003 (korrigierte Fassung) wurde
-- ausgeführt — der Guard unten prüft das und meldet es sonst klar.
--
-- Idempotent: Das Skript löscht zu Beginn und am Ende alle Testzeilen
-- (cookie_id LIKE 'sec-test-%' bzw. die fiktiven Test-UUIDs) und setzt
-- die request.jwt.claims-GUC am Ende zurück. Es schreibt ausschließlich
-- Testdaten und verändert keine Produktzeilen.
--
-- Methodik: Beide RPCs sind SECURITY DEFINER und entscheiden ihre
-- Sicherheit SELBST (Eigentumsprüfung gegen auth.uid(), nicht gegen
-- RLS-Policies). auth.uid() liest die GUC request.jwt.claims; indem
-- dieses Skript diese GUC setzt, simuliert es aufgerufene Identitäten
-- ohne echten Login — die geprüfte Logik ist damit identisch mit der
-- produktiven. Die RLS-Policies auf der Tabelle selbst greifen bei
-- direkten Client-Zugriffen (anon/authenticated via REST) und werden hier
-- bewusst nicht über Rollenwechsel geprüft (der SQL-Editor läuft als
-- postgres, Tabellenbesitz umgeht RLS).
--
-- Abgedeckte Fälle (Auftrag):
--   T1  Cookie-ID gehört der aufrufenden Identität        -> Übernahme ok
--   T2  Cookie-ID ist noch keiner Identität zugeordnet     -> Vereinnahmung
--   T3  Cookie-ID gehört einer anderen Identität           -> NULL, fremde
--       Zeile unverändert (identische Antwort wie T4: kein Oracle)
--   T4  Cookie-ID existiert nicht                          -> NULL
--   T5  Dieselbe Identität ruft den Zähler-RPC mehrfach auf -> gleiche Zeile,
--       Zähler steigt monoton, auch bei wechselndem p_cookie_id
--   T6  Zähler-RPC: cookie_id kollidiert mit fremder Zeile -> fremde Zeile
--       unverändert, eigene Zeile zählt
--   T7  Nutzer hat bereits eine Zeile mit seiner auth.uid()  -> kein
--       unbehandelter Unique-Verstoß; eigene Zeile wird zurückgegeben
--   T8  Ohne Identität (claims leer): beide RPCs schlagen fehl
--   T9  EXECUTE ist nicht für PUBLIC gewährt (PostgreSQL-Default entzogen)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Guard: Stellt sicher, dass die KORRIGIerte Migration 0003 installiert ist.
-- Ohne den Guard würde der Test gegen eine alte Funktiondefinitions nicht
-- mit einer klaren Meldung, sondern mit einem rohen 23505 scheitern.
-- ---------------------------------------------------------------------------
do $$
declare
  v_def text;
  v_missing text[] := '{}';
begin
  v_def := pg_get_functiondef('public.vereinnahme_leserin(text)'::regprocedure);
  if v_def not like '%user_id is null%' then
    v_missing := array_append(v_missing, 'vereinnahme_leserin (Eigentums-Prädikat fehlt)');
  end if;
  v_def := pg_get_functiondef('public.registriere_besuch(text)'::regprocedure);
  if v_def not like '%on conflict (user_id)%' then
    v_missing := array_append(v_missing, 'registriere_besuch (Zählerzeile nicht identitäts-keyed)');
  end if;
  if array_length(v_missing, 1) is not null then
    raise exception
      'Migration 0003 (korrigierte Fassung) wurde auf dieser Datenbank noch nicht ausgeführt: % — bitte zuerst supabase/migrations/0003_readers_rls_absichern.sql im SQL-Editor ausführen, dann diesen Test erneut starten.',
      array_to_string(v_missing, '; ');
  end if;
end
$$;

do $$
declare
  -- Fiktive Test-Identitäten und Test-Cookie-Werte (werden gelöscht)
  v_uid_a uuid := 'a1000000-0000-4000-8000-000000000001';
  v_uid_b uuid := 'b1000000-0000-4000-8000-000000000002';
  v_uid_c uuid := 'c1000000-0000-4000-8000-000000000003';
  v_cookie_a text := 'sec-test-cookie-A';
  v_cookie_b text := 'sec-test-cookie-B';
  v_cookie_c text := 'sec-test-cookie-C';
  v_cookie_d text := 'sec-test-cookie-D';
  v_id_a uuid; v_id_b uuid; v_id_c uuid; v_id_d uuid;
  v_res uuid;
  v_user uuid;                 -- aufgenommene user_id (T3/T6/T7)
  v_n integer;
  v_eintraege integer;
  v_failures text[] := '{}';
begin
  -- ------------------------------------------------------------------
  -- Setup: Altbestände des Test-Laufs entfernen, Testzeilen anlegen
  -- ------------------------------------------------------------------
  delete from public.readers
   where cookie_id like 'sec-test-%'
      or user_id in (v_uid_a, v_uid_b, v_uid_c);

  insert into public.readers (cookie_id, user_id, eintraege)
  values
    (v_cookie_a, v_uid_a, 5),   -- Zeile A: gehört Identität A (eigene Zeile)
    (v_cookie_b, v_uid_b, 3),   -- Zeile B: gehört Identität B (fremd für A)
    (v_cookie_c, null,    0),   -- unverwaltete Legacy-Zeile C
    (v_cookie_d, null,    0);   -- unverwaltete Legacy-Zeile D (für T7)

  select id into v_id_a from public.readers where cookie_id = v_cookie_a;
  select id into v_id_b from public.readers where cookie_id = v_cookie_b;
  select id into v_id_c from public.readers where cookie_id = v_cookie_c;
  select id into v_id_d from public.readers where cookie_id = v_cookie_d;

  -- ------------------------------------------------------------------
  -- T1: Cookie-ID gehört der aufrufenden Identität -> Übernahme ok
  -- ------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid_a)::text, false);
  perform set_config('request.jwt.claim',  json_build_object('sub', v_uid_a)::text, false);

  v_res := public.vereinnahme_leserin(v_cookie_a);
  if v_res is distinct from v_id_a then
    v_failures := array_append(v_failures, 'T1:vereinnahme_leserin eigene Cookie-ID lieferte nicht die eigene Zeilen-id');
  end if;

  -- ------------------------------------------------------------------
  -- T2: Cookie-ID ist noch keiner Identität zugeordnet -> Vereinnahmung
  -- Identität C hat keine eigene Zeile; sie übernimmt die Legacy-Zeile C.
  -- ------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid_c)::text, false);
  perform set_config('request.jwt.claim',  json_build_object('sub', v_uid_c)::text, false);

  v_res := public.vereinnahme_leserin(v_cookie_c);
  if v_res is distinct from v_id_c then
    v_failures := array_append(v_failures, 'T2:vereinnahme_leserin unverwaltete Zeile wurde nicht übernommen');
  end if;
  if (select user_id from public.readers where id = v_id_c) is distinct from v_uid_c then
    v_failures := array_append(v_failures, 'T2:Legacy-Zeile C wurde nicht auf Identität C gesetzt');
  end if;

  -- ------------------------------------------------------------------
  -- T3: Cookie-ID gehört einer anderen Identität -> NULL, fremde Zeile
  --       unverändert (A darf B-Zeile nicht übernehmen)
  -- ------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid_a)::text, false);
  perform set_config('request.jwt.claim',  json_build_object('sub', v_uid_a)::text, false);

  v_res := public.vereinnahme_leserin(v_cookie_b);
  if v_res is not null then
    v_failures := array_append(v_failures, 'T3:fremde Zeile wurde zurückgegeben (Übernahme fremder user_id möglich)');
  end if;
  select user_id, eintraege into v_user, v_eintraege from public.readers where id = v_id_b;
  if v_user is distinct from v_uid_b or v_eintraege is distinct from 3 then
    v_failures := array_append(v_failures, 'T3:fremde Zeile B wurde verändert');
  end if;

  -- ------------------------------------------------------------------
  -- T4: Cookie-ID existiert nicht -> NULL (identisch zu T3, kein Oracle)
  -- ------------------------------------------------------------------
  v_res := public.vereinnahme_leserin('sec-test-cookie-ghost');
  if v_res is not null then
    v_failures := array_append(v_failures, 'T4:nicht vorhandene Cookie-ID lieferte eine Zeilen-id');
  end if;

  -- ------------------------------------------------------------------
  -- T5: Dieselbe Identität ruft den Zähler-RPC mehrfach auf -> genau eine
  --       Zeile (die eigene), Zähler steigt monoton — auch wenn der
  --       übergebene cookie_id-Wert wechselt (server-seitiger Schlüssel)
  -- ------------------------------------------------------------------
  v_eintraege := public.registriere_besuch(v_cookie_a);
  if v_eintraege is distinct from 6 then
    v_failures := array_append(v_failures, 'T5:erster Zähleraufruf lieferte nicht 6 (eigene Zeile, Seed 5)');
  end if;
  v_eintraege := public.registriere_besuch(v_cookie_a);
  if v_eintraege is distinct from 7 then
    v_failures := array_append(v_failures, 'T5:zweiter Zähleraufruf lieferte nicht 7');
  end if;
  -- Wechselnder cookie_id-Wert darf keine neue Zeile erzeugen:
  v_eintraege := public.registriere_besuch('sec-test-cookie-fremdwert');
  if v_eintraege is distinct from 8 then
    v_failures := array_append(v_failures, 'T5:dritter Zähleraufruf (fremder Wert) lieferte nicht 8');
  end if;
  v_eintraege := public.registriere_besuch(null);
  if v_eintraege is distinct from 9 then
    v_failures := array_append(v_failures, 'T5:vierter Zähleraufruf (null) lieferte nicht 9');
  end if;
  select count(*) into v_n from public.readers where user_id = v_uid_a;
  if v_n is distinct from 1 then
    v_failures := array_append(v_failures, 'T5:Identität A besitzt nicht genau eine Zeile');
  end if;

  -- ------------------------------------------------------------------
  -- T6: Zähler-RPC — cookie_id kollidiert mit einer fremden Zeile ->
  --       fremde Zeile unverändert, eigene Zeile zählt
  -- ------------------------------------------------------------------
  v_eintraege := public.registriere_besuch(v_cookie_b);
  if v_eintraege is distinct from 10 then
    v_failures := array_append(v_failures, 'T6:Zähleraufruf mit fremder cookie_id erhöht nicht die eigene Zeile (10 erwartet)');
  end if;
  select user_id, eintraege into v_user, v_eintraege from public.readers where id = v_id_b;
  if v_user is distinct from v_uid_b or v_eintraege is distinct from 3 then
    v_failures := array_append(v_failures, 'T6:fremde Zeile B wurde durch Zähleraufruf verändert');
  end if;

  -- ------------------------------------------------------------------
  -- T7: Nutzer hat bereits eine Zeile mit seiner auth.uid() und nimmt
  --       eine unverwaltete Zeile an -> kein unbehandelter
  --       Unique-Verstoß; eigene Zeile wird zurückgegeben, die
  --       unverwaltete Zeile D bleibt unverändert
  -- ------------------------------------------------------------------
  v_res := public.vereinnahme_leserin(v_cookie_d);
  if v_res is distinct from v_id_a then
    v_failures := array_append(v_failures, 'T7:vereinnahme_leserin bei vorhandener eigener Zeile lieferte nicht die eigene id');
  end if;
  select user_id into v_user from public.readers where id = v_id_d;
  if v_user is not null then
    v_failures := array_append(v_failures, 'T7:unverwaltete Zeile D wurde trotz Unique-Konflikt verändert');
  end if;

  -- ------------------------------------------------------------------
  -- T8: Ohne Identität (claims leer) schlagen beide RPCs fehl
  -- ------------------------------------------------------------------
  perform set_config('request.jwt.claims', '{}', false);
  perform set_config('request.jwt.claim',  '{}', false);

  begin
    perform public.vereinnahme_leserin(v_cookie_a);
    v_failures := array_append(v_failures, 'T8:vereinnahme_leserin ohne Identität wurde nicht abgelehnt');
  exception when others then
    null; -- erwartet
  end;
  begin
    perform public.registriere_besuch(v_cookie_a);
    v_failures := array_append(v_failures, 'T8:registriere_besuch ohne Identität wurde nicht abgelehnt');
  exception when others then
    null; -- erwartet
  end;

  -- ------------------------------------------------------------------
  -- T9: EXECUTE nicht für PUBLIC (PostgreSQL-Default entzogen).
  -- In pg_proc.proacl erscheint eine PUBLIC-Eintragung als Grantee-los
  -- '=X/postgres' (also '{=...' bzw. ',=...'); benannte Einträge
  -- ('anon=X/...') enthalten kein '{=' bzw. ',='. proacl IS NULL heißt:
  -- es gilt nur die Default-Privilege (PUBLIC execute) -> ebenfalls Fehler.
  -- ------------------------------------------------------------------
  select count(*) into v_n
  from pg_proc pr
  where pr.pronamespace = 'public'::regnamespace
    and pr.proname in ('vereinnahme_leserin', 'registriere_besuch')
    and (pr.proacl is null
         or pr.proacl::text like '{=%'
         or pr.proacl::text like '%,=%');
  if v_n > 0 then
    v_failures := array_append(v_failures, 'T9:EXECUTE ist für PUBLIC gewährt (' || v_n || ' Funktion(en) betroffen)');
  end if;
  -- Positivprüfung: anon/authenticated dürfen aufrufen
  select count(*) into v_n
  from pg_proc pr
  where pr.pronamespace = 'public'::regnamespace
    and pr.proname in ('vereinnahme_leserin', 'registriere_besuch')
    and has_function_privilege('anon', pr.oid, 'EXECUTE')
    and has_function_privilege('authenticated', pr.oid, 'EXECUTE');
  if v_n is distinct from 2 then
    v_failures := array_append(v_failures, 'T9:anon/authenticated haben keinen EXECUTE auf beide Funktionen');
  end if;

  -- ------------------------------------------------------------------
  -- Cleanup + Ergebnis
  -- ------------------------------------------------------------------
  delete from public.readers
   where cookie_id like 'sec-test-%'
      or user_id in (v_uid_a, v_uid_b, v_uid_c);
  perform set_config('request.jwt.claims', '{}', false);
  perform set_config('request.jwt.claim',  '{}', false);

  if array_length(v_failures, 1) is null then
    raise notice 'SICHERHEITSTEST 0003: Alle Fälle (T1–T9) bestanden.';
  else
    raise exception 'SICHERHEITSTEST 0003: % Fehler:%',
      array_length(v_failures, 1), array_to_string(v_failures, E'\n  ');
  end if;
end
$$;