/**
 * DAT-004 EntryCounterService (modules/data/entry-counter.js)
 *
 * Eintrags-Zähler (Migration 0002): ruft die Supabase-RPC-Funktion
 * `registriere_besuch` auf, die pro Aufruf atomar hoch zählt und den
 * neuen Stand zurückliefert. Aus dem Inline-Skript von index.html
 * ausgegliedert, damit die Zähl-Logik als wiederverwendbares
 * Datenmodul existiert (andere Seiten können denselben Zähler
 * nutzen, ohne fetch/Headers selbst zu wiederholen).
 *
 * Regel der Einstiegsseite (bleibt): >1 Eintrag → Leserin,
 * genau 1 → Gast. Die Bewertung liegt bewusst in der Seiten-Glue
 * (app/entry.js), nicht im Datenmodul.
 */

import { loadConfig } from '../data/config.service.js';
import { getOrCreateReaderId } from '../data/reader-identity.js';

export const RPC_NAME = 'registriere_besuch';

/**
 * Registriert einen Seitenaufruf und liefert den neuen Zählerstand.
 * @returns {Promise<{ok: boolean, configured?: boolean, reason?: string,
 *                    eintraege?: number, readerId?: string, error?: string}>}
 * Never throws — Fehler werden als { ok:false, error } gemeldet
 * (Ehrlichkeitsklausel).
 */
export async function registerVisit() {
    const cfg = await loadConfig();
    if (!cfg.configured) {
        return { ok: false, configured: false, reason: cfg.reason };
    }

    // Identität: UUID-Strategie + 365-Tage-max-age wie bisherige Einstiegseite.
    const readerId = getOrCreateReaderId({
        name: undefined,                       // → CONFIG.COOKIE_NAME
        days: undefined,                         // → 365 (Default)
        strategy: 'uuid',
    });

    try {
        const url = cfg.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/rpc/' + RPC_NAME;
        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'apikey': cfg.supabaseAnonKey,
                'Authorization': 'Bearer ' + cfg.supabaseAnonKey,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ p_cookie_id: readerId }),
        });
        if (!res.ok) {
            const body = await res.text();
            throw new Error('HTTP ' + res.status + ': ' + body.slice(0, 200));
        }
        const eintraege = await res.json();
        return { ok: true, configured: true, eintraege, readerId };
    } catch (err) {
        return { ok: false, configured: true, error: String(err && err.message ? err.message : err), readerId };
    }
}