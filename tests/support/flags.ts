import { expect, type Locator, type Page } from "@playwright/test";
import { menuPanel, openMenu } from "./menu";
import { openAs, type Who } from "./people";

/**
 * Helpers for the warning flags (home-budget's Flags card on `/dashboard` and the flag under a Lynx Ledger line), in the demo:
 * the Addams household, with the seed's Thursday, Dec 3, as "today". Every page load starts over, so a test can answer anything.
 *
 * The app answers a flag two ways ("It's fine" and "Remind me in a week"); the older app had one "Dismiss" button. The
 * specs tagged @flag-actions need the new buttons; the one tagged @no-flag-actions is the old button's check (see
 * `playwright.config.ts`). Delete the old branch once the change is on home-budget's main.
 */

/** Opens the dashboard as that person and waits for the Flags card's list. */
export async function openFlags(page: Page, who: Who = "admin"): Promise<Locator> {
	await openAs(page, who, "/dashboard");
	await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
	const card = flagsCard(page);
	await expect(card.getByRole("heading", { level: 3 }).first()).toBeVisible();
	return card;
}

/** The dashboard's Flags card. */
export function flagsCard(page: Page): Locator {
	return page.getByRole("region", { name: "Flags", exact: true });
}

/** The title of each flag in the card, highest first (each flag is a level-3 heading). */
export function flagTitles(card: Locator): Locator {
	return card.getByRole("heading", { level: 3 });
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
export function remindButtons(scope: Page | Locator): Locator {
	return scope.getByRole("button", { name: /^Remind me in a week: / });
}
/** The older app's one button. */
export function dismissButtons(scope: Page | Locator): Locator {
	return scope.getByRole("button", { name: /^Dismiss: / });
}

/** The Undo line's button after an answer ("Undo. <what was said>"). */
export function undoButton(scope: Page | Locator): Locator {
	return scope.getByRole("button", { name: /^Undo\. / });
}

/** The Dashboard link in the sidebar, with the count of open flags when there is one ("Dashboard, 7 flags"). */
export function dashboardLink(nav: Locator): Locator {
	return nav.getByRole("link", { name: "Dashboard" });
}

/**
 * The Dashboard link's name for this many open flags: "Dashboard, 3 flags", "Dashboard, 1 flag", and just "Dashboard" for none
 * (a screen reader's name may put a space before the comma, where the hidden count starts).
 */
export function dashboardName(open: number): RegExp {
	if (open <= 0) return /^Dashboard$/;
	// `open` is a number from the test, never user input.
	// eslint-disable-next-line security/detect-non-literal-regexp
	return new RegExp(`^Dashboard ?, ${String(open)} ${open === 1 ? "flag" : "flags"}$`);
}

/**
 * Waits until the Dashboard link says this many flags are open. A phone's menu is a modal panel: it is opened to look, and
 * closed again so the page behind it can be pressed (a wide screen has the sidebar in the page and nothing to open).
 */
export async function expectOpenFlags(page: Page, open: number): Promise<void> {
	const nav = await openMenu(page);
	await expect(dashboardLink(nav).first()).toHaveAccessibleName(dashboardName(open));
	await closeMenuPanel(page);
}

/** Closes the phone's menu panel with Escape when it is open (nothing to do on a wide screen). */
export async function closeMenuPanel(page: Page): Promise<void> {
	if (!(await menuPanel(page).isVisible())) return;
	await page.keyboard.press("Escape");
	await expect(menuPanel(page)).toBeHidden();
}

/** How many flags the Dashboard link says are open, once it says (it waits for the count to arrive: the shell reads it after sign-in). */
export async function openFlagCount(nav: Locator): Promise<number> {
	await expect(dashboardLink(nav).first()).toHaveAccessibleName(/, \d+ flags?$/);
	const text = await dashboardLink(nav).first().textContent();
	const found = /, (\d+) flags?/.exec(text ?? "");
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
 * The specs tagged @look-later need it (see `playwright.config.ts`).
 */
export function lookLaterGroup(page: Page): Locator {
	return page.getByRole("group", { name: "Look at this later" });
}

/** The group's one button; `line` is the transaction's name ("Lurch Hardware"). */
export function markButton(page: Page, line: string): Locator {
	return lookLaterGroup(page).getByRole("button", { name: `Mark to look at later: ${line}` });
}
export function unmarkButton(page: Page, line: string): Locator {
	return lookLaterGroup(page).getByRole("button", { name: `Take the mark off: ${line}` });
}

/** The flag's words in the card and under a line. */
export const LOOK_LATER_TITLE = "Marked to look at later";
export const LOOK_LATER_CHIP = "Flag: look at this later";

/** The Flags card's list item that says this ("Gomez marked Lurch Hardware to look at later."), which holds its title and its buttons. */
export function flagItem(card: Locator, reason: string): Locator {
	return card.getByRole("listitem").filter({ hasText: reason });
}
