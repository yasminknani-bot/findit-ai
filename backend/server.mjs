/* The api on a plain Node server (Railway). The request handling is the same as the Neon
   Function: this file only turns a Node request into a Request and the Response back.
   Variables: DATABASE_URL, NEON_AUTH_BASE_URL, NEON_AUTH_JWKS_URL, ALLOWED_ORIGINS, PORT. */
import { createServer } from 'node:http';
import api from './api/index.mjs';

const MAX_BODY = 3 * 1024 * 1024;

createServer(async (req, res) => {
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY) { res.writeHead(413).end(); return; }
      chunks.push(chunk);
    }
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    const response = await api.fetch(new Request('http://localhost/', {
      method: req.method, headers: req.headers, body: hasBody ? Buffer.concat(chunks) : undefined
    }));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(process.env.PORT || 8787, () => console.log('findit api is listening'));
