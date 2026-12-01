import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests for home-budget, run against its local `wrangler dev` (never production). APP_DIR points
 * at a home-budget checkout that has been built (`npm ci && npm run app:build`); default: ../home-budget.
 */
const APP_DIR = path.resolve(process.env.APP_DIR ?? "../home-budget");
const PORT = Number(process.env.APP_PORT ?? 8787);
const baseURL = `http://127.0.0.1:${String(PORT)}`;

/**
 * The tests for Partner's page, the dashboard and Reconcile (tests/partner-*, dashboard-*, reconcile-*, roles-* and
 * screens-*.spec.ts) need the app built for a local Worker (`npm run app:build:local`) and start Workers of their own, so
 * they are not part of a plain `npm test`: set E2E_LOCAL_WORKER=1 to add them as the partner-iphone / partner-ipad /
 * partner-desktop projects (same devices and tags as the three above; named for the first of these specs).
 */
const PARTNER = /[\\/](partner|dashboard|reconcile|roles|screens)-[^\\/]*\.spec\.ts$/;
const partnerProjects =
	process.env.E2E_LOCAL_WORKER === "1"
		? [
				{
					name: "partner-iphone",
					testMatch: PARTNER,
					use: { ...devices["iPhone 15"] },
					grepInvert: /@desktop-only/,
				},
				{
					name: "partner-ipad",
					testMatch: PARTNER,
					use: { ...devices["iPad Pro 11"] },
					grepInvert: /@(desktop|iphone)-only/,
				},
				{
					name: "partner-desktop",
					testMatch: PARTNER,
					use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
					grepInvert: /@iphone-only/,
				},
			]
		: [];

export default defineConfig({
	testDir: "./tests",
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: 0,
	reporter: process.env.CI ? [["github"], ["list"], ["html", { open: "never" }]] : [["list"]],
	globalSetup: "./tests/global-setup.ts",
	use: { baseURL, trace: "retain-on-failure", colorScheme: "dark" },
	projects: [
		// Device-specific tests are tagged @iphone-only / @desktop-only; each project leaves out the others' tags.
		{ name: "iphone", use: { ...devices["iPhone 15"] }, testIgnore: PARTNER, grepInvert: /@desktop-only/ },
		{
			name: "ipad",
			use: { ...devices["iPad Pro 11"] },
			testIgnore: PARTNER,
			grepInvert: /@(desktop|iphone)-only/,
		},
		{
			name: "desktop",
			use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
			testIgnore: PARTNER,
			grepInvert: /@iphone-only/,
		},
		...partnerProjects,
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
