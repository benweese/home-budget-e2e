import { expect, type Locator, type Page } from "@playwright/test";
import { closeMenuPanel, openMenu } from "./menu";
import { openAs, type Who } from "./people";

/**
 * Helpers for the warning flags (home-budget's To do card on `/dashboard` and the flag under a Lynx Ledger line), in the demo:
 * the Addams household, with the seed's Thursday, Dec 3, as "today". Every page load starts over, so a test can answer anything.
 *
 * A flag takes two answers, "It's fine" and "Remind me in a week" (some word the first as their own question).
 */

/** Opens the dashboard as that person and waits for the card's flags (the list holds bank and reminder rows too). */
export async function openFlags(page: Page, who: Who = "admin", extra = ""): Promise<Locator> {
	await openAs(page, who, "/dashboard", extra);
	await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
	const card = flagsCard(page);
	await expect(flagTitles(card).first()).toBeVisible();
	return card;
}

/** The dashboard's To do card, which holds the flags. */
export function flagsCard(page: Page): Locator {
	return page.getByRole("region", { name: "To do", exact: true });
}

/** A flag's first answer: "It's fine", or its own words where the flag asks a question. */
const FIRST_ANSWER = /^(It's fine|No, it's still going|No, just this time): /;
/** A reminder row's own button. */
const MARK_DONE = /^Mark done: /;

/** The card's rows that have a button of this name. */
function rowsWith(card: Locator, name: RegExp): Locator {
	return card.getByRole("listitem").filter({ has: card.page().getByRole("button", { name }) });
}

/** The title of each flag in the card, highest first (each row's title is a level-3 heading). */
export function flagTitles(card: Locator): Locator {
	return rowsWith(card, FIRST_ANSWER).getByRole("heading", { level: 3 });
}

/** The rows of due reminders in the card. */
export function reminderRows(card: Locator): Locator {
	return rowsWith(card, MARK_DONE);
}

/** Every row the Dashboard link counts: the flags and the due reminders (not the bank or payment-note rows). */
export function countedRows(card: Locator): Locator {
	return rowsWith(card, /^(It's fine|No, it's still going|No, just this time|Mark done): /);
}

/** A flag's own buttons are named "<words>: <title>, <amount>, <day>": the visible words, then which flag. */
export function fineButtons(scope: Page | Locator): Locator {
	return scope.getByRole("button", { name: /^It's fine: / });
}
/** A bill that probably ended asks the admin a question too: its "It's fine" reads "No, it's still going" (home-budget MR-390). */
export function stillGoingButtons(scope: Page | Locator): Locator {
	return scope.getByRole("button", { name: /^No, it's still going: / });
}
/** A price that went up asks the admin a question, so its "It's fine" reads "No, just this time" (home-budget MR-256). */
export function noJustThisTimeButtons(scope: Page | Locator): Locator {
	return scope.getByRole("button", { name: /^No, just this time: / });
}
/**
 * The flags' "Remind me in a week" buttons: a flag's name ends with its day ("..., Fri, Nov 27"), which tells it from a
 * reminder's button of the same words.
 */
export function remindButtons(scope: Page | Locator): Locator {
	return scope.getByRole("button", {
		name: /^Remind me in a week: .+, [A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}$/,
	});
}
/** The Undo line's button after an answer ("Undo. <what was said>"). */
export function undoButton(scope: Page | Locator): Locator {
	return scope.getByRole("button", { name: /^Undo\. / });
}

/** The Dashboard link in the sidebar, with its count when there is one ("Dashboard, 7 to do"). */
export function dashboardLink(nav: Locator): Locator {
	return nav.getByRole("link", { name: "Dashboard" });
}

/**
 * The Dashboard link's name for this many things to do (open flags and due reminders): "Dashboard, 3 to do", and just
 * "Dashboard" for none (a screen reader's name may put a space before the comma, where the hidden count starts).
 */
export function dashboardName(open: number): RegExp {
	if (open <= 0) return /^Dashboard$/;
	// `open` is a number from the test, never user input.
	// eslint-disable-next-line security/detect-non-literal-regexp
	return new RegExp(`^Dashboard ?, ${String(open)} to do$`);
}

/**
 * Waits until the Dashboard link says this many are to do. A phone's menu is a modal panel: it is opened to look, and
 * closed again so the page behind it can be pressed (a wide screen has the sidebar in the page and nothing to open).
 */
export async function expectToDo(page: Page, open: number): Promise<void> {
	const nav = await openMenu(page);
	await expect(dashboardLink(nav).first()).toHaveAccessibleName(dashboardName(open));
	await closeMenuPanel(page);
}

/** How many the Dashboard link says are to do, once it says (it waits for the count: the shell reads it after sign-in). */
export async function toDoCount(nav: Locator): Promise<number> {
	await expect(dashboardLink(nav).first()).toHaveAccessibleName(/, \d+ to do$/);
	const text = await dashboardLink(nav).first().textContent();
	const found = /, (\d+) to do/.exec(text ?? "");
	if (found === null) throw new Error("the Dashboard link has no count");
	return Number(found[1]);
}

/**
 * The Undo line after "Remind me in a week" for the flag with this title: "Reminded in a week: <title>. It comes back on Thu, Dec 10."
 * The day is matched as a pattern (weekday, month, day), not a date, so the line is found whatever day the app counts from (the
 * demo's fixed Thursday today, a build that follows the real date, a public demo).
 */
export function remindedLine(scope: Page | Locator, title: string): Locator {
	return scope
		.getByText(/^Reminded in a week: .+\. It comes back on [A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}\.$/)
		.filter({ hasText: title })
		.first();
}

/**
 * "Look at this later" (home-budget's hand-set mark on a Lynx Ledger line, in the Edit transaction form): the labelled group, its
 * one button ("Mark to look at later" or "Take the mark off", named with the line after a colon) and its own status line.
 */
export function lookLaterGroup(page: Page): Locator {
	return page.getByRole("group", { name: "Look at this later" });
}

/** The group's one button; `line` is the transaction's name ("Lurch Hardware"). */
export function markButton(page: Page, line: string): Locator {
	return lookLaterGroup(page).getByRole("button", { name: `Mark to look at later: ${line}` });
}
/** The same button once the line is marked. */
export function unmarkButton(page: Page, line: string): Locator {
	return lookLaterGroup(page).getByRole("button", { name: `Take the mark off: ${line}` });
}

/** The flag's words in the card and under a line. */
export const LOOK_LATER_TITLE = "Marked to look at later";
export const LOOK_LATER_CHIP = "Flag: look at this later";

/** The card's list item that says this ("Gomez marked Lurch Hardware to look at later."), which holds its title and its buttons. */
export function flagItem(card: Locator, reason: string): Locator {
	return card.getByRole("listitem").filter({ hasText: reason });
}
