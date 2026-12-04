# CLAUDE.md — FindIt AI (Campus Lost & Found)

FindIt AI is a Hebrew, RTL lost-and-found service for university campuses with AI matching.
Design system: **Campus Compass** (`DESIGN.md`). Product name in UI: **FindIt AI**.
Product definition (problem, users, survey, success metrics, MVP scope): `docs/product-definition.md`. It is the source of truth for flows and scope.
MVP work plan (decisions, data model, matching rules; stages 0–1 and the simplified MVP are done): `docs/mvp-plan.md`. Tick its checkboxes as work is done.

The project has four parts:
1. **App (MVP)**: a working mobile web app in plain HTML + Tailwind CDN, data in `localStorage`. Run: `start app\index.html`.
2. **Marketing sites** (אתרי תדמית): three alternative versions, each a Claude Design canvas with one responsive, interactive page.
3. **Prompts and screenshots**: for rebuilding the sites in other tools (Stitch, etc.).
4. **Claude Code setup**: subagents, a sound hook, and a Stitch MCP brief.

## Repository layout

```
CLAUDE.md                 this file
DESIGN.md                 design system (tokens + rules), source of truth for the look
stitch-brief.md           brief for an alternative site in Google Stitch
docs/
  product-definition.md   Hebrew product spec (problem, users, survey, MVP scope)
  mvp-plan.md             work plan, data model, matching rules, what's done
app/                      the MVP (open app/index.html)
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
    store.js              data layer: auth, reports, matching, claims, notifications
    adapter-local.js      localStorage adapter (swap for a server adapter later)
    match.js              match scoring (weights, 60% threshold)
    agent.js              simulated AI agent (Hebrew sentence -> form fields)
    render.js             cards, status chips, tab bar HTML
    data/catalog.js       categories, colors, buildings (placeholder), hand-off spots
    data/seed.js          demo accounts and demo reports
  screens/                old screenshots of the pre-MVP prototype (reference only)
tests/
  helpers.js              shared setup (fixed clock, in-memory storage)
  match.test.js           scoring rules
  agent.test.js           agent parsing
  disputes.test.js        several claimants, campus office
  store.test.js           auth, privacy, full report -> match -> claim -> returned flow
sites/v1-clean/project/        canvas.json + Main.dc.html  (marketing site, version 1)
sites/v2-bold/project/         canvas.json + Main.dc.html  (version 2)
sites/v3-noticeboard/project/  canvas.json + Main.dc.html  (version 3)
shots/  shots2/                prompts + screenshots for versions 1 and 2
.claude/agents/  .claude/hooks/  .claude/settings.json
```

The canvases live on claude.ai. The `sites/` folders are snapshots of their files, so re-export after editing a canvas in the browser.

## 1. App (MVP)

### Run the app

No build and no server: the screens open straight from disk. Internet is needed for Tailwind and the fonts.

Windows (PowerShell), from the repository folder:

```
git checkout main
git pull
start app\index.html
```

macOS: `open app/index.html`. Linux: `xdg-open app/index.html`. Or double-click `app/index.html`.

The login screen opens first. One-click demo accounts: "מי שאיבד", "מי שמצא", "טוען נוסף", "מוקד האבידות" (`lost@demo.findit`, `found@demo.findit`, `lost2@demo.findit`, `office@demo.findit`, password `demo1234`). Demo data can be reset in profile settings.

### Run the tests

Needs Node.js 21 or newer (Node expands the glob itself, so the same command works in PowerShell):

```
node --test tests/*.test.js
```

Tests cover: scoring rules, the agent, and the store (auth, privacy, search, and the full report → match → claim → approve → returned flow). They run in Node with an in-memory storage and a fixed clock; no browser needed.

### Where to change what

| To change | Edit |
|---|---|
| Buildings, categories, colors, hand-off spots | `app/js/data/catalog.js` (buildings are placeholders; keep ids stable) |
| Demo accounts and demo reports | `app/js/data/seed.js`, then bump `SCHEMA_VERSION` in `app/js/store.js` so browsers reseed |
| Match weights and the 60% threshold | `WEIGHTS` / `THRESHOLD` in `app/js/match.js` (update `tests/match.test.js` and the table in `docs/mvp-plan.md`) |
| Words the AI agent understands | the word tables in `app/js/agent.js` |
| Notification texts | `TEXT` in `app/js/store.js` |
| Report fields and validation | `validateReport` / `createReport` in `app/js/store.js`, and the form in `app/report-item.html` |
| Card and status-chip look, tab bar | `app/js/render.js` |
| Header, routes, sign-in redirect | `app/assets/ui.js` |
| Colors, radii, fonts | `app/assets/tailwind-config.js` (keep in sync with `DESIGN.md`) |
| Storage backend (server later) | write an adapter with the shape of `app/js/adapter-local.js` and pass it to `createStore` |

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

- Every screen loads, in order: Rubik + Material Symbols, `assets/base.css`, the Tailwind CDN, `assets/tailwind-config.js`, then `js/adapter-local.js`, `js/data/catalog.js`, `js/data/seed.js`, `js/match.js`, `js/agent.js`, `js/store.js`, `js/render.js`, `assets/ui.js`. Don't inline the Tailwind config. Use `FindIt.toast()` instead of `alert()`.
- JS files are classic scripts (so `file://` works) that attach to `window.FindIt` and also export for Node tests.
- Screens read and write only through `FindIt.store`. Public reads have no `ownerId` and no secrets; a match opens only for its two participants; claim details are seen only by them, and by the campus office after the finder suspends a dispute.
- `ui.js` renders the header (`<header data-app-header data-title data-back>`) and tab bar (`<nav data-tabbar="active-path">`), adds a skip link to `<main>` and an accessibility-statement footer after it (skipped when `<main>` already links to the statement), redirects signed-out visitors to `login.html?next=…`, and routes `data-path` links (`FindIt.routes`).
- Statuses: report `lost` / `found` / `possible_match` / `verifying` / `suspended` / `returned` / `closed`; match `possible` / `claimed` / `more_info` / `suspended` / `approved` / `rejected` / `returned` / `closed`.
- Seed data is rebuilt when `SCHEMA_VERSION` in `store.js` changes. Matches are computed by `match.js`, not seeded.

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
- Run the tests before every commit that touches `app/js/`.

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

- Data lives in one browser (`localStorage`): two phones don't see each other's reports. A real pilot needs a server adapter (see `docs/mvp-plan.md`).
- Login is a demo: SHA-256 with salt in the browser, not secure. Privacy rules are enforced in `store.js`, not by a server.
- Buildings and hand-off spots in `js/data/catalog.js` are placeholders until the real Mount Scopus list arrives.
- Not built: 30-day archive, editing a report, satisfaction survey.
- Photos are stored as downscaled data URLs; many photos can fill `localStorage` (the form shows an error).
