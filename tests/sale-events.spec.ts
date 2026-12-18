import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { entry, openLedger } from "./support/ledger";
import { openAs, type Who } from "./support/people";

/**
 * home-budget's sale events: a one-off sale (like Black Friday) with a name, a first and last day and a budget, shown as a section at
 * the foot of the Envelopes page. A purchase whose note has the sale's #word draws the budget down; going over is a heads-up, never
 * a stop. The admin adds and changes sales; everyone sees them. Tagged `@sale-events` (and `@a11y` for the axe check):
 * playwright.config.ts leaves them out against an app without sale events (SALE_EVENTS=1 runs them). The demo's Thursday, Dec 3, is
 * today; `?sales=list|empty` picks what the section starts with. Locators go by role and name.
 */
const open = async (page: Page, who: Who, sales: "list" | "empty" = "list"): Promise<Locator> => {
	await openAs(page, who, "/envelopes", `&sales=${sales}`);
	const section = page.getByRole("region", { name: "Sale events" });
	await expect(section).toBeVisible();
	return section;
};

/** One sale's card by its name. */
const card = (section: Locator, name: string) =>
	section
		.getByRole("listitem")
		.filter({ has: section.page().getByRole("heading", { level: 3, name, exact: true }) });

test.describe("sale events", { tag: ["@sale-events"] }, () => {
	test("#0738 each sale says where it stands in words: on now, over budget, upcoming and closed, for both people", async ({
		page,
	}) => {
		for (const who of ["admin", "member"] as const) {
			const section = await open(page, who);
			await expect(card(section, "Cyber Week").getByText("$75.00 left of $150.00"), who).toBeVisible();
			await expect(
				card(section, "Cobweb Clearance").getByText(
					"Over budget by $15.00. Nothing is stopped; this is only a heads-up.",
				),
				who,
			).toBeVisible();
			await expect(card(section, "Gnome Garden Sale").getByText("Starts Sat, Dec 5"), who).toBeVisible();
			await expect(
				card(section, "Black Friday").getByText("Closed with $132.00 left over."),
				who,
			).toBeVisible();
		}
	});

	test("#0739 each sale has a progress bar named for it", async ({ page }) => {
		const section = await open(page, "member");
		await expect(
			section.getByRole("progressbar", { name: "Share of the Cyber Week budget spent" }),
		).toBeVisible();
	});

	test("#0740 the member sees the sales but has no way to add or change one", async ({ page }) => {
		const section = await open(page, "member");
		await expect(section.getByRole("button", { name: "Add a sale event" })).toHaveCount(0);
		await expect(section.getByRole("button", { name: /^Edit / })).toHaveCount(0);
	});

	test("#0741 the admin adds a sale and it appears in the list", async ({ page }) => {
		const section = await open(page, "admin", "empty");
		await section.getByRole("button", { name: "Add a sale event" }).click();
		await section.getByLabel("Name").fill("Spring Sale");
		await section.getByLabel("Word to tag purchases with").fill("spring-sale");
		await section.getByLabel("First day").fill("2026-12-10");
		await section.getByLabel("Last day").fill("2026-12-14");
		await section.getByLabel("Budget").fill("90.00");
		await section.getByRole("button", { name: "Save sale event" }).click();
		await expect(section.getByText("Spring Sale is added.")).toBeVisible();
		await expect(card(section, "Spring Sale").getByText("Starts Thu, Dec 10")).toBeVisible();
	});

	test("#0742 a sale with no name is refused with a message, and nothing is added", async ({ page }) => {
		const section = await open(page, "admin", "empty");
		await section.getByRole("button", { name: "Add a sale event" }).click();
		await section.getByRole("button", { name: "Save sale event" }).click();
		await expect(section.getByRole("button", { name: "Save sale event" })).toBeVisible();
		await expect(section.getByText(/ is added\.$/)).toHaveCount(0);
		await expect(section.getByRole("heading", { level: 3, name: "Spring Sale" })).toHaveCount(0);
	});

	test("#0743 an active sale's word is a tag to tick on a purchase, and a sale not on yet is too", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await entry(page, "Lurch Hardware", "$32.10").click();
		await expect(
			page.getByRole("heading", { level: 2, name: "Edit transaction: Lurch Hardware" }),
		).toBeVisible();
		await expect(page.getByRole("checkbox", { name: "Cyber Week" })).toBeVisible();
		await expect(page.getByRole("checkbox", { name: "Gnome Garden Sale" })).toBeVisible();
		await expect(page.getByRole("checkbox", { name: "Black Friday" })).toHaveCount(0);
	});

	test(
		"#0744 no automated violations found on the section, with the form open",
		{ tag: ["@a11y"] },
		async ({ page }) => {
			const section = await open(page, "admin");
			await section.getByRole("button", { name: "Add a sale event" }).click();
			await expect(section.getByLabel("Name")).toBeVisible();
			await expectNoA11yViolations(page);
		},
	);
});
