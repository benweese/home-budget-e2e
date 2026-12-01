import { NOW, openDashboard } from "./support/partner";
import { expect, testDemoWrites as test } from "./support/fixtures";

// The dashboard's one write: Add a charge. A new local Worker and database copy for the test.

test.describe("Dashboard: Add a charge", { tag: "@dashboard" }, () => {
	test("#0069 Add a charge: the admin's charge lowers the envelope and stays after a reload", async ({
		page,
	}) => {
		await openDashboard(page, { as: "gomez", now: NOW.thursday });
		const form = page.getByRole("region", { name: "Add a charge" });
		await form.getByLabel("Amount").fill("20");
		await form.getByLabel("What is it?").fill("garden hose");
		await form.getByLabel("Which envelope?").selectOption({ label: "Groceries" });
		await form.getByRole("button", { name: "Add charge" }).click();
		const cards = page.getByRole("region", { name: "Envelopes this week" });
		await expect(cards).toContainText("$107.60 left");
		await page.reload();
		await expect(cards).toContainText("$107.60 left");
	});
});
