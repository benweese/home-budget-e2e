import { Buffer } from "node:buffer";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { openMenu, pageLink as menuLink } from "./support/menu";
import { openAs, type Who } from "./support/people";

/**
 * Receipts (`/receipts`): a photo or PDF read into a form that a person checks before it counts. It reads the demo's Addams household
 * (`?receipts=list`): "Crypt Hardware" waiting to be checked, "Spooky Toys" saved and attached to its charge, and "Old Apothecary",
 * whose one item doesn't add up to its total. The demo's "reading" of any file is the same made-up receipt. Tagged `@receipts`:
 * playwright.config.ts leaves them out against an app without the page (RECEIPTS=1 runs them).
 */
const PEOPLE: readonly Who[] = ["admin", "member"];
const LIST = "&receipts=list";
/** A file that is a PDF by its first bytes, which is all the demo checks. */
const PDF = { name: "slip.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 x") };

const card = (page: Page, store: string): Locator =>
	page
		.getByRole("listitem")
		.filter({ has: page.getByRole("heading", { level: 3, name: store, exact: true }) });

async function openList(page: Page, who: Who, extra = LIST): Promise<void> {
	await openAs(page, who, "/receipts", extra);
	await expect(page.getByRole("heading", { level: 1, name: "Receipts" })).toBeVisible();
	await expect(page.getByRole("heading", { level: 2, name: "Add a receipt" })).toBeVisible();
}

test.describe("Receipts", { tag: "@receipts" }, () => {
	test("#4485 it is a page in the menu for both people", async ({ page }) => {
		for (const who of PEOPLE) {
			await openAs(page, who, "/spend", LIST);
			const nav = await openMenu(page);
			await menuLink(nav, "Receipts").click();
			await expect(page).toHaveURL(/\/receipts/);
			await expect(page.getByRole("heading", { level: 1, name: "Receipts" })).toBeVisible();
		}
	});

	test("#4486 the ones to check and the saved ones are listed, with what doesn't add up said in words", async ({
		page,
	}) => {
		await openList(page, "member");
		await expect(page.getByRole("heading", { level: 2, name: "To check" })).toBeVisible();
		await expect(card(page, "Crypt Hardware")).toContainText("$42.10");
		await expect(card(page, "Spooky Toys")).toContainText("Paid by:");
		await expect(card(page, "Old Apothecary")).toContainText(
			"The lines and tax add up to $15.00, $3.99 less than the total of $18.99.",
		);
	});

	test("#4487 a file that is added is read, checked by a person, and only then saved", async ({ page }) => {
		await openList(page, "member", "&receipts=empty");
		await page.getByLabel("Photo or PDF of the receipt").setInputFiles(PDF);
		await expect(page.getByRole("heading", { level: 2, name: "Check this receipt" })).toBeVisible();
		await expect(page.getByLabel("Store")).toHaveValue("Crypt Hardware");
		await expect(page.getByLabel("Receipt or order number")).toHaveValue("CH-31");
		await expect(page.getByRole("group", { name: "Item 2" })).toBeVisible();
		await page.getByRole("button", { name: "Looks right, save", exact: true }).click();
		await expect(page.getByText("Saved.").first()).toBeVisible();
		await expect(card(page, "Crypt Hardware")).toBeVisible();
	});

	test("#4488 typing one in puts each mistake on its field, and items that don't add up need the box ticked", async ({
		page,
	}) => {
		await openList(page, "admin", "&receipts=empty");
		await page.getByRole("button", { name: "Type one in", exact: true }).click();
		await page.getByRole("button", { name: "Save the receipt", exact: true }).click();
		await expect(page.getByRole("heading", { name: "There is a problem" })).toBeVisible();

		await page.getByLabel("Store").fill("Night Market");
		await page.getByLabel("Day", { exact: true }).fill("2026-12-01");
		await page.getByLabel("Total", { exact: true }).fill("5.00");
		await page.getByLabel("What it was").fill("Candle");
		await page.getByLabel("Price").fill("4.00");
		await expect(page.getByText("$1.00 less than the total of $5.00")).toBeVisible();
		await page.getByRole("button", { name: "Save the receipt", exact: true }).click();
		await page.getByRole("checkbox", { name: "Save it even though it doesn't add up" }).check();
		await page.getByRole("button", { name: "Save the receipt", exact: true }).click();
		await expect(card(page, "Night Market")).toContainText("less than the total");
	});

	test("#4489 removing asks first", async ({ page }) => {
		await openList(page, "admin");
		await page.getByRole("button", { name: /^Remove: Spooky Toys/ }).click();
		await expect(page.getByText("Remove this receipt?")).toBeVisible();
		await page.getByRole("button", { name: /^Yes, remove it: Spooky Toys/ }).click();
		await expect(page.getByText("Removed.").first()).toBeVisible();
		await expect(card(page, "Spooky Toys")).toHaveCount(0);
	});
});
