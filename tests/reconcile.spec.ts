import { expect, test, type Page } from "@playwright/test";
import { openAdminPage } from "./support/menu";
import { openAs } from "./support/people";

/** A list on the page by its name, e.g. "Didn't post (2)": each is a named region. */
const group = (page: Page, name: RegExp) => page.getByRole("region", { name });
/** The run history is a closed fold: opens it. */
const openHistory = (page: Page) => page.getByText(/^History: every run/).click();

test.describe("Bank (wide screen)", { tag: ["@reconcile", "@desktop-only"] }, () => {
	test("#0059 the admin sees the last run and what needs them, with the counts folded", async ({ page }) => {
		await openAs(page, "admin", "/reconcile");
		await expect(page.getByRole("heading", { level: 1, name: "Bank" })).toBeVisible();
		await expect(page.getByText("Live: each run writes what it finds.")).toBeVisible();
		await expect(page.getByText("Live run, today, 3:00 AM. It worked.")).toBeVisible();
		await expect(page.getByText("Matched", { exact: true }).first()).toBeHidden();
		await page.getByText("All the counts").click();
		await expect(page.getByText("Matched", { exact: true }).first()).toBeVisible();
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
		await openHistory(page);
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
		await expect(page.getByRole("heading", { level: 1, name: "Bank" })).toBeVisible();
		await expect(page.getByText(/need you\./)).toHaveCount(0);
	});

	test("#0067 the member is told the page is for the admin and sees none of its data", async ({ page }) => {
		await openAs(page, "member", "/reconcile");
		await expect(page.getByRole("heading", { level: 1, name: "This page is for the admin" })).toBeVisible();
		await expect(page.getByText("Thing's manicure")).toHaveCount(0);
		await expect(page.getByRole("heading", { level: 3 })).toHaveCount(0);
	});
});

test.describe("Bank (phone)", { tag: ["@reconcile", "@iphone-only"] }, () => {
	test("#0178 on a phone the admin gets the page: the last run, Pull now and the history folded away", async ({
		page,
	}) => {
		await openAs(page, "admin", "/reconcile", "&mock=failedpull");
		await expect(page.getByRole("heading", { level: 1, name: "Bank" })).toBeVisible();
		await expect(page.getByText("This screen is desktop only")).toHaveCount(0);
		await expect(
			page.getByRole("region", { name: "Last run" }).getByText(/The latest bank pull failed\./),
		).toBeVisible();
		await expect(page.getByRole("button", { name: "Pull now", exact: true })).toBeVisible();
		const history = page.locator("details.rec-history");
		await expect(history).not.toHaveAttribute("open", "");
		await history.getByText(/^History: every run/).click();
		await expect(history.getByRole("table", { name: /Bank pulls/ })).toBeVisible();
	});

	test("#0179 on a phone Pull now answers right under the button", async ({ page }) => {
		await openAs(page, "admin", "/reconcile");
		await page.getByRole("button", { name: "Pull now", exact: true }).click();
		await expect(page.getByText(/^Pulled and saved\./)).toBeVisible();
		const answer = await page
			.getByRole("status")
			.filter({ hasText: /^Pulled and saved/ })
			.boundingBox();
		const button = await page.getByRole("button", { name: "Pull now", exact: true }).boundingBox();
		expect(answer && button && answer.y - (button.y + button.height) < 24).toBe(true);
	});

	test("#0180 on a phone the admin can open Bank from the menu", async ({ page }) => {
		await openAs(page, "admin", "/dashboard");
		await openAdminPage(page, "Bank");
		await expect(page.getByRole("heading", { level: 1, name: "Bank" })).toBeVisible();
		await expect(page.getByRole("button", { name: "Pull now", exact: true })).toBeVisible();
	});

	test("#0069 on a phone the member still hears it is for the admin", async ({ page }) => {
		await openAs(page, "member", "/reconcile");
		await expect(page.getByRole("heading", { level: 1, name: "This page is for the admin" })).toBeVisible();
	});
});

test.describe("Bank accounts", { tag: "@reconcile" }, () => {
	test("#5330 a tile for each connected account, and the ones in trouble say what to do", async ({
		page,
	}) => {
		await openAs(page, "admin", "/reconcile");
		const accounts = page.getByRole("region", { name: "Accounts", exact: true });
		await expect(accounts.getByRole("listitem")).toHaveCount(5);
		await expect(accounts).toContainText("2 of 5 need attention.");
		const card = accounts.getByRole("listitem").filter({ hasText: "Rewards Card" });
		await expect(card).toContainText("Needs a new login");
		await expect(card).toContainText("As of Tue, Dec 1");
		const trouble = page.getByRole("region", { name: "Accounts in trouble" });
		await expect(trouble.getByRole("heading", { level: 3 })).toHaveText([
			/^Rewards Card/,
			/^Retirement Plan/,
		]);
		await expect(trouble).toContainText("Sign in to Crypt Card again.");
		await expect(trouble.getByRole("link", { name: "Open SimpleFIN Bridge" }).first()).toHaveAttribute(
			"href",
			"https://beta-bridge.simplefin.org/",
		);
	});

	test("#5331 when every account is fine there is no trouble section", async ({ page }) => {
		await openAs(page, "admin", "/reconcile", "&mock=cleanrun");
		const accounts = page.getByRole("region", { name: "Accounts", exact: true });
		await expect(accounts).toContainText("All 3 are up to date.");
		await expect(page.getByRole("region", { name: "Accounts in trouble" })).toHaveCount(0);
	});

	test("#5332 the page reads in order: last run, what needs you, balances, then accounts in trouble", async ({
		page,
	}) => {
		await openAs(page, "admin", "/reconcile");
		await expect(page.getByRole("heading", { level: 2 }).filter({ hasText: /./ })).toContainText([
			"Last run",
			"Needs you",
			"Accounts",
			"Accounts in trouble",
		]);
	});
});
