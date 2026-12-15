import { expect, test, type Page } from "@playwright/test";
import { accountFootLink, accountPageLists, openMenuPanel } from "./support/menu";
import { openAs } from "./support/people";

/**
 * "Year in review": its row on the Account page (under Settings and help, for both people) and the page it opens: the year in
 * numbers, the seven insights as cards, and the totals. The demo's own household; no network is used.
 */
async function openYearReview(page: Page, who: "admin" | "member"): Promise<void> {
	await openAs(page, who, "/spend");
	await openMenuPanel(page);
	await accountFootLink(page).click();
	await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
	await accountPageLists(page).getByRole("link", { name: "Year in review", exact: true }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Year in review" })).toBeVisible();
}

const INSIGHTS = [
	"True hourly cost",
	"Leak finder",
	"Subscriptions over a year",
	"Runway",
	"Paycheck drift",
	"Envelope honesty",
	"Best and worst weeks",
];

test.describe("year in review", () => {
	for (const who of ["admin", "member"] as const) {
		test(`#0492 ${who} opens Year in review from the Account page and sees the year in numbers and the seven insights`, async ({
			page,
		}) => {
			await openYearReview(page, who);
			await expect(page.getByRole("heading", { level: 2, name: "The year in numbers" })).toBeVisible();
			await expect(
				page.getByRole("heading", { level: 2, name: "Seven things the year shows" }),
			).toBeVisible();
			for (const name of INSIGHTS) await expect(page.getByRole("heading", { level: 3, name })).toBeVisible();
		});
	}
});
