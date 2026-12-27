/* FindIt AI — the `api` Neon Function.
   POST / with JSON { calls: [{ action: 'reports.listPublic', args: [...] }, ...] }
   and Authorization: Bearer <Neon Auth JWT>. Answers { results: [...] } in the same order.
   Deploy: neon functions deploy api --src backend/api   (see backend/README.md)
   Env injected by Neon: DATABASE_URL, NEON_AUTH_BASE_URL, NEON_AUTH_JWKS_URL.
   Config var ALLOWED_ORIGINS: comma-separated browser origins (CORS). localhost is always allowed. */
import { Pool } from '@neondatabase/serverless';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import core from './core.js';

const { TABLES, fromRow, run, checkCalls, isReadOnly, ApiError } = core;
const DEMO_EMAILS = ['lost@demo.findit', 'found@demo.findit', 'lost2@demo.findit', 'office@demo.findit'];
const LOCK_KEY = 4815162342; /* one app-wide advisory lock: writes run one at a time */
const MAX_BODY = 3 * 1024 * 1024; /* a report with a downscaled photo is well under this */

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const jwks = process.env.NEON_AUTH_JWKS_URL ? createRemoteJWKSet(new URL(process.env.NEON_AUTH_JWKS_URL)) : null;
const issuer = process.env.NEON_AUTH_BASE_URL ? new URL(process.env.NEON_AUTH_BASE_URL).origin : null;
const allowed = String(process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);

function corsHeaders(origin) {
  const ok = origin && (allowed.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
  return ok ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '600', Vary: 'Origin' } : { Vary: 'Origin' };
}
function json(status, body, origin) {
  return new Response(JSON.stringify(body), { status,
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, corsHeaders(origin)) });
}

/* the signed-in user from the Neon Auth JWT, or null when there is no token */
async function authUser(request) {
  const h = request.headers.get('authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  if (!m) return null;
  if (!jwks) throw new ApiError(500, 'auth-not-configured');
  try {
    const { payload } = await jwtVerify(m[1], jwks, { issuer, audience: issuer, algorithms: ['EdDSA'] });
    if (!payload.sub || payload.banned) throw new Error('bad token');
    return { id: String(payload.sub), email: String(payload.email || ''), name: String(payload.name || '') };
  } catch (e) {
    throw new ApiError(401, 'invalid-token');
  }
}

async function loadAll(client) {
  const data = {};
  for (const t of TABLES) {
    const cols = t.cols.map(([, col, kind]) => (kind === 'date' ? `${col}::text as ${col}` : col)).join(', ');
    const { rows } = await client.query(`select ${cols} from ${t.name}`);
    data[t.name] = rows.map((r) => fromRow(t.name, r));
  }
  return data;
}

/* deletes children first, upserts parents first (foreign keys) */
async function writeChanges(client, changes) {
  for (const t of [...TABLES].reverse()) {
    const c = changes[t.name];
    if (c && c.delete.length) {
      const keyCol = t.cols.find(([js]) => js === t.key)[1];
      await client.query(`delete from ${t.name} where ${keyCol} = any($1::text[])`, [c.delete]);
    }
  }
  for (const t of TABLES) {
    const c = changes[t.name];
    if (!c || !c.upsert.length) continue;
    const cols = t.cols.map(([, col]) => col);
    const keyCol = t.cols.find(([js]) => js === t.key)[1];
    const sets = cols.filter((c2) => c2 !== keyCol).map((c2) => `${c2} = excluded.${c2}`).join(', ');
    const casts = t.cols.map(([, , kind], i) => `$${i + 1}` + (kind === 'json' ? '::jsonb' : kind === 'date' ? '::date' : ''));
    const sql = `insert into ${t.name} (${cols.join(', ')}) values (${casts.join(', ')}) on conflict (${keyCol}) do update set ${sets}`;
    for (const row of c.upsert) await client.query(sql, row);
  }
}

async function handle(request) {
  const origin = request.headers.get('origin');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (request.method === 'GET') return json(200, { ok: true, service: 'findit-api' }, origin);
  if (request.method !== 'POST') return json(405, { error: 'method-not-allowed' }, origin);

  let client;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) throw new ApiError(413, 'too-large');
    let body;
    try { body = JSON.parse(text); } catch (e) { throw new ApiError(400, 'bad-json'); }
    const user = await authUser(request);
    const calls = body && body.calls;
    checkCalls(calls, !!user);

    client = await pool.connect();
    /* Reads run side by side; anything that writes takes the lock first, so two writes never
       work from the same stale snapshot. A read can still write the caller's first users row,
       which is an idempotent upsert by id. */
    await client.query('begin');
    if (!isReadOnly(calls)) await client.query('select pg_advisory_xact_lock($1)', [LOCK_KEY]);
    const data = await loadAll(client);
    const demoAuthUsers = calls.some((c) => c.action === 'resetDemo')
      ? (await client.query('select id::text as id, email from neon_auth."user" where lower(email) = any($1::text[])', [DEMO_EMAILS])).rows
      : [];
    const out = run({ data, authUser: user, calls, demoAuthUsers });
    await writeChanges(client, out.changes);
    await client.query('commit');
    return json(200, { results: out.results }, origin);
  } catch (e) {
    if (client) await client.query('rollback').catch(() => {});
    if (e instanceof ApiError) return json(e.status, { error: e.code }, origin);
    console.error(e);
    return json(500, { error: 'server-error' }, origin);
  } finally {
    if (client) client.release();
  }
}

export default { fetch: handle };
