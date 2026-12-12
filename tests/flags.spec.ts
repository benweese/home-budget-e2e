import { expect, test } from "@playwright/test";
import { openLedger, showDay } from "./support/ledger";
import {
	closeMenuPanel,
	dismissButtons,
	fineButtons,
	flagTitles,
	flagsCard,
	expectOpenFlags,
	openFlagCount,
	openFlags,
	remindButtons,
	undoButton,
} from "./support/flags";
import { openMenu } from "./support/menu";
import { openAs } from "./support/people";

// The Addams demo: the seed's Thursday, Dec 3, is "today", so "Remind me in a week" says Thu, Dec 10.

test.describe("warning flags: the two answers", { tag: "@flags" }, () => {
	test(
		"#0198 It's fine hides the flag and says so, with an Undo that takes focus",
		{ tag: "@flag-actions" },
		async ({ page }) => {
			const card = await openFlags(page);
			const before = await flagTitles(card).count();
			const title = (await flagTitles(card).first().textContent()) ?? "";
			await fineButtons(card).first().click();
			await expect(flagTitles(card)).toHaveCount(before - 1);
			await expect(card.getByText(`It's fine: ${title}.`).first()).toBeVisible();
			await expect(undoButton(card).first()).toBeFocused();
		},
	);

	test(
		"#0199 Remind me in a week hides the flag and says the day it comes back",
		{ tag: "@flag-actions" },
		async ({ page }) => {
			const card = await openFlags(page);
			const before = await flagTitles(card).count();
			const title = (await flagTitles(card).first().textContent()) ?? "";
			await remindButtons(card).first().click();
			await expect(flagTitles(card)).toHaveCount(before - 1);
			await expect(
				card.getByText(`Reminded in a week: ${title}. It comes back on Thu, Dec 10.`).first(),
			).toBeVisible();
			await expect(undoButton(card).first()).toBeFocused();
		},
	);

	test(
		"#0200 Undo brings either answer back, and focus returns to the flag",
		{ tag: "@flag-actions" },
		async ({ page }) => {
			const card = await openFlags(page);
			const before = await flagTitles(card).count();
			const first = (await flagTitles(card).first().textContent()) ?? "";
			await remindButtons(card).first().click();
			await expect(flagTitles(card)).toHaveCount(before - 1);
			await undoButton(card).first().click();
			await expect(flagTitles(card)).toHaveCount(before);
			await expect(flagTitles(card).first()).toHaveText(first);
			await expect(fineButtons(card).first()).toBeFocused();
			await fineButtons(card).first().click();
			await expect(flagTitles(card)).toHaveCount(before - 1);
			await undoButton(card).first().click();
			await expect(flagTitles(card)).toHaveCount(before);
		},
	);

	test(
		"#0201 both answers are 44px buttons that start with their words and say which flag",
		{ tag: "@flag-actions" },
		async ({ page }) => {
			const card = await openFlags(page);
			const before = await flagTitles(card).count();
			await expect(fineButtons(card)).toHaveCount(before);
			await expect(remindButtons(card)).toHaveCount(before);
			for (const button of [fineButtons(card).first(), remindButtons(card).first()]) {
				const box = await button.boundingBox();
				expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
				expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
				// The name carries the visible words, then the flag's title, amount and day.
				const words = (await button.textContent()) ?? "";
				const name = (await button.getAttribute("aria-label")) ?? "";
				expect(name.startsWith(`${words}: `), name).toBe(true);
				expect(name.split(", ").length, name).toBeGreaterThanOrEqual(3);
			}
		},
	);

	test(
		"#0202 a flag under a Lynx Ledger line has both answers, and It's fine says so with Undo",
		{ tag: "@flag-actions" },
		async ({ page }) => {
			await openLedger(page);
			await showDay(page, "2026-11-27", "Fri Nov 27");
			await page.getByText("Flag: bigger than usual").click();
			await expect(remindButtons(page)).toHaveCount(1);
			await fineButtons(page).click();
			await expect(page.getByText("It's fine: Bigger than usual.").first()).toBeVisible();
			await expect(undoButton(page)).toBeFocused();
			await undoButton(page).click();
			await expect(page.getByText("Flag: bigger than usual")).toBeVisible();
		},
	);

	test(
		"#0203 Remind me in a week on a Lynx Ledger line says the day it comes back",
		{ tag: "@flag-actions" },
		async ({ page }) => {
			await openLedger(page);
			await showDay(page, "2026-11-27", "Fri Nov 27");
			await page.getByText("Flag: bigger than usual").click();
			await remindButtons(page).click();
			await expect(
				page.getByText("Reminded in a week: Bigger than usual. It comes back on Thu, Dec 10.").first(),
			).toBeVisible();
		},
	);

	test(
		"#0204 the Dashboard link shows how many flags are open, on every page, for both people",
		{ tag: "@flag-actions" },
		async ({ page }) => {
			await openAs(page, "admin", "/spend");
			const nav = await openMenu(page);
			const count = await openFlagCount(nav);
			expect(count).toBeGreaterThan(1);
			// The same number the card lists (and the number is also drawn, apart from the screen reader's words).
			const card = await openFlags(page);
			await expect(flagTitles(card)).toHaveCount(count);
			const member = await openAs(page, "member", "/spend").then(() => openMenu(page));
			expect(await openFlagCount(member)).toBeGreaterThan(0);
		},
	);

	test(
		"#0205 an answer moves the Dashboard count at once, and Undo moves it back",
		{ tag: "@flag-actions" },
		async ({ page }) => {
			const card = await openFlags(page);
			const nav = await openMenu(page);
			const count = await openFlagCount(nav);
			expect(count).toBeGreaterThan(2);
			await closeMenuPanel(page);
			await fineButtons(card).first().click();
			await expectOpenFlags(page, count - 1);
			await remindButtons(card).first().click();
			await expectOpenFlags(page, count - 2);
			await undoButton(card).first().click();
			await expectOpenFlags(page, count - 1);
		},
	);

	test(
		"#0206 the older Dismiss button hides the flag and says so, with an Undo",
		{ tag: "@no-flag-actions" },
		async ({ page }) => {
			const card = await openFlags(page);
			const before = await flagTitles(card).count();
			const title = (await flagTitles(card).first().textContent()) ?? "";
			await dismissButtons(card).first().click();
			await expect(flagTitles(card)).toHaveCount(before - 1);
			await expect(card.getByText(`Dismissed: ${title}.`).first()).toBeVisible();
			await expect(flagsCard(page).getByRole("button", { name: /^Undo\. / })).toBeFocused();
		},
	);
});
