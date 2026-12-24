import { expect, test, type Locator, type Page } from "@playwright/test";
import { openAs, type Who } from "./support/people";

/**
 * Marking gifts bought from a receipt, on the Receipts page. It reads the demo's Addams household with both lists on
 * (`?receipts=list&christmas=list`): the saved "Spooky Toys" receipt ($32.50 paid: a $22.00 doll and $8.00 rails, plus $2.50 tax) and
 * the seven made-up gifts, of which the Black velvet cloak and the Dynamite plunger are not bought. Tagged `@receipt-gifts`:
 * playwright.config.ts leaves them out against an app without the panel (RECEIPT_GIFTS=1 runs them).
 */
const LISTS = "&receipts=list&christmas=list";
const CLOAK = "Wednesday: Black velvet cloak";

const button = (page: Page, name: string | RegExp): Locator =>
	page.getByRole("button", { name, exact: typeof name === "string" });

const item = (page: Page, number: 1 | 2): Locator =>
	page.getByRole("group", {
		name: number === 1 ? "Item 1: Headless doll, $22.00" : "Item 2: Train set rails, $8.00",
	});

async function openPanel(page: Page, who: Who, lists = LISTS): Promise<void> {
	await openAs(page, who, "/receipts", lists);
	await button(page, /^Mark gifts bought: Spooky Toys/).click();
	await expect(page.getByRole("heading", { level: 2, name: "Gifts from this receipt" })).toBeVisible();
}

test.describe("Gifts from a receipt", { tag: "@receipt-gifts" }, () => {
	test("#4551 a picked gift is bought for its share of what was paid, and the Christmas list shows it", async ({
		page,
	}) => {
		await openPanel(page, "member");
		await item(page, 1).getByLabel("Gift").selectOption({ label: CLOAK });
		await expect(item(page, 1).getByLabel("What it cost")).toHaveValue("23.83");
		await button(page, "Mark as bought").click();
		await expect(page.getByText("Marked 1 gift bought.")).toBeVisible();

		await page.getByRole("link", { name: "See the Christmas list" }).click();
		await button(page, "Wishlist").click();
		const cloak = page
			.getByRole("listitem")
			.filter({ has: page.getByRole("heading", { name: "Black velvet cloak", exact: true }) });
		await expect(cloak).not.toContainText("Not bought yet");
		await expect(cloak).toContainText("$23.83");
		await expect(cloak).toContainText("Spooky Toys");
	});

	test("#4552 no gift is picked for you, and one gift can't be two items", async ({ page }) => {
		await openPanel(page, "admin");
		for (const number of [1, 2] as const) {
			await expect(item(page, number).getByLabel("Gift")).toHaveValue("");
		}
		await button(page, "Mark as bought").click();
		await expect(page.getByText("Pick the gift for at least one item.")).toBeVisible();

		await item(page, 1).getByLabel("Gift").selectOption({ label: CLOAK });
		await item(page, 2).getByLabel("Gift").selectOption({ label: CLOAK });
		await button(page, "Mark as bought").click();
		await expect(page.getByText("That gift is already picked on another item.").first()).toBeVisible();
		await button(page, "Cancel").click();
		await expect(button(page, /^Mark gifts bought: Spooky Toys/)).toBeFocused();
	});

	test("#4553 a closed Christmas says why nothing can be marked", async ({ page }) => {
		await openPanel(page, "admin", "&receipts=list&christmas=closed");
		await expect(page.getByText("Christmas 2026 is closed, so its gifts can't change.")).toBeVisible();
		await button(page, "Back to receipts").click();
		await expect(page.getByRole("heading", { level: 2, name: "Saved" })).toBeVisible();
	});

	test("#4554 Shop and wrap leads to the receipts", async ({ page }) => {
		await openAs(page, "member", "/christmas", "&christmas=list");
		await button(page, "Shop and wrap").click();
		await page.getByRole("link", { name: "Mark gifts bought from a receipt" }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Receipts" })).toBeVisible();
	});
});
