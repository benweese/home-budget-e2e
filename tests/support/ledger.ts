import { expect, type Locator, type Page } from "@playwright/test";
import { unsigned } from "./money";
import { openAs, type Who } from "./people";

/**
 * Helpers for the Lynx Ledger page (home-budget's `/ledger`), in the demo: the fictional Addams household, with the seed's
 * Thursday, Dec 3, as "today". Every page load starts over, so a test can change anything.
 */

/** Opens the Lynx Ledger as that person (`extra` is more switches, like `&mock=red`) and waits until it has loaded. */
export async function openLedger(page: Page, who: Who = "admin", extra = ""): Promise<void> {
	await openAs(page, who, "/ledger", extra);
	await expect(page.getByRole("heading", { level: 1, name: "The Lynx Ledger" })).toBeVisible();
	await expect(addButton(page)).toBeVisible();
}

/** The page's own "Add a transaction" button (each day has one of its own, named "Add a transaction on <day>"). */
export function addButton(page: Page): Locator {
	return page.getByRole("button", { name: "Add a transaction", exact: true });
}

/** A day's heading ("Thu Dec 3"): only the days this screen shows are in the page's roles (a phone shows one). */
export function dayHeading(page: Page, name: string): Locator {
	return page.getByRole("heading", { level: 2, name, exact: true });
}

/** The box that says the day and its balance (or a Danger zone jump) after a move; a status line with those words. */
export function announcement(page: Page, text: string | RegExp): Locator {
	return page.getByRole("status").filter({ hasText: text });
}

/**
 * One transaction's button: "Edit <name> ..." (or "View <name> ..." when it is locked, or Private and someone else's).
 * A wide screen shows five days and the same merchant can be on several, so `amount` ("$32.10") says which one. Its sign
 * is left off (a hyphen and a minus sign both find "$32.10"): the drawn minus is hidden from a screen reader, which hears
 * "Money out" instead, so the button's name has no sign to find.
 */
export function entry(page: Page, name: string, amount = ""): Locator {
	// `name` and `amount` are fixed text from the tests, never user input.
	// eslint-disable-next-line security/detect-non-literal-regexp
	const words = new RegExp(`^(Edit|View) ${escapeRegExp(name)}\\b.*${escapeRegExp(unsigned(amount))}`);
	return page.getByRole("button", { name: words });
}

/**
 * The list item of that transaction (what a person reads: the name, the signed amount, the tags). It does not need the entry
 * to be a button, so it works on a build that has the day view but not yet the edit form (where entries are plain text).
 */
export function entryRow(page: Page, name: string, amount = ""): Locator {
	// `name` and `amount` are fixed text from the tests, never user input.
	// eslint-disable-next-line security/detect-non-literal-regexp
	const words = new RegExp(`^(?:(?:Edit|View) )?${escapeRegExp(name)}.*${escapeRegExp(unsigned(amount))}`);
	return page.getByRole("listitem").filter({ hasText: words });
}

/**
 * Shows a day through "Pick a day" and "Show this day" (the same on a phone and a wide screen), and waits for its heading.
 * `heading` is the day's words ("Mon Dec 7"); `iso` is the date typed into the field.
 */
export async function showDay(page: Page, iso: string, heading: string): Promise<void> {
	await page.getByLabel("Pick a day").fill(iso);
	await page.getByRole("button", { name: "Show this day" }).click();
	await expect(dayHeading(page, heading)).toBeVisible();
}

/** Fills the Add form and presses "Add transaction". `income` picks "Income (money in)". */
export async function addTransaction(
	page: Page,
	{ amount, note, income = false }: { amount: string; note: string; income?: boolean },
): Promise<void> {
	await addButton(page).click();
	if (income) await page.getByRole("radio", { name: "Income (money in)" }).check();
	await page.getByLabel("Amount").fill(amount);
	await page.getByLabel("What is it?").fill(note);
	await page.getByRole("button", { name: "Add transaction" }).click();
}

/** Turns "Reorder lines" on: every line you can pick up gets a handle, its place and the Move buttons. */
export async function reorderOn(page: Page): Promise<void> {
	await page.getByRole("button", { name: "Reorder lines" }).click();
	await expect(page.getByRole("button", { name: "Done reordering" })).toBeVisible();
}

/** A line's "Move to a day" button, named for the line and its place in the day ("Move to a day, Gloom Coffee, 2 of 2"). */
export function moveToDayButton(page: Page, name: string, place = ""): Locator {
	// `name` and `place` are fixed text from the tests, never user input.
	// eslint-disable-next-line security/detect-non-literal-regexp
	const words = new RegExp(`^Move to a day, ${escapeRegExp(name)}, ${escapeRegExp(place)}`);
	return page.getByRole("button", { name: words });
}

/**
 * Drags a line's handle onto something with a real mouse (down, a dozen small moves, up): the handle follows the pointer
 * itself, so this is what a person does. A wide screen only; a phone shows one day and has no other day to drop on.
 */
export async function dragHandle(page: Page, handle: Locator, onto: Locator): Promise<void> {
	// A real mouse can't reach past the window: scroll so the middle between the handle and what it goes onto is in view.
	await handle.scrollIntoViewIfNeeded();
	const first = await handle.boundingBox();
	const second = await onto.boundingBox();
	expect(first, "the handle is on screen").not.toBeNull();
	expect(second, "there is something on screen to drop on").not.toBeNull();
	const middle =
		((first?.y ?? 0) + (first?.height ?? 0) / 2 + (second?.y ?? 0) + (second?.height ?? 0) / 2) / 2;
	await page.evaluate(
		(by) => {
			window.scrollBy(0, by);
		},
		middle - (page.viewportSize()?.height ?? 800) / 2,
	);
	const from = await handle.boundingBox();
	const to = await onto.boundingBox();
	expect(from, "the handle is still on screen").not.toBeNull();
	expect(to, "the line to drop on is still on screen").not.toBeNull();
	const start = { x: (from?.x ?? 0) + (from?.width ?? 0) / 2, y: (from?.y ?? 0) + (from?.height ?? 0) / 2 };
	const end = { x: (to?.x ?? 0) + (to?.width ?? 0) / 2, y: (to?.y ?? 0) + (to?.height ?? 0) / 2 };
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.mouse.move(end.x, end.y, { steps: 12 });
	await page.mouse.up();
}

/** The open "Move to a day" form for a line: a group named "Move <name>" with its Day and Place in the day fields. */
export function moveForm(page: Page, name: string): Locator {
	return page.getByRole("group", { name: `Move ${name}`, exact: true });
}

/**
 * The lines of a day, in the order they are drawn, as their buttons' names ("Edit Gloom Coffee ..."): the day is the region
 * named by its heading. Only the days this screen shows are in the page (a phone shows one).
 */
export function dayLines(page: Page, heading: string): Locator {
	return page
		.getByRole("region", { name: heading, exact: true })
		.getByRole("button", { name: /^(Edit|View) / });
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
