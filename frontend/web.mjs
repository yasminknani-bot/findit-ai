/* The static server for this folder, without starting it (server.mjs starts it, tests/servers.test.js checks it).
   js/config.js is built from authUrl and apiUrl, so dev and production point at their own backend. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png' };
/* no other site may show the app in a frame, and pages can't load plugins or change their base URL */
const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'none'; object-src 'none'" };

export function createWebServer({ authUrl, apiUrl } = {}) {
  if (!authUrl || !apiUrl) throw new Error('AUTH_URL and API_URL are required.');
  const config = `window.FindIt = window.FindIt || {};\nwindow.FindIt.config = ${JSON.stringify({ authUrl, apiUrl })};\n`;
  return createServer(async (req, res) => {
    const send = (status, type, body) => {
      res.writeHead(status, { ...HEADERS, 'Content-Type': type });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain', 'method not allowed');
      let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (path === '/health') return send(200, 'application/json', '{"ok":true}');
      if (path === '/js/config.js') return send(200, TYPES['.js'], config);
      if (path.endsWith('/')) path += 'index.html';
      const file = normalize(join(root, path));
      if (!file.startsWith(root.endsWith(sep) ? root : root + sep) || !TYPES[extname(file)]) return send(404, 'text/plain', 'not found');
      send(200, TYPES[extname(file)], await readFile(file));
    } catch (e) {
      send(404, 'text/plain', 'not found');
    }
  });
}
