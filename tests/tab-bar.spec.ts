import { expect, test, type Page } from "@playwright/test";
import { menuButton, menuPanel, switchPageNav, tabBar, tabLinks } from "./support/menu";
import { openAs } from "./support/people";

/**
 * home-budget's phone layout: below the sidebar's width (74rem of the page's own text size) the header has no Menu button and
 * a bar of five icon-only tabs is fixed to the bottom of the screen: four links (Can I spend this?, The Lynx Ledger, Envelopes,
 * Ask Bob) and ONE button named "Menu" that opens the same panel. Tagged `@tab-bar`: playwright.config.ts leaves them out
 * against an app without `TabBar.tsx` (TAB_BAR=1 runs them). The phone and iPhone projects run the ones tagged `@iphone-only`;
 * the desktop project runs the one tagged `@desktop-only`. Locators go by role and name; the only class name used is the tab bar's.
 */
const TABS = ["Can I spend this?", "The Lynx Ledger", "Envelopes", "Ask Bob"] as const;

/** How far the page scrolls sideways (0 when it does not). */
async function sideways(page: Page): Promise<number> {
	return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test.describe("the phone's bottom tab bar", { tag: ["@tab-bar", "@iphone-only"] }, () => {
	test("#0204 five tabs in the owner's order, named for their pages: four links, then the Menu button, for both people", async ({
		page,
	}) => {
		for (const who of ["admin", "member"] as const) {
			await openAs(page, who, "/spend");
			await expect(tabBar(page)).toBeVisible();
			await expect(tabLinks(page)).toHaveText([...TABS]);
			await expect(tabBar(page).getByRole("button")).toHaveCount(1);
			await expect(tabBar(page).getByRole("button")).toHaveAccessibleName("Menu");
			// The Menu button is the last tab, after the four links.
			const order = await tabBar(page)
				.getByRole("link")
				.or(tabBar(page).getByRole("button"))
				.evaluateAll((els) => els.map((el) => el.tagName));
			expect(order).toEqual(["A", "A", "A", "A", "BUTTON"]);
			// The header has no Menu button any more.
			await expect(page.getByRole("banner").getByRole("button", { name: "Menu" })).toHaveCount(0);
		}
	});

	test("#0205 the current page's tab is marked (aria-current), and so is the Menu while you are on a page the panel holds", async ({
		page,
	}) => {
		await openAs(page, "admin", "/ledger");
		await expect(tabBar(page).getByRole("link", { name: "The Lynx Ledger", exact: true })).toHaveAttribute(
			"aria-current",
			"page",
		);
		await expect(tabBar(page).locator("[aria-current]")).toHaveCount(1);
		await expect(menuButton(page)).not.toHaveAttribute("aria-current", /.+/);
		for (const path of ["/dashboard", "/plans", "/account"]) {
			await openAs(page, "admin", path);
			await expect(menuButton(page)).toHaveAttribute("aria-current", "true");
			await expect(menuButton(page)).toHaveAccessibleName("Menu");
			await expect(tabLinks(page).and(page.locator("[aria-current]"))).toHaveCount(0);
		}
	});

	test("#0206 a tab opens its page and moves the mark; the Menu tab opens the panel with Dashboard and the Account link", async ({
		page,
	}) => {
		await openAs(page, "member", "/spend");
		await tabBar(page).getByRole("link", { name: "Envelopes", exact: true }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Envelopes" })).toBeVisible();
		await expect(tabBar(page).getByRole("link", { name: "Envelopes", exact: true })).toHaveAttribute(
			"aria-current",
			"page",
		);
		const button = menuButton(page);
		await button.click();
		await expect(menuPanel(page)).toBeVisible();
		await expect(button).toHaveAttribute("aria-expanded", "true");
		await expect(switchPageNav(page).getByRole("link", { name: "Dashboard", exact: true })).toBeVisible();
		await expect(switchPageNav(page).getByRole("link", { name: "Savings plans", exact: true })).toBeVisible();
		await expect(menuPanel(page).getByRole("link", { name: /Account and settings$/ })).toBeVisible();
		// Escape closes it and focus goes back to the Menu tab.
		await page.keyboard.press("Escape");
		await expect(menuPanel(page)).toHaveCount(0);
		await expect(button).toBeFocused();
	});

	test("#0207 every tab is at least 44px wide and 56px tall at 402px and at 320px, in one row", async ({
		page,
	}) => {
		for (const width of [402, 320]) {
			await page.setViewportSize({ width, height: 800 });
			await openAs(page, "admin", "/spend");
			await expect(tabBar(page)).toBeVisible();
			const boxes = await tabBar(page)
				.getByRole("link")
				.or(tabBar(page).getByRole("button"))
				.evaluateAll((els) =>
					els.map((el) => {
						const box = el.getBoundingClientRect();
						return { top: Math.round(box.top), width: box.width, height: box.height };
					}),
				);
			expect(boxes).toHaveLength(5);
			expect(new Set(boxes.map((box) => box.top)).size, `one row at ${String(width)}px`).toBe(1);
			for (const box of boxes) {
				expect(box.width).toBeGreaterThanOrEqual(44);
				expect(box.height).toBeGreaterThanOrEqual(56);
			}
		}
	});

	test("#0208 nothing scrolls sideways at 320px, and at 200% and 300% text the bar is still one row", async ({
		page,
	}) => {
		for (const [width, size] of [
			[320, "100%"],
			[320, "200%"],
			[402, "200%"],
			[320, "300%"],
			[402, "300%"],
		] as const) {
			await page.setViewportSize({ width, height: 800 });
			await openAs(page, "admin", "/spend");
			await page.evaluate((fontSize) => {
				document.documentElement.style.setProperty("font-size", fontSize, "important");
			}, size);
			await expect(tabBar(page)).toBeVisible();
			const tops = await tabBar(page)
				.getByRole("link")
				.or(tabBar(page).getByRole("button"))
				.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
			expect(new Set(tops).size, `${String(width)}px at ${size}: one row`).toBe(1);
			expect(await sideways(page), `${String(width)}px at ${size}`).toBeLessThanOrEqual(0);
			// The bar leaves most of the screen to the page.
			const height = await tabBar(page).evaluate((el) => el.getBoundingClientRect().height);
			expect(height).toBeLessThan(800 * 0.2);
		}
	});

	test("#0209 the end of the page can be scrolled clear of the bar, and a focused link is not hidden behind it", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 402, height: 700 });
		await openAs(page, "admin", "/spend");
		await expect(tabBar(page)).toBeVisible();
		const barTop = await tabBar(page).evaluate((el) => el.getBoundingClientRect().top);
		// Scrolled all the way down, the last thing on the page (the footer) ends above the bar, not under it.
		await page.evaluate(() => {
			window.scrollTo(0, document.documentElement.scrollHeight);
		});
		const footerBottom = await page
			.getByRole("contentinfo")
			.evaluate((el) => el.getBoundingClientRect().bottom);
		expect(footerBottom).toBeLessThanOrEqual(barTop + 1);
		// A focused link at the end of the page is not hidden behind it either.
		const source = page.getByRole("link", { name: "Source code" });
		await source.focus();
		const linkBottom = await source.evaluate((el) => el.getBoundingClientRect().bottom);
		expect(linkBottom).toBeLessThanOrEqual(barTop + 1);
		// The bar stays where it is while the page scrolls back up.
		await page.evaluate(() => {
			window.scrollTo(0, 0);
		});
		const top = await tabBar(page).evaluate((el) => el.getBoundingClientRect().top);
		expect(Math.abs(top - barTop)).toBeLessThanOrEqual(1);
	});

	test("#0210 the Ledger and Ask Bob keep their own bottom controls above the bar", async ({ page }) => {
		await page.setViewportSize({ width: 402, height: 800 });
		await openAs(page, "admin", "/ledger");
		await expect(page.getByRole("button", { name: /Later day/ })).toBeVisible();
		await page.evaluate(() => {
			window.scrollTo(0, document.documentElement.scrollHeight);
		});
		const later = await page.getByRole("button", { name: /Later day/ }).boundingBox();
		const bar = await tabBar(page).boundingBox();
		expect(later === null || bar === null ? Number.NaN : later.y + later.height).toBeLessThanOrEqual(
			(bar?.y ?? 0) + 1,
		);
		await openAs(page, "admin", "/bob");
		await page.evaluate(() => {
			window.scrollTo(0, document.documentElement.scrollHeight);
		});
		const ask = await page.getByRole("button", { name: "Ask Bob", exact: true }).boundingBox();
		const bar2 = await tabBar(page).boundingBox();
		expect(ask === null || bar2 === null ? Number.NaN : ask.y + ask.height).toBeLessThanOrEqual(
			(bar2?.y ?? 0) + 1,
		);
	});
});

test.describe("no tab bar on a wide screen", { tag: ["@tab-bar", "@desktop-only"] }, () => {
	test("#0211 at 1280px there is no bar and no Menu button: the sidebar is the navigation", async ({
		page,
	}) => {
		await openAs(page, "admin", "/spend");
		await expect(switchPageNav(page).getByRole("link", { name: "Dashboard", exact: true })).toBeVisible();
		await expect(tabBar(page)).toHaveCount(0);
		await expect(menuButton(page)).toHaveCount(0);
	});

	test("#0212 at 200% text a desktop-wide window gets the bar instead of the sidebar", async ({ page }) => {
		await openAs(page, "admin", "/spend");
		await expect(tabBar(page)).toHaveCount(0);
		await page.evaluate(() => {
			document.documentElement.style.setProperty("font-size", "200%", "important");
		});
		await expect(tabBar(page)).toBeVisible();
		await expect(tabLinks(page)).toHaveText([...TABS]);
		await expect(switchPageNav(page)).toHaveCount(0);
	});
});
