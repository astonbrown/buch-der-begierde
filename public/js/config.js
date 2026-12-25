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

const REQUIRED_KEYS = ['SUPABASE_URL', 'SUPABASE_ANON_KEY'];

let cached = null;

/**
 * Load and validate the runtime configuration. Never throws.
 * @returns {Promise<{configured: boolean, reason: string, supabaseUrl: string|null, supabaseAnonKey: string|null}>}
 */
export async function loadConfig() {
  if (cached) return cached;

  let raw = null;
  try {
    // Dynamic import of a file that may not exist: the catch below is the
    // expected path in an unconfigured checkout — this is honest, not an error.
    const mod = await import('./config.local.js');
    raw = (mod && mod.CONFIG) || (typeof window !== 'undefined' && window.__BDB_CONFIG) || null;
  } catch (err) {
    raw = null;
  }

  if (!raw || typeof raw !== 'object') {
    cached = {
      configured: false,
      reason: 'config.local.js fehlt oder ist leer. Die Seite ist nicht konfiguriert — es ist keine Supabase-Verbindung hinterlegt. Anleitung: public/js/config.local.js.example nach public/js/config.local.js kopieren und ausfüllen.',
      supabaseUrl: null,
      supabaseAnonKey: null,
    };
    return cached;
  }

  const url = typeof raw.SUPABASE_URL === 'string' ? raw.SUPABASE_URL.trim() : '';
  const key = typeof raw.SUPABASE_ANON_KEY === 'string' ? raw.SUPABASE_ANON_KEY.trim() : '';

  if (!url || !key) {
    cached = {
      configured: false,
      reason: 'config.local.js ist unvollständig: SUPABASE_URL und SUPABASE_ANON_KEY müssen gesetzt sein (leere Werte zählen nicht als konfiguriert).',
      supabaseUrl: url || null,
      supabaseAnonKey: key || null,
    };
    return cached;
  }

  if (!/^https?:\/\//i.test(url)) {
    cached = {
      configured: false,
      reason: 'SUPABASE_URL muss mit http(s):// beginnen.',
      supabaseUrl: url,
      supabaseAnonKey: key,
    };
    return cached;
  }

  cached = { configured: true, reason: '', supabaseUrl: url, supabaseAnonKey: key };
  return cached;
}

/** Synchronous view of the (possibly still unloaded) config for guards that already awaited it. */
export function currentConfig() {
  return cached;
}

/** Test/debug hook: forget the cached config (used only if the file changes at runtime). */
export function resetConfigCache() {
  cached = null;
}

export { REQUIRED_KEYS };