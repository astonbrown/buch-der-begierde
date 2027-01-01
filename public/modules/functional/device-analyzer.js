/**
 * FUN-001 DeviceAnalyzer (modules/functional/device-analyzer.js)
 *
 * Reine Sammel-Funktionen für Geräte-Informationen — ausgegliedert
 * aus public/js/app-analyse.js, damit die Analyse-Logik testbar und
 * von der Seiten-Darstellung entkoppelt ist (Meisterprompt §3 B).
 *
 * Keine DOM-Zugriffe, keine Seiteneffekte: nur Werte lesen und
 * zurückgeben. Das Schreiben in Elemente gehört in die
 * Seiten-Glue (modules/app/analyse.js).
 */

/** Browser-, Betriebsystem-, Sprach-, Cookie- und Online-Status. */
export function analyzeBrowser() {
    const ua = navigator.userAgent;
    let browser = 'Unbekannt';
    if (/Edg/.test(ua)) browser = 'Microsoft Edge';
    else if (/Chrome/.test(ua)) browser = 'Google Chrome';
    else if (/Firefox/.test(ua)) browser = 'Mozilla Firefox';
    else if (/Safari/.test(ua)) browser = 'Apple Safari';

    let os = 'Unbekannt';
    if (/Windows/.test(ua)) os = 'Windows';
    else if (/Mac/.test(ua)) os = 'macOS';
    else if (/Linux/.test(ua)) os = 'Linux';
    else if (/Android/.test(ua)) os = 'Android';
    else if (/iPhone|iPad/.test(ua)) os = 'iOS';

    return {
        browser,
        os,
        language: navigator.language || '—',
        cookieEnabled: navigator.cookieEnabled ? 'Ja' : 'Nein',
        online: navigator.onLine ? 'Online' : 'Offline'
    };
}

/** Bildschirm- und Anzeige-Kennzahlen. */
export function analyzeDisplay() {
    return {
        resolution: `${window.screen.width} × ${window.screen.height}`,
        viewport: `${window.innerWidth} × ${window.innerHeight}`,
        colorDepth: `${window.screen.colorDepth} Bit`,
        pixelRatio: (window.devicePixelRatio || 1).toFixed(2),
        orientation: window.matchMedia('(orientation: portrait)').matches ? 'Hochformat' : 'Querformat'
    };
}

/**
 * Rohe Viewport-/Bildschirm-Messwerte als Zahlen (nicht als
 * formatierte Strings wie analyzeDisplay()).
 *
 * Grundlage für die Viewport-Anpassung (SH-005 ViewportManager):
 *   - window.innerWidth/innerHeight      — Layout-Viewport (inkl. Browser-Chrome)
 *   - documentElement.clientWidth/Height — tatsächlich gerenderte Fläche
 *   - window.visualViewport.width/height — SICHTBARE Fläche (ohne mobile
 *                                          Browser-Leisten) + offsetTop/scale
 *   - window.devicePixelRatio             — inkl. Browser-Zoom-Einfluss
 *   - screen.width/height, availWidth/availHeight — physikalischer Bildschirm;
 *     bewusst NICHT für das Fit-Scaling verwendet (Auflösung ≠ nutzbare Fläche)
 *   - Orientierung via matchMedia
 *
 * Rein lesend, keine Seiteneffekte (Vertrag von FUN-001).
 */
export function getViewportMetrics() {
    const de = typeof document !== 'undefined' ? document.documentElement : null;
    const vv = (typeof window !== 'undefined' && window.visualViewport) || null;
    const portrait = typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(orientation: portrait)').matches
        : null;

    return {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        clientWidth: de ? de.clientWidth : window.innerWidth,
        clientHeight: de ? de.clientHeight : window.innerHeight,
        visualViewport: vv
            ? { width: vv.width, height: vv.height, offsetTop: vv.offsetTop, scale: vv.scale }
            : null,
        devicePixelRatio: (typeof window !== 'undefined' && window.devicePixelRatio) || 1,
        screen: {
            width: window.screen ? window.screen.width : 0,
            height: window.screen ? window.screen.height : 0,
            availWidth: window.screen ? window.screen.availWidth : 0,
            availHeight: window.screen ? window.screen.availHeight : 0,
        },
        orientation: portrait === null ? '—' : (portrait ? 'Hochformat' : 'Querformat'),
    };
}

/** CPU-, Speicher- und Verbindungs-Kennzahlen. */
export function analyzePerformance() {
    const cores = navigator.hardwareConcurrency || '—';
    const memory = navigator.deviceMemory ? navigator.deviceMemory + ' GB' : 'n.v.';
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;

    return {
        cores: cores.toString(),
        memory,
        connectionType: connection ? (connection.effectiveType || '—').toUpperCase() : 'n.v.',
        downlink: connection ? (connection.downlink || '—') + ' Mbps' : 'n.v.'
    };
}

/** Verfügbarkeit der untersuchten Browser-Features/APIs. */
export function analyzeFeatures() {
    return {
        webgl: (() => { try { return !!window.WebGLRenderingContext; } catch { return false; } })() ? 'Verfügbar' : 'Nicht verfügbar',
        webSpeech: 'speechSynthesis' in window ? 'Verfügbar' : 'Nicht verfügbar',
        mediaDevices: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) ? 'Verfügbar' : 'Nicht verfügbar',
        serviceWorker: 'serviceWorker' in navigator ? 'Verfügbar' : 'Nicht verfügbar',
        localStorage: (() => { try { return !!window.localStorage; } catch { return false; } })() ? 'Verfügbar' : 'Nicht verfügbar'
    };
}