# CLAUDE.md — FindIt AI (Campus Lost & Found)

FindIt AI is a Hebrew, RTL lost-and-found service for university campuses with AI matching.
Design system: **Campus Compass** (`DESIGN.md`). Product name in UI: **FindIt AI**.
Product definition (problem, users, survey, success metrics, MVP scope): `docs/product-definition.md`. It is the source of truth for flows and scope.
MVP work plan (decisions, data model, matching rules; stages 0–1 and the simplified MVP are done): `docs/mvp-plan.md`. Tick its checkboxes as work is done.

The project has four parts:
1. **App (MVP)**: a working mobile web app in plain HTML + Tailwind CDN. The backend is Neon: Neon Auth for sign-in, Postgres for data, and a Neon Function `api` that runs `store.js` on the server (`backend/README.md`).
2. **Marketing sites** (אתרי תדמית): three alternative versions, each a Claude Design canvas with one responsive, interactive page.
3. **Prompts and screenshots**: for rebuilding the sites in other tools (Stitch, etc.).
4. **Claude Code setup**: subagents, a sound hook, and a Stitch MCP brief.

## Repository layout

```
README.md                 project page on GitHub (Hebrew): the site, the team, who did what
CLAUDE.md                 this file
DESIGN.md                 design system (tokens + rules), source of truth for the look
stitch-brief.md           brief for an alternative site in Google Stitch
findit-tutorial-*.mp4     30-second tutorial videos (general, Yasmin's, Zina's)
docs/
  product-definition.md   Hebrew product spec (problem, users, survey, MVP scope)
  mvp-plan.md             work plan, data model, matching rules, what's done
  contributions/zina.md   README of Zina's fork: her part, her sites and environments
start.mjs                 Railway entry point: SERVICE picks frontend or backend
frontend/                 the MVP (serve it over http, see "Run the app")
  server.mjs, web.mjs     static server for Railway (web.mjs is the server, server.mjs starts it)
  index.html              entry: redirects to home (and to login when signed out)
  login.html              login / register / demo quick login
  home-feed.html          home
  search-browse.html      search and filters
  report-item.html        new lost/found report
  my-reports.html         my reports
  matches-notifications.html  matches and notifications
  match-comparison.html   one match + ownership verification (?id=...)
  campus-office.html      suspended ownership disputes (campus_office role only)
  profile-settings.html   profile, switch demo account, reset, log out
  accessibility.html      accessibility statement (IS 5568 / WCAG 2.0 AA), public page
  assets/
    tailwind-config.js    Tailwind tokens from DESIGN.md (shared by every screen)
    base.css              base styles
    ui.js                 auth guard, routes, header + tab bar, toast, unread badges
  js/
    config.js             public URLs of Neon Auth and the api function (no keys)
    api.js                browser: Neon Auth sign-in + FindIt.store, async calls to the api function
    agent.js              simulated AI agent (Hebrew sentence -> form fields), browser side
    render.js             cards, status chips, tab bar HTML
    data/catalog.js       categories, colors, buildings (placeholder), hand-off spots (browser and server)
  screens/                old screenshots of the pre-MVP prototype (reference only)
backend/                  the Neon backend (backend/README.md)
  schema.sql              tables: users, reports, secrets, matches, claims, notifications
  migrate.mjs             applies schema.sql
  seed-demo.mjs           creates the 4 demo accounts in Neon Auth and loads seed.js
  server.mjs, http.mjs    the same api as a plain Node server for Railway (http.mjs is the server, server.mjs starts it)
  api/index.mjs           the `api` Neon Function: JWT check, Postgres, lock, write-back
  api/core.js             runs store.js for one user (no HTTP/Postgres; tested)
  lib/                    server-side logic
    store.js              data layer: reports, matching, claims, notifications (runs on the SERVER now)
    adapter-local.js      in-memory/localStorage adapter (used by the tests)
    match.js              match scoring (weights, 60% threshold), server side
    seed.js               demo accounts and demo reports (server side)
    synthetic.js          50 synthetic reports + 8 synthetic owners, loaded with the seed (server side)
  .env                    DATABASE_URL (git-ignored, never commit)
e2e/                      Playwright browser tests (read-only; local servers or BASE_URL)
tests/
  helpers.js              shared setup (fixed clock, in-memory storage)
  match.test.js           scoring rules
  agent.test.js           agent parsing
  disputes.test.js        several claimants, campus office
  store.test.js           auth, privacy, full report -> match -> claim -> returned flow
  api-core.test.js        the server: requests, users rows, resetDemo, privacy of results, flow over rows
  servers.test.js         the two Railway servers: requests, size limit, private files, security headers
  synthetic.test.js       synthetic data: coverage, no contact details, the matches it gives
sites/v1-clean/project/        canvas.json + Main.dc.html  (marketing site, version 1)
sites/v2-bold/project/         canvas.json + Main.dc.html  (version 2)
sites/v3-noticeboard/project/  canvas.json + Main.dc.html  (version 3)
shots/  shots2/                prompts + screenshots for versions 1 and 2
.claude/agents/  .claude/hooks/  .claude/settings.json
```

The canvases live on claude.ai. The `sites/` folders are snapshots of their files, so re-export after editing a canvas in the browser.

## 1. App (MVP)

### Run the app

No build step. The screens must be served over http(s), not opened from disk. Neon Auth accepts only trusted origins: the two GitHub Pages domains and localhost. Internet is needed for Neon, Tailwind and the fonts.

Locally (Windows PowerShell, macOS or Linux), from the repository folder:

```
npx serve frontend -l 3000          # or: python -m http.server 3000 --directory frontend
```

Then open http://localhost:3000. Online, publish `frontend/` with GitHub Pages under `https://yasminknani-bot.github.io/...` or `https://zinamhameed.github.io/...`.

The login screen opens first. Sign-in and registration go through Neon Auth. The one-click demo accounts are real Neon Auth users:

| Button | Email |
|---|---|
| "מי שאיבד" | `lost@demo.findit` |
| "מי שמצא" | `found@demo.findit` |
| "טוען נוסף" | `lost2@demo.findit` |
| "מוקד האבידות" | `office@demo.findit` |

The password for all four is `demo1234`.

Data is shared by everyone who uses the app. "Reset demo data" in profile settings rebuilds it from `seed.js`, and it is allowed from demo accounts only.

### Run the tests

Needs Node.js 21 or newer (Node expands the glob itself, so the same command works in PowerShell):

```
node --test tests/*.test.js
```

Tests cover:
- the scoring rules and the agent;
- the store: auth, privacy, search, and the full report → match → claim → approve → returned flow;
- the server core (`backend/api/core.js`): request checks, users rows, `resetDemo` with Neon Auth ids, no owner ids or secrets in results, and a multi-user flow through the database row format.

They run in Node with an in-memory storage and a fixed clock. They need no browser, network or database.

### Run the browser tests

```
npm ci --prefix e2e
npm test --prefix e2e
```

- With `BASE_URL=<site url>` they test a deployed site. Without it both servers start locally, which needs `npm ci` in the root and `DATABASE_URL`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL`, `ALLOWED_ORIGINS`, `AUTH_URL` and `API_URL` in `backend/.env` (dev database).
- They use Microsoft Edge. Set `PW_CHANNEL=chrome` for Chrome.
- They only read data, so they are safe on every environment.

### Where to change what

| To change | Edit |
|---|---|
| Buildings, categories, colors, hand-off spots | `frontend/js/data/catalog.js` (buildings are placeholders; keep ids stable), then redeploy |
| Demo reports | `backend/lib/seed.js`, redeploy, then "reset demo data" (or `node backend/seed-demo.mjs`) |
| Synthetic static data | `backend/lib/synthetic.js` (`tests/synthetic.test.js` checks coverage, privacy, and that it doesn't match the demo story), then the same redeploy and reset |
| Demo accounts | `seed.js` **and** `DEMO_EMAILS` in `backend/api/index.mjs`, redeploy, then `node backend/seed-demo.mjs` |
| Database tables | `backend/schema.sql` + `TABLES` in `backend/api/core.js`, then `node --env-file=backend/.env backend/migrate.mjs` |
| What the browser may call | `ACTIONS` / `PUBLIC` / `READ_ONLY` in `backend/api/core.js` and `FindIt.store` in `frontend/js/api.js` |
| Sign-in, session, JWT | `frontend/js/api.js` (Neon Auth) and `authUser` in `backend/api/index.mjs` |
| Backend URLs | `frontend/js/config.js` |
| Match weights and the 60% threshold | `WEIGHTS` / `THRESHOLD` in `backend/lib/match.js` (update `tests/match.test.js` and the table in `docs/mvp-plan.md`) |
| Words the AI agent understands | the word tables in `frontend/js/agent.js` |
| Notification texts | `TEXT` in `backend/lib/store.js` |
| Report fields and validation | `validateReport` / `createReport` in `backend/lib/store.js`, and the form in `frontend/report-item.html` |
| Card and status-chip look, tab bar | `frontend/js/render.js` |
| Header, routes, sign-in redirect | `frontend/assets/ui.js` |
| Colors, radii, fonts | `frontend/assets/tailwind-config.js` (keep in sync with `DESIGN.md`) |

Anything under `backend/lib/`, `backend/api/` or `frontend/js/data/catalog.js` runs in the function. Changing one of them needs `neon functions deploy api --src backend/api`; see `backend/README.md`.

### Screens

| File | Screen | Contents |
|---|---|---|
| `index.html` | Entry | Redirects to the home feed (which redirects to login when signed out) |
| `login.html` | Login / Register | Email + password, inline errors, demo quick login. Public page (`<meta name="findit-public">`) |
| `home-feed.html` | Home | Lost/found CTAs, active-match banner, search, AI agent box, categories, 5 recent reports |
| `search-browse.html` | Search & browse | Free text, lost/found toggle, category/color/building/date filters, agent filter hint |
| `report-item.html` | New report | Lost/found, agent autofill, form, photo (downscaled), secret mark, result with matches |
| `my-reports.html` | My reports | Status filters, best-match link, two-step close, owner-only secret |
| `matches-notifications.html` | Matches & notifications | My matches by score; notifications (marked read on open) |
| `match-comparison.html?id=` | Match & verification | Score breakdown, side-by-side, claim / review / retry (3 rejections) / hand-off spot and time / both sides confirm, stepper |
| `campus-office.html` | Suspended cases | Office role only: compare claims, approve one or none. No names |
| `profile-settings.html` | Profile | Display name, switch demo account, reset demo data, log out, link to the accessibility statement |
| `accessibility.html` | Accessibility statement | What was done, known gaps, how to contact (mailto link). Public page, linked from the bottom of every screen |

### How it fits together

- Every screen loads, in order: Rubik + Material Symbols, `assets/base.css`, the Tailwind CDN, `assets/tailwind-config.js`, then `js/config.js`, `js/data/catalog.js`, `js/agent.js`, `js/api.js`, `js/render.js`, `assets/ui.js`. Don't inline the Tailwind config. Use `FindIt.toast()` instead of `alert()`.
- JS files are classic scripts that attach to `window.FindIt` and also export for Node (tests and the function bundle).
- Screens read and write only through `FindIt.store` (`js/api.js`), and every method returns a Promise:
  - Screen scripts are `async` IIFEs, and they show failures with `FindIt.failed(e)`.
  - A screen that needs several things sends one request: `store.batch([['matches.listMine'], ['reports.listPublic', [{}]]])`.
  - Attach handlers that need no data, such as log out, before the first `await`.
  - `store.auth.currentUser()` stays synchronous. It reads the cached session (`localStorage` key `findit.auth`: user + JWT, never a password).
- Privacy is enforced on the server:
  - Public reads have no `ownerId` and no secrets.
  - A match opens only for its two participants.
  - Claim details are seen only by those two, and by the campus office after the finder suspends a dispute.
  - The browser never receives the raw tables.
- `ui.js` renders the header (`<header data-app-header data-title data-back>`) and tab bar (`<nav data-tabbar="active-path">`), adds a skip link to `<main>` and an accessibility-statement footer after it (skipped when `<main>` already links to the statement), redirects signed-out visitors to `login.html?next=…`, and routes `data-path` links (`FindIt.routes`).
- Statuses: report `lost` / `found` / `possible_match` / `verifying` / `suspended` / `returned` / `closed`; match `possible` / `claimed` / `more_info` / `suspended` / `approved` / `rejected` / `returned` / `closed`.
- `resetDemo` also loads `synthetic.js`:
  - 50 made-up reports from the last 30 days (15 of them from the last week), covering every category, color and building.
  - 16 possible matches among them.
  - 8 owners named "חשבון בדיקה 01–08", with emails under the reserved `findit.invalid` domain. They have no Neon Auth user, so they can't sign in.
- Seed data is loaded by `resetDemo` on the server, which maps the seed ids (`u-lost`, …) to the demo accounts' Neon Auth ids by email. Matches are computed by `match.js`, not seeded. `SCHEMA_VERSION` only matters to the local store used in tests.

Bottom tab bar (right → left): בית · חיפוש ומאגר · (+) דיווח חדש · התאמות · הדיווחים שלי.

## 2. Marketing sites (Claude Design canvases)

Each canvas has one artboard, `project/Main.dc.html`, and an index, `project/canvas.json`.
- The artboard is a PAGE: `expand: "fill"`, `is_interactive: true`, 1440 wide, fluid down to 390.
- Format: a Design Component `.dc.html`:
  - `<x-dc>` markup.
  - `<helmet>` for Rubik and base CSS.
  - A `class Component extends DCLogic` script.
- `{{holes}}` are lookups only. Compute everything in `renderVals()`.

| Version | Canvas title | Look | Hero headline |
|---|---|---|---|
| 1 · Clean | FindIt AI — אתר תדמית | Light, corporate: white cards, blue/teal, navy privacy band | "איבדתם משהו בקמפוס? אנחנו נחבר אתכם אליו." |
| 2 · Bold | FindIt AI — אתר תדמית חלופי | Editorial: navy `#0b1640` hero, giant type, numbered sections 01–04, teal `#86f2e4` single accent, pill buttons | "שום דבר לא באמת הולך לאיבוד." |
| 3 · Noticeboard | FindIt AI — אתר תדמית לוח מודעות | Campus corkboard: dotted board `#e8ecf4`, tilted paper notes with pins and tape, official "notice" for privacy | "מה שהיה פעם פתק על הלוח, עכשיו מוצא את הבעלים." |

**Shared report flow card.** Every version has it in the hero, with state inside the component:
- **Step 1:** asks "מצאת או איבדת?" with two buttons that set `mode` to `lost` or `found`.
- **Step 2:**
  - A description textarea, which is required. The submit button stays gray until there is text, and an inline error appears if the user submits empty.
  - An optional photo via `<input type="file">` and `URL.createObjectURL`, with a preview and a remove button. Revoke the object URLs on remove, reset and unmount.
- **Step 3:** a confirmation with a summary and a "report again" button.
- **Hero buttons:** "איבדתי / מצאתי" also set the mode and jump to `#start`.
- **Demo only:** nothing is sent to a server.

**Placeholders to fill** in every version: `[פרטי התמחור שלכם]`, `[רשימת המוסדות שלכם]`, `[האימייל שלכם]`. Don't invent stats or numbers.

## 3. Prompts and screenshots

| File | For |
|---|---|
| `shots/findit-site-prompts.md` | Version 1: shared base + per-section prompts + variations |
| `shots/findit-site-desktop.png`, `shots/findit-site-mobile.png` | Version 1 screenshots, 1440 and 390 |
| `shots2/findit-alt-site-prompts.md` | Version 2: same structure |
| `shots2/findit-alt-desktop.png`, `shots2/findit-alt-mobile.png` | Version 2 screenshots |
| `stitch-brief.md` | Brief for generating an alternative site in Google Stitch via the `stitch` MCP |

How screenshots are made:
1. Flatten the `.dc.html` to static HTML. Keep step 1 of the report card, drop the other `<sc-if>` states, and strip the `{{holes}}`.
2. Render it with headless Chrome at 1440 and 390 wide.
3. Trim the trailing background.

The prompts are written in English, and all site copy stays in Hebrew. When a site changes, update its prompts file.

## 4. Claude Code setup (`.claude/`)

- `agents/history-checker.md`: a read-only subagent that answers "what changed / when / which commit".
  - It uses `git log`, `-S`, `blame` and `diff`, and reports in Hebrew.
  - It reads the history of this repository.
- `agents/items-checker.md`: a read-only subagent that audits lost/found items in three ways:
  1. **Privacy:** names, contacts or secret marks that leaked into public content.
  2. **Report quality:** missing fields, vague descriptions, inconsistencies.
  3. **Possible matches:** a weighted score of category 30, color 25, location 20, time 15 and brand/marks 10. It shows only matches at 60% or above, each with a verification question.
- `hooks/win95-sound.sh` + `settings.json`: plays the Windows 95 "tada" sound on `Stop` and `SubagentStop`.
  - Windows/WSL use `C:\Windows\Media\tada.wav`.
  - macOS/Linux use `.claude/sounds/tada.wav` if present.
  - Override with `WIN95_SOUND`.
- **Stitch MCP:** connect it on the local machine with `claude mcp add --transport http --scope user stitch https://stitch.googleapis.com/mcp --header "X-Goog-Api-Key: <key>"`.
  - Never commit or paste the key.
  - The key that was pasted in chat should be rotated.

**Git:** this folder is a git repository (`main`).
- Commit after every meaningful change.
- Remote: `github.com/yasminknani-bot/findit-ai`. Work goes on a branch and reaches `main` through a pull request.
- Run the tests before every commit that touches `frontend/js/` or `backend/`.
- Branches: `main` is production, `dev` is for trying changes. Every new feature gets its own branch from `dev`.
- After building a feature, run the unit tests and an end-to-end regression of the report -> match -> claim -> returned flow.
- Run a security review (`/security-review`) before opening the pull request. Open it only after the tests, the regression and the review pass.

## Railway

Two services from this repository, both with start command `npm start`:

| Service | Variables |
|---|---|
| `backend` | `SERVICE=backend`, `DATABASE_URL`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL`, `ALLOWED_ORIGINS` (the frontend URL) |
| `frontend` | `SERVICE=frontend`, `AUTH_URL` (same as `NEON_AUTH_BASE_URL`), `API_URL` (the backend URL) |

The frontend URL must also be a trusted domain in Neon Auth. The `dev` environment uses the Neon branch `dev`.
- Never commit `backend/.env`, connection strings, API keys or real passwords. The demo password `demo1234` is the only exception, because it is public by design.

## Conventions (all parts)

- `dir="rtl" lang="he"`. Icons sit at inline-start (right). The back arrow is `arrow_forward`. Use logical spacing.
- Font: Rubik. App icons are Material Symbols. Sites use inline stroke SVG. No emoji, no gradient washes.
- Use the token colors from `DESIGN.md`:

  | Token | Value |
  |---|---|
  | primary | `#00288e` / `#1e40af` |
  | secondary | `#006a61` |
  | teal light | `#86f2e4` / `#89f5e7` |
  | amber | `#ffdcc3` (text `#6e3900`) |
  | surface | `#f7f9fb` |
  | on-surface | `#191c1e` |
  | on-surface-variant | `#444653` |
  | hairline border | `#e2e8f0` |

- Status language:

  | Status | Color family | Indicator |
  |---|---|---|
  | אבד | rose/error | — |
  | התאמה אפשרית / בתהליך אימות | amber/tertiary | pulsing dot |
  | נמצא | teal/secondary | — |
  | הוחזר לבעליו | emerald | check |

- **Privacy:** public content never shows owner or finder names, contact details, or secret identifiers. Verification happens only in the secure flow.
- **AI is advisory:** always say "possible match" with a confidence %. A human makes the final decision.
- **Copy:** Hebrew, with neutral or plural address ("תארו", "בחרו"). Avoid mixed gender forms.
- **Accessibility:**
  - Use real `<button>`, `<a href>` and `<label>`.
  - Touch targets are at least 44px.
  - Text contrast is at least 4.5:1.
  - Put `aria-label` on icon-only buttons.
  - Don't block zoom.

## Known limits of the MVP

- Each api request loads every table, photos included, and writes run one at a time under one lock. That is fine for a pilot, not for a large campus.
- Sign-in uses Neon Auth's cookie, which is partitioned and third-party. Safari with strict tracking prevention may block it.
- Pages opened from disk (`file://`) can't sign in. Serve them over http.
- Buildings and hand-off spots in `js/data/catalog.js` are placeholders until the real Mount Scopus list arrives.
- Not built: 30-day archive, editing a report, satisfaction survey.
- Photos are stored as downscaled data URLs in `reports.photo`. A request is capped at 3 MB.
