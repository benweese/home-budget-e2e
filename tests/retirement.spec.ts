import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { flagsCard } from "./support/flags";
import { accountPageLists, openPage } from "./support/menu";
import { openAs, type Who } from "./support/people";

// The Retirement page (home-budget's retirement accounts, contributions and Social Security estimates): both people read it, only the
// admin types anything, every figure is a range in today's dollars, and each person's retirement age slider moves the figures without
// saving. The Addams demo has three accounts and both people's 2026 estimates; today is Thu Dec 3 (the demo's clock is fixed there).
// `?retirement=empty|due|over|stale` picks another household; writes live in memory, so a page load starts over. Numbers #5200 and up.
// Fictional names and amounts only.

const RANGE = /\$[\d,]+\.\d{2} to \$[\d,]+\.\d{2} a month/;
const ASK = "Pull Social Security estimates from ssa.gov";

const heading = (page: Page, name: string, level = 2) =>
	page.getByRole("heading", { level, name, exact: true });
/** A person's part of the page, or the household's ("Together"). */
const part = (page: Page, name: string): Locator => page.getByRole("region", { name, exact: true });
const slider = (page: Page, name: string): Locator =>
	page.getByRole("slider", { name: `${name}'s retirement age` });
const button = (page: Page, name: string): Locator => page.getByRole("button", { name, exact: true });
const save = (page: Page): Promise<void> => button(page, "Save").click();

async function open(page: Page, who: Who, query = ""): Promise<void> {
	await openAs(page, who, "/retirement", query);
	await expect(heading(page, "Retirement", 1)).toBeVisible();
	await expect(heading(page, "Assumptions")).toBeVisible();
}

test.describe("the Retirement page", () => {
	test("#5200 the admin opens it from the menu", async ({ page }) => {
		await openAs(page, "admin", "/spend");
		await openPage(page, "Retirement", "Goals");
		await expect(page).toHaveURL(/\/retirement/);
		await expect(heading(page, "Retirement", 1)).toBeVisible();
	});

	test("#5201 a Member's Account page does not list it; with the hubs, Goals offers it to read", async ({
		page,
	}) => {
		await openAs(page, "member", "/account");
		await expect(accountPageLists(page).getByRole("link", { name: "Help and emergency" })).toBeVisible();
		await expect(accountPageLists(page).getByRole("link", { name: "Retirement", exact: true })).toHaveCount(
			0,
		);
		await openPage(page, "Retirement", "Goals");
		await expect(heading(page, "Retirement", 1)).toBeVisible();
	});

	test("#5202 the admin sees a range for each person and for both together, in today's dollars", async ({
		page,
	}) => {
		await open(page, "admin");
		await expect(page.getByText("Every figure is in today's dollars", { exact: false })).toBeVisible();
		await expect(part(page, "Together")).toContainText("$6,658.68 to $9,888.54 a month");
		await expect(part(page, "Together")).toContainText("A rule of thumb, not advice.");
		for (const name of ["Gomez", "Morticia"]) await expect(part(page, name)).toContainText(RANGE);
		await expect(heading(page, "Sample 401(k)", 4)).toBeVisible();
	});

	test("#5203 moving a slider changes the figures without saving, and the admin can save it as the target", async ({
		page,
	}) => {
		await open(page, "admin");
		const gomez = slider(page, "Gomez");
		await expect(gomez).toHaveAttribute("aria-valuetext", "65 years old, April 2043");
		await expect(part(page, "Together")).toContainText("$6,658.68 to $9,888.54");
		await gomez.fill("70");
		await expect(gomez).toHaveAttribute("aria-valuetext", "70 years old, April 2048");
		await expect(part(page, "Together")).not.toContainText("$6,658.68 to $9,888.54");
		await expect(part(page, "Together")).toContainText(RANGE);
		await expect(part(page, "Gomez")).toContainText("The saved target is 65.");
		await gomez.fill("65");
		await expect(part(page, "Together")).toContainText("$6,658.68 to $9,888.54");
		await gomez.fill("62");
		await button(page, "Save 62 as Gomez's target").click();
		await expect(page.getByText("Saved.")).toBeVisible();
		await expect(part(page, "Gomez")).not.toContainText("The saved target is");
		await expect(gomez).toHaveValue("62");
	});

	test("#5204 from nothing: the admin types a birth month, an account and an estimate, and sees a range", async ({
		page,
	}) => {
		await open(page, "admin", "&retirement=empty");
		await expect(heading(page, "Nothing entered yet")).toBeVisible();
		await expect(part(page, "Gomez")).not.toContainText(RANGE);
		await expect(page.getByRole("main")).not.toContainText("$0.00");

		await button(page, "Birth month for Gomez").click();
		await page.getByLabel("Birth month", { exact: true }).selectOption({ label: "April" });
		await page.getByLabel("Birth year").selectOption({ label: "1978" });
		await save(page);
		await expect(page.getByText("Saved.")).toBeVisible();

		await button(page, "Add an account for Gomez").click();
		await page.getByLabel("Account name").fill("Test 401(k)");
		await page.getByLabel("Own percent of pay").fill("6");
		await page.getByLabel("Salary, a year, before tax").fill("100000");
		await page.getByLabel("Balance now (optional)").fill("100000");
		await save(page);
		await expect(heading(page, "Test 401(k)", 4)).toBeVisible();
		await expect(part(page, "Gomez")).toContainText(RANGE);
		await expect(part(page, "Gomez")).toContainText("Savings only");

		await button(page, "Social Security estimate for Gomez").click();
		await page.getByLabel("Monthly at 62").fill("1900");
		await page.getByLabel("Monthly at 67").fill("2700");
		await page.getByLabel("Monthly at 70").fill("3350");
		await save(page);
		await expect(page.getByText("Saved.")).toBeVisible();
		await expect(part(page, "Gomez")).toContainText("claiming at 65");
		await expect(part(page, "Gomez")).not.toContainText("Savings only");
	});

	test("#5205 a mistake is said on its field, and this month's balance can be typed", async ({ page }) => {
		await open(page, "admin");
		await button(page, "Update balance: Sample 401(k)").click();
		await save(page);
		await expect(page.getByLabel("Balance", { exact: true })).toHaveAttribute("aria-invalid", "true");
		await page.getByLabel("Balance", { exact: true }).fill("130000");
		await save(page);
		await expect(page.getByText("Saved.")).toBeVisible();
		await expect(part(page, "Gomez")).toContainText("$130,000.00");
	});

	test("#5206 a Member reads it and can change nothing but their own view of a slider", async ({ page }) => {
		await open(page, "member");
		await expect(page.getByText("Only an Admin can change these.", { exact: false })).toBeVisible();
		await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
		await expect(page.getByRole("main")).not.toContainText("Bank account ending");
		await expect(part(page, "Together")).toContainText("$6,658.68 to $9,888.54");
		await slider(page, "Morticia").fill("70");
		await expect(part(page, "Together")).not.toContainText("$6,658.68 to $9,888.54");
		await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
	});

	test("#5207 last year's estimates: the admin is asked on the page and in the To do card, a Member is not", async ({
		page,
	}) => {
		await open(page, "admin", "&retirement=due");
		await expect(page.getByText(ASK)).toBeVisible();
		await openAs(page, "admin", "/dashboard", "&retirement=due");
		await expect(flagsCard(page)).toContainText(ASK);
		await openAs(page, "member", "/dashboard", "&retirement=due");
		await expect(flagsCard(page).getByRole("heading", { level: 3 }).first()).toBeVisible();
		await expect(flagsCard(page)).not.toContainText(ASK);
		await open(page, "member", "&retirement=due");
		await expect(page.getByText(ASK)).toHaveCount(0);
	});

	test("#5208 nothing scrolls sideways on a 320px screen", async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 700 });
		await open(page, "admin", "&retirement=over");
		const sideways = () =>
			page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
		expect(await sideways()).toBe(0);
		await button(page, "Add an account for Gomez").click();
		await save(page);
		expect(await sideways()).toBe(0);
	});

	test("#5335 the bank's own deposits stand in for the figures from pay, with the percents and salary", async ({
		page,
	}) => {
		await open(page, "admin");
		const gomez = part(page, "Gomez");
		await expect(gomez).toContainText("$1,200.00 a month, by the bank's deposits");
		await expect(gomez).toContainText("6% of pay");
		await expect(gomez).toContainText("$180,000.00 a year");
		await expect(gomez.getByText("Employer match").first()).toBeHidden();
		await gomez.getByText("Latest lines from the bank (6), Sample 401(k)").click();
		await expect(gomez.getByText("Employer match").first()).toBeVisible();
		await expect(gomez.getByText("Counted as a deposit").first()).toBeVisible();
	});

	test("#5336 a Member is shown the figure, not the salary or a bank line", async ({ page }) => {
		await open(page, "member");
		await expect(part(page, "Gomez")).toContainText("by the bank's deposits");
		await expect(page.getByRole("main")).not.toContainText("$180,000.00 a year");
		await expect(page.getByRole("main")).not.toContainText("Latest lines from the bank");
	});

	test("#5621 a 401(k)'s monthly money comes from the percents of pay, once the salary is in", async ({
		page,
	}) => {
		await open(page, "admin");
		await button(page, "Add an account for Morticia").click();
		await page.getByLabel("Account name").fill("Test 401(k)");
		await page.getByLabel("Own percent of pay").fill("9");
		await page.getByLabel("Company percent of pay").fill("3");
		await save(page);
		const card = page.getByRole("listitem").filter({ has: heading(page, "Test 401(k)", 4) });
		await expect(card).toContainText("the salary isn't entered");
		await expect(card).not.toContainText("$0.00");
		await button(page, "Change Test 401(k)").click();
		await page.getByLabel("Salary, a year, before tax").fill("100000");
		await save(page);
		await expect(card).toContainText("9% of pay, $750.00 a month");
		await expect(card).toContainText("3% of pay, $250.00 a month");
	});

	test(
		"#5209 no automated violations on the Retirement page: the admin's, a Member's, nothing entered, a form with mistakes",
		{ tag: ["@a11y"] },
		async ({ page }) => {
			await open(page, "admin");
			await page.getByText("Latest lines from the bank (6), Sample 401(k)").click();
			await expectNoA11yViolations(page);
			await open(page, "admin", "&retirement=over");
			await expectNoA11yViolations(page);
			await button(page, "Add an account for Gomez").click();
			await save(page);
			await expect(page.getByRole("heading", { level: 3, name: "There is a problem" })).toHaveCount(0);
			await expect(page.getByLabel("Account name")).toHaveAttribute("aria-invalid", "true");
			await expectNoA11yViolations(page);
			await open(page, "member", "&retirement=stale");
			await expectNoA11yViolations(page);
			await open(page, "admin", "&retirement=empty");
			await expectNoA11yViolations(page);
		},
	);
});
