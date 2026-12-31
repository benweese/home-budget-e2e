import { expect, test, type Locator, type Page } from "@playwright/test";
import { addTransaction, openLedger } from "./support/ledger";
import { openMenu, menuLink, openAdminPage, openPage } from "./support/menu";
import { openAs, type Who } from "./support/people";

// The debt management plan and the debts' tags on the Debts page (home-budget's Debts page, the `plan` household): the plan section with
// what it pays and when it ends, the debts in it, the debts outside it, the plan's set-up, change and end flow, the plan's checkbox on a
// debt's form, and a debt's Ledger tag. The demo keeps writes in memory, so a page load starts over. `?debts=plan` is the household with
// the plan (an agency "Example Credit Counseling", three enrolled debts); `?debts=list` is the one without. Numbers #4418 and up.
// The `@bank-and-pulls` tests (#5610 and up) are the plan's two pulls from checking and the agency's dates.
// Fictional lenders and amounts only.

const heading = (page: Page, name: string, level = 2) =>
	page.getByRole("heading", { level, name, exact: true });
/** A debt's card in the list of what is owed. */
const card = (page: Page, name: string): Locator =>
	page
		.getByRole("region", { name: /^(What you owe|Paid off)$/ })
		.getByRole("listitem")
		.filter({ has: page.getByRole("heading", { level: 3, name, exact: true }) });
/** The plan's section (a region named by its heading). */
const planSection = (page: Page): Locator => page.getByRole("region", { name: "Debt management plan" });
// A test id on purpose: the sentence is a plain paragraph with no role or label, and its words change with the plan.
const planHeadline = (page: Page): Locator => page.getByTestId("debts-plan-headline");

const PLAN = "Example Credit Counseling";
const ENROLLED = ["Sample Medical Card", "Sample Store Card", "Sample Personal Loan"] as const;

async function open(page: Page, who: Who, query = "&debts=plan"): Promise<void> {
	await openAs(page, who, "/debts", query);
	await expect(heading(page, "Debts", 1)).toBeVisible();
	await expect(heading(page, "What you owe")).toBeVisible();
}

/** How far the page scrolls sideways (0 when it does not). */
async function sideways(page: Page): Promise<number> {
	return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

/** The plan form's first bill select, under the words the app had before its two pulls and the words it has now. */
const planBill = (page: Page): Locator =>
	page.getByLabel(/^(Bill that pays the plan|First pull from checking)$/);
const addButton = (page: Page) => page.getByRole("button", { name: "Add a debt", exact: true });
const endButton = (page: Page) => page.getByRole("button", { name: "End plan", exact: true });

test.describe("the debt management plan on the Debts page", () => {
	for (const who of ["admin", "member"] as const) {
		test(`#4418 the ${who} reads the plan: what it is, its monthly payment and when the household is debt free`, async ({
			page,
		}) => {
			await open(page, who);
			const plan = planSection(page);
			await expect(heading(page, "Debt management plan")).toBeVisible();
			for (const term of [
				"Plan",
				// The second is the app's wording since the plan got its two pulls from checking.
				/^(One monthly payment|To the debts each month)$/,
				"Bill",
				"Debt free by",
				"Time left",
				"Interest inside the plan",
			]) {
				await expect(plan.getByText(term, { exact: true })).toBeVisible();
			}
			await expect(plan).toContainText(PLAN);
			await expect(planHeadline(page)).toContainText(/^The plan is paid off in .+ months?, by /);
		});

		test(`#4419 the ${who} sees each debt in the plan, with its rate, monthly amount and payoff day`, async ({
			page,
		}) => {
			await open(page, who);
			const group = page.getByRole("group", { name: "Debts in the plan" });
			await expect(heading(page, "Debts in the plan", 3)).toBeVisible();
			for (const name of ENROLLED) {
				const item = group.getByRole("listitem").filter({ has: heading(page, name, 4) });
				await expect(heading(page, name, 4)).toBeVisible();
				for (const term of ["Rate in the plan", "Monthly amount", "Paid off"]) {
					await expect(item.getByText(term, { exact: true })).toBeVisible();
				}
			}
			await expect(
				planSection(page).getByText(
					"Debts outside the plan are listed separately and still get the extra money.",
				),
			).toBeVisible();
		});

		test(`#4420 the ${who} still sees the debts outside the plan, unchanged, and the plan's debts say they are in it`, async ({
			page,
		}) => {
			await open(page, who);
			for (const [name, kind] of [
				["Example Card", "Credit card"],
				["Sample Auto Loan", "Loan with an end day"],
				["Uncle Fester", "Owed to a person"],
			] as const) {
				await expect(card(page, name)).toBeVisible();
				await expect(card(page, name)).toContainText(kind);
				await expect(card(page, name)).not.toContainText(`In the ${PLAN} plan`);
			}
			await expect(card(page, "Example Card")).toContainText("23.99% a year");
			await expect(card(page, "Uncle Fester")).toContainText("the family loan");
			await expect(card(page, "Sample Appliance Plan")).toBeVisible();
			for (const name of ENROLLED) {
				await expect(card(page, name)).toContainText(`In the ${PLAN} plan`);
				await expect(card(page, name).getByText("Monthly amount in the plan")).toBeVisible();
				await expect(card(page, name).getByText("Rate in the plan")).toBeVisible();
			}
		});
	}

	test("#4421 a Member has no button to set up, change or end the plan, and none to add or change a debt", async ({
		page,
	}) => {
		await open(page, "member");
		await expect(planSection(page).getByRole("button")).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Change plan", exact: true })).toHaveCount(0);
		await expect(endButton(page)).toHaveCount(0);
		await expect(addButton(page)).toHaveCount(0);
		await expect(page.getByRole("button", { name: /^(Change|Mark paid off)/ })).toHaveCount(0);
		await open(page, "member", "&debts=list");
		await expect(page.getByRole("button", { name: "Set up a debt management plan" })).toHaveCount(0);
	});

	test("#4422 a household with no plan has only an offer to set one up (a Member sees none), and no plan words", async ({
		page,
	}) => {
		await open(page, "admin", "&debts=list");
		// The section is only an offer: no payment, no debts in it, no date.
		await expect(
			planSection(page).getByRole("button", { name: "Set up a debt management plan" }),
		).toBeVisible();
		await expect(planSection(page).getByRole("term")).toHaveCount(0);
		await expect(page.getByRole("group", { name: "Debts in the plan" })).toHaveCount(0);
		await expect(planHeadline(page)).toHaveCount(0);
	});

	test("#4423 the admin sets up a plan: the form, a name that is needed, and the plan on the page after", async ({
		page,
	}) => {
		await open(page, "admin", "&debts=list");
		await page.getByRole("button", { name: "Set up a debt management plan" }).click();
		await expect(heading(page, "Set up a debt management plan")).toBeVisible();
		const name = page.getByRole("textbox", { name: "Plan name" });
		await expect(name).toBeVisible();
		await expect(planBill(page).getByRole("option", { name: "None" })).toHaveCount(1);
		await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
		await page.getByRole("button", { name: "Save the plan" }).click();
		await expect(page.getByText("Type a name for this plan.")).toBeVisible();
		await expect(name).toBeFocused();
		await expect(name).toHaveAttribute("aria-invalid", "true");
		await name.fill("Sample Counseling Group");
		await page.getByRole("button", { name: "Save the plan" }).click();
		await expect(heading(page, "Debt management plan")).toBeVisible();
		await expect(planSection(page)).toContainText("Sample Counseling Group");
		await expect(page.getByRole("button", { name: "Set up a debt management plan" })).toHaveCount(0);
	});

	test("#4424 Cancel on the set-up form goes back to the offer to set one up", async ({ page }) => {
		await open(page, "admin", "&debts=list");
		await page.getByRole("button", { name: "Set up a debt management plan" }).click();
		await page.getByRole("button", { name: "Cancel" }).click();
		await expect(heading(page, "Set up a debt management plan")).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Set up a debt management plan" })).toBeVisible();
	});

	test("#4425 the admin changes the plan: the form starts from its name, and the new name is on the page", async ({
		page,
	}) => {
		await open(page, "admin");
		await page.getByRole("button", { name: "Change plan", exact: true }).click();
		await expect(heading(page, "Change the plan")).toBeVisible();
		const name = page.getByRole("textbox", { name: "Plan name" });
		await expect(name).toHaveValue(PLAN);
		await expect(planBill(page).getByRole("option", { name: "None" })).toHaveCount(1);
		await name.fill("");
		await page.getByRole("button", { name: "Save the changes" }).click();
		await expect(page.getByText("Type a name for this plan.")).toBeVisible();
		await name.fill("Renamed Counseling Group");
		await page.getByRole("button", { name: "Save the changes" }).click();
		await expect(planSection(page)).toContainText("Renamed Counseling Group");
		await expect(card(page, "Sample Store Card")).toContainText("In the Renamed Counseling Group plan");
	});

	test("#4485 the plan's rollover order is a labelled choice, smallest balance first until the admin picks another, and both people read it", async ({
		page,
	}) => {
		await open(page, "admin");
		await expect(
			planSection(page).getByText("Where a paid-off debt's payment goes", { exact: true }),
		).toBeVisible();
		await expect(planSection(page)).toContainText("Smallest balance first");
		await page.getByRole("button", { name: "Change plan", exact: true }).click();
		const order = page.getByLabel("Where a paid-off debt's payment goes");
		await expect(order).toHaveValue("smallest_balance");
		await expect(order.getByRole("option")).toHaveText(["Smallest balance first", "Highest rate first"]);
		await order.selectOption("highest_rate");
		await page.getByRole("button", { name: "Save the changes" }).click();
		await expect(planSection(page)).toContainText("Highest rate first");
		await page.getByRole("button", { name: "Change plan", exact: true }).click();
		await expect(page.getByLabel("Where a paid-off debt's payment goes")).toHaveValue("highest_rate");
	});

	test("#4486 a Member reads the rollover order and has no way to change it", async ({ page }) => {
		await open(page, "member");
		await expect(planSection(page)).toContainText("Smallest balance first");
		await expect(page.getByRole("button", { name: "Change plan", exact: true })).toHaveCount(0);
	});

	test("#4426 the debt form has the plan's checkbox only while a plan is active", async ({ page }) => {
		await open(page, "admin", "&debts=list");
		await addButton(page).click();
		await expect(page.getByRole("checkbox", { name: `In the ${PLAN} plan` })).toHaveCount(0);
		await open(page, "admin");
		await addButton(page).click();
		await expect(page.getByRole("checkbox", { name: `In the ${PLAN} plan` })).toBeVisible();
	});

	test("#4427 ticking the plan's box relabels the rate and amount, hides the bill link and limits the kind", async ({
		page,
	}) => {
		await open(page, "admin");
		await addButton(page).click();
		await expect(page.getByLabel("Yearly rate (%)")).toBeVisible();
		await expect(page.getByLabel("Payment each month")).toBeVisible();
		await expect(page.getByLabel("Payment on the Recurring items list")).toBeVisible();
		await page.getByRole("checkbox", { name: `In the ${PLAN} plan` }).check();
		await expect(page.getByLabel("Rate in the plan (%)")).toBeVisible();
		await expect(page.getByLabel("Monthly amount in the plan")).toBeVisible();
		await expect(page.getByLabel("Yearly rate (%)")).toHaveCount(0);
		await expect(page.getByLabel("Payment each month")).toHaveCount(0);
		await expect(page.getByLabel("Payment on the Recurring items list")).toHaveCount(0);
		const kinds = page.getByLabel("What kind of debt is it?").getByRole("option");
		await expect(kinds).toHaveCount(2);
		await expect(kinds.filter({ hasText: /^Credit card$/ })).toHaveCount(1);
		await expect(kinds.filter({ hasText: /^Loan with an end day$/ })).toHaveCount(1);
	});

	test("#4428 the admin adds a card to the plan at a rate of 0, and it is in the plan with no interest", async ({
		page,
	}) => {
		await open(page, "admin");
		await addButton(page).click();
		await page.getByLabel("Name", { exact: true }).fill("Test Plan Card");
		await page.getByLabel("What is owed now").fill("800");
		await page.getByRole("checkbox", { name: `In the ${PLAN} plan` }).check();
		await page.getByLabel("Rate in the plan (%)").fill("0");
		await page.getByLabel("Monthly amount in the plan").fill("40");
		await page.getByRole("button", { name: "Save the debt" }).click();
		await expect(page.getByText("Saved.")).toBeVisible();
		await expect(card(page, "Test Plan Card")).toContainText(`In the ${PLAN} plan`);
		await expect(card(page, "Test Plan Card")).toContainText("No interest");
		await expect(heading(page, "Test Plan Card", 4)).toBeVisible();
	});

	test("#4429 End plan waits until every debt in it is paid off, then asks first, and the plan is gone after", async ({
		page,
	}) => {
		await open(page, "admin");
		const end = endButton(page);
		await expect(end).toHaveAttribute("aria-disabled", "true");
		await expect(page.getByText("To end the plan, mark every debt in it paid off first.")).toBeVisible();
		for (const name of ENROLLED) {
			await page.getByRole("button", { name: `Mark paid off: ${name}` }).click();
			await page.getByRole("button", { name: `Yes, mark ${name} paid off` }).click();
			await expect(page.getByText("Marked paid off.")).toBeVisible();
		}
		await expect(end).not.toHaveAttribute("aria-disabled", "true");
		await expect(page.getByText("To end the plan, mark every debt in it paid off first.")).toHaveCount(0);
		await end.click();
		const ask = page.getByRole("group", { name: "End this plan?" });
		await expect(ask).toBeVisible();
		await expect(ask.getByRole("button", { name: "Keep the plan" })).toBeVisible();
		await ask.getByRole("button", { name: "Keep the plan" }).click();
		await expect(page.getByRole("group", { name: "End this plan?" })).toHaveCount(0);
		await expect(heading(page, "Debt management plan")).toBeVisible();
		await end.click();
		await page.getByRole("button", { name: `Yes, end the ${PLAN} plan` }).click();
		await expect(page.getByRole("button", { name: "Set up a debt management plan" })).toBeVisible();
		await expect(planSection(page).getByRole("term")).toHaveCount(0);
		await expect(page.getByRole("group", { name: "Debts in the plan" })).toHaveCount(0);
		await expect(planHeadline(page)).toHaveCount(0);
	});

	for (const width of [402, 320]) {
		test(`#4430 at ${String(width)}px the plan, its form and the debt form never scroll sideways`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 800 });
			await open(page, "admin");
			expect(await sideways(page), "plan").toBeLessThanOrEqual(0);
			await page.getByRole("button", { name: "Change plan", exact: true }).click();
			await page
				.getByRole("textbox", { name: "Plan name" })
				.fill("A very long name for a plan that should wrap rather than push the page sideways");
			expect(await sideways(page), "plan form").toBeLessThanOrEqual(0);
			await page.getByRole("button", { name: "Cancel" }).click();
			await addButton(page).click();
			await page.getByRole("checkbox", { name: `In the ${PLAN} plan` }).check();
			expect(await sideways(page), "debt form").toBeLessThanOrEqual(0);
		});
	}
});

/** A debt in the plan section, by name. */
const enrolled = (page: Page, name: string): Locator =>
	page
		.getByRole("group", { name: "Debts in the plan" })
		.getByRole("listitem")
		.filter({ has: heading(page, name, 4) });
const changePlan = (page: Page) => page.getByRole("button", { name: "Change plan", exact: true });
const savePlan = (page: Page) => page.getByRole("button", { name: "Save the changes" });
const firstPull = (page: Page) => page.getByLabel("First pull from checking", { exact: true });
const secondPull = (page: Page) => page.getByLabel("Second pull from checking", { exact: true });
const MANAGED = "A debt management agency handles this one";

test.describe("the agency's money and dates", { tag: "@bank-and-pulls" }, () => {
	test("#5610 with no plan, ticking the agency box asks for a plan name, and Save sets up the plan and the debt", async ({
		page,
	}) => {
		await open(page, "admin", "&debts=list");
		await addButton(page).click();
		const box = page.getByRole("checkbox", { name: MANAGED });
		const planName = page.getByRole("textbox", { name: "Name of the agency or plan" });
		await expect(planName).toHaveCount(0);
		await page.getByLabel("Name", { exact: true }).fill("Test Agency Card");
		await page.getByLabel("What is owed now").fill("900");
		await box.check();
		await page.getByLabel("Rate in the plan (%)").fill("6");
		await page.getByLabel("Monthly amount in the plan").fill("45");
		await page.getByRole("button", { name: "Save the debt" }).click();
		await expect(planName).toBeFocused();
		await expect(planName).toHaveAttribute("aria-invalid", "true");
		await expect(card(page, "Test Agency Card")).toHaveCount(0);
		await planName.fill(PLAN);
		await page.getByRole("button", { name: "Save the debt" }).click();
		await expect(page.getByText("Saved.")).toBeVisible();
		await expect(card(page, "Test Agency Card")).toContainText(`In the ${PLAN} plan`);
		await expect(planSection(page)).toContainText(PLAN);
		await expect(enrolled(page, "Test Agency Card")).toContainText("6% a year");
		await expect(page.getByRole("button", { name: "Set up a debt management plan" })).toHaveCount(0);
	});

	test("#5611 the plan adds its two pulls from checking: each needs an amount and a day, and they become bills", async ({
		page,
	}) => {
		await open(page, "admin");
		await changePlan(page).click();
		await firstPull(page).selectOption({ label: "Add it for me" });
		const amount = page.getByLabel("Amount of the first pull", { exact: true });
		const day = page.getByLabel("Day of the month of the first pull", { exact: true });
		await day.fill("32");
		await savePlan(page).click();
		await expect(amount).toBeFocused();
		await expect(amount).toHaveAttribute("aria-invalid", "true");
		await expect(day).toHaveAttribute("aria-invalid", "true");
		await amount.fill("200");
		await day.fill("5");
		await secondPull(page).selectOption({ label: "Add it for me" });
		await page.getByLabel("Amount of the second pull", { exact: true }).fill("165");
		await page.getByLabel("Day of the month of the second pull", { exact: true }).fill("20");
		await savePlan(page).click();
		const plan = planSection(page);
		await expect(plan.getByText("Taken from checking", { exact: true })).toBeVisible();
		await expect(plan).toContainText(/−.*\$200\.00.*, on the 5th of every month/);
		await expect(plan).toContainText(/−.*\$165\.00.*, on the 20th of every month/);
		await expect(plan).toContainText("Two bills on the Recurring items list");
		// The same demo session: the two bills are on the Recurring items page, named after the plan.
		await openAdminPage(page, "Recurring");
		await expect(page.getByRole("heading", { level: 1, name: "Recurring items" })).toBeVisible();
		// A phone shows cards and a wide screen tables, so each bill is found by its Edit button. Dec 5 and 20 are weekends,
		// so they move to the Monday after.
		for (const day of ["Mon, Dec 7", "Mon, Dec 21"]) {
			await expect(page.getByRole("button", { name: `Edit ${PLAN}, ${day}`, exact: true })).toBeVisible();
		}
	});

	test("#5612 a pull can be a bill already on the list, never the same one twice, and None takes it off", async ({
		page,
	}) => {
		const electric = "Electric (Fester's light bulbs)";
		await open(page, "admin");
		await changePlan(page).click();
		await firstPull(page).selectOption({ label: electric });
		await expect(
			page.getByText("To change the amount or the day, change it on the Recurring items page."),
		).toBeVisible();
		await secondPull(page).selectOption({ label: electric });
		await savePlan(page).click();
		await expect(secondPull(page)).toBeFocused();
		await expect(secondPull(page)).toHaveAttribute("aria-invalid", "true");
		await secondPull(page).selectOption({ label: "None" });
		await savePlan(page).click();
		const plan = planSection(page);
		await expect(plan).toContainText(/−.*\$213\.50.*, on the 20th of every month/);
		await expect(plan).toContainText("One bill on the Recurring items list");
		// The plan's bill is the plan's: a debt's payment link does not offer it.
		await addButton(page).click();
		const link = page.getByLabel("Payment on the Recurring items list");
		await expect(link.getByRole("option", { name: "Crypt insurance" })).toHaveCount(1);
		await expect(link.getByRole("option", { name: electric })).toHaveCount(0);
		await page.getByRole("button", { name: "Cancel" }).click();
		await changePlan(page).click();
		await firstPull(page).selectOption({ label: "None" });
		await savePlan(page).click();
		await expect(plan.getByText("Taken from checking", { exact: true })).toHaveCount(0);
		await expect(plan).toContainText("No bill is linked to this plan yet.");
	});

	test("#5613 a debt in the plan takes the agency's payment day and payoff date, and one outside has no box for them", async ({
		page,
	}) => {
		await open(page, "admin");
		const day = page.getByLabel("Day of the month the agency pays it (optional)");
		const payoff = page.getByLabel("Agency's estimated payoff date (optional)");
		await page.getByRole("button", { name: "Change Example Card", exact: true }).click();
		await expect(page.getByRole("checkbox", { name: `In the ${PLAN} plan` })).toBeVisible();
		await expect(day).toHaveCount(0);
		await expect(payoff).toHaveCount(0);
		await page.getByRole("button", { name: "Cancel" }).click();
		await page.getByRole("button", { name: "Change Sample Store Card", exact: true }).click();
		await day.fill("32");
		await page.getByRole("button", { name: "Save the changes" }).click();
		await expect(day).toBeFocused();
		await expect(day).toHaveAttribute("aria-invalid", "true");
		await day.fill("12");
		await payoff.fill("2029-03-05");
		await page.getByRole("button", { name: "Save the changes" }).click();
		await expect(card(page, "Sample Store Card")).toContainText(
			"The agency pays this on the 12th of each month. Its estimated payoff date is Mar 5, 2029.",
		);
		const line = enrolled(page, "Sample Store Card");
		await expect(line.getByText("Agency pays it", { exact: true })).toBeVisible();
		await expect(line).toContainText("The 12th of each month");
		await expect(line.getByText("Agency's estimated payoff", { exact: true })).toBeVisible();
		await expect(line).toContainText("Mar 5, 2029");
		await expect(enrolled(page, "Sample Medical Card")).not.toContainText("Agency pays it");
	});

	test("#5614 at 320px the plan's pulls and the debt form's agency boxes never scroll sideways", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 320, height: 800 });
		await open(page, "admin");
		await changePlan(page).click();
		await firstPull(page).selectOption({ label: "Add it for me" });
		await secondPull(page).selectOption({ label: "Electric (Fester's light bulbs)" });
		await savePlan(page).click();
		await expect(page.getByLabel("Amount of the first pull", { exact: true })).toBeFocused();
		expect(await sideways(page), "plan form").toBeLessThanOrEqual(0);
		await page.getByRole("button", { name: "Cancel" }).click();
		await page.getByRole("button", { name: "Change Sample Store Card", exact: true }).click();
		await expect(page.getByLabel("Last 4 digits at the bank (optional)")).toBeVisible();
		await expect(page.getByLabel("Day of the month the agency pays it (optional)")).toBeVisible();
		expect(await sideways(page), "debt form").toBeLessThanOrEqual(0);
	});
});

test.describe("a debt's tag", () => {
	for (const who of ["admin", "member"] as const) {
		test(`#4431 the ${who} sees a tagged debt's tag, and that its balance counts the Ledger lines`, async ({
			page,
		}) => {
			await open(page, who);
			const store = card(page, "Sample Store Card");
			await expect(store).toContainText("Tag: #storecard");
			await expect(store).toContainText(/Balance as of .* plus tagged Ledger lines/);
			await expect(store).toContainText(
				"A Ledger note with this tag lowers the balance when money goes out. Money coming in is ignored, because the accounts in the plan are closed.",
			);
			await expect(card(page, "Example Card")).not.toContainText("Tag:");
		});
	}

	test("#4432 the add form has an optional tag with its hint, for a card and a loan", async ({ page }) => {
		await open(page, "admin");
		await addButton(page).click();
		const tag = page.getByRole("textbox", { name: "Tag (optional)" });
		await expect(tag).toBeVisible();
		await expect(
			page.getByText(
				"A word to type after # in a Ledger note, like examplecard. A note with it lowers this balance when money goes out and raises it when money comes in.",
			),
		).toBeVisible();
		await page.getByLabel("What kind of debt is it?").selectOption({ label: "Loan with an end day" });
		await expect(tag).toBeVisible();
	});

	test("#4433 a tag that is an envelope's word is refused under the Tag field, and nothing is added", async ({
		page,
	}) => {
		await open(page, "admin");
		await addButton(page).click();
		await page.getByLabel("Name", { exact: true }).fill("Test Tag Card");
		await page.getByLabel("What is owed now").fill("500");
		await page.getByLabel("Yearly rate (%)").fill("12");
		await page.getByLabel("Payment each month").fill("25");
		const tag = page.getByRole("textbox", { name: "Tag (optional)" });
		await tag.fill("groceries");
		await page.getByRole("button", { name: "Save the debt" }).click();
		await expect(
			page.getByText("#groceries is already an envelope's tag, and that meaning stays. Pick another word."),
		).toBeVisible();
		await expect(tag).toHaveAttribute("aria-invalid", "true");
		await expect(tag).toBeFocused();
		await page.getByRole("button", { name: "Cancel" }).click();
		await expect(card(page, "Test Tag Card")).toHaveCount(0);
	});

	test("#4434 the family loan takes a tag, and a Ledger line with it lowers what is owed", async ({
		page,
	}) => {
		await open(page, "admin", "&debts=list");
		await page.getByRole("button", { name: "Change Uncle Fester", exact: true }).click();
		await page.getByRole("textbox", { name: "Tag (optional)" }).fill("fester-loan");
		await page.getByRole("button", { name: "Save the changes" }).click();
		await expect(card(page, "Uncle Fester")).toContainText("#fester-loan");
		await expect(card(page, "Uncle Fester")).toContainText("the family loan");
		const nav = await openMenu(page);
		await menuLink(nav, "The Lynx Ledger").click();
		await addTransaction(page, { amount: "100", note: "Sample payment #fester-loan" });
		await openPage(page, "Debts", "Goals");
		await expect(card(page, "Uncle Fester")).toContainText(/−.*\$12,900\.00/);
	});

	test("#4435 a Ledger line noted #storecard lowers that card's balance on the Debts page", async ({
		page,
	}) => {
		await openLedger(page, "admin", "&debts=plan");
		await addTransaction(page, { amount: "1700", note: "Sample payment #storecard:1200 #medicalcard" });
		await openPage(page, "Debts", "Goals");
		await expect(heading(page, "Debts", 1)).toBeVisible();
		await expect(card(page, "Sample Store Card")).toContainText(/−.*\$2,000\.00/);
		await expect(card(page, "Sample Medical Card")).toContainText(/−.*\$1,000\.00/);
	});
});
