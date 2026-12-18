import { expect, test, type Page } from "@playwright/test";
import { accountFootLink, accountPageLists, openMenuPanel } from "./support/menu";
import { openAs } from "./support/people";

/**
 * "Monthly recap": its row on the Account page (for both people) and the page it opens: a month set against the average of the
 * months before it, the sections it shows, and the owner filter. The demo's own household; no network is used.
 */
async function openRecap(page: Page, who: "admin" | "member"): Promise<void> {
	await openAs(page, who, "/spend");
	await openMenuPanel(page);
	await accountFootLink(page).click();
	await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
	await accountPageLists(page).getByRole("link", { name: "Monthly recap", exact: true }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Monthly recap" })).toBeVisible();
}

test.describe("monthly recap", { tag: ["@account-page"] }, () => {
	for (const who of ["admin", "member"] as const) {
		test(`#0738 ${who} opens Monthly recap from the Account page and sees the sections`, async ({ page }) => {
			await openRecap(page, who);
			for (const name of ["By envelope", "By store", "Who spent it"]) {
				await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
			}
		});
	}

	test("#0739 choosing one person says so and leaves nothing to split", async ({ page }) => {
		await openRecap(page, "admin");
		await page.getByLabel("Whose spending").selectOption({ label: "Morticia" });
		await expect(page.getByText("Showing one person's spending only")).toBeVisible();
		// The split has nothing to say about one person: no "Everyone" intro, and the note replaces it.
		await expect(page.getByText("Each person's spending, and the household's own")).toHaveCount(0);
	});
});
