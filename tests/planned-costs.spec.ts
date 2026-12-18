import { expect, test, type Locator, type Page } from "@playwright/test";
import { openMenu, pageLink as menuLink } from "./support/menu";
import { openAs, type Who } from "./support/people";

/**
 * Planned costs (`/planned-costs`): costs the household knows are coming. A need with a day feeds the forecast; a want gets a
 * "Can we afford it?" answer. It reads the demo's Addams household (the seed's Thursday, Dec 3, is today) with its six made-up planned
 * costs (`?planned=list`): three needs (Gargoyle repair and Crypt insurance top-up added by Gomez, Nevermore tuition by Morticia) and
 * three wants (Telescope for the tower by Gomez, Haunted pipe organ and Chandelier by Morticia). Both people use the page; it is in
 * the sidebar's list and the phone's Menu panel, never a tab. Tagged `@planned-costs`: playwright.config.ts leaves them out against
 * an app without the page (PLANNED_COSTS=1 runs them).
 */
const PEOPLE: readonly Who[] = ["admin", "member"];
const LIST = "&planned=list";

const card = (page: Page, name: string): Locator =>
	page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3, name, exact: true }) });

const button = (page: Page, name: string): Locator => page.getByRole("button", { name, exact: true });

/** Opens the page as that person with the six made-up costs on it. */
async function openList(page: Page, who: Who): Promise<void> {
	await openAs(page, who, "/planned-costs", LIST);
	await expect(page.getByRole("heading", { level: 1, name: "Planned costs" })).toBeVisible();
	await expect(page.getByRole("heading", { level: 2, name: "Needs", exact: true })).toBeVisible();
}

test.describe("Planned costs", { tag: "@planned-costs" }, () => {
	test("#0738 it is a page in the menu for both people, opened from the sidebar or the Menu panel", async ({
		page,
	}) => {
		for (const who of PEOPLE) {
			await openAs(page, who, "/spend");
			const nav = await openMenu(page);
			await menuLink(nav, "Planned costs").click();
			await expect(page).toHaveURL(/\/planned-costs/);
			await expect(page.getByRole("heading", { level: 1, name: "Planned costs" })).toBeVisible();
		}
	});

	test("#0739 needs and wants are listed apart with their counts, and a need says when the forecast counts it", async ({
		page,
	}) => {
		for (const who of PEOPLE) {
			await test.step(`as ${who}`, async () => {
				await openList(page, who);
				await expect(page.getByText("3 needs, 3 wants.")).toBeVisible();
				await expect(page.getByRole("heading", { level: 2, name: "Wants", exact: true })).toBeVisible();
				await expect(card(page, "Gargoyle repair")).toContainText("The forecast counts it on Thu, Dec 10.");
				await expect(card(page, "Nevermore tuition")).toContainText("The forecast counts it on Fri, Dec 18.");
				// An event with no day waits: it is not in the forecast yet.
				await expect(card(page, "Crypt insurance top-up")).toContainText("Policy renewal");
				await expect(card(page, "Crypt insurance top-up")).toContainText("Waiting for a day");
				await expect(card(page, "Gargoyle repair")).toContainText("Added by Gomez");
				await expect(card(page, "Nevermore tuition")).toContainText("Added by Morticia");
			});
		}
	});

	test("#0740 each want has its own answer: Yes where the money is there, No where it is not, Needs a day with no day", async ({
		page,
	}) => {
		for (const who of PEOPLE) {
			await test.step(`as ${who}`, async () => {
				await openList(page, who);
				await expect(
					card(page, "Telescope for the tower").getByRole("heading", { level: 3, name: "Yes" }),
				).toBeVisible();
				await expect(
					card(page, "Haunted pipe organ").getByRole("heading", { level: 3, name: "No" }),
				).toBeVisible();
				await expect(
					card(page, "Chandelier").getByRole("heading", { level: 3, name: "Needs a day" }),
				).toBeVisible();
				await expect(page.getByText("Each want is checked on its own")).toBeVisible();
			});
		}
	});

	test("#0741 the admin may change and remove every row; a member only the rows she added", async ({
		page,
	}) => {
		await openList(page, "admin");
		for (const name of [
			"Gargoyle repair",
			"Nevermore tuition",
			"Crypt insurance top-up",
			"Telescope for the tower",
			"Haunted pipe organ",
			"Chandelier",
		]) {
			await expect(button(page, `Change: ${name}`)).toBeVisible();
			await expect(button(page, `Remove: ${name}`)).toBeVisible();
		}
		await openList(page, "member");
		for (const name of ["Nevermore tuition", "Haunted pipe organ", "Chandelier"]) {
			await expect(button(page, `Change: ${name}`)).toBeVisible();
			await expect(button(page, `Remove: ${name}`)).toBeVisible();
		}
		for (const name of ["Gargoyle repair", "Crypt insurance top-up", "Telescope for the tower"]) {
			await expect(button(page, `Change: ${name}`)).toHaveCount(0);
			await expect(button(page, `Remove: ${name}`)).toHaveCount(0);
		}
	});

	test("#0742 adding with nothing typed puts mistakes on the name and kind fields, then a good cost is saved and listed", async ({
		page,
	}) => {
		await openList(page, "admin");
		await button(page, "Add a planned cost").click();
		await expect(page.getByRole("heading", { level: 2, name: "Add a planned cost" })).toBeVisible();
		await button(page, "Save").click();
		await expect(page.getByRole("heading", { name: "There is a problem" })).toBeVisible();
		await expect(page.getByText("Enter what it is, like Gargoyle repair.").first()).toBeVisible();
		await expect(page.getByText("Pick need or want.").first()).toBeVisible();

		await page.getByLabel("What is it?").fill("Mausoleum paint");
		await page.getByLabel("What does it cost?").fill("75.50");
		await page.getByRole("radio", { name: "Need", exact: true }).check();
		await page.getByLabel("Day", { exact: true }).fill("2026-12-20");
		await button(page, "Save").click();
		await expect(page.getByText("Saved.").first()).toBeVisible();
		await expect(card(page, "Mausoleum paint")).toContainText("The forecast counts it on Sun, Dec 20.");
		await expect(page.getByText("4 needs, 3 wants.")).toBeVisible();
	});

	test("#0743 changing a cost opens the form filled in, and the new amount shows after saving", async ({
		page,
	}) => {
		await openList(page, "admin");
		await button(page, "Change: Gargoyle repair").click();
		await expect(page.getByRole("heading", { level: 2, name: "Change this planned cost" })).toBeVisible();
		await expect(page.getByLabel("What is it?")).toHaveValue("Gargoyle repair");
		await page.getByLabel("What does it cost?").fill("300.00");
		await button(page, "Save the changes").click();
		await expect(page.getByText("Saved.").first()).toBeVisible();
		await expect(card(page, "Gargoyle repair")).toContainText("$300.00");
	});

	test("#0744 Remove asks first: Keep it changes nothing, Yes removes the row", async ({ page }) => {
		await openList(page, "member");
		await button(page, "Remove: Chandelier").click();
		await expect(page.getByText("Remove this planned cost?")).toBeVisible();
		await button(page, "Keep it: Chandelier").click();
		await expect(card(page, "Chandelier")).toBeVisible();
		await expect(page.getByText("Remove this planned cost?")).toHaveCount(0);

		await button(page, "Remove: Chandelier").click();
		await button(page, "Yes, remove it: Chandelier").click();
		await expect(page.getByText("Removed.").first()).toBeVisible();
		await expect(card(page, "Chandelier")).toHaveCount(0);
		await expect(page.getByText("3 needs, 2 wants.")).toBeVisible();
	});

	test("#0745 a household with nothing planned says how to start", async ({ page }) => {
		await openAs(page, "admin", "/planned-costs", "&planned=empty");
		await expect(page.getByRole("heading", { level: 2, name: "Nothing planned yet" })).toBeVisible();
		await expect(button(page, "Add a planned cost")).toBeVisible();
	});
});
