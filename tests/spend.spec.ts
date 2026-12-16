import { expect, test } from "@playwright/test";
import { outWithWord } from "./support/money";
import { expectAnswer, expectNoYes } from "./support/answers";
import { check, NO_TAX, openAs, openEnvelopes, spendReady } from "./support/people";

test.describe("Partner's page", { tag: "@spend" }, () => {
	test("#0020 shows next payday and the envelopes with what is left", async ({ page }) => {
		await openAs(page, "member", "/spend");
		await spendReady(page);
		await expect(page.getByRole("region", { name: "Next payday" })).toContainText("Fri, Dec 4");
		const envelopes = await openEnvelopes(page);
		await expect(envelopes).toContainText("Groceries");
		await expect(envelopes).toContainText("$127.60 left");
		await expect(envelopes).toContainText("of $245.00");
	});

	test(
		"#0021 Check says Yes for a small purchase and saves nothing",
		{ tag: "@warning" },
		async ({ page }) => {
			await openAs(page, "member", "/spend", NO_TAX);
			await check(page, { amount: "12.50", note: "tea", envelope: "Groceries" });
			const yes = await expectAnswer(page, "yes");
			// Check only answers: the envelope still shows the old number. That does not depend on the answer, so it is
			// checked even after a warning.
			await expect(await openEnvelopes(page)).toContainText("$127.60 left");
			// Only a Yes carries the "left after this" line and the Add it plan: after a warning those two are skipped.
			if (!yes) return;
			await expect(page.getByText("Groceries: $115.10 left after this.")).toBeVisible();
			await expect(page.getByText('Add $12.50 for "tea" on Thu, Dec 3 to Groceries.')).toBeVisible();
		},
	);

	test("#0022 Add it saves the purchase and the envelope card goes down", async ({ page }) => {
		await openAs(page, "member", "/spend", NO_TAX);
		await check(page, { amount: "12.50", note: "tea", envelope: "Groceries" });
		await page.getByRole("button", { name: "Add it" }).click();
		await expect(page.getByText('Added $12.50 for "tea" on Thu, Dec 3 to Groceries.')).toBeVisible();
		await expect(await openEnvelopes(page)).toContainText("$115.10 left");
		await expect(page.getByRole("button", { name: "Add it" })).toHaveCount(0);
	});

	test(
		"#0023 a purchase the envelope can't cover still says Yes when the budget can, and explains",
		{ tag: "@warning" },
		async ({ page }) => {
			await openAs(page, "member", "/spend");
			await check(page, { amount: "200", note: "party food", envelope: "Groceries" });
			// The explanation belongs to the Yes card: after a warning the "more than Groceries has left" line is not
			// checked on that run (it would not be there), so the test stops.
			if (!(await expectAnswer(page, "yes"))) return;
			await expect(page.getByText(/more than Groceries has left this week/)).toBeVisible();
		},
	);

	test(
		"#0024 an amount that isn't money is refused in the field, with the cursor put back on it",
		{ tag: "@blocker" },
		async ({ page }) => {
			await openAs(page, "member", "/spend");
			await check(page, { amount: "abc" });
			const amount = page.getByLabel("Amount");
			await expect(amount).toBeFocused();
			await expect(amount).toHaveAccessibleDescription(/Enter an amount in dollars and cents, like 12\.50\./);
			await expectNoYes(page);
		},
	);

	test("#0025 Pick a day shows a date field; Today hides it again", async ({ page }) => {
		await openAs(page, "member", "/spend");
		await spendReady(page);
		await expect(page.getByLabel("Which day?")).toHaveCount(0);
		await page.getByRole("radio", { name: "Pick a day" }).check();
		await expect(page.getByLabel("Which day?")).toBeVisible();
		await page.getByRole("radio", { name: "Today" }).check();
		await expect(page.getByLabel("Which day?")).toHaveCount(0);
	});

	test(
		"#0026 an entry with no note can be checked, but Add it says to add a note first",
		{ tag: "@warning" },
		async ({ page }) => {
			await openAs(page, "member", "/spend");
			await check(page, { amount: "5" });
			// Add it only exists after a Yes: after a warning the aria-disabled and description checks on it are skipped.
			if (!(await expectAnswer(page, "yes"))) return;
			// The button says why it can't be pressed (aria-disabled, not removed, so a screen reader still finds it).
			const addIt = page.getByRole("button", { name: "Add it" });
			await expect(addIt).toHaveAttribute("aria-disabled", "true");
			await expect(addIt).toHaveAccessibleDescription("Add a short note first, so you know what it was.");
		},
	);

	test("#0027 Needs a note: a note can be saved on a Venmo payment, and the payment leaves the list", async ({
		page,
	}) => {
		await openAs(page, "member", "/spend");
		const section = page.getByRole("region", { name: "Needs a note" });
		await expect(section.getByRole("button", { name: "Save" })).toHaveCount(2);
		await section.getByRole("textbox", { name: /sent \$20\.00 on Sat, Nov 28/ }).fill("pizza night");
		await section.getByRole("button", { name: "Save" }).first().click();
		await expect(section.getByRole("button", { name: "Save" })).toHaveCount(1);
		await expect(section.getByRole("textbox", { name: /sent \$20\.00/ })).toHaveCount(0);
	});

	test("#0028 saving a note with nothing typed says to type what it was for", async ({ page }) => {
		await openAs(page, "member", "/spend");
		const section = page.getByRole("region", { name: "Needs a note" });
		await section.getByRole("button", { name: "Save" }).first().click();
		await expect(section.getByText("Type what it was for.")).toBeVisible();
		await expect(section.getByRole("button", { name: "Save" })).toHaveCount(2);
	});

	test("#0029 old numbers say so, and offer no cheerful answer", { tag: "@blocker" }, async ({ page }) => {
		await openAs(page, "member", "/spend", "&mock=stale");
		await expect(page.getByText("Numbers may be out of date — ask Gomez.")).toBeVisible();
		await check(page, { amount: "5", note: "tea" });
		// A Yes on old numbers is the worst wrong answer there is: a release blocker. A plain No is a warning (not a Yes).
		if (!(await expectAnswer(page, "ask"))) return;
		await expect(page.getByRole("heading", { level: 2, name: "Ask Gomez" })).toBeVisible();
	});

	test("#0030 a server that can't be reached shows a message with Try again", async ({ page }) => {
		await openAs(page, "member", "/spend", "&mock=error");
		await expect(page.getByText("Couldn't load the page")).toBeVisible();
		await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
	});

	test(
		"#0031 an envelope that is already over shows it as over",
		{ tag: "@no-money-rule" },
		async ({ page }) => {
			await openAs(page, "member", "/spend", "&mock=over");
			await expect(await openEnvelopes(page)).toContainText("$12.40 over");
		},
	);

	test(
		"#0163 an envelope that is already over reads as a minus 'left', never 'over' with a second negative",
		{ tag: "@money-rule" },
		async ({ page }) => {
			await openAs(page, "member", "/spend", "&mock=over");
			const envelopes = await openEnvelopes(page);
			await expect(envelopes).toContainText(outWithWord("12.40", " left"));
			await expect(envelopes).not.toContainText("$12.40 over");
		},
	);

	test(
		"#0290 on a phone the envelopes load folded behind one button with the Open total, and the button opens them",
		{ tag: ["@spend-folded", "@iphone-only"] },
		async ({ page }) => {
			await openAs(page, "member", "/spend");
			await spendReady(page);
			const toggle = page.getByRole("button", { name: "Envelopes this week" });
			await expect(toggle).toHaveAttribute("aria-expanded", "false");
			await expect(page.getByText(/^Open \$[\d,]+\.\d\d/)).toBeVisible();
			await expect(
				page.getByRole("region", { name: "Envelopes this week" }).getByText("$127.60 left"),
			).toBeHidden();
			// The question and the next payday stay on screen above the fold.
			await expect(page.getByLabel("Amount")).toBeVisible();
			await expect(page.getByRole("region", { name: "Next payday" })).toBeVisible();
			await toggle.click();
			await expect(toggle).toHaveAttribute("aria-expanded", "true");
			await expect(
				page.getByRole("region", { name: "Envelopes this week" }).getByText("$127.60 left"),
			).toBeVisible();
			await toggle.click();
			await expect(
				page.getByRole("region", { name: "Envelopes this week" }).getByText("$127.60 left"),
			).toBeHidden();
		},
	);

	test(
		"#0291 on a phone the answer names its envelope and what is left after this, with the envelopes still folded",
		{ tag: ["@warning", "@spend-folded", "@iphone-only"] },
		async ({ page }) => {
			await openAs(page, "member", "/spend", NO_TAX);
			await check(page, { amount: "12.50", note: "tea", envelope: "Groceries" });
			const yes = await expectAnswer(page, "yes");
			await expect(page.getByRole("button", { name: "Envelopes this week" })).toHaveAttribute(
				"aria-expanded",
				"false",
			);
			if (!yes) return;
			await expect(page.getByText("Groceries: $115.10 left after this.")).toBeVisible();
		},
	);

	test(
		"#0292 on a wide screen the envelopes have no button and are always shown",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openAs(page, "member", "/spend");
			await spendReady(page);
			await expect(page.getByRole("button", { name: "Envelopes this week" })).toHaveCount(0);
			await expect(
				page.getByRole("region", { name: "Envelopes this week" }).getByText("$127.60 left"),
			).toBeVisible();
		},
	);
});
