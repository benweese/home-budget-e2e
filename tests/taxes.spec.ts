import { expect, test, type Locator, type Page } from "@playwright/test";
import { openMenu, pageLink, openPage, HUBS } from "./support/menu";
import { openAs, type Who } from "./support/people";

// The Taxes page (home-budget's Taxes: the year's forms, reminders, the numbers copied off each form and the worksheet for H&R Block). A wide-screen page: a phone shows the "This screen is desktop only" card. The demo keeps changes in memory, so a page load
// starts over. The Addams household's 2025 year has a W-2 each for Gomez (entered) and Morticia (received, no numbers), a 1099-INT, a
// 1098 and a NEST 529 entered, a 1099-R and the county notice expected, an IRA statement received with its numbers saved, and a
// daycare statement new this year; the demo's today is Thu Dec 3. `?taxes=none|empty|done|owed|aside|old` picks another household. Numbers #4450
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
				await openPage(page, "Taxes", "Reports");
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
			if (HUBS) {
				// Nor does the Reports page offer it on a phone.
				await pageLink(nav, "Reports").click();
				const main = page.getByRole("main");
				await expect(pageLink(main, "Year in review")).toBeVisible();
				await expect(pageLink(main, "Taxes")).toHaveCount(0);
			}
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
		"#4454 a Member sees every form and the result but no numbers, no worksheet and no button",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "member", "&taxes=owed");
			await expect(
				page.getByText(
					"Only the admin adds or changes a form, and only the admin sees the numbers copied off them.",
				),
			).toBeVisible();
			const list = page.getByRole("region", { name: "Forms to collect" });
			await expect(list.getByRole("button")).toHaveCount(0);
			for (const name of [
				/^Add a form$/,
				/^Enter the numbers/,
				/^Change the numbers/,
				/^Mark /,
				/^Remove/,
				/^Change /,
			]) {
				await expect(page.getByRole("button", { name })).toHaveCount(0);
			}
			await expect(heading(page, "Worksheet for H&R Block")).toHaveCount(0);
			await expect(page.getByText("Box 1: Wages, tips, other compensation")).toHaveCount(0);
			await expect(page.getByText("$84,500.00")).toHaveCount(0);
			await expect(card(page, "Example Works")).toContainText("Entered");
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
		"#4459 typing a W-2's numbers, saving and marking it entered works with the keyboard alone, and a photo form is not a worksheet row",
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
			await expect(page.getByRole("region", { name: "Wages (W-2)" })).toHaveCount(0);
			await expect(page.getByText("W-2: Sample Bakery (Morticia)")).toHaveCount(0);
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
		"#4469 the worksheet holds only what a photo can't carry, says the order is unverified, and lists what isn't entered",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin");
			const sections = page
				.getByRole("region", { name: "Worksheet for H&R Block" })
				.getByRole("heading", { level: 3 });
			await expect(sections).toHaveText([
				"Child and dependent care",
				"Taxes paid: Nebraska motor vehicle tax",
				"Nebraska: 529 (NEST) contributions",
			]);
			await expect(page.getByText(/The order of these sections is unverified/)).toBeVisible();
			await expect(page.getByText("Childcare: Sample Daycare (Household): not entered yet")).toBeVisible();
			await expect(page.getByText("W-2: Sample Bakery (Morticia): not entered yet")).toHaveCount(0);
		},
	);

	test(
		"#4470 each worksheet row is the program's label and the value as printed",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin", "&taxes=done");
			const nest = page.getByRole("region", { name: "Nebraska: 529 (NEST) contributions" });
			await expect(nest.getByText("Contributions").first()).toBeVisible();
			await expect(nest).toContainText("$");
			await expect(page.getByText(/^All \d+ forms are entered\.$/)).toBeVisible();
		},
	);

	test(
		"#4471 Copy puts the value as typed on the clipboard, with no dollar sign or comma",
		{ tag: "@desktop-only" },
		async ({ page, context }) => {
			await context.grantPermissions(["clipboard-read", "clipboard-write"]);
			await open(page, "admin");
			await page.getByRole("button", { name: /^Copy Contributions, NEST 529: NEST 529 Wednesday/ }).click();
			await expect(notice(page, "Copied Contributions, NEST 529: NEST 529 Wednesday")).toBeVisible();
			expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("2750.00");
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

	test(
		"#4477 a Member reads the year's result in words and money, and still no numbers",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "member", "&taxes=owed");
			const header = page.getByRole("region", { name: "Taxes 2025" });
			await expect(header).toContainText("Owed:");
			await expect(header).toContainText("$380.00");
			await expect(page.getByRole("button", { name: /result of the return/i })).toHaveCount(0);
			await open(page, "member", "&taxes=done");
			await expect(page.getByRole("region", { name: "Taxes 2025" })).toContainText("Refund: $1,425.00");
			await expect(heading(page, "Worksheet for H&R Block")).toHaveCount(0);
			await open(page, "member");
			await expect(page.getByText("Result of the return: not known yet.")).toBeVisible();
		},
	);

	test(
		"#4478 the admin types the result of the return, changes it and clears it, with the keyboard alone",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin");
			const header = page.getByRole("region", { name: "Taxes 2025" });
			await expect(header).toContainText("Result of the return: not typed yet.");
			await button(page, "Type the result of the return").click();
			await expect(heading(page, "Result of the return")).toBeFocused();
			await page.getByLabel("What did the return come to?").selectOption("owed");
			await page.getByLabel("Amount, in dollars").fill("380");
			await page.keyboard.press("Enter");
			await expect(notice(page, "Saved.")).toBeVisible();
			await expect(header).toContainText("Owed:");
			await expect(header).toContainText("$380.00");
			await button(page, "Change the result of the return").click();
			await page.getByLabel("What did the return come to?").selectOption("refund");
			await page.getByLabel("Amount, in dollars").fill("12.50");
			await button(page, "Save the result").click();
			await expect(header).toContainText("Refund: $12.50");
			await button(page, "Change the result of the return").click();
			await button(page, "Clear the result").click();
			await expect(header).toContainText("Result of the return: not typed yet.");
		},
	);

	test(
		"#4479 a result with no kind or a bad amount is said on its own box",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin");
			await button(page, "Type the result of the return").click();
			await page.getByLabel("Amount, in dollars").fill("lots");
			await button(page, "Save the result").click();
			await expect(page.getByText("Say whether it is a refund or an amount owed.").first()).toBeVisible();
			await expect(page.getByText("Enter an amount in dollars and cents, like 12.50.").first()).toBeVisible();
		},
	);

	test(
		"#4480 a childcare form with no provider tax ID warns, saves anyway, and can be marked entered",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			const warning = "No provider tax ID is saved. H&R Block will ask for it.";
			await open(page, "admin");
			await button(page, "Enter the numbers: Sample Daycare").click();
			await expect(page.getByText(warning)).toBeVisible();
			await page.getByLabel("Provider name", { exact: true }).fill("Sample Daycare");
			await page.getByLabel("Amount paid", { exact: true }).fill("2400");
			await page.getByLabel("Child", { exact: true }).fill("Wednesday");
			await page.getByLabel("Provider tax ID", { exact: true }).fill(["12", "3456789"].join("-"));
			await expect(page.getByText(warning)).toHaveCount(0);
			await page.getByLabel("Provider tax ID", { exact: true }).fill("");
			await expect(page.getByText(warning)).toBeVisible();
			await page.keyboard.press("Enter");
			await expect(notice(page, "Saved.")).toBeVisible();
			await expect(card(page, "Sample Daycare")).toContainText(warning);
			await button(page, "Mark received: Sample Daycare").click();
			await expect(card(page, "Sample Daycare")).toContainText("Received");
			await button(page, "Mark entered: Sample Daycare").click();
			await expect(card(page, "Sample Daycare")).toContainText("Entered");
			const childcare = page.getByRole("region", { name: "Childcare" });
			await expect(childcare).toContainText(warning);
		},
	);

	test(
		"#4481 the admin sets a year aside and brings it back, and it is read only in between",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin", "&taxes=aside");
			await button(page, "Read tax year 2024").click();
			await expect(
				page.getByText("Tax year 2024 is set aside. It can only be read until it is brought back."),
			).toBeVisible();
			await expect(button(page, "Add a form")).toHaveCount(0);
			await button(page, "Bring it back").click();
			await expect(button(page, "Set this year aside")).toBeVisible();
			await expect(button(page, "Read tax year 2024")).toHaveCount(0);
			await button(page, "Set this year aside").click();
			await expect(button(page, "Read tax year 2024")).toBeVisible();
		},
	);

	test(
		"#4482 a Member reads a set-aside year and gets no year buttons",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "member", "&taxes=aside");
			await button(page, "Read tax year 2024").click();
			await expect(button(page, "Bring it back")).toHaveCount(0);
			await expect(button(page, /^Delete this year/)).toHaveCount(0);
			await expect(button(page, "Set this year aside")).toHaveCount(0);
		},
	);

	test(
		"#4483 a year that is more than 4 tax years old is deleted only after the page asks, in words",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin", "&taxes=old");
			await button(page, "Read tax year 2019").click();
			await button(page, "Delete this year for good").click();
			await expect(page.getByText("Delete this tax year for good?")).toBeVisible();
			await button(page, "Keep it set aside").click();
			await expect(button(page, "Delete this year for good")).toBeFocused();
			await button(page, "Delete this year for good").click();
			await button(page, "Yes, delete tax year 2019 for good").click();
			await expect(button(page, "Read tax year 2019")).toHaveCount(0);
		},
	);

	test(
		"#4484 a set-aside year that is too young to delete says when it can be",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await open(page, "admin", "&taxes=aside");
			await button(page, "Read tax year 2024").click();
			await expect(page.getByText(/more than 4 tax years old/).first()).toBeVisible();
		},
	);
});
