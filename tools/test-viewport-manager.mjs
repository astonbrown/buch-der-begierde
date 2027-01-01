// test-viewport-manager.mjs — Qualitätsprüfung der Viewport-Fit-Logik (SH-005).
//
// Zwei Prüfebenen (analog tools/test-title-lang.mjs, ohne Browser-Abhängigkeit):
//   A) Rein: computeFitScale() gegen die Viewport-Tabelle aus Auftrag §9
//      (1920×1080 … 320×568) — korrekter Faktor, nie Vergrößerung,
//      skaliertes Maß passt in die verfügbare Fläche, minScale-Grenze.
//   B) Integration: das Modul läuft gegen gemockte Browser-Globals
//      (window/document/visualViewport/ResizeObserver/rAF). Geprüft:
//      init setzt transform + data-vp-scale + body.minHeight, resize- und
//      visualViewport-Listener lösen Neuberechnung aus, onScale-Callback,
//      destroyViewportManager baut sauber ab, Import ohne window bleibt inert.
//
// Start: node tools/test-viewport-manager.mjs   (Exit-Code 1 bei Fehlern)
import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MOD = pathToFileURL(join(ROOT, 'public', 'modules', 'shared', 'viewport-manager.js')).href;

let fail = 0;
function check(ok, label, extra = '') {
    console.log(`${ok ? 'OK ' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`);
    if (!ok) fail++;
}

// ===========================================================================
// A) Reine Berechnung
// ===========================================================================
const { computeFitScale } = await import(MOD);

// Viewport-Tabelle aus Auftrag §9 (Breite × Höhe)
const VIEWPORTS = [
    ['Desktop Full HD', 1920, 1080],
    ['Desktop klein', 1366, 768],
    ['Laptop', 1280, 720],
    ['Tablet Querformat', 1024, 768],
    ['Tablet Hochformat', 768, 1024],
    ['Smartphone', 390, 844],
    ['Smartphone klein', 320, 568],
];

// Inhaltsmaße, die die Einstiegsseite tatsächlich annehmen kann:
// <main> ist max. 34rem (544px) breit; Höhe variiert mit Status-/Detail-Text.
const CONTENT_VARIANTS = [
    ['kleiner Inhalt', 320, 260],
    ['typischer Inhalt', 544, 420],
    [' langer Detailtext', 544, 700],
];

console.log('--- A) computeFitScale: Viewport-Tabelle aus Auftrag §9 ---');
for (const [name, vw, vh] of VIEWPORTS) {
    for (const [cname, cw, ch] of CONTENT_VARIANTS) {
        const s = computeFitScale(cw, ch, vw, vh);
        // 1) Nie größer als 1 (keine Vergrößerung), nie <= 0
        const bounded = s > 0 && s <= 1;
        // 2) Skaliertes Maß passt in die verfügbare Fläche (Toleranz 1px,
        //    da Rundung auf 3 Nachkommastellen)
        const fitsW = cw * s <= vw + 1;
        const fitsH = ch * s <= vh + 1;
        // 3) wenn der Inhalt passt, darf NICHT verkleinert werden
        const exact = (cw <= vw && ch <= vh) ? (s === 1) : true;
        check(bounded && fitsW && fitsH && exact,
            `${name} ${vw}×${vh} / ${cname} ${cw}×${ch}`,
            `s=${s}`);
    }
}

// Grenzfälle der reinen Funktion
check(computeFitScale(0, 0, 320, 568) === 1, 'needed=0 → s=1 (kein Teilung durch 0)');
check(computeFitScale(544, 420, 0, 0) > 0, 'available=0 → s>0 (minScale-Grenze, kein NaN/Infinity)');
check(computeFitScale(1080, 1400, 320, 568, { minScale: 0.5 }) === 0.5, 'minScale=0.5 wird nicht unterschritten');
// Rundung: 390/544 = 0.716911… → 0.717
check(computeFitScale(544, 420, 390, 844) === 0.717, 'Faktor auf 3 Nachkommastellen gerundet',
    `s=${computeFitScale(544, 420, 390, 844)}`);

// ===========================================================================
// B) Integration gegen gemockte Browser-Globals
// ===========================================================================
console.log('\n--- B) Integration: init/resize/visualViewport/destroy ---');

function makeEnv({ vw, vh, vv = null, contentW = 544, contentH = 420, dpr = 1 }) {
    const attrs = {};
    const listeners = new Map(); // type -> Set<handler> (pro Mock-Fenster)
    const roInstances = [];
    const target = {
        offsetWidth: contentW, offsetHeight: contentH,
        style: {},
    };
    const win = {
        innerWidth: vw, innerHeight: vh,
        devicePixelRatio: dpr,
        visualViewport: vv,
        screen: { width: 1920, height: 1080, availWidth: 1920, availHeight: 1040, orientation: null },
        matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {} }),
        addEventListener(type, handler) {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type).add(handler);
        },
        removeEventListener(type, handler) {
            if (listeners.has(type)) listeners.get(type).delete(handler);
        },
        _fire(type) { for (const h of listeners.get(type) || []) h(); },
        _listenerCount() { let n = 0; for (const s of listeners.values()) n += s.size; return n; },
    };
    const doc = {
        documentElement: {
            setAttribute: (k, v) => { attrs[k] = v; },
            getAttribute: (k) => (k in attrs ? attrs[k] : null),
            clientWidth: vw, clientHeight: vh,
        },
        head: { appendChild() {} },
        body: { style: {} },
        querySelector: (sel) => (sel === 'main' ? target : null),
        createElement: () => ({ id: '', textContent: '' }),
    };
    globalThis.window = win;
    globalThis.document = doc;
    globalThis.requestAnimationFrame = (cb) => { cb(); return 0; };
    globalThis.ResizeObserver = class { constructor(cb) { this.cb = cb; roInstances.push(this); } observe() {} disconnect() {} };
    return { win, doc, attrs, target, roInstances };
}

// B1: Import ohne Browser-Globals bleibt inert (Node-Tauglichkeit)
{
    // keine window/document-Globals gesetzt → Modul-Import darf nicht werfen
    const fresh = await import(MOD + '?probe=inert');
    check(typeof fresh.initViewportManager === 'function', 'Import ohne window: inert, API vorhanden');
}

// B2: kleiner Smartphone-Viewport (320×568) mit zu hohem Inhalt
{
    const env = makeEnv({ vw: 320, vh: 568, contentW: 400, contentH: 900 });
    const vm = await import(MOD + '?case=b2');
    vm.initViewportManager();
    const s = Number(env.attrs['data-vp-scale'] ?? env.doc.documentElement.getAttribute('data-vp-scale'));
    const expected = Math.min(1, 320 / 400, 568 / 900); // 0.631
    check(Math.abs(s - expected) < 0.002, '320×568: transform skaliert auf Fit-Faktor', `s=${env.doc.documentElement.getAttribute('data-vp-scale')}, erwartet ~${expected.toFixed(3)}`);
    check(env.target.style.transform === `scale(${env.doc.documentElement.getAttribute('data-vp-scale')})`, 'target.style.transform gesetzt');
    check(env.doc.body.style.minHeight === '568px', 'body.minHeight = sichtbare Höhe');
}

// B3: Window-Resize verkleinert die Fläche → Neuberechnung
{
    const env = makeEnv({ vw: 1920, vh: 1080, contentW: 544, contentH: 420 });
    const vm = await import(MOD + '?case=b3');
    vm.initViewportManager();
    check(env.doc.documentElement.getAttribute('data-vp-scale') === '1', '1920×1080: kein Scaling (s=1)');
    check(env.target.style.transform === '', '1920×1080: transform leer');
    // Viewport schrumpft auf 320×400 (Inhalt passt dann nicht mehr)
    env.win.innerWidth = 320; env.win.innerHeight = 400;
    env.doc.documentElement.clientWidth = 320; env.doc.documentElement.clientHeight = 400;
    env.win._fire('resize');
    const s = Number(env.doc.documentElement.getAttribute('data-vp-scale'));
    check(Math.abs(s - Math.min(320 / 544, 400 / 420)) < 0.002, 'resize → Verkleinerung',
        `s=${s}, erwartet ~${Math.min(320 / 544, 400 / 420).toFixed(3)}`);
    // Zurück auf Desktop → transform wieder leer (kein Zurück-Zaubern)
    env.win.innerWidth = 1920; env.win.innerHeight = 1080;
    env.win._fire('resize');
    check(env.target.style.transform === '', 'resize zurück → s=1, transform geleert');
}

// B4: visualViewport (mobile Browser-Leisten) hat Vorrang vor innerHeight
{
    const vv = { width: 390, height: 700, offsetTop: 0, scale: 1 };
    const env = makeEnv({ vw: 390, vh: 844, vv, contentW: 544, contentH: 1000 });
    const vm = await import(MOD + '?case=b4');
    vm.initViewportManager();
    // ohne vv: s aus 844/1000; mit vv: s aus 700/1000 → kleiner
    const s = Number(env.doc.documentElement.getAttribute('data-vp-scale'));
    check(Math.abs(s - 0.7) < 0.002, 'visualViewport.height begrenzt, nicht innerHeight', `s=${s}, erwartet 0.7`);
    // Browser-Leiste blendet sich ein → vv.height schrumpft. Der Mock-vv
    // hat keine eigene Event-Infrastruktur; da _recalc() die vv-Werte bei
    // jedem Lauf frisch liest, genügt ein resize-Impuls nach der Änderung:
    vv.height = 500;
    env.win._fire('resize');
    const s2 = Number(env.doc.documentElement.getAttribute('data-vp-scale'));
    check(Math.abs(s2 - 0.5) < 0.002, 'vv.height-Änderung wird beim nächsten recalc wirksam', `s=${s2}, erwartet 0.5`);
    check(env.doc.body.style.minHeight === '500px', 'body.minHeight folgt vv.height');
}

// B5: onScale-Callback + destroyViewportManager
{
    const env = makeEnv({ vw: 320, vh: 568, contentW: 400, contentH: 900 });
    const vm = await import(MOD + '?case=b5');
    let lastScale = null;
    vm.initViewportManager({ onScale: (s) => { lastScale = s; } });
    check(lastScale !== null && lastScale <= 1, 'onScale wird bei Skalierung aufgerufen');
    const before = env.win._listenerCount();
    vm.destroyViewportManager();
    check(env.win._listenerCount() === 0, 'destroy entfernt alle window-Listener', `${before} → 0`);
    check(env.target.style.transform === '', 'destroy leert transform');
}

// B6: Browser-Zoom simuliert (devicePixelRatio + innerWidth ändern sich)
{
    const env = makeEnv({ vw: 1280, vh: 720, contentW: 544, contentH: 420 });
    const vm = await import(MOD + '?case=b6');
    vm.initViewportManager();
    check(env.doc.documentElement.getAttribute('data-vp-scale') === '1', 'Zoom 100 %: s=1');
    // Zoom 150 %: CSS-Pixel-Viewport schrumpft auf 853×480
    env.win.innerWidth = 853; env.win.innerHeight = 480; env.win.devicePixelRatio = 1.5;
    env.win._fire('resize');
    check(Number(env.doc.documentElement.getAttribute('data-vp-scale')) === 1,
        'Zoom 150 %: Inhalt (544×420) passt noch in 853×480 → s=1');
    // Zoom 200 %: 640×360 → Höhe 420 > 360 → verkleinern
    env.win.innerWidth = 640; env.win.innerHeight = 360;
    env.win._fire('resize');
    const s = Number(env.doc.documentElement.getAttribute('data-vp-scale'));
    check(Math.abs(s - 360 / 420) < 0.002, 'Zoom 200 %: vertikaler Fit', `s=${s}`);
}

console.log(fail === 0 ? '\nALLE TESTS OK' : `\n${fail} TEST(S) FEHLGESCHLAGEN`);
process.exit(fail === 0 ? 0 : 1);