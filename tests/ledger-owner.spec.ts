import { expect, test } from "@playwright/test";
import { addButton, entry, entryRow, openLedger, showDay } from "./support/ledger";

/**
 * Whose a transaction is, on the Lynx Ledger: it can be picked when adding one and changed while it is Planned or Charged.
 * Once the bank shows it (Pending or Posted) the card used decides, so the field is closed with its reason. Tagged @ledger.
 */
test.describe("the Lynx Ledger: whose it is", { tag: "@ledger" }, () => {
	test("#5327 a charge can be added for the other person, and says so", async ({ page }) => {
		await openLedger(page, "admin");
		await addButton(page).click();
		await page.getByLabel("Amount").fill("6.40");
		await page.getByLabel("What is it?").fill("Test tea");
		await page.getByLabel("Whose is it?").selectOption({ label: "Morticia" });
		await page.getByRole("button", { name: "Add transaction" }).click();
		await expect(page.getByText(/^Added\. Test tea, .*Thu Dec 3, for Morticia\./)).toBeVisible();
		await expect(entryRow(page, "Test tea")).toContainText("Morticia");
		// The next one starts on the person adding again.
		await expect(page.getByLabel("Whose is it?").locator("option:checked")).toHaveText("Gomez");
	});

	test("#5328 a charged line can be given to the other person, and Undo gives it back", async ({ page }) => {
		await openLedger(page, "admin");
		await entry(page, "Lurch Hardware", "$32.10").click();
		await page.getByLabel("Whose is it?").selectOption({ label: "Morticia" });
		await page.getByRole("button", { name: "Save changes" }).click();
		await expect(page.getByText(/It is Morticia's now\./)).toBeVisible();
		await expect(entryRow(page, "Lurch Hardware", "$32.10")).toContainText("Morticia");
		await page.getByRole("button", { name: "Undo editing Lurch Hardware" }).click();
		await expect(page.getByText("Undone. Lurch Hardware is back as it was.")).toBeVisible();
		await expect(entryRow(page, "Lurch Hardware", "$32.10")).not.toContainText("Morticia");
	});

	test("#5329 on a pending line the field is closed, and says the card decides", async ({ page }) => {
		await openLedger(page, "admin");
		await showDay(page, "2026-12-02", "Wed Dec 2");
		await entry(page, "The Raven's Roost").click();
		const whose = page.getByLabel("Whose is it?");
		await expect(whose).toBeDisabled();
		await expect(whose).toHaveAccessibleDescription(
			"Pending, posted and bank charges follow the card used, so this can't be changed here.",
		);
	});
});
