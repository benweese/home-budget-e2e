import { expect, test, type Locator, type Page } from "@playwright/test";
import { openLedger, showDay } from "./support/ledger";
import { openFlags } from "./support/flags";

/**
 * "Update the recurring amount from now on?" after a planned date's amount changes on the Lynx Ledger. Tagged @ledger. Every
 * page load starts the demo over. The question is the admin's: only the admin changes the Recurring page. A Member's price flag has
 * "Ask the admin to update it" instead (the demo's admin starts with Morticia's ask made, so both sides can be seen).
 */
test.describe("the Lynx Ledger: update the recurring amount from now on?", { tag: "@ledger" }, () => {
	/** The first planned line of a recurring item that is not the mortgage's. */
	const firstBill = (page: Page) =>
		page.getByRole("button", { name: /^Edit this one: (?!Mortgage)/ }).first();
	const question = (page: Page) => page.getByText("Update the recurring amount from now on?");
	const yes = (page: Page) => page.getByRole("button", { name: "Yes, update the recurring amount" });
	const no = (page: Page) => page.getByRole("button", { name: "No, just this time" });

	async function saveNewAmount(page: Page): Promise<void> {
		// A phone shows one day: go to Fri Dec 4, the first day of the demo's week with planned recurring lines.
		await showDay(page, "2026-12-04", "Fri Dec 4");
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
				.filter({ hasText: /every other date are unchanged/i })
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

	/** The Flags card's Gargoyle Gazette price flag: the buttons are named "<words>: The price went up, $12.99, Wed, Dec 2". */
	const priceButtons = (card: Locator) => card.getByRole("button", { name: /: The price went up/ });
	/** The line that says who asked: a paragraph in the flag (the card's hidden status line repeats the words, so match the paragraph). */
	const askedLine = (card: Locator, words: string) =>
		card.getByRole("paragraph").filter({ hasText: words }).first();
	const askAdmin = (card: Locator) => priceButtons(card).filter({ hasText: "Ask the admin to update it" });

	test(
		"#0487 a price that went up asks the admin the same question, with Yes and No, just this time",
		{ tag: ["@price-up", "@ask-admin"] },
		async ({ page }) => {
			const card = await openFlags(page, "admin");
			const answers = priceButtons(card);
			await expect(answers.filter({ hasText: "Yes, update the recurring amount" })).toHaveCount(1);
			await expect(answers.filter({ hasText: "No, just this time" })).toHaveCount(1);
			await expect(answers.filter({ hasText: "Remind me in a week" })).toHaveCount(1);
			const box = await answers.filter({ hasText: "Yes, update the recurring amount" }).boundingBox();
			expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
			// The admin never gets an ask button; the demo's admin starts with Morticia's ask already made.
			await expect(askAdmin(card)).toHaveCount(0);
			await expect(askedLine(card, "Morticia asked you to update the recurring amount.")).toBeVisible();
		},
	);

	test(
		"#0488 the Member's price flag has the usual two answers and one more, Ask the admin to update it, with a 44px target",
		{ tag: ["@price-up", "@ask-admin"] },
		async ({ page }) => {
			const card = await openFlags(page, "member");
			const answers = priceButtons(card);
			await expect(answers.filter({ hasText: "It's fine" })).toHaveCount(1);
			await expect(answers.filter({ hasText: "Remind me in a week" })).toHaveCount(1);
			await expect(askAdmin(card)).toHaveCount(1);
			await expect(answers.filter({ hasText: "Yes, update the recurring amount" })).toHaveCount(0);
			const box = await askAdmin(card).boundingBox();
			expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
			expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
			await expect(card.getByText(/asked (you|the admin) to update/)).toHaveCount(0);
		},
	);

	test(
		"#0489 the Member asks once: the words say so, the button is gone, focus is on that line and the flag stays",
		{ tag: ["@price-up", "@ask-admin"] },
		async ({ page }) => {
			const card = await openFlags(page, "member");
			await askAdmin(card).click();
			const said = askedLine(card, "You asked the admin to update the recurring amount.");
			await expect(said).toBeVisible();
			await expect(said).toBeFocused();
			await expect(askAdmin(card)).toHaveCount(0);
			// Nothing was answered or changed: the flag and its usual two answers are still there.
			await expect(card.getByText("Gargoyle Gazette went from $9.99 to $12.99")).toBeVisible();
			await expect(priceButtons(card).filter({ hasText: "It's fine" })).toHaveCount(1);
			await expect(priceButtons(card).filter({ hasText: "Remind me in a week" })).toHaveCount(1);
			await expect(card.getByRole("paragraph").filter({ hasText: "You asked the admin" })).toHaveCount(1);
		},
	);

	test(
		"#0490 Yes, update the recurring amount works in the demo: the Gazette is now $12.99 and the flag leaves with no Undo",
		{ tag: ["@price-up", "@ask-admin"] },
		async ({ page }) => {
			const card = await openFlags(page, "admin");
			await priceButtons(card).filter({ hasText: "Yes, update the recurring amount" }).click();
			// The line that says it was updated is a list item (its own list, "Recurring amounts updated just now"), and holds focus.
			const line = card
				.getByRole("list", { name: "Recurring amounts updated just now" })
				.getByRole("listitem")
				.filter({ hasText: /^Gargoyle Gazette is now \$12\.99 from .*Recurring page\.$/ });
			await expect(line).toBeVisible();
			await expect(line).toBeFocused();
			await expect(card.getByText("Gargoyle Gazette went from")).toHaveCount(0);
			await expect(card.getByRole("button", { name: /^Undo/ })).toHaveCount(0);
		},
	);

	test(
		"#0491 the Member's ask fits a phone at 320px wide with no sideways scroll",
		{ tag: ["@iphone-only", "@price-up", "@ask-admin"] },
		async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 700 });
			const card = await openFlags(page, "member");
			await askAdmin(card).click();
			await expect(askedLine(card, "You asked the admin to update the recurring amount.")).toBeVisible();
			const scrolls = await page.evaluate(
				() => document.documentElement.scrollWidth > document.documentElement.clientWidth,
			);
			expect(scrolls).toBe(false);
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
