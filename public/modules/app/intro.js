/**
 * APP-003 IntroFlow (modules/app/intro.js)
 *
 * Seiten-Glue der Einführungsseite (public/intro.html).
 * Verdrahtet nur DOM und Komponenten — die eigentliche
 * Sichtbarkeit kommt aus den wiederverwendbaren Modulen:
 *   - ANI-001 AtmosphereEffects   (Partikel, Fade-In)
 *   - SH-002 ToastSystem          (Begrüßungs-Toast)
 *   - VIS-007/008 SiteHeader/Footer
 */

import { createParticles, initFadeInObserver } from '../animation/atmosphere-effects.js';
import { showToast } from '../shared/toast.js';
import { mountSiteHeader } from '../visual/site-header.js';
import { mountSiteFooter } from '../visual/site-footer.js';

/* ------------------------------------------------------------------
   Init

   Header (VIS-007) und Footer (VIS-008) werden aus den
   Komponenten montiert; intro.html enthält dazu nur leere
   Platzhalter (<header id="siteHeader">, <footer id="siteFooter">).
   ------------------------------------------------------------------ */

/** Header-/Footer-Markup der Einführungsseite (VIS-007/008). */
function _mountChrome() {
    mountSiteHeader(document.querySelector('header#siteHeader'), {
        homeHref: 'index.html',
        logoLetter: 'B',
        title: 'Buch der Begierde',
        subtitle: 'Einführung',
        links: [
            { href: 'index.html', label: 'Einstieg' },
            { href: 'intro.html', label: 'Einführung' },
            { href: 'analyse.html', label: 'Analyse' },
            { href: 'modulbibliothek.html', label: 'Bibliothek' },
        ],
        activeHref: 'intro.html',
    });
    mountSiteFooter(document.querySelector('footer#siteFooter'), {
        left: 'Buch der Begierde · Einführung',
        right: 'Vanilla ES6',
    });
}

function initIntro() {
    _mountChrome();
    createParticles('particles');
    initFadeInObserver();
    showToast('Willkommen beim Buch der Begierde', 'fa-book-open');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initIntro);
} else {
    initIntro();
}