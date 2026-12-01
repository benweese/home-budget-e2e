import { expect, type Locator, type Page } from "@playwright/test";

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

/** Opens a page of the app as a person at a pinned moment, and waits until it has loaded. */
export async function openSpend(page: Page, { as, now }: OpenOptions): Promise<void> {
	await page.goto(`/spend?login=${as}&now=${encodeURIComponent(now)}`);
	await expect(page.getByRole("heading", { level: 1, name: "Can I spend this?" })).toBeVisible();
	await expect(page.getByRole("button", { name: "Check" })).toBeVisible();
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
