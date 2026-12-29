import { existsSync } from "node:fs";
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
/** The demo server's port; the API tests start their own server on `API_PORT`. */
const PORT = Number(process.env.APP_PORT ?? 8787);
const baseURL = `http://127.0.0.1:${String(PORT)}`;
const API_PORT = Number(process.env.API_PORT ?? 8790);

/** The demo projects' `testIgnore`: the API tests run only in the `api` project. */
const apiSpecs = "**/api/**";

/**
 * Leaves out the avatar menu's own tests (@avatar-menu, #0143 to #0145) unless the app has `AccountMenu.tsx`.
 * home-budget's main replaced that menu with the Account page, so they don't run against it today.
 * AVATAR_MENU=1 forces them on, AVATAR_MENU=0 off.
 */
function avatarMenuOn(): boolean {
	if (process.env.AVATAR_MENU === "1") return true;
	if (process.env.AVATAR_MENU === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/components/AccountMenu.tsx"));
}
/**
 * Leaves out the tests of the last 4 digits at the bank, the plan's two pulls from checking and the agency's dates
 * (@bank-and-pulls) unless the app has the plan form's pulls, `plan-form.ts`. BANK_AND_PULLS=1 forces them on, 0 off.
 */
function bankAndPullsOn(): boolean {
	if (process.env.BANK_AND_PULLS === "1") return true;
	if (process.env.BANK_AND_PULLS === "0") return false;
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	return existsSync(path.join(APP_DIR, "apps/web/src/pages/debts/plan-form.ts"));
}
/** Tags every demo project leaves out, on top of the other devices' tags. */
const off: RegExp[] = [
	...(avatarMenuOn() ? [] : [/@avatar-menu/]),
	...(bankAndPullsOn() ? [] : [/@bank-and-pulls/]),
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
		// @chromium-only keeps a slow check that Chromium already covers out of WebKit.
		{
			name: "desktop",
			testIgnore: apiSpecs,
			use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
			grepInvert: [/@iphone-only/, ...off],
		},
		// An iPhone 16 Pro (402 by 874 CSS px, the household's phone) in Chromium: the phone layout without installing WebKit.
		{
			name: "phone",
			testIgnore: apiSpecs,
			use: { ...devices["iPhone 16 Pro"], defaultBrowserType: "chromium" },
			grepInvert: [/@desktop-only/, ...off],
		},
		{
			name: "iphone",
			testIgnore: apiSpecs,
			use: { ...devices["iPhone 16 Pro"] },
			grepInvert: [/@desktop-only/, /@chromium-only/, ...off],
		},
		{
			name: "ipad",
			testIgnore: apiSpecs,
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
