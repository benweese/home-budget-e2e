import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectAnswer } from "./support/answers";
import { openSuggestions } from "./support/bob";
import { check, openAs, spendReady } from "./support/people";

// The Ask Bob box docked at the top of Can I spend this?, the Dashboard, the Ledger and Envelopes (not on Ask Bob's own page).
// The demo answers from the app's own numbers (no AI): a suggested question, or a plain "Can I spend $12.50?". The wording of an
// answer is the app's and changes (the demo's insights answers arrive with a newer build), so these tests check what the box does
// (what it shows, where focus goes, what a keyboard can reach) and read an answer only where a spec has to. Each test runs on the
// phone (402px) and desktop projects alike; the 320px check is phone-only.

/** The box: a region named "Ask Bob" (the page's own phone tab and sidebar link are links, never a region). */
const dock = (page: Page): Locator => page.getByRole("region", { name: "Ask Bob" });
const field = (page: Page): Locator => dock(page).getByRole("textbox", { name: "Ask Bob" });
const askButton = (page: Page): Locator => dock(page).getByRole("button", { name: "Ask", exact: true });
const closeButton = (page: Page): Locator => dock(page).getByRole("button", { name: "Close Bob's answer" });
/** The box's status region: in the page before it has words, so an answer that lands in it is announced. */
const status = (page: Page): Locator => dock(page).getByRole("status");
const fold = (page: Page): Locator => dock(page).getByText("Suggested questions", { exact: true });
const firstSuggestion = (page: Page): Locator =>
	dock(page).locator(".bob-chip-list").getByRole("button").first();

/** Types a question and presses Ask. */
async function ask(page: Page, question: string): Promise<void> {
	await field(page).fill(question);
	await askButton(page).click();
	await expect(status(page).getByText(question, { exact: true })).toBeVisible();
}

/** What Bob's answer says: the status region without the "You asked" half. */
async function bobSaid(page: Page): Promise<string> {
	return (await status(page).locator(".bob-msg--bob").innerText()).trim();
}

test.describe("the Ask Bob box at the top of a page", { tag: "@ask-bob-dock" }, () => {
	test("#0380 it sits under the heading of the four pages that have it: a named field, Ask, a hint and the questions shut", async ({
		page,
	}) => {
		for (const path of ["/spend", "/dashboard", "/ledger", "/envelopes"]) {
			await openAs(page, "admin", path);
			await expect(dock(page), path).toBeVisible();
			await expect(field(page), path).toBeVisible();
			await expect(field(page), path).toBeEmpty();
			await expect(askButton(page), path).toBeVisible();
			await expect(field(page), path).toHaveAccessibleDescription(/never approves a purchase/);
			// Nothing has been asked: the status region is there, with no words in it, and the questions are folded away.
			await expect(status(page), path).toBeEmpty();
			await expect(fold(page), path).toBeVisible();
			await expect(firstSuggestion(page), path).toBeHidden();
			// Under the page's heading (DOM order is the focus order, so the box comes before what the page draws after it).
			const heading = await page.getByRole("heading", { level: 1 }).first().boundingBox();
			const box = await dock(page).boundingBox();
			expect(heading === null || box === null ? Number.NaN : box.y, path).toBeGreaterThanOrEqual(
				heading?.y ?? Number.POSITIVE_INFINITY,
			);
		}
		// Ask Bob's own page has the whole conversation, so no second box.
		await openAs(page, "admin", "/bob");
		await expect(dock(page)).toHaveCount(0);
	});

	test("#0381 asking 'what are my insights' puts the question and Bob's reply in the box, and the cursor stays on the field", async ({
		page,
	}) => {
		await openAs(page, "admin", "/spend");
		await spendReady(page);
		await ask(page, "what are my insights");
		// Bob replied, and not with a failure. What he says is the app's (the demo's own words today, the Insights page's numbers
		// in a newer build), so this checks only that there is a reply.
		await expect(status(page).locator(".bob-msg--bob")).toBeVisible();
		expect(await bobSaid(page)).not.toBe("");
		await expect(dock(page).getByText("Couldn't reach Bob")).toHaveCount(0);
		// The field is empty and ready for the next question, and it has the cursor (the Ask button does not keep it).
		await expect(field(page)).toBeEmpty();
		await expect(field(page)).toBeFocused();
		// What to do next is offered: carry on in Ask Bob, or close the answer.
		await expect(dock(page).getByRole("link", { name: "Keep talking in Ask Bob" })).toBeVisible();
		await expect(closeButton(page)).toBeVisible();
	});

	test(
		"#0382 'can I spend $20 at the grocery store' is answered with the purchase checked, and the page's own check agrees",
		{ tag: "@warning" },
		async ({ page }) => {
			await openAs(page, "admin", "/spend");
			await spendReady(page);
			await ask(page, "can I spend $20 at the grocery store");
			const said = await bobSaid(page);
			expect(said, "Bob names the purchase he checked").toContain("$20.00");
			// Bob only looks things up: he never writes anything.
			expect(said).toMatch(/nothing was added or moved/i);
			const bobYes = /says yes/i.test(said);
			// The same purchase through the page's own form gets a Yes too: Bob and the card must never disagree. A Yes from Bob
			// where the card does not say Yes is a wrong Yes, so it is checked after the card (which sorts a wrong answer by its
			// class: a wrong Yes fails, a wrong Ask or No is a warning).
			await check(page, { amount: "20", note: "grocery store", envelope: "Groceries" });
			const cardYes = await expectAnswer(page, "yes");
			expect(!bobYes || cardYes, "Bob said yes but the page's own check did not").toBe(true);
			// The box still holds Bob's answer after the page was used.
			await expect(
				status(page).getByText("can I spend $20 at the grocery store", { exact: true }),
			).toBeVisible();
		},
	);

	test("#0383 a keyboard alone: type and Enter, Tab to Close, back to the field; open the questions and ask one", async ({
		page,
	}) => {
		await openAs(page, "admin", "/spend");
		await spendReady(page);
		await field(page).focus();
		await expect(field(page)).toBeFocused();
		await page.keyboard.type("what are my insights");
		await page.keyboard.press("Enter");
		await expect(status(page).getByText("what are my insights", { exact: true })).toBeVisible();
		// Enter asked from the field, and focus never left it.
		await expect(field(page)).toBeFocused();
		// Tab order is the page order: the Ask button, then the answer's link and Close button.
		await page.keyboard.press("Tab");
		await expect(askButton(page)).toBeFocused();
		await page.keyboard.press("Tab");
		await expect(dock(page).getByRole("link", { name: "Keep talking in Ask Bob" })).toBeFocused();
		await page.keyboard.press("Tab");
		await expect(closeButton(page)).toBeFocused();
		await page.keyboard.press("Enter");
		// Closing sends focus back to the field, so the next question can be typed at once.
		await expect(status(page)).toBeEmpty();
		await expect(field(page)).toBeFocused();
		// The suggested questions: Tab to the fold's summary, Enter opens it, Tab to the first question, Enter asks it.
		await page.keyboard.press("Tab");
		await expect(askButton(page)).toBeFocused();
		await page.keyboard.press("Tab");
		await page.keyboard.press("Enter");
		await expect(firstSuggestion(page)).toBeVisible();
		await page.keyboard.press("Tab");
		await expect(firstSuggestion(page)).toBeFocused();
		const question = (await firstSuggestion(page).innerText()).trim();
		await page.keyboard.press("Enter");
		await expect(status(page).getByText(question, { exact: true })).toBeVisible();
		await expect(firstSuggestion(page)).toBeFocused();
	});

	test("#0384 Ask with nothing typed says so on the field and keeps the cursor there; typing clears it", async ({
		page,
	}) => {
		await openAs(page, "admin", "/dashboard");
		await expect(askButton(page)).toBeVisible();
		await askButton(page).click();
		await expect(dock(page).getByText("Type a question first.")).toBeVisible();
		await expect(field(page)).toBeFocused();
		await expect(field(page)).toHaveAttribute("aria-invalid", "true");
		await expect(field(page)).toHaveAccessibleDescription(/Type a question first\./);
		await expect(status(page)).toBeEmpty();
		await field(page).fill("when is payday");
		await expect(dock(page).getByText("Type a question first.")).toHaveCount(0);
		await expect(field(page)).not.toHaveAttribute("aria-invalid", "true");
	});

	test("#0385 a suggested question: open the fold, press one, its answer shows and the question keeps the cursor", async ({
		page,
	}) => {
		await openAs(page, "member", "/ledger");
		await expect(dock(page)).toBeVisible();
		await fold(page).click();
		const suggestion = firstSuggestion(page);
		await expect(suggestion).toBeVisible();
		const question = (await suggestion.innerText()).trim();
		await suggestion.click();
		await expect(status(page).getByText(question, { exact: true })).toBeVisible();
		await expect(status(page).locator(".bob-msg--bob")).toBeVisible();
		expect(await bobSaid(page)).not.toBe("");
		await expect(suggestion).toBeFocused();
		// "Keep talking in Ask Bob" carries on in the full page.
		await dock(page).getByRole("link", { name: "Keep talking in Ask Bob" }).click();
		await expect(page).toHaveURL(/\/bob(\?|$)/);
		await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	});

	test("#5327 Ask Bob's own page keeps the same questions shut until asked for", async ({ page }) => {
		await openAs(page, "member", "/bob");
		const suggestion = page.getByRole("button", { name: "When is the next payday?" });
		await expect(page.locator("summary", { hasText: "Suggested questions" })).toBeVisible();
		await expect(suggestion).toBeHidden();
		await openSuggestions(page);
		await suggestion.click();
		await expect(page.getByRole("log").getByText("When is the next payday?", { exact: true })).toBeVisible();
	});

	test("#0386 Close takes the answer away and puts the cursor back on the field", async ({ page }) => {
		await openAs(page, "admin", "/envelopes");
		await expect(dock(page)).toBeVisible();
		await ask(page, "when is payday");
		await expect(closeButton(page)).toBeVisible();
		await closeButton(page).click();
		await expect(status(page)).toBeEmpty();
		await expect(closeButton(page)).toHaveCount(0);
		await expect(field(page)).toBeFocused();
	});

	test(
		"#0387 at 320px and at the largest text the box and its answer never scroll the page sideways",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 700 });
			await openAs(page, "admin", "/spend");
			await spendReady(page);
			await ask(page, "can I spend $20 at the grocery store");
			await fold(page).click();
			const sideways = (): Promise<number> =>
				page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
			expect(await sideways(), "320px, 100% text").toBeLessThanOrEqual(0);
			await page.evaluate(() => {
				document.documentElement.style.setProperty("font-size", "300%", "important");
			});
			await expect(askButton(page)).toBeVisible();
			expect(await sideways(), "320px, 300% text").toBeLessThanOrEqual(0);
		},
	);
});

// Accessibility is never weighted: no spend tag, no `expectAnswer`, every axe check a hard fail. The answer is read with a plain
// locator.
test.describe("the Ask Bob box: accessibility", { tag: ["@ask-bob-dock", "@a11y"] }, () => {
	test("#0388 no automated violations with the box at rest, with the questions open, and with an answer shown", async ({
		page,
	}) => {
		await openAs(page, "admin", "/spend");
		await spendReady(page);
		await expect(dock(page)).toBeVisible();
		await expectNoA11yViolations(page);
		await fold(page).click();
		await expect(firstSuggestion(page)).toBeVisible();
		await expectNoA11yViolations(page);
		await ask(page, "can I spend $20 at the grocery store");
		await expect(status(page).locator(".bob-msg--bob")).toContainText("$20.00");
		await expectNoA11yViolations(page);
	});

	test("#0389 no automated violations with the empty-question mistake, and with the box on the Ledger", async ({
		page,
	}) => {
		await openAs(page, "member", "/dashboard");
		await askButton(page).click();
		await expect(dock(page).getByText("Type a question first.")).toBeVisible();
		await expectNoA11yViolations(page);
		await openAs(page, "admin", "/ledger");
		await expect(dock(page)).toBeVisible();
		await ask(page, "when is payday");
		await expectNoA11yViolations(page);
	});
});
