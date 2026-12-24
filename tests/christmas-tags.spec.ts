import { expect, test, type Locator, type Page } from "@playwright/test";
import { openMenu, pageLink as menuLink } from "./support/menu";
import { openAs } from "./support/people";

/**
 * Christmas buyers' name and Ledger tags: the admin names the Fund buyer and gives buyers a `#tag` in Settings; the Christmas page then
 * says the name instead of Fund and counts the tagged Ledger lines. `?christmas=tagged` starts with the name "Uncle Fester" and a tag for
 * each buyer (all made up); `?christmas=list` starts with none. Tagged `@christmas-tags`: playwright.config.ts leaves them out against an
 * app without the feature (CHRISTMAS_TAGS=1 runs them).
 */
const category = (page: Page, name: string): Locator =>
	page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3, name, exact: true }) });

const dashboard = async (page: Page): Promise<void> => {
	await expect(page.getByRole("heading", { level: 2, name: "Budget and spending" })).toBeVisible();
};

test.describe("Christmas buyers' name and tags", { tag: ["@christmas", "@christmas-tags"] }, () => {
	test("#4551 both people see the Fund buyer's name, and bought beside tagged spending", async ({ page }) => {
		for (const who of ["admin", "member"] as const) {
			await test.step(`as ${who}`, async () => {
				await openAs(page, who, "/christmas", "&christmas=tagged");
				await dashboard(page);
				const fester = category(page, "Uncle Fester");
				await expect(fester).toContainText("Gifts bought $0.00");
				await expect(fester).toContainText("Tagged in Ledger $30.00");
				await expect(fester).toContainText("Spent $30.00");
				await expect(category(page, "Fund")).toHaveCount(0);
				// The larger of the two counts, so a gift and its charge are never added together.
				await expect(category(page, "Santa")).toContainText("Spent $90.00");
				await page.getByRole("button", { name: "Wishlist", exact: true }).click();
				await page.getByRole("button", { name: "Add a gift", exact: true }).click();
				await page
					.getByRole("combobox", { name: "Who is buying it?" })
					.selectOption({ label: "Uncle Fester" });
				await expect(page.getByRole("combobox", { name: "Which fund pays?" })).toBeVisible();
			});
		}
	});

	test("#4552 the admin names the Fund buyer in Settings and the Christmas page says it", async ({
		page,
	}) => {
		await openAs(page, "admin", "/settings", "&christmas=list");
		await page.getByRole("button", { name: /^Christmas/ }).click();
		await page.getByRole("button", { name: "Change Christmas: who the Fund buyer is" }).click();
		await page.getByRole("textbox", { name: "Name", exact: true }).fill("Cousin Itt");
		await page.getByRole("button", { name: "Save change", exact: true }).click();
		await expect(page.getByText("Christmas: who the Fund buyer is is now Cousin Itt.")).toBeVisible();
		// By the menu, not a new page load, so the demo keeps what was saved.
		const nav = await openMenu(page);
		await menuLink(nav, "Christmas").click();
		await dashboard(page);
		await expect(category(page, "Cousin Itt")).toBeVisible();
		await expect(category(page, "Fund")).toHaveCount(0);
	});
});
