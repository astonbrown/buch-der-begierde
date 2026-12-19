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
- [ ] **T2 — Stimmungsseite** (Master-Prompt §6): Neue Seite `stimmung.html`; 3 Kategorien (sanft-romantisch / energiegeladen-wild / extrem-intensiv) mit aufsteigenden Wortpartikeln aus einem Buch; Auswahl → Geschichtsvariante. **Entscheidung nötig:** Zuordnung gegen welche Quelle? (a) `data/story-data.js`-Branching als reale Variante nutzen, (b) neue Supabase-Tabelle `geschichten_varianten` (Migration nötig). Anhaken erst nach Entscheidung.
- [ ] **T3 — Echter Code-Zugang** (Master-Prompt §5): Zugangscode-Validierung gegen DB statt Simulation (`js/qr.js`, code-box in index.html). **Entscheidung nötig:** Schema (Tabelle `zugangscodes`? RLS-Policy? Rate-Limiting client-seitig?). Ohne DB-Zugang der Leserin nur als „nicht verifiziert“ abnehmbar.
- [ ] **T4 — Buch-Doppelseite** (Master-Prompt §7): `lesen.html` vom 8-Panel-Grid auf Buchlayout umstellen (gebundener Rücken, Seitenkanten, Umblättern per Klick/Swipe/Tastatur, reduce-motion支持). **Risiko:** bestehende Panels (Echo, QR, Input) müssen integriert, nicht entfernt werden → als zusätzliches Layout über den bestehenden Funktionen.
- [ ] **T5 — Schreibfeder-Animation** (Master-Prompt §7.3): Feder schreibt Text; Kontrollen: überspringen, Tempo, sofort anzeigen, dauerhaft aus. Setzt T4 voraus.
- [ ] **T6 — Bedienleiste LESEN|HÖREN|SCHREIBEN** (Master-Prompt §8): historisch gestaltete untere Leiste im Buchmodus; Moduswechsel erhält Position. Setzt T4 voraus.
- [ ] **T7 — Barrierefreiheit + viewport:** `maximum-scale=1, user-scalable=no` in den HTML-Headern prüfen/entschärfen; `prefers-reduced-motion`-Audit; Tastaturbedienung der Umblättern-Steuerung.
- [ ] **T8 — i18n DE/EN:** Architekturentscheidung (statisches JSON-Sprachmodell vs. build-free Ansatz) — Master-Prompt verlangt nur „unterstützen können“.
- [ ] **T9 — PROGRESS-WATCHDOG + REVIEW-AGENT (Prozess, Master-Prompt Phasen 3–4):** ZCode-Hintergrundüberwachung via CronCreate prüfen; Review-Durchlauf je abgeschlossener Aufgabe in REVIEW_REPORT.md.
- [ ] **T10 — Echteste Geräteprüfung (Phasen 8, Agent 8):** Android/iOS/Tablet — ohne physische Geräte **nicht verifizierbar** → ehrlich kennzeichnen, nicht behaupten.

## Nächster Schritt

**Entscheidungsfrage T2/T3 an Nutzer** (Variante-Quelle / Code-Schema). Parallel unabhänig weitermachbar: **T4 — Buch-Doppelseite** (kein DB-Entscheid nötig; bestehende lesen.html-Panels werden als Layout ergänzt, nicht ersetzt).