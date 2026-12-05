# home-budget-e2e

Public (audit passed 2026-11-27; secret scanning + push protection on; code scanning on via CodeQL).
Playwright end-to-end and accessibility tests for [home-budget](https://github.com/benweese/home-budget)
(iPhone, iPad, desktop). Read README.md first.

## Rules

- **Public code, no personal data:** no real amounts, names, account or card numbers, emails, addresses or
  production domains in tests, fixtures, snapshots, docs or commits. Test data is fictional.
- **No real names, ever.** The app's name is "Budget Bob" (the brand, not a person's name). While the app's rename
  from "Budget Ben" ships, title and name checks accept either (`/Budget (Ben|Bob)/`); a follow-up tightens them to Bob.
- **No references to private trackers** in commits, PRs or code (no issue numbers from elsewhere).
  Branches use this repo's own issue numbers.
- Tests run against home-budget's local `wrangler dev` (later the demo), **never production**.
- Locators: role / label first; `data-testid` only where a role or label is ambiguous.
- Accessibility target: WCAG 2.2 AA plus home-budget's docs/accessibility.md. Reports say "no automated
  violations found", never "accessible".

## Tests

- `playwright.config.ts`: projects desktop and phone (both Chromium), api (Chromium, the real Worker) and iphone /
  ipad (WebKit, nightly only); `webServer` starts home-budget's `wrangler dev` from `APP_DIR` (default
  `../home-budget`, built first) for the demo tests. Device-only tests use the `@iphone-only` / `@desktop-only` tags
  (no `test.skip`; `phone` and `iphone` take the first, `desktop` the second). Number new tests after the highest `#NNNN`.
- Page menu and demo login: use `tests/support/menu.ts` (`openMenu`, `switchTo`, `expectSignedInAs`), never the header's words,
  so a spec passes against the old header and the new one. `@new-menu` tests (`menu-new.spec.ts`) need the new header
  and are left out by `playwright.config.ts` (only it; `NEW_MENU=1|0` overrides) until home-budget has it on `main`.
- Lynx Ledger tests (`ledger*.spec.ts`, helpers in `tests/support/ledger.ts`) are tagged `@ledger`; `ledger-envelopes.spec.ts` is
  also `@ledger-collapse`. `playwright.config.ts` leaves them out only for an app that positively lacks the page / the fold
  (`LEDGER=1|0`, `LEDGER_COLLAPSE=1|0` override; fails open). Remove both gates once the Ledger PRs are on home-budget's `main`.
  A wide screen shows five days, so name a transaction with its amount (`entry(page, name, amount)`); `showDay` works on both layouts.
- Demo tests (`tests/*.spec.ts`) use the mock data: `?as=admin|member`, `?mock=…` (home-budget `apps/web/CLAUDE.md`),
  helpers in `tests/support/people.ts`. API tests (`tests/api/`) start their own local Worker and fresh local D1 from
  the spec (`tests/support/local-api.ts`): local only, never `--remote`, no Cloudflare credentials passed on. They run
  in order on one database, so keep them in one serial file.
- CI (pull requests, pushes) runs Chromium only (`--project=desktop --project=phone --project=api`) with the browser
  download cached; the cache is saved only by runs on main, the nightly and manual runs. WebKit runs nightly. Keep it lean.
- WebKit isn't supported on every Linux distro: use `npm run test:docker` (image pinned in
  `.github/docker/playwright`, must match `@playwright/test`).
- Before every PR: `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test` (or test:docker).

## Workflow

- PR titles are Conventional Commits; CI green before merge; squash merge only.
- Claude plugins (benweese marketplace): qa (test-file hook + auto review on, `.claude/qa.json`), docs,
  workflow, accessibility, privacy, guardrails — see README.
- `.claude/board.json` and `.claude/qa/` (saved requirements) are local only (gitignored); never commit them.
- A privacy or secret block on commit is a real finding: fix the line, never bypass it.
