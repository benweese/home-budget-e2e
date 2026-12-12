import { expect, test, type Page } from "@playwright/test";
import { openMenu, switchPageNav } from "./support/menu";
import { openAs } from "./support/people";

/** The wizard's step heading, "Name 2 of 4". */
const step = (page: Page, progress: string) =>
	page.getByRole("heading", { level: 2, name: `Name ${progress}` });

/** The example bank lines under a step. */
const lines = (page: Page) => page.getByRole("list", { name: "Some of the lines" });

/** Opens the Merchant cleanup page as the admin on one of its mock states (`list`, `one`, `empty` or `elsewhere`). */
async function openCleanup(page: Page, state: string): Promise<void> {
	await openAs(page, "admin", "/cleanup", `&cleanup=${state}`);
	await expect(page.getByRole("heading", { level: 1, name: "Merchant cleanup" })).toBeVisible();
}

test.describe("Merchant cleanup wizard", { tag: "@cleanup" }, () => {
	test("#0220 the admin finds Merchant cleanup in the menu, under Manage", async ({ page }) => {
		await openAs(page, "admin", "/spend");
		const nav = await openMenu(page);
		await nav.getByRole("link", { name: "Merchant cleanup", exact: true }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Merchant cleanup" })).toBeVisible();
		await expect(page).toHaveURL(/\/cleanup/);
	});

	test("#0221 the member has no Merchant cleanup in the menu, and the page says it is for the admin", async ({
		page,
	}) => {
		await openAs(page, "member", "/spend");
		await openMenu(page);
		await expect(
			switchPageNav(page).getByRole("link", { name: "Merchant cleanup", exact: true }),
		).toHaveCount(0);
		await openAs(page, "member", "/cleanup");
		await expect(page.getByText("This page is for the admin")).toBeVisible();
		await expect(page.getByRole("button", { name: "Skip" })).toHaveCount(0);
	});

	test("#0222 with nothing to clean up the page says so", async ({ page }) => {
		await openCleanup(page, "empty");
		await expect(page.getByText("Nothing to clean up")).toBeVisible();
		await expect(page.getByRole("button", { name: "Skip" })).toHaveCount(0);
	});

	test("#0223 one name to clean up shows one step, with bank text and no Back", async ({ page }) => {
		await openCleanup(page, "one");
		await expect(step(page, "1 of 1")).toBeVisible();
		await expect(lines(page).getByText(/COBWEB SUBSCRIPTION BOX #1021/)).toBeVisible();
		await expect(page.getByRole("button", { name: "Back" })).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Save and finish" })).toBeVisible();
	});

	test("#0224 Skip moves on without saving, Back returns to the step, and the worst name comes first", async ({
		page,
	}) => {
		await openCleanup(page, "list");
		await expect(step(page, "1 of 4")).toBeVisible();
		await expect(lines(page).getByText(/MOONLIT MARKET #4412/)).toBeVisible();
		await page.getByRole("button", { name: "Skip" }).click();
		await expect(step(page, "2 of 4")).toBeVisible();
		await expect(lines(page).getByText(/COBWEB SUBSCRIPTION BOX #1021/)).toBeVisible();
		await page.getByRole("button", { name: "Back" }).click();
		await expect(step(page, "1 of 4")).toBeVisible();
		await expect(page.getByText("You skipped this one.")).toBeVisible();
	});

	test("#0225 Save with also apply to earlier entries writes one name and says how many entries changed", async ({
		page,
	}) => {
		await openCleanup(page, "one");
		await page.getByLabel("Name for this place").fill("Cobweb Subscription Box");
		await page.getByRole("checkbox", { name: "Also apply to earlier entries" }).check();
		await page.getByRole("button", { name: "Save and finish" }).click();
		await expect(page.getByText("Saved Cobweb Subscription Box.")).toBeVisible();
		await expect(page.getByText("Applied to 3 entries.")).toBeVisible();
		await expect(page.getByRole("heading", { name: "All done" })).toBeVisible();
		await expect(page.getByText("You named 1 place.")).toBeVisible();
	});

	test("#0226 another person's private place is never named on the page", async ({ page }) => {
		await openCleanup(page, "list");
		for (let i = 0; i < 4; i++) {
			await expect(page.getByText(/SECRET/i)).toHaveCount(0);
			await page.getByRole("button", { name: "Skip", exact: true }).click();
		}
		await expect(page.getByText(/SECRET/i)).toHaveCount(0);
	});
});
