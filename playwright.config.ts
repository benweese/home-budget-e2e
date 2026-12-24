import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests for home-budget, run against its local `wrangler dev` (never production). APP_DIR points
 * at a home-budget checkout that has been built (`npm ci && npm run app:build`); default: ../home-budget.
 *
 * Two kinds of test, two servers:
 *  - tests/*.spec.ts run against the demo build (mock data, writes in memory; a page load starts over), served
 *    here by `webServer`. They can run in parallel.
 *  - tests/api/*.spec.ts run against the local-API build with a fresh local D1 and the stub login. That server
 *    starts itself from the spec (tests/support/local-api.ts), so a run of only the demo projects never builds it.
 *
 * CI (pull requests, pushes) runs the three Chromium projects: desktop, phone and api. WebKit (iphone, ipad)
 * runs in pull requests that change the tests or the web app, and by hand; the iphone project also runs the @spend tests
 * in every pull request. All of it stays on this machine; nothing touches production.
 */
const APP_DIR = path.resolve(process.env.APP_DIR ?? "../home-budget");
const PORT = Number(process.env.APP_PORT ?? 8787);
const baseURL = `http://127.0.0.1:${String(PORT)}`;
const API_PORT = Number(process.env.API_PORT ?? 8790);

const demoOnly = "**/api/**";

/**
 * Tests tagged @new-menu need home-budget's one-Menu header and single login button. Until that change is merged
 * they are left out of runs against an app that still has the old header. home-budget's own pull-request check runs
 * this repo's main with its own command, so this is the one place that decides (there is no flag in the workflows).
 * It fails open: only an app whose SiteNav.tsx positively has the old `Switch page` summary is excluded; anything
 * else (new header, an unreadable file, a refactor) runs them. NEW_MENU=1 forces them on, NEW_MENU=0 forces them off.
 * Delete all of this (and the tag) once home-budget has only the new header.
 */
function newMenuTestsOn(): boolean {
	if (process.env.NEW_MENU === "1") return true;
	if (process.env.NEW_MENU === "0") return false;
	let source: string;
	try {
		// APP_DIR is this machine's own setting, never test input.
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		source = readFileSync(path.join(APP_DIR, "apps/web/src/components/SiteNav.tsx"), "utf8");
	} catch {
		return true;
	}
	return !/<summary[^>]*>\s*Switch page\s*<\/summary>/.test(source);
}
const newMenuOff: RegExp[] = newMenuTestsOn() ? [] : [/@new-menu/];
if (newMenuOff.length > 0 && process.env.E2E_NEW_MENU_WARNED === undefined) {
	// Workers load this file again and inherit the environment: say it once.
	process.env.E2E_NEW_MENU_WARNED = "1";
	console.warn(
		"home-budget still has the old page menu: leaving out the @new-menu tests (NEW_MENU=1 runs them).",
	);
}

/**
 * Tests tagged @avatar-menu need home-budget's avatar menu (Account, Settings and Log out under the avatar) and its menu
 * bar with a Manage group; the one tagged @no-avatar-menu is the old one-Menu-button-at-every-width check they replace.
 * Decided from whether the app has `AccountMenu.tsx`; AVATAR_MENU=1|0 overrides. Delete both tags once the avatar menu
 * is on home-budget's main.
 */
function avatarMenuOn(): boolean {
	if (process.env.AVATAR_MENU === "1") return true;
	if (process.env.AVATAR_MENU === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/components/AccountMenu.tsx"));
}
const avatarOff: RegExp[] = avatarMenuOn() ? [/@no-avatar-menu/] : [/@avatar-menu/];

/**
 * Tests tagged @sidebar need home-budget's left sidebar (groups Daily / Manage / Bob that fold and remember, the avatar menu
 * at the bottom, and on a phone a "Menu" button that opens the same sidebar as a panel); the ones tagged @no-sidebar are the
 * menu-bar and one-Menu-button checks it replaces. Decided from whether the app has `Sidebar.tsx`; SIDEBAR=1|0 overrides.
 * Delete the tags (and keep the @sidebar tests) once the sidebar is on home-budget's main.
 */
function sidebarOn(): boolean {
	if (process.env.SIDEBAR === "1") return true;
	if (process.env.SIDEBAR === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/components/Sidebar.tsx"));
}
const sidebarOff: RegExp[] = sidebarOn() ? [/@no-sidebar/] : [/@sidebar/];

/**
 * Tests tagged @account-page need home-budget's flat sidebar and Account page: one flat list of six pages with no groups, no
 * Manage link in it, ONE plain link at its foot to the Account page, and the admin's editors, Settings, Help and Log out
 * listed on the Account page; the ones tagged @no-account-page are the grouped sidebar and avatar menu they replace (folding
 * groups, the Manage group in the sidebar, the avatar pop-up). Decided from whether the app has `SidebarFoot.tsx`;
 * ACCOUNT_PAGE=1|0 overrides. Delete the tags (and keep the @account-page tests) once the flat sidebar is on home-budget's main.
 */
function accountPageOn(): boolean {
	if (process.env.ACCOUNT_PAGE === "1") return true;
	if (process.env.ACCOUNT_PAGE === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/components/SidebarFoot.tsx"));
}
const accountPageOff: RegExp[] = accountPageOn() ? [/@no-account-page/] : [/@account-page/];

/**
 * Tests tagged @unlock need home-budget's admin changes to locked lines: "Unlock this line" and "Lock it again", the
 * admin's fix of a locked line's envelope and note with one Save, and the member's "Only <admin> can unlock it." Until
 * they are on home-budget's `main` they are left out of runs against an app without them (home-budget's own
 * pull-request check runs this repo's main, so this is the one place that decides). Decided from whether the app's edit
 * form has the unlock step (the identifier `askUnlock` in `EditTransaction.tsx`, which must stay in step with the
 * app: a rename there would silently switch these tests off); it fails open only when the file is unreadable.
 * UNLOCK=1 forces them on, UNLOCK=0 off. Delete this and the tag once the change is on home-budget's main.
 */
function unlockTestsOn(): boolean {
	if (process.env.UNLOCK === "1") return true;
	if (process.env.UNLOCK === "0") return false;
	let source: string;
	try {
		// APP_DIR is this machine's own setting, never test input.
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		source = readFileSync(path.join(APP_DIR, "apps/web/src/pages/ledger/EditTransaction.tsx"), "utf8");
	} catch {
		return true;
	}
	return source.includes("askUnlock");
}
const unlockOff: RegExp[] = unlockTestsOn() ? [] : [/@unlock/];

/**
 * Tests tagged @money-rule need home-budget's one money rule: money out in red with a real minus (U+2212), money in with
 * no sign, an over envelope reading "-$12.40 left" with that minus, and no "Open the dashboard" or "Back to ..." links
 * in the pages (the Menu reaches them). The ones tagged @no-money-rule are the old links' checks they replace. Decided
 * from whether the app's `packages/core/src/format.ts` has `signedMoney` (a missing or unreadable file counts as the new
 * app); MONEY_RULE=1|0 overrides. The answer also goes to the specs in E2E_MONEY_RULE, which `tests/support/money.ts`
 * reads to write amounts the way the page does. Delete the tags, this and that file's old branch once the money rule is
 * on home-budget's main.
 */
function moneyRuleOn(): boolean {
	if (process.env.MONEY_RULE === "1") return true;
	if (process.env.MONEY_RULE === "0") return false;
	let source: string;
	try {
		// APP_DIR is this machine's own setting, never test input.
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		source = readFileSync(path.join(APP_DIR, "packages/core/src/format.ts"), "utf8");
	} catch {
		return true;
	}
	return source.includes("signedMoney");
}
const moneyRule = moneyRuleOn();
process.env.E2E_MONEY_RULE = moneyRule ? "1" : "0";
const moneyOff: RegExp[] = moneyRule ? [/@no-money-rule/] : [/@money-rule/];

/**
 * Tests tagged @contrast-7 need home-budget's 7:1 Increase Contrast palette (links, focus, red and green). Decided from
 * whether the app's `packages/ui-tokens/src/contrast.ts` has `MIN_ENHANCED` (a missing or unreadable file counts as the
 * new app); CONTRAST_7=1|0 overrides. Delete the tag and this once the palette is on home-budget's main.
 */
function contrast7On(): boolean {
	if (process.env.CONTRAST_7 === "1") return true;
	if (process.env.CONTRAST_7 === "0") return false;
	let source: string;
	try {
		// APP_DIR is this machine's own setting, never test input.
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		source = readFileSync(path.join(APP_DIR, "packages/ui-tokens/src/contrast.ts"), "utf8");
	} catch {
		return true;
	}
	return source.includes("MIN_ENHANCED");
}
const contrast7Off: RegExp[] = contrast7On() ? [] : [/@contrast-7/];

/**
 * Tests tagged @sales-tax need home-budget's sales tax on Can I spend this?: the demo household adds its default place's rate
 * to every check, "No sales tax on this" takes it off, and "Where are you buying this?" picks another place. The specs that
 * read exact Can I spend this? totals open the demo with `?tax=off` (a household with a rate of 0; an app without the tax
 * ignores the parameter), so they pass against both. Until the change is on home-budget's `main` the @sales-tax tests are
 * left out of runs against an app without it. Decided from whether the app has `packages/core/src/sales-tax.ts`; SALES_TAX=1|0
 * overrides. Delete this and the tag once the change is on home-budget's main (the `?tax=off` in the other specs can stay).
 */
function salesTaxOn(): boolean {
	if (process.env.SALES_TAX === "1") return true;
	if (process.env.SALES_TAX === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "packages/core/src/sales-tax.ts"));
}
const salesTaxOff: RegExp[] = salesTaxOn() ? [] : [/@sales-tax/];

/**
 * Tests tagged @ledger-place need home-budget's "Move to a day" form and the handle that drags a line to another day and a
 * place (`PlaceForm.tsx` in the Ledger's folder). Until that is on home-budget's `main` they are left out of runs against an
 * app without it (home-budget's own pull-request check runs this repo's main, so this is the one place that decides).
 * LEDGER_PLACE=1 forces them on, LEDGER_PLACE=0 off. Delete this and the tag once the change is on home-budget's main.
 */
function ledgerPlaceOn(): boolean {
	if (process.env.LEDGER_PLACE === "1") return true;
	if (process.env.LEDGER_PLACE === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/ledger/PlaceForm.tsx"));
}
const ledgerPlaceOff: RegExp[] = ledgerPlaceOn() ? [] : [/@ledger-place/];

/**
 * Tests tagged @flag-actions need home-budget's two answers on a warning flag ("It's fine" and "Remind me in a week") and the
 * count of open flags on the sidebar's Dashboard link; the ones tagged @no-flag-actions are the single "Dismiss" button they
 * replace. Decided from whether the app's `FlagsCard.tsx` has the words "Remind me in a week" (a missing or unreadable file
 * counts as the new app); FLAG_ACTIONS=1|0 overrides. Delete the tags, this and the old branch of `tests/support/flags.ts` once
 * the change is on home-budget's main.
 */
function flagActionsOn(): boolean {
	if (process.env.FLAG_ACTIONS === "1") return true;
	if (process.env.FLAG_ACTIONS === "0") return false;
	let source: string;
	try {
		// APP_DIR is this machine's own setting, never test input.
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		source = readFileSync(path.join(APP_DIR, "apps/web/src/pages/flags/FlagsCard.tsx"), "utf8");
	} catch {
		return true;
	}
	return source.includes("Remind me in a week");
}
const flagActions = flagActionsOn();
process.env.E2E_FLAG_ACTIONS = flagActions ? "1" : "0";
const flagActionsOff: RegExp[] = flagActions ? [/@no-flag-actions/] : [/@flag-actions/];

/**
 * Tests tagged @look-later need home-budget's "Look at this later" group in the Edit transaction form (a hand-set mark that shows
 * in the Flags card and under the line). Decided from whether the app has `apps/web/src/pages/flags/LookLater.tsx` (a missing
 * app folder counts as the new app); LOOK_LATER=1|0 overrides. Delete the tag and this once the change is on home-budget's main.
 */
function lookLaterOn(): boolean {
	if (process.env.LOOK_LATER === "1") return true;
	if (process.env.LOOK_LATER === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	if (!existsSync(path.join(APP_DIR, "apps/web/src"))) return true;
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/flags/LookLater.tsx"));
}
const lookLaterOff: RegExp[] = lookLaterOn() ? [] : [/@look-later/];

/**
 * Tests tagged @line-note need home-budget's "Note on this transaction" group in the Edit transaction form (a person's own note on
 * any Ledger line, kept apart from the line's name). Decided from whether the app has `apps/web/src/pages/ledger/LineNote.tsx` (a
 * missing app folder counts as the new app); LINE_NOTE=1|0 overrides. Delete the tag and this once the change is on home-budget's main.
 */
function lineNoteOn(): boolean {
	if (process.env.LINE_NOTE === "1") return true;
	if (process.env.LINE_NOTE === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	if (!existsSync(path.join(APP_DIR, "apps/web/src"))) return true;
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/ledger/LineNote.tsx"));
}
const lineNoteOff: RegExp[] = lineNoteOn() ? [] : [/@line-note/];

/**
 * Tests tagged @tag-chips need home-budget's tag chips under Ledger lines and its Tag totals dashboard card. Decided from whether the
 * app has `apps/web/src/pages/ledger/TagChips.tsx` (a missing app folder counts as the new app); TAG_CHIPS=1|0 overrides. Delete the tag
 * and this once the change is on home-budget's main.
 */
function tagChipsOn(): boolean {
	if (process.env.TAG_CHIPS === "1") return true;
	if (process.env.TAG_CHIPS === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	if (!existsSync(path.join(APP_DIR, "apps/web/src"))) return true;
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/ledger/TagChips.tsx"));
}
const tagChipsOff: RegExp[] = tagChipsOn() ? [] : [/@tag-chips/];

/**
 * Tests tagged @debts need home-budget's Debts page (`apps/web/src/pages/debts/DebtsPage.tsx`, the Debts link in the page list and
 * the debts the demo starts with). Decided from whether the app has that file (a missing app folder counts as the new app);
 * DEBTS=1|0 overrides. Delete the tag and this once the page is on home-budget's main.
 */
function debtsOn(): boolean {
	if (process.env.DEBTS === "1") return true;
	if (process.env.DEBTS === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	if (!existsSync(path.join(APP_DIR, "apps/web/src"))) return true;
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/debts/DebtsPage.tsx"));
}
const debtsOff: RegExp[] = debtsOn() ? [] : [/@debts/];

/**
 * Tests tagged @taxes need home-budget's Taxes page (`apps/web/src/pages/taxes/TaxesPage.tsx`, the Taxes link in the page list on a
 * wide screen and the tax years the demo starts with). Decided from whether the app has that file (a missing app folder counts as
 * the new app); TAXES=1|0 overrides. Delete the tag and this once the page is on home-budget's main.
 */
function taxesOn(): boolean {
	if (process.env.TAXES === "1") return true;
	if (process.env.TAXES === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	if (!existsSync(path.join(APP_DIR, "apps/web/src"))) return true;
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/taxes/TaxesPage.tsx"));
}
const taxesOff: RegExp[] = taxesOn() ? [] : [/@taxes/];

/**
 * Tests tagged @college need home-budget's College page (`apps/web/src/pages/college/CollegePage.tsx`, the College link in the page
 * list and the demo's kids). Decided from whether the app has that file (a missing app folder counts as the new app); COLLEGE=1|0
 * overrides. Delete the tag and this once the page is on home-budget's main.
 */
function collegeOn(): boolean {
	if (process.env.COLLEGE === "1") return true;
	if (process.env.COLLEGE === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	if (!existsSync(path.join(APP_DIR, "apps/web/src"))) return true;
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/college/CollegePage.tsx"));
}
const collegeOff: RegExp[] = collegeOn() ? [] : [/@college/];

/**
 * Tests tagged @retirement need home-budget's Retirement page (`apps/web/src/pages/retirement/RetirementPage.tsx`, its row in Goals
 * (on the admin's Account page before the hubs) and the retirement figures the demo starts with). Decided from whether the app has that file (a missing app
 * folder counts as the new app); RETIREMENT=1|0 overrides. Delete the tag and this once the page is on home-budget's main.
 */
function retirementOn(): boolean {
	if (process.env.RETIREMENT === "1") return true;
	if (process.env.RETIREMENT === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	if (!existsSync(path.join(APP_DIR, "apps/web/src"))) return true;
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/retirement/RetirementPage.tsx"));
}
const retirementOff: RegExp[] = retirementOn() ? [] : [/@retirement/];

/**
 * Tests tagged @plan-borrow need home-budget's "Plan a borrow" form on the Money movements page. Decided from whether the app has
 * `apps/web/src/pages/money-movements/BorrowPlanner.tsx` (a missing app folder counts as the new app); PLAN_BORROW=1|0 overrides.
 * Delete the tag and this once the change is on home-budget's main.
 */
function planBorrowOn(): boolean {
	if (process.env.PLAN_BORROW === "1") return true;
	if (process.env.PLAN_BORROW === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	if (!existsSync(path.join(APP_DIR, "apps/web/src"))) return true;
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/money-movements/BorrowPlanner.tsx"));
}
const planBorrowOff: RegExp[] = planBorrowOn() ? [] : [/@plan-borrow/];

/**
 * Tests tagged @price-up need home-budget's "The price went up" flag (a Recurring subscription or fixed bill whose newest posted
 * charge rose against the one before it). Decided from whether the app has `packages/core/src/flags/price-up.ts` (a missing app
 * folder counts as the new app); PRICE_UP=1|0 overrides. Delete the tag and this once the change is on home-budget's main.
 */
function priceUpOn(): boolean {
	if (process.env.PRICE_UP === "1") return true;
	if (process.env.PRICE_UP === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	if (!existsSync(path.join(APP_DIR, "packages/core/src"))) return true;
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "packages/core/src/flags/price-up.ts"));
}
const priceUpOff: RegExp[] = priceUpOn() ? [] : [/@price-up/];

/**
 * Tests tagged @backup-fund need home-budget's backup fund: the progress line on the admin's Savings card, the "Large deposit" flag
 * and the reason box on a "Savings in" line. Decided from whether the app has `packages/core/src/backup-fund.ts` (a missing app
 * folder counts as the new app); BACKUP_FUND=1|0 overrides. Delete the tag and this once the change is on home-budget's main.
 */
function backupFundOn(): boolean {
	if (process.env.BACKUP_FUND === "1") return true;
	if (process.env.BACKUP_FUND === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	if (!existsSync(path.join(APP_DIR, "packages/core/src"))) return true;
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "packages/core/src/backup-fund.ts"));
}
const backupFundOff: RegExp[] = backupFundOn() ? [] : [/@backup-fund/];

/**
 * Tests tagged @probably-ended need home-budget's "Probably ended?" flag (a Recurring bill unpaid three times running). Decided from
 * whether the app has `packages/core/src/flags/probably-ended.ts` (a missing app folder counts as the new app); PROBABLY_ENDED=1|0
 * overrides. Delete the tag and this once the change is on home-budget's main.
 */
function probablyEndedOn(): boolean {
	if (process.env.PROBABLY_ENDED === "1") return true;
	if (process.env.PROBABLY_ENDED === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	if (!existsSync(path.join(APP_DIR, "packages/core/src"))) return true;
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "packages/core/src/flags/probably-ended.ts"));
}
const probablyEndedOff: RegExp[] = probablyEndedOn() ? [] : [/@probably-ended/];

/**
 * Tests tagged @ask-admin need home-budget's "Ask the admin to update it" (a Member's request on a price that went up, and the
 * admin's "Morticia asked you" line). Decided from whether the app's flags wire has the ask (`flagAskBodySchema` in
 * `packages/core/src/flags/wire.ts`; a missing app folder counts as the new app); ASK_ADMIN=1|0 overrides. Delete the tag and
 * this once the change is on home-budget's main.
 */
function askAdminOn(): boolean {
	if (process.env.ASK_ADMIN === "1") return true;
	if (process.env.ASK_ADMIN === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	if (!existsSync(path.join(APP_DIR, "packages/core/src"))) return true;
	try {
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		return readFileSync(path.join(APP_DIR, "packages/core/src/flags/wire.ts"), "utf8").includes(
			"flagAskBodySchema",
		);
	} catch {
		return false;
	}
}
const askAdminOff: RegExp[] = askAdminOn() ? [] : [/@ask-admin/];

/**
 * Tests tagged @report-problem need home-budget's "Report a problem" page (a row on the Account page, a form that logs a
 * report; the demo logs it under a made-up number and sends nothing anywhere, and `?bugreport=off|limit|fail` puts it in each
 * of its other states). Until it is on home-budget's `main` they are left out of runs against an app without it. Decided
 * from whether the app has `apps/web/src/pages/report/ReportPage.tsx`; REPORT_PROBLEM=1|0 overrides. Delete this and the
 * tag once the page is on home-budget's main.
 */
function reportProblemOn(): boolean {
	if (process.env.REPORT_PROBLEM === "1") return true;
	if (process.env.REPORT_PROBLEM === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/report/ReportPage.tsx"));
}
const reportProblemOff: RegExp[] = reportProblemOn() ? [] : [/@report-problem/];

/**
 * Tests tagged @household-setup need home-budget's Household setup wizard (the admin's first run at `/setup`, a row on the
 * Account page and a "Finish setting up" note on Can I spend this?). Until it is on home-budget's `main` they are left out of
 * runs against an app without it. Decided from whether the app has `pages/setup/SetupPage.tsx`; HOUSEHOLD_SETUP=1|0
 * overrides. Delete this and the tag once the wizard is on home-budget's main.
 */
function householdSetupOn(): boolean {
	if (process.env.HOUSEHOLD_SETUP === "1") return true;
	if (process.env.HOUSEHOLD_SETUP === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/setup/SetupPage.tsx"));
}
const householdSetupOff: RegExp[] = householdSetupOn() ? [] : [/@household-setup/];

/**
 * Tests tagged @dash-five need home-budget's dashboard with Hide on every card while editing (no card picked first), a
 * "Hidden cards" list, five columns from 90rem of page, and the months setting on Last few months. Until it is on
 * home-budget's `main` they are left out of runs against an app without it. Decided from whether the app's
 * `use-match-media.ts` has `DASHBOARD_FIVE_FROM_REM`; DASH_FIVE=1|0 overrides. Delete this and the tag once the change is on
 * home-budget's main.
 */
function dashFiveOn(): boolean {
	if (process.env.DASH_FIVE === "1") return true;
	if (process.env.DASH_FIVE === "0") return false;
	let source: string;
	try {
		// APP_DIR is this machine's own setting, never test input.
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		source = readFileSync(path.join(APP_DIR, "apps/web/src/use-match-media.ts"), "utf8");
	} catch {
		return true;
	}
	return source.includes("DASHBOARD_FIVE_FROM_REM");
}
const dashFiveOff: RegExp[] = dashFiveOn() ? [] : [/@dash-five/];

/**
 * Tests tagged @tab-bar need home-budget's bottom tab bar on a phone: five icon-only tabs in a "Pages" navigation (four links
 * and the "Menu" button) fixed to the bottom of the screen, and no Menu button in the header. Decided from whether the app has
 * `TabBar.tsx`; TAB_BAR=1|0 overrides. Delete the tag (and keep the tests) once the tab bar is on home-budget's main.
 */
function tabBarOn(): boolean {
	if (process.env.TAB_BAR === "1") return true;
	if (process.env.TAB_BAR === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/components/TabBar.tsx"));
}
const tabBarOff: RegExp[] = tabBarOn() ? [] : [/@tab-bar/];

/**
 * Tests tagged @fund-goals need home-budget's fund goals: a "Set a goal" button on a fund and a status line on its row. Decided from
 * whether the Envelopes page's words have "Set a goal"; fails open (runs them) when the file is unreadable. FUND_GOALS=1|0
 * overrides. Delete the tag (and keep the tests) once fund goals are on home-budget's main.
 */
function fundGoalsOn(): boolean {
	if (process.env.FUND_GOALS === "1") return true;
	if (process.env.FUND_GOALS === "0") return false;
	try {
		// APP_DIR is this machine's own setting, never test input.
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		return readFileSync(
			path.join(APP_DIR, "apps/web/src/pages/envelopes/envelopes-words.ts"),
			"utf8",
		).includes("Set a goal");
	} catch {
		return true;
	}
}
const fundGoalsOff: RegExp[] = fundGoalsOn() ? [] : [/@fund-goals/];

/**
 * Tests tagged @sale-events need home-budget's sale events: a "Sale events" section at the foot of the Envelopes page. Decided from
 * whether the app has `apps/web/src/pages/envelopes/sale-events-words.ts`; fails open (runs them) when it can't tell. SALE_EVENTS=1|0
 * overrides. Delete the tag (and keep the tests) once sale events are on home-budget's main.
 */
function saleEventsOn(): boolean {
	if (process.env.SALE_EVENTS === "1") return true;
	if (process.env.SALE_EVENTS === "0") return false;
	try {
		// APP_DIR is this machine's own setting, never test input.
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		return existsSync(path.join(APP_DIR, "apps/web/src/pages/envelopes/sale-events-words.ts"));
	} catch {
		return true;
	}
}
const saleEventsOff: RegExp[] = saleEventsOn() ? [] : [/@sale-events/];

/**
 * Tests tagged @week-ahead need home-budget's "What's coming up this week?" question on Ask Bob (the week's bills and lowest
 * balance, answered from the forecast with no model). Decided from whether the app has `packages/core/src/week-ahead.ts`;
 * WEEK_AHEAD=1|0 overrides. Delete the tag (and keep the tests) once it is on home-budget's main.
 */
function weekAheadOn(): boolean {
	if (process.env.WEEK_AHEAD === "1") return true;
	if (process.env.WEEK_AHEAD === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "packages/core/src/week-ahead.ts"));
}
const weekAheadOff: RegExp[] = weekAheadOn() ? [] : [/@week-ahead/];

/**
 * Tests tagged @spend-folded need home-budget's Can I spend this? page loading its envelopes folded on a phone (the older page
 * starts them open). Decided from whether the page's source still passes `startOpen` to the cards (`SpendPage.tsx`); fails
 * open (runs them) when the file is unreadable. SPEND_FOLDED=1|0 overrides. Delete the tag (and keep the tests) once the
 * change is on home-budget's main.
 */
function spendFoldedOn(): boolean {
	if (process.env.SPEND_FOLDED === "1") return true;
	if (process.env.SPEND_FOLDED === "0") return false;
	try {
		// APP_DIR is this machine's own setting, never test input.
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		return !readFileSync(path.join(APP_DIR, "apps/web/src/pages/spend/SpendPage.tsx"), "utf8").includes(
			"startOpen",
		);
	} catch {
		return true;
	}
}
const spendFoldedOff: RegExp[] = spendFoldedOn() ? [] : [/@spend-folded/];

/**
 * Tests tagged @subscription-audit need home-budget's subscriptions answer on Ask Bob and its "Subscriptions that went up" list on
 * the Recurring page (core's `subscription-audit.ts`). Decided from whether the app has that file; SUBSCRIPTION_AUDIT=1|0
 * overrides. Delete the tag (and keep the tests) once the audit is on home-budget's main.
 */
function subscriptionAuditOn(): boolean {
	if (process.env.SUBSCRIPTION_AUDIT === "1") return true;
	if (process.env.SUBSCRIPTION_AUDIT === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "packages/core/src/subscription-audit.ts"));
}
const subscriptionAuditOff: RegExp[] = subscriptionAuditOn() ? [] : [/@subscription-audit/];

/**
 * Tests tagged @bill-calendar need home-budget's Bill calendar page (`/bill-calendar`, a "Bill calendar" link in the sidebar's list
 * and the phone's Menu panel: a month of bills, money in and each day's ending balance). Until it is on home-budget's `main` they
 * are left out of runs against an app without it. Decided from whether the app has
 * `apps/web/src/pages/bill-calendar/BillCalendarPage.tsx`; BILL_CALENDAR=1|0 overrides. Delete this and the tag once the page is
 * on home-budget's main.
 */
function billCalendarOn(): boolean {
	if (process.env.BILL_CALENDAR === "1") return true;
	if (process.env.BILL_CALENDAR === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/bill-calendar/BillCalendarPage.tsx"));
}
const billCalendarOff: RegExp[] = billCalendarOn() ? [] : [/@bill-calendar/];

/**
 * Tests tagged @planned-costs need home-budget's Planned costs page (`/planned-costs`, a "Planned costs" link in the sidebar's list
 * and the phone's Menu panel: needs that feed the forecast and wants with a "Can we afford it?" answer, and the demo's
 * `?planned=list|empty` switch). Until it is on home-budget's `main` they are left out of runs against an app without it. Decided from
 * whether the app has `apps/web/src/pages/planned/PlannedPage.tsx`; PLANNED_COSTS=1|0 overrides. Delete this and the tag once the
 * page is on home-budget's main.
 */
function plannedCostsOn(): boolean {
	if (process.env.PLANNED_COSTS === "1") return true;
	if (process.env.PLANNED_COSTS === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/planned/PlannedPage.tsx"));
}
const plannedCostsOff: RegExp[] = plannedCostsOn() ? [] : [/@planned-costs/];

/**
 * Tests tagged @christmas need home-budget's Christmas page (`/christmas`, a "Christmas" link after Savings plans in the sidebar's list
 * and the phone's Menu panel: a gift list for each Christmas year with a budget per buyer, and the demo's
 * `?christmas=list|empty|over|closed` switch). Until it is on home-budget's `main` they are left out of runs against an app without it.
 * Decided from whether the app has `apps/web/src/pages/christmas/ChristmasPage.tsx`; CHRISTMAS=1|0 overrides. Delete this and the tag
 * once the page is on home-budget's main.
 */
function christmasOn(): boolean {
	if (process.env.CHRISTMAS === "1") return true;
	if (process.env.CHRISTMAS === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/christmas/ChristmasPage.tsx"));
}
const christmasOff: RegExp[] = christmasOn() ? [] : [/@christmas/];

/**
 * Tests tagged @christmas-extras need Christmas's card list and December plans, which come after the page itself. Decided from
 * whether the app has `apps/web/src/pages/christmas/Extras.tsx`; CHRISTMAS_EXTRAS=1|0 overrides. Delete this and the tag once they are on
 * home-budget's main.
 */
function christmasExtrasOn(): boolean {
	if (process.env.CHRISTMAS_EXTRAS === "1") return true;
	if (process.env.CHRISTMAS_EXTRAS === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/christmas/Extras.tsx"));
}
const christmasExtrasOff: RegExp[] = christmasExtrasOn() ? [] : [/@christmas-extras/];

/**
 * Tests tagged @christmas-tags need the Fund buyer's name and the buyers' Ledger tags (the demo's `?christmas=tagged`). Decided from whether the app has `packages/core/src/christmas-tags.ts`; CHRISTMAS_TAGS=1|0 overrides. Delete
 * this and the tag once it is on home-budget's main.
 */
function christmasTagsOn(): boolean {
	if (process.env.CHRISTMAS_TAGS === "1") return true;
	if (process.env.CHRISTMAS_TAGS === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "packages/core/src/christmas-tags.ts"));
}
const christmasTagsOff: RegExp[] = christmasTagsOn() ? [] : [/@christmas-tags/];

/**
 * Tests tagged @christmas-buyers need Christmas's editable buyer list (the page's "Buyers" section). Decided from whether the app has
 * `apps/web/src/pages/christmas/Buyers.tsx`; CHRISTMAS_BUYERS=1|0 overrides. Delete this and the tag once it is on home-budget's main.
 */
function christmasBuyersOn(): boolean {
	if (process.env.CHRISTMAS_BUYERS === "1") return true;
	if (process.env.CHRISTMAS_BUYERS === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/christmas/Buyers.tsx"));
}
const christmasBuyersOff: RegExp[] = christmasBuyersOn() ? [] : [/@christmas-buyers/];

/**
 * Tests tagged @reminders need home-budget's free-form Reminders page (`/reminders`, a "Reminders" link in the sidebar's list and the
 * phone's Menu panel with a count of what is due, and the demo's `?reminders=list|empty` switch). Until it is on home-budget's `main`
 * they are left out of runs against an app without it. Decided from whether the app has `apps/web/src/pages/reminders/RemindersPage.tsx`;
 * REMINDERS=1|0 overrides. Delete this and the tag once the page is on home-budget's main.
 */
function remindersOn(): boolean {
	if (process.env.REMINDERS === "1") return true;
	if (process.env.REMINDERS === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/reminders/RemindersPage.tsx"));
}
const remindersOff: RegExp[] = remindersOn() ? [] : [/@reminders/];

/**
 * Tests tagged @receipts need home-budget's Receipts page (`/receipts`, a "Receipts" link in the sidebar's list and the phone's Menu
 * panel, and the demo's `?receipts=list|empty` switch). Decided from whether the app has
 * `apps/web/src/pages/receipts/ReceiptsPage.tsx`; RECEIPTS=1|0 overrides. Delete this and the tag once the page is on home-budget's main.
 */
function receiptsOn(): boolean {
	if (process.env.RECEIPTS === "1") return true;
	if (process.env.RECEIPTS === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/receipts/ReceiptsPage.tsx"));
}
const receiptsOff: RegExp[] = receiptsOn() ? [] : [/@receipts/];

/**
 * Tests tagged @receipt-gifts need marking gifts bought from a receipt (the "Mark gifts bought" button on a saved receipt, and the link
 * to it on Christmas's Shop and wrap). Decided from whether the app has `apps/web/src/pages/receipts/ReceiptGifts.tsx`;
 * RECEIPT_GIFTS=1|0 overrides. Delete this and the tag once it is on home-budget's main.
 */
function receiptGiftsOn(): boolean {
	if (process.env.RECEIPT_GIFTS === "1") return true;
	if (process.env.RECEIPT_GIFTS === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/receipts/ReceiptGifts.tsx"));
}
const receiptGiftsOff: RegExp[] = receiptGiftsOn() ? [] : [/@receipt-gifts/];

/**
 * Tests tagged @breakdown need home-budget's Spending breakdown page (`/breakdown`, a row on the Account page). Decided from whether
 * the app has `apps/web/src/pages/breakdown/BreakdownPage.tsx`; BREAKDOWN=1|0 overrides. Delete this and the tag once the page is on
 * home-budget's main.
 */
function breakdownOn(): boolean {
	if (process.env.BREAKDOWN === "1") return true;
	if (process.env.BREAKDOWN === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/breakdown/BreakdownPage.tsx"));
}
const breakdownOff: RegExp[] = breakdownOn() ? [] : [/@breakdown/];

/**
 * Tests tagged @avatar-picker need home-budget's avatar picker on the Account page (a colour and an icon, or an uploaded
 * picture the page crops and shrinks). Decided from whether the app has `pages/account/shrink-picture.ts`; AVATAR_PICKER=1|0
 * overrides. Delete the tag (and keep the tests) once the picker is on home-budget's main.
 */
function avatarPickerOn(): boolean {
	if (process.env.AVATAR_PICKER === "1") return true;
	if (process.env.AVATAR_PICKER === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/account/shrink-picture.ts"));
}
const avatarPickerOff: RegExp[] = avatarPickerOn() ? [] : [/@avatar-picker/];

/**
 * Tests tagged @hubs need home-budget's hub pages (Bills and dates, Goals and Reports in the menu, Goals in the phone's tab
 * bar). The other specs that open a page from the menu work with both apps: they read the answer in E2E_HUBS through
 * `tests/support/menu.ts`. Decided from whether the app has `apps/web/src/pages/hub/HubPage.tsx` (a missing app folder
 * counts as the new app); HUBS=1|0 overrides. Delete the tag, this and the old branches once the hubs are on home-budget's main.
 */
function hubsOn(): boolean {
	if (process.env.HUBS === "1") return true;
	if (process.env.HUBS === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	if (!existsSync(path.join(APP_DIR, "apps/web/src"))) return true;
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/hub/HubPage.tsx"));
}
const hubs = hubsOn();
process.env.E2E_HUBS = hubs ? "1" : "0";
const hubsOff: RegExp[] = hubs ? [] : [/@hubs/];

const off = [
	...newMenuOff,
	...avatarOff,
	...sidebarOff,
	...accountPageOff,
	...tabBarOff,
	...unlockOff,
	...moneyOff,
	...contrast7Off,
	...salesTaxOff,
	...ledgerPlaceOff,
	...flagActionsOff,
	...lookLaterOff,
	...lineNoteOff,
	...planBorrowOff,
	...debtsOff,
	...taxesOff,
	...collegeOff,
	...retirementOff,
	...tagChipsOff,
	...priceUpOff,
	...backupFundOff,
	...probablyEndedOff,
	...askAdminOff,
	...reportProblemOff,
	...householdSetupOff,
	...dashFiveOff,
	...weekAheadOff,
	...spendFoldedOff,
	...subscriptionAuditOff,
	...billCalendarOff,
	...plannedCostsOff,
	...remindersOff,
	...receiptsOff,
	...receiptGiftsOff,
	...breakdownOff,
	...christmasOff,
	...christmasExtrasOff,
	...christmasTagsOff,
	...christmasBuyersOff,
	...fundGoalsOff,
	...saleEventsOff,
	...avatarPickerOff,
	...hubsOff,
];

export default defineConfig({
	testDir: "./tests",
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	// A broken build stops the run early in CI instead of timing out test after test (minutes cost money).
	maxFailures: process.env.CI ? 10 : 0,
	retries: 0,
	// The spend reporter lists the spend answer warnings in the run summary (README "Spend answers"); it never fails a run.
	reporter: process.env.CI
		? [["github"], ["list"], ["html", { open: "never" }], ["./scripts/spend-answers-reporter.ts"]]
		: [["list"], ["./scripts/spend-answers-reporter.ts"]],
	globalSetup: "./tests/global-setup.ts",
	use: { baseURL, trace: "retain-on-failure", colorScheme: "dark" },
	projects: [
		// Device-specific tests are tagged @iphone-only / @desktop-only; each project leaves out the others' tags.
		{
			name: "desktop",
			testIgnore: demoOnly,
			use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
			grepInvert: [/@iphone-only/, ...off],
		},
		// An iPhone 16 Pro (402 by 874 CSS px, the household's phone) in Chromium: the phone layout without installing WebKit.
		{
			name: "phone",
			testIgnore: demoOnly,
			use: { ...devices["iPhone 16 Pro"], defaultBrowserType: "chromium" },
			grepInvert: [/@desktop-only/, ...off],
		},
		{
			name: "iphone",
			testIgnore: demoOnly,
			use: { ...devices["iPhone 16 Pro"] },
			grepInvert: [/@desktop-only/, /@chromium-only/, ...off],
		},
		{
			name: "ipad",
			testIgnore: demoOnly,
			use: { ...devices["iPad Pro 11"] },
			grepInvert: [/@(desktop|iphone|chromium)-only/, ...off],
		},
		// The real API: one server and one database, so one worker, in order.
		{
			name: "api",
			testMatch: "api/**/*.spec.ts",
			fullyParallel: false,
			use: {
				...devices["Desktop Chrome"],
				viewport: { width: 1280, height: 800 },
				baseURL: `http://127.0.0.1:${String(API_PORT)}`,
			},
		},
	],
	webServer: {
		command: `npx --no-install wrangler dev --port ${String(PORT)} --ip 127.0.0.1 --log-level warn`,
		cwd: path.join(APP_DIR, "apps/worker"),
		url: `${baseURL}/api/health`,
		reuseExistingServer: !process.env.CI,
		timeout: 120_000,
		env: { WRANGLER_SEND_METRICS: "false" },
	},
});
