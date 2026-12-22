import { expect, test, type Locator, type Page } from "@playwright/test";
import { openMenu, pageLink as menuLink } from "./support/menu";
import { openAs, type Who } from "./support/people";

/**
 * Christmas (`/christmas`): one gift list for each Christmas year, with a budget for each buyer (Santa, Family, Fund, Secret Santa).
 * It reads the demo's Addams household (the seed's Thursday, Dec 3, is today, so Christmas is 22 days away) with its seven made-up
 * gifts (`?christmas=list`): three bought, four not. Both people use the page and both edit an open year; only the admin closes a
 * year. `?christmas=over` has Santa over budget, `?christmas=closed` is a year already closed, `?christmas=empty` has nothing yet.
 * The page opens on its dashboard; buttons at the top switch to the Wishlist and to Shop and wrap.
 * It is in the sidebar's list and the phone's Menu panel, never a tab. Tagged `@christmas`: playwright.config.ts leaves them out
 * against an app without the page (CHRISTMAS=1 runs them).
 */
const PEOPLE: readonly Who[] = ["admin", "member"];

const button = (page: Page, name: string | RegExp): Locator =>
	page.getByRole("button", { name, exact: typeof name === "string" });

/** One gift's card in the list, found by its name. */
const gift = (page: Page, name: string): Locator =>
	page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });

/** One buyer's budget card. */
const category = (page: Page, name: string): Locator =>
	page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3, name, exact: true }) });

/** One figure on the dashboard: the term and what it says. */
const tile = (page: Page, term: string): Locator =>
	page.locator("dl > div").filter({ has: page.getByText(term, { exact: true }) });

/** Shows one of the page's sections. */
const section = (page: Page, name: "Dashboard" | "Wishlist" | "Shop and wrap"): Promise<void> =>
	button(page, name).click();

/** Opens the page as that person with the seven made-up gifts on it (or another scenario), on the section asked for. */
async function openList(
	page: Page,
	who: Who,
	scenario = "list",
	tab: "Dashboard" | "Wishlist" = "Dashboard",
) {
	await openAs(page, who, "/christmas", `&christmas=${scenario}`);
	await expect(page.getByRole("heading", { level: 1, name: "Christmas" })).toBeVisible();
	await expect(page.getByRole("heading", { level: 2, name: "Budget and spending" })).toBeVisible();
	if (tab !== "Dashboard") await section(page, tab);
}

test.describe("Christmas", { tag: "@christmas" }, () => {
	test("#4485 it is a page in the menu for both people, opened from the sidebar or the Menu panel", async ({
		page,
	}) => {
		for (const who of PEOPLE) {
			await openAs(page, who, "/spend");
			const nav = await openMenu(page);
			await menuLink(nav, "Christmas").click();
			await expect(page).toHaveURL(/\/christmas/);
			await expect(page.getByRole("heading", { level: 1, name: "Christmas" })).toBeVisible();
		}
	});

	test("#4486 the page says how many days till Christmas and how many gifts are bought", async ({ page }) => {
		for (const who of PEOPLE) {
			await test.step(`as ${who}`, async () => {
				await openList(page, who);
				await expect(page.getByText("22 days till Christmas")).toBeVisible();
				await expect(page.getByText("3 of 7 gifts bought", { exact: true })).toBeVisible();
			});
		}
	});

	test("#4487 gifts are grouped by who they are for, each with its buyer and whether it is bought", async ({
		page,
	}) => {
		await openList(page, "admin", "list", "Wishlist");
		for (const recipient of ["Wednesday", "Pugsley", "Grandmama", "Uncle Fester", "Lurch"]) {
			await expect(page.getByRole("heading", { level: 3, name: `For ${recipient}` })).toBeVisible();
		}
		await expect(gift(page, "Crossbow kit")).toContainText("Santa");
		await expect(gift(page, "Crossbow kit")).toContainText("Bought");
		await expect(gift(page, "Black velvet cloak")).toContainText("Not bought yet");
		await expect(gift(page, "Herbal tea tin")).toContainText("Uncle Fester's gift");
		await expect(gift(page, "Organ sheet music")).toContainText("Ask Morticia about the key");
	});

	test("#4488 each buyer has a budget card that says what is left, and a buyer with no budget says so", async ({
		page,
	}) => {
		await openList(page, "member");
		await expect(category(page, "Santa")).toContainText("$175.00 left of $250.00");
		await expect(category(page, "Secret Santa")).toContainText("No budget set");
		await expect(page.getByText("A budget is only a heads-up.")).toBeVisible();
	});

	test("#4489 a buyer over budget is said in words, and nothing is stopped", async ({ page }) => {
		await openList(page, "admin", "over");
		await expect(category(page, "Santa")).toContainText("Over budget by $15.00 ($165.00 of $150.00)");
		await section(page, "Wishlist");
		await expect(button(page, "Add a gift")).toBeEnabled();
	});

	test("#4490 adding with nothing typed puts mistakes on the fields, then a good gift is saved and listed", async ({
		page,
	}) => {
		await openList(page, "admin", "list", "Wishlist");
		await button(page, "Add a gift").click();
		await expect(page.getByRole("heading", { level: 2, name: "Add a gift" })).toBeVisible();
		await button(page, "Save").click();
		await expect(page.getByRole("heading", { name: "There is a problem" })).toBeVisible();

		await page.getByLabel("Who is it for?").fill("Cousin Itt");
		await page.getByLabel("What is the gift?").fill("Tiny top hat");
		await page.getByLabel("Gift budget").fill("24.00");
		await page.getByLabel("Who is buying it?").selectOption({ label: "Family" });
		await button(page, "Save").click();
		await expect(page.getByText("Saved.").first()).toBeVisible();
		await expect(gift(page, "Tiny top hat")).toContainText("$24.00");
		await expect(page.getByRole("heading", { level: 3, name: "For Cousin Itt" })).toBeVisible();
		await section(page, "Dashboard");
		await expect(page.getByText("3 of 8 gifts bought", { exact: true })).toBeVisible();
	});

	test("#4491 changing a gift opens the form filled in, and the new price shows after saving", async ({
		page,
	}) => {
		await openList(page, "member", "list", "Wishlist");
		await button(page, "Change: Chess set for Pugsley").click();
		await expect(page.getByRole("heading", { level: 2, name: "Change this gift" })).toBeVisible();
		await expect(page.getByLabel("What is the gift?")).toHaveValue("Chess set");
		await page.getByLabel("Gift budget").fill("45.00");
		await button(page, "Save the changes").click();
		await expect(page.getByText("Saved.").first()).toBeVisible();
		await expect(gift(page, "Chess set")).toContainText("$45.00");
	});

	test("#4492 Mark bought moves the count, and Mark not bought takes it back", async ({ page }) => {
		await openList(page, "admin", "list", "Wishlist");
		await button(page, "Mark bought: Black velvet cloak for Wednesday").click();
		await expect(page.getByText(/Marked as bought/).first()).toBeVisible();
		await section(page, "Dashboard");
		await expect(page.getByText("4 of 7 gifts bought", { exact: true })).toBeVisible();
		await section(page, "Wishlist");
		await button(page, "Mark not bought: Black velvet cloak for Wednesday").click();
		await expect(page.getByText("Marked as not bought.").first()).toBeVisible();
		await section(page, "Dashboard");
		await expect(page.getByText("3 of 7 gifts bought", { exact: true })).toBeVisible();
	});

	test("#4493 Remove asks first: Keep it changes nothing, Yes removes the gift from the count", async ({
		page,
	}) => {
		await openList(page, "member", "list", "Wishlist");
		await button(page, "Remove: Dynamite plunger for Pugsley").click();
		await expect(page.getByText("Remove this gift?")).toBeVisible();
		await button(page, "Keep it: Dynamite plunger for Pugsley").click();
		await expect(gift(page, "Dynamite plunger")).toBeVisible();
		await expect(page.getByText("Remove this gift?")).toHaveCount(0);

		await button(page, "Remove: Dynamite plunger for Pugsley").click();
		await button(page, "Yes, remove it: Dynamite plunger for Pugsley").click();
		await expect(page.getByText("Removed.").first()).toBeVisible();
		await expect(page.getByRole("heading", { level: 2, name: "Removed or archived" })).toBeVisible();
		await section(page, "Dashboard");
		await expect(page.getByText("3 of 6 gifts bought", { exact: true })).toBeVisible();
	});

	test("#4494 only the admin is offered Close the year", async ({ page }) => {
		await openList(page, "member");
		await expect(button(page, "Close the year")).toHaveCount(0);
		await openList(page, "admin");
		await expect(button(page, "Close the year")).toBeVisible();
	});

	test("#4495 Close asks first, then the year keeps what was bought, archives the rest and is read-only", async ({
		page,
	}) => {
		await openList(page, "admin");
		await button(page, "Close the year").click();
		await expect(page.getByText("Close this year?")).toBeVisible();
		await button(page, "No, keep it open").click();
		await expect(page.getByText("Close this year?")).toHaveCount(0);

		await button(page, "Close the year").click();
		await button(page, "Yes, close it").click();
		await expect(page.getByText(/is wrapped up/).first()).toBeVisible();
		await expect(page.getByText(/This year is read-only\./)).toBeVisible();
		await expect(button(page, "Close the year")).toHaveCount(0);
		await section(page, "Wishlist");
		await expect(button(page, "Add a gift")).toHaveCount(0);
		await expect(page.getByRole("heading", { level: 2, name: "Removed or archived" })).toBeVisible();
	});

	test("#4496 a year that was closed shows its gifts to read and no buttons", async ({ page }) => {
		await openList(page, "member", "closed", "Wishlist");
		await section(page, "Dashboard");
		await expect(page.getByText(/This year is read-only\./)).toBeVisible();
		await section(page, "Wishlist");
		await expect(button(page, /^Change:/)).toHaveCount(0);
		await expect(button(page, /^Remove:/)).toHaveCount(0);
		await expect(button(page, /^Mark bought/)).toHaveCount(0);
	});

	test("#4497 a household with no gifts says how to start", async ({ page }) => {
		await openList(page, "admin", "empty", "Wishlist");
		await expect(page.getByRole("heading", { name: "Nothing under the tree yet" })).toBeVisible();
		await expect(button(page, "Add a gift")).toBeVisible();
	});

	test("#4499 the dashboard adds up the gifts and writes its charts out in words", async ({ page }) => {
		await openList(page, "member");
		await expect(tile(page, "Total budget")).toContainText("$283.00");
		await expect(tile(page, "Total spent")).toContainText("$130.00");
		await expect(tile(page, "Left to spend")).toContainText("$153.00");
		await expect(tile(page, "Gifts wrapped")).toContainText("2");
		await expect(page.getByRole("heading", { name: "Budget against actual" })).toBeVisible();
		await expect(page.getByRole("heading", { name: "Spending by buyer" })).toBeVisible();
	});

	test("#4500 a gift takes web links that open in a new tab, and refuses a script address", async ({
		page,
	}) => {
		await openList(page, "admin", "list", "Wishlist");
		await expect(gift(page, "Black velvet cloak").getByRole("link")).toHaveCount(2);
		await button(page, "Change: Chess set for Pugsley").click();
		await page.getByRole("textbox", { name: "Links" }).fill("javascript:alert(1)");
		await button(page, "Save the changes").click();
		await expect(page.getByText(/Only web addresses/).first()).toBeVisible();
		await page.getByRole("textbox", { name: "Links" }).fill("example.com/chess");
		await button(page, "Save the changes").click();
		const link = gift(page, "Chess set").getByRole("link", { name: /^example\.com/ });
		await expect(link).toHaveAttribute("href", "https://example.com/chess");
		await expect(link).toHaveAttribute("rel", "noopener noreferrer");
		await expect(link).toHaveAttribute("target", "_blank");
	});

	test("#4501 a person can be listed before they have gifts, and removed again", async ({ page }) => {
		await openList(page, "member", "list", "Wishlist");
		await page.getByRole("textbox", { name: "Name", exact: true }).fill("Cousin Itt");
		await button(page, "Add person").click();
		await expect(page.getByRole("heading", { level: 3, name: "For Cousin Itt" })).toBeVisible();
		await button(page, "Remove this person: Cousin Itt").click();
		await button(page, "Yes, remove it: Cousin Itt").click();
		await expect(page.getByRole("heading", { level: 3, name: "For Cousin Itt" })).toHaveCount(0);
	});

	test("#4502 Shop and wrap says the difference in words and ticks a gift wrapped", async ({ page }) => {
		await openList(page, "admin");
		await section(page, "Shop and wrap");
		await expect(gift(page, "Crossbow kit")).toContainText("Under by $5.00");
		const wrapped = page.getByRole("checkbox", { name: "Wrapped Chess set for Pugsley" });
		await wrapped.click();
		await expect(page.getByText(/Marked as wrapped/).first()).toBeVisible();
		await expect(wrapped).toBeChecked();
		await section(page, "Dashboard");
		await expect(tile(page, "Gifts wrapped")).toContainText("3");
	});
});
