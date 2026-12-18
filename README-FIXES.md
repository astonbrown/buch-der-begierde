# Buch der Begierde – Phase-1 Fixes (v0.6.0)

Analysebericht vom 14.10.2026 – Multi-Agenten-Analyse (Explorer | Review | Coder)

## Enthaltene Dateien (10 Prioritäts-Fixes)

### JavaScript
- `js/config.js`          – VERSION 0.6.0, STORY_TOTAL_PAGES: 7
- `js/toast.js`           – XSS-Fix: innerHTML → createElement + textContent
- `js/app-lesen.js`       – XSS-Fix: Memory-Knoten per textContent
- `js/app-archiv.js`      – XSS-Fix + tote ID-Referenzen korrigiert (archivNodeList, btnArchivExport)
- `js/db.js`              – Cookie Secure-Flag bei HTTPS
- `js/echo.js`            – Canvas: document.hidden-Check (Pause bei inaktivem Tab)
- `js/navigation.js`      – Scroll-Spy: requestAnimationFrame-Throttle

### HTML
- `lesen.html`            – Supabase CDN + Seitenanzeige „/ 7“
- `hoeren.html`           – Supabase CDN
- `schreiben.html`        – Supabase CDN

## Anwendung

1. Dateien in das bestehende Projekt-Root kopieren (Pfadstruktur beibehalten).
2. Bestehende Dateien überschreiben.
3. Optional committen:

```bash
git add js/config.js js/toast.js js/app-lesen.js js/app-archiv.js js/db.js js/echo.js js/navigation.js lesen.html hoeren.html schreiben.html
git commit -m "fix: Phase-1 Security & Performance (XSS, Supabase CDN, Version 0.6.0, Archiv-IDs, Cookie Secure, Canvas Pause, Scroll Throttle)"
```

## Noch offen (Phase 2+)
- SRI-Integrity-Hashes für CDN
- Design-System vereinheitlichen (index.html → variables.css)
- Inline-CSS aus index.html auslagern
- Supabase-Anon-Key in Umgebungsvariable auslagern — **bewusste Entscheidung (2026-12-12):** Der Anon-Key ist per Supabase-Design öffentlich (Client-seitige Website ohne Build); Zugriffsschutz erfolgt ausschließlich über RLS-Policies (`supabase/rls-leserinnen.sql`). Ein "Auslagern" in eine nicht ausgelieferte Umgebungsvariable wäre nur dann sinnvoll, wenn ein Build-Schritt eingeführt würde — das widerspricht der Architektur (kein Build). `.env` bleibt ungetrackt.

## Datenpfad-Entscheidung: Offline-Lesezeichen (2026-12-12)

`js/app-lesen.js` spiegelt den Lesefortschritt zusätzlich in
`localStorage` (Schlüssel `bdb_progress`), damit das Akt-V-Versprechen
„Das Buch merkt sich, wo sie stand" auch ohne DB-Verbindung gilt.

**Der lokale Mirror enthält bewusst NUR Lesezeichen-Felder:**
`{ fragmente (Enum der 7 Fragment-Typen), aktuelle_seite (Zahl), gespeichert_am (Epoch-ms) }`.

- **Kein `memory_state` lokal:** Gedächtnisknoten können benutzergenerierte
  Namen tragen (z.B. `io.js` schneidet 35 Zeichen der Leserin-Eingabe als
  EMOTIONAL-Knotenname). Diese Inhalte liegen ausschließlich im RLS-
  geschützten Supabase-Backend — nie unverschlüssert im localStorage.
  Konsequenz (gewollt): Nach einer reinen Offline-Session startet das
  Gedächtnis leer und füllt sich über die wiederhergestellten Fragmente neu.
- **Reconciliation:** Beim Laden gewinnt die neuere Quelle
  (`gespeichert_am` Mirror vs. `last_active` DB-Zeile) — offline gelesener
  Fortschritt wird nicht von einer älteren DB-Zeile überschrieben.
- **Löschverhalten:** Der Mirror wird bei jedem Speichern überschrieben
  (bounded: max. 7 Enum-Werte + Zahl + Zeitstempel). Ein Gedächtnis-Reset
  im Archiv löscht den Lesezeichen-Mirror bewusst NICHT — Gedächtnis und
  Leseposition sind getrennte Konzepte; ein Reset soll das Buch nicht
  auf Seite 47 zurückspulen.
