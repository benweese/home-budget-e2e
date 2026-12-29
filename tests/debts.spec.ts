import { expect, test, type Locator, type Page } from "@playwright/test";
import { openPage } from "./support/menu";
import { openAs, type Who } from "./support/people";

// The Debts page (home-budget's Debts + payoff planner): the household's debts, the totals, the payoff plan with the extra money a
// month, the store-deal reminders, and the admin's add, change and Mark paid off (kept in memory in the demo, so a page load starts
// over). The Addams household's demo has a card, a car loan, a furniture deal that ends Jan 31, a payment plan, money owed to a
// relative and one paid-off debt; today is Thu Dec 3 (the demo's clock is fixed there; #0912 and #0916 rely on it for their amounts and day counts). `?debts=empty|promo|never|kinds` picks another household. Numbers #0910
// and up (the `@bank-and-pulls` one is #5332). Fictional lenders and amounts only.

const heading = (page: Page, name: string, level = 2) =>
	page.getByRole("heading", { level, name, exact: true });
/** A debt's card in the list (a store deal is also in the reminders above it, so the cards are picked by their own two lists). */
const card = (page: Page, name: string): Locator =>
	page
		.getByRole("region", { name: /^(What you owe|Paid off)$/ })
		.getByRole("listitem")
		.filter({ has: page.getByRole("heading", { level: 3, name, exact: true }) });
/** The plan's sentence (a plain paragraph, so it has no role; the screen reader is told it by a hidden status line when the extra field is left). */
// A test id on purpose: the sentence is a plain paragraph with no role or label, and its words change with the plan.
const headline = (page: Page): Locator => page.getByTestId("debts-headline");

async function open(page: Page, who: Who, query = ""): Promise<void> {
	await openAs(page, who, "/debts", query);
	await expect(heading(page, "Debts", 1)).toBeVisible();
	await expect(heading(page, "What you owe")).toBeVisible();
}

/** How far the page scrolls sideways (0 when it does not). */
async function sideways(page: Page): Promise<number> {
	return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

const addButton = (page: Page) => page.getByRole("button", { name: "Add a debt", exact: true });

test.describe("the Debts page", () => {
	for (const who of ["admin", "member"] as const) {
		test(`#0910 the page list has Debts, and it opens the page for the ${who}`, async ({ page }) => {
			await openAs(page, who, "/spend");
			await openPage(page, "Debts", "Goals");
			await expect(page).toHaveURL(/\/debts/);
			await expect(heading(page, "Debts", 1)).toBeVisible();
		});
	}

	for (const who of ["admin", "member"] as const) {
		test(`#0911 the ${who} reads the household's debts, each in its own card with its kind in words`, async ({
			page,
		}) => {
			await open(page, who);
			for (const [name, kind] of [
				["Example Card", "Credit card"],
				["Sample Auto Loan", "Loan with an end day"],
				["Sample Furniture Deal", "Store deal"],
				["Sample Roof Plan", "Payment plan"],
				["Uncle Fester", "Owed to a person"],
			] as const) {
				await expect(card(page, name)).toBeVisible();
				await expect(card(page, name)).toContainText(kind);
			}
			await expect(heading(page, "Paid off")).toBeVisible();
			await expect(card(page, "Sample Appliance Plan")).toBeVisible();
		});
	}

	test("#0912 what is owed is money out: the totals and a card's balance are red with a minus", async ({
		page,
	}) => {
		await open(page, "member");
		const totals = page.getByRole("region", { name: "Totals" });
		await expect(totals).toContainText("Owed in all");
		await expect(totals).toContainText(/−.*\$34,110\.00/);
		await expect(totals).toContainText("Payments each month");
		await expect(totals).toContainText(/−.*\$820\.00/);
		await expect(card(page, "Example Card")).toContainText(/−.*\$2,450\.00/);
		await expect(card(page, "Example Card")).toContainText("23.99% a year");
	});

	test("#0913 the plan says when everything is paid off, and sets the two ways to pay side by side", async ({
		page,
	}) => {
		await open(page, "member");
		const plan = page.getByRole("region", { name: "The payoff plan" });
		await expect(headline(page)).toContainText("paying only the minimums");
		await expect(plan.getByRole("heading", { level: 4, name: "Highest rate first" })).toBeVisible();
		await expect(plan.getByRole("heading", { level: 4, name: "Smallest balance first" })).toBeVisible();
		await expect(plan).toContainText("Interest paid");
		// A debt with no set payment is left out of the date, in plain words.
		await expect(plan).toContainText("Uncle Fester has no monthly payment set");
	});

	test("#0914 typing extra money a month moves the plan, and clearing it puts the plan back", async ({
		page,
	}) => {
		await open(page, "member");
		const before = (await headline(page).textContent()) ?? "";
		expect(before).toContain("paying only the minimums");
		const extra = page.getByLabel("Extra each month", { exact: true });
		await extra.fill("500");
		await expect(headline(page)).toContainText("with $500.00 extra a month");
		await expect(headline(page)).not.toHaveText(before);
		await extra.fill("");
		await expect(headline(page)).toHaveText(before);
	});

	test("#0915 extra money that is not an amount is an error on its field, and the plan keeps the last good one", async ({
		page,
	}) => {
		await open(page, "member");
		const extra = page.getByLabel("Extra each month", { exact: true });
		await extra.fill("250");
		await expect(headline(page)).toContainText("with $250.00 extra a month");
		await extra.fill("lots");
		await expect(page.getByText("Enter an amount in dollars and cents, like 12.50.")).toBeVisible();
		await expect(extra).toHaveAttribute("aria-invalid", "true");
		await expect(headline(page)).toContainText("with $250.00 extra a month");
	});

	test("#0916 a store deal that ends within 60 days has a reminder at the top, with what to set aside each paycheck", async ({
		page,
	}) => {
		await open(page, "member");
		const reminders = page.getByRole("region", { name: "Store deals to watch" });
		await expect(reminders).toBeVisible();
		await expect(reminders).toContainText("Sample Furniture Deal");
		await expect(reminders).toContainText("Ends within 60 days");
		await expect(reminders).toContainText("Set aside from each paycheck");
		await expect(reminders).toContainText(/−.*\$160\.00/);
		await expect(reminders).toContainText("6 paychecks");
		// The reminder comes before the totals.
		const order = await page.getByRole("heading", { level: 2 }).allTextContents();
		expect(order.indexOf("Store deals to watch")).toBeLessThan(order.indexOf("Totals"));
	});

	test("#0917 a deal at 30 days and one past its deadline have reminders, the late one first, each said in words", async ({
		page,
	}) => {
		await open(page, "admin", "&debts=promo");
		const reminders = page.getByRole("region", { name: "Store deals to watch" });
		const items = reminders.getByRole("listitem");
		await expect(items).toHaveCount(2);
		await expect(items.first()).toContainText("Sample Garden Deal");
		await expect(items.first()).toContainText("Past the deadline");
		await expect(items.last()).toContainText("Sample Furniture Deal");
		await expect(items.last()).toContainText("Ends within 30 days");
	});

	test("#0918 a debt that never pays off says so in plain words and gives no date", async ({ page }) => {
		await open(page, "member", "&debts=never");
		await expect(headline(page)).toContainText("not everything is paid off");
		await expect(page.getByRole("region", { name: "The payoff plan" })).toContainText(
			"Does not pay off at these payments",
		);
		await expect(page.getByRole("region", { name: "Store deals to watch" })).toHaveCount(0);
	});

	test("#0919 no debts yet: the admin is told what to add, a Member just reads the words", async ({
		page,
	}) => {
		await open(page, "admin", "&debts=empty");
		await expect(page.getByRole("heading", { level: 3, name: "No debts yet" })).toBeVisible();
		await expect(page.getByText("Add a card, a loan or a store deal")).toBeVisible();
		await expect(addButton(page)).toBeVisible();
		await open(page, "member", "&debts=empty");
		await expect(page.getByText("No debts have been added yet.")).toBeVisible();
		await expect(addButton(page)).toHaveCount(0);
	});

	test("#0920 a Member sees no Add, Change or Mark paid off button", async ({ page }) => {
		await open(page, "member");
		const debts = page.getByRole("region", { name: /^(What you owe|Paid off)$/ });
		await expect(debts.getByRole("button")).toHaveCount(0);
		for (const name of [/^Add a debt$/, /^Change /, /^Mark paid off/]) {
			await expect(page.getByRole("button", { name })).toHaveCount(0);
		}
		await expect(page.getByText("Only the admin adds or changes a debt.")).toBeVisible();
	});

	test("#0921 the admin has Add, and Change and Mark paid off on each active debt, named for it", async ({
		page,
	}) => {
		await open(page, "admin");
		await expect(addButton(page)).toBeVisible();
		await expect(page.getByRole("button", { name: "Change Example Card" })).toBeVisible();
		await expect(page.getByRole("button", { name: "Mark paid off: Example Card" })).toBeVisible();
		await expect(card(page, "Sample Appliance Plan").getByRole("button")).toHaveCount(0);
	});

	test("#0922 the add form shows only the fields the kind has, each with a visible label", async ({
		page,
	}) => {
		await open(page, "admin");
		await addButton(page).click();
		await expect(heading(page, "Add a debt")).toBeVisible();
		const kind = page.getByLabel("What kind of debt is it?");
		await expect(page.getByLabel("Yearly rate (%)")).toBeVisible();
		await expect(page.getByLabel("Deadline of the deal")).toHaveCount(0);
		await kind.selectOption({ label: "Store deal" });
		await expect(page.getByLabel("Deadline of the deal")).toBeVisible();
		await expect(page.getByLabel("Interest held back so far")).toBeVisible();
		await kind.selectOption({ label: "Loan with an end day" });
		await expect(page.getByLabel("Day of the last payment")).toBeVisible();
		await expect(page.getByLabel("Deadline of the deal")).toHaveCount(0);
		await kind.selectOption({ label: "Owed to a person" });
		await expect(page.getByLabel("Yearly rate (%)")).toHaveCount(0);
		await expect(page.getByLabel("Payment each month")).toBeVisible();
	});

	test("#4417 the family-loan box shows only for money owed to a person", async ({ page }) => {
		await open(page, "admin");
		await addButton(page).click();
		const kind = page.getByLabel("What kind of debt is it?");
		const box = page.getByRole("checkbox", { name: "This is the family loan" });
		await kind.selectOption({ label: "Owed to a person" });
		await expect(box).toBeVisible();
		await kind.selectOption({ label: "Credit card" });
		await expect(box).toHaveCount(0);
	});

	test("#4415 the family loan is a debt: Uncle Fester is marked and no other card is", async ({ page }) => {
		await open(page, "member");
		await expect(card(page, "Uncle Fester")).toContainText("the family loan");
		await expect(card(page, "Example Card")).not.toContainText("the family loan");
	});

	test("#4416 a second family loan is refused in words, and nothing is added", async ({ page }) => {
		await open(page, "admin");
		await addButton(page).click();
		await page.getByLabel("Name", { exact: true }).fill("Test Aunt");
		await page.getByLabel("What kind of debt is it?").selectOption({ label: "Owed to a person" });
		await page.getByLabel("What is owed now").fill("100");
		await page.getByRole("checkbox", { name: "This is the family loan" }).check();
		await page.getByRole("button", { name: "Save the debt" }).click();
		await expect(
			page.getByText("Another debt is already the family loan. Only one debt can be."),
		).toBeVisible();
		await expect(card(page, "Test Aunt")).toHaveCount(0);
	});

	test("#0923 saving an empty form lists what to fix, writes nothing and puts focus on the first problem", async ({
		page,
	}) => {
		await open(page, "admin");
		await addButton(page).click();
		await page.getByRole("button", { name: "Save the debt" }).click();
		await expect(page.getByText("Type a name for this debt.").first()).toBeVisible();
		await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
		await expect(page.getByLabel("Name", { exact: true })).toHaveAttribute("aria-invalid", "true");
		await page.getByRole("button", { name: "Cancel" }).click();
		await expect(card(page, "Test Card")).toHaveCount(0);
	});

	test("#0924 the admin adds a card, and it is on the list and in the plan", async ({ page }) => {
		await open(page, "admin");
		await addButton(page).click();
		await page.getByLabel("Name", { exact: true }).fill("Test Card");
		await page.getByLabel("What is owed now").fill("1,200.50");
		await page.getByLabel("Yearly rate (%)").fill("19.99");
		await page.getByLabel("Payment each month").fill("50");
		await page.getByRole("button", { name: "Save the debt" }).click();
		await expect(page.getByText("Saved.")).toBeVisible();
		await expect(card(page, "Test Card")).toBeVisible();
		await expect(card(page, "Test Card")).toContainText(/−.*\$1,200\.50/);
		await expect(card(page, "Test Card")).toContainText("19.99% a year");
		await expect(page.getByRole("region", { name: "The payoff plan" })).toContainText("Test Card");
	});

	test("#0925 a store deal needs its deadline, and one with a deadline gets a reminder once it is added", async ({
		page,
	}) => {
		await open(page, "admin");
		await addButton(page).click();
		await page.getByLabel("Name", { exact: true }).fill("Test Deal");
		await page.getByLabel("What kind of debt is it?").selectOption({ label: "Store deal" });
		await page.getByLabel("What is owed now").fill("300");
		await page.getByLabel("Yearly rate (%)").fill("25");
		await page.getByLabel("Payment each month").fill("20");
		await page.getByRole("button", { name: "Save the debt" }).click();
		await expect(page.getByText("Pick the day the deal ends.").first()).toBeVisible();
		await page.getByLabel("Deadline of the deal").fill("2027-01-10");
		await page.getByRole("button", { name: "Save the debt" }).click();
		await expect(page.getByText("Saved.")).toBeVisible();
		const reminders = page.getByRole("region", { name: "Store deals to watch" });
		await expect(reminders).toContainText("Test Deal");
	});

	test("#0926 the admin changes a debt: the form starts from what is saved, and the new words are on its card", async ({
		page,
	}) => {
		await open(page, "admin");
		await page.getByRole("button", { name: "Change Example Card" }).click();
		await expect(heading(page, "Change this debt")).toBeVisible();
		await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Example Card");
		await expect(page.getByLabel("What is owed now")).toHaveValue("2450.00");
		await expect(page.getByLabel("Yearly rate (%)")).toHaveValue("23.99");
		await page.getByLabel("Name", { exact: true }).fill("Example Card Renamed");
		await page.getByLabel("What is owed now").fill("2000");
		await page.getByRole("button", { name: "Save the changes" }).click();
		await expect(page.getByText("Saved.")).toBeVisible();
		await expect(card(page, "Example Card Renamed")).toContainText(/−.*\$2,000\.00/);
		await expect(card(page, "Example Card")).toHaveCount(0);
	});

	test("#0927 Cancel on the change form puts focus back on that debt's Change button", async ({ page }) => {
		await open(page, "admin");
		await page.getByRole("button", { name: "Change Sample Roof Plan" }).click();
		await page.getByRole("button", { name: "Cancel" }).click();
		await expect(page.getByRole("button", { name: "Change Sample Roof Plan" })).toBeFocused();
	});

	test("#0928 Mark paid off asks first on the page; Keep it goes back and Yes moves the debt to Paid off", async ({
		page,
	}) => {
		await open(page, "admin");
		await page.getByRole("button", { name: "Mark paid off: Uncle Fester" }).click();
		await expect(page.getByRole("group", { name: "Mark this debt paid off?" })).toBeVisible();
		await expect(page.getByRole("button", { name: "Keep it" })).toBeFocused();
		await page.getByRole("button", { name: "Keep it" }).click();
		await expect(page.getByText("Mark this debt paid off?")).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Mark paid off: Uncle Fester" })).toBeFocused();
		await page.getByRole("button", { name: "Mark paid off: Uncle Fester" }).click();
		await page.getByRole("button", { name: "Yes, mark Uncle Fester paid off" }).click();
		await expect(page.getByText("Marked paid off.")).toBeVisible();
		const paid = page.getByRole("region", { name: "Paid off" });
		await expect(paid.getByRole("heading", { level: 3, name: "Uncle Fester" })).toBeVisible();
		await expect(paid.getByRole("button")).toHaveCount(0);
		await expect(
			page
				.getByRole("region", { name: "What you owe" })
				.getByRole("heading", { level: 3, name: "Uncle Fester" }),
		).toHaveCount(0);
	});

	for (const width of [402, 320]) {
		test(`#0929 at ${String(width)}px the list, the form and a reminder never scroll sideways`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 800 });
			await open(page, "admin", "&debts=promo");
			expect(await sideways(page), "list").toBeLessThanOrEqual(0);
			await addButton(page).click();
			await page
				.getByLabel("Name", { exact: true })
				.fill("A very long name for a debt that should wrap rather than push the page sideways");
			await page.getByLabel("What kind of debt is it?").selectOption({ label: "Store deal" });
			await page.getByRole("button", { name: "Save the debt" }).click();
			await expect(page.getByText("Pick the day the deal ends.").first()).toBeVisible();
			expect(await sideways(page), "form").toBeLessThanOrEqual(0);
		});
	}

	for (const who of ["admin", "member"] as const) {
		test(`#4414 the ${who} sees "Balance as of" and the day on each active debt, and none on a paid-off one`, async ({
			page,
		}) => {
			await open(page, who);
			for (const [name, day] of [
				["Example Card", "Dec 1, 2026"],
				["Sample Auto Loan", "Nov 20, 2026"],
				["Sample Furniture Deal", "Dec 3, 2026"],
				["Sample Roof Plan", "Oct 28, 2026"],
				["Uncle Fester", "Dec 1, 2026"],
			] as const) {
				await expect(card(page, name)).toContainText(`Balance as of ${day}`);
			}
			await expect(card(page, "Sample Appliance Plan")).toBeVisible();
			await expect(card(page, "Sample Appliance Plan")).not.toContainText("Balance as of");
		});
	}

	test("#0931 the plan's sentence is announced when the extra field is left, not at each key", async ({
		page,
	}) => {
		await open(page, "member");
		const said = page.getByRole("status").filter({ hasText: /paid off|Debt-free/ });
		const extra = page.getByLabel("Extra each month", { exact: true });
		await extra.fill("500");
		await expect(headline(page)).toContainText("with $500.00 extra a month");
		await expect(said).toHaveCount(0);
		await extra.blur();
		await expect(said).toContainText("with $500.00 extra a month");
	});
});

test.describe("the last 4 digits at the bank", { tag: "@bank-and-pulls" }, () => {
	test("#5332 the admin saves a debt's last 4: four digits only, kept in the form and never on the card", async ({
		page,
	}) => {
		await open(page, "admin");
		await addButton(page).click();
		const last4 = page.getByLabel("Last 4 digits at the bank (optional)");
		const bankHint = page.getByText("the bank pull replaces this with the bank's number");
		await expect(bankHint).toHaveCount(0);
		await page.getByLabel("Name", { exact: true }).fill("Test Bank Card");
		await page.getByLabel("What is owed now").fill("700");
		await page.getByLabel("Yearly rate (%)").fill("18");
		await page.getByLabel("Payment each month").fill("35");
		await last4.fill("12");
		await expect(bankHint).toBeVisible();
		await page.getByRole("button", { name: "Save the debt" }).click();
		await expect(last4).toBeFocused();
		await expect(last4).toHaveAttribute("aria-invalid", "true");
		await last4.fill("4321");
		await page.getByRole("button", { name: "Save the debt" }).click();
		await expect(page.getByText("Saved.")).toBeVisible();
		await expect(card(page, "Test Bank Card")).toBeVisible();
		await expect(card(page, "Test Bank Card")).not.toContainText("4321");
		await page.getByRole("button", { name: "Change Test Bank Card", exact: true }).click();
		await expect(last4).toHaveValue("4321");
		// Money owed to a person has no bank account.
		await page.getByLabel("What kind of debt is it?").selectOption({ label: "Owed to a person" });
		await expect(last4).toHaveCount(0);
	});
});
