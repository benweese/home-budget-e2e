import { expect, test, type Locator, type Page } from "@playwright/test";
import { openAs } from "./support/people";

/**
 * The dashboard's Net worth card: on from the start for both people, today's total with what it is made of, and the month
 * ends before it. The demo's figures are made up, so only their shape is asserted here; the sums are the app's own tests.
 */

const card = (page: Page): Locator => page.getByRole("region", { name: "Net worth", exact: true });

const open = async (page: Page, who: "admin" | "member"): Promise<void> => {
	await openAs(page, who, "/dashboard");
	await expect(card(page).getByRole("heading", { level: 3, name: "Over time" })).toBeVisible();
};

test.describe("dashboard Net worth card", { tag: ["@dashboard"] }, () => {
	for (const [id, who] of [
		["#5618", "admin"],
		["#5619", "member"],
	] as const) {
		test(`${id} the ${who} sees what is owned less what is owed, and how it moved`, async ({ page }) => {
			await open(page, who);
			await expect(card(page)).toContainText("What you have, less what you owe. No house or car.");
			for (const group of ["Checking", "Savings", "Retirement", "College savings", "Debts"]) {
				await expect(card(page).getByRole("term").getByText(group, { exact: true })).toBeVisible();
			}
			await expect(card(page)).toContainText(/Change since [A-Z][a-z]{2} \d{1,2}:/);
			const points = card(page).getByRole("listitem");
			await expect(points.last()).toContainText("Today");
			await expect(points.last()).toContainText(/\$\d/);
			await expect(points.first()).not.toContainText("Today");
		});
	}

	test("#5620 it can be hidden and added back like any card", async ({ page }) => {
		await open(page, "admin");
		await page.getByRole("button", { name: "Edit dashboard" }).click();
		await page.getByRole("button", { name: "Hide Net worth" }).click();
		await expect(card(page)).toHaveCount(0);
		await page.getByRole("button", { name: "Add Net worth" }).click();
		await expect(card(page).getByRole("heading", { level: 2 })).toHaveText("Net worth");
		await expect(card(page).getByRole("heading", { level: 3, name: "Over time" })).toBeVisible();
	});
});
