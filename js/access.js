/**
 * access.js — Zugangscode-Freischaltung (Master-Prompt Phase 2, T3)
 *
 * Persönliche Zugangscode-Freischaltung mit Kaufberechtigung:
 *   - Einlösen per Formular (Portal von index.html) ODER per URL-Parameter
 *     (?code=XXXX — z. B. aus einem gekauften Abo-Link).
 *   - Die Prüfung läuft ausschließlich über die Supabase-RPC
 *     pruefe_zugangscode() (security definer, atomarer Einlösungs-Zähler).
 *     Die Tabelle zugangscodes selbst ist für Browser nie erreichbar
 *     (RLS ohne Policies — siehe supabase/zugangscodes.sql).
 *   - Throttling gegen Brute-Force: pro Browser exponentieller Backoff
 *     (10 s → 20 s → … → 5 min Obergrenze), resets bei Erfolg.
 *   - Nach Erfolg: Freischaltung persistent in localStorage (`bdb_access`);
 *     der ?code=-Parameter wird aus der Adressleiste/History entfernt
 *     (Codes sollen nicht in Browser-Historie stehen bleiben).
 *
 * Ehrliche Fehlermeldungen (Master-Prompt): unbekannte/abgelaufene/
 * aufgebrauchte Codes werden unterscheidbar gemeldet; fehlt die RPC-Funktion
 * (SQL noch nicht ausgeführt) oder ist man offline, sagt das Modul
 * „Zugangsprüfung derzeit nicht verfügbar" statt etwas vorzutäuschen.
 *
 * Öffentliche API (auch als window.BDBAccess verfügbar für die
 * Inline-Skripte von index.html):
 *   hasAccess()            → boolean (Freischaltung persistent?)
 *   redeemCode(raw)        → Promise<{ ok, reason, message, viaUrl? }>
 *   clearAccess()          → Freischaltung entfernen (Test/Reset)
 *   normalizeCode(raw)     → Kanonisierung (Großbuchstaben, ohne -/Leerzeichen)
 */

import { CONFIG } from './config.js';
import DB from './db.js';

const STORAGE_ACCESS_KEY = 'bdb_access';
const STORAGE_THROTTLE_KEY = 'bdb_access_throttle';

/* Defensive Defaults: Ist config.js eine veraltete (浏览器-gecachte) Version,
 * sind die ACCESS_*-Schlüssel undefined — Throttle und Gate dürfen dann
 * nicht stillschweigend ausfallen (NaN würde jede Prüfung durchwinken). */
const _throttleBaseMs = (Number(CONFIG.ACCESS_THROTTLE_BASE_MS) > 0)
    ? Number(CONFIG.ACCESS_THROTTLE_BASE_MS) : 10000;
const _throttleCapMs = (Number(CONFIG.ACCESS_THROTTLE_CAP_MS) > 0)
    ? Number(CONFIG.ACCESS_THROTTLE_CAP_MS) : 300000;
/** Gate greift, solange es nicht ausdrücklich deaktiviert ist (sicherer Default). */
const _gateEnabled = CONFIG.ACCESS_GATE_ENABLED !== false;

/** Kanonische Form eines Codes: Großbuchstaben, keine Trenner. */
export function normalizeCode(raw) {
    return String(raw ?? '').toUpperCase().replace(/[\s\-]+/g, '').trim();
}

function _readJson(key) {
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null; // Speicher blockiert oder korrupter Inhalt
    }
}

function _writeJson(key, value) {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        /* Privatmodus o. ä. — Freischaltung gilt dann nur für die Session */
    }
}

function _removeKey(key) {
    try {
        window.localStorage.removeItem(key);
    } catch { /* ignorieren */ }
}

/** Liegt eine persistente Freischaltung vor? */
export function hasAccess() {
    const stored = _readJson(STORAGE_ACCESS_KEY);
    return Boolean(stored && stored.code);
}

/** Freischaltung entfernen (für Tests / bewussten Reset). */
export function clearAccess() {
    _removeKey(STORAGE_ACCESS_KEY);
    _resetThrottle();
}

/* --- Throttling (Brute-Schutz pro Browser) -------------------------------- */

/** Restwartezeit in ms bis zum nächsten erlaubten Prüfversuch (0 = sofort). */
function _throttleWaitMs() {
    const t = _readJson(STORAGE_THROTTLE_KEY);
    if (!t || !Number.isFinite(t.failures) || t.failures <= 0) return 0;
    const wait = Math.min(
        _throttleBaseMs * Math.pow(2, t.failures - 1),
        _throttleCapMs
    );
    return Math.max(0, wait - (Date.now() - (t.last || 0)));
}

function _registerFailure() {
    const t = _readJson(STORAGE_THROTTLE_KEY) || { failures: 0 };
    const failures = Number.isFinite(t.failures) ? t.failures + 1 : 1;
    _writeJson(STORAGE_THROTTLE_KEY, { last: Date.now(), failures: Math.min(failures, 6) });
}

function _resetThrottle() {
    _removeKey(STORAGE_THROTTLE_KEY);
}

/* --- Fehlermeldungen (verständlich, Master-Prompt) --------------------------- */

const REASON_MESSAGES = Object.freeze({
    leer: 'Bitte zuerst einen Zugangscode eingeben.',
    unbekannt: 'Dieser Code ist nicht bekannt — bitte auf die Schreibweise prüfen.',
    abgelaufen: 'Dieser Code ist leider abgelaufen.',
    aufgebraucht: 'Dieser Code wurde bereits eingelöst.'
});

const MESSAGE_NOT_VERFUEGBAR = 'Zugangsprüfung derzeit nicht verfügbar — bitte später erneut versuchen.';
const MESSAGE_WAIT = (sek) => `Zu viele Fehlversuche — bitte in ${sek} Sekunden erneut versuchen.`;

/* --- Einlösung ---------------------------------------------------------------- */

/**
 * Prüft und löst einen Zugangscode über die RPC pruefe_zugangscode ein.
 * @param {string} rawCode — Eingabe der Leserin (beliebige Schreibweise)
 * @param {boolean} viaUrl — True, wenn der Code aus ?code= kam
 * @returns {Promise<{ ok: boolean, reason: string, message: string, viaUrl?: boolean }>}
 */
export async function redeemCode(rawCode, viaUrl = false) {
    const code = normalizeCode(rawCode);
    if (!code) return { ok: false, reason: 'leer', message: REASON_MESSAGES.leer, viaUrl };

    const wait = _throttleWaitMs();
    if (wait > 0) {
        return { ok: false, reason: 'warte', message: MESSAGE_WAIT(Math.ceil(wait / 1000)), viaUrl };
    }

    // Identität herstellen, damit die RPC-Route erreichbar ist (anon-Key).
    DB.init();
    await DB.initLeserin();

    const { data, error } = await DB.callRpc('pruefe_zugangscode', { p_code: code });

    if (error) {
        _registerFailure();
        console.warn('[Access] RPC-Fehler bei pruefe_zugangscode:', error);
        return { ok: false, reason: 'fehler', message: MESSAGE_NOT_VERFUEGBAR, viaUrl };
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (row && row.gueltig) {
        _resetThrottle();
        _writeJson(STORAGE_ACCESS_KEY, { code, freigeschaltet_am: new Date().toISOString() });
        return { ok: true, reason: 'ok', message: 'Zugang bestätigt — das Buch öffnet sich für dich.', viaUrl };
    }

    const grund = (row && row.grund) || 'unbekannt';
    _registerFailure();
    return { ok: false, reason: grund, message: REASON_MESSAGES[grund] || REASON_MESSAGES.unbekannt, viaUrl };
}

/* --- URL-Parameter (?code=XXXX) und Formular-Wiring ------------------------------ */

/** ?code=-Parameter einlösen und danach aus Adresse/History entfernen. */
async function _processUrlCode() {
    try {
        const url = new URL(window.location.href);
        const code = url.searchParams.get('code');
        if (!code) return;

        // Code aus Adressleiste + History nehmen, bevor irgendetwas anderes passiert
        url.searchParams.delete('code');
        const clean = url.pathname + (url.searchParams.toString() ? '?' + url.searchParams.toString() : '') + url.hash;
        window.history.replaceState({}, document.title, clean);

        const result = await redeemCode(code, true);
        window.dispatchEvent(new CustomEvent('bdb:access', { detail: result }));
    } catch (e) {
        console.warn('[Access] URL-Code-Prüfung fehlgeschlagen:', e);
    }
}

/**
 * Verdrahtet das Portal-Formular (ids aus index.html), falls vorhanden.
 * Hält access.js generisch: ohne diese Elemente tut das Modul nur
 * URL-Parameter-Handling und stellt die API bereit.
 */
function _wirePortalForm() {
    const input = document.getElementById('accessInput');
    const btn = document.getElementById('accessBtn');
    if (!input && !btn) return;

    const submit = async () => {
        if (btn) { btn.disabled = true; }
        if (input) { input.disabled = true; }
        try {
            const result = await redeemCode(input ? input.value : '');
            window.dispatchEvent(new CustomEvent('bdb:access', { detail: result }));
        } finally {
            if (btn) { btn.disabled = false; }
            if (input) { input.disabled = false; input.focus(); }
        }
    };

    btn?.addEventListener('click', submit);
    input?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); submit(); }
    });
}

function _init() {
    // API für Inline-Skripte (index.html nutzt onclick-Attribute) bereitstellen
    window.BDBAccess = Object.freeze({
        hasAccess, redeemCode, clearAccess, normalizeCode,
        gateEnabled: _gateEnabled
    });

    _wirePortalForm();
    _processUrlCode();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _init);
} else {
    _init();
}