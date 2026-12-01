import type { Page } from "@playwright/test";
import { apiHeaders, NOW, openDashboard } from "./support/partner";
import { expect, testDemo as test } from "./support/fixtures";

// The dashboard: Gomez's own page, then what Morticia gets of it. Nothing here writes, so one local Worker is shared per
// Playwright worker. The numbers are the app's seeded Addams household with its Reconcile demo rows (they add past-due
// planned entries, which move the checking numbers) on Thursday, Dec 3, with the clock pinned in the address.

/** A tile in "At a glance" (the tiles are a description list: the name and its values share one group). */
const tile = (page: Page, name: string) => page.locator("dt", { hasText: name }).locator("xpath=..");

test.describe("Dashboard: Gomez, the admin", { tag: "@dashboard" }, () => {
	test.beforeEach(async ({ page }) => {
		await openDashboard(page, { as: "gomez", now: NOW.thursday });
	});

	test("#0054 the headline says he is okay and how far ahead that holds", async ({ page }) => {
		await expect(page.getByRole("heading", { level: 2, name: "You're okay" })).toBeVisible();
		await expect(page.getByText("Never below zero through Tue, Mar 2.")).toBeVisible();
		await expect(page.getByText("Updated today, 9:00 AM")).toBeVisible();
	});

	test("#0055 the tiles: checking with the bank's own balance, scariest day, payday, mortgage, savings", async ({
		page,
	}) => {
		await expect(tile(page, "Checking today")).toContainText("$3,768.90");
		await expect(tile(page, "Checking today")).toContainText("In the bank: $4,821.50");
		await expect(tile(page, "Scariest day")).toContainText("$3,768.90");
		await expect(tile(page, "Scariest day")).toContainText("Thu, Dec 3");
		await expect(tile(page, "Next payday")).toContainText("Fri, Dec 4");
		await expect(tile(page, "Next payday")).toContainText("+$3,100.00");
		await expect(tile(page, "Mortgage")).toContainText("Locked until Fri, Dec 4");
		await expect(page.getByRole("heading", { level: 2, name: "Savings" })).toBeVisible();
		await expect(page.getByText("$12,500.00")).toBeVisible();
	});

	test(
		"#0056 desktop only: the Owed to family tile is shown, and left out on a phone",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await expect(page.getByRole("heading", { level: 2, name: "Owed to family" })).toBeVisible();
			await expect(page.getByText("$13,000.00")).toBeVisible();
		},
	);

	test(
		"#0057 on a phone the Owed to family tile is left out (a desktop-only widget)",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await expect(page.getByRole("heading", { level: 2, name: "Savings" })).toBeVisible();
			await expect(page.getByRole("heading", { level: 2, name: "Owed to family" })).toBeHidden();
		},
	);

	test("#0058 the chart has a written summary and a table of the same numbers behind Show the numbers", async ({
		page,
	}) => {
		const chart = page.getByRole("region", { name: "Checking balance, next 90 days" });
		await expect(chart.getByRole("img")).toHaveAccessibleName(
			/^Checking balance from Thu, Dec 3 to Tue, Mar 2\. .* It never goes below zero\./,
		);
		await expect(chart.getByRole("list", { name: "What the chart shows" })).toContainText("Cushion");
		await chart.getByText("Show the numbers").click();
		await expect(chart.getByRole("row", { name: /^Thu, Dec 3 \$3,768\.90 Today/ })).toBeVisible();
		await expect(chart.getByRole("row", { name: /^Fri, Dec 4 \$6,143\.90 Mortgage payday/ })).toBeVisible();
	});

	test("#0059 the job-health line says the bank pull and reconcile mode, and links to Reconcile", async ({
		page,
	}) => {
		await expect(
			page.getByText(
				"Reconcile is in dry-run: it reports but writes nothing. The last good pull today, 9:00 AM.",
			),
		).toBeVisible();
		const link = page.getByRole("link", { name: "Reconcile" });
		await expect(link).toHaveAttribute("href", /^\/reconcile\?/);
		await link.click();
		await expect(page).toHaveURL(/\/reconcile\?/);
		await expect(page.getByRole("heading", { level: 1, name: "Reconcile" })).toBeVisible();
	});

	test("#0060 the envelopes and the Venmo count are there, with Morticia named for the notes", async ({
		page,
	}) => {
		const cards = page.getByRole("region", { name: "Envelopes this week" });
		await expect(cards).toContainText("Groceries");
		await expect(cards).toContainText("$127.60 left");
		await expect(
			page.getByText("2 Venmo payments need a note — Morticia can add them on their own page."),
		).toBeVisible();
	});

	test(
		"#0061 desktop menu: Switch page lists the dashboard, Partner's page and Reconcile",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			const menu = page.getByRole("navigation", { name: "Switch page" });
			await menu.getByText("Switch page").click();
			await expect(menu.getByRole("link")).toHaveText(["Dashboard", "Can I spend this?", "Reconcile"]);
		},
	);

	test(
		"#0062 phone menu: the row has the dashboard and Partner's page, not the desktop-only Reconcile",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			const row = page.getByRole("navigation", { name: "Switch page" });
			await expect(row.getByRole("link")).toHaveText(["Dashboard", "Can I spend this?"]);
		},
	);
});

test.describe("Dashboard: Gomez on a stale day", { tag: "@dashboard" }, () => {
	test("#0063 stale numbers: a banner, the last pull's age, and tiles that say which day they are from", async ({
		page,
	}) => {
		await openDashboard(page, { as: "gomez", now: NOW.staleSunday });
		await expect(page.getByText("Numbers may be out of date.")).toBeVisible();
		await expect(page.getByText("The numbers below show the last ones we have.")).toBeVisible();
		await expect(page.getByText("Updated Thu, Dec 3, 9:00 AM")).toBeVisible();
		await expect(page.getByText(/No bank pull has worked in 72 hours\./)).toBeVisible();
		await expect(page.getByText("As of Thu, Dec 3").first()).toBeVisible();
	});
});

test.describe("Dashboard: Morticia, the member", { tag: "@dashboard" }, () => {
	test.beforeEach(async ({ page }) => {
		await openDashboard(page, { as: "morticia", now: NOW.thursday });
	});

	test("#0064 the same page without the admin's bank detail: only that the numbers are up to date", async ({
		page,
	}) => {
		await expect(page.getByText("Bank numbers are up to date.")).toBeVisible();
		await expect(page.locator("main")).not.toContainText(/dry-run|last good pull|reauth|reconcile mode/i);
		await expect(page.getByRole("heading", { level: 2, name: "You're okay" })).toBeVisible();
	});

	test("#0065 Reconcile is a disabled button that says who can open it, never a link", async ({ page }) => {
		await expect(page.getByRole("button", { name: "Reconcile" })).toBeDisabled();
		await expect(page.getByText("Only Gomez can open the Reconcile page.")).toBeVisible();
		await expect(page.getByRole("link", { name: "Reconcile" })).toHaveCount(0);
	});

	test("#0066 no private envelope of Gomez's: its name never appears on her page", async ({ page }) => {
		await expect(page.locator("body")).not.toContainText(/train/i);
		await expect(page.getByRole("combobox", { name: "Which envelope?" }).getByRole("option")).toHaveText([
			"No envelope",
			"Eating out",
			"Groceries",
			"Shopping",
			"Uncle Fester's gift",
		]);
	});

	test(
		"#0067 desktop menu: her list has the dashboard and Partner's page, no Reconcile",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			const menu = page.getByRole("navigation", { name: "Switch page" });
			await menu.getByText("Switch page").click();
			await expect(menu.getByRole("link")).toHaveText(["Dashboard", "Can I spend this?"]);
		},
	);

	test("#0068 the Worker's own answer for her has the small bank facts and no admin detail", async ({
		page,
	}) => {
		const headers = apiHeaders("morticia", NOW.thursday);
		const snapshot = (await (await page.request.get("/api/snapshot/dashboard", { headers })).json()) as {
			freshness: Record<string, unknown>;
			settingsProblems?: unknown;
		};
		expect(Object.keys(snapshot.freshness).sort()).toEqual(["lastLiveOkAt", "trouble"]);
		expect(snapshot.settingsProblems).toBeUndefined();
		const health = (await (await page.request.get("/api/job-health", { headers })).json()) as Record<
			string,
			unknown
		>;
		expect(health["detail"]).toBeUndefined();
		expect(health["reconcileLink"]).toEqual({
			enabled: false,
			reason: "Only an Admin can open the Reconcile page.",
		});
		const admin = (await (
			await page.request.get("/api/job-health", { headers: apiHeaders("gomez", NOW.thursday) })
		).json()) as { detail?: { mode?: string }; reconcileLink: { enabled: boolean } };
		expect(admin.detail?.mode).toBe("dry-run");
		expect(admin.reconcileLink.enabled).toBe(true);
	});
});
