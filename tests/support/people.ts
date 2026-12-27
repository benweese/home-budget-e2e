import { expect, type Locator, type Page } from "@playwright/test";

/**
 * The fictional Addams household in the demo (home-budget's `packages/mocks`; the seed's Thursday, Dec 3, is "today" and
 * its amounts are what the tests read): Gomez is the admin, Morticia the member. */
export const PEOPLE = {
	admin: { name: "Gomez", as: "admin" },
	member: { name: "Morticia", as: "member" },
} as const;

/** Which of the two demo people: `?as=admin` or `?as=member`. */
export type Who = keyof typeof PEOPLE;

/**
 * `extra` for `openAs`: a household whose sales tax rate is 0, so Can I spend this? adds no tax and its totals are the
 * prices typed. Only the demo reads this switch.
 */
export const NO_TAX = "&tax=off";

/** Opens `path` in the demo as that person (the `?as=` switch only exists on the mock). */
export async function openAs(page: Page, who: Who, path: string, extra = ""): Promise<void> {
	await page.goto(`${path}?as=${who === "admin" ? PEOPLE.admin.as : PEOPLE.member.as}${extra}`);
}

/**
 * The "Envelopes this week" section of Can I spend this?, opened. A phone loads it folded behind one button, a wide
 * screen shows the cards with no button: this presses the button only when it is there and closed. Call it again after
 * an action that re-reads the cards.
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

/** Waits until Can I spend this? has its numbers (the Check form is there). */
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
 * Ticks "No sales tax on this", so the entry is the price typed. For the real API, which has no `?tax=off` switch and
 * adds its default place's rate to a check. Call it once the page has its numbers (`spendReady`).
 */
export async function noSalesTax(page: Page): Promise<void> {
	await page.getByRole("checkbox", { name: /^No sales tax on this/ }).check();
}
