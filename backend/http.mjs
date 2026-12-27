/* Runs a fetch-style handler (Request -> Response), such as api/index.mjs, on a plain Node HTTP server. */
import { createServer } from 'node:http';

export const MAX_BODY = 3 * 1024 * 1024; /* same limit as backend/api/index.mjs */

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function createApiServer(handler) {
  return createServer(async (req, res) => {
    try {
      const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
      const body = hasBody ? await readBody(req) : undefined;
      if (body === null) {
        res.writeHead(413, { 'Content-Type': 'application/json', Connection: 'close' }).end('{"error":"too-large"}');
        return;
      }
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) headers.set(name, String(value));
      /* the path is not used by the api, so it is not passed on */
      const response = await handler(new Request('http://api.local/', { method: req.method, headers, body }));
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (e) {
      console.error(e);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end('{"error":"server-error"}');
    }
  });
}
