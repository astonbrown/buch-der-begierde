/**
 * DAT-004 EntryCounterService (modules/data/entry-counter.js)
 *
 * Eintrags-Zähler (Migration 0002, abgesichert durch 0003): ruft die
 * Supabase-RPC-Funktion `registriere_besuch` auf, die pro Aufruf atomar
 * hoch zählt und den neuen Stand zurückliefert. Aus dem Inline-Skript von
 * index.html ausgegliedert, damit die Zähl-Logik als wiederverwendbares
 * Datenmodul existiert (andere Seiten können denselben Zähler nutzen,
 * ohne fetch/Headers selbst zu wiederholen).
 *
 * Sicherheit (Migration 0003): registriere_besuch verlangt eine
 * server-signierte Identität (auth.uid() via Anonymous Sign-In) — Cookie-
 * werte allein sind per RLS nicht erzwingbar (der Anon-Key ist öffentlich,
 * Cookies werden nie an die Supabase-API übertragen). Deshalb holt
 * dieses Modul vor dem RPC-Aufruf ein access_token (siehe _authToken).
 * Die Zählerzeile ist server-seitig identifiziert (genau eine Zeile pro
 * auth.uid()); p_cookie_id dient nur der Bestandserhaltung (Vereinnahme
 * einer unverwalteten Legacy-Zeile aus der Cookie-Zeit).
 *
 * Regel der Einstiegsseite (bleibt): >1 Eintrag → Leserin,
 * genau 1 → Gast. Die Bewertung liegt bewusst in der Seiten-Glue
 * (app/entry.js), nicht im Datenmodul.
 */

import { loadConfig } from '../data/config.service.js';
import { getOrCreateReaderId } from '../data/reader-identity.js';

export const RPC_NAME = 'registriere_besuch';

/**
 * Besorgt ein access_token für den RPC-Aufruf (anonyme Identität).
 * Zwei Pfade:
 *   1. supabase-js verfügbar (index.html lädt es): die Session wird im
 *      localStorage persistiert → stabile Identität über Seitenaufrufe,
 *      geteilt mit anderen Seiten derselben Origin.
 *   2. Fallback (CDN blockiert o. ä.): GoTrue-Ende direkt per fetch.
 *      Funktioniert ebenfalls, ist aber nicht persistiert — pro
 *      Seitenaufruf eine neue anonyme Identität. Der Zähler hängt an
 *      dieser server-seitigen Identität und beginnt in diesem Modus
 *      pro neuer Identität bei 1 (bewusster Trade-off der
 *      Identitäts-Kopplung in Migration 0003).
 * @param {{supabaseUrl: string, supabaseAnonKey: string}} cfg
 * @returns {Promise<string>} access_token
 */
async function _authToken(cfg) {
    if (typeof supabase !== 'undefined' && supabase.createClient) {
        try {
            const client = supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
            const { data } = await client.auth.getSession();
            if (data && data.session) return data.session.access_token;
            const { data: neu, error } = await client.auth.signInAnonymously();
            if (error) throw error;
            if (neu && neu.session) return neu.session.access_token;
        } catch (e) {
            // Fallback unten — z. B. wenn Anonymous Sign-In projektseitig
            // deaktiviert ist, scheitern beide Pfade mit klarer Meldung.
        }
    }

    const res = await fetch(cfg.supabaseUrl.replace(/\/+$/, '') + '/auth/v1/token?grant_type=anonymous', {
        method: 'POST',
        headers: {
            'apikey': cfg.supabaseAnonKey,
            'Content-Type': 'application/json',
        },
        body: '{}',
    });
    if (!res.ok) {
        const body = await res.text();
        throw new Error('Anonymous Sign-In fehlgeschlagen (HTTP ' + res.status +
            ') — im Supabase-Dashboard aktivieren: Authentication → Sign In / Providers → Anonymous. ' +
            body.slice(0, 200));
    }
    const session = await res.json();
    if (!session || !session.access_token) {
        throw new Error('Anonymous Sign-In lieferte kein access_token');
    }
    return session.access_token;
}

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
        // Server-signierte Identität (Migration 0003) — Registriere-Besuch
        // verlangt auth.uid(); der Cookie-Wert ist nur Bestands-Hinweis
        // (Vereinnahme unverwalteter Legacy-Zeilen), kein Zeilenschlüssel.
        const token = await _authToken(cfg);

        const url = cfg.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/rpc/' + RPC_NAME;
        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'apikey': cfg.supabaseAnonKey,
                'Authorization': 'Bearer ' + token,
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