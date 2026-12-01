import {
	expect,
	type Browser,
	type BrowserContext,
	type Locator,
	type Page,
	type TestInfo,
} from "@playwright/test";

/**
 * Pinned moments (every test says which one it uses; there is no default). The local Worker takes the clock from the
 * address (`?now=`), so the same moment is used on the server and in the page. The household's zone is UTC-5 in winter.
 */
export const NOW = {
	/** Thu Dec 3, 10:00 in the household's zone: the seed's day. Bank numbers were pulled 5 hours ago, so they are fresh. */
	thursday: "2026-12-03T15:00:00Z",
	/** Sun Dec 6: the last good bank pull is about 3 days old, so the numbers are stale. */
	staleSunday: "2026-12-06T15:00:00Z",
} as const;

export type Person = "morticia" | "gomez";

export interface OpenOptions {
	readonly as: Person;
	readonly now: (typeof NOW)[keyof typeof NOW];
}

/** Opens a page of the app as a person at a pinned moment, and waits until its heading shows. */
export async function openPage(
	page: Page,
	path: "/spend" | "/dashboard" | "/reconcile",
	{ as, now }: OpenOptions,
	heading: string,
): Promise<void> {
	await page.goto(`${path}?login=${as}&now=${encodeURIComponent(now)}`);
	await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
}

/** Opens Partner's page and waits until it has loaded. */
export async function openSpend(page: Page, options: OpenOptions): Promise<void> {
	await openPage(page, "/spend", options, "Can I spend this?");
	await expect(page.getByRole("button", { name: "Check" })).toBeVisible();
}

/** Opens the dashboard (Gomez's own, or what Morticia gets of it) and waits until it has loaded. */
export async function openDashboard(page: Page, options: OpenOptions): Promise<void> {
	await openPage(page, "/dashboard", options, "Dashboard");
	await expect(page.getByRole("heading", { level: 2, name: "At a glance" })).toBeVisible();
}

/** Opens the Reconcile page as the admin on a screen wide enough for it, and waits until it has loaded. */
export async function openReconcile(page: Page, options: OpenOptions): Promise<void> {
	await openPage(page, "/reconcile", options, "Reconcile");
	await expect(page.getByRole("heading", { level: 2, name: "Last run" })).toBeVisible();
}

export interface Purchase {
	readonly amount: string;
	readonly what: string;
	/** The envelope's name as the list shows it; left out = "No envelope". */
	readonly envelope?: string;
	/** A day to pick (YYYY-MM-DD); left out = Today. */
	readonly day?: string;
}

/** Fills in "Can I spend this?" and presses Check. */
export async function check(page: Page, purchase: Purchase): Promise<void> {
	await page.getByLabel("Amount").fill(purchase.amount);
	await page.getByLabel("What is it?").fill(purchase.what);
	if (purchase.day !== undefined) {
		await page.getByRole("radio", { name: "Pick a day" }).check();
		await page.getByLabel("Which day?").fill(purchase.day);
	}
	if (purchase.envelope !== undefined) {
		await page.getByLabel("Which envelope?").selectOption({ label: purchase.envelope });
	}
	await page.getByRole("button", { name: "Check" }).click();
}

/** The answer card's verdict heading ("Yes", "No", "Ask Gomez", "Unknown", "Over the envelope"). */
export const verdict = (page: Page, name: string | RegExp): Locator =>
	page.getByRole("heading", { level: 2, name, exact: typeof name === "string" });

/** The "Recently added" card. */
export const recentlyAdded = (page: Page): Locator => page.getByRole("region", { name: "Recently added" });

/** One row of "Recently added", found by what it says. */
export const recentRow = (page: Page, what: string): Locator =>
	recentlyAdded(page).getByRole("listitem").filter({ hasText: what });

/** One envelope card in "Envelopes this week", e.g. `envelopeCard(page, "Groceries")` has "$127.60 left of $245.00". */
export const envelopeCard = (page: Page, name: string): Locator =>
	page
		.getByRole("region", { name: "Envelopes this week" })
		.getByRole("listitem")
		.filter({ has: page.getByText(name, { exact: true }) });

/** The "Move money" form. */
export const moveForm = (page: Page): Locator => page.getByRole("form", { name: "Move money" });

/**
 * A second browser tab's context for a test that needs two people (or one person twice) on the same local Worker, with
 * the same device settings as the test's own project. Fails loudly when the test has no base address.
 */
export function secondContext(
	browser: Browser,
	testInfo: TestInfo,
	baseURL: string | undefined,
): Promise<BrowserContext> {
	if (baseURL === undefined || baseURL === "") {
		throw new Error("This test has no baseURL, so no second tab can be opened.");
	}
	const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, colorScheme } = testInfo.project.use;
	return browser.newContext({
		baseURL,
		...(viewport === undefined ? {} : { viewport }),
		...(userAgent === undefined ? {} : { userAgent }),
		...(deviceScaleFactor === undefined ? {} : { deviceScaleFactor }),
		...(isMobile === undefined ? {} : { isMobile }),
		...(hasTouch === undefined ? {} : { hasTouch }),
		...(colorScheme === undefined ? {} : { colorScheme }),
	});
}

const base64url = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString("base64url");

/** The stub login token the local Worker accepts (unsigned; it only exists under `AUTH_MODE=stub`). */
export const stubToken = (as: Person): string =>
	`${base64url({ alg: "none", typ: "JWT" })}.${base64url({ sub: `dev-${as}`, iss: "stub", stub: true })}.${base64url("unsigned")}`;

/** The headers for a call straight to the local Worker as a person at a pinned moment (none for no login). */
export const apiHeaders = (as: Person | undefined, now: OpenOptions["now"]): Record<string, string> => ({
	"X-Now": now,
	...(as === undefined ? {} : { "Cf-Access-Jwt-Assertion": stubToken(as) }),
});

/**
 * Reads Partner's snapshot straight from the local Worker as a person, at a pinned moment. For checking what is really
 * stored.
 */
export async function apiSnapshot(
	page: Page,
	{ as, now }: OpenOptions,
): Promise<{ ledger: { entries: { id: string; note: string }[] } }> {
	const response = await page.request.get("/api/snapshot/partner", { headers: apiHeaders(as, now) });
	expect(response.ok()).toBe(true);
	return (await response.json()) as { ledger: { entries: { id: string; note: string }[] } };
}
