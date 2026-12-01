import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import type { Page } from "@playwright/test";
import { apiHeaders, NOW, openReconcile, secondContext } from "./support/partner";
import { expect, testDemoWrites as test } from "./support/fixtures";

// The Reconcile buttons: Still coming, Skip this one, Ended and Drop this? (which asks first). Each test gets its own
// local Worker and its own copy of the seeded database with the app's Reconcile demo rows, so a press in one test can't
// be seen in another. Desktop only: a phone gets a card instead of the page. Today is Thu, Dec 3, pinned in the address.

const groupOf = (page: Page, heading: RegExp) => page.getByRole("region", { name: heading });
const status = (page: Page) => page.getByRole("region", { name: "Needs you" }).getByRole("status");

test.describe("Reconcile: the buttons", { tag: ["@reconcile", "@desktop-only"] }, () => {
	test.beforeEach(async ({ page }) => {
		await openReconcile(page, { as: "gomez", now: NOW.thursday });
	});

	test("#0084 Skip this one: the entry leaves the list and stays gone after a reload", async ({ page }) => {
		await page.getByRole("button", { name: "Skip this one: Bat feed delivery, Tue, Nov 24" }).click();
		await expect(status(page)).toContainText(
			"Skipped. It's archived, not deleted, and the item it came from carries on.",
		);
		await expect(page.getByRole("region", { name: "Needs you" })).toContainText("3 items need you.");
		await expect(groupOf(page, /^Didn't post/).getByRole("listitem")).toHaveCount(2);
		await page.reload();
		await expect(groupOf(page, /^Didn't post/)).not.toContainText("Bat feed delivery");
		await expect(page.getByRole("region", { name: "Needs you" })).toContainText("3 items need you.");
	});

	test("#0085 Still coming: the entry rolls forward again, so it leaves the list for now", async ({
		page,
	}) => {
		await page.getByRole("button", { name: "Still coming: Cauldron repair, Wed, Nov 25" }).click();
		await expect(status(page)).toContainText("Okay, it's still coming. It will roll forward again.");
		await expect(page.getByRole("region", { name: "Needs you" })).toContainText("3 items need you.");
		await page.reload();
		await expect(groupOf(page, /^Didn't post/)).not.toContainText("Cauldron repair");
		await expect(groupOf(page, /^Didn't post/)).toContainText("Bat feed delivery");
	});

	test("#0086 Ended: the entry is archived and its schedule ends the day before", async ({ page }) => {
		await page.getByRole("button", { name: "Ended: Thing's manicure, Sat, Nov 21" }).click();
		await expect(status(page)).toContainText("Ended. It's archived, and the item it came from ends here.");
		await page.reload();
		await expect(groupOf(page, /^Didn't post/)).not.toContainText("Thing's manicure");
		const recurring = (await (
			await page.request.get("/api/recurring", { headers: apiHeaders("gomez", NOW.thursday) })
		).json()) as { recurring: { name: string; endDate: string | null }[] };
		expect(recurring.recurring.find((r) => r.name === "Thing's manicure")?.endDate).toBe("2026-11-20");
	});

	test("#0087 Drop this? asks first: nothing is dropped until Yes, drop it", async ({ page }) => {
		const row = groupOf(page, /^Drop this\?/).getByRole("listitem");
		await row.getByRole("button", { name: "Drop this?: Wolfsbane Wholesale, Wed, Nov 18" }).click();
		await expect(row.getByText("Drop this? It is archived, not deleted.")).toBeVisible();
		await expect(row.getByRole("button", { name: /^Yes, drop it/ })).toBeVisible();
		await expect(row.getByRole("button", { name: /^No, keep it/ })).toBeFocused();
		// Asking changed nothing, even after a reload.
		await page.reload();
		await expect(groupOf(page, /^Drop this\?/)).toContainText("Wolfsbane Wholesale");
	});

	test("#0088 No, keep it: the question goes, the entry stays and the button is back", async ({ page }) => {
		const row = groupOf(page, /^Drop this\?/).getByRole("listitem");
		await row.getByRole("button", { name: /^Drop this\?/ }).click();
		await row.getByRole("button", { name: /^No, keep it/ }).click();
		await expect(row.getByRole("button", { name: /^Yes, drop it/ })).toHaveCount(0);
		await expect(
			row.getByRole("button", { name: "Drop this?: Wolfsbane Wholesale, Wed, Nov 18" }),
		).toBeFocused();
		await expect(page.getByRole("region", { name: "Needs you" })).toContainText("4 items need you.");
	});

	test("#0089 Yes, drop it: the entry is dropped and stays gone after a reload", async ({ page }) => {
		const row = groupOf(page, /^Drop this\?/).getByRole("listitem");
		await row.getByRole("button", { name: /^Drop this\?/ }).click();
		await row.getByRole("button", { name: /^Yes, drop it/ }).click();
		await expect(status(page)).toContainText("Dropped. It's archived, not deleted.");
		await expect(page.getByRole("region", { name: "Needs you" })).toContainText("3 items need you.");
		await page.reload();
		await expect(page.getByRole("region", { name: "Needs you" })).toContainText("3 items need you.");
		await expect(page.getByRole("region", { name: /^Drop this\?/ })).toHaveCount(0);
	});

	test("#0090 all four done: Nothing needs you, and the information list is still there", async ({
		page,
	}) => {
		const needs = page.getByRole("region", { name: "Needs you" });
		// Each press waits for its own words and for the count to drop before the next one.
		for (const [name, words, count] of [
			[
				"Skip this one: Bat feed delivery, Tue, Nov 24",
				"Skipped. It's archived, not deleted, and the item it came from carries on.",
				"3 items need you.",
			],
			[
				"Still coming: Cauldron repair, Wed, Nov 25",
				"Okay, it's still coming. It will roll forward again.",
				"2 items need you.",
			],
			[
				"Ended: Thing's manicure, Sat, Nov 21",
				"Ended. It's archived, and the item it came from ends here.",
				"1 item needs you.",
			],
		] as const) {
			await page.getByRole("button", { name }).click();
			await expect(status(page)).toContainText(words);
			await expect(needs).toContainText(count);
		}
		const row = groupOf(page, /^Drop this\?/).getByRole("listitem");
		await row.getByRole("button", { name: /^Drop this\?/ }).click();
		await row.getByRole("button", { name: /^Yes, drop it/ }).click();
		await expect(status(page)).toContainText("Dropped. It's archived, not deleted.");
		await expect(needs).toContainText("Nothing needs you.");
		await page.reload();
		await expect(needs).toContainText("Nothing needs you.");
		await expect(groupOf(page, /^Not at bank/)).toContainText("Sundial polish");
		await expectNoA11yViolations(page);
	});

	test("#0091 a press that came second is refused in words: the entry was already skipped on another tab", async ({
		page,
		browser,
		baseURL,
	}, testInfo) => {
		const other = await secondContext(browser, testInfo, baseURL);
		try {
			const second = await other.newPage();
			await openReconcile(second, { as: "gomez", now: NOW.thursday });
			await second.getByRole("button", { name: "Skip this one: Bat feed delivery, Tue, Nov 24" }).click();
			await expect(status(second)).toContainText("Skipped.");
		} finally {
			await other.close();
		}
		await page.getByRole("button", { name: "Skip this one: Bat feed delivery, Tue, Nov 24" }).click();
		await expect(status(page)).toContainText("That item isn't waiting on you any more. Reload the page.");
		await expect(groupOf(page, /^Didn't post/)).not.toContainText("Bat feed delivery");
	});
});
