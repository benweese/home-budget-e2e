import { expect, test, type Page } from "@playwright/test";
import { openMenu, pageLink } from "./support/menu";
import { openAs, type Who } from "./support/people";

/**
 * The Bill calendar (`/bill-calendar`): a month of what is due each day, what comes in, and where the balance ends the day.
 * It reads the demo's Addams household (the seed's Thursday, Dec 3, is today; the forecast covers 90 days, to Mar 2). Both people
 * see it; it is in the sidebar's list and the phone's Menu panel, never a tab. A wide page draws a table, a narrow one a list of
 * weeks: the specs go by role and text so they pass in both. Tagged `@bill-calendar`: playwright.config.ts leaves them out against an
 * app without the page (BILL_CALENDAR=1 runs them).
 */
const PEOPLE: readonly Who[] = ["admin", "member"];

const month = (page: Page, name: string) => page.getByRole("heading", { level: 2, name, exact: true });
const next = (page: Page) => page.getByRole("button", { name: "Next month", exact: true });
const previous = (page: Page) => page.getByRole("button", { name: "Previous month", exact: true });

/** How far the page scrolls sideways (0 when it does not). */
async function sideways(page: Page): Promise<number> {
	return page.locator("html").evaluate((html) => html.scrollWidth - html.clientWidth);
}

test.describe("the Bill calendar", { tag: "@bill-calendar" }, () => {
	test("#0310 it is a page in the menu for both people, opened from the sidebar or the Menu panel", async ({
		page,
	}) => {
		for (const who of PEOPLE) {
			await openAs(page, who, "/spend");
			const nav = await openMenu(page);
			await pageLink(nav, "Bill calendar").click();
			await expect(page).toHaveURL(/\/bill-calendar/);
			await expect(page.getByRole("heading", { level: 1, name: "Bill calendar" })).toBeVisible();
			await expect(month(page, "December 2026")).toBeVisible();
		}
	});

	test("#0311 the month adds up its bills and money in, names its lowest day, and files each day's bills", async ({
		page,
	}) => {
		for (const who of PEOPLE) {
			await test.step(`as ${who}`, async () => {
				await openAs(page, who, "/bill-calendar");
				await expect(month(page, "December 2026")).toBeVisible();
				const card = page.getByRole("region", { name: "December 2026" });
				await expect(card).toContainText("11 bills");
				await expect(card).toContainText("$2,596.50");
				await expect(card).toContainText("$10,750.00");
				await expect(card).toContainText("Thu, Dec 3");
				// Friday, Dec 4: a bill out and a paycheck in, with the balance at the end of the day.
				const day = page
					.getByRole("cell", { name: /Fri, Dec 4/ })
					.or(page.getByRole("listitem").filter({ hasText: "Fri, Dec 4" }));
				await expect(day.first()).toContainText("Mortgage set-aside");
				await expect(day.first()).toContainText("Money out");
				await expect(day.first()).toContainText("Gomez's dividends");
				await expect(day.first()).toContainText("Money in");
				await expect(day.first()).toContainText("Ends the day at");
				// Today is marked in words.
				await expect(page.locator("[aria-current='date']")).toContainText("Today");
			});
		}
	});

	test("#0312 Next and Previous step through the months; the forecast's 90 days are said, and nothing is invented past them", async ({
		page,
	}) => {
		await openAs(page, "member", "/bill-calendar");
		await expect(month(page, "December 2026")).toBeVisible();
		// This is the first month: Previous says why it can't go back and keeps its place.
		await expect(previous(page)).toHaveAttribute("aria-disabled", "true");
		await expect(page.getByText("This is the current month")).toBeVisible();
		await next(page).click();
		await expect(month(page, "January 2027")).toBeVisible();
		await expect(page.getByRole("region", { name: "January 2027" })).toContainText("11 bills");
		await expect(previous(page)).not.toHaveAttribute("aria-disabled", "true");
		// Focus stays on the button that was pressed.
		await expect(next(page)).toBeFocused();
		await next(page).click();
		await next(page).click();
		await expect(month(page, "March 2027")).toBeVisible();
		await expect(page.getByText("The forecast covers 90 days")).toBeVisible();
		await next(page).click();
		await expect(month(page, "April 2027")).toBeVisible();
		await expect(page.getByText(/past the forecast/)).toBeVisible();
		await expect(page.getByText("Ends the day at")).toHaveCount(0);
		await expect(next(page)).toHaveAttribute("aria-disabled", "true");
		await previous(page).click();
		await expect(month(page, "March 2027")).toBeVisible();
	});

	test("#0313 the month buttons are 44px targets, and no month scrolls the page sideways", async ({
		page,
	}) => {
		await openAs(page, "admin", "/bill-calendar");
		await expect(month(page, "December 2026")).toBeVisible();
		for (const button of [previous(page), next(page)]) {
			const box = await button.boundingBox();
			expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
			expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
		}
		for (const name of ["January 2027", "February 2027", "March 2027", "April 2027"]) {
			await next(page).click();
			await expect(month(page, name)).toBeVisible();
			expect(await sideways(page)).toBeLessThanOrEqual(0);
		}
	});

	test("#0314 a day that ends under the cushion or below zero says so in words with an icon", async ({
		page,
	}) => {
		await openAs(page, "admin", "/bill-calendar", "&mock=bad");
		await expect(month(page, "December 2026")).toBeVisible();
		const marks = page.getByText(/Under the cushion|Below zero/);
		await expect(marks.first()).toBeVisible();
	});

	test("#0315 it reads on a 320px screen at 300% text without scrolling sideways", async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 800 });
		await openAs(page, "member", "/bill-calendar");
		// The CSP forbids a style tag; the CSSOM is allowed.
		await page.locator("html").evaluate((html) => {
			html.style.setProperty("font-size", "300%", "important");
		});
		await expect(month(page, "December 2026")).toBeVisible();
		expect(await sideways(page)).toBeLessThanOrEqual(0);
		await expect(page.getByRole("table")).toHaveCount(0);
	});
});
