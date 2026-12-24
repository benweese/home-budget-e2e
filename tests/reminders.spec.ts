import { expect, test, type Locator, type Page } from "@playwright/test";
import { openMenu, pageLink as menuLink, HUBS } from "./support/menu";
import { openAs, type Who } from "./support/people";

/**
 * Free-form reminders (`/reminders`): a line of text and a day, tied to no bill, shared by the household. It reads the demo's Addams
 * household (the seed's Thursday, Dec 3, is today) with its four made-up reminders (`?reminders=list`): "Cancel the cauldron-polish
 * trial" (Nov 28, overdue), "Call the crypt insurance guy" (today), "Renew the hearse parking permit" (Dec 11) and the ticked-off
 * "Return the library book on poisons". Both people use the one list; it is in the sidebar's list and the phone's Menu panel, never a
 * tab, with a count of what is due. Tagged `@reminders`: playwright.config.ts leaves them out against an app without the page
 * (REMINDERS=1 runs them).
 */
const PEOPLE: readonly Who[] = ["admin", "member"];
const LIST = "&reminders=list";

const card = (page: Page, text: string): Locator =>
	page
		.getByRole("listitem")
		.filter({ has: page.getByRole("heading", { level: 3, name: text, exact: true }) });

const button = (page: Page, name: string): Locator => page.getByRole("button", { name, exact: true });

/** Opens the page as that person with the four made-up reminders on it. */
async function openList(page: Page, who: Who): Promise<void> {
	await openAs(page, who, "/reminders", LIST);
	await expect(page.getByRole("heading", { level: 1, name: "Reminders" })).toBeVisible();
	await expect(page.getByRole("heading", { level: 2, name: "To do", exact: true })).toBeVisible();
}

test.describe("Reminders", { tag: "@reminders" }, () => {
	test("#4415 it is a page in the menu for both people, opened from the sidebar or the Menu panel, with a count of what is due", async ({
		page,
	}) => {
		for (const who of PEOPLE) {
			await openAs(page, who, "/spend", LIST);
			const nav = await openMenu(page);
			const entry = menuLink(nav, HUBS ? "Bills and dates" : "Reminders");
			await expect(entry).toContainText("2 due");
			if (HUBS) await entry.click();
			const row = menuLink(HUBS ? page.getByRole("main") : nav, "Reminders");
			await expect(row).toContainText("2 due");
			await row.click();
			await expect(page).toHaveURL(/\/reminders/);
			await expect(page.getByRole("heading", { level: 1, name: "Reminders" })).toBeVisible();
		}
	});

	test("#4416 the list says each reminder's state in words: overdue, due today, coming and done, and the shared list reads the same for both", async ({
		page,
	}) => {
		for (const who of PEOPLE) {
			await test.step(`as ${who}`, async () => {
				await openList(page, who);
				await expect(page.getByText("2 due or overdue.")).toBeVisible();
				await expect(page.getByText("3 open, 1 done.")).toBeVisible();
				await expect(card(page, "Cancel the cauldron-polish trial")).toContainText("Overdue by 5 days");
				await expect(card(page, "Cancel the cauldron-polish trial")).toContainText("Sat, Nov 28");
				await expect(card(page, "Call the crypt insurance guy")).toContainText("Due today");
				await expect(card(page, "Renew the hearse parking permit")).toContainText("Due in 8 days");
				await expect(page.getByRole("heading", { level: 2, name: "Done", exact: true })).toBeVisible();
				await expect(card(page, "Return the library book on poisons")).toContainText("Done");
			});
		}
	});

	test("#4417 anyone may change, tick off and remove any reminder: both people get every button", async ({
		page,
	}) => {
		for (const who of PEOPLE) {
			await openList(page, who);
			for (const text of ["Cancel the cauldron-polish trial", "Call the crypt insurance guy"]) {
				await expect(button(page, `Mark done: ${text}`)).toBeVisible();
				await expect(button(page, `Change: ${text}`)).toBeVisible();
				await expect(button(page, `Remove: ${text}`)).toBeVisible();
			}
			await expect(button(page, "Put back: Return the library book on poisons")).toBeVisible();
		}
	});

	test("#4418 adding with nothing typed puts a mistake on each field, then a good reminder is saved and listed", async ({
		page,
	}) => {
		await openList(page, "member");
		await button(page, "Add a reminder").click();
		await expect(page.getByRole("heading", { level: 2, name: "Add a reminder" })).toBeVisible();
		await button(page, "Save").click();
		await expect(page.getByRole("heading", { name: "There is a problem" })).toBeVisible();
		await expect(page.getByText("Enter what to remember, like Cancel the trial.").first()).toBeVisible();
		await expect(page.getByText("Pick the day it is for.").first()).toBeVisible();

		await page.getByLabel("What to remember").fill("Polish the chandelier");
		await page.getByLabel("Day", { exact: true }).fill("2026-12-08");
		await button(page, "Save").click();
		await expect(page.getByText("Saved.").first()).toBeVisible();
		await expect(card(page, "Polish the chandelier")).toContainText("Due in 5 days");
		await expect(page.getByText("4 open, 1 done.")).toBeVisible();
	});

	test("#4419 a day that has gone by is refused on its field", async ({ page }) => {
		await openList(page, "admin");
		await button(page, "Add a reminder").click();
		await page.getByLabel("What to remember").fill("Too late");
		await page.getByLabel("Day", { exact: true }).fill("2026-12-02");
		await button(page, "Save").click();
		await expect(page.getByText("Pick today or a later day.").first()).toBeVisible();
	});

	test("#4420 changing a reminder opens the form filled in, and the new words show after saving", async ({
		page,
	}) => {
		await openList(page, "admin");
		await button(page, "Change: Renew the hearse parking permit").click();
		await expect(page.getByRole("heading", { level: 2, name: "Change this reminder" })).toBeVisible();
		await expect(page.getByLabel("What to remember")).toHaveValue("Renew the hearse parking permit");
		await expect(page.getByLabel("Day", { exact: true })).toHaveValue("2026-12-11");
		await page.getByLabel("What to remember").fill("Renew the parking permit");
		await button(page, "Save the changes").click();
		await expect(page.getByText("Saved.").first()).toBeVisible();
		await expect(card(page, "Renew the parking permit")).toContainText("Due in 8 days");
	});

	test("#4421 Mark done moves a reminder to Done and lowers the count; Put back returns it as due", async ({
		page,
	}) => {
		await openList(page, "member");
		await button(page, "Mark done: Call the crypt insurance guy").click();
		await expect(page.getByText("Marked done.").first()).toBeVisible();
		await expect(page.getByText("1 due or overdue.")).toBeVisible();
		await expect(card(page, "Call the crypt insurance guy")).toContainText("Done");
		await button(page, "Put back: Call the crypt insurance guy").click();
		await expect(page.getByText("Put back on the list.").first()).toBeVisible();
		await expect(page.getByText("2 due or overdue.")).toBeVisible();
		await expect(card(page, "Call the crypt insurance guy")).toContainText("Due today");
	});

	test("#4422 an overdue reminder stays on the list until it is ticked off", async ({ page }) => {
		await openList(page, "admin");
		await expect(card(page, "Cancel the cauldron-polish trial")).toContainText("Overdue by 5 days");
		await button(page, "Mark done: Cancel the cauldron-polish trial").click();
		await expect(page.getByText("Marked done.").first()).toBeVisible();
		await expect(page.getByText("1 due or overdue.")).toBeVisible();
	});

	test("#4423 Remove asks first: Keep it changes nothing, Yes removes the reminder", async ({ page }) => {
		await openList(page, "member");
		await button(page, "Remove: Renew the hearse parking permit").click();
		await expect(page.getByText("Remove this reminder?")).toBeVisible();
		await button(page, "Keep it: Renew the hearse parking permit").click();
		await expect(card(page, "Renew the hearse parking permit")).toBeVisible();
		await expect(page.getByText("Remove this reminder?")).toHaveCount(0);

		await button(page, "Remove: Renew the hearse parking permit").click();
		await button(page, "Yes, remove it: Renew the hearse parking permit").click();
		await expect(page.getByText("Removed.").first()).toBeVisible();
		await expect(card(page, "Renew the hearse parking permit")).toHaveCount(0);
		await expect(page.getByText("2 open, 1 done.")).toBeVisible();
	});

	test("#4424 a household with no reminders says how to start", async ({ page }) => {
		await openAs(page, "admin", "/reminders", "&reminders=empty");
		await expect(page.getByRole("heading", { level: 2, name: "No reminders yet" })).toBeVisible();
		await expect(page.getByText("Nothing due.")).toBeVisible();
		await expect(button(page, "Add a reminder")).toBeVisible();
	});

	test("#4426 the dashboard's Flags card lists what is due, in words and oldest first, and links to Reminders", async ({
		page,
	}) => {
		for (const who of PEOPLE) {
			await test.step(`as ${who}`, async () => {
				await openAs(page, who, "/dashboard", LIST);
				await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
				const due = page
					.getByRole("region", { name: "Flags", exact: true })
					.getByRole("region", { name: "Reminders due", exact: true });
				await expect(due).toBeVisible();
				const rows = due.getByRole("listitem");
				await expect(rows).toHaveCount(2);
				await expect(rows.nth(0)).toContainText("Overdue by 5 days");
				await expect(rows.nth(0)).toContainText("Cancel the cauldron-polish trial");
				await expect(rows.nth(1)).toContainText("Due today");
				await expect(rows.nth(1)).toContainText("Call the crypt insurance guy");
				// Coming and done ones aren't due, and nothing here ticks anything off.
				await expect(due).not.toContainText("Renew the hearse parking permit");
				await expect(due).not.toContainText("Return the library book on poisons");
				await expect(due.getByRole("button")).toHaveCount(0);
				await due.getByRole("link", { name: "Open Reminders" }).click();
				await expect(page).toHaveURL(/\/reminders/);
				await expect(page.getByRole("heading", { level: 1, name: "Reminders" })).toBeVisible();
			});
		}
	});

	test("#4427 the dashboard's Flags card has no Reminders due section when nothing is due", async ({
		page,
	}) => {
		await openAs(page, "admin", "/dashboard", "&reminders=empty");
		await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
		await expect(page.getByRole("region", { name: "Flags", exact: true })).toBeVisible();
		await expect(page.getByRole("region", { name: "Reminders due", exact: true })).toHaveCount(0);
	});
});
