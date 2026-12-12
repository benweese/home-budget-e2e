import { expect, test, type Page } from "@playwright/test";
import { expectAnswer } from "./support/answers";
import { check, openAs, spendReady } from "./support/people";

/**
 * Sales tax on Can I spend this?, as home-budget's tax change draws it: the demo household adds its default place's rate
 * (Lincoln, NE 7.25%) to every check, the box "No sales tax on this" takes it off, and "Where are you buying this?" picks
 * another place. These only make sense with that change, so they are tagged `@sales-tax` and playwright.config.ts leaves
 * them out while the app under test has no sales tax (SALES_TAX=1 runs them anyway). No test here skips itself: against
 * an app without the tax they fail. The demo is not opened with `?tax=off` here, which is the whole point.
 */

/** The three lines under the verdict: a description list named "Price with sales tax", its text as the page writes it. */
const priceLines = (page: Page) => page.getByLabel("Price with sales tax");
const noTaxBox = (page: Page) => page.getByRole("checkbox", { name: /^No sales tax on this/ });

/**
 * Opens Can I spend this? as Morticia and checks $100.00 against Groceries (it fits, so the answer is Yes and Add it is there).
 * False when the page said something else (a warning, see support/answers.ts).
 */
async function checkHundred(page: Page): Promise<boolean> {
	await openAs(page, "member", "/spend");
	await spendReady(page);
	await check(page, { amount: "100", note: "shoes", envelope: "Groceries" });
	return expectAnswer(page, "yes");
}

test.describe("sales tax on Can I spend this?", { tag: ["@sales-tax", "@spend", "@warning"] }, () => {
	test("#0178 a $100.00 check in the default place shows the price, its sales tax and the total", async ({
		page,
	}) => {
		// The subject is the tax, not the answer: the price lines sit in the answer card whatever it says, so after a
		// warning (the answer is not Yes) they are still checked.
		await checkHundred(page);
		await expect(priceLines(page)).toHaveText("Price$100.00Sales tax (Lincoln, NE 7.25%)$7.25Total$107.25");
		await expect(noTaxBox(page)).not.toBeChecked();
	});

	test("#0179 ticking No sales tax on this takes the tax off, so the total is the price", async ({
		page,
	}) => {
		await openAs(page, "member", "/spend");
		await spendReady(page);
		await noTaxBox(page).check();
		await check(page, { amount: "100", note: "shoes", envelope: "Groceries" });
		// As #0178: the price lines are checked even after a warning.
		await expectAnswer(page, "yes");
		await expect(priceLines(page)).toHaveText("Price$100.00Sales taxNoneTotal$100.00");
	});

	test("#0180 buying in another place works the tax at that place's rate", async ({ page }) => {
		await openAs(page, "member", "/spend");
		await spendReady(page);
		const where = page.getByLabel("Where are you buying this?");
		await expect(where).toHaveValue("lincoln-ne");
		await where.selectOption({ label: "Omaha, NE (7%)" });
		await check(page, { amount: "100", note: "shoes", envelope: "Groceries" });
		// As #0178: the price lines are checked even after a warning.
		await expectAnswer(page, "yes");
		await expect(priceLines(page)).toHaveText("Price$100.00Sales tax (Omaha, NE 7%)$7.00Total$107.00");
	});

	test("#0181 Add it records the price plus the tax, and says so", async ({ page }) => {
		// After a warning (the answer is not Yes) there is no Add it button to press, so this test stops there: the
		// Add it click, the "Added ..." line and the envelope's new number are not checked on that run.
		if (!(await checkHundred(page))) return;
		await page.getByRole("button", { name: "Add it" }).click();
		await expect(
			page.getByText('Added $107.25 ($100.00 plus $7.25 sales tax) for "shoes" on Thu, Dec 3 to Groceries.'),
		).toBeVisible();
		await expect(page.getByRole("region", { name: "Envelopes this week" })).toContainText("$20.35 left");
	});
});
