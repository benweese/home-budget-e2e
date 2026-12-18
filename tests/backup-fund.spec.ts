import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test, type Page } from "@playwright/test";
import { entry, openLedger, showDay } from "./support/ledger";
import { flagsCard, openFlags, undoButton } from "./support/flags";
import { openAs } from "./support/people";

// The backup fund: the admin's target and progress on the Savings card, the "Large deposit" flag (a suggestion to move some of an
// unusual deposit to savings, never done by the app) and the optional reason on a "Savings in" line. The demo's savings is $8,400.00,
// the gift fund holds $250.00 of it, and the target is $10,000.00. Numbers #0900 and up; tagged @backup-fund (left out of runs
// against an app without it).

const savingsCard = (page: Page) => page.locator(".dash-savings");
const LARGE = /^Large deposit/;

test.describe("the backup fund", { tag: "@backup-fund" }, () => {
	test("#0900 the admin's Savings card says how far the backup fund is from its target, in words and in a bar", async ({
		page,
	}) => {
		await openAs(page, "admin", "/dashboard");
		const card = savingsCard(page);
		await expect(card).toContainText("$8,400.00");
		await expect(card).toContainText("Backup fund: $8,150.00 of $10,000.00 (81%). $1,850.00 to go.");
		const bar = card.getByRole("progressbar", { name: "Backup fund progress" });
		await expect(bar).toHaveAttribute("value", "81");
	});

	test("#0901 the member's dashboard has nothing about the backup fund", async ({ page }) => {
		await openAs(page, "member", "/dashboard");
		await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
		await expect(page.getByText(/Backup fund/)).toHaveCount(0);
	});

	test("#0902 no automated accessibility violations found on the Savings card with the backup fund", async ({
		page,
	}) => {
		await openAs(page, "admin", "/dashboard");
		await expect(savingsCard(page)).toContainText("Backup fund:");
		await expectNoA11yViolations(page);
	});
});

test.describe("the large deposit flag", { tag: ["@flags", "@backup-fund"] }, () => {
	test("#0903 the admin is told about a refund nobody expected, in words, and nothing moved", async ({
		page,
	}) => {
		const card = await openFlags(page);
		await expect(card.getByRole("heading", { level: 3, name: LARGE })).toBeVisible();
		await expect(card).toContainText(
			"A deposit of $1,500.00 from Crypt Revenue Refund on Wed, Dec 2 is not one of the usual ones. Move some to savings for the backup fund?",
		);
		await expect(card).toContainText("Budget Bob never moves money");
		await expect(card).toContainText("Just so you know");
		// The same amount from the same place every month is the usual: no flag for it.
		await expect(card).not.toContainText("Gargoyle Annuity");
	});

	test("#0904 the member is never sent it", async ({ page }) => {
		const card = await openFlags(page, "member");
		await expect(card.getByRole("heading", { level: 3, name: LARGE })).toHaveCount(0);
		await expect(card).not.toContainText("Crypt Revenue Refund");
	});

	test("#0905 It's fine hides it with an Undo, and Undo brings it back", async ({ page }) => {
		const card = await openFlags(page);
		await card.getByRole("button", { name: /^It's fine: Large deposit/ }).click();
		await expect(card.getByRole("heading", { level: 3, name: LARGE })).toHaveCount(0);
		await undoButton(card).first().click();
		await expect(card.getByRole("heading", { level: 3, name: LARGE })).toBeVisible();
	});

	test("#0906 no automated accessibility violations found on the Flags card with the flag", async ({
		page,
	}) => {
		const card = await openFlags(page);
		await expect(card.getByRole("heading", { level: 3, name: LARGE })).toBeVisible();
		await expectNoA11yViolations(page);
		await expect(flagsCard(page)).toBeVisible();
	});
});

test.describe("the reason on a Savings in line", { tag: ["@ledger", "@backup-fund"] }, () => {
	async function openPull(page: Page): Promise<void> {
		await openLedger(page, "admin");
		await showDay(page, "2026-11-05", "Thu Nov 5");
		await entry(page, "Transfer from savings", "$250.00").click();
		await expect(
			page.getByRole("heading", { level: 2, name: "Edit transaction: Transfer from savings" }),
		).toBeVisible();
	}

	test("#0907 asks why in its own words, and says it can be skipped", async ({ page }) => {
		await openPull(page);
		const group = page.getByRole("group", { name: "Why did you pull this from savings?" });
		await expect(group).toBeVisible();
		await expect(group.getByRole("textbox", { name: "Reason (optional)" })).toBeVisible();
		await expect(group.getByText(/You can skip it/)).toBeVisible();
		const box = await group.getByRole("button", { name: /^Save reason/ }).boundingBox();
		expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
	});

	test("#0908 Save reason keeps it as the line's note and changes nothing else", async ({ page }) => {
		await openPull(page);
		const group = page.getByRole("group", { name: "Why did you pull this from savings?" });
		await group.getByRole("textbox", { name: "Reason (optional)" }).fill("  Car   repair ");
		await group.getByRole("button", { name: /^Save reason/ }).click();
		await expect(group.getByRole("status")).toContainText("Note saved.");
		await expect(group.getByRole("textbox", { name: "Reason (optional)" })).toHaveValue("Car repair");
		await expect(page.getByLabel("Amount")).toHaveValue("250.00");
		await expect(page.locator("[data-line-note-text]")).toHaveText("Note: Car repair");
	});

	test("#0909 an ordinary line keeps the usual note words", async ({ page }) => {
		await openLedger(page, "admin");
		await entry(page, "Lurch Hardware", "$32.10").click();
		await expect(page.getByRole("group", { name: "Note on this transaction" })).toBeVisible();
		await expect(page.getByRole("group", { name: "Why did you pull this from savings?" })).toHaveCount(0);
	});
});
