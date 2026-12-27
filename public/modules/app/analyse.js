/**
 * APP-002 AnalyzeFlow (modules/app/analyse.js)
 *
 * Seiten-Glue der Geräteanalyse-Seite (public/analyse.html).
 * Ersetzt das frühere public/js/app-analyse.js. Die eigentlichen
 * Analyse-Funktionen (reine Datensammlung) liegen in
 * FUN-001 DeviceAnalyzer; diese Datei verdrahtet nur DOM,
 * Buttons und Datenquellen:
 *   - FUN-001 DeviceAnalyzer      (Browser-/Display-/Leistung/-APIs)
 *   - ANI-001 AtmosphereEffects   (Partikel, Fade-In)
 *   - SH-002 ToastSystem          (Benachrichtigungen)
 *   - SH-003 SiteNavigation       (setDbStatus)
 *   - DAT-002 SupabaseDataService (DB-Test)
 *   - DAT-005 OllamaService       (Ollama-Test)
 *   - VIS-007/008 SiteHeader/Footer (optional, falls Platzhalter im DOM)
 */

import { createParticles, initFadeInObserver } from '../animation/atmosphere-effects.js';
import { showToast } from '../shared/toast.js';
import { setDbStatus } from '../shared/navigation.js';
import DB from '../data/supabase.service.js';
import { createOllamaConfig, testOllamaConnection } from '../data/ollama.service.js';
import { mountSiteHeader } from '../visual/site-header.js';
import { mountSiteFooter } from '../visual/site-footer.js';
import {
    analyzeBrowser, analyzeDisplay, analyzePerformance, analyzeFeatures,
} from '../functional/device-analyzer.js';

/* ------------------------------------------------------------------
   Renderer — schreibt Werte in die DOM-Elemente
   ------------------------------------------------------------------ */

function _setValue(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

function _renderBrowser(d) {
    _setValue('anaBrowser', d.browser);
    _setValue('anaOs', d.os);
    _setValue('anaLanguage', d.language);
    _setValue('anaCookie', d.cookieEnabled);
    _setValue('anaOnline', d.online);
    _setValue('sumBrowser', d.browser);
}

function _renderDisplay(d) {
    _setValue('anaResolution', d.resolution);
    _setValue('anaViewport', d.viewport);
    _setValue('anaColorDepth', d.colorDepth);
    _setValue('anaPixelRatio', d.pixelRatio);
    _setValue('anaOrientation', d.orientation);
    _setValue('sumResolution', d.resolution);
}

function _renderPerformance(d) {
    _setValue('anaCores', d.cores);
    _setValue('anaMemory', d.memory);
    _setValue('anaConnType', d.connectionType);
    _setValue('anaDownlink', d.downlink);
}

function _renderFeatures(d) {
    _setValue('anaWebgl', d.webgl);
    _setValue('anaWebSpeech', d.webSpeech);
    _setValue('anaMediaDevices', d.mediaDevices);
    _setValue('anaServiceWorker', d.serviceWorker);
    _setValue('anaLocalStorage', d.localStorage);

    // Count available features for summary
    const featureCount = Object.values(d).filter(f => f === 'Verfügbar').length;
    _setValue('sumFeatures', featureCount + '/5');
}

function _setOllamaStatus(message, ok) {
    const el = document.getElementById('ollamaStatus');
    if (!el) return;
    el.textContent = message;
    el.style.color = ok ? 'var(--accent, #8f6b3f)' : 'var(--accent-danger, #b33a3a)';
}

/* ------------------------------------------------------------------
   Init

   Header (VIS-007) und Footer (VIS-008) werden aus den
   Komponenten montiert; analyse.html enthält dazu nur leere
   Platzhalter (<header id="siteHeader">, <footer id="siteFooter">).
   Die Konfiguration hält das Markup visuell 1:1 zum früheren
   statischen Zustand.
   ------------------------------------------------------------------ */

/** Header-/Footer-Markup der Geräteanalyse-Seite (VIS-007/008). */
function _mountChrome() {
    mountSiteHeader(document.querySelector('header#siteHeader'), {
        homeHref: 'index.html',
        logoLetter: 'B',
        title: 'Buch der Begierde',
        subtitle: 'Geräteanalyse',
        links: [
            { href: 'stimmung.html', label: 'Stimmung', id: 'navStimmung' },
            { href: 'lesen.html', label: 'Lesen' },
            { href: 'hoeren.html', label: 'Hören' },
            { href: 'schreiben.html', label: 'Schreiben' },
            { href: 'archiv.html', label: 'Archiv' },
            { href: 'analyse.html', label: 'Analyse' },
        ],
        activeHref: 'analyse.html',
    });
    mountSiteFooter(document.querySelector('footer#siteFooter'), {
        left: 'Buch der Begierde · Geräteanalyse',
        right: 'Vanilla ES6',
    });
}

async function initAnalyse() {
    _mountChrome();
    createParticles('particles');
    initFadeInObserver();

    // Daten sammeln & rendern
    _renderBrowser(analyzeBrowser());
    _renderDisplay(analyzeDisplay());
    _renderPerformance(analyzePerformance());
    _renderFeatures(analyzeFeatures());

    // DB-Status testen
    const dbTest = document.getElementById('dbTestBtn');
    if (dbTest) {
        dbTest.addEventListener('click', async () => {
            dbTest.textContent = 'Teste...';
            DB.init();
            const id = await DB.initLeserin();
            if (DB.isConnected()) {
                showToast('Verbindung erfolgreich — ID ' + id.substring(0, 8), 'fa-check-circle');
            } else {
                showToast('Offline-Modus aktiv — lokale Speicherung', 'fa-exclamation-triangle');
            }
            dbTest.textContent = 'Erneut testen';
        });
    }

    // Ollama-Konfiguration testen
    const ollamaBtn = document.getElementById('ollamaTestBtn');
    const ollamaEndpoint = document.getElementById('ollamaEndpoint');
    const ollamaModel = document.getElementById('ollamaModel');
    const ollamaConfig = createOllamaConfig();

    if (ollamaEndpoint) ollamaEndpoint.value = ollamaConfig.endpoint;
    if (ollamaModel) ollamaModel.value = ollamaConfig.model;

    if (ollamaBtn) {
        ollamaBtn.addEventListener('click', async () => {
            const endpoint = ollamaEndpoint?.value?.trim() || '';
            const model = ollamaModel?.value?.trim() || '';

            if (endpoint) {
                try {
                    window.localStorage.setItem('bdb_ollama_endpoint', endpoint);
                } catch {}
            }
            if (model) {
                try {
                    window.localStorage.setItem('bdb_ollama_model', model);
                } catch {}
            }

            ollamaBtn.disabled = true;
            ollamaBtn.innerHTML = '<span><i class="fas fa-spinner fa-spin"></i> Teste...</span>';
            const result = await testOllamaConnection({ endpoint, model });
            _setOllamaStatus(result.message, result.ok);
            showToast(result.message, result.ok ? 'fa-check-circle' : 'fa-exclamation-triangle');
            ollamaBtn.disabled = false;
            ollamaBtn.innerHTML = '<span><i class="fas fa-plug"></i> Verbindung testen</span>';
        });
    }

    _setOllamaStatus('Noch nicht getestet.', false);
    showToast('Analyse abgeschlossen', 'fa-stethoscope');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAnalyse);
} else {
    initAnalyse();
}