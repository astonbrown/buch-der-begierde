/**
 * app-lesen.js — Entry-Point für lesen.html (Video-Redesign)
 */

import { createParticles, initFadeInObserver, initPanelGlow } from './atmosphere.js';
import { showToast } from './toast.js';
import { navigateTo, setDbStatus } from './navigation.js';
import DB from './db.js';
import MemoryEngine from './memory.js';
import StoryEngine from './story.js';
import EchoEngine from './echo.js';
import FragmentSelector from './fragments.js';
import IOManager from './io.js';
import QRScanner from './qr.js';
import { STORY_PAGES } from '../data/story-data.js';

function _renderMemoryNodes(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const nodes = MemoryEngine.getNodes();
  container.innerHTML = '';
  if (nodes.length === 0) {
    container.innerHTML = '<div class="memory-node"><span class="node-indicator empty"></span><div class="node-info"><div class="node-name">Noch keine Erinnerungen verankert</div></div></div>';
    return;
  }
  nodes.forEach(node => {
    const el = document.createElement('div');
    el.classList.add('memory-node');
    if (node.state === 'filled' || node.state === 'partial') el.classList.add('active');
    const indicator = document.createElement('span');
    indicator.classList.add('node-indicator', node.state);
    const info = document.createElement('div');
    info.classList.add('node-info');

    const nameEl = document.createElement('div');
    nameEl.classList.add('node-name');
    nameEl.textContent = node.name; // textContent statt innerHTML → XSS-Schutz

    const detailEl = document.createElement('div');
    detailEl.classList.add('node-detail');
    detailEl.textContent = `${node.type.toUpperCase()} · ${node.source}`;

    info.appendChild(nameEl);
    info.appendChild(detailEl);

    const weight = document.createElement('span');
    weight.classList.add('node-weight');
    weight.textContent = node.weight.toFixed(2);
    el.appendChild(indicator);
    el.appendChild(info);
    el.appendChild(weight);
    container.appendChild(el);
  });
}

function _renderStoryText(textEl, indicatorEl) {
  if (!textEl) return;
  const fragments = FragmentSelector.getSelected();
  textEl.style.opacity = '0';
  textEl.style.transform = 'translateY(6px)';
  setTimeout(() => {
    textEl.innerHTML = StoryEngine.renderText(fragments);
    textEl.style.opacity = '1';
    textEl.style.transform = 'translateY(0)';
    if (indicatorEl) {
      indicatorEl.textContent = `Seite ${StoryEngine.getCurrentPageNumber()} / ${StoryEngine.getTotalPages()}`;
    }
  }, 300);
}

/* ------------------------------------------------------------------
   Persistenz des Lesefortschritts (Dramaturgie Akt V:
   "Das Buch merkt sich, wo sie stand — Wiederkommen heißt:
   dasselbe Buch öffnet sich von selbst.")

   Nutzt ausschließlich bestehende Bausteine: DB.loadState /
   DB.saveState, FragmentSelector.restore und
   MemoryEngine.deserialize.
   ------------------------------------------------------------------ */

function _findPageByNumber(number) {
  const n = parseInt(number, 10);
  if (!Number.isFinite(n)) return null;
  return StoryEngine.getAllPages().find(p => p.number === n) || null;
}

/* Offline-Lesezeichen: localStorage spiegelt nur die Lesezeichen-Felder
   (Fragmente + Seite), bewusst OHNE memory_state — so liegen keine
   benutzergenerierten Inhalte (EMOTIONAL-Knotennamen aus io.js) im
   unverschlüsselten localStorage. Datenschutz-Entscheidung dokumentiert
   in README-FIXES.md. Schlüssel folgt der bdb_*-Konvention (config.js). */
const LOCAL_PROGRESS_KEY = 'bdb_progress';

function _saveLocalProgress() {
  try {
    const progress = {
      fragmente: FragmentSelector.getSelectedArray(),
      aktuelle_seite: StoryEngine.getCurrentPageNumber(),
      gespeichert_am: Date.now()
    };
    window.localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    /* Speicher voll oder blockiert (Privatmodus) — Fallback still verwerfen */
  }
}

function _loadLocalProgress() {
  try {
    const raw = window.localStorage.getItem(LOCAL_PROGRESS_KEY);
    if (!raw) return null;
    const progress = JSON.parse(raw);
    return (progress && typeof progress === 'object') ? progress : null;
  } catch {
    return null; // korrupter JSON-Inhalt — wie "nie gespeichert" behandeln
  }
}

/* Reconciliation Offline→Online: Der lokale Mirror kann NEUER sein als
   die DB-Zeile (offline gelesene Seiten würden sonst von der alten
   DB-Zeile still überschrieben). Maßgeblich ist die neuere Quelle,
   gemessen an gespeichert_am (Mirror) vs. last_active (DB-Zeile). */
function _localIsNewerThanDb(local, dbZeile) {
  const lokalZeit = local && local.gespeichert_am;
  if (!Number.isFinite(lokalZeit)) return false;
  const dbZeit = (dbZeile && typeof dbZeile.last_active === 'string')
    ? Date.parse(dbZeile.last_active) : NaN;
  if (!Number.isFinite(dbZeit)) return true; // DB-Zeile ohne Zeitstempel → Mirror gewinnt
  return lokalZeit > dbZeit;
}

function _persistState() {
  _saveLocalProgress(); // Offline-Fallback immer spiegeln, auch bei Verbindung
  if (!DB.isConnected()) return;
  DB.saveState(FragmentSelector.getSelectedArray(), StoryEngine.getCurrentPageNumber(), MemoryEngine.serialize());
}

/* Debounced Persistenz: schnelle Seitenwechsel erzeugen nur einen Write,
   damit keine überholten Updates den Zustand zurückspielen. */
let _saveTimer = null;
function _schedulePersist() {
  if (_saveTimer) clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => { _saveTimer = null; _persistState(); }, 400);
}

/* Load-Race-Schutz: Interagiert die Leserin, bevor der gespeicherte
   Zustand eintrifft, gewinnt ihre aktuelle Seite — der Restore wird
   dann übersprungen. */
let _userInteracted = false;

async function initLesen() {
  createParticles('particles');
  initFadeInObserver();
  initPanelGlow('.panel');

  StoryEngine.loadPages(STORY_PAGES);
  StoryEngine.navigate('page_47');

  const storyTextEl = document.getElementById('geschichtsText');
  const pageIndicator = document.getElementById('pageIndicator');
  _renderStoryText(storyTextEl, pageIndicator);

  MemoryEngine.startDecay();
  const memoryContainerId = 'memoryNodes';
  MemoryEngine.on((event) => {
    if (['node:created','node:reinforced','memory:decayed','memory:restored'].includes(event)) {
      _renderMemoryNodes(memoryContainerId);
    }
  });
  _renderMemoryNodes(memoryContainerId);

  EchoEngine.init('echoCanvas', (metrics) => {
    const r = document.getElementById('metricResonanz');
    const t = document.getElementById('metricTiefe');
    const d = document.getElementById('metricDrift');
    if (r) r.textContent = metrics.resonanz;
    if (t) t.textContent = metrics.tiefe;
    if (d) d.textContent = metrics.drift;
  });

  FragmentSelector.init('.fragment-tag', 'intensitySlider', 'intensityValue');
  FragmentSelector.on((event) => {
    if (event === 'fragment:selected' || event === 'fragment:deselected') {
      _userInteracted = true;
      _schedulePersist(); // Fragment-only-Änderung ohne Seitenwechsel sichern
      _renderStoryText(storyTextEl, pageIndicator);
    }
  });

  IOManager.init({ textareaId: 'eingabeText', charCountId: 'charCount', timeStampId: 'timeStamp', readerIdId: 'readerId' });
  IOManager.on(() => { _userInteracted = true; _renderMemoryNodes(memoryContainerId); });

  QRScanner.init({ viewportId: 'qrViewport', patternId: 'qrPattern', scanLineId: 'qrScanLine', statusId: 'qrStatus' });

  document.getElementById('btnNext')?.addEventListener('click', () => {
    _userInteracted = true;
    const page = StoryEngine.nextBranch(FragmentSelector.getSelected());
    if (page) { _renderStoryText(storyTextEl, pageIndicator); showToast('Seite ' + page.number, 'book'); }
    else { showToast('Ende des Kapitels', 'flag'); }
  });
  document.getElementById('btnPrev')?.addEventListener('click', () => {
    _userInteracted = true;
    const page = StoryEngine.back();
    if (page) _renderStoryText(storyTextEl, pageIndicator);
    else showToast('Bereits am Anfang', 'info');
  });
  document.getElementById('btnSubmit')?.addEventListener('click', () => { IOManager.submit(); _renderMemoryNodes(memoryContainerId); });
  document.getElementById('btnClear')?.addEventListener('click', () => IOManager.clearInput());
  document.getElementById('btnFortsetzen')?.addEventListener('click', () => {
    _userInteracted = true;
    IOManager.fortsetzen(() => {
      const page = StoryEngine.nextBranch(FragmentSelector.getSelected());
      if (page) { _renderStoryText(storyTextEl, pageIndicator); showToast('Seite ' + page.number, 'book'); }
    });
  });

  document.getElementById('navHoeren')?.addEventListener('click', (e) => { e.preventDefault(); navigateTo('hoeren.html'); });
  document.getElementById('navSchreiben')?.addEventListener('click', (e) => { e.preventDefault(); navigateTo('schreiben.html'); });
  document.getElementById('navArchiv')?.addEventListener('click', (e) => { e.preventDefault(); navigateTo('archiv.html'); });

  DB.init();
  const leserinId = await DB.initLeserin();
  IOManager.setReaderId(leserinId);

  // Wiederkehr: Buch öffnet sich an der gespeicherten Stelle.
  // Reihenfolge ist wichtig — Memory vor Fragmenten wiederherstellen,
  // damit FragmentSelector.restore vorhandene Knoten wiederverwendet
  // (getOrCreate) statt Duplikate anzulegen.
  // Neuere Quelle gewinnt (Reconciliation): offline gelesener Fortschritt
  // wird nicht von einer älteren DB-Zeile überschrieben. memory_state
  // stammt bewusst nur aus der DB (Datenschutz-Entscheidung, s.o.) —
  // gewinnt der Mirror, startet das Gedächtnis leer und füllt sich
  // über die wiederhergestellten Fragmente (baseWeight) neu.
  let saved = DB.isConnected() ? await DB.loadState() : null;
  const lokal = _loadLocalProgress();
  if (lokal && _localIsNewerThanDb(lokal, saved)) saved = lokal;
  if (saved && !_userInteracted) {
    if (saved.memory_state && saved.memory_state.nodes) {
      MemoryEngine.deserialize(saved.memory_state);
    }
    FragmentSelector.restore(saved.fragmente);
    const savedPage = _findPageByNumber(saved.aktuelle_seite);
    if (savedPage && savedPage.id !== StoryEngine.getCurrent()?.id) {
      StoryEngine.navigate(savedPage.id);
      StoryEngine.clearHistory(); // wiederhergestellte Seite wird zum aktuellen Anfang
    }
    _renderStoryText(storyTextEl, pageIndicator);
  }

  // Fortschritt bei jedem Seitenwechsel sichern (debounced — nicht nur
  // beforeunload, das auf Mobilgeräten unzuverlässig feuert).
  StoryEngine.on((event) => {
    if (event === 'page:changed') _schedulePersist();
  });

  if (DB.isConnected()) showToast('Willkommen zurück', 'bookmark');
  else showToast('Offline-Modus', 'wifi');

  // beforeunload feuert auf Mobilgeräten (v.a. iOS Safari) unzuverlässig —
  // pagehide ist der verlässlichere Companion; der Debounce trägt den Rest.
  window.addEventListener('beforeunload', () => {
    _persistState();
  });
  window.addEventListener('pagehide', () => {
    _persistState();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initLesen);
} else {
  initLesen();
}