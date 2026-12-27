import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Helpers for getting around home-budget: the page menu, the Account page and the demo login. Specs call these instead
 * of writing the menu's words, so a change to the app's navigation is fixed in one place.
 *
 * The app has two layouts. On a wide screen the sidebar is part of the page: one flat list of pages, and at its foot one
 * link to the Account page. Narrower (or at large text) the same sidebar is a panel behind a "Menu" button, which on a
 * phone is the last tab of the bottom bar. `openMenu` works in both.
 */

/** The page list's landmark, in the wide sidebar and in the panel. */
export function switchPageNav(page: Page): Locator {
	return page.getByRole("navigation", { name: "Switch page" });
}

/**
 * The "Menu" button that opens the sidebar as a panel, wherever the app puts it (the banner or the bottom tab bar). It
 * only exists where the sidebar is a panel. Matched with `aria-haspopup` so the panel's "Close menu" never counts.
 */
export function menuButton(page: Page): Locator {
	return page
		.getByRole("button", { name: "Menu", exact: true })
		.and(page.locator("button[aria-haspopup='dialog']"));
}

/** The phone's bottom tab bar: the "Pages" navigation. */
export function tabBar(page: Page): Locator {
	return page.getByRole("navigation", { name: "Pages", exact: true });
}

/** The four page tabs of the bottom bar (links), without the Menu button. */
export function tabLinks(page: Page): Locator {
	return tabBar(page).getByRole("link");
}

/** The sidebar as a panel: the modal dialog the Menu button opens. Its contents are not in the page until then. */
export function menuPanel(page: Page): Locator {
	return page.getByRole("dialog", { name: "Menu", exact: true });
}

/**
 * Opens the sidebar's panel when it is shut. A no-op on a wide screen, where there is no Menu button. It does not wait
 * for the button to be drawn, so wait for the page first (`openMenu` does).
 */
export async function openMenuPanel(page: Page): Promise<void> {
	const button = menuButton(page);
	if (!(await button.isVisible())) return;
	if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
	await expect(menuPanel(page)).toBeVisible();
}

/** Shuts the sidebar's panel with Escape, when it is open (nothing to do on a wide screen). */
export async function closeMenuPanel(page: Page): Promise<void> {
	if (!(await menuPanel(page).isVisible())) return;
	await page.keyboard.press("Escape");
	await expect(menuPanel(page)).toHaveCount(0);
}

/** The page list with its links showing: waits for the app to draw, then opens the panel if the screen needs it. */
export async function openMenu(page: Page): Promise<Locator> {
	const nav = switchPageNav(page);
	const links = nav.getByRole("link");
	await expect(links.or(menuButton(page)).first()).toBeVisible();
	await openMenuPanel(page);
	await expect(links.first()).toBeVisible();
	return nav;
}

/**
 * Asserts the menu lists every page in `has` and none in `lacks`, opening it first. Other entries are fine: the app
 * gains pages, so the list is never compared whole. It retries until the list settles, since some entries depend on the
 * screen width, which the app reads after the page has drawn.
 */
export async function expectMenu(
	page: Page,
	{ has, lacks = [] }: { has: readonly string[]; lacks?: readonly string[] },
): Promise<void> {
	const nav = await openMenu(page);
	for (const name of has) await expect(menuLink(nav, name)).toBeVisible();
	for (const name of lacks) await expect(menuLink(nav, name)).toHaveCount(0);
}

/**
 * One page's link, by its words. Some links carry a count in their name ("Dashboard, 3 flags", "Reminders, 2 due"), so
 * the words match exactly, or followed by that count.
 */
export function menuLink(nav: Locator, name: string): Locator {
	// `name` is fixed text from the tests, never user input.
	// eslint-disable-next-line security/detect-non-literal-regexp
	return nav.getByRole("link", { name: new RegExp(`^${escapeRegExp(name)}( ?, \\d+ (flags?|due))?$`) });
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The pages in the menu that only list other pages. */
export type Hub = "Bills and dates" | "Goals" | "Reports";

/** Opens a page that lives in a hub, the way a person does: the menu, the hub, then the page's row. */
export async function openPage(page: Page, name: string, hub: Hub): Promise<void> {
	const nav = await openMenu(page);
	await menuLink(nav, hub).click();
	await expect(page.getByRole("heading", { level: 1, name: hub, exact: true })).toBeVisible();
	await menuLink(page.getByRole("main"), name).click();
}

/** Opens one of the report pages (Monthly recap, Year in review, Spending breakdown) from the Reports hub. */
export async function openReport(page: Page, name: string): Promise<void> {
	await openPage(page, name, "Reports");
}

/**
 * The demo's login button(s) in the header. There is one, "Logged in as <name>". The pattern also matches "Log in as",
 * so a count of one catches a stray second login button.
 */
export function loginButtons(page: Page): Locator {
	return page.getByRole("banner").getByRole("button", { name: /^Log(ged)? in as / });
}

/** Where the header says who is using the demo: the "Logged in as <name>" button. */
export function whoIsIn(page: Page): Locator {
	return page.getByRole("banner").getByRole("button", { name: /^Logged in as / });
}

/** Asserts the demo's header says exactly "Logged in as <name>". */
export async function expectSignedInAs(page: Page, name: string): Promise<void> {
	// `name` is a fictional first name from the tests, never user input.
	// eslint-disable-next-line security/detect-non-literal-regexp
	await expect(whoIsIn(page)).toHaveText(new RegExp(`^Logged in as ${name}$`));
}

/** Switches the demo to `name`. The one login button flips to the other person, so `name` must not be in already. */
export async function switchTo(page: Page, name: string): Promise<void> {
	const button = whoIsIn(page);
	await expect(button).toBeVisible();
	await expect(button, `the demo is not already logged in as ${name}`).not.toContainText(name);
	await button.click();
	await expectSignedInAs(page, name);
}

/** The avatar menu's landmark. Only the @avatar-menu tests use it (see `playwright.config.ts`). */
export function accountMenu(page: Page): Locator {
	return page.getByRole("navigation", { name: "Account menu" });
}

/** Opens the avatar menu when it is shut, and returns its landmark. Only the @avatar-menu tests use it. */
export async function openAvatarMenu(page: Page): Promise<Locator> {
	// The avatar sits at the sidebar's foot: on a narrow screen that means opening the panel first.
	await openMenuPanel(page);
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
 * The link at the sidebar's foot to the Account page. Its name is the person's name and "Account and settings", plus
 * ", current section" on a page the Account page leads to.
 */
export function accountFootLink(page: Page): Locator {
	// A fixed pattern over the link's own name, never input.
	// eslint-disable-next-line security/detect-unsafe-regex
	return page.getByRole("link", { name: /\bAccount and settings( ?, current section)?$/ });
}

/** The lists on the Account page ("Manage" for the admin, and "Settings and help"). */
export function accountPageLists(page: Page): Locator {
	return page.getByRole("main").getByRole("region", { name: /^(Manage|Settings and help)$/ });
}

/** Goes to the Account page through the sidebar's foot link, as a person would. */
async function goToAccountPage(page: Page): Promise<void> {
	await expect(switchPageNav(page).or(menuButton(page)).first()).toBeVisible();
	await openMenuPanel(page);
	await accountFootLink(page).click();
	await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
}

/** Opens one of the admin's pages (Reconcile, Aliases, Settings and so on) from its row on the Account page. */
export async function openAdminPage(page: Page, name: string): Promise<void> {
	await goToAccountPage(page);
	await accountPageLists(page).getByRole("link", { name, exact: true }).click();
}

/**
 * Asserts the Account page offers the pages in `has` and none in `lacks`. It leaves you on the Account page. Pages in
 * the sidebar (Dashboard, Can I spend this?) are checked with `expectMenu`.
 */
export async function expectAdminPages(
	page: Page,
	{ has, lacks = [] }: { has: readonly string[]; lacks?: readonly string[] },
): Promise<void> {
	await goToAccountPage(page);
	const main = page.getByRole("main");
	for (const name of has) await expect(main.getByRole("link", { name, exact: true })).toBeVisible();
	for (const name of lacks) await expect(main.getByRole("link", { name, exact: true })).toHaveCount(0);
}

/**
 * Asserts the real (API) build says who is signed in. There is no demo login there: the name is on the sidebar's foot
 * link, so on a narrow screen this opens the panel to look and shuts it again.
 */
export async function expectApiSignedInAs(page: Page, name: string): Promise<void> {
	const foot = accountFootLink(page);
	await expect(foot.or(menuButton(page)).first()).toBeVisible();
	const openedPanel = !(await foot.isVisible()) && (await menuButton(page).isVisible());
	if (openedPanel) await openMenuPanel(page);
	try {
		await expect(foot.locator(".sidebar-foot-name")).toHaveText(name);
	} finally {
		if (openedPanel) await closeMenuPanel(page);
	}
}
