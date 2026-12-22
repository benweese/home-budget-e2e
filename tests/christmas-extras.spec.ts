import { expect, test, type Locator, type Page } from "@playwright/test";
import { openAs, type Who } from "./support/people";

/**
 * Christmas's other lists, reached by buttons on the same page: the card list (kept from year to year), typed receipts and December plans.
 * The demo (`?christmas=list`) has three made-up cards, two receipts and three plans. Tagged `@christmas-extras`: playwright.config.ts
 * leaves them out against an app without these lists (CHRISTMAS_EXTRAS=1 runs them).
 */
const button = (page: Page, name: string | RegExp): Locator =>
	page.getByRole("button", { name, exact: typeof name === "string" });

const card = (page: Page, name: string): Locator =>
	page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });

async function openSection(page: Page, who: Who, name: "Cards" | "Receipts" | "Plans", scenario = "list") {
	await openAs(page, who, "/christmas", `&christmas=${scenario}`);
	await button(page, name).click();
}

test.describe("Christmas lists", { tag: ["@christmas", "@christmas-extras"] }, () => {
	test("#4503 the card list counts what is sent, and a card can be added, ticked and removed", async ({
		page,
	}) => {
		await openSection(page, "member", "Cards");
		await expect(page.getByText("3 cards · 1 sent · 2 to send")).toBeVisible();
		await button(page, "Add a card").click();
		await button(page, "Save").click();
		await expect(page.getByText("Enter a name.").first()).toBeVisible();
		await page.getByLabel("Who gets the card?").fill("The Addams cousins");
		await page.getByLabel("Address or email").fill("1 Example Lane");
		await button(page, "Save").click();
		await expect(card(page, "The Addams cousins")).toContainText("1 Example Lane");
		await page.getByRole("checkbox", { name: "Sent The Addams cousins" }).click();
		await expect(page.getByText("4 cards · 2 sent · 2 to send")).toBeVisible();
		await button(page, "Remove: The Addams cousins").click();
		await button(page, "Yes, remove it: The Addams cousins").click();
		await expect(page.getByText("3 cards · 1 sent · 2 to send")).toBeVisible();
	});

	test("#4504 receipts add up, and a new one needs a total", async ({ page }) => {
		await openSection(page, "admin", "Receipts");
		await expect(page.getByText("All receipts: $87.50")).toBeVisible();
		await button(page, "Add a receipt").click();
		await page.getByLabel("What was bought?").fill("Tiny top hat");
		await button(page, "Save").click();
		await expect(page.getByText("Enter the total, like 25.00.").first()).toBeVisible();
		await page.getByRole("textbox", { name: "Total", exact: true }).fill("12.50");
		await button(page, "Save").click();
		await expect(page.getByText("All receipts: $100.00")).toBeVisible();
	});

	test("#4505 a plan is added under its day with its time, and ticked done", async ({ page }) => {
		await openSection(page, "member", "Plans");
		await button(page, "Add a plan").click();
		await page.getByLabel("Day").selectOption("20");
		await page.getByLabel("Time").fill("09:30");
		await page.getByLabel("What is planned?").fill("Deliver cookies");
		await button(page, "Save").click();
		await expect(page.getByRole("heading", { level: 3, name: "Sun, Dec 20" })).toBeVisible();
		await expect(card(page, "Deliver cookies")).toContainText("9:30 AM");
		const done = page.getByRole("checkbox", { name: "Done Deliver cookies, Sun, Dec 20" });
		await done.click();
		await expect(done).toBeChecked();
	});

	test("#4506 a closed year's receipts and plans are read-only, the card list is not", async ({ page }) => {
		await openSection(page, "admin", "Receipts", "closed");
		await expect(button(page, "Add a receipt")).toHaveCount(0);
		await button(page, "Plans").click();
		await expect(button(page, "Add a plan")).toHaveCount(0);
		await button(page, "Cards").click();
		await expect(button(page, "Add a card")).toBeVisible();
	});
});
