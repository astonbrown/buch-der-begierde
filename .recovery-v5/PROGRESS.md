# PROGRESS.md — Buch der Begierde

Fortschrittsindex gemäß Master-Prompt V5.9, Kap. 23. Wird nach jedem Teilschritt aktualisiert.

## Legende
- Status: `offen` | `laufend` | `blockiert` | `abgeschlossen`
- Bewertung: Qualitätsbewertung 0–10 (max. 7/10 ohne tatsächlich ausgeführten Test, Ehrlichkeitsklausel)

## Phasenübersicht

| Phase | Beschreibung | Status | Bewertung | Commit | Notiz |
|---|---|---|---|---|---|
| 1 | Bestandsaufnahme (INVENTORY.md) | abgeschlossen | — | 88ee536 | INVENTORY.md + ARCHITECTURE.md vorhanden |
| 2 | Git und GitHub | abgeschlossen | — | 3a2c481 | Remote `origin` = github.com/astonbrown/book_of_desire, Push verifiziert |
| 3 | Bereinigung (alte Engine, QR) | abgeschlossen (leerlauf) | — | — | Repository ist ein Neubuild; es existiert **keine** alte Story-Engine, Gewichtungslogik oder QR-Funktion im Arbeitsverzeichnis. Nichts zu entfernen; Befund hier dokumentiert. |
| 4 | Datenbank und Serverseite | laufend | — | — | DB-Agent strukturiert Migrationen neu (001 war nicht aus führbar: zirkuläre FK-Reihenfolge; access_codes lag im Klartext vor; reading_progress ohne revision). RLS + RPC-Funktionen laufen. |
| 5 | Storyintegration | laufend | — | — | Story-Agent sichert Storynew.txt (SHA-256 + Backup), erstellt Konkordanz und Stimmungsbegriffs-Kandidaten. Befund: alle sechs Story-Dateien sind byte-identisch → **eine** Quelldatei existiert, fünf sind Kopien. Fehlende Varianten werden dokumentiert, nicht erzeugt. |
| 6–12 | Siegel, Intro, Code, Stimmung, Reader, Verabschiedung, Einreichung | laufend | — | — | Entwicklungs-Agent baut das Frontend-Gerüst (7 Seiten, ES6-Module, ohne Framework, kein Build-Schritt). |
| 13 | Integrationstest | offen | — | — | hängt an Phase 4 (echte DB-Verbindung) und Phase 6–12 |
| 14 | Abschluss | offen | — | — | |

## Verbindliche Entscheidungen
- **2026-12-25 — Authentifizierungsmodell: Option A (Supabase Auth)**, beschlossen vom Koordinationsagenten, verankert in ARCHITECTURE.md. Begründung dort dokumentiert. Konsequenz: `sessions`-Tabelle ist nur Geräte-/Aktivitätsregister, keine Auth-Hoheit; keine doppelt Sitzungsarchitektur.

## Teilschritt-Log

### TS-001 — Story-Verzeichnis + GitHub-Sicherung
- Status: abgeschlossen
- Agenten: Koordinationsagent
- Geänderte Dateien: `stories/` (neu, 6 Dateien), Git-Commit `3a2c481`, Push nach `origin/main`
- Tests: MD5-Gleichheit der sechs Story-Dateien verifiziert (alle identisch)
- Bewertung: n/a (keine Funktion)
- Nächster Schritt: Phasen 4–6 parallel über Fachagenten

### TS-002 — Architekturentscheidung Authentifizierung
- Status: abgeschlossen
- Agenten: Koordinationsagent
- Geänderte Dateien: `ARCHITECTURE.md` (verbindliche Entscheidung Option A eingetragen)
- Nächster Schritt: DB-Agent setzt Option A in Migrationen + RLS um

### TS-003 — Datenbank-Migrationen neu strukturieren
- Status: laufend (DB-Agent)
- Akzeptanzkriterien: kompletter Migrationssatz wendet sauber von null auf; 19 Modelle gem. Kap. 12; RLS-Matrix; RPC-Funktionen; PGlite-Gegentests tatsächlich ausgeführt
- Bewertung: offen (max. 7/10 bis Tests真实 läuft)

### TS-004 — Frontend-Gerüst (7 Seiten)
- Status: laufend (Entwicklungs-Agent)
- Akzeptanzkriterien: 7 Seiten gem. Kap. 5, Guard-Prüfung beim Laden, ehrliche Fehlerzustände, kein QR/Weighting/dynamische Textänderung

### TS-005 — Storysicherung und Konkordanz
- Status: laufend (Story-Agent)
- Akzeptanzkriterien: SHA-256 von Storynew.txt dokumentiert, byte-identisches Backup, Konkordanzliste, Stimmungsbegriffs-Kandidaten mit Belegen