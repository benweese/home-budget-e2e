import { expect, test } from "@playwright/test";
import {
	accountMenu,
	loginButtons,
	menuButton,
	menuPanel,
	openAvatarMenu,
	openMenu,
	openMenuPanel,
	switchPageNav,
} from "./support/menu";
import { openAs } from "./support/people";

/**
 * The page menu and the demo's ONE login button, which flips the demo person. #0143 to #0145 are the avatar menu's own
 * tests, tagged `@avatar-menu`: the app has replaced that menu, so `playwright.config.ts` leaves them out.
 */
test.describe("the page menu and the login button", { tag: "@login" }, () => {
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

	test("#0088 picking a page closes the Menu and opens the page", async ({ page }) => {
		// On a phone-sized screen.
		await page.setViewportSize({ width: 320, height: 800 });
		await openAs(page, "member", "/spend");
		const nav = await openMenu(page);
		await nav.getByRole("link", { name: "Dashboard" }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
		await expect(nav.getByRole("link")).toHaveCount(0);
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
		// Nothing visible in the banner says "Signed in as": the button is the only line about who is in.
		await expect(page.getByRole("banner").getByText("Signed in as").filter({ visible: true })).toHaveCount(0);
		await expect(page.getByRole("banner").getByText("Demo data")).toHaveCount(0);
	});
});

/**
 * The sidebar as a panel: from 74rem it stays beside the page, narrower (or at large text) it is a modal panel that the
 * Menu button opens.
 */
test.describe("the sidebar", { tag: "@login" }, () => {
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
