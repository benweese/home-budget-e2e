import { expect, test, type Page } from "@playwright/test";
import { openLedger, showDay } from "./support/ledger";

/**
 * One planned date of a recurring item on the Lynx Ledger: "Edit this one", "Skip this one" and "Put it back". Tagged
 * @ledger. Every page load starts the demo over, so each test changes freely. The demo's planned lines come from the
 * Addams household's recurring items, so the tests take the first one on show and read its words from the page.
 */
test.describe("the Lynx Ledger: change or skip one planned date", { tag: "@ledger" }, () => {
	/** The first planned line of a recurring item that is open to editing. */
	const firstPlanned = (page: Page) => page.getByRole("button", { name: /^Edit this one: / }).first();
	/** A phone shows one day, so go to Fri Dec 4, the first day of the demo's week with planned recurring lines. */
	const openPlannedDay = async (page: Page, who: "admin" | "member" = "admin") => {
		await openLedger(page, who);
		await showDay(page, "2026-12-04", "Fri Dec 4");
	};
	const panelHeading = (page: Page) => page.getByRole("heading", { level: 2, name: /^Edit this one: / });

	test("#0294 a planned recurring line opens a panel that says it changes only this date, with focus on Amount", async ({
		page,
	}) => {
		await openPlannedDay(page);
		const line = firstPlanned(page);
		await line.click();
		await expect(panelHeading(page)).toBeVisible();
		await expect(page.getByText(/^Changes only this date\./)).toBeVisible();
		await expect(line).toHaveAttribute("aria-expanded", "true");
		await expect(page.getByLabel("Amount")).toBeFocused();
		await expect(page.getByLabel("What is it?")).not.toHaveValue("");
		await expect(page.getByLabel("Which day?")).not.toHaveValue("");
		await expect(page.getByRole("button", { name: "Save for this date only" })).toBeVisible();
		await expect(page.getByRole("button", { name: "Skip this one" })).toBeVisible();
		// Nothing has been changed yet, so there is nothing to put back.
		await expect(page.getByRole("button", { name: "Put it back to the schedule" })).toHaveCount(0);
		await page.getByRole("button", { name: "Close" }).first().click();
		await expect(panelHeading(page)).toHaveCount(0);
		await expect(line).toBeFocused();
	});

	test("#0295 a wrong amount is said on its field and nothing is saved", async ({ page }) => {
		await openPlannedDay(page);
		await firstPlanned(page).click();
		await page.getByLabel("Amount").fill("0");
		await page.getByRole("button", { name: "Save for this date only" }).click();
		await expect(page.getByLabel("Amount")).toHaveAccessibleDescription(/above \$0\.00/);
		await expect(page.getByLabel("Amount")).toBeFocused();
		await expect(panelHeading(page)).toBeVisible();
	});

	test("#0296 changing the amount for one date says what changed, and Put it back brings the schedule back", async ({
		page,
	}) => {
		await openPlannedDay(page);
		await firstPlanned(page).click();
		await page.getByLabel("Amount").fill("12.34");
		await page.getByRole("button", { name: "Save for this date only" }).click();
		await expect(
			page
				.getByRole("status")
				.filter({ hasText: /^Changed .* only\./ })
				.first(),
		).toBeVisible();
		// The line now carries what the schedule said, so a person sees it was changed.
		const changed = page.getByRole("button", { name: /^Edit this one: .*\$12\.34/ }).first();
		await expect(changed).toBeVisible();
		await expect(changed).toContainText(/Usually \$[\d,]+\.\d{2}\./);
		await changed.click();
		await page.getByRole("button", { name: "Put it back to the schedule" }).click();
		await expect(page.getByRole("button", { name: /^Edit this one: .*\$12\.34/ })).toHaveCount(0);
	});

	test("#0297 Skip this one lists the date as skipped, and Put it back returns it", async ({ page }) => {
		await openPlannedDay(page);
		const before = await page.getByRole("button", { name: /^Edit this one: / }).count();
		await firstPlanned(page).click();
		await page.getByRole("button", { name: "Skip this one" }).click();
		await expect(page.getByText(/only\. Later dates still come\./).first()).toBeVisible();
		await expect(page.getByRole("button", { name: /^Edit this one: / })).toHaveCount(before - 1);
		const putBack = page.getByRole("button", { name: /^Put it back: / }).first();
		await expect(putBack).toBeVisible();
		await putBack.click();
		await expect(page.getByRole("button", { name: /^Put it back: / })).toHaveCount(0);
		await expect(page.getByRole("button", { name: /^Edit this one: / })).toHaveCount(before);
	});

	test("#0298 the Member can change a planned date too", async ({ page }) => {
		await openPlannedDay(page, "member");
		await firstPlanned(page).click();
		await page.getByRole("button", { name: "Skip this one" }).click();
		await expect(page.getByRole("button", { name: /^Put it back: / }).first()).toBeVisible();
	});

	test(
		"#0299 the panel fits a phone and stays usable at 320px wide",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 700 });
			await openPlannedDay(page);
			await firstPlanned(page).click();
			await expect(panelHeading(page)).toBeVisible();
			const save = page.getByRole("button", { name: "Save for this date only" });
			await save.scrollIntoViewIfNeeded();
			const box = await save.boundingBox();
			expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
			const scrolls = await page.evaluate(
				() => document.documentElement.scrollWidth > document.documentElement.clientWidth,
			);
			expect(scrolls).toBe(false);
		},
	);
});
