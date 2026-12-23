import { expect, test, type Locator, type Page } from "@playwright/test";
import { openAs } from "./support/people";

/**
 * The dashboard's This week card: off to start with, added from Hidden cards, and then it says what is due in the next seven
 * days and where the balance is lowest. The demo keeps writes in memory, so each test starts from the usual layout.
 */

/** The demo's week (its day is fixed): made-up bills of the Addams household. */
const BILLS = ["Mortgage set-aside", "Thing's manicure", "Pugsley's allowance"];

/** Exact, or "Envelopes this week" matches too. */
const weekCard = (page: Page): Locator => page.getByRole("region", { name: "This week", exact: true });

async function addThisWeek(page: Page, who: "admin" | "member"): Promise<void> {
	await openAs(page, who, "/dashboard");
	await page.getByRole("button", { name: "Edit dashboard" }).click();
	await page.getByRole("button", { name: "Add This week" }).click();
	await page.getByRole("button", { name: "Done editing" }).click();
}

test.describe("dashboard This week card", { tag: ["@dashboard"] }, () => {
	test("#4485 the dashboard starts without it, and the admin adds it from Hidden cards", async ({ page }) => {
		await openAs(page, "admin", "/dashboard");
		await expect(page.getByRole("button", { name: "Edit dashboard" })).toBeVisible();
		await expect(weekCard(page)).toHaveCount(0);
		await addThisWeek(page, "admin");
		await expect(weekCard(page).getByRole("heading", { level: 2 })).toHaveText("This week");
		await expect(weekCard(page)).toContainText("Lowest balance");
		for (const bill of BILLS) await expect(weekCard(page)).toContainText(bill);
	});

	test("#4486 the member adds it and reads the lowest balance", async ({ page }) => {
		await addThisWeek(page, "member");
		await expect(weekCard(page)).toContainText("Lowest balance");
		for (const bill of BILLS) await expect(weekCard(page)).toContainText(bill);
	});
});
