import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test, type Page } from "@playwright/test";
import { openAs } from "./support/people";

// "Plan a borrow": the admin's form on the Money movements page. It previews what taking money out of the mortgage pot would do
// (the pot now and after, what each paycheck still to come puts back, the lock window and Can I spend) and saves a planned Mortgage
// borrow only on the button. The demo's Addams household has $1,450.00 as its Escrow and today is Thu Dec 3, so the pot is $0.00
// until the Dec 4 set-aside: a borrow dated Dec 3 is refused and one dated Dec 10 is fine. Numbers #0480 and up; tagged
// @plan-borrow (left out of runs against an app without the form).

const section = (page: Page) => page.getByRole("region", { name: "Plan a borrow" });
const amount = (page: Page) => section(page).getByLabel("Amount to borrow", { exact: true });
const day = (page: Page) => section(page).getByLabel("Day to borrow", { exact: true });
const commit = (page: Page) => section(page).getByRole("button", { name: "Plan this borrow" });

async function open(page: Page): Promise<void> {
	await openAs(page, "admin", "/money-movements");
	await expect(section(page)).toBeVisible();
}

async function fill(page: Page, cents: string, date: string): Promise<void> {
	await amount(page).fill(cents);
	await day(page).fill(date);
}

test.describe("plan a borrow", { tag: ["@plan-borrow"] }, () => {
	test("#0480 the form has visible labels for the amount and the day, and a button", async ({ page }) => {
		await open(page);
		await expect(section(page).getByRole("heading", { level: 2, name: "Plan a borrow" })).toBeVisible();
		await expect(amount(page)).toBeVisible();
		await expect(day(page)).toBeVisible();
		await expect(commit(page)).toBeVisible();
	});

	test("#0481 a borrow on a day the pot has money says yes, with the pot before and after and the refill", async ({
		page,
	}) => {
		await open(page);
		await fill(page, "150", "2026-12-10");
		await expect(section(page).getByText("Yes: borrowing $150.00 on Thu, Dec 10 works.")).toBeVisible();
		await expect(section(page).getByText("$725.00 now, $575.00 after the borrow")).toBeVisible();
		await expect(
			section(page).getByText("$150.00 more to the trust ($725.00 becomes $875.00)"),
		).toBeVisible();
		await expect(section(page).getByText("Can I spend today")).toBeVisible();
	});

	test("#0482 a borrow before the pot has anything is refused with the reason, and the button says it can't act", async ({
		page,
	}) => {
		await open(page);
		await fill(page, "150", "2026-12-03");
		await expect(section(page).getByText("No: borrowing $150.00 on Thu, Dec 3 isn't allowed.")).toBeVisible();
		await expect(section(page).getByText("The pot only has $0.00 on Thu, Dec 3.")).toBeVisible();
		await expect(commit(page)).toHaveAttribute("aria-disabled", "true");
	});

	test("#0483 a bad amount is an error on the amount field", async ({ page }) => {
		await open(page);
		await amount(page).fill("abc");
		await expect(section(page).getByText("Enter an amount in dollars and cents, like 12.50.")).toBeVisible();
		await expect(amount(page)).toHaveAttribute("aria-invalid", "true");
	});

	test("#0484 pressing the button plans it, and Undo takes it back", async ({ page }) => {
		await open(page);
		await fill(page, "150", "2026-12-10");
		await expect(section(page).getByText("Yes: borrowing $150.00 on Thu, Dec 10 works.")).toBeVisible();
		await commit(page).click();
		await expect(section(page).getByText("Borrow planned")).toBeVisible();
		await section(page).getByRole("button", { name: "Undo the planned borrow" }).click();
		await expect(section(page).getByText("The planned borrow was taken back.")).toBeVisible();
		await expect(section(page).getByText("Borrow planned")).toHaveCount(0);
	});

	test("#0485 a Member is told the page is for the admin and sees no form", async ({ page }) => {
		await openAs(page, "member", "/money-movements");
		await expect(page.getByRole("heading", { level: 1, name: "This page is for the admin" })).toBeVisible();
		await expect(page.getByRole("region", { name: "Plan a borrow" })).toHaveCount(0);
	});

	test("#0486 no automated violations found with a preview showing", { tag: ["@a11y"] }, async ({ page }) => {
		await open(page);
		await fill(page, "150", "2026-12-10");
		await expect(section(page).getByText("Yes: borrowing $150.00 on Thu, Dec 10 works.")).toBeVisible();
		await expectNoA11yViolations(page);
	});
});
