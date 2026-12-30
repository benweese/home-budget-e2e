import { expect, test } from "@playwright/test";
import { expectAdminPages, openAdminPage } from "./support/menu";
import { openAs } from "./support/people";

/**
 * home-budget's Household setup wizard: the admin's first run at `/setup`, one step at a time (people, bank, paydays,
 * envelopes, settings, then a summary), and the "Finish setting up" note on Can I spend this? while a payday or the weekly
 * amounts are missing. The demo's `?setup=empty|partial|done` starts a household in that state; its writes live in
 * memory and a page load starts over. Locators go by role and label, the words are the page's own.
 */

const EMPTY = "&setup=empty";
const DONE = "&setup=done";
// Only the paychecks are missing, or only the weekly amounts.
const NO_PAY = "&setup=done&recurring=empty";
const NO_ENVELOPES = "&setup=partial";

// Built from parts so no phone-shaped number sits in this file.
const PHONE = ["555", "0142"].join("");

const step = (page: import("@playwright/test").Page, name: string) =>
	page.getByRole("heading", { level: 2, name, exact: true });

test.describe("the Household setup wizard", () => {
	test("#0728 a new household goes through every step to a summary that says the steps are done but settings are still missing", async ({
		page,
	}) => {
		await openAs(page, "admin", "/setup", EMPTY);
		await expect(page.getByRole("heading", { level: 1, name: "Household setup" })).toBeVisible();
		await expect(page.getByText(/^Step 1 of 6\./)).toBeVisible();
		await expect(step(page, "Who is in the household")).toBeVisible();
		await expect(page.getByText("Gomez (you, the admin)")).toBeVisible();
		await page.getByRole("button", { name: "Skip for now" }).click();

		// The bank: the same token form the Settings page has.
		await expect(step(page, "Bank connection")).toBeFocused();
		await page.getByLabel("SimpleFIN setup token").fill("aGVsbG8gd29ybGQgdG9rZW4gaGVyZQ");
		await page.getByRole("button", { name: /^Connect/ }).click();
		await expect(page.getByText("The bank is connected. You can go on.")).toBeVisible();
		await page.getByRole("button", { name: "Next", exact: true }).click();

		// A paycheck, saved through the Recurring page's own rules.
		await expect(step(page, "Paydays")).toBeFocused();
		await page.getByLabel("Next payday").fill("2026-12-11");
		await page.getByLabel("Amount of each paycheck").fill("2100");
		await page.getByRole("button", { name: "Add this paycheck" }).click();
		await expect(page.getByRole("status").filter({ hasText: "Paycheck added" })).toBeVisible();
		await page.getByRole("button", { name: "Next", exact: true }).click();

		// The three weekly envelopes.
		await expect(step(page, "Envelopes")).toBeFocused();
		await page.getByLabel("Groceries, each week").fill("225");
		await page.getByLabel("Shopping, each week").fill("90");
		await page.getByLabel("Eating out, each week").fill("75");
		await page.getByRole("button", { name: "Save weekly amounts" }).click();
		await expect(page.getByRole("status").filter({ hasText: "Weekly amounts saved" })).toBeVisible();
		await page.getByRole("button", { name: "Next", exact: true }).click();

		// The three numbers the app needs, saved from today.
		await expect(step(page, "Settings")).toBeFocused();
		await page.getByLabel("Household time zone").fill("America/Chicago");
		await page.getByLabel("Cushion in dollars").fill("500");
		await page.getByLabel("Escrow in dollars").fill("1500");
		await page.getByRole("button", { name: "Save and next" }).click();

		await expect(step(page, "All set")).toBeVisible();
		// A new database also lacks settings the wizard never asks for, so it does not say "Everything is set up".
		await expect(
			page.getByText(
				"All five steps are done, but the app is not fully set up yet: some settings still need a value.",
			),
		).toBeVisible();
		await expect(page.getByText(/other settings still need a value: /)).toBeVisible();
		await expect(page.getByText("Everything is set up.", { exact: false })).toHaveCount(0);
		await expect(page.getByText("5 of 5 steps are done.").first()).toBeVisible();
		// No link to another page here: the sidebar reaches them.
		await expect(page.getByRole("main").getByRole("link")).toHaveCount(0);
	});

	test("#0729 every step can be skipped and entered again, and Back goes to the step before", async ({
		page,
	}) => {
		await openAs(page, "admin", "/setup", EMPTY);
		const skip = page.getByRole("button", { name: "Skip for now" });
		await skip.click();
		await page.getByRole("button", { name: "Back", exact: true }).click();
		await expect(step(page, "Who is in the household")).toBeFocused();
		for (const name of ["Bank connection", "Paydays", "Envelopes", "Settings"]) {
			await skip.click();
			await expect(step(page, name)).toBeVisible();
		}
		await skip.click();
		// Nothing was saved, and the summary says so in words, with a way back to any step.
		await expect(step(page, "All set")).toBeVisible();
		await expect(
			page.getByText(
				"Some steps are still to do. Open one from the list to finish it, or come back any time.",
			),
		).toBeVisible();
		await page.getByRole("button", { name: "Open step 3: Paydays" }).click();
		await expect(step(page, "Paydays")).toBeFocused();
		await expect(page.getByText("No paycheck is set up yet.")).toBeVisible();
	});

	test("#0730 a mistake is said on its field, with focus there and what was typed kept", async ({ page }) => {
		await openAs(page, "admin", "/setup", EMPTY);
		for (let i = 0; i < 2; i += 1) await page.getByRole("button", { name: "Skip for now" }).click();
		await expect(step(page, "Paydays")).toBeVisible();
		await page.getByLabel("Next payday").fill("2026-12-11");
		await page.getByRole("button", { name: "Add this paycheck" }).click();
		const amount = page.getByLabel("Amount of each paycheck");
		await expect(amount).toBeFocused();
		await expect(page.getByText("Enter an amount in dollars and cents, like 12.50.")).toBeVisible();
		await expect(page.getByLabel("Next payday")).toHaveValue("2026-12-11");
		// Nothing was added: the list of paychecks still has none.
		await expect(page.getByText("No paycheck is set up yet.")).toBeVisible();
	});

	test("#0731 the admin's phone number is saved but never shown back", async ({ page }) => {
		await openAs(page, "admin", "/setup", EMPTY);
		await page.getByLabel("Admin's phone number").fill(PHONE);
		await page.getByRole("button", { name: "Save and next" }).click();
		await expect(step(page, "Bank connection")).toBeVisible();
		await page.getByRole("button", { name: "Back", exact: true }).click();
		await expect(page.getByText("A number ending in 42")).toBeVisible();
		await expect(page.getByLabel("Admin's phone number")).toHaveValue("");
		await expect(page.locator("body")).not.toContainText(PHONE);
	});

	test("#0732 a household that is already set up shows every step done, and the last step says everything is set up", async ({
		page,
	}) => {
		await openAs(page, "admin", "/setup", DONE);
		await expect(page.getByText("5 of 5 steps are done.").first()).toBeVisible();
		await expect(page.getByRole("button", { name: "Review step 4: Envelopes" })).toBeVisible();
		await expect(page.getByText("To do", { exact: true })).toHaveCount(0);
		await page.getByRole("button", { name: "Skip for now" }).click();
		for (const name of ["Bank connection", "Paydays", "Envelopes", "Settings"]) {
			await expect(step(page, name)).toBeVisible();
			await page.getByRole("button", { name: /^(Next|Skip for now)$/ }).click();
		}
		await expect(step(page, "All set")).toBeVisible();
		await expect(
			page.getByText("Everything is set up. Use the menu to open Can I spend this? or the Lynx Ledger."),
		).toBeVisible();
		await expect(page.getByText(/still need a value/)).toHaveCount(0);
	});

	test("#0733 the Member is told the page is for the admin and sees none of the household", async ({
		page,
	}) => {
		await openAs(page, "member", "/setup", EMPTY);
		await expect(page.getByRole("heading", { level: 1, name: "This page is for the admin" })).toBeVisible();
		await expect(page.getByRole("heading", { level: 2 })).toHaveCount(0);
		await expect(page.getByRole("main").getByText("Gomez")).toHaveCount(0);
		await expect(page.getByLabel("Admin's phone number")).toHaveCount(0);
	});

	test("#0734 the Account page lists Household setup for the admin only, and its row opens the wizard", async ({
		page,
	}) => {
		await openAs(page, "admin", "/spend", EMPTY);
		await openAdminPage(page, "Household setup");
		await expect(page.getByRole("heading", { level: 1, name: "Household setup" })).toBeVisible();
		await openAs(page, "member", "/spend", EMPTY);
		await expectAdminPages(page, { has: [], lacks: ["Household setup"] });
	});

	test("#0735 Can I spend this? offers the admin of a new household the steps, and the Member and a set-up household nothing", async ({
		page,
	}) => {
		await openAs(page, "admin", "/spend", EMPTY);
		await expect(page.getByText("Finish setting up")).toBeVisible();
		await expect(page.getByText(/Still to do: paydays and envelopes/)).toBeVisible();
		await page.getByRole("link", { name: "Open the setup steps" }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Household setup" })).toBeVisible();

		await openAs(page, "admin", "/spend", DONE);
		await expect(page.getByRole("button", { name: "Check" })).toBeVisible();
		await expect(page.getByText("Finish setting up")).toHaveCount(0);

		await openAs(page, "member", "/spend", EMPTY);
		await expect(page.getByRole("button", { name: "Check" })).toBeVisible();
		await expect(page.getByText("Finish setting up")).toHaveCount(0);
	});

	test("#0737 Not now puts the Finish setting up note away on this device, on the dashboard too", async ({
		page,
	}) => {
		await openAs(page, "admin", "/spend", NO_PAY);
		await expect(page.getByText("Finish setting up")).toBeVisible();
		await page.getByRole("button", { name: "Not now" }).click();
		await expect(page.getByText("Finish setting up")).toHaveCount(0);
		await expect(page.getByRole("main")).toBeFocused();
		// The same tab, another page: it stays away.
		await openAs(page, "admin", "/dashboard", NO_PAY);
		await expect(page.getByRole("main")).toBeVisible();
		await expect(page.getByText("Finish setting up")).toHaveCount(0);
		// A new tab on the same device: it stays away (it is kept per device, until something different is missing).
		const fresh = await page.context().newPage();
		await openAs(fresh, "admin", "/spend", NO_PAY);
		await expect(fresh.getByRole("main")).toBeVisible();
		await expect(fresh.getByText("Finish setting up")).toHaveCount(0);
	});

	test("#0935 Don't ask about envelopes saves that for the household and says so", async ({ page }) => {
		await openAs(page, "admin", "/spend", NO_ENVELOPES);
		await expect(page.getByText(/Still to do: envelopes/)).toBeVisible();
		// Only the weekly amounts are missing, so there is nothing to put away on this device alone.
		await expect(page.getByRole("button", { name: "Not now" })).toHaveCount(0);
		await page.getByRole("button", { name: "Don't ask about envelopes" }).click();
		await expect(
			page.getByRole("status").filter({ hasText: "Setup won't ask about envelopes again." }),
		).toBeFocused();
		await expect(page.getByText("Finish setting up")).toHaveCount(0);
	});
});
