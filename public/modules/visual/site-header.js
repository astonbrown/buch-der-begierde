/**
 * VIS-007 SiteHeader (modules/visual/site-header.js)
 *
 * wiederverwendbare Header-Komponente (Logo + Hauptnavigation).
 * Bisher stand die Header-Markup nur statisch in analyse.html;
 * als Komponente kann jede zukünftige Seite denselben Header
 * mit anderer Konfiguration erzeugen (Meisterprompt §6:
 * Anpassung über Konfigurationswerte, nicht über Code-Änderung).
 *
 * Styling kommt ausschließlich aus css/layout.css (header,
 * .logo-group, .logo-icon, .logo-text, nav a) — diese Datei
 * muss von der nutzenden Seite eingebunden sein.
 */

/**
 * Erzeugt das Header-Markup als String.
 * @param {object} [config]
 * @param {string} [config.homeHref='index.html'] — Ziel des Logo-Links
 * @param {string} [config.logoLetter='B'] — Einzelbuchstabe im Siegel
 * @param {string} [config.title='Buch der Begierde'] — fette Zeile
 * @param {string} [config.subtitle=''] — kleine Zeile unter dem Titel
 * @param {Array<{href:string,label:string,id?:string}>} [config.links=[]]
 * @param {string} [config.activeHref=''] — als .active markierter Link
 * @returns {string} HTML (kein externes Element — direkt einhängen)
 */
export function siteHeaderHtml(config = {}) {
    const {
        homeHref = 'index.html',
        logoLetter = 'B',
        title = 'Buch der Begierde',
        subtitle = '',
        links = [],
        activeHref = '',
    } = config;

    const linkHtml = links.map((l) => {
        const active = l.href === activeHref ? ' class="active"' : '';
        const id = l.id ? ` id="${l.id}"` : '';
        return `<a href="${l.href}"${id}${active}>${l.label}</a>`;
    }).join('\n            ');

    return `
        <a href="${homeHref}" class="logo-group" style="text-decoration:none;">
            <div class="logo-icon"><span>${logoLetter}</span></div>
            <div class="logo-text">
                <strong>${title}</strong>
                <span>${subtitle}</span>
            </div>
        </a>
        <nav>
            ${linkHtml}
        </nav>`;
}

/**
 * Hängt den Header in ein bestehendes <header>-Element ein.
 * @param {HTMLElement} headerEl — das <header>-Element
 * @param {object} [config] — wie siteHeaderHtml
 */
export function mountSiteHeader(headerEl, config = {}) {
    if (!headerEl) return;
    headerEl.innerHTML = siteHeaderHtml(config);
}

export default { siteHeaderHtml, mountSiteHeader };