/* Creates the four demo accounts in Neon Auth (password from seed.js, the public demo password)
   and loads the demo data from backend/lib/seed.js through the api function's resetDemo.
   Safe to run again: existing accounts are signed in instead of created.
   Run from the repository folder: node backend/seed-demo.mjs
   Reads the auth and api URLs from frontend/js/config.js. */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const seed = require('./lib/seed.js');
const config = require('../frontend/js/config.js');

const ORIGIN = 'http://localhost'; /* Neon Auth checks the Origin; localhost is allowed */
const password = seed.DEMO_PASSWORD;
const users = seed.build(Date.now()).users;

async function authCall(path, body, cookie) {
  const res = await fetch(config.authUrl + path, { method: body ? 'POST' : 'GET',
    headers: Object.assign({ 'Content-Type': 'application/json', Origin: ORIGIN }, cookie ? { Cookie: cookie } : {}),
    body: body ? JSON.stringify(body) : undefined });
  const cookies = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  return { res, data: await res.json().catch(() => null), cookie: cookies };
}

let first = null;
for (const u of users) {
  let r = await authCall('/sign-in/email', { email: u.email, password });
  if (!r.res.ok) {
    const up = await authCall('/sign-up/email', { email: u.email, password, name: u.displayName });
    if (!up.res.ok) throw new Error('sign-up failed for ' + u.email + ': ' + JSON.stringify(up.data));
    r = await authCall('/sign-in/email', { email: u.email, password });
  }
  if (!r.res.ok) throw new Error('sign-in failed for ' + u.email);
  console.log('demo account ready:', u.email);
  const token = (await authCall('/token', null, r.cookie)).data.token;
  /* first call per account creates its users row with the demo role and name */
  const me = await api(token, [{ action: 'auth.me' }]);
  console.log('  ->', me[0].displayName, '/', me[0].role);
  if (!first) first = token;
}

const out = await api(first, [{ action: 'resetDemo' }, { action: 'reports.listPublic', args: [{ includeDone: true }] }]);
console.log('demo data loaded:', out[1].length, 'reports');

async function api(token, calls) {
  const res = await fetch(config.apiUrl, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, Origin: ORIGIN },
    body: JSON.stringify({ calls }) });
  const data = await res.json();
  if (!res.ok) throw new Error('api ' + res.status + ': ' + JSON.stringify(data));
  return data.results;
}
