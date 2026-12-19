# PROJECT_CONTEXT — Buch der Begierde

> **Zweck:** Fortsetzungsanker für neue Sitzungen. Diese Datei wird bei jeder neuen Sitzung zuerst gelesen.
> **Stand:** 2026-12-19 · **Backup-Punkt:** `b1948f5` (main) · **Remote:** github.com/astonbrown/buch-der-begierde (kein Push ohne Rücksprache)

## Was ist das Projekt?

Statische Website ohne Build-Schritt (ES6-Module, direkt im Browser). Leserin gibt einen Zugangscode ein bzw. scannt einen QR-Code, wählt eine Stimmung und erlebt eine Geschichte. Supabase-Anbindung mit Graceful Degradation (lokaler Fallback, wenn offline).

## Architektur (verbindlich, nicht umbauen)

- **Kein Framework, kein Build.** Reines HTML/CSS/JS, ES6-Module, Singleton-Factory-Pattern (`js/*.js`).
- **Supabase:** Anon-Key liegt bewusst client-seitig in `js/config.js` (öffentlicher Key per Design; Zugriffsschutz nur über RLS — `supabase/rls-leserinnen.sql`, Anonymous Sign-In Voraussetzung). **Nicht „sichern“ durch Umgebungsvariablen — das würde die No-Build-Architektur brechen.**
- **Datenbank-Tabelle `leserinnen`:** cookie_id, user_id (RLS-Eigentümerschaft), fragmente, aktuelle_seite, memory_state, eingaben, last_active.
- **Mehrfach-Race-Schutz in `db.js`:** `initLeserin` memoisiert, `saveEingabe` serialisiert Writes (committed in `b1948f5`).
- **Lesefortschritt:** doppelt persistiert — Supabase + localStorage-Mirror `bdb_progress` (nur Enum-Felder, bewusst **kein** `memory_state` lokal; Reconciliation: neuerer Zeitstempel gewinnt). Details: `README-FIXES.md`.
- **Fonts:** self-hosted (Cinzel, Cormorant Garamond, Imperial Script, JetBrains Mono) in `fonts/`.

## Master-Prompt-Anforderungen — Reifegrad

| Anforderung (Master-Prompt) | Status | Beleg/Ort |
|---|---|---|
| Phase 1: Video-Intro | ✅ vorhanden | `index.html` #intro-video (autoplay muted, Skip, Error-Handling) |
| Phase 2: Code-Zugang gegen DB prüfen | ❌ offen | nur Simulation (`index.html` code-box, `js/qr.js`); echte DB-Validierung fehlt |
| Phase 3: Stimmungsseite (3 Kategorien, aufsteigende Wörter) | ❌ offen | existiert nicht; `fragments.js` (7 Fragmente) ist ein **anderes** Konzept |
| Phase 4: Buch-Doppelseite + Umblättern | ❌ offen | `lesen.html` ist 8-Panel-Grid, kein Buchlayout |
| Schreibfeder-Animation + Kontrollfunktionen | ❌ offen | existiert nicht |
| Bedienleiste LESEN/HÖREN/SCHREIBEN | ◐ teilweise | obere Nav-Links vorhanden; keine Buch-Leiste |
| Hören (TTS: Start/Pause/Tempo) | ✅ vorhanden | `js/hoeren.js` (Web Speech API); Lautstärke? prüfen |
| Schreiben (eigene Fortsetzung, getrennt gespeichert) | ◐ teilweise | `js/schreiben.js` + `eingaben`-Spalte; getrennte Entwürfe je Geschichte fehlen |
| Lesefortschritt persistieren | ✅ vorhanden | Commit `97d4fde`, Mirror `bdb_progress` |
| Supabase RLS | ✅ vorhanden | `supabase/rls-leserinnen.sql` |
| Querformat-Führung / Hochformat-Hinweis | ❌ offen | existiert nicht |
| i18n DE/EN | ❌ offen | existiert nicht |
| Barrierefreiheit (reduced motion, Kontraste) | ◐ offen | `@media (prefers-reduced-motion)` prüfen; viewport hat `user-scalable=no` (accessibility-negativ) |

## Verbindliche Regeln (aus Master-Prompt + Nutzer)

1. Bestehende funktionierende Komponenten **erhalten**, nicht ersetzen.
2. Keine simulierten DB-Ergebnisse als echte ausgeben. Wenn eine Funktion mangels Testzugriff nicht prüfbar ist → „nicht verifiziert“ kennzeichnen.
3. Schemaänderungen nur mit begründeter Migration + Rückfallstrategie (`supabase/`-Ordner).
4. Kein Push ohne Rücksprache.
5. Ein Arbeitsschritt gleichzeitig; nach jedem Schritt `PROGRESS.md` aktualisieren.

## Wie eine neue Sitzung weiterarbeitet

1. Diese Datei lesen → `PROGRESS.md` lesen (dort: nächste offene Aufgabe).
2. Git-Status prüfen; nicht committete Arbeit zuerst sichern.
3. Nächste offene Aufgabe aus `PROGRESS.md` abarbeiten, dann dort abhaken.