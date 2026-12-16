import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test, type Page } from "@playwright/test";
import { entry, entryRow, openLedger } from "./support/ledger";
import { openAs } from "./support/people";

// Tag chips under a Lynx Ledger line (a tag from the household's list becomes a link to Search) and the Tag totals dashboard card.
// Numbers #0440 and up; tagged @ledger (they always run) and @tag-chips (left out of runs against an app without them).
// Every page load starts the demo over, so a tag is added through the form and checked on the same page.

const chip = (page: Page, label: string) =>
	page.getByRole("link", { name: `${label} tag, search the Ledger for it` });

/** Opens today's Lurch Hardware, ticks a tag and saves, so the line carries it. */
async function tagLurch(page: Page, who: "admin" | "member", ...tags: string[]): Promise<void> {
	await openLedger(page, who);
	await entry(page, "Lurch Hardware", "$32.10").click();
	await expect(
		page.getByRole("heading", { level: 2, name: "Edit transaction: Lurch Hardware" }),
	).toBeVisible();
	for (const tag of tags) await page.getByRole("checkbox", { name: tag }).check();
	await page.getByRole("button", { name: "Save changes" }).click();
	await expect(page.getByText(/^Saved\. Lurch Hardware/)).toBeVisible();
	await page.getByRole("button", { name: "Close" }).click();
	await expect(page.getByRole("heading", { level: 2, name: /^Edit transaction/ })).toHaveCount(0);
}

test.describe("tag chips on a Ledger line", { tag: ["@ledger", "@tag-chips"] }, () => {
	test("#0440 a ticked tag from the list shows as a link under the line, outside the line's own button", async ({
		page,
	}) => {
		await tagLurch(page, "admin", "Gift");
		const link = chip(page, "Gift");
		await expect(link).toBeVisible();
		await expect(entry(page, "Lurch Hardware", "$32.10").getByRole("link")).toHaveCount(0);
		await expect(
			entryRow(page, "Lurch Hardware", "$32.10").getByRole("list", { name: "Tags" }),
		).toBeVisible();
		await expect(link).toHaveAttribute("href", /\/ledger\/search\?.*tag=gift/);
	});

	test("#0441 the chip is at least 44px tall and wide, and the page does not scroll sideways", async ({
		page,
	}) => {
		await tagLurch(page, "member", "Gift", "Bill");
		for (const label of ["Gift", "Bill"]) {
			const box = await chip(page, label).boundingBox();
			expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
			expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
		}
		const sideways = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
		);
		expect(sideways).toBeLessThanOrEqual(1);
	});

	test("#0442 pressing the chip opens the Search page already searched for that tag", async ({ page }) => {
		await tagLurch(page, "admin", "Gift");
		await chip(page, "Gift").click();
		await expect(page.getByRole("heading", { level: 1, name: "Search the Ledger" })).toBeVisible();
		await expect(page.getByRole("heading", { level: 2, name: /^\d+ match/ })).toBeVisible();
		await expect(page.getByLabel("Tag")).toHaveValue("gift");
		await expect(
			page
				.getByRole("link", { name: /Lurch Hardware/ })
				.or(page.getByText("Lurch Hardware"))
				.first(),
		).toBeVisible();
	});

	test("#0449 no automated accessibility violations found on a line with chips", async ({ page }) => {
		await tagLurch(page, "admin", "Gift", "Bill");
		await expect(chip(page, "Gift")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0443 a word that is not on the list, and a line with no tag, have no chip", async ({ page }) => {
		await openLedger(page, "admin");
		await entry(page, "Lurch Hardware", "$32.10").click();
		await page.getByLabel("What is it?").fill("Lurch Hardware #pumpkins");
		await page.getByRole("button", { name: "Save changes" }).click();
		await expect(page.getByText(/^Saved\. Lurch Hardware/)).toBeVisible();
		await page.getByRole("button", { name: "Close" }).click();
		await expect(page.getByRole("list", { name: "Tags" })).toHaveCount(0);
		await expect(page.getByText("Lurch Hardware #pumpkins").first()).toBeVisible();
	});
});

test.describe("the Tag totals dashboard card", { tag: ["@dashboard", "@tag-chips"] }, () => {
	async function addCard(page: Page, who: "admin" | "member"): Promise<void> {
		await openAs(page, who, "/dashboard");
		await page.getByRole("button", { name: "Edit dashboard" }).click();
		await page.getByRole("button", { name: "Add Tag totals" }).click();
		await page.getByRole("button", { name: "Done" }).click();
	}

	test("#0444 the admin adds the card: this month's lines per tag, in words", async ({ page }) => {
		await addCard(page, "admin");
		const card = page.getByRole("region", { name: "Tag totals" });
		await expect(card).toBeVisible();
		await expect(card.getByText("December 2026, so far")).toBeVisible();
		await expect(card.getByRole("listitem").filter({ hasText: /^Subscription/ })).toContainText("out");
		await expect(card.getByText(/no tag from the list/)).toBeVisible();
	});

	test("#0445 the member has the card too", async ({ page }) => {
		await addCard(page, "member");
		await expect(page.getByRole("region", { name: "Tag totals" })).toBeVisible();
	});

	test(
		"#0447 on a wide screen the card is picked, hidden, and offered again",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await addCard(page, "member");
			await page.getByRole("button", { name: "Edit dashboard" }).click();
			await page.getByRole("button", { name: /^Tag totals, \d+ of \d+$/ }).click();
			await page.getByRole("button", { name: "Hide Tag totals" }).click();
			await expect(page.getByRole("button", { name: "Add Tag totals" })).toBeVisible();
		},
	);

	test(
		"#0448 on a phone the card has its own Hide button, and Add brings it back",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await addCard(page, "member");
			await page.getByRole("button", { name: "Edit dashboard" }).click();
			await page.getByRole("button", { name: "Hide Tag totals" }).click();
			await expect(page.getByRole("button", { name: "Add Tag totals" })).toBeVisible();
		},
	);

	test("#0446 the card is not on the dashboard until it is added", async ({ page }) => {
		await openAs(page, "admin", "/dashboard");
		await expect(page.getByRole("region", { name: "Tag totals" })).toHaveCount(0);
	});
});
