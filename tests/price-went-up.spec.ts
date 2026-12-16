import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test, type Locator } from "@playwright/test";
import { flagsCard, openFlags, remindedLine, undoButton } from "./support/flags";

// The "The price went up" flag: a Recurring subscription or fixed bill whose newest posted charge cost at least $1.00 and 5% more
// than the one before. The demo plants one: Gargoyle Gazette, $9.99 on Nov 2, then $12.99 on Dec 2. Numbers #0460 and up; tagged
// @flags (they always run) and @price-up (left out of runs against an app without the rule).

const GAZETTE = /^The price went up/;
const gazette = (card: Locator): Locator =>
	card.locator("li, article, div").filter({ hasText: "Gargoyle Gazette went from" }).last();

test.describe("the price went up flag", { tag: ["@flags", "@price-up"] }, () => {
	test("#0460 the Flags card says which item, the old and new price, and the rise, in words", async ({
		page,
	}) => {
		const card = await openFlags(page);
		await expect(card.getByRole("heading", { level: 3, name: GAZETTE })).toBeVisible();
		await expect(card).toContainText(
			"Gargoyle Gazette went from $9.99 to $12.99 (up $3.00, 30%), compared with the charge on Mon, Nov 2.",
		);
		await expect(card).toContainText("Worth a look");
	});

	test("#0461 both people see it, with the name, because nothing about it is private", async ({ page }) => {
		const card = await openFlags(page, "member");
		await expect(card).toContainText("Gargoyle Gazette went from $9.99 to $12.99");
	});

	test("#0462 It's fine hides it with an Undo, and Undo brings it back", async ({ page }) => {
		const card = await openFlags(page);
		await expect(gazette(card)).toBeVisible();
		// The admin's "It's fine" reads "No, just this time" once the app asks to update the recurring amount.
		await card.getByRole("button", { name: /^(It's fine|No, just this time): The price went up/ }).click();
		await expect(card.getByRole("heading", { level: 3, name: GAZETTE })).toHaveCount(0);
		await undoButton(card).first().click();
		await expect(card.getByRole("heading", { level: 3, name: GAZETTE })).toBeVisible();
	});

	test("#0463 Remind me in a week hides it too, with the day it comes back", async ({ page }) => {
		const card = await openFlags(page);
		await card.getByRole("button", { name: /^Remind me in a week: The price went up/ }).click();
		await expect(card.getByRole("heading", { level: 3, name: GAZETTE })).toHaveCount(0);
		await expect(remindedLine(card, "The price went up")).toBeVisible();
	});

	test("#0464 no automated accessibility violations found on the Flags card with the flag", async ({
		page,
	}) => {
		const card = await openFlags(page);
		await expect(card.getByRole("heading", { level: 3, name: GAZETTE })).toBeVisible();
		await expectNoA11yViolations(page);
		await expect(flagsCard(page)).toBeVisible();
	});
});
