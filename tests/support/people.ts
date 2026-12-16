import { expect, type Locator, type Page } from "@playwright/test";

/**
 * The fictional Addams household in the demo (home-budget's `packages/mocks`; the seed's Thursday, Dec 3, is "today" and
 * its amounts are what the tests read): Gomez is the admin, Morticia the member. */
export const PEOPLE = {
	admin: { name: "Gomez", as: "admin" },
	member: { name: "Morticia", as: "member" },
} as const;

export type Who = keyof typeof PEOPLE;

/**
 * `extra` for `openAs`: a household whose sales tax rate is 0, so Can I spend this? adds no tax and its totals are the
 * prices typed. home-budget's sales tax (default place's rate, on by default in the demo) only reads this switch; an app
 * without sales tax ignores the unknown parameter, so the same spec passes against both.
 */
export const NO_TAX = "&tax=off";

/** Opens `path` in the demo as that person (the `?as=` switch only exists on the mock). */
export async function openAs(page: Page, who: Who, path: string, extra = ""): Promise<void> {
	await page.goto(`${path}?as=${who === "admin" ? PEOPLE.admin.as : PEOPLE.member.as}${extra}`);
}

/** Waits until Partner's page has its numbers (the Check form is there). */
/**
 * The "Envelopes this week" section of Can I spend this?, opened. On a phone the new page loads it folded behind one button
 * (`aria-expanded="false"`); the older page, and a wide screen, show the cards with no button: this presses the button only
 * when it is there and closed, so a spec passes against both. Call it again after an action that re-reads the cards.
 */
export async function openEnvelopes(page: Page): Promise<Locator> {
	const region = page.getByRole("region", { name: "Envelopes this week" });
	const toggle = region.getByRole("button", { name: "Envelopes this week" });
	if ((await toggle.count()) > 0 && (await toggle.getAttribute("aria-expanded")) === "false") {
		await toggle.click();
		await expect(toggle).toHaveAttribute("aria-expanded", "true");
	}
	return region;
}

export async function spendReady(page: Page): Promise<void> {
	await expect(page.getByRole("button", { name: "Check" })).toBeVisible();
}

/** Fills "Can I spend this?" and presses Check. An empty `note` or `envelope` leaves that field alone. */
export async function check(
	page: Page,
	{ amount, note = "", envelope = "" }: { amount: string; note?: string; envelope?: string },
): Promise<void> {
	await page.getByLabel("Amount").fill(amount);
	if (note !== "") await page.getByLabel("What is it?").fill(note);
	if (envelope !== "") await page.getByLabel("Which envelope?").selectOption({ label: envelope });
	await page.getByRole("button", { name: "Check" }).click();
}

/**
 * Ticks "No sales tax on this" where the page has it, so the entry is the price typed. The real API (no demo switch) adds
 * its default place's rate to a check once home-budget has sales tax; before that the page has no such box and adds none, so
 * there is nothing to tick. Call it once the page has its numbers (`spendReady`).
 */
export async function noSalesTax(page: Page): Promise<void> {
	const box = page.getByRole("checkbox", { name: /^No sales tax on this/ });
	if ((await box.count()) > 0) await box.check();
}
