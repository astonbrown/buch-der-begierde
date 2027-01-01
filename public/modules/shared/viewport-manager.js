/* ===================================================================
 * SH-005 ViewportManager (modules/shared/viewport-manager.js)
 *
 * Automatische Viewport-Anpassung: hält die vollständige Darstellung
 * einer Seite (Standard-Ziel: <main>) jederzeit innerhalb der sichtbaren
 * Browser-Fläche — ohne horizontales oder vertikales Scrollen.
 *
 * Messgrundlage (wiederverwendet FUN-001 DeviceAnalyzer, keine
 * Doppel-Implementierung): getViewportMetrics() liefert die rohen Werte
 * aus window.innerWidth/innerHeight, documentElement.clientWidth/Height,
 * window.visualViewport.width/height (+scale), devicePixelRatio,
 * screen.width/height/availWidth/availHeight und die Orientierung —
 * dieselben Werte, die analyse.html über FUN-001 anzeigt.
 *
 * Skalierungsstrategie (Auftrag „Dynamische Viewport-Anpassung"):
 *   1. Nutzbare Fläche bestimmen: visualViewport wenn verfügbar (blendet
 *      mobile Browser-Leisten aus), sonst innerWidth/innerHeight. Die
 *      physikalische Bildschirmauflösung (screen.*) wird bewusst NICHT
 *      zum Scaling verwendet — Auflösung ≠ nutzbare Browser-Fläche.
 *   2. Benötigte Fläche des Ziels messen (offsetWidth/offsetHeight =
 *      untransformiertes Layoutmaß).
 *   3. Faktor s = min(1, availW/neededW, availH/neededH) — proportional,
 *      uniform (kein Verzerren), nie Vergrößerung (max 1).
 *   4. s per transform: scale() auf das Ziel anwenden; das Ziel bleibt
 *      im Flex-Zentrum von <body> zentriert → auch die skalierte
 *      Darstellung ist horizontal und vertikal zentriert.
 *   5. Überlauf-Sicherheit: html/body erhalten overflow:hidden und
 *      box-sizing:border-box (min-height:100vh + Padding würde sonst
 *      einen Scrollbalken erzeugen). Das ist eine Absicherung NACHDEM
 *      die Inhalte tatsächlich vollständig sichtbar sind — nicht die
 *      alleinige Lösung.
 *   6. body.minHeight wird auf die sichtbare Höhe gesetzt, damit die
 *      Zentrierung auch dann stimmt, wenn 100vh (mobile Browser-
 *      Leisten) größer als die sichtbare Fläche ist.
 *
 * Reaktion auf Änderungen (alle Pfade laufen in eine rAF-gebündelte
 * Neuberechnung → kein Flackern, kein Springen):
 *   - window resize (deckt Fenstergröße UND Browser-Zoom ab: Zoom ändert
 *     die CSS-Pixel-Innengröße → resize feuert)
 *   - orientationchange + screen.orientation 'change' (sofortig)
 *   - visualViewport 'resize'/'scroll' (mobile Browser-Leisten)
 *   - ResizeObserver auf das Ziel (async Inhaltsänderungen, z. B.
 *     Status-/Detail-Text von APP-001, Schriftnachladen)
 *
 * Öffentliche API:
 *   initViewportManager(options) — optional; Import initiiert automatisch,
 *     wenn window/document vorhanden und ein <main> existiert.
 *     options: { target, minScale = 0, maxScale = 1, onScale(scale, metrics) }
 *   computeFitScale(...)  — reine Berechnung (testbar, s. tools/test-…mjs)
 *   getViewportMetrics()  — Durchreichung von FUN-001
 *
 * Grenzfälle (dokumentiert, Auftrag §5): Bei extrem kleinen Viewports
 * (< ~200 px Höhe) wird der Inhalt proportional bis zur Unlesbarkeit
 * verkleinert, bleibt aber vollständig sichtbar — fullerhaltende
 * Sichtbarkeit hat Vorrang vor Bedienbarkeit. onScale() erlaubt das
 * Abfangen; der aktuelle Faktor liegt in <html data-vp-scale>.
 * =================================================================== */

import { getViewportMetrics as _getViewportMetrics } from '../functional/device-analyzer.js';

/**
 * Reine Fit-Berechnung: größtmöglicher, aber nie den viewport
 * überfüllender Skalierungsfaktor.
 * @param {number} neededWidth  untransformierte Breite des Ziels (px)
 * @param {number} neededHeight untransformierte Höhe des Ziels (px)
 * @param {number} availableWidth  sichtbare Breite (px)
 * @param {number} availableHeight sichtbare Höhe (px)
 * @param {{minScale?: number, maxScale?: number}} [options]
 * @returns {number} Skalierungsfaktor (0 < s ≤ maxScale, s ≥ minScale)
 */
export function computeFitScale(neededWidth, neededHeight, availableWidth, availableHeight, options = {}) {
    const minScale = Number.isFinite(options.minScale) ? options.minScale : 0;
    const maxScale = Number.isFinite(options.maxScale) ? options.maxScale : 1;
    if (!(neededWidth > 0) || !(neededHeight > 0)) return Math.min(maxScale, 1);
    if (!(availableWidth > 0) || !(availableHeight > 0)) return Math.min(maxScale, 1);
    // Auf 3 Nachkommastellen runden: verhindert Sub-Pixel-Flackern bei
    // wiederholten Messungen derselben Geometrie.
    const s = Math.min(maxScale, availableWidth / neededWidth, availableHeight / neededHeight);
    return Math.max(minScale, Math.round(s * 1000) / 1000);
}

/** Durchreichung der Messwerte (FUN-001) — eine Quelle, keine Duplikate. */
export function getViewportMetrics() {
    return _getViewportMetrics();
}

// ---------------------------------------------------------------------------
// Interne Zustandsverwaltung (erlaubt mehrfachen init()-Aufruf, z. B. Tests)
// ---------------------------------------------------------------------------

let _styleInjected = false;
let _target = null;
let _options = null;
let _scheduled = false;
let _lastScale = null;
let _resizeObserver = null;
const _listeners = []; // [target, type, handler, opts?] — für sauberes Abbinden

function _injectStyles() {
    if (_styleInjected) return;
    _styleInjected = true;
    const style = document.createElement('style');
    style.id = 'viewport-manager-styles';
    style.textContent = `
        /* Scrollbalken-Absicherung NACH der echten Fit-Skalierung:
           der untransformierte Layout-Kasten von <main> würde über
           min-height:100vh + body-Padding hinausragen → Spinner.
           box-sizing:border-box hält min-height inkl. Padding. */
        html, body { overflow: hidden; overscroll-behavior: none; }
        body { box-sizing: border-box; }
    `;
    document.head.appendChild(style);
}

function _on(target, type, handler, opts) {
    target.addEventListener(type, handler, opts);
    _listeners.push([target, type, handler, opts]);
}

function _detachAll() {
    for (const [t, type, handler, opts] of _listeners) {
        t.removeEventListener(type, handler, opts);
    }
    _listeners.length = 0;
}

/** Neuberechnung — gebündelt in einem requestAnimationFrame. */
function _recalc() {
    if (!_target) return;
    const metrics = _getViewportMetrics();

    // 1. Tatsächlich nutzbare Fläche: visualViewport (sichtbarer Bereich
    //    ohne mobile Browser-Leisten) hat Vorrang vor innerWidth/Height.
    const availW = metrics.visualViewport ? metrics.visualViewport.width : metrics.innerWidth;
    const availH = metrics.visualViewport ? metrics.visualViewport.height : metrics.innerHeight;

    // 2. Benötigte Fläche: untransformiertes Layoutmaß des Ziels.
    //    offsetWidth/offsetHeight bleiben von transform unberührt.
    const neededW = _target.offsetWidth;
    const neededH = _target.offsetHeight;

    // 3.+4. Faktor berechnen und proportional anwenden.
    const scale = computeFitScale(neededW, neededH, availW, availH, _options);
    if (scale !== _lastScale) {
        _lastScale = scale;
        if (scale < 1) {
            _target.style.transform = `scale(${scale})`;
        } else {
            _target.style.transform = '';
        }
        // Debug-/Test-Hook (Auftrag §10: Skalierung nachvollziehbar).
        document.documentElement.setAttribute('data-vp-scale', String(scale));
        if (typeof _options.onScale === 'function') {
            try { _options.onScale(scale, metrics); } catch { /* Glue-Fehler darf die Seite nicht brechen */ }
        }
    }

    // 6. Zentrierungssicherheit: body.minHeight auf die sichtbare Höhe,
    //    damit 100vh (inkl. Browser-Chrome) nicht größer als der sichtbare
    //    Bereich ist — sonst rutscht der Flex-Zentrum-Inhalt nach unten.
    if (availH > 0 && document.body.style.minHeight !== availH + 'px') {
        document.body.style.minHeight = availH + 'px';
    }
}

// Neuberechnung läuft SYNCHRON in den Event-Handlern: Browser throttlent
// oder friert Timer und rAF in versteckten/verdeckten Seiten ein — eine
// reine Timer-/rAF-Kette könnte dann hängen bleiben und alte Maße
// zurücklassen (Beobachtung im IAB-Harness). _recalc() selbst ist
// idempotent und geschrieben nur bei echter Änderung (_lastScale- und
// minHeight-Schwellen) → kein DOM-Churn, kein Flackern, deterministisch.
function _recalcNow() {
    _recalc();
}

/**
 * Initialisiert (oder bindet neu) die Viewport-Anpassung.
 * Mehrfachaufruf ist erlaubt: alte Listener werden abgelöst.
 * @param {{target?: Element|null, minScale?: number, maxScale?: number,
 *          onScale?: (scale: number, metrics: object) => void}} [options]
 */
export function initViewportManager(options = {}) {
    _detachAll();
    _options = options;
    _lastScale = null;

    const target = options.target || document.querySelector('main');
    if (!target) return; // ohne Ziel nichts anzupassen — kein Fehler
    _target = target;

    _injectStyles();

    // Fenstergröße + Browser-Zoom (Zoom ändert die CSS-Pixel-Innengröße)
    _on(window, 'resize', _recalcNow);
    // orientationswechsel: Legacy-Event + moderne Screen Orientation API
    _on(window, 'orientationchange', _recalcNow);
    if (window.screen && window.screen.orientation &&
        typeof window.screen.orientation.addEventListener === 'function') {
        _on(window.screen.orientation, 'change', _recalcNow);
    }
    // Mobile Browser-Leisten: visualViewport verändert die sichtbare Fläche
    if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
        _on(window.visualViewport, 'resize', _recalcNow);
        _on(window.visualViewport, 'scroll', _recalcNow);
    }
    // Async Inhaltsänderungen (Status-Text, Schriftnachladen, DB-Antwort)
    if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(_recalcNow);
        ro.observe(target);
        _resizeObserver = ro;
    }

    _recalc();
}

/** Bindet die aktuelle Anpassung ab (Rückbau, u. a. für Tests). */
export function destroyViewportManager() {
    _detachAll();
    if (_resizeObserver) { _resizeObserver.disconnect(); _resizeObserver = null; }
    if (_target) { _target.style.transform = ''; _target = null; }
    _lastScale = null;
}

// Automatik like SH-004 orientation.js: Import genügt, wenn die Seite
// ein <main> besitzt. In Node (keine window) bleibt das Modul inert,
// damit tools/test-viewport-manager.mjs die API/geometrie prüfen kann.
if (typeof window !== 'undefined' && typeof document !== 'undefined' &&
    document.querySelector('main')) {
    initViewportManager();
}

export default { initViewportManager, computeFitScale, getViewportMetrics, destroyViewportManager };