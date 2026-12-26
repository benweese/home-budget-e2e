# home-budget-e2e

Public (audit passed 2026-11-27; secret scanning + push protection on; code scanning on via CodeQL).
Playwright end-to-end and accessibility tests for [home-budget](https://github.com/benweese/home-budget)
(iPhone, iPad, desktop). Read README.md first.

## Rules

- **Public code, no personal data:** no real amounts, names, account or card numbers, emails, addresses or
  production domains in tests, fixtures, snapshots, docs or commits. Test data is fictional.
- **No real names, ever.** The app's name is "Budget Bob" (the brand, not a person's name); title and name checks expect exactly that.
- **No references to private trackers** in commits, PRs or code (no issue numbers from elsewhere).
  Branches: `<type>/<short-slug>`. Issues are off here; plan issues live in the private tracker, never referenced here.
- Tests run against home-budget's local `wrangler dev` (later the demo), **never production**.
- Locators: role / label first; `data-testid` only where a role or label is ambiguous.
- Accessibility target: WCAG 2.2 AA plus home-budget's docs/accessibility.md. Reports say "no automated
  violations found", never "accessible".

## Tests

- `playwright.config.ts`: projects desktop and phone (both Chromium), api (Chromium, the real Worker) and iphone /
  ipad (WebKit). `webServer` starts home-budget's `wrangler dev` from `APP_DIR` (default `../home-budget`, built first)
  for the demo tests. Device-only tests use the `@iphone-only` / `@desktop-only` tags (no `test.skip`; `phone` and
  `iphone` take the first, `desktop` the second; `@chromium-only` leaves a slow test out of `iphone` and `ipad`). Number
  new tests after the highest `#NNNN`.
- Spend answers (README "Spend answers: blockers and warnings"): check "Can I spend this?" with `expectAnswer` from
  `tests/support/answers.ts`, never a bare heading assertion. A wrong Yes is a `@blocker` (fails CI); a wrong Ask or No where
  Yes is right, or No and Ask mixed up, is a warning (passes, listed in the run summary). A test that expects Yes carries
  `@warning`, any other `@blocker` (it can still warn on a No/Ask mix-up); the helper fails without the tag. Accessibility
  tests (`@a11y`, `a11y.spec.ts`) are never weighted: no `expectAnswer`, no spend tag, every axe check a hard fail; assert a
  Yes there with a plain role locator. The pure rules and the summary are in `scripts/spend-answers.ts` (`npm run test:unit`).
- Getting around: use `tests/support/menu.ts` (`openMenu`, `openPage`, `openReport`, `openAdminPage`, `switchTo`,
  `expectSignedInAs`), never the menu's or header's words in a spec. `openMenu` works with the wide sidebar and with the
  panel a narrow screen opens from "Menu" (header or bottom tab bar; `menuButton` finds it). Scope a page link to
  `switchPageNav` or `tabBar`, since a phone can show one name in both.
- Tests target home-budget's `main`: no switches for older apps. The one exception is `@avatar-menu` (#0143 to #0145,
  a menu the app has replaced), left out by `playwright.config.ts` unless `AccountMenu.tsx` exists (`AVATAR_MENU=1|0`).
- Lynx Ledger tests (`ledger*.spec.ts`, helpers in `tests/support/ledger.ts`) are tagged `@ledger`.
  A wide screen shows five days, so name a transaction with its amount (`entry(page, name, amount)`); `showDay` works on both layouts.
- Demo tests (`tests/*.spec.ts`) use the mock data: `?as=admin|member`, `?mock=…` (home-budget `apps/web/CLAUDE.md`),
  helpers in `tests/support/people.ts`. API tests (`tests/api/`) start their own local Worker and fresh local D1 from
  the spec (`tests/support/local-api.ts`): local only, never `--remote`, no Cloudflare credentials passed on. They run
  in order on one database, so keep them in one serial file.
- CI (pull requests, pushes) runs Chromium (`--project=desktop --project=phone --project=api`) with the browser download
  cached; only pushes to main and manual runs save the cache. All of WebKit runs by hand and in a pull request that
  changes `tests/`, the Playwright config, the package files or `e2e.yml` here, or the web app, Worker or packages in
  home-budget. Every pull request here also runs the `@spend` tests on `iphone`. No nightly run. Keep it lean.
- WebKit isn't supported on every Linux distro: use `npm run test:docker` (image pinned in
  `.github/docker/playwright`, must match `@playwright/test`).
- Before every PR: `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test` (or test:docker).

## Workflow

- PR titles are Conventional Commits; CI green before merge; squash merge only.
- Claude plugins (benweese marketplace): qa (test-file hook + auto review on, `.claude/qa.json`), docs,
  workflow, accessibility, privacy, guardrails — see README.
- `.claude/board.json` and `.claude/qa/` (saved requirements) are local only (gitignored); never commit them.
- A privacy or secret block on commit is a real finding: fix the line, never bypass it.
