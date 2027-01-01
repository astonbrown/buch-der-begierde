/**
 * LIB-001 ModulRegistry (modules/registry.js)
 *
 * Das Modulregister der Buch-der-Begierde-Modulbibliothek —
 * maschinenlesbare Single Source of Truth für IDs, Kategorien,
 * Beschreibungen und Abhängigkeiten aller Module.
 *
 * Konvention:
 *   - ID-Schema: <KATEGORIE>-<NR>, Kategorie = Ordnername
 *     (ANI=animation, APP=app, DAT=data, FUN=functional,
 *      SH=shared, VIS=visual, LIB=library/registry)
 *   - deps: Array von Modul-IDs, auf die das Modul importiert
 *   - usedBy: Seiten (public/*.html) oder Modul-IDs, die das
 *     Modul verwenden
 *
 * Die visuelle Übersicht rendert dieses Register:
 *   public/modulbibliothek.html (LIB-002 LibraryPage)
 * Die menschliche Dokumentation liegt in docs/MODULREGISTER.md
 * und wird aus diesem Register gepflegt.
 *
 * Pflegeregel: Wer ein Modul added/ändert, trägt es hier ein
 * (siehe docs/MODULREGISTER.md, Abschnitt „Pflegeregel").
 */

export const CATEGORIES = [
    { key: 'animation', prefix: 'ANI', label: 'Animation & Atmosphäre', order: 1 },
    { key: 'app', prefix: 'APP', label: 'Seiten-Glue (App-Flows)', order: 2 },
    { key: 'data', prefix: 'DAT', label: 'Daten & Dienste', order: 3 },
    { key: 'functional', prefix: 'FUN', label: 'Funktion (pure Logik)', order: 4 },
    { key: 'shared', prefix: 'SH', label: 'Gemeinsame Dienste', order: 5 },
    { key: 'visual', prefix: 'VIS', label: 'Visuelle Komponenten', order: 6 },
    { key: 'library', prefix: 'LIB', label: 'Modulbibliothek (Meta)', order: 7 },
];

/**
 * @typedef {object} ModuleEntry
 * @property {string} id — Modul-ID (z. B. 'DAT-001')
 * @property {string} name — Anzeigename
 * @property {string} category — Kategorie-Key (siehe CATEGORIES)
 * @property {string} file — Pfad relativ zu public/
 * @property {string} summary — Kurzbeschreibung (1 Zeile)
 * @property {string[]} deps — IDs der Abhängigkeiten
 * @property {string[]} usedBy — Seiten oder Modul-IDs, die es nutzen
 */

/** @type {ModuleEntry[]} */
export const MODULE_REGISTRY = [
    // ===== animation =====
    {
        id: 'ANI-001', name: 'AtmosphereEffects', category: 'animation',
        file: 'modules/animation/atmosphere-effects.js',
        summary: 'Schwebende Goldpartikel, Fade-in-Observer, Panel-Glow.',
        deps: ['DAT-001'],
        usedBy: ['APP-002', 'APP-003'],
    },
    // ===== app =====
    {
        id: 'APP-001', name: 'EntryFlow', category: 'app',
        file: 'modules/app/entry.js',
        summary: 'Glue der Einstiegsseite: Config → Leser-ID → Besuchszähler → Begrüßungsstatus.',
        deps: ['DAT-001', 'DAT-004'],
        usedBy: ['public/index.html'],
    },
    {
        id: 'APP-002', name: 'AnalyzeFlow', category: 'app',
        file: 'modules/app/analyse.js',
        summary: 'Glue der Geräteanalyse: DOM-Werte, DB-Test, Ollama-Test, Header/Footer-Mounting.',
        deps: ['ANI-001', 'SH-002', 'SH-003', 'DAT-002', 'DAT-005', 'FUN-001', 'VIS-007', 'VIS-008'],
        usedBy: ['public/analyse.html'],
    },
    {
        id: 'APP-003', name: 'IntroFlow', category: 'app',
        file: 'modules/app/intro.js',
        summary: 'Glue der Einführungsseite: Header/Footer-Mounting, Atmosphäre, Begrüßungs-Toast.',
        deps: ['ANI-001', 'SH-002', 'VIS-007', 'VIS-008'],
        usedBy: ['public/intro.html'],
    },
    // ===== data =====
    {
        id: 'DAT-001', name: 'ConfigService', category: 'data',
        file: 'modules/data/config.service.js',
        summary: 'Laufzeitkonfiguration (Supabase-URL/Key) aus config.local.js; ehrlicher "nicht konfiguriert"-Zustand.',
        deps: [],
        usedBy: ['APP-001', 'APP-002', 'ANI-001', 'DAT-002', 'DAT-003', 'DAT-004', 'DAT-005', 'SH-002', 'SH-003'],
    },
    {
        id: 'DAT-002', name: 'SupabaseDataService', category: 'data',
        file: 'modules/data/supabase.service.js',
        summary: 'Supabase-Anbindung (Leser-ID, Eintragszähler); RLS-Zugriff nur auf eigene Identität via auth.uid() (Migration 0003); Ex js/db.js.',
        deps: ['DAT-001', 'SH-003', 'DAT-003'],
        usedBy: ['APP-002'],
    },
    {
        id: 'DAT-003', name: 'ReaderIdentity', category: 'data',
        file: 'modules/data/reader-identity.js',
        summary: 'Leser-ID per Cookie + localStorage, UUID-Strategie.',
        deps: ['DAT-001'],
        usedBy: ['APP-001', 'DAT-002', 'DAT-004'],
    },
    {
        id: 'DAT-004', name: 'EntryCounterService', category: 'data',
        file: 'modules/data/entry-counter.js',
        summary: 'Besuchszähler via RPC registriere_besuch (Migration 0002, server-signierte Identität seit 0003).',
        deps: ['DAT-001', 'DAT-003'],
        usedBy: ['APP-001'],
    },
    {
        id: 'DAT-005', name: 'OllamaService', category: 'data',
        file: 'modules/data/ollama.service.js',
        summary: 'Ollama-Endpoint-Konfiguration und Verbindungstest.',
        deps: ['DAT-001'],
        usedBy: ['APP-002'],
    },
    // ===== functional =====
    {
        id: 'FUN-001', name: 'DeviceAnalyzer', category: 'functional',
        file: 'modules/functional/device-analyzer.js',
        summary: 'Reine Datensammlung: Browser, Display, Leistung, APIs — ohne DOM; getViewportMetrics() liefert rohe Viewport-Werte für SH-005.',
        deps: [],
        usedBy: ['APP-002', 'SH-005'],
    },
    // ===== shared =====
    {
        id: 'SH-001', name: 'I18nSystem', category: 'shared',
        file: 'modules/shared/i18n.js',
        summary: 'Build-freies i18n DE/EN via data-i18n-Attribute; localStorage bdb_lang.',
        deps: ['SH-001a'],
        usedBy: ['SH-004'],
    },
    {
        id: 'SH-001a', name: 'I18n-Wörterbuch', category: 'shared',
        file: 'modules/shared/i18n-dictionary.js',
        summary: 'Statisches Übersetzungswörterbuch DE/EN für UI-Chrome.',
        deps: [],
        usedBy: ['SH-001'],
    },
    {
        id: 'SH-002', name: 'ToastSystem', category: 'shared',
        file: 'modules/shared/toast.js',
        summary: 'Temporäre Toast-Benachrichtigungen oben rechts; XSS-sicher (textContent).',
        deps: ['DAT-001'],
        usedBy: ['APP-002', 'APP-003'],
    },
    {
        id: 'SH-003', name: 'SiteNavigation', category: 'shared',
        file: 'modules/shared/navigation.js',
        summary: 'Page-Transition, Scroll-Spy, Smooth-Scroll, DB-Statusanzeige.',
        deps: ['DAT-001'],
        usedBy: ['APP-002', 'DAT-002'],
    },
    {
        id: 'SH-004', name: 'OrientationGuide', category: 'shared',
        file: 'modules/shared/orientation.js',
        summary: 'Hochformat-Drehhinweis auf Mobilgeräten; mehrschichtige Erkennung, "trotzdem fortfahren"-Flag.',
        deps: ['SH-001'],
        usedBy: ['public/analyse.html'],
    },
    {
        id: 'SH-005', name: 'ViewportManager', category: 'shared',
        file: 'modules/shared/viewport-manager.js',
        summary: 'Viewport-Fit: misst nutzbare Fläche (visualViewport/innerWidth, FUN-001), skaliert <main> proportional, scrollfrei; resize/orientation/RO-getriggert.',
        deps: ['FUN-001'],
        usedBy: ['public/index.html'],
    },
    // ===== visual =====
    {
        id: 'VIS-007', name: 'SiteHeader', category: 'visual',
        file: 'modules/visual/site-header.js',
        summary: 'Wiederverwendbare Header-Komponente (Logo + Nav), konfigurierbar; Styling via css/layout.css.',
        deps: [],
        usedBy: ['APP-002', 'APP-003', 'LIB-002'],
    },
    {
        id: 'VIS-008', name: 'SiteFooter', category: 'visual',
        file: 'modules/visual/site-footer.js',
        summary: 'Wiederverwendbare Footer-Komponente (zwei oder eine zentrierte Zeile).',
        deps: [],
        usedBy: ['APP-002', 'APP-003', 'LIB-002'],
    },
    {
        id: 'VIS-009', name: 'EntryPageStyles', category: 'visual',
        file: 'modules/visual/entry-page.css',
        summary: 'Seitenstyles der Einstiegsseite (eigenständig neben css/).',
        deps: [],
        usedBy: ['public/index.html'],
    },
    // ===== library (Meta) =====
    {
        id: 'LIB-001', name: 'ModulRegistry', category: 'library',
        file: 'modules/registry.js',
        summary: 'Dieses Register — maschinenlesbare Single Source of Truth für IDs, Kategorien, Abhängigkeiten.',
        deps: [],
        usedBy: ['LIB-002'],
    },
    {
        id: 'LIB-002', name: 'LibraryPage', category: 'library',
        file: 'modules/library/library.js',
        summary: 'Rendert die visuelle Modulbibliothek (public/modulbibliothek.html) aus LIB-001, inkl. Live-Vorschau von VIS-007/008/SH-002.',
        deps: ['LIB-001', 'VIS-007', 'VIS-008', 'SH-002'],
        usedBy: ['public/modulbibliothek.html'],
    },
    {
        id: 'LIB-003', name: 'LibraryStyles', category: 'library',
        file: 'modules/library/library.css',
        summary: 'Seitenstyles der Modulbibliothek-Übersicht (eigenständige Palette nach css/variables.css).',
        deps: [],
        usedBy: ['public/modulbibliothek.html'],
    },
];

/**
 * Liefert ein Registereintrag per ID.
 * @param {string} id
 * @returns {ModuleEntry|undefined}
 */
export function getModuleById(id) {
    return MODULE_REGISTRY.find((m) => m.id === id);
}

/**
 * Liefert alle Module einer Kategorie, sortiert nach ID.
 * @param {string} categoryKey
 * @returns {ModuleEntry[]}
 */
export function getModulesByCategory(categoryKey) {
    return MODULE_REGISTRY
        .filter((m) => m.category === categoryKey)
        .sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Liefert die Kategorie-Metadaten sortiert.
 * @returns {typeof CATEGORIES}
 */
export function getCategories() {
    return [...CATEGORIES].sort((a, b) => a.order - b.order);
}

export default { MODULE_REGISTRY, CATEGORIES, getModuleById, getModulesByCategory, getCategories };