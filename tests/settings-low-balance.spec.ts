import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test, type Page } from "@playwright/test";
import { openAs } from "./support/people";

/**
 * home-budget's Settings editor, the Low-balance alert floor (Money): an optional money setting, the alert uses the cushion until the admin sets one. The
 * demo's Settings (`?settings=list` the usual rows, `?settings=floor` with a $300.00 floor) keep what is saved in the tab only, and a
 * page load starts them over, so each test opens its own state. Locators go by role and name.
 */
const FLOOR = "low-balance alert floor";

/** Opens Settings as the admin in a demo state and the Money section (on a phone the list of sections comes first). */
async function openMoney(page: Page, state: "list" | "floor"): Promise<void> {
	await openAs(page, "admin", "/settings", `&settings=${state}`);
	await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
	const money = page.getByRole("button", { name: /^Money/ });
	if ((await money.count()) > 0) await money.first().click();
	await expect(page.getByRole("heading", { level: 3, name: "Money", exact: true })).toBeVisible();
}

/** A phone shows one section at a time (Back to Settings returns to the list); a wide screen keeps the list beside it. */
async function backToList(page: Page): Promise<void> {
	const back = page.getByRole("button", { name: "Back to Settings", exact: true });
	if ((await back.count()) > 0) await back.click();
}

const changeButton = (page: Page) => page.getByRole("button", { name: `Change ${FLOOR}`, exact: true });
const field = (page: Page) => page.getByRole("form").getByRole("textbox", { name: "Floor in dollars" });

test.describe("the low-balance alert floor in Settings", { tag: ["@low-balance", "@settings"] }, () => {
	test("#0620 it starts as Not set, says the alert uses the cushion meanwhile, and has a Change button of 44 pixels", async ({
		page,
	}) => {
		await openMoney(page, "list");
		const row = page
			.getByRole("listitem")
			.filter({ has: page.getByRole("heading", { name: "Low-balance alert floor" }) });
		await expect(row).toContainText("Not set");
		await expect(row).toContainText("The alert uses your cushion.");
		const box = await changeButton(page).boundingBox();
		expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
	});

	test("#0621 the form has a labelled dollars field, takes a good amount and shows it as money", async ({
		page,
	}) => {
		await openMoney(page, "list");
		await changeButton(page).click();
		await expect(field(page)).toBeVisible();
		await field(page).fill("250");
		await expect(page.getByText("$250.00").first()).toBeVisible();
		await page.getByRole("button", { name: /^Save change/ }).click();
		await expect(page.getByText("Low-balance alert floor saved").first()).toBeVisible();
		const row = page
			.getByRole("listitem")
			.filter({ has: page.getByRole("heading", { name: "Low-balance alert floor" }) });
		await expect(row).toContainText("$250.00");
	});

	test("#0622 zero is allowed, a negative amount and words are refused under the field", async ({ page }) => {
		await openMoney(page, "list");
		await changeButton(page).click();
		await field(page).fill("0");
		await expect(field(page)).not.toHaveAttribute("aria-invalid", "true");
		for (const typed of ["-5", "abc"]) {
			await field(page).fill(typed);
			await page.getByRole("button", { name: /^Save change/ }).click();
			await expect(field(page)).toHaveAttribute("aria-invalid", "true");
			await expect(page.getByText(/dollars and cents/).first()).toBeVisible();
		}
	});

	test("#0623 a floor that is set reads as money and can be turned off", async ({ page }) => {
		await openMoney(page, "floor");
		const row = page
			.getByRole("listitem")
			.filter({ has: page.getByRole("heading", { name: "Low-balance alert floor" }) });
		await expect(row).toContainText("$300.00");
		await backToList(page);
		await page.getByRole("button", { name: /^Risky changes/ }).click();
		await page.getByRole("button", { name: `Turn off ${FLOOR}`, exact: true }).click();
		await page.getByRole("button", { name: "Turn off", exact: true }).click();
		await expect(page.getByText("Low-balance alert floor turned off").first()).toBeVisible();
	});
});

test.describe(
	"the low-balance alert floor in Settings: accessibility",
	{ tag: ["@low-balance", "@a11y"] },
	() => {
		test("#0624 the Money section, the floor's form and its mistake show no automated violations", async ({
			page,
		}) => {
			await openMoney(page, "list");
			await expectNoA11yViolations(page);
			await changeButton(page).click();
			await expectNoA11yViolations(page);
			await field(page).fill("-5");
			await page.getByRole("button", { name: /^Save change/ }).click();
			await expect(field(page)).toHaveAttribute("aria-invalid", "true");
			await expectNoA11yViolations(page);
		});
	},
);
