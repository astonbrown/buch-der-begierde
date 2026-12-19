/**
 * app-stimmung.js — Entry-Point für stimmung.html (Master-Prompt §6)
 *
 * Interaktive Stimmungsseite: Ein historisches Buch in der Mitte, aus
 * dessen Seiten Begriffe aufsteigen. Die Leserin wählt bis zu
 * CONFIG.MAX_FRAGMENTS (3) Begriffe; die Auswahl wird nach der
 * eindeutigen Regel in data/mood-map.js ausgewertet und in die
 * bestehende Persistenz geschrieben (localStorage-Mirror `bdb_progress`
 * + Supabase, falls verbunden), damit lesen.html die Geschichts-
 * variante wiederherstellt. Es werden KEINE Geschichten erfunden —
 * die Zuordnung führt auf die reale Branching-Logik in
 * data/story-data.js (Entscheidung 2026-12-19).
 */

import { MOOD_CATEGORIES, MOOD_WORD_MAP, evaluateMood } from '../data/mood-map.js';
import { CONFIG } from './config.js';
import { showToast } from './toast.js';
import { navigateTo, setDbStatus } from './navigation.js';
import DB from './db.js';

const LOCAL_PROGRESS_KEY = 'bdb_progress'; // gemeinsame Konvention mit app-lesen.js

/* Auswahl-Zustand: Begriffe in Klick-Reihenfolge (max. 3). */
const _selected = [];

function _loadLocalProgress() {
    try {
        const raw = window.localStorage.getItem(LOCAL_PROGRESS_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null; // korrupter Inhalt → wie „nie gespeichert" behandeln
    }
}

function _saveLocalProgress(fragments) {
    try {
        const existing = _loadLocalProgress() || {};
        const progress = {
            fragmente: fragments,
            // Bestehende Leseposition-beibehalten: die Stimmung darf den
            // Lesefortschritt nicht zurückspulen (README-FIXES.md-Entscheidung).
            aktuelle_seite: Number.isFinite(existing.aktuelle_seite) ? existing.aktuelle_seite : 47,
            gespeichert_am: Date.now()
        };
        window.localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(progress));
    } catch {
        /* Speicher blockiert (Privatmodus) — DB übernimmt, sonst nur Session */
    }
}

/* --- DOM-Aufbau ---------------------------------------------------------------- */

function _renderWords() {
    const field = document.getElementById('moodWordField');
    if (!field) return;

    let index = 0;
    MOOD_CATEGORIES.forEach((category, catIndex) => {
        category.words.forEach((word, wordIndex) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'mood-word';
            btn.textContent = word; // textContent — keine innerHTML-Injektion
            btn.dataset.word = word;
            btn.dataset.category = category.id;
            btn.setAttribute('aria-pressed', 'false');

            // Kategorie-Akzent pro Wort (CSS custom property vertreibt sich
            // an :hover/.selected-Regeln der mood-word-Klasse)
            btn.style.setProperty('--mood-accent', category.hue);

            // Verstreute, orgisch wirkende Positionen: deterministisch gestreut
            // (feste Streuung statt Math.random → reproduzierbar testbar)
            const spread = ((wordIndex * 37 + catIndex * 61 + index * 13) % 83) + 6; // 6..88 %
            btn.style.setProperty('--x', spread + '%');
            btn.style.setProperty('--delay', ((index * 1.7 + wordIndex * 0.9) % 16).toFixed(1) + 's');
            btn.style.setProperty('--dur', (11 + (index % 5) * 2).toFixed(0) + 's');

            btn.addEventListener('click', () => _toggleWord(btn, word));
            field.appendChild(btn);
            index++;
        });
    });
}

function _toggleWord(btn, word) {
    const pos = _selected.indexOf(word);
    if (pos >= 0) {
        // Abwählen (Korrektur möglich, Master-Prompt §6.2)
        _selected.splice(pos, 1);
        btn.classList.remove('selected');
        btn.setAttribute('aria-pressed', 'false');
    } else {
        if (_selected.length >= CONFIG.MAX_FRAGMENTS) {
            showToast(`Maximal ${CONFIG.MAX_FRAGMENTS} Begriffe — treffe eine Auswahl, die dir wirklich gehört`, 'fa-exclamation-triangle');
            return;
        }
        _selected.push(word);
        btn.classList.add('selected');
        btn.setAttribute('aria-pressed', 'true');
    }
    _updateBar();
}

function _updateBar() {
    const counter = document.getElementById('moodCounter');
    if (counter) {
        counter.innerHTML = ''; // bewusst zurücksetzen, dann aufbauen (XSS-sicher)
        const strong = document.createElement('strong');
        strong.textContent = String(_selected.length);
        counter.appendChild(strong);
        counter.appendChild(document.createTextNode(` / ${CONFIG.MAX_FRAGMENTS} Begriffe gewählt`));
    }
    // Kategorie-Akzent der Seite folgt der dominanten Auswahl (Tie-break: erste Wahl)
    const { dominantCategory } = evaluateMood(_selected);
    if (dominantCategory) {
        document.body.dataset.mood = dominantCategory;
    } else {
        delete document.body.dataset.mood;
    }
}

async function _confirm() {
    if (_selected.length === 0) {
        showToast('Wähle zuerst Begriffe aus dem Buch — sie bestimmen deine Geschichte', 'feather');
        return;
    }
    const { fragments, dominantCategory } = evaluateMood(_selected);

    // 1) Lokaler Mirror (immer, auch offline) — hält das Versprechen
    //    „Das Buch merkt sich, wo sie stand" auch ohne Verbindung.
    _saveLocalProgress(fragments);

    // 2) Supabase, falls verbunden. Wichtig: memory_state darf nicht
    //    versehentlich überschrieben werden — bestehenden Wert laden
    //    und mitreichen, sonst würde saveState(null) das Gedächtnis leeren.
    DB.init();
    const leserinId = await DB.initLeserin();
    setDbStatus(DB.isConnected());
    if (DB.isConnected() && leserinId) {
        const existing = await DB.loadState();
        const existingMemory = (existing && existing.memory_state) ? existing.memory_state : null;
        const existingPage = (existing && Number.isFinite(existing.aktuelle_seite)) ? existing.aktuelle_seite : 47;
        await DB.saveState(fragments, existingPage, existingMemory);
    }

    showToast(`Stimmung „${dominantCategory}" verankert — das Buch öffnet sich`, 'book');
    setTimeout(() => navigateTo('lesen.html'), 900);
}

function initStimmung() {
    _renderWords();
    _updateBar();
    document.getElementById('btnMoodConfirm')?.addEventListener('click', _confirm);
    DB.init();
    DB.initLeserin().then(() => setDbStatus(DB.isConnected()));
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initStimmung);
} else {
    initStimmung();
}