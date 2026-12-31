// Test: Extrahiert das Inline-Skript aus public/index.html und führt es
// mit gemockten navigator.languages aus (Tabelle aus Abschnitt 6).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, '..', 'public', 'index.html'), 'utf8');

// Inline-Skript ohne src heraussuchen
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if (!m) throw new Error('kein Inline-Skript in index.html gefunden');
const code = m[1];

const CASES = [
  ['de-DE', 'Buch der Begierde', 'de'],
  ['de-AT', 'Buch der Begierde', 'de'],
  ['de-CH', 'Buch der Begierde', 'de'],
  ['de', 'Buch der Begierde', 'de'],
  ['en-US', 'Book of Desire', 'en'],
  ['en-GB', 'Book of Desire', 'en'],
  ['fr-FR', 'Book of Desire', 'en'],
  ['es-ES', 'Book of Desire', 'en'],
  // Fehlertoleranz: leere/unbekommte Angabe → Standard EN
  ['', 'Book of Desire', 'en'],
  // Bevorzugte Sprache = ERSTE Priorität (Auftrag: „die bevorzugte
  // Browsersprache"); mischerte Listen folgen der ersten Eintragung.
  ['de-DE,en-US', 'Buch der Begierde', 'de'],
  ['en-US,de-DE', 'Book of Desire', 'en'],
];

let fail = 0;
for (const [lang, expectedTitle, expectedLangAttr] of CASES) {
  const tags = lang === '' ? [] : lang.split(',');
  const attrs = {};
  let h1Text = null;
  const sandbox = {
    navigator: {
      languages: tags.length ? tags : undefined,
      language: tags.length ? tags[0] : undefined,
    },
    document: {
      documentElement: { setAttribute: (k, v) => { attrs[k] = v; } },
      querySelector: (sel) => (sel === 'h1' ? { set textContent(v) { h1Text = v; }, get textContent() { return h1Text; } } : null),
    },
  };
  vm.createContext(sandbox);
  try {
    vm.runInContext(code, sandbox);
  } catch (e) {
    console.error(`FEHLER (Throw) bei "${lang}": ${e.message}`);
    fail++;
    continue;
  }
  const okTitle = h1Text === expectedTitle;
  const okLang = attrs.lang === expectedLangAttr;
  const h1Count = (html.match(/<h1/g) || []).length;
  console.log(`${okTitle && okLang ? 'OK ' : 'FAIL'}  ${lang || '(leer)'} -> h1="${h1Text}" lang="${attrs.lang}" (erwartet: "${expectedTitle}" / "${expectedLangAttr}")`);
  if (!okTitle || !okLang) fail++;
  if (h1Count !== 1) { console.error(`FAIL: ${h1Count} h1-Elemente in index.html`); fail++; }
}

// Zusätzliche Prüfung: nur EIN h1, kein zweiter Titeltext irgendwo
const bodyTitles = (html.match(/Buch der Begierde|Book of Desire/g) || []).length;
console.log(`Titelvorkommen in index.html (h1 + Skript-Zuordnung): ${bodyTitles}`);

console.log(fail === 0 ? '\nALLE TESTS OK' : `\n${fail} TEST(S) FEHLGESCHLAGEN`);
process.exit(fail === 0 ? 0 : 1);