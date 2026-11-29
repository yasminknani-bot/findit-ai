# CLAUDE.md — FindIt AI (Campus Lost & Found)

FindIt AI is a Hebrew, RTL lost-and-found service for university campuses with AI matching.
Design system: **Campus Compass** (`DESIGN.md`). Product name in UI: **FindIt AI**.
Product definition (problem, users, survey, success metrics, MVP scope): `docs/product-definition.md`. It is the source of truth for flows and scope.
MVP work plan (stages 0–7, decisions, data model, matching rules): `docs/mvp-plan.md`. Tick its checkboxes as stages are done.

The project has four parts:
1. **App (MVP)**: a working mobile web app in plain HTML + Tailwind CDN, data in `localStorage`. Open `app/index.html`.
2. **Marketing sites** (אתרי תדמית): three alternative versions, each a Claude Design canvas with one responsive, interactive page.
3. **Prompts and screenshots**: for rebuilding the sites in other tools (Stitch, etc.).
4. **Claude Code setup**: subagents, a sound hook, and a Stitch MCP brief.

## Repository layout

```
CLAUDE.md, DESIGN.md, stitch-brief.md
docs/           product-definition.md (Hebrew product spec: stages 1–3), mvp-plan.md (work plan)
app/            index.html (entry), login.html, home-feed.html, search-browse.html, report-item.html,
                my-reports.html, matches-notifications.html, match-comparison.html, profile-settings.html
app/assets/     tailwind-config.js (shared tokens), base.css, ui.js (auth guard, routes, toast, badges)
app/js/         store.js (data layer), adapter-local.js (localStorage), match.js (scoring), agent.js (simulated AI),
                render.js (cards, chips, tab bar), data/catalog.js, data/seed.js
tests/          node --test tests/*.test.js
app/screens/    reference screenshots of the app screens (screen*.png)
sites/v1-clean/project/        canvas.json + Main.dc.html  (version 1)
sites/v2-bold/project/         canvas.json + Main.dc.html  (version 2)
sites/v3-noticeboard/project/  canvas.json + Main.dc.html  (version 3)
shots/  shots2/                prompts + screenshots for versions 1 and 2
.claude/agents/  .claude/hooks/  .claude/settings.json
```

The canvases live on claude.ai. The `sites/` folders are snapshots of their files, so re-export after editing a canvas in the browser.

## 1. App (MVP)

Run it: open `app/index.html` in a browser (internet needed for Tailwind and fonts). Demo accounts: `lost@demo.findit`, `found@demo.findit`, `office@demo.findit`, password `demo1234`, or one-click login on the login screen.

| File | Screen | Contents |
|---|---|---|
| `DESIGN.md` | Design system | Tokens in YAML front matter + prose rules. Source of truth |
| `index.html` | Entry | Redirects to the home feed (which redirects to login when signed out) |
| `login.html` | Login / Register | Email + password, inline errors, demo quick login. Public page (`<meta name="findit-public">`) |
| `home-feed.html` | Home | Lost/found CTAs, active-match banner, search, AI agent box, categories, 5 recent reports |
| `search-browse.html` | Search & browse | Free text, lost/found toggle, category/color/building/date filters, agent filter hint |
| `report-item.html` | New report | Lost/found, agent autofill, form, photo (downscaled), secret mark, result with matches |
| `my-reports.html` | My reports | Status filters, best-match link, two-step close, owner-only secret |
| `matches-notifications.html` | Matches & notifications | My matches by score; notifications (marked read on open) |
| `match-comparison.html?id=` | Match & verification | Score breakdown, side-by-side, claim / review / returned, stepper |
| `profile-settings.html` | Profile | Display name, switch demo account, reset demo data, log out |

How it fits together:
- Every screen loads, in order: Rubik + Material Symbols, `assets/base.css`, the Tailwind CDN, `assets/tailwind-config.js`, then `js/adapter-local.js`, `js/data/catalog.js`, `js/data/seed.js`, `js/match.js`, `js/agent.js`, `js/store.js`, `js/render.js`, `assets/ui.js`. Don't inline the Tailwind config. Use `FindIt.toast()` instead of `alert()`.
- JS files are classic scripts (so `file://` works) that attach to `window.FindIt` and also export for Node tests.
- Screens read and write only through `FindIt.store`. Public reads have no `ownerId` and no secrets; a match opens only for its two participants; claim details are seen only by them.
- `ui.js` renders the header (`<header data-app-header data-title data-back>`) and tab bar (`<nav data-tabbar="active-path">`), redirects signed-out visitors to `login.html?next=…`, and routes `data-path` links (`FindIt.routes`).
- Statuses: report `lost` / `found` / `possible_match` / `verifying` / `returned` / `closed`; match `possible` / `claimed` / `approved` / `rejected` / `returned` / `closed`.
- Seed data is rebuilt when `SCHEMA_VERSION` in `store.js` changes. Matches are computed by `match.js`, not seeded.
- Tests: `node --test tests/*.test.js`.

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
- Not built: campus-office queue, 30-day archive, editing a report, satisfaction survey.
- Photos are stored as downscaled data URLs; many photos can fill `localStorage` (the form shows an error).
