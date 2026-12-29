/**
 * DAT-002 SupabaseDataService (modules/data/supabase.service.js)
 * Ex db.js — Supabase Datenbank-Wrapper.
 * Abstrahiert alle DB-Operationen mit Graceful-Degradation.
 * Wenn Supabase nicht ladbar ist, fallen Funktionen auf Local fallback zurück.
 */

import { CONFIG } from '../data/config.service.js';
import { setDbStatus } from '../shared/navigation.js';
import { getOrCreateReaderId } from '../data/reader-identity.js';

const DB = (() => {
    let _client = null;
    let _connected = false;
    let _leserinId = null;
    let _authUserId = null;
    let _initPromise = null;      // Race-Schutz: initLeserin nur einmal ausführen
    let _writeQueue = Promise.resolve(); // Race-Schutz: DB-Schreibvorgänge serialisieren

    function init() {
        try {
            if (typeof supabase !== 'undefined' && supabase.createClient) {
                _client = supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
                return true;
            }
        } catch (e) {
            console.warn('[DB] Supabase-Laden fehlgeschlagen:', e);
        }
        return false;
    }

    /**
     * Stellt eine anonyme Auth-Identität her — Voraussetzung für RLS
     * (Policies prüfen auth.uid() = user_id). Gibt die User-ID zurück
     * oder null, falls Anonymous Sign-In im Projekt deaktiviert ist.
     */
    async function _ensureAnonymousAuth() {
        if (!_client || !_client.auth) return null;
        try {
            const { data } = await _client.auth.getSession();
            if (data && data.session && data.session.user) return data.session.user.id;
            const { data: credentials, error } = await _client.auth.signInAnonymously();
            if (error) throw error;
            return (credentials && credentials.user) ? credentials.user.id : null;
        } catch (e) {
            console.warn('[DB] Anonymous Sign-In nicht verfügbar:', e);
            return null;
        }
    }

    function isConnected() { return _connected; }
    function getLeserinId() { return _leserinId; }

    /**
     * Leser-Cookie holen oder anlegen — delegiert an DAT-003
     * ReaderIdentity (einheitliche Cookie-Logik für alle Seiten).
     * ID-Strategie 'legacy' behält das bisherige db.js-Format
     * (L_<ts36>_<rand>), Laufzeit bleibt CONFIG.COOKIE_EXPIRY_YEARS.
     */
    function getOrCreateCookie() {
        return getOrCreateReaderId({
            strategy: 'legacy',
            days: CONFIG.COOKIE_EXPIRY_YEARS * 365,
        });
    }

    /**
     * Lädt genau eine Zeile aus `readers` (maybeSingle: null statt Fehler bei 0 Zeilen).
     */
    async function _selectZeile(feld, wert) {
        const { data, error } = await _client
            .from('readers')
            .select('*')
            .eq(feld, wert)
            .maybeSingle();
        return { data, error };
    }

    async function initLeserin() {
        // Race-Schutz: mehrfacher Aufruf (z.B. durch parallele Module)
        // teilt sich dieselbe Initialisierung statt doppelt zu schreiben.
        if (_initPromise) return _initPromise;
        _initPromise = _initLeserinInner();
        return _initPromise;
    }

    async function _initLeserinInner() {
        const cookieId = getOrCreateCookie();

        if (!_client) {
            _connected = false;
            _leserinId = 'LOCAL_' + (1000 + Math.floor(Math.random() * 9000));
            return _leserinId;
        }

        try {
            // Anonyme Identität bevorzugen (RLS); Cookie bleibt Fallback,
            // solange die user_id-Spalte noch nicht existiert.
            _authUserId = await _ensureAnonymousAuth();

            let vorhanden = null;
            let schluesselFeld = 'cookie_id';
            let schluesselWert = cookieId;

            if (_authUserId) {
                const { data, error } = await _selectZeile('user_id', _authUserId);
                if (!error) {
                    vorhanden = data;
                    schluesselFeld = 'user_id';
                    schluesselWert = _authUserId;
                }
                // error (z.B. Spalte fehlt, SQL noch nicht ausgeführt):
                // stillschweigend auf Cookie-Identität zurückfallen.

                // Migration 0003 (RLS-Absicherung): Unzugeordnete Cookie-Zeile
                // auf die server-signierte Identität vereinnahmen. Der RPC
                // vereinnahme_leserin überträgt NUR Zeilen, die noch keiner
                // user_id zugeordnet sind oder bereits auth.uid() gehören;
                // fremde Zeile und nicht vorhandene Cookie-ID liefern beide
                // NULL (kein Oracle) — dann greift der folgende Insert-Pfad.
                // Fehlt der RPC (Migration 0003 noch nicht ausgeführt),
                // bleibt vorhanden null und der Insert-Pfad greift wie bisher.
                if (!vorhanden) {
                    const { data: vereinnahmtId, error: vereinnahmFehler } =
                        await _client.rpc('vereinnahme_leserin', { p_cookie_id: cookieId });
                    if (!vereinnahmFehler && vereinnahmtId) {
                        vorhanden = { id: vereinnahmtId };
                        schluesselFeld = 'id';
                        schluesselWert = vereinnahmtId;
                    }
                }
            }
            if (!vorhanden) {
                const { data, error } = await _selectZeile('cookie_id', cookieId);
                if (error) throw error;
                vorhanden = data;
            }

            if (vorhanden) {
                await _client.from('readers')
                    .update({ last_active: new Date().toISOString() })
                    .eq(schluesselFeld, schluesselWert);
                _leserinId = vorhanden.id;
                _connected = true;
                setDbStatus(true);
                return _leserinId;
            }

            const zeileNeu = { cookie_id: cookieId };
            if (_authUserId) zeileNeu.user_id = _authUserId;

            const { data: neu, error: insertFehler } = await _client
                .from('readers')
                .insert(zeileNeu)
                .select()
                .maybeSingle();

            if (!insertFehler && neu) {
                _leserinId = neu.id;
                _connected = true;
                setDbStatus(true);
                return _leserinId;
            }
            throw insertFehler;
        } catch (e) {
            console.warn('[DB] Fehler bei initLeserin:', e);
            _connected = false;
            _leserinId = 'LOCAL_' + (1000 + Math.floor(Math.random() * 9000));
            setDbStatus(false);
            return _leserinId;
        }
    }

    async function saveState(fragments, page, memoryState) {
        if (!_connected || !_leserinId) return;
        try {
            await _client.from('readers').update({
                fragmente: fragments,
                aktuelle_seite: page,
                memory_state: memoryState,
                last_active: new Date().toISOString()
            }).eq('id', _leserinId);
        } catch (e) {
            console.warn('[DB] Speichern fehlgeschlagen:', e);
        }
    }

    async function saveEingabe(text) {
        if (!_connected || !_leserinId) return;
        // Race-Schutz: Read-Modify-Write serialisieren, damit parallele
        // Aufrufe sich nicht gegenseitig überschreiben (Lost Update).
        _writeQueue = _writeQueue.then(async () => {
            try {
                const { data } = await _client.from('readers')
                    .select('eingaben').eq('id', _leserinId).single();
                const eingaben = (data && data.eingaben) ? data.eingaben.slice() : [];
                const zeit = new Date().toLocaleString('de-DE');
                eingaben.push(zeit + ' | ' + text);
                if (eingaben.length > CONFIG.MAX_EINGABEN) {
                    eingaben.splice(0, eingaben.length - CONFIG.MAX_EINGABEN);
                }
                await _client.from('readers').update({ eingaben: eingaben }).eq('id', _leserinId);
            } catch (e) {
                console.warn('[DB] Eingabe speichern fehlgeschlagen:', e);
            }
        });
        return _writeQueue;
    }

    async function loadState() {
        if (!_connected || !_leserinId) return null;
        try {
            const { data, error } = await _client.from('readers')
                .select('*').eq('id', _leserinId).single();
            if (!error && data) return data;
        } catch (e) {
            console.warn('[DB] Laden fehlgeschlagen:', e);
        }
        return null;
    }

    /**
     * Setzt den persistierten Memory-State der eigenen Zeile zurück
     * (Soft-Reset: kein DELETE, sondern UPDATE — die bewusst fehlende
     * Delete-Policy in RLS bleibt unberührt).
     */
    async function clearMemoryState() {
        if (!_connected || !_leserinId) return;
        try {
            await _client.from('readers').update({
                memory_state: null,
                last_active: new Date().toISOString()
            }).eq('id', _leserinId);
        } catch (e) {
            console.warn('[DB] Memory-Reset fehlgeschlagen:', e);
        }
    }

    /**
     * Aufruf einer Supabase-RPC-Funktion (z. B. pruefe_zugangscode, T3).
     * Graceful-Degradation wie alle DB-Operationen: bei fehlender
     * Verbindung oder fehlender Funktion { data: null, error }.
     * @param {string} name — Funktionsname (ohne Schema)
     * @param {object} params — benannte Parameter der Funktion
     */
    async function callRpc(name, params = {}) {
        if (!_client) return { data: null, error: { message: 'Supabase nicht verbunden' } };
        try {
            const { data, error } = await _client.rpc(name, params);
            return { data, error };
        } catch (e) {
            return { data: null, error: e };
        }
    }

    return Object.freeze({
        init, isConnected, getLeserinId,
        initLeserin, saveState, saveEingabe, loadState, clearMemoryState, getOrCreateCookie,
        callRpc
    });
})();

export default DB;
