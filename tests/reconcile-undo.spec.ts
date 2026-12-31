import { expect, test, type Page } from "@playwright/test";
import { openAs } from "./support/people";

/** The Undo fold, and opening it (and the Activity one). */
const undoCard = (page: Page) => page.locator("details.rec-undo");
const openUndo = (page: Page) => undoCard(page).locator("summary").click();
const activityFold = (page: Page) => page.locator("details.rec-activity-fold");
const openActivity = (page: Page) => activityFold(page).locator("summary").click();
const undoButton = (page: Page) => undoCard(page).getByRole("button", { name: "Undo the last reconcile" });

test.describe("Undo the last reconcile (wide screen)", { tag: ["@reconcile", "@desktop-only"] }, () => {
	test("#0240 the admin sees what the last run wrote and one button, and nothing is asked yet", async ({
		page,
	}) => {
		await openAs(page, "admin", "/reconcile");
		await openUndo(page);
		await expect(undoCard(page)).toContainText("it added 1 line and changed 1 line.");
		await expect(undoButton(page)).toBeVisible();
		await expect(page.getByRole("button", { name: /^Yes, undo it/ })).toHaveCount(0);
	});

	test("#0241 pressing it asks first, in words, and No, keep it changes nothing", async ({ page }) => {
		await openAs(page, "admin", "/reconcile");
		await openUndo(page);
		await undoButton(page).click();
		const question = page.getByRole("group", { name: "Undo the last reconcile?" });
		await expect(question).toContainText("The bank lines it added will not be added again as new lines");
		// The changed line was edited since, so the run has nothing it could change again: no note about that.
		await expect(question).not.toContainText("can change it again");
		await expect(question).toContainText("1 line was edited since, so it will be left alone.");
		await expect(question.getByRole("button", { name: /^Yes, undo it/ })).toBeVisible();
		await question.getByRole("button", { name: "No, keep it" }).click();
		await expect(question).toHaveCount(0);
		await expect(undoButton(page)).toBeVisible();
		await expect(page.getByText(/^Undone\./)).toHaveCount(0);
	});

	test("#0242 Yes, undo it says what was taken back and left alone, and the history says it was undone", async ({
		page,
	}) => {
		await openAs(page, "admin", "/reconcile");
		await openUndo(page);
		await undoButton(page).click();
		await page.getByRole("button", { name: /^Yes, undo it/ }).click();
		await expect(
			page
				.getByRole("status")
				.filter({ hasText: "Undone. 1 line taken back. 1 line was edited since, so it was left alone." }),
		).toBeVisible();
		await expect(undoButton(page)).toHaveCount(0);
		await expect(undoCard(page)).toContainText("Undone today");
		await page.getByText(/^History: every run/).click();
		await expect(page.locator("details.rec-history").getByText(/^Undone /)).toBeVisible();
	});

	test("#0243 with nothing to undo the card says why and has no button", async ({ page }) => {
		await openAs(page, "admin", "/reconcile", "&mock=noruns");
		await openUndo(page);
		await expect(undoCard(page)).toContainText("Reconcile hasn't added or changed anything yet");
		await expect(undoButton(page)).toHaveCount(0);
	});

	test("#0244 a run that was already undone offers nothing older", async ({ page }) => {
		await openAs(page, "admin", "/reconcile", "&mock=undone");
		await openUndo(page);
		await expect(undoCard(page)).toContainText("Undone ");
		await expect(undoButton(page)).toHaveCount(0);
	});

	test("#0245 the Activity list shows 25 changes in words, Show more adds the rest, and a filter narrows it", async ({
		page,
	}) => {
		await openAs(page, "admin", "/reconcile");
		await openActivity(page);
		const activity = activityFold(page);
		await expect(activity.getByText("Showing 25 of 32 changes.")).toBeVisible();
		await activity.getByRole("button", { name: "Show more" }).click();
		await expect(activity.getByText("Showing 32 of 32 changes.")).toBeVisible();
		await activity.getByRole("radio", { name: "Reconcile", exact: true }).check();
		await expect(activity.getByText(/^Showing \d+ of \d+ changes\.$/)).toBeVisible();
		await expect(activity.getByRole("listitem").filter({ hasText: "Ledger lines" })).toHaveCount(0);
	});

	test("#0246 the Activity list holds no amounts: who, what and when only", async ({ page }) => {
		await openAs(page, "admin", "/reconcile");
		await openActivity(page);
		const activity = activityFold(page);
		await expect(activity.getByText("Showing 25 of 32 changes.")).toBeVisible();
		expect(await activity.innerText()).not.toMatch(/\$\s?\d/);
	});

	test("#0247 the member sees neither the Undo card nor the Activity list", async ({ page }) => {
		await openAs(page, "member", "/reconcile");
		await expect(page.getByRole("heading", { level: 1, name: "This page is for the admin" })).toBeVisible();
		await expect(undoCard(page)).toHaveCount(0);
		await expect(activityFold(page)).toHaveCount(0);
	});
});

test.describe("Undo the last reconcile (phone)", { tag: ["@reconcile", "@iphone-only"] }, () => {
	test("#0248 on a phone Undo asks first, with buttons you can hit and no sideways scrolling", async ({
		page,
	}) => {
		await openAs(page, "admin", "/reconcile");
		await openUndo(page);
		await undoButton(page).scrollIntoViewIfNeeded();
		const ask = await undoButton(page).boundingBox();
		expect(ask?.height ?? 0).toBeGreaterThanOrEqual(44);
		await undoButton(page).click();
		for (const name of [/^Yes, undo it/, "No, keep it"]) {
			const box = await page.getByRole("button", { name }).boundingBox();
			expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
		}
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
		);
		expect(overflow).toBeLessThanOrEqual(0);
	});

	test("#0249 on a phone Yes, undo it answers in the card and the Activity list is folded away until opened", async ({
		page,
	}) => {
		await openAs(page, "admin", "/reconcile");
		await openUndo(page);
		await undoButton(page).click();
		await page.getByRole("button", { name: /^Yes, undo it/ }).click();
		await expect(page.getByRole("status").filter({ hasText: /^Undone\. 1 line taken back/ })).toBeVisible();
		const fold = activityFold(page);
		await expect(fold).not.toHaveAttribute("open", "");
		await fold.getByText("Activity: who changed what").click();
		await expect(fold.getByText(/^Showing \d+ of \d+ changes\.$/)).toBeVisible();
		await expect(fold.getByText("undid the last reconcile").first()).toBeVisible();
	});
});
