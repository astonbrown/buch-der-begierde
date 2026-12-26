/**
 * config.js — Laufzeitkonfiguration (Master-Prompt 1.3, 22.1)
 *
 * Die statische Website hat KEINEN Build-Schritt. Die Zugangsdaten werden
 * deshalb über eine optionale, vom Entwickler angelegte Datei geliefert:
 *
 *   public/js/config.local.js   (created from config.local.js.example)
 *
 * That file must set `window.__BDB_CONFIG` (and/or export `CONFIG`) with:
 *   - SUPABASE_URL      : https://<project>.supabase.co
 *   - SUPABASE_ANON_KEY : the PUBLISHABLE anon key (safe for the frontend)
 *
 * The service_role key must NEVER appear anywhere under public/ (Master-Prompt 1.3).
 *
 * If config.local.js is missing or invalid, this module reports an honest
 * "not configured" state; pages must then show setup instructions instead of
 * pretending to work (Ehrlichkeitsklausel, Master-Prompt 0.4).
 */

export const REQUIRED_KEYS = ['SUPABASE_URL', 'SUPABASE_ANON_KEY'];

/**
 * config.js — Zentrale Konfiguration
 * Enthält alle Konstanten, API-Keys und Schwellenwerte.
 * Wird von allen anderen Modulen importiert.
 */

function _readStoredValue(key, fallback) {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    try {
        const stored = window.localStorage.getItem(key);
        return stored === null ? fallback : stored;
    } catch {
        return fallback;
    }
}

export const CONFIG = Object.freeze({
    /* --- Supabase --- */
    SUPABASE_URL: 'https://irnzjpdjgmhjmcjpxhtt.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_P29HGLcTAeepw_900GGLbQ_KNA5gSQe',

    /* --- Version --- */
    VERSION: '0.6.0',

    /* --- Fragment-Selektor --- */
    MAX_FRAGMENTS: 3,

    /* --- Eingabe --- */
    MIN_EINGABE_LENGTH: 5,
    MAX_EINGABEN: 50,

    /* --- Cookie --- */
    COOKIE_NAME: 'bdb_cid',
    COOKIE_EXPIRY_YEARS: 2,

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

    /* --- Ollama (V6-Vertrag: lokal installiertes qwen4) --- */
    OLLAMA_ENDPOINT: 'http://localhost:11434',
    OLLAMA_MODEL: 'qwen4',
    OLLAMA_TIMEOUT: 4000,
    OLLAMA_ENABLED: true,

    /* --- Analyse --- */
    DB_MAX_RETRIES: 3,
    DB_RETRY_DELAY: 1500
});

export function createOllamaConfig(overrides = {}) {
    const endpoint = (overrides.endpoint ?? _readStoredValue('bdb_ollama_endpoint', CONFIG.OLLAMA_ENDPOINT)).toString().trim();
    const model = (overrides.model ?? _readStoredValue('bdb_ollama_model', CONFIG.OLLAMA_MODEL)).toString().trim();
    const enabled = overrides.enabled ?? (_readStoredValue('bdb_ollama_enabled', String(CONFIG.OLLAMA_ENABLED)) !== 'false');
    const timeout = Number.isFinite(overrides.timeout)
        ? overrides.timeout
        : Number(_readStoredValue('bdb_ollama_timeout', String(CONFIG.OLLAMA_TIMEOUT))) || CONFIG.OLLAMA_TIMEOUT;

    return Object.freeze({ endpoint, model, enabled, timeout });
}

function _buildOllamaProbeUrls(endpoint) {
    const normalized = (endpoint ?? '').toString().trim();
    const baseCandidates = [];

    if (normalized) {
        baseCandidates.push(normalized);
    }

    const fallbackCandidates = [];
    const defaultBase = CONFIG.OLLAMA_ENDPOINT;

    if (normalized !== defaultBase) {
        fallbackCandidates.push(defaultBase);
    }

    if (!normalized.includes('127.0.0.1') && !normalized.includes('localhost')) {
        fallbackCandidates.push('http://127.0.0.1:11434');
    }

    if (!normalized.includes('localhost') && !normalized.includes('127.0.0.1')) {
        fallbackCandidates.push('http://localhost:11434');
    }

    const seen = new Set();
    const urls = [];

    for (const candidate of [...baseCandidates, ...fallbackCandidates]) {
        const clean = candidate.replace(/\/$/, '');
        if (!clean) continue;
        if (!seen.has(clean)) {
            seen.add(clean);
            urls.push(`${clean}/api/tags`);
        }
    }

    return urls;
}

export async function testOllamaConnection(options = {}) {
    const config = createOllamaConfig(options);

    if (!config.enabled) {
        return { ok: false, message: 'Ollama ist deaktiviert.', endpoint: config.endpoint, model: config.model };
    }

    const probeUrls = _buildOllamaProbeUrls(config.endpoint);
    let lastError = null;
    let lastStatus = null;

    for (const url of probeUrls) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), config.timeout);
            const response = await fetch(url, {
                signal: controller.signal,
                headers: { Accept: 'application/json' }
            });
            clearTimeout(timeoutId);

            if (!response.ok) {
                lastStatus = response.status;
                lastError = new Error(`HTTP ${response.status}`);
                continue;
            }

            const data = await response.json().catch(() => null);
            const models = Array.isArray(data?.models)
                ? data.models.map((item) => item.name ?? item.model).filter(Boolean)
                : [];

            const endpoint = new URL(url);
            const endpointUrl = `${endpoint.protocol}//${endpoint.host}`;

            return {
                ok: true,
                message: models.length
                    ? `Verbindung zu Ollama erfolgreich (${models[0]})`
                    : 'Verbindung zu Ollama erfolgreich, aber keine Modelle gefunden.',
                endpoint: endpointUrl,
                model: config.model,
                models
            };
        } catch (error) {
            lastError = error;
        }
    }

    const message = lastError?.name === 'AbortError'
        ? `Zeitüberschreitung nach ${config.timeout} ms. Prüfe, ob Ollama unter ${config.endpoint} läuft.`
        : `Keine Verbindung zu Ollama: ${lastError?.message || 'Unbekannter Fehler'}`;

    return {
        ok: false,
        message,
        endpoint: config.endpoint,
        model: config.model,
        status: lastStatus
    };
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
    let source = 'config.js (CONFIG)';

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
        reason: 'Supabase-Zugang fehlt oder enthält Platzhalter. Anleitung: public/js/config.local.js.example nach public/js/config.local.js kopieren und ausfüllen ( Quelle: ' + source + ' ).',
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
