import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test } from "@playwright/test";
import { openMenu, menuLink } from "./support/menu";
import { openAs } from "./support/people";

/**
 * home-budget's hubs: the menu lists Bills and dates, Goals and Reports, and each of those pages lists its pages, one row and
 * one plain line each.
 */
const HUB_PAGES = [
	{
		hub: "Bills and dates",
		path: "/bills",
		rows: ["Bill calendar", "Reminders", "Planned costs", "Receipts"],
	},
	{ hub: "Goals", path: "/goals", rows: ["Savings plans", "Christmas", "Debts", "Retirement", "College"] },
	{ hub: "Reports", path: "/reports", rows: ["Monthly recap", "Year in review", "Spending breakdown"] },
] as const;

test.describe("the hubs", () => {
	test("#4600 each hub is in the menu for both people, and its page lists its pages", async ({ page }) => {
		for (const who of ["admin", "member"] as const) {
			for (const { hub, path, rows } of HUB_PAGES) {
				await openAs(page, who, "/spend");
				const nav = await openMenu(page);
				await menuLink(nav, hub).click();
				// `path` is from this file's own list of pages, never input.
				// eslint-disable-next-line security/detect-non-literal-regexp
				await expect(page).toHaveURL(new RegExp(path));
				await expect(page.getByRole("heading", { level: 1, name: hub, exact: true })).toBeVisible();
				const main = page.getByRole("main");
				for (const row of rows) await expect(menuLink(main, row)).toBeVisible();
			}
		}
	});

	test("#4601 a page inside a hub marks the hub in the menu as the current section", async ({ page }) => {
		await openAs(page, "member", "/debts");
		const nav = await openMenu(page);
		await expect(menuLink(nav, "Goals")).toHaveAttribute("aria-current", "true");
		await expect(nav.locator('[aria-current="page"]')).toHaveCount(0);
	});

	test("#4602 no automated violations on the three hub pages", { tag: "@a11y" }, async ({ page }) => {
		for (const { hub, path } of HUB_PAGES) {
			await openAs(page, "admin", path);
			await expect(page.getByRole("heading", { level: 1, name: hub, exact: true })).toBeVisible();
			await expectNoA11yViolations(page);
		}
	});
});
