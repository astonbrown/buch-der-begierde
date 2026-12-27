/* ===================================================================
 * SH-001 I18nSystem (modules/shared/i18n.js) — T8: i18n DE/EN
 * (build-frei, self-initialisierend)
 *
 * Architekturentscheidung 2026-12-20: build-freies Sprachmodell
 * (ES-Modul + data-i18n-Attribute), passend zur verbindlichen
 * No-Build-Architektur des Projekts (kein Framework, kein Build).
 *
 * Mechanik:
 *   - Sprache in localStorage `bdb_lang` (Standard: Deutsch —
 *     Projektsprache; bewusst keine Auto-Erkennung, damit
 *     Deutschsprachige nicht überrascht werden).
 *   - applyI18n() übersetzt alle [data-i18n] (textContent),
 *     [data-i18n-placeholder] und [data-i18n-aria] im Dokument
 *     (oder in einem Übergabe-Root) und setzt <html lang>.
 *   - Ein kleiner Umschalter (DE|EN) wird in die vorhandene Nav
 *     eingehängt — gleiche Selbst-Initialisierung wie
 *     orientation.js/buchleiste.js, keine HTML-Strukturänderung.
 *   - Beim Wechsel: Event `bdb:langchange` auf document, damit
 *     Module mit dynamischem Text (Toast, Indikator) reagieren
 *     können, wenn sie es brauchen.
 *
 * Übersetzt wird UI-Chrome; Inhaltsdaten (Story-Fragmente,
 * Stimmungswörter) bleiben Deutsch — siehe data/i18n.js.
 * =================================================================== */

import { I18N } from './i18n-dictionary.js';

const LANG_KEY = 'bdb_lang';

let _lang = 'de';
try {
  const stored = localStorage.getItem(LANG_KEY);
  if (stored === 'de' || stored === 'en') _lang = stored;
} catch (e) { /* PRIVAT-Modus o. Ä. — Deutsch bleibt */ }

/** Übersetzung eines Schlüssels; Fallback DE, dann Schlüssel selbst. */
export function t(key) {
  const dict = I18N[_lang] || I18N.de;
  return Object.prototype.hasOwnProperty.call(dict, key) ? dict[key]
       : Object.prototype.hasOwnProperty.call(I18N.de, key) ? I18N.de[key]
       : key;
}

export function getLang() { return _lang; }

/**
 * Übersetzt alle gekennzeichneten Elemente.
 * @param {ParentNode} [root] Bereich (Default: document) — Chrome-
 *   Module rufen das nach ihrer Injektion auf, damit die Reihenfolge
 *   der Skripte egal ist.
 */
export function applyI18n(root) {
  const scope = root || document;
  scope.querySelectorAll('[data-i18n]').forEach((el) => {
    const val = t(el.getAttribute('data-i18n'));
    if (el.textContent !== val) el.textContent = val;
  });
  scope.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
  });
  scope.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
  });
  if (scope === document || scope === document.documentElement) {
    document.documentElement.setAttribute('lang', _lang);
    const toggle = document.getElementById('i18n-toggle');
    if (toggle) toggle.textContent = _lang === 'de' ? 'EN' : 'DE';
  }
}

/** Sprache setzen, persistent speichern, DOM + Event auslösen. */
export function setLang(lang) {
  if (lang !== 'de' && lang !== 'en') return;
  if (lang === _lang) return;
  _lang = lang;
  try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* wie oben */ }
  applyI18n();
  document.dispatchEvent(new CustomEvent('bdb:langchange', { detail: { lang } }));
}

/* --- Umschalter (DE|EN) in die vorhandene Nav hängen ------------- */

function _injectToggle() {
  if (document.getElementById('i18n-toggle')) return;
  const nav = document.querySelector('nav');
  if (!nav) return; // Seite ohne Nav (analyse/archiv) — kein Umschalter

  const style = document.createElement('style');
  style.id = 'i18n-toggle-style';
  // Bewusst eigener Scope über #i18n-toggle: layout.css stylet global
  // `nav a` (Mono-Pillen) — hier ein <button>, damit nichts kollidiert.
  style.textContent = `
    #i18n-toggle {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.68rem; letter-spacing: 0.08em;
      color: var(--gold-dim, #b8943e);
      background: transparent; cursor: pointer;
      border: 1px solid rgba(138, 109, 50, 0.5);
      border-radius: 999px; padding: 0.25em 0.9em;
      align-self: center; margin-left: 0.4em;
      transition: color .3s, border-color .3s;
    }
    #i18n-toggle:hover, #i18n-toggle:focus-visible {
      color: var(--gold, #c9a44c); border-color: var(--gold, #c9a44c);
      outline: none;
    }
    @media (prefers-reduced-motion: reduce) { #i18n-toggle { transition: none; } }
  `;
  document.head.appendChild(style);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'i18n-toggle';
  btn.textContent = _lang === 'de' ? 'EN' : 'DE';
  btn.setAttribute('aria-label', 'Sprache wechseln / Switch language');
  btn.title = 'DE | EN';
  btn.addEventListener('click', () => setLang(_lang === 'de' ? 'en' : 'de'));
  nav.appendChild(btn);
}

function _setup() {
  _injectToggle();
  applyI18n();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', _setup, { once: true });
} else {
  _setup();
}

export default { t, getLang, setLang, applyI18n };