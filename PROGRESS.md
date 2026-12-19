# PROGRESS — Buch der Begierde (Fortsetzungs-Backlog)

> **Regel:** Neue Sitzungen lesen zuerst `PROJECT_CONTEXT.md`, dann diese Datei. Genau **eine** Aufgabe `[→]` gleichzeitig bearbeitbar. Nach Abschluss: hier abhaken + datumieren.

## Abgeschlossen

- [x] **2026-12-19 — Phase 1 Bestandsaufnahme:** Struktur, Git, RLS, uncommitted Changes geprüft.
- [x] **2026-12-19 — Sicherungspunkt:** Commit `b1948f5` (Race-Schutz db.js, DB-Init schreiben.html, persistenter Memory-Reset). Vorheriger Punkt: `2cfd3b0`.
- [x] **2026-12-19 — Statusdokumente:** PROJECT_CONTEXT.md + PROGRESS.md angelegt.
- [x] **2026-12-18 — Fonts self-hosted** (Commit `2cfd3b0`).
- [x] **2026-12-12 — Lesefortschritt-Persistenz** (Commit `97d4fde`, Review freigegeben).
- [x] **2026-12-09 — Security-Fixes** (Commit `9c83a90`: XSS, SRI, .env).

## Offene Aufgaben (Priorität absteigend)

- [ ] **T1 — Querformat-Führung** (Master-Prompt §4): Hochformat-Overlay „Drehe dein Gerät…“ mit Buch-Dreh-Animation auf allen Seiten; Screen Orientation API wo unterstützt; Fallback per CSS-Media-Query; barrierearme Alternative (Button „Trotzdem fortfahren“) für Geräte ohne Drehmöglichkeit. Desktop unaffected. *Selbständig umsetzbar, kein DB-Entscheid.*
- [x] **2026-12-19 — T1 Querformat-Führung:** `js/orientation.js` (neu) in allen 6 Seiten eingebunden; IAB-Tests bestanden (Test-Modus `?orient=test`, Escape, Klick-Pfad, Desktop-unaffected). Review: 8.0/10, freigegeben (REVIEW_REPORT.md). **Nicht verifiziert:** echter Hochformat-Pfad auf physischem Mobilgerät → T10.
- [x] **2026-12-19 — T2 Stimmungsseite abgeschlossen:** (Master-Prompt §6): **Entscheidung 2026-12-19 (Nutzer): Zuordnung gegen `data/story-data.js`-Branching** — keine DB-Änderung. Stimmungsbegriffe → bestehende 7 Fragmente → story.js-Branching (reale Varianten). Neue Seite `stimmung.html` + `data/mood-map.js`.
- [x] **2026-12-19 — T3 Echter Code-Zugang (Client-seitig abgeschlossen):** `supabase/zugangscodes.sql` (Tabelle + RLS deny-all + security-definer-RPC `pruefe_zugangscode` mit atomarem Einlösungs-Zähler + Owner-only-Generator `erzeuge_zugangscode`), `js/access.js` (neu: Einlösung per Formular/`?code=`-Link, exponentielles Throttling mit defendiven Defaults, ehrliche Fehlermeldungen), `js/db.js` (`callRpc` additiv), `js/config.js` (`ACCESS_*`), `index.html` (Portal-Formular + Gate in `enterApp()` + Supabase-CDN mit SRI). **IAB-verifiziert:** Gate blockiert `enterApp()`, Fake-Code → „Zugangsprüfung derzeit nicht verfügbar”, Throttle greift (10 s → Backoff), `?code=`-Parameter wird aus Adresse/History entfernt. **Nicht verifiziert (nutzen-seitig):** SQL-Ausführung im Supabase-Dashboard → erst dann ist der Erfolgs-Pfad (gültiger Code, Einmal-Code wird „aufgebraucht”) end-to-end geprüft. Bis dahin ehrlich kennzeichnen.
- [ ] **T4 — Buch-Doppelseite** (Master-Prompt §7): `lesen.html` vom 8-Panel-Grid auf Buchlayout umstellen (gebundener Rücken, Seitenkanten, Umblättern per Klick/Swipe/Tastatur, reduce-motion支持). **Risiko:** bestehende Panels (Echo, QR, Input) müssen integriert, nicht entfernt werden → als zusätzliches Layout über den bestehenden Funktionen.
- [ ] **T5 — Schreibfeder-Animation** (Master-Prompt §7.3): Feder schreibt Text; Kontrollen: überspringen, Tempo, sofort anzeigen, dauerhaft aus. Setzt T4 voraus.
- [ ] **T6 — Bedienleiste LESEN|HÖREN|SCHREIBEN** (Master-Prompt §8): historisch gestaltete untere Leiste im Buchmodus; Moduswechsel erhält Position. Setzt T4 voraus.
- [ ] **T7 — Barrierefreiheit + viewport:** `maximum-scale=1, user-scalable=no` in den HTML-Headern prüfen/entschärfen; `prefers-reduced-motion`-Audit; Tastaturbedienung der Umblättern-Steuerung.
- [ ] **T8 — i18n DE/EN:** Architekturentscheidung (statisches JSON-Sprachmodell vs. build-free Ansatz) — Master-Prompt verlangt nur „unterstützen können“.
- [ ] **T9 — PROGRESS-WATCHDOG + REVIEW-AGENT (Prozess, Master-Prompt Phasen 3–4):** ZCode-Hintergrundüberwachung via CronCreate prüfen; Review-Durchlauf je abgeschlossener Aufgabe in REVIEW_REPORT.md.
- [ ] **T10 — Echteste Geräteprüfung (Phasen 8, Agent 8):** Android/iOS/Tablet — ohne physische Geräte **nicht verifizierbar** → ehrlich kennzeichnen, nicht behaupten.

## Nächster Schritt

**T3 hat einen nutzen-seitigen Schritt:** `supabase/zugangscodes.sql` im Supabase-SQL-Editor (Projekt `mntjworywbkfpwvakieq`) ausführen; danach End-to-End-Test: gültigen Code einlösen → Freischaltung persistent, Einmal-Code wird „aufgebraucht". Parallel unabhänig weitermachbar: **T4 — Buch-Doppelseite** (kein DB-Entscheid nötig; bestehende lesen.html-Panels werden als Layout ergänzt, nicht ersetzt).