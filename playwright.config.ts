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
			grepInvert: /@iphone-only/,
		},
		// An iPhone-sized screen in Chromium: the phone layout without installing WebKit.
		{
			name: "phone",
			testIgnore: demoOnly,
			use: { ...devices["iPhone 15"], defaultBrowserType: "chromium" },
			grepInvert: /@desktop-only/,
		},
		{ name: "iphone", testIgnore: demoOnly, use: { ...devices["iPhone 15"] }, grepInvert: /@desktop-only/ },
		{
			name: "ipad",
			testIgnore: demoOnly,
			use: { ...devices["iPad Pro 11"] },
			grepInvert: /@(desktop|iphone)-only/,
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
