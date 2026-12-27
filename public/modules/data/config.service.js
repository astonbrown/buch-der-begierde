/**
 * DAT-001 ConfigService (modules/data/config.service.js)
 * Ex js/config.js — Laufzeitkonfiguration (Master-Prompt 1.3, 22.1).
 *
 * Die statische Website hat KEINEN Build-Schritt. Optionale, vom
 * Entwickler angelegte Datei:
 *
 *   modules/shared/config.local.js  (Vorlage: config.local.js.example)
 *
 * Die Datei muss `window.__BDB_CONFIG` setzen (und/oder `CONFIG`
 * exportieren) mit:
 *   - SUPABASE_URL      : https://<project>.supabase.co
 *   - SUPABASE_ANON_KEY : der publishable anon key (frontend-tauglich)
 *
 * Der service_role-Key darf niemals unter public/ erscheinen
 * (Master-Prompt 1.3).
 *
 * Fehlt config.local.js oder ist sie ungültig, meldet dieses Modul
 * ehrlich "nicht konfiguriert"; Seiten zeigen dann eine
 * Einrichtungs-Anleitung statt vorzutäuschen zu arbeiten
 * (Ehrlichkeitsklausel, Master-Prompt 0.4).
 */

export const REQUIRED_KEYS = ['SUPABASE_URL', 'SUPABASE_ANON_KEY'];

/**
 * Zentrale, gefrorene Konstanten. Wird von allen anderen Modulen
 * importiert. Änderungen hier wirken projektweit.
 */
export const CONFIG = Object.freeze({
    /* --- Supabase --- */
    SUPABASE_URL: 'https://irnzjpdjgmhjmcjpxhtt.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_P29HGLcTAeepw_900GGLbQ_KNA5gSQe',

    /* --- Version --- */
    VERSION: '0.7.0',

    /* --- Fragment-Selektor --- */
    MAX_FRAGMENTS: 3,

    /* --- Eingabe --- */
    MIN_EINGABE_LENGTH: 5,
    MAX_EINGABEN: 50,

    /* --- Cookie --- */
    COOKIE_NAME: 'bdb_cid',
    COOKIE_EXPIRY_YEARS: 2,
    EINSTIEG_COOKIE_DAYS: 365,   // Einstiegseite setzt max-age in Tagen

    /* --- Toast --- */
    TOAST_DURATION: 3000,

    /* --- Memory Engine --- */
    MEMORY_DECAY_RATE: 0.001,       // pro Stunde
    MEMORY_REINFORCE_RATE: 0.15,    // pro Interaktion
    MEMORY_DECAY_INTERVAL: 60000,   // ms — Verfall alle 60 Sekunden prüfen
    MEMORY_FORGET_THRESHOLD: 0.0,   // unterhalb wird Knoten als 'empty' markiert

    /* --- Echo Engine --- */
    ECHO_BAR_COUNT: 48,
    ECHO_UPDATE_FPS: 60,

    /* --- Partikel --- */
    PARTICLE_COUNT: 25,
    PARTICLE_MIN_DURATION: 15,     // Sekunden
    PARTICLE_MAX_DURATION: 40,
    PARTICLE_MAX_DELAY: 20,

    /* --- Story --- */
    STORY_FADE_DURATION: 300,      // ms — Textübergang
    STORY_TOTAL_PAGES: 7,          // aktuell implementierte Seiten (story-data.js)

    /* --- QR Scanner --- */
    QR_SCAN_DURATION: 6000,        // ms bis Simulationsergebnis

    /* --- Zugangscodes (T3) --- */
    ACCESS_GATE_ENABLED: true,          // false = Tor ohne Code öffnbar (Demo/Review)
    ACCESS_THROTTLE_BASE_MS: 10000,    // Mindestabstand zwischen Prüfversuchen
    ACCESS_THROTTLE_CAP_MS: 300000,    // Backoff-Obergrenze nach wiederholten Fehlschlägen

    /* --- Analyse --- */
    DB_MAX_RETRIES: 3,
    DB_RETRY_DELAY: 1500
});

function _readStoredValue(key, fallback) {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    try {
        const stored = window.localStorage.getItem(key);
        return stored === null ? fallback : stored;
    } catch {
        return fallback;
    }
}

// ============================================================================
// V6-API (Konsum von index.html): loadConfig() / currentConfig() /
// resetConfigCache(). Liefert dieselben Supabase-Werte wie CONFIG, nutze
// aber optional config.local.js (gitignoret), falls dort ECHTE Werte stehen.
// Platzhalter-Werte (YOUR-PROJECT-REF / YOUR-PUBLISHABLE) zählen als
// "nicht konfiguriert" — Ehrlichkeitsklausel, kein Vortäuschen.
// ============================================================================

let _v6cached = null;

function _isPlaceholder(value) {
    return !value || value.includes('YOUR-PROJECT-REF') || value.includes('YOUR-PUBLISHABLE');
}

/**
 * Load and validate the runtime configuration. Never throws.
 * @returns {Promise<{configured: boolean, reason: string, supabaseUrl: string|null, supabaseAnonKey: string|null}>}
 */
export async function loadConfig() {
    if (_v6cached) return _v6cached;

    let url = '';
    let key = '';
    let source = 'config.service.js (CONFIG)';

    // 1) Priorität: echte Werte aus CONFIG (hardcodiert, publishable anon key)
    url = (CONFIG.SUPABASE_URL || '').trim();
    key = (CONFIG.SUPABASE_ANON_KEY || '').trim();

    // 2) Override: config.local.js, falls mit echten Werten gefüllt
    try {
        const mod = await import('./config.local.js');
        const raw = (mod && mod.CONFIG) || (typeof window !== 'undefined' && window.__BDB_CONFIG) || null;
        if (raw && typeof raw === 'object') {
            const lUrl = typeof raw.SUPABASE_URL === 'string' ? raw.SUPABASE_URL.trim() : '';
            const lKey = typeof raw.SUPABASE_ANON_KEY === 'string' ? raw.SUPABASE_ANON_KEY.trim() : '';
            if (!_isPlaceholder(lUrl) && !_isPlaceholder(lKey)) {
                url = lUrl;
                key = lKey;
                source = 'config.local.js';
            }
        }
    } catch {
        // config.local.js fehlt — erwarteter Pfad im Unkonfigurierten-Fall
    }

    const urlOk = /^https?:\/\//i.test(url) && !_isPlaceholder(url);
    const keyOk = !_isPlaceholder(key);

    if (urlOk && keyOk) {
        _v6cached = { configured: true, reason: '', supabaseUrl: url, supabaseAnonKey: key };
        return _v6cached;
    }

    _v6cached = {
        configured: false,
        reason: 'Supabase-Zugang fehlt oder enthält Platzhalter. Anleitung: public/modules/shared/config.local.js.example nach public/modules/shared/config.local.js kopieren und ausfüllen ( Quelle: ' + source + ' ).',
        supabaseUrl: urlOk ? url : null,
        supabaseAnonKey: keyOk ? key : null,
    };
    return _v6cached;
}

/** Synchronous view of the (possibly still unloaded) config for guards that already awaited it. */
export function currentConfig() {
    return _v6cached;
}

/** Test/debug hook: forget the cached config (used only if the file changes at runtime). */
export function resetConfigCache() {
    _v6cached = null;
}

export { _readStoredValue };