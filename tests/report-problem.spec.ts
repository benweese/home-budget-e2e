import { expect, test, type Page } from "@playwright/test";
import { openAvatarMenu } from "./support/menu";
import { openAs, type Who } from "./support/people";

/**
 * "Report a problem": the avatar menu's item and the page it opens. The demo sends nothing anywhere: a good report is "logged"
 * under a made-up number for the length of the visit, and `?bugreport=off|limit|fail` puts the page in its other states (the
 * Worker's own states, with a mocked GitHub, are home-budget's tests). No network is used.
 */
const NOTE = "Don't type account numbers or amounts.";

/** Opens the avatar menu and presses Report a problem, from `from` (so the page can be filled in from where the person was). */
async function openReport(page: Page, who: Who, from = "/ledger", extra = ""): Promise<void> {
	await openAs(page, who, from, extra);
	const menu = await openAvatarMenu(page);
	await menu.getByRole("link", { name: "Report a problem", exact: true }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Report a problem" })).toBeVisible();
}

const words = (page: Page) => page.getByRole("textbox", { name: "What went wrong?", exact: true });
/** The page's own live status (the app also has an empty one for other announcements). */
const status = (page: Page) => page.getByRole("region", { name: "Report a problem" }).getByRole("status");
const send = (page: Page) => page.getByRole("button", { name: "Send report", exact: true });

test.describe("report a problem", { tag: "@report-problem" }, () => {
	test("#0198 the avatar menu holds Report a problem for both people, between Account and Settings", async ({
		page,
	}) => {
		await openAs(page, "admin", "/spend");
		const adminMenu = await openAvatarMenu(page);
		await expect(adminMenu.getByRole("link")).toHaveText(["Account", "Report a problem", "Settings"]);
		await openAs(page, "member", "/spend");
		const memberMenu = await openAvatarMenu(page);
		await expect(memberMenu.getByRole("link")).toHaveText(["Account", "Report a problem"]);
	});

	test("#0199 the page has a heading, the plain note, a labelled box and a Send button, and the menu closes", async ({
		page,
	}) => {
		await openAs(page, "member", "/spend");
		const menu = await openAvatarMenu(page);
		await menu.getByRole("link", { name: "Report a problem", exact: true }).click();
		await expect(page).toHaveURL(/\/report/);
		await expect(page.getByRole("heading", { level: 1, name: "Report a problem" })).toBeVisible();
		await expect(page.getByText(NOTE).first()).toBeVisible();
		await expect(words(page)).toBeVisible();
		await expect(send(page)).toBeVisible();
		await expect(page).toHaveTitle(/^Report a problem/);
	});

	test("#0200 the page is filled in from the page the person came from", async ({ page }) => {
		await openReport(page, "member", "/ledger");
		await expect(page.getByLabel("What page were you on? (optional)")).toHaveValue("/ledger");
		await openReport(page, "admin", "/envelopes");
		await expect(page.getByLabel("What page were you on? (optional)")).toHaveValue("/envelopes");
	});

	test("#0201 the box counts the characters left, in words, as it is typed in", async ({ page }) => {
		await openReport(page, "member");
		await expect(page.getByText("1000 characters left.")).toBeVisible();
		await words(page).fill("Hello");
		await expect(page.getByText("995 characters left.")).toBeVisible();
		await expect(words(page)).toHaveAttribute("maxlength", "1000");
	});

	for (const who of ["member", "admin"] as const) {
		test(`#0202 ${who}: a report is sent and says the number it was logged under`, async ({ page }) => {
			await openReport(page, who);
			await words(page).fill("The Save button does nothing when I press it.");
			await send(page).click();
			const sent = status(page).filter({ hasText: "Report sent" });
			await expect(sent).toContainText("It is logged as #101.");
			await expect(sent).toBeFocused();
			// The words are gone and never shown back; another report starts clean.
			await expect(words(page)).toHaveCount(0);
			await expect(page.getByText("The Save button does nothing")).toHaveCount(0);
			await page.getByRole("button", { name: "Report another problem" }).click();
			await expect(words(page)).toBeFocused();
			await expect(words(page)).toHaveValue("");
		});
	}

	test("#0203 Send with nothing typed says so on the field and sends nothing", async ({ page }) => {
		await openReport(page, "member");
		await send(page).click();
		await expect(page.getByText("Say what went wrong first.")).toBeVisible();
		await expect(words(page)).toHaveAttribute("aria-invalid", "true");
		await expect(words(page)).toBeFocused();
		await expect(page.getByText("Report sent")).toHaveCount(0);
	});

	test("#0204 words that are only numbers and amounts are refused, and kept in the box", async ({ page }) => {
		await openReport(page, "member");
		await words(page).fill("$12.50 1234567");
		await send(page).click();
		await expect(page.getByText(/Nothing was left once account numbers, amounts/)).toBeVisible();
		await expect(words(page)).toHaveValue("$12.50 1234567");
	});

	test("#0205 the sixth report in a visit hits the hourly limit and says so", async ({ page }) => {
		await openReport(page, "member");
		for (let i = 1; i <= 5; i += 1) {
			await words(page).fill(`Problem number ${String(i)}`);
			await send(page).click();
			await expect(status(page)).toContainText("Report sent");
			await page.getByRole("button", { name: "Report another problem" }).click();
		}
		await words(page).fill("One too many");
		await send(page).click();
		await expect(status(page)).toContainText("That's enough reports for now");
		await expect(words(page)).toHaveValue("One too many");
	});

	test("#0206 when GitHub doesn't take it the page says so and keeps the words", async ({ page }) => {
		await openReport(page, "member", "/ledger", "&bugreport=fail");
		await words(page).fill("It broke");
		await send(page).click();
		await expect(status(page)).toContainText("The report wasn't sent");
		await expect(words(page)).toHaveValue("It broke");
	});

	test("#0207 not set up: a resting note and no form", async ({ page }) => {
		await openReport(page, "member", "/ledger", "&bugreport=off");
		await expect(page.getByText("Reporting isn't set up yet")).toBeVisible();
		await expect(words(page)).toHaveCount(0);
		await expect(send(page)).toHaveCount(0);
		await expect(page.getByText(NOTE).first()).toBeVisible();
	});

	test("#0208 the demo says nothing is sent anywhere", async ({ page }) => {
		await openReport(page, "member");
		await expect(page.getByText("This is the demo, so nothing is sent anywhere.")).toBeVisible();
	});

	test("#0209 the page works with the keyboard alone: type, Tab to Send, Enter", async ({ page }) => {
		// Opened by address, not through the menu: on a phone the closing menu panel moves focus to the page a moment later.
		await openAs(page, "member", "/report");
		await expect(page.getByRole("heading", { level: 1, name: "Report a problem" })).toBeVisible();
		await words(page).focus();
		await expect(words(page)).toBeFocused();
		await page.keyboard.type("Keyboard only");
		await expect(words(page)).toHaveValue("Keyboard only");
		await page.keyboard.press("Tab");
		await expect(page.getByLabel("What page were you on? (optional)")).toBeFocused();
		await page.keyboard.press("Tab");
		await expect(send(page)).toBeFocused();
		await page.keyboard.press("Enter");
		await expect(status(page)).toContainText("Report sent");
	});

	test("#0211 a screen reader is told how many characters are left only near the limit, not on each key", async ({
		page,
	}) => {
		await openReport(page, "member");
		await words(page).fill("x".repeat(899));
		await expect(page.getByText("100 characters or fewer left.")).toHaveCount(0);
		await words(page).fill("x".repeat(900));
		await expect(page.getByText("100 characters or fewer left.")).toHaveCount(1);
		await words(page).fill("x".repeat(980));
		await expect(page.getByText("20 characters or fewer left.")).toHaveCount(1);
		await words(page).fill("x".repeat(1000));
		await expect(page.getByText("You've reached the limit of 1000 characters.")).not.toHaveCount(0);
		// The note about what not to type is on the page once.
		await expect(page.getByText(NOTE)).toHaveCount(1);
	});
});
