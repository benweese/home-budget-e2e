import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test, type Page } from "@playwright/test";
import { openAs, type Who } from "./support/people";

/**
 * home-budget's fund goals: an optional amount to reach and day to reach it by on a fund, worded on its Envelopes row as a word, an
 * icon and a sentence ("$600.00 by Dec 20, you're $150.00 behind."), set from the fund's More section by the admin and the member
 * alike. Tagged `@fund-goals` (and `@a11y` for the axe check): playwright.config.ts leaves them out against an app without goals
 * (FUND_GOALS=1 runs them). The demo's Thursday, Dec 3, is today; `?envelopes=goals` starts the page with goals on six funds. Locators go
 * by role and name; the rows are matched by their own words, so the same specs pass in the phone's rows and the wide table.
 */
const FUND = "Uncle Fester's gift";

const open = async (page: Page, who: Who, goals = true): Promise<void> => {
	await openAs(page, who, "/envelopes", goals ? "&envelopes=goals" : "");
	await expect(page.getByRole("heading", { level: 2, name: "Your envelopes" })).toBeVisible();
};

/** A fund's row (a list item on a phone, a table row on a wide screen) by its name. */
const row = (page: Page, name: string) =>
	page
		.getByRole("listitem")
		.or(page.getByRole("row"))
		.filter({ has: page.getByRole("button", { name: `Edit ${name}`, exact: true }) });

test.describe("a fund's goal", { tag: ["@fund-goals"] }, () => {
	test("#0330 each standing is said in words: behind, ahead, done, no day set and the day passed, for both people", async ({
		page,
	}) => {
		for (const who of ["admin", "member"] as const) {
			await open(page, who);
			const says: [string, string][] = [
				[FUND, "$600.00 by Dec 20, you're $150.00 behind."],
				["Summer camp fund", "$500.00 by Jan 15, 2027, you're $266.67 ahead."],
				["Piano fund", "Goal of $200.00 reached."],
				["Bike fund", "$500.00 goal, $380.00 to go. Add a day to see if you're on track."],
				["Skates fund", "Nov 20 has passed and the fund is $80.00 short of $300.00."],
			];
			for (const [name, words] of says) {
				await expect(row(page, name).getByText(words), `${name} for ${who}`).toBeVisible();
			}
		}
	});

	test("#0331 behind is a word and an icon in a chip, and says what to set aside a week", async ({
		page,
	}) => {
		await open(page, "admin");
		const fund = row(page, FUND);
		const chip = fund.locator(".hb-chip", { hasText: "Behind" });
		await expect(chip).toBeVisible();
		await expect(chip.locator("svg")).toHaveCount(1);
		await expect(fund.getByText("Set aside $144.12 a week to get there (3 weeks left).")).toBeVisible();
	});

	test("#0332 a member sets a goal on a fund, the row says where it stands, and Change the goal clears it", async ({
		page,
	}) => {
		await open(page, "member", false);
		await expect(row(page, FUND).getByText("Goal")).toHaveCount(0);
		await page.getByRole("button", { name: `Edit ${FUND}`, exact: true }).click();
		await page.getByRole("button", { name: `Set a goal for ${FUND}`, exact: true }).click();
		const heading = page.getByRole("heading", { name: `Goal for ${FUND}` });
		await expect(heading).toBeFocused();
		await page.getByLabel("Amount to reach", { exact: true }).fill("600");
		await page.getByLabel("Day to reach it by (optional)").fill("2026-12-20");
		await page.getByRole("button", { name: "Save goal", exact: true }).click();
		await expect(page.getByRole("status").filter({ hasText: `Saved the goal for ${FUND}.` })).toBeFocused();
		await expect(row(page, FUND).getByText("$600.00 by Dec 20, you're $150.00 behind.")).toBeVisible();
		await page.getByRole("button", { name: `Edit ${FUND}`, exact: true }).click();
		await page.getByRole("button", { name: `Change the goal for ${FUND}`, exact: true }).click();
		await page.getByLabel("Amount to reach", { exact: true }).fill("");
		await page.getByLabel("Day to reach it by (optional)").fill("");
		await page.getByRole("button", { name: "Save goal", exact: true }).click();
		await expect(page.getByRole("status").filter({ hasText: `Cleared the goal for ${FUND}.` })).toBeVisible();
		await expect(row(page, FUND).getByText("you're")).toHaveCount(0);
	});

	test("#0333 a day that has gone by is refused on its own field, and nothing is saved", async ({ page }) => {
		await open(page, "admin", false);
		await page.getByRole("button", { name: `Edit ${FUND}`, exact: true }).click();
		await page.getByRole("button", { name: `Set a goal for ${FUND}`, exact: true }).click();
		await page.getByLabel("Amount to reach", { exact: true }).fill("600");
		await page.getByLabel("Day to reach it by (optional)").fill("2026-12-01");
		await page.getByRole("button", { name: "Save goal", exact: true }).click();
		await expect(page.getByText("Pick today or a later day.")).toBeVisible();
		await expect(page.getByLabel("Day to reach it by (optional)")).toBeFocused();
		await expect(page.getByRole("heading", { name: `Goal for ${FUND}` })).toBeVisible();
	});

	test("#0334 a goal on a budget envelope is not offered: only a fund has Set a goal", async ({ page }) => {
		await open(page, "admin");
		await page.getByRole("button", { name: "Edit Family reunion", exact: true }).click();
		await expect(page.getByRole("button", { name: "Close Family reunion", exact: true })).toBeVisible();
		await expect(page.getByRole("button", { name: /^(Set a goal|Change the goal)/ })).toHaveCount(0);
	});

	test(
		"#0335 no automated violations on the list with goals and on the goal form",
		{ tag: "@a11y" },
		async ({ page }) => {
			await open(page, "admin");
			await expectNoA11yViolations(page);
			await page.getByRole("button", { name: `Edit ${FUND}`, exact: true }).click();
			await page.getByRole("button", { name: `Change the goal for ${FUND}`, exact: true }).click();
			await expect(page.getByRole("heading", { name: `Goal for ${FUND}` })).toBeVisible();
			await expectNoA11yViolations(page);
		},
	);
});
