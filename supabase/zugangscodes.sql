-- ============================================================
-- Zugangscodes — Buch der Begierde (T3, 2026-12-19)
-- Master-Prompt Phase 2: persönliche Zugangscode-Freischaltung
-- mit Kaufberechtigung, ohne die die Tabelle im Browser nie
-- direkt abgefragt werden kann.
--
-- VORAUSSETZUNG: Dieses Skript einmalig im Supabase-SQL-Editor
-- des Projekts mntjworywbkfpwvakieq ausführen.
--
-- SICHERHEITSMODELL
--   1. Tabellezugangscodes: RLS aktiviert, BEWUSST OHNE Policies
--      → anon/authenticated können die Tabelle nie direkt lesen
--        oder schreiben (Verhinderung unberechtigter Zugriffe).
--   2. Einziger Client-Zugang: die security-definer-Funktion
--      pruefe_zugangscode(). Sie zählt die Verwendung atomar hoch
--      (Einmal-Codes sind daher race-sicher) und gibt nur
--      Ja/Nein + Grund zurück — keine Rohdatensicht.
--   3. Rate-Limiting: client-seitig in js/access.js (Backoff pro
--      Browser). Server-seitig empfohlen: Supabase-Dashboard →
--      Edge-Rate-Limits auf die RPC-Route (dokumentiert, nicht
--      per SQL erzwingbar).
--
-- RÜCKFALLSTRAGIE (Master-Prompt: Schemaänderungen brauchen eine):
--   DROP FUNCTION IF EXISTS public.pruefe_zugangscode(text);
--   DROP TABLE IF EXISTS public.zugangscodes;
--   — die App bleibt ohne diese Objekte funktionsfähig: access.js
--      meldet dann ehrlich „Zugangsvorschlag nicht verfügbar".
-- ============================================================

-- 1) Tabelle ------------------------------------------------------------
create table if not exists public.zugangscodes (
    code                 text primary key,
    maximal_verwendungen integer not null default 1 check (maximal_verwendungen > 0),
    verwendet_count      integer not null default 0,
    gueltig_bis         timestamptz,                -- null = unbegrenzt
    notiz               text,                        -- z. B. Bestell-/Kaufbezug
    angelegt_am          timestamptz not null default now()
);

comment on table public.zugangscodes is
    'Gekaufte Zugangscode-Freischaltungen (Buch der Begierde). Kein direkter Client-Zugriff (RLS ohne Policies); Nutzung nur über pruefe_zugangscode().';

-- 2) RLS: aktiv, ohne Policies = deny-all für anon/authenticated -------------
alter table public.zugangscodes enable row level security;

-- 3) Atomare Prüf-/Einlöse-Funktion ----------------------------------------
-- security definer läuft als Owner und umgeht RLS bewusst NUR für diese
-- eine, ehrlich begrenzte operation. Rückgabe enthält nie Rohdaten.
create or replace function public.pruefe_zugangscode(p_code text)
returns table (gueltig boolean, grund text)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_normalisiert text := upper(btrim(coalesce(p_code, '')));
    v_zeilen integer := 0;
    v_status text;
begin
    if v_normalisiert = '' then
        return query select false, 'leer';
        return;
    end if;

    -- Atomarer Einlöserversuch: nur erhöhen, wenn gültig + nicht erschöpft.
    -- Das WHERE-UPDATE ist race-sicher (Einmal-Codes können nicht
    -- doppelt eingelöst werden).
    update public.zugangscodes
       set verwendet_count = verwendet_count + 1
     where code = v_normalisiert
       and (gueltig_bis is null or gueltig_bis > now())
       and verwendet_count < maximal_verwendungen;

    get diagnostics v_zeilen = row_count;

    if v_zeilen > 0 then
        return query select true, 'ok';
        return;
    end if;

    -- Grund für die Ablehnung ermitteln (nur für verständliche
    -- Fehlermeldungen, Master-Prompt: „verständliche Fehlermeldungen")
    select case
        when gueltig_bis is not null and gueltig_bis <= now() then 'abgelaufen'
        when verwendet_count >= maximal_verwendungen then 'aufgebraucht'
        else 'unbekannt'
    end
    into v_status
    from public.zugangscodes
    where code = v_normalisiert;

    if v_status is null then
        v_status := 'unbekannt';
    end if;

    return query select false, v_status;
end;
$$;

-- Nur anon/authenticated dürfen die Funktion aufrufen — nicht die Tabelle.
revoke all on function public.pruefe_zugangscode(text) from public;
grant execute on function public.pruefe_zugangscode(text) to anon, authenticated;

-- 4) Hilfslfunktion zum ERZEUGEN von Codes (nur für dich als Owner!) --------
-- Kryptografisch stark (gen_random_bytes), Alphabet ohne ähnliches Zeichen-Verwirrpaar
-- (0/O, 1/I/L entfernt). KEIN grant an anon → Browser können keine
-- Codes erzeugen (Schutz vor missbräuchlichen Zugriffsversuchen).
create or replace function public.erzeuge_zugangscode(p_laenge integer default 12)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
    v_alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    v_bytes bytea;
    v_zeichen text := '';
    v_i integer;
begin
    v_bytes := gen_random_bytes(p_laenge);
    for v_i in 1..p_laenge loop
        v_zeichen := v_zeichen || substr(v_alphabet, (get_byte(v_bytes, v_i - 1) % length(v_alphabet)) + 1, 1);
    end loop;
    return v_zeichen;
end;
$$;

-- Bewusst KEIN grant an anon/authenticated: nur im SQL-Editor (Owner) nutzbar.
revoke all on function public.erzeuge_zugangscode(integer) from public, anon, authenticated;

-- 5) Beispieldaten (optional — auf Wunsch entfernbar) ---------------
-- Einmal-Codes erzeugen und einfügen:
--   insert into public.zugangscodes (code, notiz)
--   values (public.erzeuge_zugangscode(12), 'Beispiel-Abo');
--
-- Ablauf prüfen:
--   select * from public.pruefe_zugangscode('DEIN-CODE');
--
-- Hinweis: pruefe_zugangscode zählt bei JEDEM Aufruf mit gültigem Code
-- eine Verwendung hoch. Wer maximal_verwendungen = 1 setzt, macht den Code
-- nur einmal einlösbar; Testaufrufe im SQL-Editor nutzen daher besser
-- einen temporären Code mit maximal_verwendungen = 1000.