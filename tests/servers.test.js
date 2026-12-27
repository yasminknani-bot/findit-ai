/* The two Node servers used on Railway: the api adapter and the static site. */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

async function start(t, server) {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return server.address().port;
}
/* fetch() cleans "..", so path checks need a raw request */
function raw(port, path) {
  return new Promise((resolve, reject) => http.get({ host: '127.0.0.1', port, path }, (res) => {
    let body = ''; res.on('data', (c) => { body += c; }); res.on('end', () => resolve({ status: res.statusCode, body }));
  }).on('error', reject));
}

test('api server passes method, headers and body on, and returns the answer', async (t) => {
  const { createApiServer } = await import('../backend/http.mjs');
  const port = await start(t, createApiServer(async (r) => new Response(
    JSON.stringify({ method: r.method, auth: r.headers.get('authorization'), body: await r.text() }), { status: 201, headers: { 'X-Test': 'yes' } })));
  const res = await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', headers: { Authorization: 'Bearer x' }, body: 'שלום' });
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('x-test'), 'yes');
  assert.deepEqual(await res.json(), { method: 'POST', auth: 'Bearer x', body: 'שלום' });
});

test('api server refuses a body over the limit and hides internal errors', async (t) => {
  const { createApiServer, MAX_BODY } = await import('../backend/http.mjs');
  t.mock.method(console, 'error', () => {});
  const port = await start(t, createApiServer(async () => { throw new Error('private detail'); }));
  const big = await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', body: Buffer.alloc(MAX_BODY + 1) }).then((r) => r.status, () => 413);
  assert.equal(big, 413);
  const res = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: 'server-error' });
});

test('site serves the app, and config.js follows the environment', async (t) => {
  const { createWebServer } = await import('../frontend/web.mjs');
  const urls = { authUrl: 'https://auth.example/auth', apiUrl: 'https://api.example/' };
  const port = await start(t, createWebServer(urls));
  assert.match(await (await fetch(`http://127.0.0.1:${port}/login.html`)).text(), /FindIt AI/);
  const js = await (await fetch(`http://127.0.0.1:${port}/js/config.js`)).text();
  const window = {}; new Function('window', js)(window);
  assert.deepEqual(window.FindIt.config, urls);
  assert.throws(() => createWebServer({ authUrl: 'https://auth.example' }));
});

test('site never serves files outside frontend/, or its own server code', async (t) => {
  const { createWebServer } = await import('../frontend/web.mjs');
  const port = await start(t, createWebServer({ authUrl: 'https://auth.example/auth', apiUrl: 'https://api.example/' }));
  for (const path of ['/../CLAUDE.md', '/..%2fbackend%2f.env', '/..%5cbackend%5c.env', '/%2e%2e/package.json',
    '/..%2ffrontend%2f..%2fdocs%2fteam.md', '/server.mjs']) {
    const res = await raw(port, path);
    assert.ok([403, 404].includes(res.status), path + ' gave ' + res.status);
  }
});

test('site has a health check and security headers, and refuses writes', async (t) => {
  const { createWebServer } = await import('../frontend/web.mjs');
  const base = `http://127.0.0.1:${await start(t, createWebServer({ authUrl: 'https://auth.example/auth', apiUrl: 'https://api.example/' }))}`;
  assert.deepEqual(await (await fetch(base + '/health')).json(), { ok: true });
  const page = await fetch(base + '/login.html');
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await fetch(base + '/login.html', { method: 'POST' })).status, 405);
});
