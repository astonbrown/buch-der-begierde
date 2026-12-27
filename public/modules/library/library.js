/**
 * LIB-002 LibraryPage (modules/library/library.js)
 *
 * Rendert die visuelle Modulbibliothek (public/modulbibliothek.html)
 * aus dem maschinenlesbaren Register LIB-001 (modules/registry.js):
 *   - Kategorienabschnitte mit Modulkarten (ID, Name, Datei,
 *     Beschreibung, Abhängigkeiten, Verwender)
 *   - Volltext-Suche über ID/Name/Datei/Beschreibung
 *   - Abhängigkeits-Chips verlinken auf dieModulkarte (Scroll +
 *     Kurzhervorhebung)
 *   - Live-Vorschau: VIS-007 SiteHeader, VIS-008 SiteFooter und
 *     ein SH-002-Toast werden direkt aus den Komponenten erzeugt
 *
 * Build-frei: ES-Modul, keine Compilation, keine Dependencies.
 */

import { MODULE_REGISTRY, getCategories, getModuleById } from '../registry.js';
import { siteHeaderHtml, mountSiteHeader } from '../visual/site-header.js';
import { siteFooterHtml, mountSiteFooter } from '../visual/site-footer.js';
import { showToast } from '../shared/toast.js';

/* ------------------------------------------------------------------
   Helpers
   ------------------------------------------------------------------ */

function _esc(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function _chip(label, opts = {}) {
    const cls = opts.cls ? ` ${opts.cls}` : '';
    if (opts.href) {
        return `<a class="lib-chip${cls}" href="#${_esc(opts.href)}" data-target="${_esc(opts.href)}">${_esc(label)}</a>`;
    }
    return `<span class="lib-chip${cls}">${_esc(label)}</span>`;
}

/* ------------------------------------------------------------------
   Modulkarte
   ------------------------------------------------------------------ */

function _cardHtml(mod) {
    const deps = mod.deps.length
        ? mod.deps.map((id) => _chip(id, { href: id })).join('')
        : _chip('keine', { cls: 'none' });
    const usedBy = mod.usedBy.length
        ? mod.usedBy.map((u) => _chip(u, { cls: getModuleById(u) ? '' : 'page' })).join('')
        : _chip('—', { cls: 'none' });

    return `
    <article class="lib-card" id="mod-${_esc(mod.id)}"
             data-search="${_esc(`${mod.id} ${mod.name} ${mod.file} ${mod.summary}`.toLowerCase())}">
        <div class="lib-card-head">
            <span class="lib-id">${_esc(mod.id)}</span>
            <span class="lib-name">${_esc(mod.name)}</span>
        </div>
        <div class="lib-file">${_esc(mod.file)}</div>
        <p class="lib-summary">${_esc(mod.summary)}</p>
        <div class="lib-meta"><span class="lib-meta-label">hängt von:</span>${deps}</div>
        <div class="lib-meta"><span class="lib-meta-label">verwendet von:</span>${usedBy}</div>
    </article>`;
}

/* ------------------------------------------------------------------
   Rendering
   ------------------------------------------------------------------ */

function _renderCategories(filter) {
    const container = document.getElementById('libCategories');
    if (!container) return;

    const query = (filter || '').trim().toLowerCase();
    let shown = 0;
    const html = getCategories().map((cat) => {
        const mods = MODULE_REGISTRY
            .filter((m) => m.category === cat.key)
            .filter((m) => !query || m.id.toLowerCase().includes(query)
                || m.name.toLowerCase().includes(query)
                || m.file.toLowerCase().includes(query)
                || m.summary.toLowerCase().includes(query))
            .sort((a, b) => a.id.localeCompare(b.id));
        shown += mods.length;
        if (!mods.length) return '';
        return `
        <section class="lib-category" data-category="${_esc(cat.key)}">
            <h2 class="lib-category-title">${_esc(cat.label)}
                <span class="lib-category-prefix">${_esc(cat.prefix)}-xxx · ${mods.length} Modul/Module</span>
            </h2>
            <div class="lib-grid">${mods.map(_cardHtml).join('')}</div>
        </section>`;
    }).join('');

    container.innerHTML = html || '<p class="lib-empty">Kein Modul passt zur Suche.</p>';
    const count = document.getElementById('libCount');
    if (count) count.textContent = `${shown} von ${MODULE_REGISTRY.length} Modulen`;
}

function _renderPreview() {
    const box = document.getElementById('libPreview');
    if (!box) return;

    // VIS-007 SiteHeader — Live aus der Komponente, mit eigenem Demo-Header
    // (Absicht: zeigt, dass die Komponente ohne Seiten-Mount funktioniert)
    const headerDemo = siteHeaderHtml({
        homeHref: 'index.html',
        logoLetter: 'B',
        title: 'Buch der Begierde',
        subtitle: 'Modulbibliothek',
        links: [
            { href: 'index.html', label: 'Einstieg' },
            { href: 'analyse.html', label: 'Geräteanalyse' },
            { href: 'modulbibliothek.html', label: 'Modulbibliothek', id: 'navBibliothek' },
        ],
        activeHref: 'modulbibliothek.html',
    });

    // VIS-008 SiteFooter — Live-Vorschau als zentrierte Einfachzeile
    const footerDemo = siteFooterHtml({
        left: 'Buch der Begierde · VIS-008 Live-Vorschau',
        centered: true,
    });

    box.innerHTML = `
        <div class="lib-preview-box lib-toast-demo">
            <div class="lib-preview-label">SH-002 ToastSystem — Live-Demo</div>
            <button type="button" id="libToastBtn">Toast anzeigen</button>
        </div>
        <div class="lib-preview-box">
            <div class="lib-preview-label">VIS-007 SiteHeader — Live aus siteHeaderHtml()</div>
            <header id="libHeaderPreview">${headerDemo}</header>
        </div>
        <div class="lib-preview-box">
            <div class="lib-preview-label">VIS-008 SiteFooter — Live aus mountSiteFooter()</div>
            <div id="libFooterPreview"></div>
        </div>`;

    const footerTarget = document.getElementById('libFooterPreview');
    if (footerTarget) footerTarget.innerHTML = footerDemo;

    const toastBtn = document.getElementById('libToastBtn');
    if (toastBtn) {
        toastBtn.addEventListener('click', () => {
            showToast('Toast-System (SH-002) funktioniert — Konfiguration aus DAT-001.', 'fa-check', 'libToastContainer');
        });
    }
}

/* ------------------------------------------------------------------
   Suche + Chip-Navigation
   ------------------------------------------------------------------ */

function _initSearch() {
    const input = document.getElementById('libSearchInput');
    if (!input) return;
    input.addEventListener('input', () => _renderCategories(input.value));
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { input.value = ''; _renderCategories(''); }
    });
}

function _initChipNavigation() {
    document.addEventListener('click', (e) => {
        const chip = e.target.closest('.lib-chip[data-target]');
        if (!chip) return;
        e.preventDefault();
        const id = chip.getAttribute('data-target');
        const card = document.getElementById(`mod-${id}`);
        if (!card) return;
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.add('highlight');
        setTimeout(() => card.classList.remove('highlight'), 1600);
    });
}

/* ------------------------------------------------------------------
   Initialisierung
   ------------------------------------------------------------------ */

function _init() {
    // Seiten-Header/Footer aus den Komponenten (VIS-007/008) —
    // die Bibliothek ist selbst ihre eigener erster Nutzer.
    mountSiteHeader(document.querySelector('header#siteHeader'), {
        homeHref: 'index.html',
        logoLetter: 'B',
        title: 'Buch der Begierde',
        subtitle: 'Modulbibliothek',
        links: [
            { href: 'index.html', label: 'Einstieg' },
            { href: 'analyse.html', label: 'Geräteanalyse' },
            { href: 'modulbibliothek.html', label: 'Modulbibliothek', id: 'navBibliothek' },
        ],
        activeHref: 'modulbibliothek.html',
    });
    mountSiteFooter(document.querySelector('footer#siteFooter'), {
        left: 'Buch der Begierde · Modulbibliothek',
        right: 'Vanilla ES6 · build-frei',
    });

    _renderCategories('');
    _renderPreview();
    _initSearch();
    _initChipNavigation();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _init, { once: true });
} else {
    _init();
}

export { _renderCategories, _renderPreview };