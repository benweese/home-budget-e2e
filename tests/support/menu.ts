import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Helpers for the page menu and the demo login, written to work with both versions of the app's header:
 *  - the old one: a row of links on a phone and a "Switch page" menu from 56rem; two buttons "Log in as <name>"
 *    and a "Signed in as <name>" line;
 *  - the new one: one "Menu" button at every width, and ONE button "Logged in as <name>" that flips the person.
 * The specs call these, never the header's words, so the order the two repos merge in does not matter. Once the old
 * header is gone, the old branches here can be deleted. The run-time old/new branches below are intentional until that
 * follow-up: detecting the header from the page is what lets the same spec pass against both.
 */

/** The "Switch page" navigation landmark (its name is the same in both versions). */
export function switchPageNav(page: Page): Locator {
	return page.getByRole("navigation", { name: "Switch page" });
}

/** The menu's button: "Menu" in the new header, "Switch page" (56rem and up) in the old one. */
export function menuSummary(page: Page): Locator {
	return switchPageNav(page)
		.locator("summary")
		.filter({ hasText: /^\s*(Menu|Switch page)\s*$/ });
}

/**
 * The "Switch page" navigation with its page links showing: opens the menu when there is one to open, and leaves the
 * links alone when they are already visible (the old header's row of links on a phone, or a menu already open).
 */
export async function openMenu(page: Page): Promise<Locator> {
	const nav = switchPageNav(page);
	const links = nav.getByRole("link");
	const summary = menuSummary(page);
	// Wait for the navigation to be drawn (the links, or the menu's button) before asking which of the two it is.
	await expect(links.or(summary).first()).toBeVisible();
	if (!(await links.first().isVisible()) && (await summary.isVisible())) await summary.click();
	await expect(links.first()).toBeVisible();
	return nav;
}

/**
 * Asserts the menu lists every page in `has` and none in `lacks`, opening it first. Other entries are fine: the app
 * gains pages (Settings for the admin, the Lynx Ledger for everyone), so the list is never compared whole. It retries
 * until the list settles: the new menu decides whether to list Reconcile from the screen width after the page has drawn.
 */
export async function expectMenu(
	page: Page,
	{ has, lacks = [] }: { has: readonly string[]; lacks?: readonly string[] },
): Promise<void> {
	const nav = await openMenu(page);
	for (const name of has) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
	for (const name of lacks) await expect(nav.getByRole("link", { name, exact: true })).toHaveCount(0);
}

/** Every demo login button in the header: the old "Log in as <name>" pair, or the new single "Logged in as <name>". */
export function loginButtons(page: Page): Locator {
	return page.getByRole("banner").getByRole("button", { name: /^Log(ged)? in as / });
}

/** True when the header has the new single "Logged in as <name>" button (waits for the login to be drawn first). */
export async function hasSingleLogin(page: Page): Promise<boolean> {
	await expect(loginButtons(page).first()).toBeVisible();
	return (
		(await page
			.getByRole("banner")
			.getByRole("button", { name: /^Logged in as / })
			.count()) > 0
	);
}

/** The names the header's login buttons have for a page opened as the member: one each, or the single new button. */
export async function expectedLoginNames(
	page: Page,
	people: readonly string[],
	inNow: string,
): Promise<string[]> {
	return (await hasSingleLogin(page)) ? [`Logged in as ${inNow}`] : people.map((name) => `Log in as ${name}`);
}

/**
 * Whatever the header uses to say who is using the app: the old "Signed in as <name>" line (a paragraph with no role of
 * its own, so found by its words) or the new "Logged in as <name>" button.
 */
export function whoIsIn(page: Page): Locator {
	const header = page.getByRole("banner");
	// The avatar menu's own "Signed in as" line sits inside its landmark: it is the real app's, not the old header's.
	return header
		.locator("p:not(.site-account *)", { hasText: "Signed in as" })
		.or(header.getByRole("button", { name: /^Logged in as / }));
}

/** The avatar menu's landmark (at the right edge of the header: Account, Settings for the admin, Log out). */
export function accountMenu(page: Page): Locator {
	return page.getByRole("navigation", { name: "Account menu" });
}

/** Opens the avatar menu (when it is shut) and returns its landmark, with its entries showing. */
export async function openAvatarMenu(page: Page): Promise<Locator> {
	const nav = accountMenu(page);
	const summary = nav.locator("summary");
	await expect(summary).toBeVisible();
	if (!(await nav.locator("details").evaluate((details: HTMLDetailsElement) => details.open))) {
		await summary.click();
	}
	await expect(nav.getByRole("link").first()).toBeVisible();
	return nav;
}

/**
 * Asserts the real (API) build's header says who is signed in, in whichever way this header does: the old header's
 * "Signed in as <name>" paragraph in the banner, or the avatar button's own name "<name>, account menu" (the avatar
 * menu, with or without the "Signed in as" line the first version of it had inside its panel). Written for all of
 * them so the order the two repos merge in does not matter.
 */
export async function expectApiSignedInAs(page: Page, name: string): Promise<void> {
	const oldLine = page.getByRole("banner").locator("p:not(.site-account *)", { hasText: "Signed in as" });
	const avatar = accountMenu(page).locator("summary");
	await expect(oldLine.or(avatar).first()).toBeVisible();
	if (await avatar.isVisible()) {
		await expect(avatar.locator(".visually-hidden")).toHaveText(`${name}, account menu`);
		return;
	}
	await expect(oldLine).toHaveText(`Signed in as ${name}`);
}

/** Asserts the header says exactly "Signed in as <name>" (old) or "Logged in as <name>" (new). */
export async function expectSignedInAs(page: Page, name: string): Promise<void> {
	// `name` is a fictional first name from the tests, never user input.
	// eslint-disable-next-line security/detect-non-literal-regexp
	await expect(whoIsIn(page)).toHaveText(new RegExp(`^(Signed|Logged) in as ${name}$`));
}

/**
 * Switches the demo to `name` through the header: the old header's "Log in as <name>" button, or the new header's
 * single button, which flips to the other person (so `name` must not be the person already in).
 */
export async function switchTo(page: Page, name: string): Promise<void> {
	const header = page.getByRole("banner");
	const named = header.getByRole("button", { name: `Log in as ${name}` });
	const single = header.getByRole("button", { name: /^Logged in as / });
	await expect(named.or(single)).toBeVisible();
	if (await named.isVisible()) {
		await named.click();
	} else {
		await expect(single, `the demo is not already logged in as ${name}`).not.toContainText(name);
		await single.click();
	}
	await expectSignedInAs(page, name);
}
