/* Serves this folder (the frontend) on Railway. js/config.js is built from AUTH_URL and API_URL,
   so dev and production point at their own backend without a code change. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png' };
const { AUTH_URL, API_URL } = process.env;
if (!AUTH_URL || !API_URL) {
  console.error('AUTH_URL and API_URL are required.');
  process.exit(1);
}
const config = `window.FindIt = window.FindIt || {};\nwindow.FindIt.config = ${JSON.stringify({ authUrl: AUTH_URL, apiUrl: API_URL })};\n`;

createServer(async (req, res) => {
  const send = (status, type, body) => {
    res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain', 'method not allowed');
    let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path === '/js/config.js') return send(200, TYPES['.js'], config);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(root, path));
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep) || !TYPES[extname(file)]) return send(404, 'text/plain', 'not found');
    send(200, TYPES[extname(file)], await readFile(file));
  } catch (e) {
    send(404, 'text/plain', 'not found');
  }
}).listen(process.env.PORT || 3000, () => console.log('findit frontend is listening'));
