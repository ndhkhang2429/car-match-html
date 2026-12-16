// Tiny static file server for local development. Uses only node:http.
// Usage: npm start                     (this computer only: http://localhost:8080/)
// Phone on the same Wi-Fi (PowerShell): $env:HOST="0.0.0.0"; npm start
// Other port (PowerShell):              $env:PORT="3000"; npm start
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8080;
// 127.0.0.1 = only this computer can connect. 0.0.0.0 = every device on the network.
const HOST = process.env.HOST || '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

/**
 * The file to serve for a decoded URL path, or null if it must not be served:
 * - outside the project folder (e.g. "/../other-folder/secret"),
 * - inside a hidden folder or a hidden file (".git", ".gitignore", ".claude").
 */
function resolveFile(urlPath) {
  const relativeUrl = urlPath.endsWith('/') ? urlPath + 'index.html' : urlPath;
  const filePath = path.join(ROOT, relativeUrl);
  // path.relative says how to walk from ROOT to the file. Starting with ".." (or being on another
  // drive) means the file is outside ROOT. A plain startsWith(ROOT) check is not enough:
  // "D:\...\car-match-html-other" starts with "D:\...\car-match-html" but is another folder.
  const fromRoot = path.relative(ROOT, filePath);
  if (fromRoot.startsWith('..') || path.isAbsolute(fromRoot)) return null;
  if (fromRoot.split(path.sep).some((part) => part.startsWith('.'))) return null;
  return filePath;
}

const server = http.createServer(async (req, res) => {
  // A malformed address (e.g. "/%E0%A4%A") makes decodeURIComponent throw. Answer 400 instead of
  // letting the error escape: an unhandled error in this async handler would stop the whole server.
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }

  // Refused paths get the same 404 as missing files, so nobody learns what exists outside.
  const filePath = resolveFile(urlPath);
  try {
    if (filePath === null) throw new Error('refused');
    const data = await readFile(filePath);
    const type = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Serving ${ROOT} at http://localhost:${PORT}/`);
  if (HOST !== '127.0.0.1' && HOST !== 'localhost') {
    console.log(`HOST=${HOST}: other devices on your network can open this server too.`);
  }
});
