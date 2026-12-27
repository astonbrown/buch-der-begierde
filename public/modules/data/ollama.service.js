/**
 * DAT-005 OllamaService (modules/data/ollama.service.js)
 * Ex js/config.js — Ollama-Anbindung (lokales LLM, V6-Vertrag).
 *
 * Aus config.js ausgegliedert, damit die Kernkonfiguration
 * (config.service.js) frei von Service-Logik bleibt.
 * Konfigurationsreihenfolge: Aufruf-Overrides → localStorage → CONFIG.
 */

import { CONFIG, _readStoredValue } from '../data/config.service.js';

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