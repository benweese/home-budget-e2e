# home-budget-e2e

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/benweese/home-budget-e2e/badge)](https://scorecard.dev/viewer/?uri=github.com/benweese/home-budget-e2e)

Playwright end-to-end and accessibility tests for [home-budget](https://github.com/benweese/home-budget) (iPhone, iPad, desktop).

## Run the tests

Needs Node 24 and a built [home-budget](https://github.com/benweese/home-budget) checkout next to this repo
(`npm ci && npm run app:build` there). Playwright starts its `wrangler dev` itself; nothing touches production.

```sh
npm ci
npm test                          # every project (needs WebKit as well as Chromium)
npm test -- --project=desktop --project=phone --project=api   # what CI runs on a pull request (Chromium only)
npm test -- --project=desktop tests/spend.spec.ts            # one file
npm run test:docker               # the whole suite in the official Playwright image (for Linux distros WebKit doesn't support)
APP_DIR=/path/to/home-budget npm test
```

Two kinds of test, two servers:

- **Demo tests** (`tests/*.spec.ts`) run against the demo build: mock data (the fictional Addams household),
  writes kept in memory, so a page load starts over and they run in parallel. `?as=admin|member` picks Gomez or
  Morticia, `?mock=stale|over|recent|cleanrun|error…` picks a state (home-budget's `apps/web/CLAUDE.md` lists them).
- **API tests** (`tests/api/`) run against the real Worker with a fresh local D1 and the stub login
  (`?login=gomez|morticia`). The spec builds that variant of the app (`vite build --mode localdev`, into
  `test-results/local-api`, so the demo build is left alone), makes the database and starts its own `wrangler dev`
  on `API_PORT` (default 8790), then they run in order on that one database. They prove what the demo can't:
  a write is still there after a reload, one person sees the other's entry, and the Worker (not the page) refuses
  a member. Local only: never `--remote`.

| Project   | Device                       | Covers                                                      |
| --------- | ---------------------------- | ----------------------------------------------------------- |
| `desktop` | Chromium, 1280×800           | demo tests, axe, forced colours, 3-column layout, Reconcile |
| `phone`   | iPhone 15 screen in Chromium | demo tests at 390px, the desktop-only card, 1-column layout |
| `api`     | Chromium, 1280×800           | the real API (above)                                        |
| `iphone`  | iPhone 15 (WebKit)           | demo tests, Increase Contrast, 310% text, 1-column layout   |
| `ipad`    | iPad Pro 11 (WebKit)         | demo tests, 2-column layout                                 |

| File                       | Flows                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------- |
| `login.spec.ts`            | Logging in as Gomez / Morticia, avatars, who is in, the page menu by role                   |
| `menu-new.spec.ts`         | `@new-menu`: the one Menu at every width, Escape and focus, the single login button         |
| `ledger.spec.ts`           | `@ledger`: the Lynx Ledger's days (one on a phone, five wide), folding, Danger zone, Add    |
| `ledger-edit.spec.ts`      | `@ledger-edit`: edit, status by hand, Remove and Undo, locked entries, Private              |
| `ledger-envelopes.spec.ts` | `@ledger-collapse`: the envelope strip's phone fold and its Open total                      |
| `ledger-a11y.spec.ts`      | `@ledger`: axe on the ledger's states, no sideways scroll at 390px and 310% text            |
| `spend.spec.ts`            | Partner's page: Check, Add it, the field errors, Pick a day, Needs a note, old numbers      |
| `dashboard.spec.ts`        | the verdict, tiles, balance chart and its table, Add a charge, the member's view            |
| `recent-and-moves.spec.ts` | Recently added, Undo (and who may), Move money and its refusals                             |
| `help.spec.ts`             | Help and Emergency, the Text link and "If it breaks" card                                   |
| `reconcile.spec.ts`        | Reconcile: the lists, the buttons, Drop this? asking first, the phone card, "for the admin" |
| `api/household.spec.ts`    | the same flows through the real API, with reloads                                           |
| `a11y.spec.ts` and friends | axe on every page, forced colours, reader settings, layout                                  |

The page menu and the demo login have two versions (the old "Switch page" menu with two "Log in as" buttons, and the
new one "Menu" with one "Logged in as" button). The specs go through `tests/support/menu.ts` (`openMenu`,
`switchTo`, `expectSignedInAs`), which works with both, so the order the two repos merge in does not matter. The tests
that only make sense with the new header are in `menu-new.spec.ts`, tagged `@new-menu`. `playwright.config.ts` is the one
place that leaves them out, and only for an app whose `SiteNav.tsx` still has the old `Switch page` summary (it prints
a warning when it does; any other app, or an unreadable file, runs them). `NEW_MENU=1` forces them on, `NEW_MENU=0` off.
The CI workflows have no flag for it: home-budget's own pull-request check runs this repo's `main` with its own
command, so the config has to decide. Once the new header is on home-budget's `main`, remove the tag, the override and
that check, and the old-header branches in `tests/support/menu.ts`.

The Lynx Ledger tests are gated the same way, for the same reason (home-budget's pull-request check runs this repo's
`main` against code that may not have the page yet), in three steps because the ledger lands in home-budget in a stack.
`playwright.config.ts` leaves out:

- `@ledger` when the app's `apps/web/src/routes.tsx` was read and never mentions the ledger **and**
  `pages/ledger/LedgerPage.tsx` does not exist (two pieces of negative evidence);
- `@ledger-edit` (also `@ledger`: the edit form, `ledger-edit.spec.ts` and the edit steps of the a11y file) when
  `pages/ledger/` was read and has no `EditTransaction.tsx`;
- `@ledger-collapse` (also `@ledger`: the envelope strip's phone fold) when `EnvelopeCards.tsx` was read and has neither
  a `narrow` prop nor an `aria-expanded`.

Each prints one warning when it does. Only a read error fails open (the tests run); a refactor that renames away the
evidence would leave the tests out, and the warning names the override. `LEDGER=1|0`, `LEDGER_EDIT=1|0` and `LEDGER_COLLAPSE=1|0`
override. **Follow-up (noted 2026-12-03):** once the Lynx Ledger, its edit form and the envelope fold are all on
home-budget's `main`, delete the three gates in `playwright.config.ts`, the three overrides and the `@ledger-edit` and
`@ledger-collapse` tags.

Tests are numbered (`#0001`) and tagged (`@smoke`, `@a11y`, `@layout`, `@spend`…; `@iphone-only` / `@desktop-only`
pick the project: `phone` and `iphone` run the first, `desktop` the second). Accessibility scans use
[playwright-test-commons](https://github.com/benweese/playwright-test-commons)' `expectNoA11yViolations`. Every run
prints the home-budget commit it tested.

## CI

- **Here** (`.github/workflows/e2e.yml`): every pull request and push to main runs lint, then the Chromium-only
  projects (desktop, phone, api) against home-budget's `main`. The Chromium download is cached; only runs on main
  write the cache. The nightly run (and "Run workflow") also installs WebKit and runs every project.
- **In home-budget** (`.github/workflows/e2e.yml`): every pull request there runs the same Chromium-only projects
  against its own code, with this repo's `main` as the tests.

Secret scanning on commit: `npm install` / `npm ci` points Git at `.githooks/`, whose pre-commit hook runs
gitleaks on the staged changes, then the privacy plugin's hook if installed. A finding blocks the commit;
never use `--no-verify`. Install gitleaks with `sudo dnf install gitleaks` (Fedora), `brew install gitleaks`
(macOS) or a release binary (https://github.com/gitleaks/gitleaks/releases). Any 8.30 or newer is fine
locally; CI pins its exact image. `core.hooksPath` applies to every branch: on a branch made before
`.githooks/` existed, no pre-commit hook runs at all (not even the privacy scan), so merge main first.

## Claude Code

The repo uses the [benweese plugins](https://github.com/benweese/claude-plugins): qa, docs, workflow,
accessibility, privacy and guardrails (`.claude/settings.json`). Install them once from a terminal
(`claude plugin install <name>@benweese`), then start a new session.

- **qa** (`.claude/qa.json`): after a test file is edited, it's linted and checked with
  `playwright test --list`; after a green run, the tests are reviewed against the saved request. Saved
  requests live in `.claude/qa/` (gitignored).
- **Commit blockers:** `.claude/privacy.json` blocks personal data and `.claude/guardrails.json` blocks
  secrets before Claude commits. The hooks read `.claude/privacy.json` from the folder the Claude session
  started in. This repo's copy names no denylist, so a session started here runs the built-in checks only; to
  add a denylist, start the session from a folder whose `privacy.json` names one
  ([privacy plugin docs](https://github.com/benweese/claude-plugins/blob/main/plugins/privacy/README.md)).
  For commits made outside Claude, run `install-privacy-git-hook` once, and again after each privacy plugin
  update.
- **`.claude/board.json` is local only** (gitignored): it's the maintainer's task-board config.
- Accessibility rules: WCAG 2.2 AA plus
  [home-budget's docs/accessibility.md](https://github.com/benweese/home-budget/blob/main/docs/accessibility.md).

## License

[MIT](LICENSE)
