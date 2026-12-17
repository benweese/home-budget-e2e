import { expect, test, type Page } from "@playwright/test";
import {
	announcement,
	dayLines,
	dragHandle,
	entry,
	moveForm,
	moveToDayButton,
	openLedger,
	reorderOn,
	showDay,
} from "./support/ledger";

/**
 * Putting a Lynx Ledger line on a day and a place in it: the "Move to a day" form (a button way, no drag: every device) and
 * the handle dragged onto a line or a day (a wide screen only). Tagged @ledger and @ledger-place (left out against a
 * home-budget without the form; see playwright.config.ts). Every page load starts the demo over. Today (Thu Dec 3) holds two
 * typed charges, Lurch Hardware (-$32.10) and Gloom Coffee (-$19.50); Sat Dec 5 holds a planned Gloom Coffee of its own.
 */
test.describe("the Lynx Ledger: a day and a place", { tag: ["@ledger", "@ledger-place"] }, () => {
	const gloom = (page: Page) => entry(page, "Gloom Coffee", "$19.50");
	const day = (page: Page) => page.getByLabel("Day", { exact: true });
	const place = (page: Page) => page.getByLabel("Place in the day");

	test("#0340 Move to a day opens a form with focus on Day, listing the days that take the line and the places in it", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await reorderOn(page);
		await moveToDayButton(page, "Gloom Coffee", "2 of 2").click();
		await expect(moveForm(page, "Gloom Coffee")).toBeVisible();
		await expect(day(page)).toBeFocused();
		// The days that take it are the choices; the one that doesn't is named, with why.
		await expect(day(page).locator("option")).toHaveText([
			"Wed Dec 2",
			"Thu Dec 3",
			"Fri Dec 4",
			"Sat Dec 5",
		]);
		await expect(moveForm(page, "Gloom Coffee")).toContainText("Not listed: Tue Dec 1 (posted and locked).");
		await expect(place(page).locator("option")).toHaveText(["1 of 2, first", "2 of 2, after Lurch Hardware"]);
		// Move has nothing to do until the pick changes, and says so.
		await expect(moveForm(page, "Gloom Coffee")).toContainText("It is already there.");
	});

	test("#0341 picking another day and a place moves the line there, says the day and the place, and Undo puts it back", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await reorderOn(page);
		await moveToDayButton(page, "Gloom Coffee", "2 of 2").click();
		await day(page).selectOption("2026-12-05");
		await place(page).selectOption("2");
		await page.getByRole("button", { name: "Move Gloom Coffee" }).click();
		await expect(
			announcement(page, "Moved Gloom Coffee to Sat Dec 5, position 2 of 3.").first(),
		).toBeAttached();
		await expect(moveForm(page, "Gloom Coffee")).toHaveCount(0);
		await showDay(page, "2026-12-05", "Sat Dec 5");
		await expect(dayLines(page, "Sat Dec 5").nth(1)).toHaveAccessibleName(/^Edit Gloom Coffee.*19\.50/);
		// Undo is the edit's: the line is back on Thu Dec 3.
		await page.getByRole("button", { name: "Undo moving Gloom Coffee" }).click();
		await expect(page.getByText("Undone. Gloom Coffee is back as it was.")).toBeVisible();
		await showDay(page, "2026-12-03", "Thu Dec 3");
		await expect(gloom(page)).toBeVisible();
	});

	test("#0342 a place in the line's own day reorders it: said, and the line is first", async ({ page }) => {
		await openLedger(page, "admin");
		await reorderOn(page);
		await moveToDayButton(page, "Gloom Coffee", "2 of 2").click();
		await place(page).selectOption("1");
		await page.getByRole("button", { name: "Move Gloom Coffee" }).click();
		await expect(
			announcement(page, "Moved Gloom Coffee to Thu Dec 3, position 1 of 2.").first(),
		).toBeAttached();
		await expect(dayLines(page, "Thu Dec 3").first()).toHaveAccessibleName(/^Edit Gloom Coffee/);
		await expect(gloom(page)).toBeFocused();
	});

	test("#0343 the form works from the keyboard alone, and Escape closes it with focus back on its button", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await reorderOn(page);
		const opener = moveToDayButton(page, "Gloom Coffee", "2 of 2");
		await opener.focus();
		await page.keyboard.press("Enter");
		await expect(day(page)).toBeFocused();
		await page.keyboard.press("Escape");
		await expect(moveForm(page, "Gloom Coffee")).toHaveCount(0);
		await expect(opener).toBeFocused();
		await page.keyboard.press("Enter");
		await place(page).focus();
		await page.keyboard.press("ArrowUp");
		await page.keyboard.press("Tab");
		await expect(page.getByRole("button", { name: "Move Gloom Coffee" })).toBeFocused();
		await page.keyboard.press("Enter");
		await expect(
			announcement(page, "Moved Gloom Coffee to Thu Dec 3, position 1 of 2.").first(),
		).toBeAttached();
	});

	test("#0344 a bank-confirmed line is offered only its own day, and Cancel puts focus back", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await showDay(page, "2026-12-02", "Wed Dec 2");
		await reorderOn(page);
		const opener = moveToDayButton(page, "Nevermore Pharmacy", "2 of 3");
		await opener.click();
		await expect(day(page).locator("option")).toHaveText(["Wed Dec 2"]);
		await expect(moveForm(page, "Nevermore Pharmacy")).toContainText("this line can't leave its day");
		await page.getByRole("button", { name: "Cancel, Nevermore Pharmacy" }).click();
		await expect(moveForm(page, "Nevermore Pharmacy")).toHaveCount(0);
		await expect(opener).toBeFocused();
	});

	test("#0345 the form and its buttons fit at 320px wide and 300% text, 44px or more", async ({ page }) => {
		await openLedger(page, "admin");
		await reorderOn(page);
		await moveToDayButton(page, "Gloom Coffee", "2 of 2").click();
		await page.setViewportSize({ width: 320, height: 700 });
		// Through the CSSOM: the app's CSP blocks injected <style> tags.
		await page.evaluate(() => {
			document.documentElement.style.setProperty("font-size", "300%", "important");
		});
		await expect(moveForm(page, "Gloom Coffee")).toBeVisible();
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
		);
		expect(overflow, "the ledger scrolls sideways with the form open").toBeLessThanOrEqual(1);
		for (const control of await moveForm(page, "Gloom Coffee").locator("button, select").all()) {
			const box = await control.boundingBox();
			expect(box?.height).toBeGreaterThanOrEqual(44);
		}
	});

	test(
		"#0346 dragging the handle onto a line of another day puts the line there, in that line's place",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openLedger(page, "admin");
			await reorderOn(page);
			const handle = page.getByRole("group", { name: /^Gloom Coffee, 2 of 2$/ }).locator(".ledger-grip");
			const target = dayLines(page, "Sat Dec 5").first();
			await dragHandle(page, handle, target);
			await expect(
				announcement(page, /^Moved Gloom Coffee to Sat Dec 5, position 1 of 3\.$/).first(),
			).toBeAttached();
			await expect(dayLines(page, "Sat Dec 5").first()).toHaveAccessibleName(/^Edit Gloom Coffee.*19\.50/);
			await expect(dayLines(page, "Thu Dec 3")).toHaveCount(1);
		},
	);

	test(
		"#0347 dragging the handle onto a day's empty part sends the line to the end of that day",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openLedger(page, "admin");
			await reorderOn(page);
			const handle = page.getByRole("group", { name: /^Lurch Hardware, 1 of 2$/ }).locator(".ledger-grip");
			const target = page.getByRole("heading", { level: 2, name: "Sat Dec 5", exact: true });
			await dragHandle(page, handle, target);
			await expect(
				announcement(page, /^Moved Lurch Hardware to Sat Dec 5, position \d of \d\.$/).first(),
			).toBeAttached();
			await expect(entry(page, "Lurch Hardware", "$32.10")).toBeVisible();
			await expect(dayLines(page, "Thu Dec 3")).toHaveCount(1);
		},
	);

	test(
		"#0348 a day that is posted and locked takes nothing dropped on it",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openLedger(page, "admin");
			await reorderOn(page);
			const handle = page.getByRole("group", { name: /^Lurch Hardware, 1 of 2$/ }).locator(".ledger-grip");
			const target = dayLines(page, "Tue Dec 1").first();
			await dragHandle(page, handle, target);
			// The drop has been handled once the held line is let go; only then is "nothing was said" a fact, not a head start.
			await expect(page.locator(".ledger-entry--held")).toHaveCount(0);
			await expect(dayLines(page, "Thu Dec 3")).toHaveCount(2);
			await expect(announcement(page, /^Moved /)).toHaveCount(0);
		},
	);

	test(
		"#0349 a phone shows one day, so a handle has no other day to drop on: the form is the way",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await openLedger(page, "admin");
			await reorderOn(page);
			await expect(
				page.getByRole("heading", { level: 2, name: /^(Tue|Wed|Thu|Fri|Sat|Sun|Mon) / }),
			).toHaveCount(1);
			await expect(moveToDayButton(page, "Gloom Coffee", "2 of 2")).toBeVisible();
		},
	);
});
