/* ===================================================================
 * SH-004 OrientationGuide (modules/shared/orientation.js)
 * Ex orientation.js — Querformat-Führung (Master-Prompt §4)
 *
 * Zeigt auf Mobilgeräten im Hochformat einen gestalteten Drehhinweis
 * („Drehe dein Gerät und öffne die Welt der Geschichten.") mit einer
 * dezenten Buch-Dreh-Animation. Nach dem Drehen verschwindet der
 * Hinweis automatisch und die Anwendung ist nutzbar.
 *
 * Technik (bewusst mehrschichtig, da Browser die physische Drehung
 * nicht erzwingen können):
 *   1. Erkennung via matchMedia('(orientation: portrait)') — funktioniert überall.
 *   2. Screen Orientation API ('change'-Event), wo unterstützt — für
 *      sofortiges Reagieren ohne Resize-Debounce.
 *   3. Barrierearme Alternative: Button „Trotzdem fortfahren" setzt
 *      localStorage-Flag `bdb_orientation_ignore`, dann erscheint der
 *      Hinweis nie wieder (Gewohnerschutz, kein Zwang).
 *
 * Desktop-Fenster (any-pointer: fine) werden bewusst NICHT blockiert —
 * schmale Desktop-Fenster sollen laut Master-Prompt benutzbar bleiben.
 * =================================================================== */

import { applyI18n } from './i18n.js';

const IGNORE_KEY = 'bdb_orientation_ignore';

// Nur Mobilgeräte im Hochformat: grober Zeiger ODER kleine Breite.
const mqPortrait = window.matchMedia('(orientation: portrait)');
const mqCoarse = window.matchMedia('(any-pointer: coarse)');
const mqReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let _overlay = null;
let _img = null;

function _shouldShow() {
    if (localStorage.getItem(IGNORE_KEY) === '1') return false;
    // Vorschau-Hook: ?orient=test erzwingt den Hinweis auch auf Desktop,
    // damit die Gestaltung ohne Mobilgerät prüfbar bleibt.
    if (new URLSearchParams(location.search).get('orient') === 'test') return true;
    return mqPortrait.matches && mqCoarse.matches;
}

function _buildOverlay() {
    const root = document.createElement('div');
    root.id = 'orientation-overlay';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'orientation-title');

    // Stil isoliert injiziert: hält das Design-System (variables.css)
    // an einer Stelle, ohne sechs HTML-Dateien zusätzliche <link>-Tags
    // einbinden zu müssen. Farben corresponden zu css/variables.css.
    const style = document.createElement('style');
    style.textContent = `
        #orientation-overlay {
            position: fixed; inset: 0; z-index: 10000;
            display: flex; flex-direction: column;
            align-items: center; justify-content: center; gap: 2rem;
            padding: 2rem; text-align: center;
            background:
                radial-gradient(ellipse at 50% 35%, rgba(122, 31, 31, 0.18), transparent 60%),
                linear-gradient(160deg, #1a160f 0%, #0f0a05 100%);
            color: #e8d9b5;
            font-family: 'Cormorant Garamond', serif;
            opacity: 0; visibility: hidden; pointer-events: none;
            transition: opacity .5s var(--ease-out-expo, ease), visibility .5s;
        }
        #orientation-overlay.visible { opacity: 1; visibility: visible; pointer-events: auto; }

        /* Stilisiertes, auf dem Rücken liegend „atmendes" Buch */
        #orientation-overlay .book-stage {
            width: min(46vw, 220px); aspect-ratio: 3 / 2;
            perspective: 900px;
        }
        #orientation-overlay .book {
            position: relative; width: 100%; height: 100%;
            transform-style: preserve-3d;
            animation: orientation-book-tilt 3.2s ease-in-out infinite;
        }
        #orientation-overlay .page {
            position: absolute; top: 0; bottom: 0; width: 48%;
            background: linear-gradient(105deg, #efe3c2, #dcc99a 70%, #c9b58f);
            border: 1px solid rgba(109, 83, 35, 0.55);
            box-shadow: inset 0 0 18px rgba(58, 42, 26, 0.35), 0 10px 30px rgba(0,0,0,.5);
        }
        #orientation-overlay .page.left {
            left: 1%; border-radius: 6px 2px 2px 6px;
            transform: rotateY(14deg); transform-origin: right center;
        }
        #orientation-overlay .page.right {
            right: 1%; border-radius: 2px 6px 6px 2px;
            transform: rotateY(-14deg); transform-origin: left center;
        }
        #orientation-overlay .page::after {
            /* dezente „Textzeilen" als Linien */
            content: ''; position: absolute; inset: 14% 12%;
            background: repeating-linear-gradient(
                to bottom,
                transparent 0 9px,
                rgba(58, 42, 26, 0.28) 9px 10px
            );
            mask-image: linear-gradient(to bottom, #000 70%, transparent);
            -webkit-mask-image: linear-gradient(to bottom, #000 70%, transparent);
        }
        #orientation-overlay .spine {
            position: absolute; left: 50%; top: -2%; bottom: -2%; width: 6px;
            transform: translateX(-50%);
            background: linear-gradient(to right, #3a2a1a, #6b4a2a, #3a2a1a);
            border-radius: 3px;
        }
        @keyframes orientation-book-tilt {
            0%, 100% { transform: rotateZ(0deg) rotateX(8deg); }
            50%      { transform: rotateZ(-8deg) rotateX(8deg); }
        }

        #orientation-overlay h1 {
            font-family: 'Cinzel', serif; font-weight: 400;
            font-size: clamp(1.1rem, 4.5vw, 1.6rem);
            letter-spacing: 0.06em; color: #c9a44c;
            margin: 0; max-width: 22em;
        }
        #orientation-overlay p {
            margin: 0; font-size: clamp(0.95rem, 3.5vw, 1.15rem);
            color: #c9b58f; font-style: italic; max-width: 26em;
        }
        #orientation-overlay button {
            font-family: 'Cinzel', serif; font-size: 0.85rem;
            letter-spacing: 0.12em; text-transform: uppercase;
            color: #c9b58f; background: transparent;
            border: 1px solid rgba(138, 109, 50, 0.6);
            padding: 0.7em 1.6em; cursor: pointer;
            transition: color .3s, border-color .3s;
        }
        #orientation-overlay button:hover,
        #orientation-overlay button:focus-visible {
            color: #c9a44c; border-color: #c9a44c; outline: none;
        }

        /* Barrierefreiheit: reduzierte Bewegung → Book still */
        @media (prefers-reduced-motion: reduce) {
            #orientation-overlay .book { animation: none; }
            #orientation-overlay { transition: none; }
        }
    `;
    document.head.appendChild(style);

    root.innerHTML = `
        <div class="book-stage" aria-hidden="true">
            <div class="book">
                <div class="page left"></div>
                <div class="page right"></div>
                <div class="spine"></div>
            </div>
        </div>
        <h1 id="orientation-title" data-i18n="orientation.title">Drehe dein Gerät und öffne die Welt der Geschichten.</h1>
        <p data-i18n="orientation.text">Das Buch erwartet dich im Querformat — wie ein Folio auf einer Studienbank.</p>
        <button type="button" id="orientation-continue" data-i18n="orientation.continue">Trotzdem fortfahren</button>
    `;
    document.body.appendChild(root);
    _overlay = root;
    applyI18n(root); // T8: injizierter Chrome folgt der gewählten Sprache

    root.querySelector('#orientation-continue').addEventListener('click', () => {
        localStorage.setItem(IGNORE_KEY, '1');
        _hide();
    });

    // Escape = „trotzdem fortfahren" (Tastaturbedienung, Master-Prompt §12)
    document.addEventListener('keydown', (e) => {
        if (!_overlay.classList.contains('visible')) return;
        if (e.key === 'Escape') {
            localStorage.setItem(IGNORE_KEY, '1');
            _hide();
        } else if (e.key === 'Tab') {
            // T7.3 Fokus-Falle: das Overlay ist der einzige Fokus-Stop —
            // Tab soll nicht in den verdeckten Hintergrund wandern.
            e.preventDefault();
            const btn = _overlay.querySelector('#orientation-continue');
            if (btn && document.activeElement !== btn) btn.focus();
        }
    });
}

function _show() {
    if (!_overlay) return;
    _overlay.classList.add('visible');
    const btn = _overlay.querySelector('#orientation-continue');
    if (btn) btn.focus({ preventScroll: true });
}

function _hide() {
    if (_overlay) _overlay.classList.remove('visible');
}

let _resizeTimer = null;
function _evaluate() {
    if (_shouldShow()) _show(); else _hide();
}

function init() {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _buildOverlay, { once: true });
    } else {
        _buildOverlay();
    }

    // Primär: Screen Orientation API (sofortig, ohne Debounce)
    if (window.screen && screen.orientation && typeof screen.orientation.addEventListener === 'function') {
        screen.orientation.addEventListener('change', _evaluate);
    }
    // Fallback/ergänzend: Media-Query-Änderung (deckt auch Desktop-Resize ab)
    const onMqChange = () => _evaluate();
    if (typeof mqPortrait.addEventListener === 'function') {
        mqPortrait.addEventListener('change', onMqChange);
    } else if (typeof mqPortrait.addListener === 'function') {
        mqPortrait.addListener(onMqChange); // Legacy-Safari
    }
    // Safety-Net: gelegentlicher Resize (alte Browser, exotische Zustände)
    window.addEventListener('resize', () => {
        clearTimeout(_resizeTimer);
        _resizeTimer = setTimeout(_evaluate, 250);
    });

    _evaluate();
}

init();

export default { init };