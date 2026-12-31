# home-budget-e2e

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/benweese/home-budget-e2e/badge)](https://scorecard.dev/viewer/?uri=github.com/benweese/home-budget-e2e)

Playwright end-to-end and accessibility tests for [home-budget](https://github.com/benweese/home-budget) (iPhone, iPad, desktop).

## Run the tests

Needs Node 24 and a built [home-budget](https://github.com/benweese/home-budget) checkout next to this repo
(`npm ci && npm run app:build` there). Playwright starts its `wrangler dev` itself; nothing touches production.

```sh
npm ci
npm test                          # every project (needs WebKit as well as Chromium)
npm test -- --project=desktop --project=phone --project=api   # Chromium only, what every CI run does
npm test -- --project=desktop tests/spend.spec.ts            # one file
npm run test:unit                 # the unit tests of the spend answer summary (node --test, no browser)
npm run test:docker               # the whole suite in the official Playwright image (for Linux distros WebKit doesn't support)
APP_DIR=/path/to/home-budget npm test   # APP_PORT (8787) and API_PORT (8790) change the ports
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

| Project   | Device                           | Covers                                                      |
| --------- | -------------------------------- | ----------------------------------------------------------- |
| `desktop` | Chromium, 1280×800               | demo tests, axe, forced colours, 3-column layout, Bank      |
| `phone`   | iPhone 16 Pro screen in Chromium | demo tests at 402px, the desktop-only card, 1-column layout |
| `api`     | Chromium, 1280×800               | the real API (above)                                        |
| `iphone`  | iPhone 16 Pro (WebKit)           | demo tests, Increase Contrast, 310% text, 1-column layout   |
| `ipad`    | iPad Pro 11 (WebKit)             | demo tests, 2-column layout                                 |

| Spec                         | Covers                                                                  |
| ---------------------------- | ----------------------------------------------------------------------- |
| `a11y.spec.ts`               | axe on every page, state and `/gallery` part                            |
| `account-page.spec.ts`       | the flat sidebar, its foot link and the Account page, by person         |
| `ask-bob-dock.spec.ts`       | the Ask Bob box on Spend, Dashboard, Ledger and Envelopes               |
| `ask-bob-week.spec.ts`       | Ask Bob: the week ahead                                                 |
| `avatar-picker.spec.ts`      | colour, icon or own picture on the Account page                         |
| `backup-fund.spec.ts`        | the backup fund's progress, the Large deposit flag, the savings reason  |
| `bill-calendar.spec.ts`      | a month of bills and money in, month to month                           |
| `bob-read.spec.ts`           | Ask Bob with no AI: insights, flags, private-name masking               |
| `breakdown.spec.ts`          | Spending breakdown and its PDF                                          |
| `christmas.spec.ts`          | the gift list, buyer budgets, closing a year                            |
| `christmas-buyers.spec.ts`   | adding, renaming, removing and restoring buyers                         |
| `christmas-extras.spec.ts`   | the card list and December plans                                        |
| `christmas-tags.spec.ts`     | the Fund buyer's name and tagged spending                               |
| `college.spec.ts`            | the College page                                                        |
| `dashboard.spec.ts`          | verdict, tiles, balance chart, Add a charge, the member's view          |
| `dashboard-edit.spec.ts`     | hiding cards, columns by width, months shown                            |
| `dashboard-week.spec.ts`     | the This week card                                                      |
| `debts.spec.ts`              | the Debts page and payoff plan                                          |
| `debt-plan.spec.ts`          | the debt management plan and debt tags                                  |
| `flags.spec.ts`              | the To do card: flag answers, reminders, Undo, the Dashboard count      |
| `fund-goals.spec.ts`         | goals on funds                                                          |
| `help.spec.ts`               | Help, Emergency, the Text link                                          |
| `household-setup.spec.ts`    | the first-run setup wizard                                              |
| `hubs.spec.ts`               | the Bills and dates, Goals and Reports pages                            |
| `layout.spec.ts`             | columns per device                                                      |
| `ledger.spec.ts`             | the Lynx Ledger's days, folding, Danger zone, Add                       |
| `ledger-a11y.spec.ts`        | axe on the Ledger's states, no sideways scroll                          |
| `ledger-bill-amount.spec.ts` | "update the recurring amount from now on?"                              |
| `ledger-edit.spec.ts`        | edit, status, Remove and Undo, locked and private lines                 |
| `ledger-envelopes.spec.ts`   | the envelope strip on the Ledger                                        |
| `ledger-occurrence.spec.ts`  | change or skip one planned date                                         |
| `ledger-place.spec.ts`       | move a line to a day and place: the form and dragging                   |
| `line-note.spec.ts`          | a person's note on a line                                               |
| `login.spec.ts`              | the demo login, avatars, what each role is offered                      |
| `look-later.spec.ts`         | the "Look at this later" mark                                           |
| `menu-new.spec.ts`           | the login button and the menu panel; the retired avatar menu (left out) |
| `merchant-cleanup.spec.ts`   | the Merchant cleanup wizard                                             |
| `monthly-recap.spec.ts`      | Monthly recap                                                           |
| `plan-a-borrow.spec.ts`      | borrowing from the mortgage pot                                         |
| `planned-costs.spec.ts`      | needs and wants                                                         |
| `price-went-up.spec.ts`      | "The price went up" flag                                                |
| `probably-ended.spec.ts`     | "Probably ended?" flag                                                  |
| `reader-settings.spec.ts`    | Increase Contrast and 310% text                                         |
| `receipts.spec.ts`           | reading, checking and saving receipts                                   |
| `receipt-gifts.spec.ts`      | marking gifts bought from a receipt                                     |
| `recent-and-moves.spec.ts`   | Recently added, Undo, Move money                                        |
| `reconcile.spec.ts`          | Bank (wide screen)                                                      |
| `reconcile-undo.spec.ts`     | undoing the last reconcile                                              |
| `reminders.spec.ts`          | free-form reminders                                                     |
| `report-problem.spec.ts`     | Report a problem and its states                                         |
| `retirement.spec.ts`         | the Retirement page                                                     |
| `rule-offer.spec.ts`         | "always put it there?" after an envelope change                         |
| `sale-events.spec.ts`        | sale budgets on Envelopes                                               |
| `smoke.spec.ts`              | the app loads, skip link, unknown path, gallery                         |
| `spend.spec.ts`              | Can I spend this?: Check, Add it, field errors, another day             |
| `spend-boundaries.spec.ts`   | its edges: the cushion, the lock window, the pot                        |
| `spend-tax.spec.ts`          | its sales tax                                                           |
| `subscription-audit.spec.ts` | Ask Bob on subscriptions, price rises                                   |
| `tab-bar.spec.ts`            | the phone's bottom tab bar                                              |
| `tag-chips.spec.ts`          | tag chips and the Tag totals card                                       |
| `taxes.spec.ts`              | the Taxes page (wide screen)                                            |
| `year-review.spec.ts`        | Year in review                                                          |
| `zoom-contrast.spec.ts`      | zoom and Increase Contrast, the 7:1 palette                             |
| `api/household.spec.ts`      | the main flows through the real API, with reloads                       |

Go to pages through `tests/support/menu.ts` (`openMenu`, `openPage`, `openReport`, `openAdminPage`, `switchTo`,
`expectSignedInAs`), not by writing the menu's words in a spec. It works with the wide sidebar and with the panel a
narrow screen opens from "Menu" (in the header or the phone's tab bar).

Tests run against home-budget's `main`, with two exceptions. The avatar menu's own tests (`@avatar-menu`, #0143 to
#0145): the app replaced that menu with the Account page, so `playwright.config.ts` leaves them out unless
`AccountMenu.tsx` is there (`AVATAR_MENU=1|0` overrides). The bank digits, plan pulls and agency dates tests
(`@bank-and-pulls`, #5327 to #5334) are left out unless the app has `pages/debts/plan-form.ts`
(`BANK_AND_PULLS=1|0` overrides); drop that switch once home-budget's `main` has it.

Tests are numbered (`#0001`) and tagged (`@smoke`, `@a11y`, `@layout`, `@spend`, `@ledger`, …), so `--grep @ledger`
picks a group. `@iphone-only` / `@desktop-only` pick the project: `phone` and `iphone` run the first, `desktop` the
second. `@chromium-only` leaves a slow check Chromium already covers out of WebKit (`iphone`, `ipad`).
Accessibility scans use
[playwright-test-commons](https://github.com/benweese/playwright-test-commons)' `expectNoA11yViolations`. Every run
prints the home-budget commit it tested.

## Spend answers: blockers and warnings

A wrong answer on Can I spend this? is not always equally bad, so the spend tests sort it:

- **`@blocker`, a wrong Yes:** the page says Yes where the right answer is No or Ask the admin. The test fails, and so does CI.
- **`@warning`, a wrong Ask or No where Yes is right:** the test passes, the run stays green, and the answer is recorded as a
  `warning` annotation. The run summary (`$GITHUB_STEP_SUMMARY`, and the console locally) shows a table: the project, the
  test, and what the page said against what was expected. Each warning is also a `::warning` line on the run.
- **No and Ask mixed up** (No where Ask is right, or Ask where No is right) is a warning the same way: neither says Yes. A
  test that expects No or Ask is tagged `@blocker` (the worst it can be is a wrong Yes) and can still end in this warning;
  the summary lists it with the others.
- Any other wrong answer (Unknown, whatever the right answer is; "Over the envelope" where No or Ask is right; a heading that is
  no answer; no answer card at all) fails like any broken test.
- **Accessibility tests are never weighted.** Everything in `tests/a11y.spec.ts` (tagged `@a11y`) is a hard fail like every
  axe check: no `expectAnswer`, no `@warning` or `@blocker` on it, no demotion. Where an accessibility test needs a Yes on the
  page, it asserts it with a plain role locator. `expectAnswer` throws in an `@a11y` test and the summary leaves such tests out.

Specs check an answer with `expectAnswer(page, "yes" | "no" | "ask")` from `tests/support/answers.ts`, which sorts the
mismatch (`scripts/spend-answers.ts`, unit-tested in `scripts/spend-answers.test.ts`) and fails when the test lacks the
matching tag: a test that expects Yes carries `@warning`, any other `@blocker`. A warning ends the test early
(`if (!(await expectAnswer(page, "yes"))) return;`), because nothing after a wrong answer means anything (the reason under a
No or the plan under an Ask belongs to that answer); every other
assertion in the test still fails the run as usual. `scripts/spend-answers-reporter.ts` (in `playwright.config.ts`) writes the
summary and never changes a run's result. `npm test -- --grep @blocker` runs the blockers alone.

## CI

- **Here** (`.github/workflows/e2e.yml`): every pull request to main and every push to main runs a `lint` job (format,
  lint, types, unit tests) and, beside it, the Chromium projects (desktop, phone, api) against home-budget's `main`. A
  pull request that changes `tests/`, `playwright.config.ts`, the package files or that workflow (and "Run workflow")
  also runs WebKit (iphone, ipad). A WebKit failure fails the required `e2e` check like a Chromium one. **Every** pull
  request also runs the spend tests (`--project=iphone --grep @spend`) in WebKit, a blocking step, since the household
  uses the page on an iPhone; when the full WebKit run happens too, those tests run twice (a few seconds). Chromium and
  WebKit are cached under one key; only pushes to main and manual runs write the cache. There is no nightly run: code
  only changes in pull requests, and home-budget's own pull requests run this suite against their own code.
- **Sharding** (both repos' workflows): Chromium runs the whole-gallery accessibility scans (titles with "on /gallery",
  most of the test time) in three jobs and every other test in two; iPhone and iPad are two jobs each. To run one
  job's tests locally: `npm test -- --project=desktop --project=phone --project=api --grep "on /gallery" --shard=1/3`
  (the other group is `--grep-invert` with `--shard=1/2`). Every job in a run gets the same commit of the other repo.
- **In home-budget** (`.github/workflows/e2e.yml`): every pull request there runs the same Chromium projects
  against its own code, with this repo's `main` as the tests, plus WebKit when the pull request changes the web app,
  the Worker or what they are built from (`apps/web`, `apps/worker`, `packages`, the package and TypeScript config
  files). A WebKit failure fails its `e2e` check.

Secret scanning on commit: `npm install` / `npm ci` points Git at `.githooks/`, whose pre-commit hook runs
gitleaks on the staged changes, then the privacy plugin's hook if installed. A finding blocks the commit;
never use `--no-verify`. Install gitleaks with `sudo dnf install gitleaks` (Fedora), `brew install gitleaks`
(macOS) or a release binary (https://github.com/gitleaks/gitleaks/releases). The hook pins 8.30.1, the
same version as CI's image (another version still scans, with a warning). `core.hooksPath` applies to every branch: on a branch made before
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
