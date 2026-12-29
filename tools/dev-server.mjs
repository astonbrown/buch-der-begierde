// dev-server.mjs — Minimaler statischer Server für public/ (ohne Abhängigkeiten).
//
// Warum? Die Einstiegsseite (public/index.html) zählt Besucher per Cookie.
// Beim Öffnen über file:// speichert der Browser keine Cookies → jede Seite
// erhält eine neue Leser-ID → der Zähler bleibt immer bei 1 („Hallo Gast").
// Über http://127.0.0.1:<PORT> funktioniert der Cookie-Check dauerhaft.
//
// Start:  node tools/dev-server.mjs [PORT]   (Standard: 8123)
// dann:   http://127.0.0.1:8123/  im Browser öffnen
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const PORT = Number(process.argv[2] || 8123);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    let filePath = join(ROOT, normalize(urlPath));
    if (!filePath.startsWith(normalize(ROOT))) {
      res.writeHead(403); res.end('403'); return;
    }
    let data;
    try {
      data = await readFile(filePath);
    } catch (e) {
      // Verzeichnis aufgerufen → index.html daraus served. Die Extension
      // für den Content-Type muss vom TATsÄCHLICH gesendeten File kommen
      // (notfalls index.html), sonst fiele '/' auf octet-stream zurück
      // und der Browser würde die Seite herunterladen statt anzuzeigen.
      if (e.code === 'EISDIR' || e.code === 'EPERM') {
        filePath = join(filePath, 'index.html');
        data = await readFile(filePath);
      } else {
        throw e;
      }
    }
    res.writeHead(200, {
      'Content-Type': MIME[extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404');
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Book of Desire dev: http://127.0.0.1:${PORT}/  (Root: ${normalize(ROOT)})`);
});