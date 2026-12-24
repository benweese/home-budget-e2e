import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test } from "@playwright/test";
import { outWithWord } from "./support/money";
import { PEOPLE, openAs, type Who } from "./support/people";

// The subscription audit in the demo (the Addams household, seed Thursday Dec 3, `?recurring=subscriptions` adds made-up
// subscriptions: Ghoulflix went from $12.99 to $15.99 on Oct 1, Cobweb TV was cut, one ended and one starts later). Ask Bob answers
// from facts with no model, for both people, by the suggested question or by another wording; the admin's Recurring page lists
// what went up. Left out of runs against an app that does not have it yet (playwright.config.ts, @subscription-audit).

const SUBS = "&recurring=subscriptions";
const COST = "4 subscriptions cost about $38.74 a month ($464.88 a year).";
const RISE = "Ghoulflix went up from −$12.99 to −$15.99, by $3.00 (23%), on Oct 1, 2026.";
const LINES = [
	"Ghoulflix: −$15.99 each month, about −$15.99 a month.",
	"Raven feed: −$1.50 each week, about −$6.50 a month.",
	"1 subscription went up in the last 12 months.",
	"1 ended subscription is not counted.",
	"1 subscription starts later and is not counted yet.",
];

const WHO: readonly { who: Who; name: string }[] = [
	{ who: "admin", name: PEOPLE.admin.name },
	{ who: "member", name: PEOPLE.member.name },
];

test.describe("Ask Bob: subscriptions", { tag: "@subscription-audit" }, () => {
	for (const { who, name } of WHO) {
		test(`#0625 the suggested question answers ${name} with the cost, each subscription and what went up`, async ({
			page,
		}) => {
			await openAs(page, who, "/bob", SUBS);
			await page.getByRole("button", { name: "What subscriptions do we pay for?" }).click();
			const answer = page.getByRole("log");
			await expect(answer.getByText(COST, { exact: true })).toBeVisible();
			await expect(answer.getByText(RISE, { exact: true })).toBeVisible();
			for (const line of LINES) await expect(answer.getByText(line, { exact: true })).toBeVisible();
		});

		for (const wording of ["how much do we spend on subscriptions", "Did any subscription go up?"]) {
			test(`#0626 typing "${wording}" gives ${name} the same answer`, async ({ page }) => {
				await openAs(page, who, "/bob", SUBS);
				await page.getByRole("textbox", { name: "Your question" }).fill(wording);
				await page.getByRole("button", { name: "Ask Bob", exact: true }).click();
				const answer = page.getByRole("log");
				await expect(answer.getByText(COST, { exact: true })).toBeVisible();
				await expect(answer.getByText(RISE, { exact: true })).toBeVisible();
			});
		}
	}

	test("#0627 with no subscriptions Bob says so, in plain words", async ({ page }) => {
		// The demo's own list has one subscription (the Gargoyle Gazette), so this asks for the empty Recurring list.
		await openAs(page, "member", "/bob", "&recurring=empty");
		await page.getByRole("button", { name: "What subscriptions do we pay for?" }).click();
		await expect(
			page.getByRole("log").getByText("No subscriptions are running.", { exact: true }),
		).toBeVisible();
	});

	test("#0628 the question is offered as a button of at least 44 pixels", async ({ page }) => {
		await openAs(page, "member", "/bob");
		const chip = page.getByRole("button", { name: "What subscriptions do we pay for?" });
		await expect(chip).toBeVisible();
		const box = await chip.boundingBox();
		expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
	});
});

test.describe("Recurring items: subscriptions that went up", { tag: "@subscription-audit" }, () => {
	test("#0629 the list names the subscription that went up, with the old and new amount, the rise and the day", async ({
		page,
	}) => {
		await openAs(page, "admin", "/recurring", SUBS);
		await page.getByRole("radio", { name: "All items" }).click();
		await expect(page.getByText(COST, { exact: true })).toBeVisible();
		await expect(page.getByRole("heading", { level: 3, name: "Subscriptions that went up" })).toBeVisible();
		const rises = page.getByRole("list", { name: "Subscriptions that went up" });
		const rise = rises.getByRole("listitem");
		await expect(rise).toHaveCount(1);
		await expect(rise).toContainText("Ghoulflix");
		// Money out reads "−" and, for a screen reader, the word minus. `toContainText` reads the page's text as written:
		// `innerText` is laid out, and WebKit drops the space after "minus" there.
		await expect(rise).toContainText(outWithWord("12.99"));
		await expect(rise).toContainText(outWithWord("15.99"));
		await expect(rise).toContainText("23% more, since Oct 1, 2026.");
	});

	test("#0630 the list is read-only: no button on it changes a price", async ({ page }) => {
		await openAs(page, "admin", "/recurring", SUBS);
		await page.getByRole("radio", { name: "All items" }).click();
		const rises = page.locator(".rci-sub-rises");
		await expect(rises).toBeVisible();
		await expect(rises.getByRole("button")).toHaveCount(0);
		await expect(rises.getByRole("link")).toHaveCount(0);
	});

	test("#0631 reflows at 320 wide without sideways scrolling and has no automated violations found", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 320, height: 800 });
		await openAs(page, "admin", "/recurring", SUBS);
		await page.getByRole("radio", { name: "All items" }).click();
		await expect(page.locator(".rci-sub-rises")).toBeVisible();
		const wide = await page.evaluate(
			() => document.documentElement.scrollWidth > document.documentElement.clientWidth,
		);
		expect(wide, "nothing scrolls sideways at 320").toBe(false);
		await expectNoA11yViolations(page);
	});
});
