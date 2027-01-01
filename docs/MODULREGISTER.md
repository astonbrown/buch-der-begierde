# Modulregister — Buch der Begierde

Stand: 2027-01-01 · Version: v6.0.0-modularisierung · Branch: modularisierung-v6

Die maschinenlesbare Single Source of Truth ist
[`public/modules/registry.js`](../public/modules/registry.js) (LIB-001).
Diese Datei ist die menschliche Anleitung dazu; bei Änderungen wird
zuerst das Register editiert, dann hier nachgezogen.

## Architektur

- **Build-frei:** ES-Module (`<script type="module">`), keine
  Compilation, keine Package-Manager — bewusst Teil der
  No-Build-Architektur des Projekts.
- **ID-Schema:** `<PRÄFIX>-<NR>`; das Präfix entspricht der
  Kategorie (= Ordnername): ANI=animation, APP=app, DAT=data,
  FUN=functional, SH=shared, VIS=visual, LIB=library.
- **Abhängigkeiten** zeigen per ES-Import auf andere Module;
  Zyklen sind verboten und werden geprüft (siehe Validierung).
- **Jede Moduldatei nennt ihre eigene ID** im Kopfkommentar —
  die Validierung prüft das.

## Module (22)

### Animation & Atmosphäre (ANI)

| ID | Modul | Datei | hängt von | verwendet von |
|----|-------|-------|-----------|--------------|
| ANI-001 | AtmosphereEffects | `modules/animation/atmosphere-effects.js` | DAT-001 | APP-002, APP-003 |

### Seiten-Glue / App-Flows (APP)

| ID | Modul | Datei | hängt von | verwendet von |
|----|-------|-------|-----------|--------------|
| APP-001 | EntryFlow | `modules/app/entry.js` | DAT-001, DAT-004 | `index.html` |
| APP-002 | AnalyzeFlow | `modules/app/analyse.js` | ANI-001, SH-002, SH-003, DAT-002, DAT-005, FUN-001, VIS-007, VIS-008 | `analyse.html` |
| APP-003 | IntroFlow | `modules/app/intro.js` | ANI-001, SH-002, VIS-007, VIS-008 | `intro.html` |

### Daten & Dienste (DAT)

| ID | Modul | Datei | hängt von | verwendet von |
|----|-------|-------|-----------|--------------|
| DAT-001 | ConfigService | `modules/data/config.service.js` | — | APP-001/002, ANI-001, DAT-002…005, SH-002/003 |
| DAT-002 | SupabaseDataService | `modules/data/supabase.service.js` | DAT-001, SH-003, DAT-003 | APP-002 |
| DAT-003 | ReaderIdentity | `modules/data/reader-identity.js` | DAT-001 | APP-001, DAT-002, DAT-004 |
| DAT-004 | EntryCounterService | `modules/data/entry-counter.js` | DAT-001, DAT-003 | APP-001 |
| DAT-005 | OllamaService | `modules/data/ollama.service.js` | DAT-001 | APP-002 |

### Funktion / pure Logik (FUN)

| ID | Modul | Datei | hängt von | verwendet von |
|----|-------|-------|-----------|--------------|
| FUN-001 | DeviceAnalyzer | `modules/functional/device-analyzer.js` | — | APP-002, SH-005 |

### Gemeinsame Dienste (SH)

| ID | Modul | Datei | hängt von | verwendet von |
|----|-------|-------|-----------|--------------|
| SH-001 | I18nSystem | `modules/shared/i18n.js` | SH-001a | SH-004 |
| SH-001a | I18n-Wörterbuch | `modules/shared/i18n-dictionary.js` | — | SH-001 |
| SH-002 | ToastSystem | `modules/shared/toast.js` | DAT-001 | APP-002, APP-003, LIB-002 |
| SH-003 | SiteNavigation | `modules/shared/navigation.js` | DAT-001 | APP-002, DAT-002 |
| SH-004 | OrientationGuide | `modules/shared/orientation.js` | SH-001 | `analyse.html` |
| SH-005 | ViewportManager | `modules/shared/viewport-manager.js` | FUN-001 | `index.html` |

### Visuelle Komponenten (VIS)

| ID | Modul | Datei | hängt von | verwendet von |
|----|-------|-------|-----------|--------------|
| VIS-007 | SiteHeader | `modules/visual/site-header.js` | — (Styling: `css/layout.css`) | APP-002, APP-003, LIB-002 |
| VIS-008 | SiteFooter | `modules/visual/site-footer.js` | — (Styling: `css/layout.css`) | APP-002, APP-003, LIB-002 |
| VIS-009 | EntryPageStyles | `modules/visual/entry-page.css` | — | `index.html` |

### Modulbibliothek / Meta (LIB)

| ID | Modul | Datei | hängt von | verwendet von |
|----|-------|-------|-----------|--------------|
| LIB-001 | ModulRegistry | `modules/registry.js` | — | LIB-002 |
| LIB-002 | LibraryPage | `modules/library/library.js` | LIB-001, VIS-007, VIS-008, SH-002 | `modulbibliothek.html` |
| LIB-003 | LibraryStyles | `modules/library/library.css` | — | `modulbibliothek.html` |

## Visuelle Modulbibliothek

Übersichtsseite mit Live-Vorschau: **`public/modulbibliothek.html`**
(im Browser: `http://127.0.0.1:8123/modulbibliothek.html`, Link von
`index.html`). Sie rendert LIB-001 vollständig client-seitig:
Kategorien, Modulkarten mit ID/Beschreibung/Abhängigkeiten,
Volltext-Suche, Klick-Navigation auf Modulkarten — plus Live-Demos
für SH-002 (Toast), VIS-007 (Header) und VIS-008 (Footer), die direkt
aus den Komponenten erzeugt werden.

## Qualitätsprüfung

```
node tools/validate-registry.mjs
```

Prüft: ID-Eindeutigkeit & -Schema, Kategorie-Präfixe, aufgelöste
Abhängigkeiten (keine verwaisten Kanten), Existenz aller Dateien,
ID-Nennung im Kopfkommentar, Abhängigkeitszyklen (DFS).
Aktueller Stand: **OK — 22 Module, 7 Kategorien, keine Zyklen.**

## Vorher/Nachher

Screenshots in `docs/visual-reference/`:
`before/` (index, analyse — vor der Modularisierung) und
`after/` (index, analyse, modulbibliothek — nach der Modularisierung,
2026-12-27).

## Pflegeregel

1. Neues Modul anlegen → ID im Kopfkommentar der Datei vergeben.
2. Eintrag in `public/modules/registry.js` ergänzen (deps/usedBy ehrlich pflegen).
3. `node tools/validate-registry.mjs` läuft lassen.
4. Diese Datei (Tabelle) aktualisieren; bei Meilensteinen versionieren (Git-Tag).