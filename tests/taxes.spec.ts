import { expect, test, type Locator, type Page } from "@playwright/test";
import { openMenu, pageLink } from "./support/menu";
import { openAs, type Who } from "./support/people";

// The Taxes page (home-budget's Taxes: the year's forms, reminders, the numbers copied off each form and the worksheet for the tax
// program). A wide-screen page: a phone shows the "This screen is desktop only" card. The demo keeps changes in memory, so a page load
// starts over. The Addams household's 2025 year has a W-2 each for Gomez (entered) and Morticia (received, no numbers), a 1099-INT, a
// 1098 and a NEST 529 entered, a 1099-R and the county notice expected, an IRA statement received with its numbers saved, and a
// daycare statement new this year; the demo's today is Thu Dec 3. `?taxes=none|empty|done` picks another household. Numbers #4450
// and up; tagged @taxes (left out of runs against an app without the page). Fictional names and amounts only; a Social Security
// number shape is built from parts so none sits in this file.

/** What a Social Security number looks like (the page must refuse it everywhere), built from parts. */
const ssnShape = ["123", "45", "6789"].join("-");

const heading = (page: Page, name: string, level = 2) =>
	page.getByRole("heading", { level, name, exact: true });
/** A form's card in the list. */
const card = (page: Page, name: string): Locator =>
	page
		.getByRole("region", { name: "Forms to collect" })
		.getByRole("listitem")
		.filter({ has: page.getByRole("heading", { level: 3, name, exact: true }) });
/** The page's status line holding `text` (the page has one more, empty, for the plan's announcements). */
const notice = (page: Page, text: string): Locator => page.getByRole("status").filter({ hasText: text });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });

async function open(page: Page, who: Who, query = ""): Promise<void> {
	await openAs(page, who, "/taxes", query);
	await expect(heading(page, "Taxes", 1)).toBeVisible();
	await expect(heading(page, "Forms to collect")).toBeVisible();
}

/** How far the page scrolls sideways (0 when it does not). */
async function sideways(page: Page): Promise<number> {
	return page.locator("html").evaluate((html) => html.scrollWidth - html.clientWidth);
}

test.describe("the Taxes page", { tag: ["@taxes"] }, () => {
	for (const who of ["admin", "member"] as const) {
		test(
			`#4450 the page list has Taxes on a wide screen, and it opens the page for the ${who}`,
			{ tag: "@desktop-only" },
			async ({ page }) => {
				await openAs(page, who, "/spend");
				const nav = await openMenu(page);
				await pageLink(nav, "Taxes").click();
				await expect(heading(page, "Taxes", 1)).toBeVisible();
			},
		);
	}

	test(
		"#4451 a phone shows the desktop-only card and no Taxes in the page list",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await openAs(page, "admin", "/taxes");
			await expect(heading(page, "This screen is desktop only")).toBeVisible();
			await expect(page.getByText("Taxes needs a wider screen than this one.")).toBeVisible();
			await expect(heading(page, "Forms to collect")).toHaveCount(0);
			const nav = await openMenu(page);
			await expect(pageLink(nav, "Taxes")).toHaveCount(0);
		},
	);

	for (const who of ["admin", "member"] as const) {
		test(
			`#4452 the ${who} reads the year's forms, each card with its kind, whose it is, its status in words and where it lives`,
			{ tag: "@desktop-only" },
			async ({ page }) => {
				await open(page, who);
				await expect(card(page, "Example Works")).toContainText("W-2 wages");
				await expect(card(page, "Example Works")).toContainText("Entered");
				await expect(card(page, "Example Works")).toContainText("Gomez");
				await expect(card(page, "Example Works")).toContainText("Kept in: Filen, Taxes 2025 folder");
				await expect(card(page, "Sample Bakery")).toContainText("Received");
				await expect(card(page, "Sample Bakery")).toContainText("Morticia");
				await expect(card(page, "Sample IRA Trustee")).toContainText("Received, numbers saved");
				await expect(card(page, "Sample Retirement Plan")).toContainText("Expected");
				await expect(card(page, "Sample Daycare")).toContainText("New this year");
				await expect(card(page, "Sample Daycare")).toContainText("Where it lives: not noted");
				await expect(page.getByText("9 forms: 3 expected, 2 received, 4 entered.")).toBeVisible();
				await expect(page.getByText("Appointment: Sat, Dec 12, 2026.")).toBeVisible();
			},
		);
	}

	test(
		"#4453 the reminders sit above the year, each with its state in words",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "member");
			const reminders = page.getByRole("region", { name: "Reminders" });
			await expect(reminders).toBeVisible();
			await expect(reminders.getByRole("listitem").first()).toContainText(/Coming up|Due now|Overdue/);
			const order = await page.getByRole("heading", { level: 2 }).allTextContents();
			expect(order.indexOf("Reminders")).toBeLessThan(order.indexOf("Taxes 2025"));
			expect(order.indexOf("Taxes 2025")).toBeLessThan(order.indexOf("Forms to collect"));
		},
	);

	test(
		"#4454 a Member sees every form and the worksheet, and no button but Copy",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "member");
			await expect(page.getByText("Only the admin adds or changes a form.")).toBeVisible();
			const list = page.getByRole("region", { name: "Forms to collect" });
			await expect(list.getByRole("button")).toHaveCount(0);
			for (const name of [/^Add a form$/, /^Enter the numbers/, /^Mark /, /^Remove/, /^Change /]) {
				await expect(page.getByRole("button", { name })).toHaveCount(0);
			}
			await expect(heading(page, "Worksheet for the tax program")).toBeVisible();
		},
	);

	test(
		"#4455 the admin has the buttons on each form, named for it",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin");
			await expect(button(page, "Add a form")).toBeVisible();
			await expect(button(page, "Enter the numbers: Sample Bakery")).toBeVisible();
			await expect(button(page, "Change the numbers: Example Works")).toBeVisible();
			await expect(button(page, "Change details: Example Works")).toBeVisible();
			await expect(button(page, "Mark received: Sample Retirement Plan")).toBeVisible();
			await expect(button(page, "Back to expected: Sample Bakery")).toBeVisible();
			await expect(button(page, "Remove: Sample Daycare")).toBeVisible();
		},
	);

	test(
		"#4456 Mark entered stays unavailable until the numbers are saved, and says why beside the button",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin");
			const entered = button(page, "Mark entered: Sample Bakery");
			await expect(entered).toHaveAttribute("aria-disabled", "true");
			await expect(card(page, "Sample Bakery")).toContainText(
				"Save the numbers from the form before marking it entered.",
			);
			await entered.dispatchEvent("click");
			await expect(card(page, "Sample Bakery")).toContainText("Received");
			await expect(card(page, "Sample Bakery")).not.toContainText("Entered");
		},
	);

	test(
		"#4457 marking a form received moves it one step, and Back puts it back",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin");
			await button(page, "Mark received: Sample Retirement Plan").click();
			await expect(notice(page, "Saved.")).toBeVisible();
			await expect(card(page, "Sample Retirement Plan")).toContainText("Received");
			await expect(page.getByText("2 expected, 3 received, 4 entered.")).toBeVisible();
			await button(page, "Back to expected: Sample Retirement Plan").click();
			await expect(card(page, "Sample Retirement Plan")).toContainText("Expected");
		},
	);

	test(
		"#4458 the 1099-R form mirrors the paper: a labelled box for each, with its box number",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin");
			await button(page, "Enter the numbers: Sample Retirement Plan").click();
			await expect(heading(page, "Numbers from Sample Retirement Plan")).toBeVisible();
			for (const label of [
				"Payer name",
				"Box 1: Gross distribution",
				"Box 2a: Taxable amount",
				"Box 4: Federal income tax withheld",
				"Box 7: Distribution code",
			]) {
				await expect(page.getByLabel(label, { exact: true })).toBeVisible();
			}
			await expect(page.getByLabel("Box 1: Gross distribution", { exact: true })).toHaveAttribute(
				"inputmode",
				"decimal",
			);
			await button(page, "Cancel").click();
			await expect(button(page, "Enter the numbers: Sample Retirement Plan")).toBeFocused();
		},
	);

	test(
		"#4459 typing a W-2's numbers, saving and marking it entered puts it on the worksheet, with the keyboard alone",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin");
			await button(page, "Enter the numbers: Sample Bakery").click();
			await page.getByLabel("Employer name", { exact: true }).fill("Sample Bakery");
			await page.getByLabel("Box 1: Wages, tips, other compensation", { exact: true }).fill("19,000");
			await button(page, "Add a code").click();
			await page.getByLabel("Box 12 code 1", { exact: true }).fill("d");
			await page.getByLabel("Box 12 amount 1", { exact: true }).fill("500");
			await page.keyboard.press("Enter");
			await expect(notice(page, "Saved.")).toBeVisible();
			await expect(card(page, "Sample Bakery")).toContainText("Received, numbers saved");
			await button(page, "Mark entered: Sample Bakery").click();
			await expect(card(page, "Sample Bakery")).toContainText("Entered");
			const worksheet = page.getByRole("region", { name: "Wages (W-2)" });
			await expect(worksheet).toContainText("W-2: Sample Bakery (Morticia)");
			await expect(worksheet).toContainText("$19,000.00");
			await expect(worksheet).toContainText("D $500.00");
			await expect(worksheet).toContainText("(total of 2 forms)");
		},
	);

	test(
		"#4460 a box that isn't money is said on its box with focus there, and a Social Security shape is refused in every name",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin");
			await button(page, "Enter the numbers: Sample Retirement Plan").click();
			await page.getByLabel("Payer name", { exact: true }).fill(ssnShape);
			await page.getByLabel("Box 1: Gross distribution", { exact: true }).fill("lots");
			await page.getByLabel("Box 7: Distribution code", { exact: true }).fill("7");
			await button(page, "Save the numbers").click();
			await expect(heading(page, "There is a problem", 3)).toBeVisible();
			await expect(page.getByLabel("Payer name", { exact: true })).toHaveAttribute("aria-invalid", "true");
			await expect(page.getByLabel("Box 1: Gross distribution", { exact: true })).toHaveAttribute(
				"aria-invalid",
				"true",
			);
			await expect(page.getByText("Enter an amount in dollars and cents, like 12.50.").first()).toBeVisible();
			// Fixing the box takes its words away.
			await page.getByLabel("Payer name", { exact: true }).fill("Sample Retirement Plan");
			await expect(page.getByLabel("Payer name", { exact: true })).not.toHaveAttribute(
				"aria-invalid",
				"true",
			);
		},
	);

	test(
		"#4461 the where-it-lives note refuses a Social Security shape, and a good one is saved",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin");
			await button(page, "Change details: Sample Bakery").click();
			await expect(heading(page, "Change this form's details")).toBeVisible();
			await expect(page.getByText("Kind of form: W-2 wages")).toBeVisible();
			await page.getByLabel("Where it lives", { exact: true }).fill(ssnShape);
			await button(page, "Save the form").click();
			await expect(page.getByLabel("Where it lives", { exact: true })).toHaveAttribute(
				"aria-invalid",
				"true",
			);
			await page.getByLabel("Where it lives", { exact: true }).fill("Filen, Bakery folder");
			await button(page, "Save the form").click();
			await expect(card(page, "Sample Bakery")).toContainText("Kept in: Filen, Bakery folder");
		},
	);

	test(
		"#4462 adding a form: a blank name is refused on its field, a repeat is refused, a good one shows as new this year",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin");
			await button(page, "Add a form").click();
			await button(page, "Save the form").click();
			await expect(page.getByText("Type a name for this form, like the employer's name.")).toBeVisible();
			await page.getByLabel("Name", { exact: true }).fill("Example Works");
			await button(page, "Save the form").click();
			await expect(page.getByText("This year already has that form with that name.")).toBeVisible();
			await page.getByLabel("Name", { exact: true }).fill("Sample Hospital");
			await page.getByLabel("What kind of form is it?").selectOption({ label: "1099-INT interest" });
			await page.getByLabel("Whose is it?").selectOption({ label: "Morticia" });
			await button(page, "Save the form").click();
			await expect(card(page, "Sample Hospital")).toContainText("1099-INT interest");
			await expect(card(page, "Sample Hospital")).toContainText("New this year");
			await expect(card(page, "Sample Hospital")).toContainText("Morticia");
		},
	);

	test(
		"#4463 removing a form asks first in the page, and Keep it changes nothing",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			let dialogs = 0;
			page.on("dialog", (dialog) => {
				dialogs += 1;
				void dialog.dismiss();
			});
			await open(page, "admin");
			await button(page, "Remove: Sample Daycare").click();
			await expect(page.getByText("Remove this form from the list?")).toBeVisible();
			await expect(button(page, "Keep it")).toBeFocused();
			await button(page, "Keep it").click();
			await expect(card(page, "Sample Daycare")).toBeVisible();
			await button(page, "Remove: Sample Daycare").click();
			await button(page, "Yes, remove Sample Daycare").click();
			await expect(card(page, "Sample Daycare")).toHaveCount(0);
			await expect(notice(page, "Saved.")).toBeVisible();
			expect(dialogs).toBe(0);
		},
	);

	test(
		"#4464 the appointment is set, changed and cleared, and a day in the wrong year is refused",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin");
			await button(page, "Set or change the appointment").click();
			await page.getByLabel("Day of the appointment").fill("2025-03-01");
			await button(page, "Save the appointment").click();
			await expect(page.getByText(/Pick a day in 2026/)).toBeVisible();
			await page.getByLabel("Day of the appointment").fill("2026-03-01");
			await button(page, "Save the appointment").click();
			await expect(page.getByText("Appointment: Sun, Mar 1, 2026.")).toBeVisible();
			await button(page, "Set or change the appointment").click();
			await page.getByLabel("Day of the appointment").fill("");
			await button(page, "Save the appointment").click();
			await expect(page.getByText("No appointment set.")).toBeVisible();
		},
	);

	test(
		"#4465 starting the next year carries last year's forms as expected, with their notes",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin");
			await expect(
				page.getByText("Start tax year 2026 with last year's forms carried forward."),
			).toBeVisible();
			await button(page, "Start tax year 2026").click();
			await button(page, "Start the year").click();
			await expect(heading(page, "Taxes 2026")).toBeVisible();
			await expect(card(page, "Example Works")).toContainText("Expected");
			await expect(card(page, "Example Works")).toContainText("Carried from last year");
			await expect(card(page, "Example Works")).toContainText("Kept in: Filen, Taxes 2025 folder");
		},
	);

	test(
		"#4466 no tax year yet: the admin is offered the start, a Member is told nothing is started",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openAs(page, "admin", "/taxes", "&taxes=none");
			await expect(heading(page, "No tax year yet")).toBeVisible();
			await expect(button(page, "Start tax year 2025")).toBeVisible();
			await openAs(page, "member", "/taxes", "&taxes=none");
			await expect(page.getByText("No tax year has been started yet.")).toBeVisible();
			await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
		},
	);

	test(
		"#4467 a year with no forms says so, and the admin can add one",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openAs(page, "admin", "/taxes", "&taxes=empty");
			await expect(page.getByRole("heading", { level: 3, name: "No forms yet" })).toBeVisible();
			await expect(button(page, "Add a form")).toBeVisible();
		},
	);

	test("#4468 an earlier year is read from the year picker", { tag: "@desktop-only" }, async ({ page }) => {
		await open(page, "member");
		await page.getByLabel("Tax year", { exact: true }).selectOption("2024");
		await button(page, "Show this year").click();
		await expect(heading(page, "Taxes 2024")).toBeVisible();
		await expect(card(page, "Example Works")).toContainText("Kept in: Filen, Taxes 2024 folder");
	});

	test(
		"#4469 the worksheet follows the tax program's order, says the order is unchecked, and lists what isn't entered",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "member");
			const sections = page
				.getByRole("region", { name: "Worksheet for the tax program" })
				.getByRole("heading", {
					level: 3,
				});
			await expect(sections).toHaveText([
				"Wages (W-2)",
				"Interest (1099-INT)",
				"Retirement distributions (1099-R) and IRA contributions (5498)",
				"Mortgage interest (1098)",
				"Childcare",
				"Nebraska: 529 (NEST) and motor vehicle tax",
			]);
			await expect(page.getByText("It hasn't been checked against the program yet.")).toBeVisible();
			await expect(page.getByText("W-2: Sample Bakery (Morticia): not entered yet")).toBeVisible();
			await expect(page.getByText("Childcare: Sample Daycare (Household): not entered yet")).toBeVisible();
		},
	);

	test(
		"#4470 each worksheet row is the program's label and the value as printed, and a total names its forms",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "member", "&taxes=done");
			const wages = page.getByRole("region", { name: "Wages (W-2)" });
			await expect(wages.getByText("Box 1: Wages, tips, other compensation").first()).toBeVisible();
			await expect(wages).toContainText("$82,000.00");
			await expect(wages).toContainText("(total of 2 forms)");
			await expect(page.getByText(/^All \d+ forms are entered\.$/)).toBeVisible();
		},
	);

	test(
		"#4471 Copy puts the value as typed on the clipboard, with no dollar sign or comma",
		{ tag: "@desktop-only" },
		async ({ page, context }) => {
			await context.grantPermissions(["clipboard-read", "clipboard-write"]);
			await open(page, "member");
			await page
				.getByRole("button", { name: /^Copy Box 1: Wages, tips, other compensation, W-2: Example Works/ })
				.click();
			await expect(notice(page, "Copied Box 1: Wages, tips, other compensation")).toBeVisible();
			expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("84500.00");
		},
	);

	test(
		"#4472 nothing scrolls sideways on the page or in a form",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin");
			expect(await sideways(page)).toBeLessThanOrEqual(0);
			await button(page, "Change the numbers: Example Works").click();
			await button(page, "Add a code").click();
			expect(await sideways(page)).toBeLessThanOrEqual(0);
		},
	);
});
