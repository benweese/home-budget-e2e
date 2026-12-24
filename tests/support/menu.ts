import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Helpers for the page menu and the demo login, written to work with both versions of the app's header:
 *  - the old one: a row of links on a phone and a "Switch page" menu from 56rem; two buttons "Log in as <name>"
 *    and a "Signed in as <name>" line;
 *  - the new one: one "Menu" button at every width, and ONE button "Logged in as <name>" that flips the person.
 *  - the sidebar: a left sidebar from 74rem (page groups Daily / Manage / Bob that fold, the avatar menu at its foot), and
 *    on anything narrower (or at large text) a "Menu" button in the banner that opens the same sidebar as a panel (a modal
 *    dialog named "Menu"; its contents are not in the page until it is open);
 *  - the bottom tab bar (home-budget's phone layout, ADR 0033): below the sidebar's width the header has no Menu button; five
 *    icon-only tabs sit in a `<nav aria-label="Pages">` fixed to the bottom of the screen, four links (Can I spend this?, The Lynx
 *    Ledger, Goals (Savings plans before the hubs), Ask Bob) and ONE button named "Menu" that opens the same panel. `menuButton` finds that button
 *    wherever the app puts it (the banner, or the tab bar), so `openMenu` and the helpers built on it work with both;
 *  - the flat sidebar and the Account page: ONE flat list of seven pages, no groups, and at its foot ONE plain link
 *    ("<name>, Account and settings") to the Account page, which lists the admin's editors (Manage), Settings and Help.
 *    `openAdminPage` and `expectAdminPages` work with this version and with the sidebar above (where the editors are
 *    in the sidebar's Manage group and the avatar menu holds Account); `hasAccountLink` tells them apart.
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
 * The sidebar's "Menu" button: a real button that only exists where the sidebar is a panel. In the earlier apps it is in the
 * banner; with the bottom tab bar it is the fifth tab of the "Pages" navigation. Found by its name and `aria-haspopup`, so
 * it is the same call for both (the panel's own button is "Close menu", never exactly "Menu").
 */
export function menuButton(page: Page): Locator {
	return page
		.getByRole("button", { name: "Menu", exact: true })
		.and(page.locator("button[aria-haspopup='dialog']"));
}

/** The phone's bottom tab bar: the "Pages" navigation (it only exists in an app with `TabBar.tsx`, below the sidebar's width). */
export function tabBar(page: Page): Locator {
	return page.getByRole("navigation", { name: "Pages", exact: true });
}

/** The four page tabs of the bottom bar (links), without the Menu button. */
export function tabLinks(page: Page): Locator {
	return tabBar(page).getByRole("link");
}

/** The sidebar as a panel (a phone, a narrow window or large text): the modal dialog the Menu button opens. */
export function menuPanel(page: Page): Locator {
	return page.getByRole("dialog", { name: "Menu", exact: true });
}

/** The sidebar's group buttons (Daily, Manage, Bob): the `<summary>` of each folding group inside "Switch page". */
export function groupSummaries(page: Page): Locator {
	return switchPageNav(page)
		.locator("summary")
		.filter({ hasText: /^\s*(Daily|Manage|Bob)\b/ });
}

/** One sidebar group's button, by its name ("Daily", "Manage" or "Bob"). */
export function groupSummary(page: Page, name: "Daily" | "Manage" | "Bob"): Locator {
	return groupSummaries(page).filter({ hasText: name });
}

/** True when the group's disclosure is open (its page links are showing). */
export async function isGroupOpen(page: Page, name: "Daily" | "Manage" | "Bob"): Promise<boolean> {
	return groupSummary(page, name).evaluate(
		(summary: HTMLElement) =>
			summary.parentElement instanceof HTMLDetailsElement && summary.parentElement.open,
	);
}

/**
 * Opens the sidebar's panel when the app has one and it is shut (the Menu button says so with `aria-expanded`). A no-op
 * on a wide screen, and against the old header, where there is no such button.
 */
export async function openMenuPanel(page: Page): Promise<void> {
	const button = menuButton(page);
	if (!(await button.isVisible())) return;
	if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
	await expect(menuPanel(page)).toBeVisible();
}

/** Opens every folded group of the sidebar so all its page links show (they are all open on a first visit). */
async function openGroups(page: Page): Promise<void> {
	const groups = groupSummaries(page);
	for (let index = 0; index < (await groups.count()); index += 1) {
		const summary = groups.nth(index);
		const open = await summary.evaluate(
			(element: HTMLElement) =>
				element.parentElement instanceof HTMLDetailsElement && element.parentElement.open,
		);
		if (!open) await summary.click();
	}
}

/**
 * The "Switch page" navigation with its page links showing: opens the menu when there is one to open (the old header's
 * "Menu" summary, or the sidebar's panel on a narrow screen), unfolds the sidebar's groups, and leaves the links alone
 * when they are already visible (the old header's row of links on a phone, or a menu already open).
 */
export async function openMenu(page: Page): Promise<Locator> {
	const nav = switchPageNav(page);
	const links = nav.getByRole("link");
	const summary = menuSummary(page);
	// Wait for the navigation to be drawn (the links, the menu's button, or a group's button) before asking which it is.
	await expect(links.or(summary).or(menuButton(page)).or(groupSummaries(page)).first()).toBeVisible();
	if (await menuButton(page).isVisible()) {
		await openMenuPanel(page);
	} else if (!(await links.first().isVisible()) && (await summary.isVisible())) {
		await summary.click();
	}
	await openGroups(page);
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
	for (const name of has) await expect(pageLink(nav, name)).toBeVisible();
	for (const name of lacks) await expect(pageLink(nav, name)).toHaveCount(0);
}

/**
 * One page's link in the menu, by its words. The Dashboard link carries the number of open flags once the app has them
 * (its name reads "Dashboard, 3 flags"; "1 flag" for one), and Reminders the number due or overdue ("Reminders, 2 due"), so the
 * words match exactly, or followed by that count.
 */
export function pageLink(nav: Locator, name: string): Locator {
	// `name` is fixed text from the tests, never user input.
	// eslint-disable-next-line security/detect-non-literal-regexp
	return nav.getByRole("link", { name: new RegExp(`^${escapeRegExp(name)}( ?, \\d+ (flags?|due))?$`) });
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * True when the app under test groups its pages into three hubs (Bills and dates, Goals, Reports): the menu lists the hubs
 * and each hub page lists its pages. playwright.config.ts decides from the app's source and passes it in E2E_HUBS.
 */
export const HUBS = process.env.E2E_HUBS !== "0";

export type Hub = "Bills and dates" | "Goals" | "Reports";

/**
 * Opens a page that lives in a hub, the way a person does: the menu, the hub, then the page's row. Against an app without
 * hubs the page is in the menu itself.
 */
export async function openPage(page: Page, name: string, hub: Hub): Promise<void> {
	const nav = await openMenu(page);
	if (!HUBS) {
		await pageLink(nav, name).click();
		return;
	}
	await pageLink(nav, hub).click();
	await expect(page.getByRole("heading", { level: 1, name: hub, exact: true })).toBeVisible();
	await pageLink(page.getByRole("main"), name).click();
}

/**
 * Opens one of the report pages (Monthly recap, Year in review, Spending breakdown): in the Reports hub, or before the hubs
 * a row on the Account page.
 */
export async function openReport(page: Page, name: string): Promise<void> {
	if (HUBS) {
		await openPage(page, name, "Reports");
		return;
	}
	await openMenuPanel(page);
	await accountFootLink(page).click();
	await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
	await accountPageLists(page).getByRole("link", { name, exact: true }).click();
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
	// In the sidebar the avatar sits at the foot of it: on a narrow screen that means opening the panel first.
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
 * The flat sidebar's foot: ONE plain link to the Account page, named by the person's name and "Account and settings" (and
 * ", current section" on a page the Account page leads to). Absent from the older apps, where the name never ends so.
 */
export function accountFootLink(page: Page): Locator {
	return page.getByRole("link", { name: /\bAccount and settings( ?, current section)?$/ });
}

/** The lists on the Account page (the admin's "Manage" editors, then "Settings and help"): named regions in the page's main area. */
export function accountPageLists(page: Page): Locator {
	return page.getByRole("main").getByRole("region", { name: /^(Manage|Settings and help)$/ });
}

/**
 * True when the app under test has the flat sidebar's Account link, false for the older headers and sidebars. It waits until
 * the app has drawn whichever it has (the foot link, the earlier sidebar's avatar button, or the old header's "Signed in as"
 * line, all of which appear once the session is read, a moment after the page list), so it never answers too early, and it
 * opens the sidebar's panel first on a narrow screen. It does not need the page list to be showing, so the old header's closed
 * "Switch page" menu is fine.
 */
export async function hasAccountLink(page: Page): Promise<boolean> {
	await expect(switchPageNav(page).or(menuButton(page)).first()).toBeVisible();
	await openMenuPanel(page);
	const oldLine = page.getByRole("banner").locator("p:not(.site-account *)", { hasText: "Signed in as" });
	await expect(
		accountFootLink(page).or(accountMenu(page).locator("summary")).or(oldLine).first(),
	).toBeVisible();
	return (await accountFootLink(page).count()) > 0;
}

/**
 * Opens one of the admin's pages (Reconcile, Aliases, Cards, Tags, Recurring, Money movements, Settings) from the menu,
 * whichever app is under test: the row on the Account page (flat sidebar), or the link in the earlier sidebar's list.
 */
export async function openAdminPage(page: Page, name: string): Promise<void> {
	if (await hasAccountLink(page)) {
		await accountFootLink(page).click();
		await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
		await accountPageLists(page).getByRole("link", { name, exact: true }).click();
	} else {
		const nav = await openMenu(page);
		await nav.getByRole("link", { name, exact: true }).click();
	}
}

/**
 * Asserts the admin's pages `has` are offered and `lacks` are not, in whichever place this app offers them: the Account
 * page's lists (flat sidebar) or the earlier sidebar's menu. Pages in both versions' sidebar (Dashboard, Can I spend
 * this?) are checked with `expectMenu`.
 */
export async function expectAdminPages(
	page: Page,
	{ has, lacks = [] }: { has: readonly string[]; lacks?: readonly string[] },
): Promise<void> {
	if (await hasAccountLink(page)) {
		await accountFootLink(page).click();
		await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
		const main = page.getByRole("main");
		for (const name of has) await expect(main.getByRole("link", { name, exact: true })).toBeVisible();
		for (const name of lacks) await expect(main.getByRole("link", { name, exact: true })).toHaveCount(0);
	} else {
		await expectMenu(page, { has, lacks });
	}
}

/**
 * Asserts the real (API) build's header says who is signed in, in whichever way this header does: the old header's
 * "Signed in as <name>" paragraph in the banner, the avatar button's own name "<name>, account menu" (the avatar
 * menu, with or without the "Signed in as" line the first version of it had inside its panel), or the flat sidebar's
 * Account link at its foot (the name drawn in it). Written for all of them so the order the repos merge in does not matter.
 */
export async function expectApiSignedInAs(page: Page, name: string): Promise<void> {
	const oldLine = page.getByRole("banner").locator("p:not(.site-account *)", { hasText: "Signed in as" });
	const avatar = accountMenu(page).locator("summary");
	const foot = accountFootLink(page);
	await expect(oldLine.or(avatar).or(foot).or(menuButton(page)).first()).toBeVisible();
	// The sidebar's foot is at its bottom: on a narrow screen it is inside the panel, which is opened to look and shut again.
	const openedPanel = !(await avatar.or(foot).first().isVisible()) && (await menuButton(page).isVisible());
	if (openedPanel) await openMenuPanel(page);
	try {
		await expect(oldLine.or(avatar).or(foot).first()).toBeVisible();
		if (await foot.isVisible()) {
			await expect(foot.locator(".sidebar-foot-name")).toHaveText(name);
			return;
		}
		if (await avatar.isVisible()) {
			await expect(avatar.locator(".visually-hidden")).toHaveText(`${name}, account menu`);
			return;
		}
		await expect(oldLine).toHaveText(`Signed in as ${name}`);
	} finally {
		if (openedPanel) await closeMenuPanel(page);
	}
}

/** Shuts the sidebar's panel with Escape, when it is open (and does nothing where there is no panel). */
export async function closeMenuPanel(page: Page): Promise<void> {
	if (!(await menuPanel(page).isVisible())) return;
	await page.keyboard.press("Escape");
	await expect(menuPanel(page)).toHaveCount(0);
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
