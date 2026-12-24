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
  ipad (WebKit: all of it only in pull requests that change the tests or the web app, and by hand; `iphone` runs the `@spend` tests in every pull request); `webServer` starts home-budget's `wrangler dev` from `APP_DIR` (default
  `../home-budget`, built first) for the demo tests. Device-only tests use the `@iphone-only` / `@desktop-only` tags
  (no `test.skip`; `phone` and `iphone` take the first, `desktop` the second; `@chromium-only` leaves a slow test out of `iphone` and `ipad`). Number new tests after the highest `#NNNN`.
- Spend answers (README "Spend answers: blockers and warnings"): check "Can I spend this?" with `expectAnswer` from
  `tests/support/answers.ts`, never a bare heading assertion. A wrong Yes is a `@blocker` (fails CI); a wrong Ask or No where
  Yes is right, or No and Ask mixed up, is a warning (passes, listed in the run summary). A test that expects Yes carries
  `@warning`, any other `@blocker` (it can still warn on a No/Ask mix-up); the helper fails without the tag. Accessibility
  tests (`@a11y`, `a11y.spec.ts`) are never weighted: no `expectAnswer`, no spend tag, every axe check a hard fail; assert a
  Yes there with a plain role locator. The pure rules and the summary are in `scripts/spend-answers.ts` (`npm run test:unit`).
- Page menu and demo login: use `tests/support/menu.ts` (`openMenu`, `switchTo`, `expectSignedInAs`), never the header's words,
  so a spec passes against the old header and the new one. `@new-menu` tests (`menu-new.spec.ts`) need the new header
  and are left out by `playwright.config.ts` (only it; `NEW_MENU=1|0` overrides) until home-budget has it on `main`.
  `@sidebar` tests (the grouped left sidebar and its phone panel) and `@no-sidebar` ones (the menu bar and hamburger it replaces) are decided
  the same way from the app's `Sidebar.tsx` (`SIDEBAR=1|0`); `openMenu` opens the panel and unfolds the groups, so use it, never the Menu words.
  `@tab-bar` tests (`tab-bar.spec.ts`: the phone's bottom bar of five icon-only tabs: Can I spend this?, The Lynx Ledger, Goals (Savings plans before the hubs), Ask Bob, then the Menu) are decided the same way from the app's
  `TabBar.tsx` (`TAB_BAR=1|0`); `menuButton` finds the Menu in the header or the bar, so never write the header's Menu button by hand, and scope a page link
  to `switchPageNav` or `tabBar` (a phone has a link named Savings plans in the bar and in the open panel; Envelopes is only in the panel).
- `@hubs` tests (`hubs.spec.ts`: the Bills and dates, Goals and Reports pages) are decided from the app's `pages/hub/HubPage.tsx` (`HUBS=1|0`). To open a page that lives in a hub, use `openPage` or `openReport` from `tests/support/menu.ts`, which work with both apps; `HUBS` there says which one it is.
- Lynx Ledger tests (`ledger*.spec.ts`, helpers in `tests/support/ledger.ts`) are tagged `@ledger`; they always run.
  A wide screen shows five days, so name a transaction with its amount (`entry(page, name, amount)`); `showDay` works on both layouts.
- Demo tests (`tests/*.spec.ts`) use the mock data: `?as=admin|member`, `?mock=…` (home-budget `apps/web/CLAUDE.md`),
  helpers in `tests/support/people.ts`. API tests (`tests/api/`) start their own local Worker and fresh local D1 from
  the spec (`tests/support/local-api.ts`): local only, never `--remote`, no Cloudflare credentials passed on. They run
  in order on one database, so keep them in one serial file.
- CI (pull requests, pushes) runs Chromium only (`--project=desktop --project=phone --project=api`) with the browser
  download cached; the cache is saved only by pushes to main and manual runs. WebKit runs in a pull request that changes
  `tests/`, the Playwright config or the package files here, or the web app in home-budget, and by hand, and its iPhone project
  runs the `@spend` tests in every pull request; there is no
  nightly run. Keep it lean.
- WebKit isn't supported on every Linux distro: use `npm run test:docker` (image pinned in
  `.github/docker/playwright`, must match `@playwright/test`).
- Before every PR: `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test` (or test:docker).

## Workflow

- PR titles are Conventional Commits; CI green before merge; squash merge only.
- Claude plugins (benweese marketplace): qa (test-file hook + auto review on, `.claude/qa.json`), docs,
  workflow, accessibility, privacy, guardrails — see README.
- `.claude/board.json` and `.claude/qa/` (saved requirements) are local only (gitignored); never commit them.
- A privacy or secret block on commit is a real finding: fix the line, never bypass it.
