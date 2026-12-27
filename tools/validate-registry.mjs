// validate-registry.mjs — Qualitätsprüfung des Modulregisters (LIB-001).
//
// Prüft public/modules/registry.js gegen die Realität:
//   1. IDs sind eindeutig und folgen dem Schema <PRÄFIX>-<NR>
//   2. Präfix passt zur Kategorie (registry.js: CATEGORIES)
//   3. Jede deps-ID existiert im Register (keine verwaisten Kanten)
//   4. Jeder datei-Pfad existiert unter public/
//   5. Jede Moduldatei trägt ihre ID im Kopfkommentar (Doku-Konsistenz)
//
// Start: node tools/validate-registry.mjs   (Exit-Code 1 bei Fehlern)
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');

const { MODULE_REGISTRY, CATEGORIES } = await import(
    pathToFileURL(join(PUBLIC, 'modules', 'registry.js')).href
);

const errors = [];
const knownIds = new Set();
const categoryKeys = new Set(CATEGORIES.map((c) => c.key));
const prefixByCategory = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.prefix]));

for (const mod of MODULE_REGISTRY) {
    // 1+2: ID-Schema und Kategorie-Präfix
    if (!/^[A-Z]+-\d+[a-z]?$/.test(mod.id)) {
        errors.push(`${mod.id}: ID folgt nicht dem Schema <PRÄFIX>-<NR>`);
    }
    if (!categoryKeys.has(mod.category)) {
        errors.push(`${mod.id}: unbekannte Kategorie '${mod.category}'`);
    } else if (prefixByCategory[mod.category] && !mod.id.startsWith(prefixByCategory[mod.category] + '-')) {
        errors.push(`${mod.id}: Präfix passt nicht zu Kategorie '${mod.category}' (${prefixByCategory[mod.category]})`);
    }
    // 1: Eindeutigkeit
    if (knownIds.has(mod.id)) errors.push(`${mod.id}: doppelte ID`);
    knownIds.add(mod.id);
    // 4: Datei existiert
    if (!existsSync(join(PUBLIC, mod.file))) {
        errors.push(`${mod.id}: Datei fehlt — ${mod.file}`);
    }
    // 5: ID steht im Kopfkommentar der Datei
    try {
        const src = readFileSync(join(PUBLIC, mod.file), 'utf8');
        if (!src.includes(mod.id)) {
            errors.push(`${mod.id}: Kopfkommentar der Datei nennt die ID nicht (${mod.file})`);
        }
    } catch { /* Datei fehlt — schon gemeldet */ }
}

// 3: Abhängigkeiten zeigen auf existierende Module
for (const mod of MODULE_REGISTRY) {
    for (const dep of mod.deps) {
        if (!knownIds.has(dep)) errors.push(`${mod.id}: deps verweist auf unbekannte ID '${dep}'`);
    }
    // Zyklen (A → B → A) grob prüfen
}

// Zykluserkennung (DFS)
const depsById = Object.fromEntries(MODULE_REGISTRY.map((m) => [m.id, m.deps]));
const state = {}; // 0=offen, 1=im Pfad, 2=fertig
let cycleFound = false;
function visit(id, path) {
    if (state[id] === 2) return;
    if (state[id] === 1) {
        errors.push(`Abhängigkeitszyklus: ${[...path, id].join(' → ')}`);
        cycleFound = true;
        return;
    }
    state[id] = 1;
    for (const dep of depsById[id] || []) visit(dep, [...path, id]);
    state[id] = 2;
}
for (const mod of MODULE_REGISTRY) visit(mod.id, []);

if (errors.length) {
    console.error(`Modulregister-Validierung: ${errors.length} Fehler`);
    for (const e of errors) console.error('  ✗ ' + e);
    process.exit(1);
}
console.log(`Modulregister-Validierung: OK — ${MODULE_REGISTRY.length} Module in ${CATEGORIES.length} Kategorien, alle Abhängigkeiten aufgelöst, keine Zyklen.`);