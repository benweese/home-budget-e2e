import { expect, test, type Locator, type Page } from "@playwright/test";
import { openAs, type Who } from "./support/people";

/**
 * Christmas's buyer list, on the page's "Buyers" section: the admin adds, renames, removes and restores who buys gifts; a Member
 * reads the names. A removed buyer is offered for nothing new and keeps what was recorded under it. Everything here is made up
 * (the demo's `?christmas=list|tagged`), and each test stays on one page load, so the demo keeps what it saved. Tagged
 * `@christmas-buyers`: playwright.config.ts leaves them out against an app without the list (CHRISTMAS_BUYERS=1 runs them).
 */
const button = (page: Page, name: string | RegExp): Locator =>
	page.getByRole("button", { name, exact: typeof name === "string" });

const buyer = (page: Page, name: string): Locator =>
	page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3, name, exact: true }) });

const picker = (page: Page): Locator => page.getByRole("combobox", { name: "Who is buying it?" });

async function open(page: Page, who: Who, scenario = "list"): Promise<void> {
	await openAs(page, who, "/christmas", `&christmas=${scenario}`);
	await expect(page.getByRole("heading", { level: 2, name: "Budget and spending" })).toBeVisible();
}

async function addGift(page: Page): Promise<void> {
	await button(page, "Wishlist").click();
	await button(page, "Add a gift").click();
}

test.describe("Christmas buyer list", { tag: ["@christmas", "@christmas-buyers"] }, () => {
	test("#5323 the admin adds a buyer with a Ledger tag, and a new gift can take it", async ({ page }) => {
		await open(page, "admin");
		await button(page, "Buyers").click();
		await button(page, "Add a buyer").click();
		await page.getByRole("textbox", { name: "Name", exact: true }).fill("Cousin Itt");
		await page.getByRole("textbox", { name: "Ledger tag" }).fill("itt");
		await button(page, "Save").click();
		await expect(buyer(page, "Cousin Itt")).toContainText("Ledger tag: #itt");
		await addGift(page);
		await picker(page).selectOption({ label: "Cousin Itt" });
	});

	test("#5324 a removed buyer leaves the pickers, keeps its spending and can be restored", async ({
		page,
	}) => {
		await open(page, "admin");
		const santa = buyer(page, "Santa");
		await expect(santa).toContainText("$75.00");
		await button(page, "Buyers").click();
		await button(page, "Remove: Santa").click();
		await button(page, "Yes, remove it: Santa").click();
		await expect(page.getByRole("heading", { level: 2, name: "Removed buyers" })).toBeVisible();
		await button(page, "Dashboard").click();
		await expect(santa).toContainText("Removed from the buyer list.");
		await expect(santa).toContainText("$75.00");
		await addGift(page);
		await expect(picker(page).getByRole("option", { name: "Family" })).toBeAttached();
		await expect(picker(page).getByRole("option", { name: "Santa", exact: true })).toHaveCount(0);
		await button(page, "Cancel").click();
		await button(page, "Buyers").click();
		await button(page, "Restore: Santa").click();
		await expect(button(page, "Remove: Santa")).toBeVisible();
	});

	test("#5325 the admin renames a buyer, and a name already listed is refused", async ({ page }) => {
		await open(page, "admin");
		await button(page, "Buyers").click();
		await button(page, "Change: Fund").click();
		const name = page.getByRole("textbox", { name: "Name", exact: true });
		await name.fill("santa");
		await button(page, "Save the changes").click();
		await expect(page.getByText("Another buyer already has that name.").first()).toBeVisible();
		await name.fill("Uncle Fester");
		await button(page, "Save the changes").click();
		await expect(buyer(page, "Uncle Fester")).toBeVisible();
		await expect(buyer(page, "Fund")).toHaveCount(0);
	});

	test("#5326 a Member reads the names, with no tags and no way to change them", async ({ page }) => {
		await open(page, "member", "tagged");
		await button(page, "Buyers").click();
		await expect(buyer(page, "Uncle Fester")).toBeVisible();
		await expect(buyer(page, "Uncle Fester")).not.toContainText("#");
		await expect(button(page, "Add a buyer")).toHaveCount(0);
		await expect(button(page, /^(Change|Remove|Restore): /)).toHaveCount(0);
	});
});
