# FindIt AI — server (Neon)

| Part | Where |
|---|---|
| Neon project | `findit-ai`, id `delicate-moon-71458727`, region `aws-eu-central-1`, branch `main` |
| Auth | Neon Auth (Managed Better Auth), email + password, no email verification |
| Trusted domains | `https://yasminknani-bot.github.io`, `https://zinamhameed.github.io`, and localhost |
| Database | `neondb`: tables from `schema.sql`; Neon Auth keeps its own tables in schema `neon_auth` |
| Function | `api` (Node 24), source `api/`, URL in `frontend/js/config.js` |

## How a request works

1. The browser signs in to Neon Auth (`frontend/js/api.js`). Neon Auth sets an HttpOnly session cookie on its own domain.
2. The browser gets a 15-minute JWT from `GET {authUrl}/token` and sends `POST {apiUrl}` with
   `Authorization: Bearer <jwt>` and `{ "calls": [{ "action": "reports.listPublic", "args": [{}] }] }`.
3. `api/index.mjs` checks the JWT against Neon Auth's JWKS (EdDSA; issuer and audience are the auth origin).
   For a call that writes, it takes one app-wide advisory lock. It loads the six tables in one transaction.
4. `api/core.js` runs `backend/lib/store.js` as that user. On the first call it adds the user to `users`; the demo emails get their role and name from `seed.js`.
5. Only the store's answers go back to the browser. Changed rows are written back, and the transaction commits.

Privacy rules stay in `store.js`, which now runs only on the server:
- Public reads have no `ownerId` and no secret marks.
- A match opens only for its two participants.
- The office sees suspended disputes only.
- The public demo-accounts list carries no user ids.

Actions: see `ACTIONS` in `api/core.js`. `auth.listDemoUsers` is the only call that works signed out, and `resetDemo` works from demo accounts only.

## Setup from scratch (or for a new branch)

Needs the Neon CLI (`npm i -g neon`, then `neon login`) and Node 24+. Run from the repository folder.

```
neon link                                  # or: neon projects create --name findit-ai --region-id aws-eu-central-1 --set-context
neon neon-auth enable
neon neon-auth domain add https://yasminknani-bot.github.io
neon neon-auth domain add https://zinamhameed.github.io
cd server && npm install && cd ..
```

Write the connection string to `backend/.env`, which git ignores. Never commit it:

```
neon connection-string --pooled            # copy the output into backend/.env as DATABASE_URL=...
node --env-file=backend/.env backend/migrate.mjs
neon functions deploy api --src backend/api --config-var "ALLOWED_ORIGINS=https://yasminknani-bot.github.io,https://zinamhameed.github.io"
```

Put the URLs into `frontend/js/config.js`:
- `authUrl` is `base_url` from `neon neon-auth status`.
- `apiUrl` is the URL from `neon functions get api`.

Then create the demo accounts and load the demo data:

```
node backend/seed-demo.mjs
```

The seed script is safe to run again. It signs in to accounts that already exist, and it resets the demo data.

A reset loads two sets of data:
- the demo story from `backend/lib/seed.js`: 4 demo accounts and 9 reports;
- the synthetic static data from `backend/lib/synthetic.js`: 50 reports (15 from the last week) and 8 synthetic owners with no real names and `.invalid` emails.

After a reset the tables hold:
- users: 12
- reports: 59
- secrets: 9
- matches: 17
- claims: 0
- notifications: 36

Registered users keep their accounts, but their reports are deleted.

## Redeploy after changing store.js, match.js, catalog.js, seed.js or backend/api

```
node --test tests/*.test.js
neon functions deploy api --src backend/api
```

The deploy bundles `api/index.mjs` with esbuild, and that bundle includes the files it imports from `frontend/js`. A change to those files reaches the server only after a redeploy. The browser only needs `config.js`, `catalog.js`, `agent.js`, `api.js` and `render.js`.

## Known limits

- Each request loads every table, photos included. That is fine for a pilot, but a large deployment needs per-query reads.
- Writes take one lock for the whole app, so they run one at a time.
- Sign-in depends on Neon Auth's cookie, which is partitioned and third-party. Safari with strict tracking prevention can block it. A custom domain for Neon Auth on the same site as the app would fix that.
- The demo password `demo1234` is public by design: it appears on the login screen and in `seed.js`. Real accounts have their own passwords, which only Neon Auth stores.
