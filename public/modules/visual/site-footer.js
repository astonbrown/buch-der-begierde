/**
 * VIS-008 SiteFooter (modules/visual/site-footer.js)
 *
 * wiederverwendbare Footer-Komponente. Bisher stand das Footer-
 * Markup statatisch in analyse.html; als Komponente konsistent
 * über Seiten hinweg nutzbar (Meisterprompt §3 A).
 *
 * Styling aus css/layout.css (footer).
 */

/**
 * Erzeugt das Footer-Markup als String.
 * @param {object} [config]
 * @param {string} [config.left=''] — linke Zeile
 * @param {string} [config.right=''] — rechte Zeile
 * @param {boolean} [config.centered=false] — .centered (eine Zeile)
 * @returns {string} HTML
 */
export function siteFooterHtml(config = {}) {
    const { left = '', right = '', centered = false } = config;
    const cls = centered ? ' class="centered"' : '';
    if (centered) {
        return `<footer${cls}><span>${left}</span></footer>`;
    }
    return `<footer${cls}><span>${left}</span><span>${right}</span></footer>`;
}

/**
 * Ersetzt den Inhalt eines <footer>-Elements oder hängt einen
 * neuen Footer an den body.
 * @param {HTMLElement|null} footerEl — vorhandenes <footer>-Element
 * @param {object} [config] — wie siteFooterHtml
 * @param {HTMLElement} [root=document.body] — Einhängenziel, falls kein Element
 */
export function mountSiteFooter(footerEl, config = {}, root = document.body) {
    const html = siteFooterHtml(config);
    if (footerEl) {
        footerEl.outerHTML = html;
        return;
    }
    root.insertAdjacentHTML('beforeend', html);
}

export default { siteFooterHtml, mountSiteFooter };