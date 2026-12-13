import { expect, test } from "@playwright/test";
import { PEOPLE, openAs, type Who } from "./support/people";

// Ask Bob's week-ahead question in the demo (the Addams household, seed Thursday Dec 3): answered from the forecast's facts with
// no model, for both people, by the suggested question or by one of its other wordings. Left out of runs against an app that does
// not have it yet (playwright.config.ts, @week-ahead).

const FIRST_LINE =
	"3 bills due this week, $770.00 in all; lowest balance is $5,447.50 on Thu, Dec 3, above the $500.00 cushion.";
const BILL_LINES = [
	"Fri, Dec 4: A planned bill, −$725.00.",
	"Sat, Dec 5: A planned bill, −$35.00.",
	"Sun, Dec 6: Pugsley's allowance, −$10.00.",
];

const WHO: readonly { who: Who; name: string }[] = [
	{ who: "admin", name: PEOPLE.admin.name },
	{ who: "member", name: PEOPLE.member.name },
];

test.describe("Ask Bob: the week ahead", { tag: "@week-ahead" }, () => {
	for (const { who, name } of WHO) {
		test(`#0294 the suggested question answers ${name} with the week's bills and lowest balance`, async ({
			page,
		}) => {
			await openAs(page, who, "/bob");
			await page.getByRole("button", { name: "What's coming up this week?" }).click();
			const answer = page.getByRole("log");
			await expect(answer.getByText(FIRST_LINE, { exact: true })).toBeVisible();
			for (const line of BILL_LINES) await expect(answer.getByText(line, { exact: true })).toBeVisible();
		});

		test(`#0295 typing "any bills this week?" gives ${name} the same answer`, async ({ page }) => {
			await openAs(page, who, "/bob");
			await page.getByRole("textbox", { name: "Your question" }).fill("any bills this week?");
			await page.getByRole("button", { name: "Ask Bob", exact: true }).click();
			const answer = page.getByRole("log");
			await expect(answer.getByText(FIRST_LINE, { exact: true })).toBeVisible();
			await expect(answer.getByText(BILL_LINES[0] ?? "", { exact: true })).toBeVisible();
		});
	}

	test("#0296 the question is offered as a button of at least 44 pixels", async ({ page }) => {
		await openAs(page, "member", "/bob");
		const chip = page.getByRole("button", { name: "What's coming up this week?" });
		await expect(chip).toBeVisible();
		const box = await chip.boundingBox();
		expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
	});
});
