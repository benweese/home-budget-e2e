# home-budget-e2e

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/benweese/home-budget-e2e/badge)](https://scorecard.dev/viewer/?uri=github.com/benweese/home-budget-e2e)

Playwright end-to-end and accessibility tests for [home-budget](https://github.com/benweese/home-budget) (iPhone, iPad, desktop).

## Run the tests

Needs Node 24 and a built [home-budget](https://github.com/benweese/home-budget) checkout next to this repo
(`npm ci && npm run app:build` there). Playwright starts its `wrangler dev` itself; nothing touches production.

```sh
npm ci
npm test                 # all projects: iphone (WebKit), ipad (WebKit), desktop (Chromium)
npm test -- --project=desktop
npm run test:docker      # same suite in the official Playwright image (for Linux distros WebKit doesn't support)
APP_DIR=/path/to/home-budget npm test
```

| Project   | Device               | Covers                                                    |
| --------- | -------------------- | --------------------------------------------------------- |
| `iphone`  | iPhone 15 (WebKit)   | smoke, axe, Increase Contrast, 310% text, 1-column layout |
| `ipad`    | iPad Pro 11 (WebKit) | smoke, axe, 2-column layout                               |
| `desktop` | Chromium, 1280×800   | smoke, axe, forced colours, 3-column layout               |

Tests are numbered (`#0001`) and tagged (`@smoke`, `@a11y`, `@layout`, `@partner`, `@dashboard`, `@reconcile`, `@roles`; `@iphone-only` / `@desktop-only` pick
the project). Accessibility scans use [playwright-test-commons](https://github.com/benweese/playwright-test-commons)'
`expectNoA11yViolations`. Every run prints the home-budget commit it tested.

### Partner's page, dashboard and Reconcile tests: local only for now

`tests/partner-*`, `dashboard-*`, `reconcile-*`, `roles-*` and `screens-*.spec.ts` are **not** part of a plain `npm test` or
of the `e2e` workflow yet. They need two things the default run doesn't have:

- home-budget built for the local Worker: `npm run app:build:local` there (the API data source, the stub login and the
  pinned clock; that build exists only for local runs), on a checkout that has the API-backed Undo, Recently added,
  Move money and Reconcile (its pull requests and the stack under them) merged or checked out;
- `E2E_LOCAL_WORKER=1`, which adds the `partner-iphone`, `partner-ipad` and `partner-desktop` projects (named for the
  first of these specs; they run all of them).

```sh
(cd ../home-budget && npm ci && npm run app:build:local)
E2E_LOCAL_WORKER=1 npx playwright test --project=partner-desktop --project=partner-iphone
```

Once that stack is merged, the workflow gets a local-mode build step and these projects join the CI run.

| Specs                                                     | Covers                                                                                           |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `partner-*` (#0013-#0053)                                 | Partner's page: every answer, the pull offer, Add it, Log it anyway, Save note, moves, Undo, axe |
| `dashboard-*` (#0054-#0069)                               | Gomez's dashboard and what Morticia gets of it, the desktop menu, Add a charge                   |
| `reconcile-*` (#0070-#0091)                               | the Reconcile page, its buttons, the run filter, who may open it, the desktop-only card          |
| `roles-api.spec.ts`, `screens-a11y.spec.ts` (#0092-#0123) | who may call which route (asked of the Worker), axe and forced colours on the new screens        |

Reconcile is a desktop-only page: its tests are tagged `@desktop-only`, and the card a phone gets is `@iphone-only`.
The `partner-ipad` project leaves out every `@desktop-only` and `@iphone-only` test, so the Reconcile page, its card, the
menus and the forced-colours checks have **no iPad coverage** (an iPad in portrait is narrower than the Reconcile page
and gets the card, but nothing here tests that).

Each test pins its own "now" in the address (`?now=`) and signs in as Gomez (admin) or Morticia (member) with
`?login=`. The tests start their own `wrangler dev --local` Workers (never `--remote`) on their own copy of the seeded
database, built the first time a test needs it, in a temporary folder: one shared Worker per Playwright worker for
tests that only read, and a new one per test for tests that write (Add it, Undo, Move money, Save note). The
home-budget checkout is only read, except for a gitignored `.wrangler/seed.sql` that its seed script writes; the
temporary folders and Workers are removed when the tests end (or when the run is interrupted). The numbers in the
assertions (envelope amounts, the Thursday, who added what) are the app's own Addams seed: when that seed changes,
these tests change with it. The extra Venmo rows for "Needs a note" are in `tests/support/venmo-payments.sql`. The Reconcile and dashboard tests use
a database that also has the app's local Reconcile demo rows (`npm run db:seed:demo:local` in the app) and 30 older runs
(`tests/support/reconcile-history.sql`, so the run list has a second page).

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
