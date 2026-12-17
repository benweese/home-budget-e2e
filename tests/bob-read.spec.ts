import { expect, test } from "@playwright/test";
import { askBob } from "./support/bob";
import { openAs } from "./support/people";

// Ask Bob's plain read questions in the demo: the Insights page's numbers, the open warning flags, and why a flag was raised. The
// answers are the app's own words from its own numbers (no AI), with the same masking as the pages: another person's private
// envelope is "Private", amount shown, name never.

test.describe("Ask Bob: insights and flags", () => {
	test("#0320 'What are my insights?' answers from the Insights page's numbers", async ({ page }) => {
		await openAs(page, "admin", "/dashboard");
		const answer = await askBob(page, "What are my insights?");
		await expect(answer).toContainText("You have spent $113.00 so far this month");
		await expect(answer).toContainText("Graveside Grocer");
		await expect(answer).toContainText("Month by month: Sep");
		await expect(answer).not.toContainText("needs the real app");
	});

	test("#0321 the member's insights say 'a private envelope', never its name", async ({ page }) => {
		await openAs(page, "member", "/dashboard");
		const answer = await askBob(page, "What are my insights?");
		await expect(answer).toContainText("A private envelope is down $129.00");
		await expect(answer).not.toContainText(/train set/i);
		await openAs(page, "admin", "/dashboard");
		const admin = await askBob(page, "What are my insights?");
		await expect(admin).toContainText("Gomez's train set is down $129.00");
	});

	test("#0322 'Any flags?' lists the open flags, highest first", async ({ page }) => {
		await openAs(page, "admin", "/dashboard");
		const answer = await askBob(page, "Any flags?");
		await expect(answer).toContainText(/\d+ flags are open\./);
		await expect(answer).toContainText("Check soon: Envelope may run out on Thu, Dec 3.");
		await expect(answer).toContainText("Check soon: Bigger than usual on Wed, Dec 2.");
		await expect(answer).not.toContainText("needs the real app");
	});

	test("#0323 'Explain this flag' says which rule fired, what it compared and what would clear it", async ({
		page,
	}) => {
		await openAs(page, "admin", "/dashboard");
		const answer = await askBob(page, "Explain this flag");
		await expect(answer).toContainText("from money rule MR-244.");
		await expect(answer).toContainText("The rule flags a pace more than 10% over");
		await expect(answer).toContainText("It clears if the envelope held at least");
		await expect(answer).toContainText('It is rated "Check soon".');
	});

	test("#0324 'Why is there a flag on Dec 2?' explains the charge flag of that day", async ({ page }) => {
		await openAs(page, "admin", "/dashboard");
		const answer = await askBob(page, "Why is there a flag on Dec 2?");
		await expect(answer).toContainText("from money rule MR-240.");
		await expect(answer).toContainText("5.1x the usual");
		await expect(answer).toContainText("so this flag stops being raised after Wed, Dec 16.");
	});

	test("#0325 a day with no flag says so and lists what is open", async ({ page }) => {
		await openAs(page, "admin", "/dashboard");
		const answer = await askBob(page, "Why is there a flag on Dec 28?");
		await expect(answer).toContainText("No open flag matches that.");
		await expect(answer).toContainText("The open flags are:");
		await expect(answer).not.toContainText("money rule");
	});

	test("#0326 the member's flags never name the admin's private envelope", async ({ page }) => {
		await openAs(page, "member", "/dashboard");
		const answer = await askBob(page, "Any flags?");
		await expect(answer).toContainText(/\d+ flags are open\./);
		await expect(answer).not.toContainText(/train set/i);
		const why = await askBob(page, "Why is there a flag on Dec 3?");
		await expect(why).toContainText("from money rule MR-24");
		await expect(why).not.toContainText(/train set/i);
	});
});
