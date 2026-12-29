import { expect, test } from "@playwright/test";
import { openLedger, showDay } from "./support/ledger";
import {
	fineButtons,
	noJustThisTimeButtons,
	stillGoingButtons,
	flagTitles,
	countedRows,
	reminderRows,
	expectToDo,
	toDoCount,
	openFlags,
	remindButtons,
	remindedLine,
	undoButton,
} from "./support/flags";
import { closeMenuPanel, openMenu } from "./support/menu";
import { openAs } from "./support/people";

// The Addams demo has a fixed "today" (the seed's Thursday, Dec 3). The day a reminder comes back is matched as a pattern, never
// as that date, so a build that follows the real date can't break these.

test.describe("warning flags: the two answers", { tag: "@flags" }, () => {
	test("#0274 It's fine hides the flag and says so, with an Undo that takes focus", async ({ page }) => {
		const card = await openFlags(page);
		const before = await flagTitles(card).count();
		const title = (await flagTitles(card).first().textContent()) ?? "";
		await fineButtons(card).first().click();
		await expect(flagTitles(card)).toHaveCount(before - 1);
		await expect(card.getByText(`It's fine: ${title}.`).first()).toBeVisible();
		await expect(undoButton(card).first()).toBeFocused();
	});

	test("#0275 Remind me in a week hides the flag and says the day it comes back", async ({ page }) => {
		const card = await openFlags(page);
		const before = await flagTitles(card).count();
		const title = (await flagTitles(card).first().textContent()) ?? "";
		await remindButtons(card).first().click();
		await expect(flagTitles(card)).toHaveCount(before - 1);
		await expect(remindedLine(card, title)).toBeVisible();
		await expect(undoButton(card).first()).toBeFocused();
	});

	test("#0276 Undo brings either answer back, and focus returns to the flag", async ({ page }) => {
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
	});

	test("#0277 both answers are 44px buttons that start with their words and say which flag", async ({
		page,
	}) => {
		const card = await openFlags(page);
		const before = await flagTitles(card).count();
		// A flag the admin is asked about (the price went up) names its "It's fine" "No, just this time".
		const fine = await fineButtons(card).count();
		const asked = await noJustThisTimeButtons(card).count();
		// A bill that probably ended asks too: its "It's fine" reads "No, it's still going".
		const going = await stillGoingButtons(card).count();
		expect(fine + asked + going).toBe(before);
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
	});

	test("#0278 a flag under a Lynx Ledger line has both answers, and It's fine says so with Undo", async ({
		page,
	}) => {
		await openLedger(page);
		await showDay(page, "2026-11-27", "Fri Nov 27");
		await page.getByText("Flag: bigger than usual").click();
		await expect(remindButtons(page)).toHaveCount(1);
		await fineButtons(page).click();
		await expect(page.getByText("It's fine: Bigger than usual.").first()).toBeVisible();
		await expect(undoButton(page)).toBeFocused();
		await undoButton(page).click();
		await expect(page.getByText("Flag: bigger than usual")).toBeVisible();
	});

	test("#0279 Remind me in a week on a Lynx Ledger line says the day it comes back", async ({ page }) => {
		await openLedger(page);
		await showDay(page, "2026-11-27", "Fri Nov 27");
		await page.getByText("Flag: bigger than usual").click();
		await remindButtons(page).click();
		await expect(remindedLine(page, "Bigger than usual")).toBeVisible();
	});

	test("#0280 the Dashboard link shows how many are to do, on every page, for both people", async ({
		page,
	}) => {
		await openAs(page, "admin", "/spend");
		const nav = await openMenu(page);
		const count = await toDoCount(nav);
		expect(count).toBeGreaterThan(1);
		// The same number the card lists, flags and due reminders (and the number is also drawn, apart from the screen reader's words).
		const card = await openFlags(page);
		await expect(countedRows(card)).toHaveCount(count);
		const member = await openAs(page, "member", "/spend").then(() => openMenu(page));
		expect(await toDoCount(member)).toBeGreaterThan(0);
	});

	test("#0281 an answer moves the Dashboard count at once, and Undo moves it back", async ({ page }) => {
		const card = await openFlags(page);
		const nav = await openMenu(page);
		const count = await toDoCount(nav);
		expect(count).toBeGreaterThan(2);
		await closeMenuPanel(page);
		await fineButtons(card).first().click();
		await expectToDo(page, count - 1);
		await remindButtons(card).first().click();
		await expectToDo(page, count - 2);
		await undoButton(card).first().click();
		await expectToDo(page, count - 1);
	});

	test("#5327 the To do card is one list: the admin's bank row and payment notes sit with the flags, and a Member has no bank row", async ({
		page,
	}) => {
		const card = await openFlags(page);
		const bank = card.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Bank" }) });
		await expect(bank).toContainText(/\d+ items? needs? you on Reconcile\./);
		await expect(bank.getByRole("link", { name: "Open Reconcile" })).toBeVisible();
		await expect(card).toContainText(/Venmo payments? needs? a note/);
		const member = await openFlags(page, "member");
		await expect(member.getByRole("heading", { name: "Bank" })).toHaveCount(0);
		await expect(member).toContainText(/Venmo payments? needs? a note/);
	});

	test("#5328 a reminder is ticked off or put off a week on the card, each with Undo, and the Dashboard count follows", async ({
		page,
	}) => {
		const card = await openFlags(page, "admin", "&reminders=list");
		const nav = await openMenu(page);
		const count = await toDoCount(nav);
		await closeMenuPanel(page);
		const rows = reminderRows(card);
		await expect(rows).toHaveCount(2);
		await rows
			.first()
			.getByRole("button", { name: /^Mark done: / })
			.click();
		await expect(rows).toHaveCount(1);
		await expect(undoButton(card).first()).toBeFocused();
		await expectToDo(page, count - 1);
		await undoButton(card).first().click();
		await expect(rows).toHaveCount(2);
		await rows
			.first()
			.getByRole("button", { name: /^Remind me in a week: / })
			.click();
		await expect(rows).toHaveCount(1);
		await expect(card.getByRole("status")).toHaveText(/^Moved to [A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}: /);
		await undoButton(card).first().click();
		await expect(rows).toHaveCount(2);
		await expectToDo(page, count);
	});

	test("#5329 the To do card fits a 402px phone, and its answers are 44px", async ({ page }) => {
		await page.setViewportSize({ width: 402, height: 874 });
		const card = await openFlags(page, "admin", "&reminders=list");
		const sideways = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
		);
		expect(sideways).toBe(0);
		for (const button of [
			card.getByRole("button", { name: /^Mark done: / }).first(),
			card.getByRole("button", { name: /^Remind me in a week: / }).first(),
			card.getByRole("link", { name: "Open Reconcile" }),
		]) {
			const box = await button.boundingBox();
			expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
		}
	});
});
