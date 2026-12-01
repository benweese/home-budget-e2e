import {
	check,
	envelopeCard,
	moveForm,
	NOW,
	apiSnapshot,
	openSpend,
	secondContext,
	recentRow,
	recentlyAdded,
	verdict,
} from "./support/partner";
import { expect, testWrites as test } from "./support/fixtures";

// Partner's page, the presses that write: Add it, a pull, Log it anyway and a past-week purchase. Each test gets its own
// Worker and its own copy of the seeded database (see support/fixtures.ts), so none of them can see another's writes.
test.describe("Partner's page: adding", { tag: "@partner" }, () => {
	test.beforeEach(async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.thursday });
	});

	test("#0022 Add it: says what was added, lists it under Recently added and lowers the envelope", async ({
		page,
	}) => {
		await check(page, { amount: "5", what: "wool socks", envelope: "Groceries" });
		await page.getByRole("button", { name: "Add it" }).click();
		await expect(page.getByText('Added $5.00 for "wool socks" on Thu, Dec 3')).toBeVisible();
		await expect(recentRow(page, "wool socks")).toContainText("$5.00");
		await expect(recentRow(page, "wool socks")).toContainText("Groceries");
		await expect(envelopeCard(page, "Groceries")).toContainText("$122.60 left");
		// It is in the database, not just on the screen.
		await page.reload();
		await expect(recentRow(page, "wool socks")).toBeVisible();
		await expect(envelopeCard(page, "Groceries")).toContainText("$122.60 left");
	});

	test("#0023 Add it after taking from another envelope: both envelopes change", async ({ page }) => {
		await check(page, { amount: "150", what: "party food", envelope: "Groceries" });
		await page.getByRole("button", { name: "Yes, take $22.40 from Shopping ($58.00 left)" }).click();
		await page.getByRole("button", { name: "Add it" }).click();
		await expect(page.getByText('Added $150.00 for "party food" on Thu, Dec 3')).toBeVisible();
		await expect(envelopeCard(page, "Groceries")).toContainText("$0.00 left");
		await expect(envelopeCard(page, "Shopping")).toContainText("$35.60 left");
		await expect(recentRow(page, "party food")).toBeVisible();
	});

	test("#0024 Log it anyway: a No still lets the money be logged once she says it is spent", async ({
		page,
	}) => {
		await check(page, { amount: "3900", what: "pool table" });
		await expect(verdict(page, "No")).toBeVisible();
		await page.getByRole("button", { name: "Add it" }).click();
		await expect(page.getByText("Already spent it? Log it anyway?")).toBeVisible();
		// Nothing is written until she confirms.
		await expect(recentRow(page, "pool table")).toHaveCount(0);
		await page.getByRole("button", { name: "Log it anyway" }).click();
		await expect(page.getByText('Added $3,900.00 for "pool table" on Thu, Dec 3')).toBeVisible();
		await expect(recentRow(page, "pool table")).toBeVisible();
	});

	test("#0025 a purchase from the past week goes in that week, not this one", async ({ page }) => {
		await check(page, { amount: "5", what: "tea tin", envelope: "Groceries", day: "2026-11-30" });
		await expect(verdict(page, "Yes")).toBeVisible();
		await expect(page.getByText("It goes in Groceries for the week of Tue, Nov 24.")).toBeVisible();
		await page.getByRole("button", { name: "Add it" }).click();
		await expect(page.getByText('Added $5.00 for "tea tin" on Mon, Nov 30')).toBeVisible();
		await expect(recentRow(page, "tea tin")).toContainText("Mon, Nov 30");
		// This week's envelope is untouched.
		await expect(envelopeCard(page, "Groceries")).toContainText("$127.60 left");
		await page.reload();
		await expect(recentRow(page, "tea tin")).toContainText("Mon, Nov 30");
		await expect(envelopeCard(page, "Groceries")).toContainText("$127.60 left");
	});

	test("#0052 Add it after No thanks: the money is added where it was checked and nothing is pulled", async ({
		page,
	}) => {
		await check(page, { amount: "150", what: "party food", envelope: "Groceries" });
		await page.getByRole("button", { name: "No thanks" }).click();
		await page.getByRole("button", { name: "Add it" }).click();
		await expect(page.getByText('Added $150.00 for "party food" on Thu, Dec 3')).toBeVisible();
		await expect(recentRow(page, "party food")).toBeVisible();
		// No money moved between envelopes: Shopping and Eating out keep what they had.
		await expect(envelopeCard(page, "Shopping")).toContainText("$58.00 left");
		await expect(envelopeCard(page, "Eating out")).toContainText("$48.50 left");
		await page.reload();
		await expect(envelopeCard(page, "Shopping")).toContainText("$58.00 left");
		await expect(envelopeCard(page, "Eating out")).toContainText("$48.50 left");
	});
});

test.describe("Partner's page: Needs a note", { tag: "@partner" }, () => {
	test.beforeEach(async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.thursday });
	});

	test("#0026 Save note on a locked Venmo payment: the note is saved and the row leaves", async ({
		page,
	}) => {
		const notes = page.getByRole("region", { name: "Needs a note" });
		// Only the two Venmo payments with no real words: the one with a note and the one over 45 days old are left out.
		await expect(notes.getByRole("listitem")).toHaveCount(2);
		const sent = notes.getByLabel("What was the Venmo payment for? (sent $20.00 on Sat, Nov 28)");
		await sent.fill("swim goggles");
		await page.getByRole("button", { name: /^Save note for Venmo, sent \$20\.00 on Sat, Nov 28/ }).click();
		await expect(notes.getByText("Saved: Venmo - swim goggles")).toBeVisible();
		await expect(notes.getByRole("listitem")).toHaveCount(1);
		await page.reload();
		await expect(notes.getByRole("listitem")).toHaveCount(1);
		await expect(notes.getByRole("textbox", { name: /received \$65\.00/ })).toBeVisible();
		// What is stored: the app's words for it, "Venmo - <what>", on that one payment and no other.
		const { ledger } = await apiSnapshot(page, { as: "morticia", now: NOW.thursday });
		expect(ledger.entries.find((e) => e.id === "pay-locked")?.note).toBe("Venmo - swim goggles");
		expect(ledger.entries.find((e) => e.id === "pay-received")?.note).toBe("Venmo payment");
	});
});

test.describe("Partner's page: moving money", { tag: "@partner" }, () => {
	test.beforeEach(async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.thursday });
	});

	test("#0027 Move money: the two envelopes change by the amount and it stays after a reload", async ({
		page,
	}) => {
		const form = moveForm(page);
		await form.getByLabel("From envelope").selectOption({ label: "Shopping, $58.00 left" });
		await form.getByLabel("To envelope").selectOption({ label: "Groceries" });
		await form.getByLabel("How much to move?").fill("10");
		await form.getByRole("button", { name: "Move money" }).click();
		await expect(page.getByText("Moved $10.00 from Shopping to Groceries.")).toBeVisible();
		await expect(envelopeCard(page, "Shopping")).toContainText("$48.00 left");
		await expect(envelopeCard(page, "Groceries")).toContainText("$137.60 left");
		await page.reload();
		await expect(envelopeCard(page, "Shopping")).toContainText("$48.00 left");
		await expect(envelopeCard(page, "Groceries")).toContainText("$137.60 left");
	});

	test("#0028 Move money refused: more than the envelope has left changes nothing", async ({ page }) => {
		const form = moveForm(page);
		await form.getByLabel("From envelope").selectOption({ label: "Shopping, $58.00 left" });
		await form.getByLabel("To envelope").selectOption({ label: "Groceries" });
		await form.getByLabel("How much to move?").fill("60");
		await form.getByRole("button", { name: "Move money" }).click();
		await expect(form.getByText("Shopping only has $58.00 left.")).toBeVisible();
		await expect(envelopeCard(page, "Shopping")).toContainText("$58.00 left");
		await expect(envelopeCard(page, "Groceries")).toContainText("$127.60 left");
	});

	test("#0029 Move money refused by the server: a second page that moved the money first wins", async ({
		page,
		browser,
		baseURL,
	}, testInfo) => {
		// A second tab (same person) takes all but $8.00 out of Shopping while this page still shows $58.00.
		const other = await secondContext(browser, testInfo, baseURL);
		try {
			const second = await other.newPage();
			await openSpend(second, { as: "morticia", now: NOW.thursday });
			const there = moveForm(second);
			await there.getByLabel("From envelope").selectOption({ label: "Shopping, $58.00 left" });
			await there.getByLabel("To envelope").selectOption({ label: "Groceries" });
			await there.getByLabel("How much to move?").fill("50");
			await there.getByRole("button", { name: "Move money" }).click();
			await expect(second.getByText("Moved $50.00 from Shopping to Groceries.")).toBeVisible();
		} finally {
			await other.close();
		}
		const form = moveForm(page);
		await form.getByLabel("From envelope").selectOption({ label: "Shopping, $58.00 left" });
		await form.getByLabel("To envelope").selectOption({ label: "Eating out" });
		await form.getByLabel("How much to move?").fill("20");
		await form.getByRole("button", { name: "Move money" }).click();
		await expect(form.getByText("Couldn't move that")).toBeVisible();
		await expect(form.getByText("Shopping doesn't have that much left.")).toBeVisible();
		// The page read the numbers again, so the cards now tell the truth.
		await expect(envelopeCard(page, "Shopping")).toContainText("$8.00 left");
		await expect(envelopeCard(page, "Eating out")).toContainText("$48.50 left");
	});
});

test.describe("Partner's page: Undo", { tag: "@partner" }, () => {
	test.beforeEach(async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.thursday });
	});

	test("#0030 Undo from Recently added: the row goes and the envelope has its money back", async ({
		page,
	}) => {
		await check(page, { amount: "12", what: "oolong tea", envelope: "Groceries" });
		await page.getByRole("button", { name: "Add it" }).click();
		await expect(envelopeCard(page, "Groceries")).toContainText("$115.60 left");
		await recentRow(page, "oolong tea")
			.getByRole("button", { name: /^Undo oolong tea/ })
			.click();
		await expect(recentlyAdded(page).getByText("Undone. The entry is archived, not deleted.")).toBeVisible();
		await expect(recentRow(page, "oolong tea")).toHaveCount(0);
		await expect(envelopeCard(page, "Groceries")).toContainText("$127.60 left");
		await page.reload();
		await expect(recentRow(page, "oolong tea")).toHaveCount(0);
		await expect(envelopeCard(page, "Groceries")).toContainText("$127.60 left");
	});

	test("#0031 Undo from the Added message right after Add it", async ({ page }) => {
		await check(page, { amount: "12", what: "oolong tea", envelope: "Groceries" });
		await page.getByRole("button", { name: "Add it" }).click();
		await page.getByRole("button", { name: /^Undo adding oolong tea/ }).click();
		await expect(page.getByText("Undone. The entry is archived, not deleted.").first()).toBeVisible();
		await expect(recentRow(page, "oolong tea")).toHaveCount(0);
		await expect(envelopeCard(page, "Groceries")).toContainText("$127.60 left");
	});

	test("#0032 Undo of a pull: the money goes back to the envelope it came from", async ({ page }) => {
		await check(page, { amount: "150", what: "party food", envelope: "Groceries" });
		await page.getByRole("button", { name: "Yes, take $22.40 from Shopping ($58.00 left)" }).click();
		await page.getByRole("button", { name: "Add it" }).click();
		await expect(envelopeCard(page, "Shopping")).toContainText("$35.60 left");
		await recentRow(page, "party food")
			.getByRole("button", { name: /^Undo party food/ })
			.click();
		await expect(recentRow(page, "party food")).toHaveCount(0);
		await expect(envelopeCard(page, "Shopping")).toContainText("$58.00 left");
		await expect(envelopeCard(page, "Groceries")).toContainText("$127.60 left");
	});

	test("#0033 Undo refused: a second page that already undid it gets an answer in words", async ({
		page,
		browser,
		baseURL,
	}, testInfo) => {
		await check(page, { amount: "12", what: "oolong tea", envelope: "Groceries" });
		await page.getByRole("button", { name: "Add it" }).click();
		await expect(recentRow(page, "oolong tea")).toBeVisible();
		const other = await secondContext(browser, testInfo, baseURL);
		try {
			const second = await other.newPage();
			await openSpend(second, { as: "morticia", now: NOW.thursday });
			await recentRow(second, "oolong tea")
				.getByRole("button", { name: /^Undo oolong tea/ })
				.click();
			await expect(recentRow(second, "oolong tea")).toHaveCount(0);
		} finally {
			await other.close();
		}
		await recentRow(page, "oolong tea")
			.getByRole("button", { name: /^Undo oolong tea/ })
			.click();
		await expect(recentlyAdded(page).getByRole("status")).toContainText("That was already undone.");
		await expect(recentRow(page, "oolong tea")).toHaveCount(0);
	});

	test("#0034 the admin can undo what the Member added", async ({ page, browser, baseURL }, testInfo) => {
		await check(page, { amount: "12", what: "oolong tea", envelope: "Groceries" });
		await page.getByRole("button", { name: "Add it" }).click();
		await expect(recentRow(page, "oolong tea")).toBeVisible();
		const other = await secondContext(browser, testInfo, baseURL);
		try {
			const admin = await other.newPage();
			await openSpend(admin, { as: "gomez", now: NOW.thursday });
			await recentRow(admin, "oolong tea")
				.getByRole("button", { name: /^Undo oolong tea/ })
				.click();
			await expect(recentRow(admin, "oolong tea")).toHaveCount(0);
		} finally {
			await other.close();
		}
		await page.reload();
		await expect(recentRow(page, "oolong tea")).toHaveCount(0);
		await expect(envelopeCard(page, "Groceries")).toContainText("$127.60 left");
	});
});

test.describe("Partner's page: the admin's Undo", { tag: "@partner" }, () => {
	test("#0041 the admin can undo his own entry; the Member's bank-locked one has no Undo", async ({
		page,
	}) => {
		await openSpend(page, { as: "gomez", now: NOW.thursday });
		await expect(recentRow(page, "Hemlock & Co.").getByRole("button", { name: /Undo/ })).toHaveCount(0);
		await expect(recentRow(page, "Hemlock & Co.")).toContainText("it can't be undone");
		await recentRow(page, "Model Rail Emporium")
			.getByRole("button", { name: /^Undo Model Rail Emporium/ })
			.click();
		await expect(recentRow(page, "Model Rail Emporium")).toHaveCount(0);
		await page.reload();
		await expect(recentRow(page, "Model Rail Emporium")).toHaveCount(0);
	});
});
