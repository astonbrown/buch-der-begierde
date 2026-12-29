# Buch der Begierde

**Buch der Begierde** (Book of Desire) ist ein digitales Leseerlebnis mit einem modularen, build-freien Frontend. Das Repository enthält die Website, ihre JavaScript-Module, Supabase-Datenbankmigrationen und Werkzeuge zur Pflege der Modulstruktur.

## Bereiche der Website

| Seite | Datei | Zweck |
| --- | --- | --- |
| Einstieg | [public/index.html](public/index.html) | Leseridentität und Besuchszähler; Einstieg in die Anwendung |
| Einführung | [public/intro.html](public/intro.html) | Überblick über das Projekt und seine Bereiche |
| Geräteanalyse | [public/analyse.html](public/analyse.html) | Zeigt Browser-, Anzeige-, Leistungs- und API-Merkmale und bietet einen Verbindungstest für Ollama |
| Modulbibliothek | [public/modulbibliothek.html](public/modulbibliothek.html) | Durchsuchbare Übersicht der Module mit Abhängigkeiten und Live-Vorschauen |

Die Oberfläche ist auf Deutsch und Englisch ausgelegt. CSS, Schriften und Animationen liegen unter `public/`; wiederverwendbare JavaScript-Module sind nach Bereichen in `public/modules/` geordnet.

## Lokal starten

Voraussetzung ist Node.js. Das Projekt benötigt keinen Paketmanager und keinen Build-Schritt. Im Repository-Stamm den Server starten:

```bash
node tools/dev-server.mjs
```

Dann im Browser <http://127.0.0.1:8123/> öffnen. Ein anderer Port lässt sich als Argument angeben:

```bash
node tools/dev-server.mjs 3000
```

Der kleine Server liefert ausschließlich den Inhalt von `public/` aus und bindet standardmäßig an `127.0.0.1`.

## Supabase einrichten

Ohne eigene Konfiguration zeigt die Anwendung einen nicht konfigurierten Zustand für Supabase-abhängige Funktionen. Für eine eigene Supabase-Instanz:

1. `public/modules/shared/config.local.js.example` nach `public/modules/shared/config.local.js` kopieren.
2. In der neuen Datei `SUPABASE_URL` und den öffentlichen Publishable/Anon-Key des Projekts eintragen.
3. Die Migrationen in `supabase/migrations/` der Reihe nach auf die Datenbank anwenden.
4. Anonymous Sign-In im Supabase-Projekt aktivieren, damit Leseridentität und Besuchszähler funktionieren.

`config.local.js` ist in `.gitignore` eingetragen. Einen `service_role`-Schlüssel niemals im Frontend hinterlegen. Der öffentliche Schlüssel ist für den Client bestimmt; Datenzugriffe müssen durch die RLS-Regeln und die dafür vorgesehenen RPC-Funktionen abgesichert sein. Die Migration `0003_readers_rls_absichern.sql` richtet diese Absicherung für Leserzeilen und Zählfunktionen ein.

Die Geräteanalyse kann außerdem Diagnosedaten in Supabase speichern, wenn die Datenbank dafür konfiguriert ist. Sie prüft technische Merkmale des Browsers und Geräts; Details dazu stehen im Modul `public/modules/functional/device-analyzer.js` und in den Supabase-Migrationen.

## Ollama

Auf der Seite **Geräteanalyse** lassen sich Ollama-Endpunkt und Modell angeben und testen. Die Auswahl wird lokal im Browser gespeichert. Für den Zugriff muss der Ollama-Dienst vom Browser aus erreichbar sein und Verbindungen von der jeweiligen Website zulassen.

## Projektstruktur

```text
public/                 Website, Styles, Schriften und ES-Module
  modules/              App-Flows, Datenzugriff, gemeinsame und visuelle Module
  modules/registry.js   Maschinenlesbares Modulregister
supabase/migrations/    Datenbankschema, Policies und RPCs
supabase/tests/         SQL-Sicherheitstest für Migration 0003
docs/                   Modulregister und visuelle Referenzen
tools/                  Lokaler Webserver und Registerprüfung
```

Das Modulregister `public/modules/registry.js` ist die maschinenlesbare Referenz für Modul-IDs, Kategorien und Abhängigkeiten. Die begleitende Übersicht und Pflegehinweise stehen in [docs/MODULREGISTER.md](docs/MODULREGISTER.md).

## Modulregister prüfen

```bash
node tools/validate-registry.mjs
```

Das Werkzeug prüft unter anderem eindeutige Modul-IDs, Dateipfade, deklarierte Abhängigkeiten und Zyklen.

Der SQL-Sicherheitstest `supabase/tests/0003_security_test.sql` ist für die Ausführung im Supabase SQL Editor vorgesehen. Er setzt voraus, dass Migration 0003 angewendet wurde.
