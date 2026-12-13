import { expect, test, type Page } from "@playwright/test";
import { openLedger } from "./support/ledger";
import { openFlags } from "./support/flags";

/**
 * "Update the recurring amount from now on?" after a planned date's amount changes on the Lynx Ledger. Tagged @ledger. Every
 * page load starts the demo over. The question is the admin's: only the admin changes the Recurring page.
 */
test.describe("the Lynx Ledger: update the recurring amount from now on?", { tag: "@ledger" }, () => {
	/** The first planned line of a recurring item that is not the mortgage's. */
	const firstBill = (page: Page) =>
		page.getByRole("button", { name: /^Edit this one: (?!Mortgage)/ }).first();
	const question = (page: Page) => page.getByText("Update the recurring amount from now on?");
	const yes = (page: Page) => page.getByRole("button", { name: "Yes, update the recurring amount" });
	const no = (page: Page) => page.getByRole("button", { name: "No, just this time" });

	async function saveNewAmount(page: Page): Promise<void> {
		await firstBill(page).click();
		await page.getByLabel("Amount").fill("987.65");
		await page.getByRole("button", { name: /^(Save for this date only|Set this month's amount)$/ }).click();
	}

	test("#0300 the admin is asked after a new amount, with two 44px answers and focus on the status line", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await saveNewAmount(page);
		await expect(question(page)).toBeVisible();
		await expect(page.getByText(/^This date is now .*987\.65\. The recurring amount is /)).toBeVisible();
		await expect(yes(page)).toBeVisible();
		await expect(no(page)).toBeVisible();
		for (const button of [yes(page), no(page)]) {
			const box = await button.boundingBox();
			expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
		}
		await expect(
			page
				.getByRole("status")
				.filter({ hasText: /this date only/i })
				.first(),
		).toBeFocused();
	});

	test("#0301 No, just this time keeps this date's amount, says so, and the question is gone", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await saveNewAmount(page);
		await no(page).click();
		await expect(
			page.getByText("Kept for this date only. The recurring amount is unchanged.").first(),
		).toBeVisible();
		await expect(question(page)).toHaveCount(0);
		await expect(page.getByRole("button", { name: /^Edit this one: .*987\.65/ }).first()).toBeVisible();
	});

	test("#0302 the Member is not asked", async ({ page }) => {
		await openLedger(page, "member");
		await saveNewAmount(page);
		await expect(page.getByRole("button", { name: "Put it back", exact: true })).toBeVisible();
		await expect(question(page)).toHaveCount(0);
		await expect(yes(page)).toHaveCount(0);
	});

	test(
		"#0487 a price that went up asks the admin the same question, with Yes and No, just this time",
		{ tag: "@price-up" },
		async ({ page }) => {
			const card = await openFlags(page, "admin");
			const answers = card.getByRole("button", { name: /: The price went up/ });
			await expect(answers.filter({ hasText: "Yes, update the recurring amount" })).toHaveCount(1);
			await expect(answers.filter({ hasText: "No, just this time" })).toHaveCount(1);
			await expect(answers.filter({ hasText: "Remind me in a week" })).toHaveCount(1);
			const box = await answers.filter({ hasText: "Yes, update the recurring amount" }).boundingBox();
			expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
		},
	);

	test(
		"#0488 the Member's price flag keeps the usual two answers",
		{ tag: "@price-up" },
		async ({ page }) => {
			const card = await openFlags(page, "member");
			const answers = card.getByRole("button", { name: /: The price went up/ });
			await expect(answers.filter({ hasText: "It's fine" })).toHaveCount(1);
			await expect(answers.filter({ hasText: "Remind me in a week" })).toHaveCount(1);
			await expect(answers.filter({ hasText: "Yes, update the recurring amount" })).toHaveCount(0);
		},
	);

	test(
		"#0303 the question fits a phone at 320px wide with no sideways scroll",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 700 });
			await openLedger(page, "admin");
			await saveNewAmount(page);
			await expect(question(page)).toBeVisible();
			const scrolls = await page.evaluate(
				() => document.documentElement.scrollWidth > document.documentElement.clientWidth,
			);
			expect(scrolls).toBe(false);
		},
	);
});
