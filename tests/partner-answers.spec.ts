import { check, envelopeCard, NOW, openSpend, verdict } from "./support/partner";
import { expect, test } from "./support/fixtures";

// Partner's page, "Can I spend this?": every answer, on a phone and on a desktop. These tests only read (Check never
// writes), so they share one local Worker per Playwright worker. The numbers are the seeded Addams household's
// Thursday, Dec 3, with the clock pinned in the address.
test.describe("Partner's page: the answers", { tag: "@partner" }, () => {
	test.beforeEach(async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.thursday });
	});

	test("#0013 Yes: a small purchase inside the envelope says what is left", async ({ page }) => {
		await check(page, { amount: "5", what: "wool socks", envelope: "Groceries" });
		await expect(verdict(page, "Yes")).toBeVisible();
		await expect(page.getByText("Groceries: $122.60 left after this.")).toBeVisible();
		await expect(page.getByRole("button", { name: "Add it" })).toBeVisible();
	});

	test("#0014 Ask Gomez: a dip the mortgage pot can cover, with a text link to the admin", async ({
		page,
	}) => {
		await check(page, { amount: "6000", what: "piano lessons", day: "2026-12-10" });
		await expect(verdict(page, "Ask Gomez")).toBeVisible();
		await expect(
			page.getByText("You'd need $659.10 from the mortgage pot by Sun, Dec 13. Ask Gomez first."),
		).toBeVisible();
		const text = page.getByRole("link", { name: "Text Gomez" });
		await expect(text).toBeVisible();
		await expect(text).toHaveAttribute("href", /^sms:[^?]+\?&body=/);
		await expect(page.getByText("Message: Can I spend $6,000.00 on piano lessons?")).toBeVisible();
	});

	test(
		"#0015 Ask Gomez on a phone: Copy message is left out (the text link is the way)",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await check(page, { amount: "6000", what: "piano lessons", day: "2026-12-10" });
			await expect(page.getByRole("link", { name: "Text Gomez" })).toBeVisible();
			await expect(page.getByRole("button", { name: "Copy message" })).toBeHidden();
		},
	);

	test(
		"#0016 Ask Gomez on a desktop: Copy message is offered beside the text link",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await check(page, { amount: "6000", what: "piano lessons", day: "2026-12-10" });
			await expect(page.getByRole("link", { name: "Text Gomez" })).toBeVisible();
			await expect(page.getByRole("button", { name: "Copy message" })).toBeVisible();
		},
	);

	test("#0017 No: too low while the mortgage money is locked, and Add it is still offered", async ({
		page,
	}) => {
		await check(page, { amount: "3900", what: "pool table" });
		await expect(verdict(page, "No")).toBeVisible();
		await expect(
			page.getByText("Not right now. It would leave the account too low while the mortgage money is locked."),
		).toBeVisible();
		await expect(page.getByRole("button", { name: "Add it" })).toBeVisible();
	});

	test("#0018 Unknown: a day beyond what the budget covers says to ask the admin", async ({ page }) => {
		await check(page, { amount: "5", what: "spring seeds", day: "2027-03-20" });
		await expect(verdict(page, "Unknown")).toBeVisible();
		await expect(page.getByText("The budget isn't set up that far ahead yet. Ask Gomez.")).toBeVisible();
		await expect(page.getByRole("link", { name: "Text Gomez" })).toBeVisible();
	});

	test("#0019 Over the envelope: offers to take the extra from each envelope that can cover it", async ({
		page,
	}) => {
		await check(page, { amount: "150", what: "party food", envelope: "Groceries" });
		await expect(verdict(page, "Over the envelope")).toBeVisible();
		await expect(
			page.getByText("Groceries has $127.60 left, $22.40 short. Pull $22.40 from another envelope?"),
		).toBeVisible();
		const offers = page.getByRole("group", { name: "Move money from another envelope" });
		await expect(
			offers.getByRole("button", { name: "Yes, take $22.40 from Shopping ($58.00 left)" }),
		).toBeVisible();
		await expect(
			offers.getByRole("button", { name: "Yes, take $22.40 from Eating out ($48.50 left)" }),
		).toBeVisible();
		await expect(offers.getByRole("button", { name: "No thanks" })).toBeVisible();
		// Only the two weekly envelopes that can cover the $22.40 are offered: not Groceries itself, not the custom ones.
		await expect(offers.getByRole("button", { name: /^Yes, take/ })).toHaveCount(2);
		await expect(offers.getByRole("button", { name: /Groceries|Fester|Private/ })).toHaveCount(0);
		// Nothing can be added until the offer is answered.
		await expect(page.getByRole("button", { name: "Add it" })).toBeHidden();
	});

	test("#0020 Pull offer, accepted: the answer says what moves and Add it comes back", async ({ page }) => {
		await check(page, { amount: "150", what: "party food", envelope: "Groceries" });
		await page.getByRole("button", { name: "Yes, take $22.40 from Shopping ($58.00 left)" }).click();
		await expect(page.getByRole("button", { name: /^Yes, take/ })).toHaveCount(0);
		await expect(page.getByText("Okay: $22.40 moves from Shopping to Groceries")).toBeVisible();
		await expect(page.getByRole("button", { name: "Add it" })).toBeVisible();
		// Checking never moves money: the cards still show this week's numbers.
		await expect(envelopeCard(page, "Shopping")).toContainText("$58.00 left");
		await expect(envelopeCard(page, "Groceries")).toContainText("$127.60 left");
	});

	test("#0021 Pull offer, declined: the answer becomes Yes and nothing is pulled", async ({ page }) => {
		await check(page, { amount: "150", what: "party food", envelope: "Groceries" });
		await page.getByRole("button", { name: "No thanks" }).click();
		await expect(verdict(page, "Yes")).toBeVisible();
		await expect(page.getByRole("button", { name: /^Yes, take/ })).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Add it" })).toBeVisible();
	});

	test("#0053 Over the envelope by more than any envelope has: no pull is offered", async ({ page }) => {
		// $200 is $72.40 over Groceries; Shopping has $58.00 and Eating out $48.50, so neither can cover it.
		await check(page, { amount: "200", what: "party food", envelope: "Groceries" });
		await expect(page.getByRole("button", { name: /^Yes, take/ })).toHaveCount(0);
		await expect(page.getByRole("button", { name: "No thanks" })).toHaveCount(0);
		await expect(page.getByText("It's $72.40 more than Groceries has left this week")).toBeVisible();
	});
});
