import { expect, type Page } from "@playwright/test";

/** The fictional Addams household in the demo: Gomez is the admin, Morticia the member. */
export const PEOPLE = {
	admin: { name: "Gomez", as: "admin" },
	member: { name: "Morticia", as: "member" },
} as const;

export type Who = keyof typeof PEOPLE;

/** Opens `path` in the demo as that person (the `?as=` switch only exists on the mock). */
export async function openAs(page: Page, who: Who, path: string, extra = ""): Promise<void> {
	await page.goto(`${path}?as=${who === "admin" ? PEOPLE.admin.as : PEOPLE.member.as}${extra}`);
}

/** The header's "Signed in as <name>" line. */
export function signedIn(page: Page) {
	return page.locator(".signed-in");
}

/** Waits until Partner's page has its numbers (the Check form is there). */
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
