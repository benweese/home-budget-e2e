import { expect, test } from "@playwright/test";
import { accountMenu, expectMenu, loginButtons, openAvatarMenu, switchPageNav } from "./support/menu";
import { openAs } from "./support/people";

/**
 * The header as home-budget's page-menu change draws it: ONE "Menu" button at every width, and ONE login button that
 * flips the demo person. These only make sense with that header, so they are tagged `@new-menu` and
 * playwright.config.ts leaves them out while the app under test still has the old header (it says so when it does;
 * NEW_MENU=1 runs them anyway). No test here skips itself: against the old header they fail.
 */
test.describe("the page menu and the login button", { tag: ["@new-menu", "@login"] }, () => {
	test("#0085 at 320px the pages are behind one Menu button, closed until pressed", async ({ page }) => {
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
	});

	test(
		"#0086 at 1280px the pages are behind one Menu button, closed until pressed",
		{ tag: "@no-avatar-menu" },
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
		{ tag: "@avatar-menu" },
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
		{ tag: "@avatar-menu" },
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
		{ tag: "@avatar-menu" },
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

	test("#0087 Escape closes the Menu and puts focus back on its button", async ({ page }) => {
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
	});

	test("#0088 picking a page closes the Menu and opens the page", async ({ page }) => {
		// On a phone-sized screen, where the old header had no menu at all.
		await page.setViewportSize({ width: 320, height: 800 });
		await openAs(page, "member", "/spend");
		const nav = switchPageNav(page);
		await nav.locator("summary").click();
		await nav.getByRole("link", { name: "Dashboard" }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
		await expect(nav.getByRole("link")).toHaveCount(0);
	});

	test("#0089 Reconcile is in the Menu for the admin on a wide screen and on a phone", async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await openAs(page, "admin", "/spend");
		await expectMenu(page, { has: ["Dashboard", "Can I spend this?", "Reconcile"] });
		await page.setViewportSize({ width: 390, height: 800 });
		await openAs(page, "admin", "/spend");
		await expectMenu(page, { has: ["Dashboard", "Can I spend this?", "Reconcile"] });
	});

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
