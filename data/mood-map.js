/**
 * mood-map.js — Stimmungs-Begriffe mit fachlich definierter Zuordnung
 *
 * Master-Prompt §6.4: „Jeder Begriff erhält eine fachlich definierte
 * Zuordnung." Die Zuordnung führt auf die 7 bestehenden Fragment-Typen
 * (js/fragments.js), deren Branching in data/story-data.js die REALLEN
 * Geschichtsvarianten steuert. Es werden also keine neuen Geschichten
 * erfunden — die Stimmung übersetzt Begriffe in die vorhandene
 * Varianten-Logik (Entscheidung 2026-12-19).
 *
 * Zuordnungsregel (nachvollziehbar & reproduzierbar):
 *   1. Jeder Begriff hat genau eine Kategorie und genau ein Fragment.
 *   2. Bei der Bestätigung wird die Fragment-Menge der gewählten Begriffe
 *      in Auswahlreihenfolge vereinigt, begrenzt auf CONFIG.MAX_FRAGMENTS (3).
 *   3. Widersprüche (ein Begriff in zwei Kategorien, z.B. „Intensität")
 *      werden dedupliziert: jeder Begriff existiert genau einmal —
 *      „Intensität" ist eindeutig zugeordnet (Kategorie: wild → Fragment: atem).
 */

import { CONFIG } from '../js/config.js';

/**
 * Die drei Stimmungskategorien (Master-Prompt §6.3) mit their
 * visueller Stimmung. `hue` steuert die Akzentfarbe der Seite.
 */
export const MOOD_CATEGORIES = Object.freeze([
    Object.freeze({
        id: 'sanft',
        label: 'Sanft & romantisch',
        hue: 'var(--gold)',            // warme Goldtöne
        words: Object.freeze(['Sehnsucht', 'Vertrautheit', 'Geborgenheit', 'Zärtlichkeit', 'Herzklopfen', 'Mondschein', 'Nähe', 'Romantik'])
    }),
    Object.freeze({
        id: 'wild',
        label: 'Energiegeladen & wild',
        hue: 'var(--accent)',           // tiefes Rot
        words: Object.freeze(['Leidenschaft', 'Abenteuer', 'Verlangen', 'Feuer', 'Unruhe', 'Mut', 'Freiheit', 'Drang'])
        // „Drang" ergänzt, damit die Kategorie vollständig 8 Begriffe trägt
        // (der Master-Prompt nennt „Intensität" in Kategorie 2 UND 3 —
        // Dedup-regel: Intensität gehört nach wild, s.o.)
    }),
    Object.freeze({
        id: 'extrem',
        label: 'Extrem & intensiv',
        hue: '#6b4a6e',                 // gedämpftes Violett
        words: Object.freeze(['Grenzen', 'Geheimnis', 'Herausforderung', 'Dunkelheit', 'Intensität', 'Versuchung', 'Ungewissheit', 'Spannung'])
    })
]);

/**
 * Fachlich definierte Zuordnung: Begriff → { kategorie, fragment }.
 * Fragment-Semantik (js/fragments.js):
 *   samt = weiche Berührung/Intimität · wärme = Geborgenheit · kälte = Distanz/Grenze
 *   licht = Leuchtkraft/Feuer · schatten = Geheimnis/Dunkelheit
 *   staub = Zeit/Vergangenheit · atem = Präsenz/Puls/Drang
 */
export const MOOD_WORD_MAP = Object.freeze({
    // Kategorie 1 — sanft & romantisch
    'Sehnsucht':      Object.freeze({ kategorie: 'sanft', fragment: 'wärme' }),
    'Vertrautheit':   Object.freeze({ kategorie: 'sanft', fragment: 'samt' }),
    'Geborgenheit':   Object.freeze({ kategorie: 'sanft', fragment: 'wärme' }),
    'Zärtlichkeit':   Object.freeze({ kategorie: 'sanft', fragment: 'samt' }),
    'Herzklopfen':    Object.freeze({ kategorie: 'sanft', fragment: 'atem' }),
    'Mondschein':     Object.freeze({ kategorie: 'sanft', fragment: 'licht' }),
    'Nähe':           Object.freeze({ kategorie: 'sanft', fragment: 'samt' }),
    'Romantik':        Object.freeze({ kategorie: 'sanft', fragment: 'wärme' }),
    // Kategorie 2 — energiegeladen & wild
    'Leidenschaft':   Object.freeze({ kategorie: 'wild', fragment: 'atem' }),
    'Abenteuer':      Object.freeze({ kategorie: 'wild', fragment: 'licht' }),
    'Verlangen':      Object.freeze({ kategorie: 'wild', fragment: 'wärme' }),
    'Feuer':          Object.freeze({ kategorie: 'wild', fragment: 'licht' }),
    'Unruhe':         Object.freeze({ kategorie: 'wild', fragment: 'staub' }),
    'Mut':            Object.freeze({ kategorie: 'wild', fragment: 'atem' }),
    'Freiheit':       Object.freeze({ kategorie: 'wild', fragment: 'licht' }),
    'Drang':          Object.freeze({ kategorie: 'wild', fragment: 'atem' }),
    // Kategorie 3 — extrem & intensiv
    'Grenzen':        Object.freeze({ kategorie: 'extrem', fragment: 'kälte' }),
    'Geheimnis':      Object.freeze({ kategorie: 'extrem', fragment: 'schatten' }),
    'Herausforderung':Object.freeze({ kategorie: 'extrem', fragment: 'staub' }),
    'Dunkelheit':     Object.freeze({ kategorie: 'extrem', fragment: 'schatten' }),
    'Intensität':     Object.freeze({ kategorie: 'wild', fragment: 'atem' }), // Dedup-Regel, s.o.
    'Versuchung':     Object.freeze({ kategorie: 'extrem', fragment: 'schatten' }),
    'Ungewissheit':   Object.freeze({ kategorie: 'extrem', fragment: 'kälte' }),
    'Spannung':       Object.freeze({ kategorie: 'extrem', fragment: 'atem' })
});

/**
 * Auswertung der Begriffe nach der eindeutigen Regel (s. Kopf).
 * @param {string[]} selectedWords — gewählte Begriffe in Auswahlreihenfolge
 * @returns {{ fragments: string[], dominantCategory: string|null, perCategory: Object }}
 */
export function evaluateMood(selectedWords) {
    // Regel 2: Fragment-Menge in Auswahlreihenfolge, hart auf MAX_FRAGMENTS
    const fragments = [];
    for (const word of selectedWords) {
        const entry = MOOD_WORD_MAP[word];
        if (!entry) continue; // unbekannter Begriff → ignorieren (defensiv)
        if (fragments.length < CONFIG.MAX_FRAGMENTS && !fragments.includes(entry.fragment)) {
            fragments.push(entry.fragment);
        }
    }
    // Regel 3: dominante Kategorie = häufigster Kategorie-Anteil;
    // Gleichstand → die Kategorie des ERST gewählten Begriffs (deterministisch).
    const perCategory = { sanft: 0, wild: 0, extrem: 0 };
    for (const word of selectedWords) {
        const entry = MOOD_WORD_MAP[word];
        if (entry) perCategory[entry.kategorie]++;
    }
    let dominantCategory = null;
    if (selectedWords.length > 0) {
        dominantCategory = MOOD_WORD_MAP[selectedWords[0]].kategorie; // Tie-break Default
        for (const id of Object.keys(perCategory)) {
            if (perCategory[id] > perCategory[dominantCategory]) dominantCategory = id;
        }
    }
    return { fragments, dominantCategory, perCategory };
}