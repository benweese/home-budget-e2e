import { expect, test, type Page } from "@playwright/test";
import { openMenu } from "./support/menu";
import { openAs } from "./support/people";

/** A list on the page by its name, e.g. "Didn't post (2)": each is a named region. */
const group = (page: Page, name: RegExp) => page.getByRole("region", { name });

test.describe("Reconcile (wide screen)", { tag: ["@reconcile", "@desktop-only"] }, () => {
	test("#0059 the admin sees the last run, the counts and what needs them", async ({ page }) => {
		await openAs(page, "admin", "/reconcile");
		await expect(page.getByRole("heading", { level: 1, name: "Reconcile" })).toBeVisible();
		await expect(page.getByText("Live: each run writes what it finds.")).toBeVisible();
		await expect(page.getByText("Live run, today, 3:00 AM. It worked.")).toBeVisible();
		await expect(page.getByText("3 items need you.")).toBeVisible();
		await expect(group(page, /^Didn't post \(2\)/)).toBeVisible();
		await expect(group(page, /^Drop this\? \(1\)/)).toBeVisible();
	});

	test("#0060 the Not at bank and Amount differs lists are for information: no buttons", async ({ page }) => {
		await openAs(page, "admin", "/reconcile");
		const notAtBank = group(page, /^Not at bank/);
		await expect(notAtBank).toContainText("Hardware store");
		await expect(notAtBank.getByRole("button")).toHaveCount(0);
		const differs = group(page, /^Amount differs/);
		await expect(differs).toContainText("Electric company");
		await expect(differs.getByRole("button")).toHaveCount(0);
	});

	test("#0061 Skip this one takes the item off the list and says it is archived, not deleted", async ({
		page,
	}) => {
		await openAs(page, "admin", "/reconcile");
		await page.getByRole("button", { name: /^Skip this one: Thing's manicure/ }).click();
		await expect(
			page.getByRole("status").filter({ hasText: "Skipped. It's archived, not deleted" }),
		).toBeVisible();
		await expect(page.getByText("Thing's manicure")).toHaveCount(0);
		await expect(group(page, /^Didn't post \(1\)/)).toBeVisible();
	});

	test("#0062 Still coming takes the item off the list", async ({ page }) => {
		await openAs(page, "admin", "/reconcile");
		await page.getByRole("button", { name: /^Still coming: Gomez's dividends/ }).click();
		await expect(page.getByRole("status").filter({ hasText: "Okay, it's still coming." })).toBeVisible();
		await expect(page.getByText("Gomez's dividends")).toHaveCount(0);
	});

	test("#0063 Drop this? asks first, and No, keep it leaves the item where it was", async ({ page }) => {
		await openAs(page, "admin", "/reconcile");
		await page.getByRole("button", { name: /^Drop this\?: Cobweb subscription box/ }).click();
		await expect(page.getByText("Drop this? It is archived, not deleted.")).toBeVisible();
		await expect(page.getByRole("button", { name: /^Yes, drop it/ })).toBeVisible();
		await page.getByRole("button", { name: /^No, keep it/ }).click();
		await expect(page.getByRole("button", { name: /^Yes, drop it/ })).toHaveCount(0);
		await expect(page.getByText("Cobweb subscription box")).toBeVisible();
	});

	test("#0064 Yes, drop it archives the item", async ({ page }) => {
		await openAs(page, "admin", "/reconcile");
		await page.getByRole("button", { name: /^Drop this\?: Cobweb subscription box/ }).click();
		await page.getByRole("button", { name: /^Yes, drop it/ }).click();
		await expect(page.getByText("Cobweb subscription box")).toHaveCount(0);
		await expect(group(page, /^Drop this\?/)).toHaveCount(0);
	});

	test("#0065 the history filter narrows the runs, and the bank pulls are a table", async ({ page }) => {
		await openAs(page, "admin", "/reconcile");
		await expect(page.getByText("Showing 5 of 5 runs.")).toBeVisible();
		await page.getByRole("radio", { name: /^Dry runs/ }).check();
		await expect(page.getByText("Showing 2 of 2 runs.")).toBeVisible();
		await page.getByRole("radio", { name: /^Failed runs/ }).check();
		await expect(page.getByText("Showing 1 of 1 runs.")).toBeVisible();
		const pulls = page.getByRole("table", { name: /Bank pulls/ });
		await expect(pulls.getByRole("row").nth(1)).toContainText("Checking");
	});

	test("#0066 a clean run has nothing that needs the admin", async ({ page }) => {
		await openAs(page, "admin", "/reconcile", "&mock=cleanrun");
		await expect(page.getByRole("heading", { level: 1, name: "Reconcile" })).toBeVisible();
		await expect(page.getByText(/need you\./)).toHaveCount(0);
	});

	test("#0067 the member is told the page is for the admin and sees none of its data", async ({ page }) => {
		await openAs(page, "member", "/reconcile");
		await expect(page.getByRole("heading", { level: 1, name: "This page is for the admin" })).toBeVisible();
		await expect(page.getByText("Thing's manicure")).toHaveCount(0);
		await expect(page.getByRole("heading", { level: 3 })).toHaveCount(0);
	});
});

test.describe("Reconcile (phone)", { tag: ["@reconcile", "@iphone-only"] }, () => {
	test(
		"#0068 on a phone the admin gets the 'desktop only' card with ways to carry on",
		{ tag: "@no-money-rule" },
		async ({ page }) => {
			await openAs(page, "admin", "/reconcile");
			await expect(page.getByText("This screen is desktop only")).toBeVisible();
			await expect(page.getByRole("link", { name: "Open the dashboard" })).toBeVisible();
			await expect(page.getByRole("link", { name: "Open Can I spend this?" })).toBeVisible();
			await expect(page.getByText("Thing's manicure")).toHaveCount(0);
		},
	);

	test(
		"#0162 on a phone the 'desktop only' card has no links of its own: the Menu is the way to carry on",
		{ tag: "@money-rule" },
		async ({ page }) => {
			await openAs(page, "admin", "/reconcile");
			await expect(page.getByText("This screen is desktop only")).toBeVisible();
			const main = page.getByRole("main");
			await expect(main.getByRole("link", { name: "Open the dashboard" })).toHaveCount(0);
			await expect(main.getByRole("link", { name: "Open Can I spend this?" })).toHaveCount(0);
			await expect(page.getByText("Thing's manicure")).toHaveCount(0);
			const nav = await openMenu(page);
			await nav.getByRole("link", { name: "Dashboard" }).click();
			await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
		},
	);

	test("#0069 on a phone the member still hears it is for the admin", async ({ page }) => {
		await openAs(page, "member", "/reconcile");
		await expect(page.getByRole("heading", { level: 1, name: "This page is for the admin" })).toBeVisible();
	});
});
