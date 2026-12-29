import { expect, test, type Locator, type Page } from "@playwright/test";
import { openPage } from "./support/menu";
import { openAs, type Who } from "./support/people";

// The College page (home-budget): the kids and their 529 savings, what college may cost as a range, the school years with who is
// in college in each, the monthly saving that covers it and the household's assumptions. The admin adds, changes and removes (kept
// in memory in the demo, so a page load starts over); a Member reads the same page with no buttons. The demo has three fictional
// kids (Kid A, Kid B and Kid C) and two of them are in college at once in 2032–33 and 2033–34; today is Thu Dec 3.
// `?college=empty|edges` picks another household. Numbers #5300 and up (the `@bank-and-pulls` one is #5333). Made-up names
// and amounts only.

const heading = (page: Page, name: string, level = 2) =>
	page.getByRole("heading", { level, name, exact: true });
const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
/** A kid's card (Kids) or a school year's card (School years), by its heading. */
const cardIn = (page: Page, list: "Kids" | "School years", name: string): Locator =>
	region(page, list)
		.getByRole("listitem")
		.filter({ has: page.getByRole("heading", { level: 3, name, exact: true }) });
const kidCard = (page: Page, name: string) => cardIn(page, "Kids", name);
const addButton = (page: Page) => page.getByRole("button", { name: "Add a kid", exact: true });
const save = (page: Page) => page.getByRole("button", { name: "Save", exact: true });
async function open(page: Page, who: Who, query = ""): Promise<void> {
	await openAs(page, who, "/college", query);
	await expect(heading(page, "College", 1)).toBeVisible();
	await expect(heading(page, "Kids")).toBeVisible();
}

/** How far the page scrolls sideways (0 when it does not). */
async function sideways(page: Page): Promise<number> {
	return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

async function fillKid(page: Page, name: string): Promise<void> {
	await page.getByLabel("Name", { exact: true }).fill(name);
	await page.getByLabel("Birth month", { exact: true }).selectOption({ label: "April" });
	await page.getByLabel("Birth year", { exact: true }).fill("2015");
	await page.getByLabel("529 balance", { exact: true }).fill("1000");
	await page.getByLabel("Monthly saving", { exact: true }).fill("50");
}

test.describe("the College page", () => {
	for (const who of ["admin", "member"] as const) {
		test(`#5300 the page list has College, and it opens the page for the ${who}`, async ({ page }) => {
			await openAs(page, who, "/spend");
			await openPage(page, "College", "Goals");
			await expect(page).toHaveURL(/\/college/);
			await expect(heading(page, "College", 1)).toBeVisible();
		});
	}

	test("#5301 each kid shows the goal, when college starts, ranges and the monthly saving that covers it", async ({
		page,
	}) => {
		await open(page, "admin");
		const a = kidCard(page, "Kid A");
		await expect(a).toContainText("Four-year college (4 years)");
		await expect(a).toContainText("Born March 2012. Starts fall 2030: 4 school years, 2030–31 to 2033–34.");
		await expect(a).toContainText("Short, even at high growth");
		await expect(a).toContainText("A school year costs $26,720.00 in 2026–27 prices.");
		await expect(a).toContainText("a month covers it all at 5.00% growth.");
		await expect(a).toContainText(/Saved when college starts\s*\$[\d,]+\.\d\d to \$[\d,]+\.\d\d/);
		await expect(a).toContainText(/Still to pay\s*\$[\d,]+\.\d\d to \$[\d,]+\.\d\d/);
		await expect(kidCard(page, "Kid B")).toContainText(
			"Depends on growth: short at low growth, covered at high growth",
		);
		await expect(kidCard(page, "Kid C")).toContainText("Planned as a four-year college.");
		await expect(region(page, "All kids")).toContainText("3.00%, 5.00% and 7.00%");
	});

	test("#5302 the school years with two in college at once say so in words", async ({ page }) => {
		await open(page, "member");
		await expect(region(page, "All kids")).toContainText(
			"Two kids are in college at once in 2032–33 and 2033–34.",
		);
		for (const year of ["2032–33", "2033–34"]) {
			const card = cardIn(page, "School years", year);
			await expect(card).toContainText("2 kids in college at once: Kid A and Kid B");
			await expect(card).toContainText("Two or more at once");
			await expect(card).toContainText("Total cost");
			await expect(card).toContainText("Covered by savings");
			await expect(card).toContainText("Still to pay");
		}
		await expect(cardIn(page, "School years", "2030–31")).not.toContainText("Two or more at once");
	});

	test("#5303 the assumptions say where the starting costs come from and that they can be changed", async ({
		page,
	}) => {
		await open(page, "admin");
		const box = region(page, "Assumptions");
		await expect(box).toContainText("College Board 2026-27 national averages, before financial aid");
		await expect(box).toContainText("You can change them.");
		await expect(box).toContainText("$26,720.00");
		await expect(box).toContainText("$15,470.00 in 2026–27 prices");
		await expect(box.getByRole("button", { name: "Change assumptions" })).toBeVisible();
	});

	test("#5304 a Member reads the same page with nothing to press that changes it", async ({ page }) => {
		await open(page, "member");
		await expect(kidCard(page, "Kid A")).toBeVisible();
		await expect(region(page, "Assumptions")).toContainText("The admin can change them.");
		await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
	});

	test("#5305 the admin adds a kid and the household's monthly figure follows", async ({ page }) => {
		await open(page, "admin");
		await expect(region(page, "All kids")).toContainText("to cover 3 kids");
		await addButton(page).click();
		await expect(heading(page, "Add a kid")).toBeFocused();
		await fillKid(page, "Kid D");
		await save(page).click();
		await expect(kidCard(page, "Kid D")).toContainText("Starts fall 2033");
		await expect(region(page, "All kids")).toContainText("to cover 4 kids");
	});

	test("#5306 the admin changes a kid", async ({ page }) => {
		await open(page, "admin");
		await page.getByRole("button", { name: "Change Kid B", exact: true }).click();
		await expect(page.getByLabel("529 balance", { exact: true })).toHaveValue("21000.00");
		await page.getByLabel("Name", { exact: true }).fill("Kid E");
		await page.getByLabel("Goal", { exact: true }).selectOption({ label: "Four-year college (4 years)" });
		await save(page).click();
		await expect(kidCard(page, "Kid E")).toContainText("4 school years");
		await expect(kidCard(page, "Kid B")).toHaveCount(0);
	});

	test("#5307 Remove asks first, keeps the kid when told to, then removes them", async ({ page }) => {
		await open(page, "admin");
		await page.getByRole("button", { name: "Remove Kid C", exact: true }).click();
		await expect(page.getByRole("button", { name: "Keep them", exact: true })).toBeFocused();
		await page.getByRole("button", { name: "Keep them", exact: true }).click();
		await expect(kidCard(page, "Kid C")).toBeVisible();
		await page.getByRole("button", { name: "Remove Kid C", exact: true }).click();
		await page.getByRole("button", { name: "Yes, remove Kid C", exact: true }).click();
		await expect(kidCard(page, "Kid C")).toHaveCount(0);
		await expect(page.getByText("Removed Kid C.")).toBeVisible();
	});

	test("#5308 an empty form names every mistake and a summary leads to each field", async ({ page }) => {
		await open(page, "admin", "&college=empty");
		await addButton(page).click();
		await save(page).click();
		// Two or more mistakes: focus goes to the summary that lists them.
		await expect(page.getByRole("group", { name: /There is a problem/ })).toBeFocused();
		await page.getByRole("link", { name: "Pick the birth month." }).click();
		await expect(page.getByLabel("Birth month", { exact: true })).toBeFocused();
		await page.getByLabel("Birth month", { exact: true }).selectOption({ label: "January" });
		await page.getByLabel("Birth year", { exact: true }).fill("2027");
		await save(page).click();
		await expect(page.getByText("The birth month can't be in the future.").first()).toBeVisible();
	});

	test("#5309 the admin changes the assumptions and the range moves", async ({ page }) => {
		await open(page, "admin");
		await page.getByRole("button", { name: "Change assumptions" }).click();
		await page.getByLabel("Savings growth a year (%)", { exact: true }).fill("6");
		await save(page).click();
		await expect(region(page, "All kids")).toContainText("4.00%, 6.00% and 8.00%");
		await expect(region(page, "Assumptions")).toContainText("Changed from the starting numbers.");
	});

	test("#5310 with no kids the admin is told what to do and a Member just reads", async ({ page }) => {
		await open(page, "admin", "&college=empty");
		await expect(region(page, "Kids")).toContainText("No kids yet.");
		await expect(addButton(page)).toBeVisible();
		await open(page, "member", "&college=empty");
		await expect(region(page, "Kids")).toContainText("The admin can add kids here.");
		await expect(addButton(page)).toHaveCount(0);
	});

	test("#5311 a kid in college now and one who has finished say so", async ({ page }) => {
		await open(page, "member", "&college=edges");
		await expect(kidCard(page, "Kid A")).toContainText("In college now.");
		await expect(kidCard(page, "Kid B")).toContainText("College finished");
		await expect(kidCard(page, "Kid C")).toContainText("Start year set by hand.");
	});

	for (const width of [402, 320]) {
		test(`#5312 at ${String(width)}px the page and the forms never scroll sideways`, async ({ page }) => {
			await page.setViewportSize({ width, height: 800 });
			await open(page, "admin");
			expect(await sideways(page), "page").toBeLessThanOrEqual(0);
			await addButton(page).click();
			await page.getByLabel("Name", { exact: true }).fill("A very long name that should wrap");
			await save(page).click();
			expect(await sideways(page), "form").toBeLessThanOrEqual(0);
			await page.getByRole("button", { name: "Cancel", exact: true }).click();
			await page.getByRole("button", { name: "Change assumptions" }).click();
			expect(await sideways(page), "assumptions").toBeLessThanOrEqual(0);
		});
	}

	test("#5322 changing only the 529 balance moves its day to today", async ({ page }) => {
		await open(page, "admin");
		await page.getByRole("button", { name: "Change Kid B", exact: true }).click();
		const day = page.getByLabel("Balance as of", { exact: true });
		await expect(day).toHaveValue("2026-11-15");
		await page.getByLabel("529 balance", { exact: true }).fill("22000");
		await expect(day).toHaveValue("2026-12-03");
		await save(page).click();
		await expect(kidCard(page, "Kid B")).toContainText("529 balance $22,000.00 as of Dec 3, 2026.");
	});
});

test.describe("a 529's last 4 digits", { tag: "@bank-and-pulls" }, () => {
	test("#5333 the admin saves a kid's last 4: four digits only, kept in the form and never on the card", async ({
		page,
	}) => {
		await open(page, "admin");
		await page.getByRole("button", { name: "Change Kid B", exact: true }).click();
		const last4 = page.getByLabel("Last 4 digits of the 529 account (optional)");
		await expect(last4).toHaveValue("");
		await last4.fill("12a");
		await save(page).click();
		await expect(last4).toBeFocused();
		await expect(last4).toHaveAttribute("aria-invalid", "true");
		await last4.fill("8765");
		await save(page).click();
		await expect(last4).toHaveCount(0);
		await expect(kidCard(page, "Kid B")).not.toContainText("8765");
		await page.getByRole("button", { name: "Change Kid B", exact: true }).click();
		await expect(last4).toHaveValue("8765");
	});
});
