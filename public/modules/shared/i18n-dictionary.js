/**
 * SH-001a I18n-Wörterbuch (modules/shared/i18n-dictionary.js)
 *
 * DE/EN-Übersetzungen für den UI-Chrome. Diese Datei fehlte bisher
 * (js/i18n.js importierte `../data/i18n.js` — 404 → die gesamte
 * Modulkette orientation.js → i18n.js war damit kaputt).
 *
 * Inhalt: ausschließlich Schlüssel, die tatsächlich per data-i18n
 * attributes verwendet werden (Stand: orientation.js). Keine
 * Platzhalter-Schlüsselaufnahme — Ehrlichkeitsklausel.
 */

export const I18N = {
  de: {
    'orientation.title': 'Drehe dein Gerät und öffne die Welt der Geschichten.',
    'orientation.text': 'Das Buch erwartet dich im Querformat — wie ein Folio auf einer Studienbank.',
    'orientation.continue': 'Trotzdem fortfahren',
  },
  en: {
    'orientation.title': 'Turn your device and open the world of stories.',
    'orientation.text': 'The book awaits you in landscape — like a folio on a study desk.',
    'orientation.continue': 'Continue anyway',
  },
};

export default I18N;