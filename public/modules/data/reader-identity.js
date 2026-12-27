/**
 * DAT-003 ReaderIdentity (modules/data/reader-identity.js)
 *
 * EINHEITliche Leser-Identität per Cookie — ersetzt bisher doppelte,
 * unterschiedliche Implementierungen:
 *   - public/index.html (Inline-Skript, crypto.randomUUID, max-age 365 d)
 *   - public/js/db.js   (getOrCreateCookie, 'L_'-Format, expires +2 Jahre)
 *
 * Beide schrieben dasselbe Cookie `bdb_cid` (CONFIG.COOKIE_NAME),
 * aber in unterschiedlichen ID-Formaten. Das Modul sammelt Lesen +
 * Setzen an einer Stelle; ID-Strategie und Laufzeit sind
 * Konfigurationsoptionen (Meisterprompt §6: Anpassung über Konfiguration).
 *
 * Sicherheit: kein service_role-Key, Cookie ohne HttpOnly (Browser-seitig
 * benötigt), SameSite=Lax, Secure unter HTTPS — wie bisher.
 */

import { CONFIG } from '../data/config.service.js';

/** Liest einen Cookie-Wert (oder null). */
export function readCookie(name) {
    const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Erzeugt eine neue Leser-ID.
 * @param {'uuid'|'legacy'} strategy — 'uuid' (Einstiegsseite, bisherige
 *   Form), 'legacy' (db.js-Form 'L_<ts36>_<rand>').
 */
export function createReaderId(strategy = 'uuid') {
    if (strategy === 'legacy') {
        return 'L_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 9);
    }
    return (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : 'id-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
}

/**
 * Liest die Leser-ID aus dem Cookie oder legt sie neu an.
 * @param {object} [options]
 * @param {string} [options.name=CONFIG.COOKIE_NAME] — Cookie-Name
 * @param {number} [options.days] — Laufzeit in Tagen (Default: 365)
 * @param {'uuid'|'legacy'} [options.strategy='uuid'] — ID-Format
 * @returns {string} die Leser-ID (bestehend oder neu erzeugt)
 */
export function getOrCreateReaderId(options = {}) {
    const name = options.name || CONFIG.COOKIE_NAME;
    const existing = readCookie(name);
    if (existing) return existing;

    const id = createReaderId(options.strategy || 'uuid');
    const days = Number.isFinite(options.days) ? options.days : 365;

    const attrs = [
        name + '=' + encodeURIComponent(id),
        'path=/',
        'max-age=' + (days * 86400),
        'SameSite=Lax',
    ];
    if (typeof location !== 'undefined' && location.protocol === 'https:') attrs.push('Secure');
    document.cookie = attrs.join('; ');
    return id;
}