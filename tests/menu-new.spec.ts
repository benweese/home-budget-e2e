import { expect, test } from "@playwright/test";
import { expectMenu, loginButtons, switchPageNav } from "./support/menu";
import { openAs } from "./support/people";

/**
 * The header as home-budget's page-menu change draws it: ONE "Menu" button at every width, and ONE login button that
 * flips the demo person. These only make sense with that header, so they are tagged `@new-menu` and
 * playwright.config.ts leaves them out while the app under test still has the old header (it says so when it does;
 * NEW_MENU=1 runs them anyway). No test here skips itself: against the old header they fail.
 */
test.describe("the page menu and the login button", { tag: ["@new-menu", "@login"] }, () => {
	for (const [number, width] of [
		["0085", 320],
		["0086", 1280],
	] as const) {
		test(`#${number} at ${String(width)}px the pages are behind one Menu button, closed until pressed`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 800 });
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
	}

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

	test("#0089 Reconcile is in the Menu for the admin on a wide screen only", async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await openAs(page, "admin", "/spend");
		await expectMenu(page, { has: ["Dashboard", "Can I spend this?", "Reconcile"] });
		await page.setViewportSize({ width: 390, height: 800 });
		await openAs(page, "admin", "/spend");
		await expectMenu(page, { has: ["Dashboard", "Can I spend this?"], lacks: ["Reconcile"] });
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
		await expect(page.getByRole("banner").getByText("Signed in as")).toHaveCount(0);
		await expect(page.getByRole("banner").getByText("Demo data")).toHaveCount(0);
	});
});
