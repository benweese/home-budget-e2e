import { existsSync, readdirSync, readFileSync } from "node:fs";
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
 * runs nightly and by hand. All of it stays on this machine; nothing touches production.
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
 * Tests tagged @ledger need home-budget's Lynx Ledger page (the `/ledger` route). Until the Ledger changes are merged
 * they are left out of runs against an app without it, for the same reason as @new-menu above (home-budget's own
 * pull-request check runs this repo's main). Only an app with two pieces of negative evidence is excluded: `routes.tsx`
 * was read and never mentions the ledger, and `pages/ledger/LedgerPage.tsx` does not exist. A read error runs the tests
 * (so does either piece of positive evidence), but a refactor that renames both would leave them out: the warning below
 * names the override. LEDGER=1 forces them on, LEDGER=0 off. Delete all of this (and the tag) once home-budget's main has the Lynx Ledger.
 */
function ledgerTestsOn(): boolean {
	if (process.env.LEDGER === "1") return true;
	if (process.env.LEDGER === "0") return false;
	let source: string;
	try {
		// APP_DIR is this machine's own setting, never test input.
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		source = readFileSync(path.join(APP_DIR, "apps/web/src/routes.tsx"), "utf8");
	} catch {
		return true;
	}
	// The route is listed as `PATHS.ledger` (paths.ts holds "/ledger"), so the word is what to look for.
	if (/ledger/i.test(source)) return true;
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/ledger/LedgerPage.tsx"));
}
const ledgerOff: RegExp[] = ledgerTestsOn() ? [] : [/@ledger/];
if (ledgerOff.length > 0 && process.env.E2E_LEDGER_WARNED === undefined) {
	process.env.E2E_LEDGER_WARNED = "1";
	console.warn(
		"home-budget does not have the Lynx Ledger page yet: leaving out the @ledger tests (LEDGER=1 runs them).",
	);
}

/**
 * Tests tagged @ledger-edit (they are also @ledger) need the ledger's edit form (`pages/ledger/EditTransaction.tsx`),
 * which lands in a later home-budget PR than the page and its Add form. Same rule and same way out as above: only a
 * `pages/ledger` folder that was read and has no EditTransaction.tsx is excluded; an unreadable folder runs them.
 * LEDGER_EDIT=1|0 overrides. Delete with the rest.
 */
function ledgerEditTestsOn(): boolean {
	if (process.env.LEDGER_EDIT === "1") return true;
	if (process.env.LEDGER_EDIT === "0") return false;
	try {
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		return readdirSync(path.join(APP_DIR, "apps/web/src/pages/ledger")).includes("EditTransaction.tsx");
	} catch {
		return true;
	}
}
const editOff: RegExp[] = ledgerEditTestsOn() ? [] : [/@ledger-edit/];
if (editOff.length > 0 && ledgerOff.length === 0 && process.env.E2E_LEDGER_EDIT_WARNED === undefined) {
	process.env.E2E_LEDGER_EDIT_WARNED = "1";
	console.warn(
		"home-budget's Lynx Ledger has no edit form yet: leaving out the @ledger-edit tests (LEDGER_EDIT=1 runs them).",
	);
}

/**
 * Tests tagged @ledger-collapse (they are also @ledger) need the shared envelope widget's phone fold (home-budget's
 * `EnvelopeCards.tsx`, which lands separately from the ledger). Same rule and same way out as above, with the evidence kept
 * hard to rename away: only a widget that was read and has neither the `narrow` prop nor an `aria-expanded` (the fold's
 * button) is excluded. LEDGER_COLLAPSE=1|0 overrides. Delete with the rest.
 */
function ledgerCollapseTestsOn(): boolean {
	if (process.env.LEDGER_COLLAPSE === "1") return true;
	if (process.env.LEDGER_COLLAPSE === "0") return false;
	let source: string;
	try {
		// APP_DIR is this machine's own setting, never test input.
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		source = readFileSync(path.join(APP_DIR, "apps/web/src/pages/spend/EnvelopeCards.tsx"), "utf8");
	} catch {
		return true;
	}
	return /\bnarrow\b/.test(source) || /aria-expanded/.test(source);
}
const collapseOff: RegExp[] = ledgerCollapseTestsOn() ? [] : [/@ledger-collapse/];
if (collapseOff.length > 0 && process.env.E2E_LEDGER_COLLAPSE_WARNED === undefined) {
	process.env.E2E_LEDGER_COLLAPSE_WARNED = "1";
	console.warn(
		"home-budget's envelope cards do not fold on a phone yet: leaving out the @ledger-collapse tests (LEDGER_COLLAPSE=1 runs them).",
	);
}
const off = [...newMenuOff, ...ledgerOff, ...editOff, ...collapseOff];

export default defineConfig({
	testDir: "./tests",
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	// A broken build stops the run early in CI instead of timing out test after test (minutes cost money).
	maxFailures: process.env.CI ? 10 : 0,
	retries: 0,
	reporter: process.env.CI ? [["github"], ["list"], ["html", { open: "never" }]] : [["list"]],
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
		// An iPhone-sized screen in Chromium: the phone layout without installing WebKit.
		{
			name: "phone",
			testIgnore: demoOnly,
			use: { ...devices["iPhone 15"], defaultBrowserType: "chromium" },
			grepInvert: [/@desktop-only/, ...off],
		},
		{
			name: "iphone",
			testIgnore: demoOnly,
			use: { ...devices["iPhone 15"] },
			grepInvert: [/@desktop-only/, ...off],
		},
		{
			name: "ipad",
			testIgnore: demoOnly,
			use: { ...devices["iPad Pro 11"] },
			grepInvert: [/@(desktop|iphone)-only/, ...off],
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
