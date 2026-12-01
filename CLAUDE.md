# home-budget-e2e

Public (audit passed 2026-11-27; secret scanning + push protection on; code scanning on via CodeQL).
Playwright end-to-end and accessibility tests for [home-budget](https://github.com/benweese/home-budget)
(iPhone, iPad, desktop). Read README.md first.

## Rules

- **Public code, no personal data:** no real amounts, names, account or card numbers, emails, addresses or
  production domains in tests, fixtures, snapshots, docs or commits. Test data is fictional.
- **One exception:** the app's name "Budget Ben" (the owner's first name, chosen as the brand) may appear in
  tests and snapshots, e.g. checking the page title. No other real names, ever.
- **No references to private trackers** in commits, PRs or code (no issue numbers from elsewhere).
  Branches use this repo's own issue numbers.
- Tests run against home-budget's local `wrangler dev` (later the demo), **never production**.
- Locators: role / label first; `data-testid` only where a role or label is ambiguous.
- Accessibility target: WCAG 2.2 AA plus home-budget's docs/accessibility.md. Reports say "no automated
  violations found", never "accessible".

## Tests

- `playwright.config.ts`: projects iphone / ipad (WebKit) and desktop (Chromium); `webServer` starts home-budget's
  `wrangler dev` from `APP_DIR` (default `../home-budget`, built first). Device-only tests use the
  `@iphone-only` / `@desktop-only` tags (no `test.skip`). Number new tests after the highest `#NNNN`.
- `@partner`, `@dashboard`, `@reconcile` and `@roles` tests (`partner-*`, `dashboard-*`, `reconcile-*`, `roles-*`, `screens-*` specs) are
  local-only until the API-backed Undo / Recently added / Move money / Reconcile stack is merged: `E2E_LOCAL_WORKER=1` adds the
  `partner-*` projects, on the app built with `npm run app:build:local`; they start their own local Workers (`tests/support/`):
  `test` / `testDemo` read only, `testWrites` / `testDemoWrites` get a fresh Worker and database per test (the Demo ones add the app's
  Reconcile demo rows). Pin `now` in every test. Reconcile is desktop-only: tag its page tests `@desktop-only`, its phone card `@iphone-only`.
- WebKit isn't supported on every Linux distro: use `npm run test:docker` (image pinned in
  `.github/docker/playwright`, must match `@playwright/test`).
- Before every PR: `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test` (or test:docker).

## Workflow

- PR titles are Conventional Commits; CI green before merge; squash merge only.
- Claude plugins (benweese marketplace): qa (test-file hook + auto review on, `.claude/qa.json`), docs,
  workflow, accessibility, privacy, guardrails — see README.
- `.claude/board.json` and `.claude/qa/` (saved requirements) are local only (gitignored); never commit them.
- A privacy or secret block on commit is a real finding: fix the line, never bypass it.
