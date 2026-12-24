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
npm run test:unit                 # the unit tests of the spend answer summary (node --test, no browser)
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

| Project   | Device                           | Covers                                                      |
| --------- | -------------------------------- | ----------------------------------------------------------- |
| `desktop` | Chromium, 1280×800               | demo tests, axe, forced colours, 3-column layout, Reconcile |
| `phone`   | iPhone 16 Pro screen in Chromium | demo tests at 402px, the desktop-only card, 1-column layout |
| `api`     | Chromium, 1280×800               | the real API (above)                                        |
| `iphone`  | iPhone 16 Pro (WebKit)           | demo tests, Increase Contrast, 310% text, 1-column layout   |
| `ipad`    | iPad Pro 11 (WebKit)             | demo tests, 2-column layout                                 |

| File                       | Flows                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `login.spec.ts`            | Logging in as Gomez / Morticia, avatars, who is in, the page menu by role                                                                                                                                                                                                                                                                                                                                                                                                          |
| `menu-new.spec.ts`         | `@new-menu`: the page menu, Escape and focus, the single login button; `@sidebar`: the grouped sidebar and its panel                                                                                                                                                                                                                                                                                                                                                               |
| `report-problem.spec.ts`   | `@report-problem`: the Account page's Report a problem row and page, its states (sent, blank, refused, limit, failed, not set up)                                                                                                                                                                                                                                                                                                                                                  |
| `ask-bob-dock.spec.ts`     | `@ask-bob-dock`: the Ask Bob box at the top of Spend, Dashboard, Ledger and Envelopes (asking, Close, keyboard path, focus, 320px, axe)                                                                                                                                                                                                                                                                                                                                            |
| `tab-bar.spec.ts`          | `@tab-bar`: the phone's bottom bar (Goals a tab, Envelopes in the Menu; names, mark, targets, no sideways scroll)                                                                                                                                                                                                                                                                                                                                                                  |
| `hubs.spec.ts`             | `@hubs`: the Bills and dates, Goals and Reports pages, the current section mark, no automated violations                                                                                                                                                                                                                                                                                                                                                                           |
| `ledger.spec.ts`           | `@ledger`: the Lynx Ledger's days (one on a phone, five wide), folding, Danger zone, Add                                                                                                                                                                                                                                                                                                                                                                                           |
| `ledger-edit.spec.ts`      | `@ledger`: edit, status by hand, Remove and Undo, locked lines (admin unlock), Private                                                                                                                                                                                                                                                                                                                                                                                             |
| `ledger-envelopes.spec.ts` | `@ledger`: the envelope strip's phone fold and its Open total                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `ledger-place.spec.ts`     | `@ledger-place`: Move to a day form (day, place, Undo, keys, 44px at 320px and 300%), the handle dragged to a line or a day (wide only)                                                                                                                                                                                                                                                                                                                                            |
| `ledger-a11y.spec.ts`      | `@ledger`: axe on the ledger's states, no sideways scroll at 390px and 310% text                                                                                                                                                                                                                                                                                                                                                                                                   |
| `spend.spec.ts`            | Partner's page: Check, Add it, the field errors, Pick a day, Needs a note, old numbers                                                                                                                                                                                                                                                                                                                                                                                             |
| `spend-tax.spec.ts`        | `@sales-tax`: the price, sales tax and total lines, No sales tax on this, another place, Add it with the tax                                                                                                                                                                                                                                                                                                                                                                       |
| `spend-boundaries.spec.ts` | the edges: exactly the cushion, a day inside the lock window, the pot covering the shortfall by one cent                                                                                                                                                                                                                                                                                                                                                                           |
| `flags.spec.ts`            | `@flags`: It's fine, Remind me in a week and Undo on the dashboard card and a Ledger line; the Dashboard link's flag count                                                                                                                                                                                                                                                                                                                                                         |
| `look-later.spec.ts`       | `@flags`, `@look-later`: the hand-set "Look at this later" mark in the Edit form; its flag in the card and under the line                                                                                                                                                                                                                                                                                                                                                          |
| `dashboard.spec.ts`        | the verdict, tiles, balance chart and its table, Add a charge, the member's view                                                                                                                                                                                                                                                                                                                                                                                                   |
| `dashboard-edit.spec.ts`   | `@dash-five`: Hide on every card, Hidden cards, five/three/one columns by width, the months Last few months shows                                                                                                                                                                                                                                                                                                                                                                  |
| `recent-and-moves.spec.ts` | Recently added, Undo (and who may), Move money and its refusals                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `bob-read.spec.ts`         | Ask Bob with no AI: "What are my insights?", "Any flags?", "Explain this flag" and the private-name masking                                                                                                                                                                                                                                                                                                                                                                        |
| `debts.spec.ts`            | `@debts`: the Debts page: the household's debts and totals, the payoff plan and the extra money a month, store deal reminders, the admin's add, change and Mark paid off, a Member's read-only view                                                                                                                                                                                                                                                                                |
| `debt-plan.spec.ts`        | `@debts`: the debt management plan (its payment, debts in it and outside it, set up, change and End plan asking first, the plan's box on a debt's form) and a debt's Ledger tag                                                                                                                                                                                                                                                                                                    |
| `college.spec.ts`          | `@college`: the College page: each kid's ranges and monthly saving, the school years with two in college at once, the assumptions, the admin's add, change and Remove, a Member's read-only view                                                                                                                                                                                                                                                                                   |
| `taxes.spec.ts`            | `@taxes`: the Taxes page (wide screens; a phone gets the desktop-only card): the year's forms and reminders, the status buttons, one form per kind with its box numbers, a refused Social Security shape, the worksheet (admin only) and its Copy buttons, the year's typed result (refund or owed), a childcare form with no provider tax ID warning, the admin's add, change, Remove and appointment, starting the next year, a Member's view (checklist and result, no numbers) |
| `retirement.spec.ts`       | `@retirement`: the Retirement page: the ranges, the sliders, the admin typing everything from nothing, a Member's read-only view, the yearly ask, axe                                                                                                                                                                                                                                                                                                                              |
| `help.spec.ts`             | Help and Emergency, the Text link and "If it breaks" card                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `reconcile.spec.ts`        | Reconcile: the lists, the buttons, Drop this? asking first, the phone card, "for the admin"                                                                                                                                                                                                                                                                                                                                                                                        |
| `api/household.spec.ts`    | the same flows through the real API, with reloads                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `a11y.spec.ts` and friends | axe on every page, forced colours, reader settings, layout                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `zoom-contrast.spec.ts`    | no sideways scroll at 402px, 320px, 200% and 300% zoom with Increase Contrast; `@contrast-7` is the 7:1 palette                                                                                                                                                                                                                                                                                                                                                                    |

The page menu and the demo login have two versions (the old "Switch page" menu with two "Log in as" buttons, and the
new one "Menu" with one "Logged in as" button). The specs go through `tests/support/menu.ts` (`openMenu`,
`switchTo`, `expectSignedInAs`), which works with both, so the order the two repos merge in does not matter. The tests
that only make sense with the new header are in `menu-new.spec.ts`, tagged `@new-menu`. `playwright.config.ts` is the one
place that leaves them out, and only for an app whose `SiteNav.tsx` still has the old `Switch page` summary (it prints
a warning when it does; any other app, or an unreadable file, runs them). `NEW_MENU=1` forces them on, `NEW_MENU=0` off.
The CI workflows have no flag for it: home-budget's own pull-request check runs this repo's `main` with its own
command, so the config has to decide. Once the new header is on home-budget's `main`, remove the tag, the override and
that check, and the old-header branches in `tests/support/menu.ts`.

The left sidebar (Daily, Manage and Bob groups that fold and are remembered per person; on a phone the same sidebar as a panel
the header's "Menu" button opens) is a third version. `openMenu`, `openAvatarMenu` and `expectApiSignedInAs` open the panel when
the app has one and unfold every group, so the specs that use them pass against all three. Its own tests are tagged `@sidebar`
(`menu-new.spec.ts`, #0182 and up) and the menu-bar and hamburger tests it replaces are tagged `@no-sidebar`;
`playwright.config.ts` decides from whether the app has `apps/web/src/components/Sidebar.tsx` (`SIDEBAR=1|0` overrides). Once the
sidebar is on home-budget's `main`, remove the `@sidebar` tag and delete the `@no-sidebar` tests and the old-header branches.

The phone's bottom tab bar (below the sidebar's width the header has no Menu button; five icon-only tabs: Can I spend this?, The Lynx Ledger, Goals, Ask Bob, Menu,
sit in a `Pages` navigation fixed to the bottom) is a fourth version. `menuButton` finds the Menu in the banner or the bar, so the
helpers pass against both. Its tests are tagged `@tab-bar` (`tab-bar.spec.ts`, #0274 and up); `playwright.config.ts` decides from
whether the app has `apps/web/src/components/TabBar.tsx` (`TAB_BAR=1|0` overrides). Once the bar is on home-budget's `main`,
remove the tag and the override.

The tests tagged `@unlock` (the admin's "Unlock this line" and fix of a locked line's envelope and note, and the member's
"Only Gomez can unlock it.") are left out by `playwright.config.ts` for an app whose `EditTransaction.tsx` has no unlock step
(`UNLOCK=1|0` overrides). Remove the tag and that check once home-budget's `main` has it.

The tests tagged `@bill-calendar` (`bill-calendar.spec.ts` and the Bill calendar check in `a11y.spec.ts`: the month's bills, money in and
lowest day, Next and Previous, the 90-day forecast limit, 44px buttons, 320px at 300% text) are left out by `playwright.config.ts` for an
app without `apps/web/src/pages/bill-calendar/BillCalendarPage.tsx` (`BILL_CALENDAR=1|0` overrides). Remove the tag and that check once
home-budget's `main` has the page.

The tests tagged `@planned-costs` (`planned-costs.spec.ts` and the Planned costs check in `a11y.spec.ts`: needs and wants listed apart with their
counts, a need's forecast line, each want's answer, who may change or remove a row, the add and change forms with their mistakes, Remove asking
first) are left out by `playwright.config.ts` for an app without `apps/web/src/pages/planned/PlannedPage.tsx` (`PLANNED_COSTS=1|0` overrides).
Remove the tag and that check once home-budget's `main` has the page.

The tests tagged `@christmas` (`christmas.spec.ts` and the Christmas check in `a11y.spec.ts`: the page in the menu for both people, days till
Christmas and gifts bought, the budget cards and an over-budget buyer, the add form with its mistakes, marking a gift bought, Remove asking
first, a Member's view with no Close the year, the admin closing a year and the read-only year) are left out by `playwright.config.ts` for an
app without `apps/web/src/pages/christmas/ChristmasPage.tsx` (`CHRISTMAS=1|0` overrides). Remove the tag and that check once home-budget's
`main` has the page.

The Christmas tests also cover the dashboard, links, people and Shop and wrap. Those tagged `@christmas-extras` too (`christmas-extras.spec.ts`
and one check in `a11y.spec.ts`: the card list and December plans) also need `apps/web/src/pages/christmas/Extras.tsx`
(`CHRISTMAS_EXTRAS=1|0` overrides).

The tests tagged `@college` (`college.spec.ts` and the College checks in `a11y.spec.ts`) are left out by `playwright.config.ts` for an app
without `apps/web/src/pages/college/CollegePage.tsx` (`COLLEGE=1|0` overrides). Remove the tag and that check once home-budget's `main`
has the page.

The tests tagged `@christmas-tags` (`christmas-tags.spec.ts` and one check in `a11y.spec.ts`: the Fund buyer's name, and bought beside
tagged spending) also need `packages/core/src/christmas-tags.ts` (`CHRISTMAS_TAGS=1|0` overrides).

The tests tagged `@christmas-buyers` (`christmas-buyers.spec.ts` and the same check in `a11y.spec.ts`: the admin adds, renames, removes and
restores buyers, a Member reads the names) also need `apps/web/src/pages/christmas/Buyers.tsx` (`CHRISTMAS_BUYERS=1|0` overrides).

The tests tagged `@sales-tax` (`spend-tax.spec.ts`: Can I spend this? adds the default place's rate, shows Price, Sales tax and
Total, "No sales tax on this" takes it off, "Where are you buying this?" picks another place) are left out by `playwright.config.ts`
for an app without `packages/core/src/sales-tax.ts` (`SALES_TAX=1|0` overrides). The specs that read exact Can I spend this? totals
open the demo with `?tax=off` (`NO_TAX` in `tests/support/people.ts`: a household whose rate is 0; an app without the tax ignores
the parameter), so they pass against both. Remove the tag and that check once home-budget's `main` has the sales tax.

The tests tagged `@flag-actions` (`flags.spec.ts`: the two answers on a warning flag, "It's fine" and "Remind me in a week", their
Undo lines, and the count of open flags on the sidebar's Dashboard link) are left out by `playwright.config.ts` for an app whose
`FlagsCard.tsx` lacks the words "Remind me in a week" (`FLAG_ACTIONS=1|0` overrides); the one tagged `@no-flag-actions` checks the old
single Dismiss button instead. `pageLink` in `tests/support/menu.ts` finds a menu link with or without that count. Remove both tags and
the old check once home-budget's `main` has the two answers.

The tests tagged `@look-later` (`look-later.spec.ts`: marking a Ledger line "to look at later" in its Edit form, taking the mark off,
and the flag it raises in the Flags card and under the line, for both people) are left out by `playwright.config.ts` for an app that
has no `apps/web/src/pages/flags/LookLater.tsx` (`LOOK_LATER=1|0` overrides). The helpers are in `tests/support/flags.ts`. Remove
the tag and the check once home-budget's `main` has the mark.

The Lynx Ledger tests (`ledger*.spec.ts`) are tagged `@ledger`, so `--grep @ledger` picks them out. They run against every app now
that the Ledger is on home-budget's `main`.

The tests tagged `@ledger-place` (`ledger-place.spec.ts`, and one check in `ledger-a11y.spec.ts`: the Ledger's Move to a day form and the handle that
drags a line to a day and a place) are left out by `playwright.config.ts` for an app without `PlaceForm.tsx` in the Ledger's folder
(`LEDGER_PLACE=1|0` overrides). The drag tests are `@desktop-only`; a phone shows one day and uses the form. Remove the tag and that
check once home-budget's `main` has the form.

The tests tagged `@money-rule` (money out with a real minus and in red, money in with no sign, an over envelope reading "left", no
"Open the dashboard" or "Back to ..." links in the pages) replace the ones tagged `@no-money-rule`. `playwright.config.ts` picks
one set from whether the app's `packages/core/src/format.ts` has `signedMoney` (`MONEY_RULE=1|0` overrides) and passes the answer
to `tests/support/money.ts`, which writes amounts the way that page does. Remove the tags, the check and the old branch once the
money rule is on home-budget's `main`.

Tests are numbered (`#0001`) and tagged (`@smoke`, `@a11y`, `@layout`, `@spend`…; `@iphone-only` / `@desktop-only`
pick the project: `phone` and `iphone` run the first, `desktop` the second; `@chromium-only` leaves a test out of WebKit
(`iphone`, `ipad`), for slow checks Chromium already covers, like the /gallery axe scan; don't combine it with `@iphone-only`, which no project would run). Accessibility scans use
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

- **Here** (`.github/workflows/e2e.yml`): every pull request to main and every push to main runs lint, then the
  Chromium-only projects (desktop, phone, api) against home-budget's `main`. A pull request that changes `tests/`,
  `playwright.config.ts` or the package files (and "Run workflow") also runs WebKit (iphone, ipad), in jobs beside the
  Chromium ones. A WebKit failure fails the required `e2e` check like a Chromium one. **Every** pull request also
  runs the spend tests (`--project=iphone --grep @spend`) in WebKit, a blocking step, since the household uses the page on
  an iPhone; when the full WebKit run happens too, those tests simply run twice (a few seconds). The lint job runs the unit tests. Chromium and WebKit
  are cached under one key; only pushes to main and manual runs write the cache. There is no nightly run: code only
  changes in pull requests, and home-budget's own pull requests run this suite against their own code.
- **Sharding** (both repos' workflows): Chromium runs the whole-gallery accessibility scans (titles with "on /gallery",
  most of the test time) in three jobs and every other test in two; iPhone and iPad are two jobs each. To run one
  job's tests locally: `npm test -- --project=desktop --project=phone --project=api --grep "on /gallery" --shard=1/3`
  (the other group is `--grep-invert` with `--shard=1/2`). Every job in a run gets the same commit of the other repo.
- **In home-budget** (`.github/workflows/e2e.yml`): every pull request there runs the same Chromium projects
  against its own code, with this repo's `main` as the tests, plus WebKit when the pull request changes the web app
  or what it is built from (`apps/web`, `packages`, the package files). A WebKit failure fails its `e2e` check.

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
