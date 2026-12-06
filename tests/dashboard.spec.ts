import { expect, test } from "@playwright/test";
import { expectSignedInAs, openMenu } from "./support/menu";
import { openAs } from "./support/people";
import { income, outWithWord } from "./support/money";

test.describe("dashboard", { tag: "@dashboard" }, () => {
	test("#0033 the admin's dashboard answers 'am I okay' first", async ({ page }) => {
		await openAs(page, "admin", "/dashboard");
		await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
		await expect(page.getByRole("heading", { level: 2, name: "You're okay" })).toBeVisible();
		await expect(page.getByText("Never below zero through Tue, Mar 2.")).toBeVisible();
		await expect(page.getByText(/^Bank: last good pull/)).toBeVisible();
	});

	test("#0034 'At a glance' shows the tiles with their numbers", async ({ page }) => {
		await openAs(page, "admin", "/dashboard");
		await expect(page.getByRole("heading", { level: 2, name: "At a glance" })).toBeAttached();
		const glance = page.getByRole("main");
		await expect(glance).toContainText("Checking today");
		await expect(glance).toContainText("$5,447.50");
		await expect(glance).toContainText("Scariest day");
		await expect(glance).toContainText("Next payday");
		await expect(glance).toContainText(income("3,100.00"));
		await expect(glance).toContainText("Locked until Fri, Dec 4");
		await expect(glance).toContainText("$8,400.00");
	});

	// Owed to family is a wide-screen card: the phone's layout starts without it, so it isn't on the page at all.
	test("#0149 the wide dashboard shows Owed to family", { tag: "@desktop-only" }, async ({ page }) => {
		await openAs(page, "admin", "/dashboard");
		await expect(page.getByRole("main")).toContainText("$13,000.00");
	});

	test("#0035 the balance chart has its words, and Show the numbers opens the table", async ({ page }) => {
		await openAs(page, "admin", "/dashboard");
		const chart = page.getByRole("region", { name: "Checking balance, next 90 days" });
		// The facts were one paragraph ("It never goes below zero. The lowest is ...") and are now a list (Days below zero: None,
		// Lowest: $5,447.50, Thu, Dec 3); accept both so either repo can merge first.
		await expect(chart).toContainText(/It never goes below zero\.|Days below zero\s*None/);
		await expect(chart).toContainText(
			/The lowest is \$5,447\.50 on Thu, Dec 3|Lowest\s*\$5,447\.50, Thu, Dec 3/,
		);
		await chart.getByText("Show the numbers").click();
		await expect(chart.getByRole("table")).toBeVisible();
		await expect(chart.getByRole("row")).not.toHaveCount(0);
		await expect(chart.getByRole("row", { name: /^Thu, Dec 3 \$5,447\.50/ })).toBeVisible();
	});

	test("#0036 Add a charge from the dashboard saves it and says so", async ({ page }) => {
		await openAs(page, "admin", "/dashboard");
		const form = page.getByRole("region", { name: "Add a charge" });
		await form.getByLabel("Amount").fill("20");
		await form.getByLabel("What is it?").fill("train tracks");
		await form.getByLabel("Which envelope?").selectOption({ label: "Gomez's train set" });
		await form.getByRole("button", { name: "Add charge" }).click();
		await expect(page.getByText(/^Added \$20\.00 for "train tracks"/)).toBeVisible();
	});

	test("#0037 Add a charge with no amount is refused in the field", async ({ page }) => {
		await openAs(page, "admin", "/dashboard");
		const form = page.getByRole("region", { name: "Add a charge" });
		await form.getByRole("button", { name: "Add charge" }).click();
		await expect(form.getByLabel("Amount")).toBeFocused();
		await expect(form.getByLabel("Amount")).toHaveAccessibleDescription(
			/Enter an amount in dollars and cents, like 12\.50\./,
		);
	});

	test("#0038 the member can read the dashboard but is told only the admin can open Reconcile", async ({
		page,
	}) => {
		await openAs(page, "member", "/dashboard");
		await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
		await expect(page.getByText("Only Gomez can open the Reconcile page.")).toBeVisible();
	});

	test(
		"#0039 Open Can I spend this? goes to Partner's page and keeps who you are",
		{ tag: "@no-money-rule" },
		async ({ page }) => {
			await openAs(page, "admin", "/dashboard");
			await page.getByRole("link", { name: "Open Can I spend this?" }).click();
			await expect(page.getByRole("heading", { level: 1, name: "Can I spend this?" })).toBeVisible();
			await expectSignedInAs(page, "Gomez");
		},
	);

	test(
		"#0161 the dashboard has no Open ... link in the page; the Menu goes to Can I spend this? and keeps who you are",
		{ tag: "@money-rule" },
		async ({ page }) => {
			await openAs(page, "admin", "/dashboard");
			await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
			const main = page.getByRole("main");
			await expect(main.getByRole("link", { name: /^Open (the dashboard|Can I spend this\?)/ })).toHaveCount(
				0,
			);
			await expect(main.getByRole("link", { name: /^Back to / })).toHaveCount(0);
			const nav = await openMenu(page);
			await nav.getByRole("link", { name: "Can I spend this?" }).click();
			await expect(page.getByRole("heading", { level: 1, name: "Can I spend this?" })).toBeVisible();
			await expectSignedInAs(page, "Gomez");
		},
	);

	test(
		"#0164 the Owed to family card is money out: it names who it is owed to, with a minus",
		{ tag: ["@money-rule", "@desktop-only"] },
		async ({ page }) => {
			await openAs(page, "admin", "/dashboard");
			const owed = page.getByRole("main").getByText("Owed to Uncle Fester");
			await expect(owed).toBeAttached();
			await expect(page.getByRole("main")).toContainText(outWithWord("13,000.00"));
		},
	);
});
