/**
 * APP-001 EntryFlow (modules/app/entry.js)
 *
 * Seiten-Glue der Einstiegsseite (public/index.html).
 * Der frühere Inline-<script type="module"> von index.html ist hierher
 * ausgegliedert. Diese Datei verdrahtet NUR:
 *   - DAT-001 ConfigService   (Laufzeit-Konfiguration)
 *   - DAT-004 EntryCounterService (RPC registriere_besuch)
 *   - die Anzeige-Elemente #status / #detail
 *
 * Die Cookie-Identität selbst kommt aus DAT-003 ReaderIdentity
 * (indirekt über EntryCounterService) — keine doppelte Logik.
 */

import { loadConfig } from '../data/config.service.js';
import { registerVisit } from '../data/entry-counter.js';

const statusEl = document.getElementById('status');
const detailEl = document.getElementById('detail');

function showStatus(text, detail = '') {
    statusEl.textContent = text;
    detailEl.textContent = detail;
}

/** Hauptablauf: Config prüfen, Besuch zählen, Status anzeigen. */
async function main() {
    const cfg = await loadConfig();
    if (!cfg.configured) {
        showStatus('Nicht konfiguriert', cfg.reason);
        return;
    }

    showStatus('Prüfe Zugang …', '');

    // Zähl-Check: registriere_besuch erhöht den Eintrags-Zähler für dieses
    // Cookie atomar um 1 und liefert den neuen Stand zurück (Migration 0002).
    const result = await registerVisit();

    if (!result.ok) {
        showStatus(result.configured === false ? 'Nicht konfiguriert' : 'Verbindungsfehler',
                   result.reason || result.error || '');
        if (result.readerId) detailEl.textContent = 'Leser-ID: ' + result.readerId;
        return;
    }

    const eintraege = result.eintraege;
    const readerId = result.readerId;

    // Regel: mehr als ein Eintrag → Leserin; genau ein Eintrag → Gast.
    if (typeof eintraege === 'number' && eintraege > 1) {
        showStatus('Hallo Leserin', 'Einträge: ' + eintraege + ' · Leser-ID: ' + readerId);
    } else if (eintraege === 1) {
        showStatus('Hallo Gast', 'Einträge: 1 · Leser-ID: ' + readerId);
    } else {
        showStatus('Unerwartete DB-Antwort', 'Einträge: ' + JSON.stringify(eintraege));
    }
}

main();