import { expect, test } from "@playwright/test";
import {
	accountMenu,
	expectMenu,
	groupSummaries,
	groupSummary,
	isGroupOpen,
	loginButtons,
	menuButton,
	menuPanel,
	openAvatarMenu,
	openMenu,
	openMenuPanel,
	switchPageNav,
	switchTo,
} from "./support/menu";
import { openAs } from "./support/people";

/**
 * The header as home-budget's page-menu change draws it: ONE "Menu" button at every width, and ONE login button that
 * flips the demo person. These only make sense with that header, so they are tagged `@new-menu` and
 * playwright.config.ts leaves them out while the app under test still has the old header (it says so when it does;
 * NEW_MENU=1 runs them anyway). No test here skips itself: against the old header they fail.
 */
test.describe("the page menu and the login button", { tag: ["@new-menu", "@login"] }, () => {
	test(
		"#0085 at 320px the pages are behind one Menu button, closed until pressed",
		{ tag: "@no-sidebar" },
		async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 800 });
			await openAs(page, "admin", "/spend");
			const nav = switchPageNav(page);
			const menu = nav.locator("summary");
			await expect(menu).toHaveCount(1);
			await expect(menu).toHaveText("Menu");
			// One list, shut: the links are not on screen until the button is pressed.
			await expect(nav.getByRole("link")).toHaveCount(0);
			await menu.click();
			await expect(nav.getByRole("link").first()).toBeVisible();
			// The page you are on is marked.
			await expect(nav.getByRole("link", { name: "Can I spend this?" })).toHaveAttribute(
				"aria-current",
				"page",
			);
		},
	);

	test(
		"#0086 at 1280px the pages are behind one Menu button, closed until pressed",
		{ tag: ["@no-avatar-menu", "@no-sidebar"] },
		async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 800 });
			await openAs(page, "admin", "/spend");
			const nav = switchPageNav(page);
			const menu = nav.locator("summary");
			await expect(menu).toHaveCount(1);
			await expect(menu).toHaveText("Menu");
			await expect(nav.getByRole("link")).toHaveCount(0);
			await menu.click();
			await expect(nav.getByRole("link").first()).toBeVisible();
			await expect(nav.getByRole("link", { name: "Can I spend this?" })).toHaveAttribute(
				"aria-current",
				"page",
			);
		},
	);

	test(
		"#0148 at 1280px the pages are a menu bar, always showing, with no Menu button",
		{ tag: ["@avatar-menu", "@no-sidebar"] },
		async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 800 });
			await openAs(page, "admin", "/spend");
			const nav = switchPageNav(page);
			// No hamburger: the only button in the bar is the Manage group.
			await expect(nav.locator("summary", { hasText: /^\s*Menu\s*$/ })).toHaveCount(0);
			await expect(nav.locator("summary")).toHaveText(["Manage"]);
			await expect(nav.getByRole("link", { name: "Dashboard" })).toBeVisible();
			await expect(nav.getByRole("link", { name: "Reconcile" })).toBeVisible();
			await expect(nav.getByRole("link", { name: "Can I spend this?" })).toHaveAttribute(
				"aria-current",
				"page",
			);
			await expect(nav.getByRole("link", { name: "Account", exact: true })).toHaveCount(0);
		},
	);

	test(
		"#0143 the avatar menu holds Account and Settings for the admin, Account alone for the member",
		{ tag: "@avatar-menu" },
		async ({ page }) => {
			await openAs(page, "admin", "/spend");
			const adminMenu = await openAvatarMenu(page);
			await expect(adminMenu.getByRole("link", { name: "Account", exact: true })).toBeVisible();
			await expect(adminMenu.getByRole("link", { name: "Settings", exact: true })).toBeVisible();
			await openAs(page, "member", "/spend");
			const memberMenu = await openAvatarMenu(page);
			await expect(memberMenu.getByRole("link", { name: "Account", exact: true })).toBeVisible();
			await expect(memberMenu.getByRole("link", { name: "Settings", exact: true })).toHaveCount(0);
		},
	);

	test(
		"#0144 the avatar button's name is the person's name, Escape closes it and puts focus back",
		{ tag: "@avatar-menu" },
		async ({ page }) => {
			await openAs(page, "member", "/spend");
			// In the sidebar on a narrow screen the avatar is inside the panel: open it first.
			await openMenuPanel(page);
			const nav = accountMenu(page);
			const button = nav.locator("summary");
			await expect(button).toBeVisible();
			await expect(nav.getByText("Morticia, account menu")).toHaveCount(1);
			await button.click();
			await nav.getByRole("link", { name: "Account", exact: true }).focus();
			await page.keyboard.press("Escape");
			await expect(nav.getByRole("link", { name: "Account", exact: true })).toHaveCount(0);
			await expect(button).toBeFocused();
		},
	);

	test(
		"#0145 picking Account from the avatar menu opens the Account page and closes the menu",
		{ tag: "@avatar-menu" },
		async ({ page }) => {
			await openAs(page, "member", "/spend");
			const nav = await openAvatarMenu(page);
			await nav.getByRole("link", { name: "Account", exact: true }).click();
			await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
			await expect(nav.getByRole("link", { name: "Account", exact: true })).toHaveCount(0);
		},
	);

	test(
		"#0146 on a wide screen the admin's editors are behind one Manage button; a member has no Manage",
		{ tag: ["@avatar-menu", "@no-sidebar"] },
		async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 800 });
			await openAs(page, "admin", "/spend");
			const nav = switchPageNav(page);
			const manage = nav.locator("summary", { hasText: "Manage" });
			await expect(manage).toBeVisible();
			await expect(nav.getByRole("link", { name: "Aliases", exact: true })).toBeHidden();
			await manage.click();
			for (const name of ["Aliases", "Cards", "Recurring", "Money movements"]) {
				await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
			}
			await page.keyboard.press("Escape");
			await expect(nav.getByRole("link", { name: "Aliases", exact: true })).toBeHidden();
			await openAs(page, "member", "/spend");
			await expect(switchPageNav(page).locator("summary")).toHaveCount(0);
			await expect(switchPageNav(page).getByRole("link", { name: "Cards", exact: true })).toHaveCount(0);
		},
	);

	test(
		"#0147 on a phone the Manage pages are a written section of the Menu",
		{ tag: ["@avatar-menu", "@no-sidebar"] },
		async ({ page }) => {
			await page.setViewportSize({ width: 390, height: 800 });
			await openAs(page, "admin", "/spend");
			const nav = switchPageNav(page);
			await nav.locator("summary").click();
			await expect(nav.getByText("Manage", { exact: true })).toBeVisible();
			const section = nav.getByRole("list", { name: "Manage" });
			// Tags (admin) sits between Cards and Recurring once the app has the Tags page; the list passes with or without it.
			await expect(section.getByRole("link").filter({ hasNotText: /^Tags$/ })).toHaveText([
				"Aliases",
				"Cards",
				"Recurring",
				"Money movements",
			]);
			await section.getByRole("link", { name: "Cards" }).click();
			await expect(page.getByRole("heading", { level: 1, name: "Cards" })).toBeVisible();
		},
	);

	test(
		"#0087 Escape closes the Menu and puts focus back on its button",
		{ tag: "@no-sidebar" },
		async ({ page }) => {
			// On a phone-sized screen, where the old header had no menu at all.
			await page.setViewportSize({ width: 320, height: 800 });
			await openAs(page, "member", "/spend");
			const nav = switchPageNav(page);
			const menu = nav.locator("summary");
			await menu.click();
			await nav.getByRole("link").first().focus();
			await page.keyboard.press("Escape");
			await expect(nav.getByRole("link")).toHaveCount(0);
			await expect(menu).toBeFocused();
		},
	);

	test("#0088 picking a page closes the Menu and opens the page", async ({ page }) => {
		// On a phone-sized screen, where the old header had no menu at all.
		await page.setViewportSize({ width: 320, height: 800 });
		await openAs(page, "member", "/spend");
		const nav = await openMenu(page);
		await nav.getByRole("link", { name: "Dashboard" }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
		await expect(nav.getByRole("link")).toHaveCount(0);
	});

	test(
		"#0089 Reconcile is in the Menu for the admin on a wide screen and on a phone",
		{ tag: "@no-account-page" },
		async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 800 });
			await openAs(page, "admin", "/spend");
			await expectMenu(page, { has: ["Dashboard", "Can I spend this?", "Reconcile"] });
			await page.setViewportSize({ width: 390, height: 800 });
			await openAs(page, "admin", "/spend");
			await expectMenu(page, { has: ["Dashboard", "Can I spend this?", "Reconcile"] });
		},
	);

	test("#0090 the login is one button that flips the person, keeps focus and says so", async ({ page }) => {
		await openAs(page, "member", "/spend");
		await expect(loginButtons(page)).toHaveCount(1);
		const button = page.getByRole("banner").getByRole("button", { name: "Logged in as Morticia" });
		await expect(button).toHaveAccessibleDescription("Press to log in as Gomez instead.");
		// A marker on the page proves the flip does not reload it.
		await page.evaluate(() => {
			Reflect.set(window, "stillHere", true);
		});
		await button.click();
		await expect(page.getByRole("banner").getByRole("button", { name: "Logged in as Gomez" })).toBeFocused();
		await expect(page.getByRole("status").filter({ hasText: "Now logged in as Gomez." })).toBeAttached();
		await expect(page).toHaveURL(/as=admin/);
		expect(await page.evaluate((): boolean => Reflect.get(window, "stillHere") === true)).toBe(true);
		await page.getByRole("banner").getByRole("button", { name: "Logged in as Gomez" }).click();
		await expect(
			page.getByRole("banner").getByRole("button", { name: "Logged in as Morticia" }),
		).toBeFocused();
		await expect(page).toHaveURL(/as=member/);
	});

	test("#0091 the demo header no longer has the old signed-in line or demo note", async ({ page }) => {
		await openAs(page, "member", "/spend");
		await expect(page.getByRole("button", { name: "Logged in as Morticia" })).toBeVisible();
		// The avatar menu has the line, but shut: nothing in the banner says it until the menu is opened.
		await expect(page.getByRole("banner").getByText("Signed in as").filter({ visible: true })).toHaveCount(0);
		await expect(page.getByRole("banner").getByText("Demo data")).toHaveCount(0);
	});
});

/**
 * The left sidebar (home-budget's grouped menu): Daily, Manage (admin only) and Bob fold like native disclosures and are
 * remembered per person on this device; from 74rem it stays beside the page, narrower (or at large text) it is a panel the
 * header's Menu button opens. Tagged `@sidebar`: playwright.config.ts leaves them out against an app without Sidebar.tsx.
 */
test.describe("the sidebar", { tag: ["@sidebar", "@login"] }, () => {
	test(
		"#0182 on a wide screen the sidebar is always there: Daily, Manage and Bob for the admin, no Menu button",
		{ tag: "@no-account-page" },
		async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 800 });
			await openAs(page, "admin", "/spend");
			const nav = switchPageNav(page);
			await expect(menuButton(page)).toHaveCount(0);
			await expect(groupSummaries(page)).toHaveText([/^Daily/, /^Manage/, /^Bob/]);
			await expect(nav.getByRole("link", { name: "Can I spend this?", exact: true })).toHaveAttribute(
				"aria-current",
				"page",
			);
			await expect(nav.getByRole("link", { name: "Ask Bob", exact: true })).toBeVisible();
			await expect(nav.getByRole("link", { name: "Reconcile", exact: true })).toBeVisible();
			// The avatar menu is at the foot of the sidebar, below the last page link.
			const avatar = await accountMenu(page).locator("summary").boundingBox();
			const last = await nav.getByRole("link", { name: "Ask Bob", exact: true }).boundingBox();
			expect(avatar).not.toBeNull();
			expect(last).not.toBeNull();
			expect(avatar?.y ?? 0).toBeGreaterThan(last?.y ?? 0);
		},
	);

	test(
		"#0183 a member has Daily and Bob but no Manage group, and no Reconcile",
		{ tag: "@no-account-page" },
		async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 800 });
			await openAs(page, "member", "/spend");
			const nav = switchPageNav(page);
			await expect(groupSummaries(page)).toHaveText([/^Daily/, /^Bob/]);
			await expect(groupSummary(page, "Manage")).toHaveCount(0);
			await expect(nav.getByRole("link", { name: "Reconcile", exact: true })).toHaveCount(0);
			await expect(nav.getByRole("link", { name: "Dashboard", exact: true })).toBeVisible();
		},
	);

	test(
		"#0184 a group folds and unfolds, and says which with its state",
		{ tag: "@no-account-page" },
		async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 800 });
			await openAs(page, "admin", "/spend");
			const nav = switchPageNav(page);
			const manage = groupSummary(page, "Manage");
			const aliases = nav.getByRole("link", { name: "Aliases", exact: true });
			// First visit: every group is open.
			expect(await isGroupOpen(page, "Manage")).toBe(true);
			await expect(aliases).toBeVisible();
			await manage.click();
			await expect(aliases).toBeHidden();
			expect(await isGroupOpen(page, "Manage")).toBe(false);
			// The other groups are left as they were.
			await expect(nav.getByRole("link", { name: "Dashboard", exact: true })).toBeVisible();
			await manage.click();
			await expect(aliases).toBeVisible();
		},
	);

	test(
		"#0185 a folded group stays folded after the page is reloaded",
		{ tag: "@no-account-page" },
		async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 800 });
			await openAs(page, "admin", "/spend");
			const nav = switchPageNav(page);
			await groupSummary(page, "Manage").click();
			await expect(nav.getByRole("link", { name: "Aliases", exact: true })).toBeHidden();
			await page.reload();
			await expect(groupSummaries(page).first()).toBeVisible();
			expect(await isGroupOpen(page, "Manage")).toBe(false);
			expect(await isGroupOpen(page, "Daily")).toBe(true);
			await expect(nav.getByRole("link", { name: "Aliases", exact: true })).toBeHidden();
		},
	);

	test(
		"#0186 each person has their own folded groups on this device",
		{ tag: "@no-account-page" },
		async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 800 });
			await openAs(page, "admin", "/spend");
			await groupSummary(page, "Bob").click();
			expect(await isGroupOpen(page, "Bob")).toBe(false);
			// The other person has not folded anything: Bob is open for them.
			await switchTo(page, "Morticia");
			await expect(groupSummary(page, "Bob")).toBeVisible();
			expect(await isGroupOpen(page, "Bob")).toBe(true);
			// And back: the first person's choice was kept.
			await switchTo(page, "Gomez");
			await expect(groupSummary(page, "Bob")).toBeVisible();
			expect(await isGroupOpen(page, "Bob")).toBe(false);
		},
	);

	test("#0187 on a phone the pages are behind the Menu button; its panel opens, takes focus and Escape gives it back", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 800 });
		await openAs(page, "admin", "/spend");
		const button = menuButton(page);
		await expect(button).toBeVisible();
		await expect(button).toHaveAttribute("aria-expanded", "false");
		// Shut: the pages are not in the page at all.
		await expect(switchPageNav(page).getByRole("link")).toHaveCount(0);
		await button.click();
		await expect(menuPanel(page)).toBeVisible();
		await expect(button).toHaveAttribute("aria-expanded", "true");
		await expect(menuPanel(page).locator(":focus")).toHaveCount(1);
		await expect(
			switchPageNav(page).getByRole("link", { name: "Can I spend this?", exact: true }),
		).toHaveAttribute("aria-current", "page");
		await page.keyboard.press("Escape");
		await expect(menuPanel(page)).toHaveCount(0);
		await expect(button).toBeFocused();
		await expect(button).toHaveAttribute("aria-expanded", "false");
	});

	test("#0188 the panel's Close button and a press on the page behind it both close it and give focus back", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 800 });
		await openAs(page, "member", "/spend");
		const button = menuButton(page);
		await button.click();
		await menuPanel(page).getByRole("button", { name: "Close menu" }).click();
		await expect(menuPanel(page)).toHaveCount(0);
		await expect(button).toBeFocused();
		await button.click();
		await expect(menuPanel(page)).toBeVisible();
		// The panel is at most 20rem (320px) wide and leaves a strip of the page at the right (a classic scrollbar, where there
		// is one, takes the last 15px of it): press in the middle of the strip.
		await page.mouse.click(350, 400);
		await expect(menuPanel(page)).toHaveCount(0);
		await expect(button).toBeFocused();
	});

	test("#0189 while the panel is open Tab cannot reach the page behind it, and nothing scrolls sideways", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 320, height: 800 });
		await openAs(page, "admin", "/spend");
		await menuButton(page).click();
		await expect(menuPanel(page)).toBeVisible();
		// Tab never reaches the page behind it: focus stays in the panel (or leaves to the browser's own bar).
		for (let press = 0; press < 12; press += 1) {
			await page.keyboard.press("Tab");
			const outside = await page.evaluate(
				(): boolean =>
					document.activeElement !== document.body && document.activeElement?.closest("dialog") === null,
			);
			expect(outside).toBe(false);
		}
		const wide = await page.evaluate((): boolean => document.documentElement.scrollWidth > window.innerWidth);
		expect(wide).toBe(false);
	});

	test(
		"#0190 a folded group is remembered in the phone's panel too, and the member has no Manage there",
		{ tag: "@no-account-page" },
		async ({ page }) => {
			await page.setViewportSize({ width: 390, height: 800 });
			await openAs(page, "admin", "/spend");
			await openMenuPanel(page);
			await groupSummary(page, "Manage").click();
			expect(await isGroupOpen(page, "Manage")).toBe(false);
			await page.keyboard.press("Escape");
			await expect(menuPanel(page)).toHaveCount(0);
			await page.reload();
			await openMenuPanel(page);
			expect(await isGroupOpen(page, "Manage")).toBe(false);
			await openAs(page, "member", "/spend");
			await openMenuPanel(page);
			await expect(groupSummary(page, "Manage")).toHaveCount(0);
		},
	);

	test("#0191 at large text the sidebar becomes the panel instead of squeezing the page", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await openAs(page, "admin", "/spend");
		await expect(menuButton(page)).toHaveCount(0);
		// 200% text: the page's own rem is 32px, so 74rem is wider than the window.
		await page.evaluate(() => {
			document.documentElement.style.fontSize = "200%";
		});
		await expect(menuButton(page)).toBeVisible();
		await expect(switchPageNav(page).getByRole("link")).toHaveCount(0);
	});
});
