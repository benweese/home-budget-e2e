import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test, type Locator } from "@playwright/test";
import { flagsCard, openFlags, remindedLine, stillGoingButtons, undoButton } from "./support/flags";

// The "Probably ended?" flag: a Recurring bill or subscription that has gone unpaid three times running. The demo plants one:
// Vulture club dues, due on the 14th, nothing posted for Sep 14, Oct 14 or Nov 14. Numbers #0738 and up (giving the bill its last day is covered by the app's component tests: the demo's Recurring page has no such item); tagged @flags (they always
// run) and @probably-ended (left out of runs against an app without the rule).

const ENDED = /^Probably ended\?/;
const dues = (card: Locator): Locator =>
	card.locator("li, article, div").filter({ hasText: "Vulture club dues" }).last();

test.describe("the probably-ended flag", { tag: ["@flags", "@probably-ended"] }, () => {
	test("#0738 the Flags card says which bill, how many times and the days, in words", async ({ page }) => {
		const card = await openFlags(page);
		await expect(card.getByRole("heading", { level: 3, name: ENDED })).toBeVisible();
		await expect(card).toContainText(
			"Vulture club dues (about $61.25) hasn't shown up the last 3 times it should have, from Mon, Sep 14 to Sat, Nov 14. It may have ended.",
		);
		await expect(card).toContainText("Just so you know");
	});

	test("#0739 the admin can answer Yes, it ended or No, it's still going", async ({ page }) => {
		const card = await openFlags(page);
		await expect(card.getByRole("button", { name: /^Yes, it ended: Probably ended\?/ })).toBeVisible();
		await expect(stillGoingButtons(card)).toHaveCount(1);
	});

	test("#0740 a Member sees the flag with the usual two answers only, and No, it's still going hides it with an Undo", async ({
		page,
	}) => {
		const member = await openFlags(page, "member");
		await expect(member.getByRole("button", { name: /^Yes, it ended/ })).toHaveCount(0);
		const card = await openFlags(page);
		await expect(dues(card)).toBeVisible();
		await stillGoingButtons(card).click();
		await expect(card.getByRole("heading", { level: 3, name: ENDED })).toHaveCount(0);
		await undoButton(card).first().click();
		await expect(card.getByRole("heading", { level: 3, name: ENDED })).toBeVisible();
	});

	test("#0741 Remind me in a week hides it too, with the day it comes back", async ({ page }) => {
		const card = await openFlags(page);
		await card.getByRole("button", { name: /^Remind me in a week: Probably ended\?/ }).click();
		await expect(card.getByRole("heading", { level: 3, name: ENDED })).toHaveCount(0);
		await expect(remindedLine(card, "Probably ended?")).toBeVisible();
	});

	test("#0742 no automated accessibility violations found on the Flags card with the flag", async ({
		page,
	}) => {
		const card = await openFlags(page);
		await expect(card.getByRole("heading", { level: 3, name: ENDED })).toBeVisible();
		await expectNoA11yViolations(page);
		await expect(flagsCard(page)).toBeVisible();
	});
});
