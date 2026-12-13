import { expect, test, type Page } from "@playwright/test";
import { dayHeading, entry, entryRow, openLedger, showDay } from "./support/ledger";
import { inOutTotals, out } from "./support/money";

/**
 * Editing on the Lynx Ledger: press a transaction, change it, set its status by hand, make it Private, remove it, Undo.
 * Tagged @ledger. Every page load starts the demo over, so each test edits freely. Today (Thu Dec 3)
 * holds two typed charges, Lurch Hardware (-$32.10) and Gloom Coffee (-$19.50), both Charged.
 */
test.describe("the Lynx Ledger: edit", { tag: "@ledger" }, () => {
	/** Today's Lurch Hardware (a later day has a planned one too, so the amount says which). */
	const lurch = (page: Page, amount = "$32.10") => entry(page, "Lurch Hardware", amount);
	const lurchRow = (page: Page, amount = "$32.10") => entryRow(page, "Lurch Hardware", amount);
	const form = (page: Page) => page.getByRole("heading", { level: 2, name: /^Edit transaction: / });
	const removeButton = (page: Page) => page.getByRole("button", { name: "Remove this transaction" });
	const save = (page: Page) => page.getByRole("button", { name: "Save changes" });
	/**
	 * The form's own status line. The "Look at this later" group (where the app has it) is a fieldset with a status line of
	 * its own, so lines inside a fieldset are left out here: they are not the form's.
	 */
	const formStatus = (page: Page) =>
		page
			.getByRole("region", { name: /^Edit transaction/ })
			.getByRole("status", { includeHidden: true })
			.and(page.locator(":not(fieldset *)"));

	test("#0111 pressing a transaction opens its form on the page with focus on Amount; Close puts it back", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		const button = lurch(page);
		await button.click();
		await expect(
			page.getByRole("heading", { level: 2, name: "Edit transaction: Lurch Hardware" }),
		).toBeVisible();
		await expect(button).toHaveAttribute("aria-expanded", "true");
		await expect(page.getByLabel("Amount")).toBeFocused();
		await expect(page.getByLabel("Amount")).toHaveValue("32.10");
		await expect(page.getByLabel("What is it?")).toHaveValue("Lurch Hardware");
		await expect(page.getByLabel("Which day?")).toHaveValue("2026-12-03");
		await expect(page.getByLabel("Which envelope?")).toHaveValue("shopping");
		await expect(page.getByLabel("Status")).toHaveValue("charged");
		// One form at a time: the Add form is not here.
		await expect(page.getByRole("heading", { level: 2, name: "Add a transaction" })).toHaveCount(0);
		// Close saves nothing, and focus goes back to the transaction.
		await page.getByLabel("Amount").fill("99.00");
		await page.getByRole("button", { name: "Close" }).click();
		await expect(form(page)).toHaveCount(0);
		await expect(button).toBeFocused();
		await expect(button).not.toHaveAttribute("aria-expanded", "true");
		await expect(lurchRow(page)).toContainText(out("32.10"));
	});

	test("#0112 saving a change updates the day, says so with Undo, and Undo puts it back", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await expect(page.getByText(inOutTotals("0.00", "51.60"))).toBeVisible();
		await lurch(page).click();
		await page.getByLabel("Amount").fill("35.00");
		await save(page).click();
		await expect(page.getByText(`Saved. Lurch Hardware, ${out("35.00")}, Charged.`)).toBeVisible();
		await expect(lurchRow(page, "$35.00")).toBeVisible();
		await expect(page.getByText(inOutTotals("0.00", "54.50"))).toBeVisible();
		await expect(form(page)).toHaveCount(0);
		await expect(lurch(page, "$35.00")).toBeFocused();
		await page.getByRole("button", { name: "Undo editing Lurch Hardware" }).click();
		await expect(page.getByText("Undone. Lurch Hardware is back as it was.")).toBeVisible();
		await expect(lurchRow(page)).toContainText(out("32.10"));
		await expect(page.getByText(inOutTotals("0.00", "51.60"))).toBeVisible();
	});

	test("#0113 mistakes sit on their fields and in one summary, with focus on the first; nothing is saved", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await lurch(page).click();
		await page.getByLabel("Amount").fill("0");
		await page.getByLabel("What is it?").fill("");
		await save(page).click();
		await expect(page.getByText("Nothing was saved. Fix the 2 marked fields and try again.")).toBeVisible();
		await expect(page.getByLabel("Amount")).toBeFocused();
		await expect(page.getByLabel("Amount")).toHaveAttribute("aria-invalid", "true");
		await expect(page.getByLabel("What is it?")).toHaveAttribute("aria-invalid", "true");
		await expect(page.getByText("Enter an amount greater than zero, like 12.50.")).toBeVisible();
		// Moving onto a locked day is refused in words too.
		await page.getByLabel("Amount").fill("5.00");
		await page.getByLabel("What is it?").fill("Lurch Hardware");
		await page.getByLabel("Which day?").fill("2026-12-01");
		await save(page).click();
		await expect(
			page.getByText("Tue Dec 1 is posted and locked, so nothing can be moved onto it. Pick another day."),
		).toBeVisible();
		await expect(page.getByLabel("Which day?")).toBeFocused();
	});

	test("#0114 the status is set by hand: Posted says Awaiting the bank, is not locked, and has no Remove", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await lurch(page).click();
		await expect(removeButton(page)).toBeVisible();
		await page.getByLabel("Status").selectOption("posted");
		await save(page).click();
		await expect(
			page.getByText(`Saved. Lurch Hardware, ${out("32.10")}, Posted. It locks once the bank confirms it.`),
		).toBeVisible();
		await expect(lurchRow(page)).toContainText("Awaiting the bank");
		await expect(lurchRow(page)).not.toContainText("Locked.");
		// Still open for changes, but it can't be removed while Posted.
		await lurch(page).click();
		await expect(page.getByLabel("Amount")).not.toHaveAttribute("readonly");
		await expect(removeButton(page)).toHaveCount(0);
		await expect(
			page.getByText(
				"Pending and Posted transactions can't be removed. To remove one, set it back to Charged first.",
			),
		).toBeVisible();
	});

	test("#0115 Remove asks first: Keep it changes nothing; Yes deletes it for good, with Undo to bring it back", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await expect(page.getByText(inOutTotals("0.00", "51.60"))).toBeVisible();
		await lurch(page).click();
		await removeButton(page).click();
		const question = page.getByRole("group", { name: `Remove Lurch Hardware, ${out("32.10")}?` });
		await expect(question).toBeFocused();
		await expect(question).toContainText(
			"It leaves the balance and its envelope, and it is deleted for good.",
		);
		await page.getByRole("button", { name: "Keep it" }).click();
		await expect(question).toHaveCount(0);
		await expect(removeButton(page)).toBeFocused();
		await expect(page.getByText(inOutTotals("0.00", "51.60"))).toBeVisible();
		await removeButton(page).click();
		await page.getByRole("button", { name: "Yes, remove it" }).click();
		await expect(
			page.getByText("Removed. Lurch Hardware is out of the balance. It is deleted for good."),
		).toBeVisible();
		await expect(lurchRow(page)).toHaveCount(0);
		await expect(page.getByText(inOutTotals("0.00", "19.50"))).toBeVisible();
		await page.getByRole("button", { name: "Undo removing Lurch Hardware" }).click();
		await expect(page.getByText("Undone. Lurch Hardware is back.")).toBeVisible();
		await expect(lurchRow(page)).toContainText(out("32.10"));
		await expect(page.getByText(inOutTotals("0.00", "51.60"))).toBeVisible();
	});

	test("#0116 a Pending charge from the bank keeps the bank's amount and has no Remove, and says why", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await showDay(page, "2026-12-02", "Wed Dec 2");
		await expect(entryRow(page, "The Raven's Roost")).toContainText("Pending");
		await entry(page, "The Raven's Roost").click();
		const amount = page.getByLabel("Amount");
		await expect(amount).toHaveAttribute("readonly");
		await expect(amount).toHaveAttribute("aria-readonly", "true");
		await expect(page.getByText("The bank sets this amount.")).toBeVisible();
		await expect(removeButton(page)).toHaveCount(0);
		await expect(
			page.getByText(
				"Pending and Posted transactions can't be removed. To remove one, set it back to Charged first.",
			),
		).toBeVisible();
		// Set back to Charged by hand, and it can be removed.
		await page.getByLabel("Status").selectOption("charged");
		await save(page).click();
		await expect(page.getByText(/^Saved\. The Raven's Roost, [-\u2212]\$26\.50, Charged\./)).toBeVisible();
		await entry(page, "The Raven's Roost").click();
		await expect(removeButton(page)).toBeVisible();
	});

	test("#0117 a locked entry is read-only for a member but for its note and Private, with their own Save and Undo", async ({
		page,
	}) => {
		await openLedger(page, "member");
		await showDay(page, "2026-12-01", "Tue Dec 1");
		await expect(entryRow(page, "Graveside Grocer", "$87.40")).toContainText("Locked.");
		await entry(page, "Graveside Grocer", "$87.40").click();
		await expect(page.getByRole("heading", { level: 2, name: "Graveside Grocer" })).toBeVisible();
		await expect(page.getByText("Locked.", { exact: false }).first()).toBeVisible();
		// The amount, day and envelope are not fields, there is no Remove; the note is open on every locked line.
		await expect(page.getByLabel("Amount")).toHaveCount(0);
		await expect(page.getByLabel("Which day?")).toHaveCount(0);
		await expect(page.getByLabel("What is it?")).toHaveValue("Graveside Grocer");
		await expect(page.getByLabel("Which envelope?")).toHaveCount(0);
		await expect(removeButton(page)).toHaveCount(0);
		await page.getByRole("checkbox", { name: "Private" }).check();
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(page.getByText("Saved. Graveside Grocer, private.")).toBeVisible();
		const row = entryRow(page, "Graveside Grocer", "$87.40");
		await expect(row).toContainText("Private");
		await page.getByRole("button", { name: "Undo saving Graveside Grocer" }).click();
		await expect(page.getByText("Undone. Graveside Grocer is back as it was.")).toBeVisible();
		await expect(row).not.toContainText("Private");
	});

	test("#0118 a locked Venmo that needed a note asks for words, and its note stays open once it is filled in", async ({
		page,
	}) => {
		await openLedger(page, "member");
		// The weekend's Venmo is folded into Mon Nov 30.
		await showDay(page, "2026-11-30", "Mon Nov 30");
		await expect(entryRow(page, "Venmo")).toContainText("Needs a note");
		await entry(page, "Venmo").click();
		await page.getByLabel("What is it?").fill("Venmo payment");
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(page.getByText(/That still doesn't say what it was/)).toBeVisible();
		await page.getByLabel("What is it?").fill("Venmo - birthday cake");
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(page.getByText("Saved. Venmo - birthday cake. It no longer needs a note.")).toBeVisible();
		await expect(entryRow(page, "Venmo - birthday cake")).not.toContainText("Needs a note");
		await entry(page, "Venmo - birthday cake").click();
		await expect(page.getByLabel("What is it?")).toHaveValue("Venmo - birthday cake");
		await expect(page.getByText(/You can still fix the note if you got it wrong\./)).toBeVisible();
	});

	test("#0294 any locked line's note is open to a member: fixed with Save, the lock stays, #tags and a bare Venmo are refused", async ({
		page,
	}) => {
		await openLedger(page, "member");
		await showDay(page, "2026-12-01", "Tue Dec 1");
		await entry(page, "Graveside Grocer", "$87.40").click();
		const note = page.getByLabel("What is it?");
		await expect(note).toHaveValue("Graveside Grocer");
		await expect(page.getByText(/Its #tags stay as they are\./)).toBeVisible();
		// A bare Venmo says nothing, and a new #tag is not the member's to add: nothing is saved.
		await note.fill("Venmo");
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(page.getByText(/That still doesn't say what it was/)).toBeVisible();
		await note.fill("Graveside Grocer #shopping");
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(
			page.getByText("A locked transaction's #tags can't change. Keep the tags as they are."),
		).toBeVisible();
		await note.fill("Graveside Grocer - birthday cake");
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(page.getByText("Saved. Graveside Grocer - birthday cake.")).toBeVisible();
		// The same line, still locked, on the same day with the same amount, now with the new words.
		await expect(entryRow(page, "Graveside Grocer - birthday cake", "$87.40")).toContainText("Locked.");
		await page.getByRole("button", { name: "Undo saving Graveside Grocer" }).click();
		await expect(page.getByText("Undone. Graveside Grocer is back as it was.")).toBeVisible();
		await expect(entryRow(page, "Graveside Grocer", "$87.40")).toContainText("Locked.");
	});

	test("#0295 the admin fixes a second locked line's note, and someone else's Private line stays closed", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await showDay(page, "2026-11-30", "Mon Nov 30");
		await entry(page, "Graveside Grocer", "$64.90").click();
		await page.getByLabel("What is it?").fill("Graveside Grocer - candles");
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(page.getByText("Saved. Graveside Grocer - candles.")).toBeVisible();
		await expect(entryRow(page, "Graveside Grocer - candles", "$64.90")).toContainText("Locked.");
		// Morticia's own Private gift (Fri Dec 4) is hers: Gomez sees it as Private and has no note field.
		await showDay(page, "2026-12-04", "Fri Dec 4");
		await entry(page, "Private transaction").click();
		await expect(page.getByLabel("What is it?")).toHaveCount(0);
		await expect(page.getByText(/Only Morticia can undo it\./)).toBeVisible();
	});

	test("#0137 a Planned charge offers Remove, asks first, and Undo brings it back", async ({ page }) => {
		await openLedger(page, "admin");
		await showDay(page, "2026-12-04", "Fri Dec 4");
		const trip = entryRow(page, "Pugsley's school trip", "$60.00");
		await expect(trip).toContainText("Planned");
		await entry(page, "Pugsley's school trip", "$60.00").click();
		await expect(page.getByLabel("Status")).toHaveValue("planned");
		await removeButton(page).click();
		await expect(
			page.getByRole("group", { name: `Remove Pugsley's school trip, ${out("60.00")}?` }),
		).toBeFocused();
		await page.getByRole("button", { name: "Yes, remove it" }).click();
		await expect(page.getByText(/^Removed\. Pugsley's school trip is out of the balance\./)).toBeVisible();
		await expect(trip).toHaveCount(0);
		await page.getByRole("button", { name: "Undo removing Pugsley's school trip" }).click();
		await expect(page.getByText("Undone. Pugsley's school trip is back.")).toBeVisible();
		await expect(trip).toContainText(out("60.00"));
	});

	test("#0138 income lists only funds (with the reason), and a Planned one can be removed", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await showDay(page, "2027-01-08", "Fri Jan 8");
		await expect(entryRow(page, "Morticia's commission", "$1,290.00")).toContainText("Planned");
		await entry(page, "Morticia's commission", "$1,290.00").click();
		const envelope = page.getByLabel("Which envelope?");
		await expect(envelope).toBeEnabled();
		await expect(envelope).toHaveAccessibleDescription(/^Only a fund takes money in\./);
		await expect(envelope.getByRole("option", { name: "Uncle Fester's gift" })).toHaveCount(1);
		await expect(envelope.getByRole("option", { name: "Groceries" })).toHaveCount(0);
		await expect(removeButton(page)).toBeVisible();
		await removeButton(page).click();
		await page.getByRole("button", { name: "Yes, remove it" }).click();
		await expect(page.getByText(/^Removed\. Morticia's commission is out of the balance\./)).toBeVisible();
		await expect(entryRow(page, "Morticia's commission")).toHaveCount(0);
	});

	test("#0139 the edit form's status line is one live region from the start: Saved is put into the same node", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await lurch(page).click();
		// Rendered once, under the heading, with no words yet (a region that arrives with its words is not announced).
		const status = formStatus(page);
		await expect(status).toHaveCount(1);
		await expect(status).toBeEmpty();
		await status.evaluate((node) => {
			node.setAttribute("data-probe", "same-node");
		});
		await page.getByLabel("Amount").fill("0");
		await save(page).click();
		await expect(status).toContainText("Nothing was saved.");
		await expect(status).toHaveAttribute("data-probe", "same-node");
		await page.getByLabel("Amount").fill("35.00");
		await save(page).click();
		await expect(status).toContainText(`Saved. Lurch Hardware, ${out("35.00")}, Charged.`);
		await expect(status).toHaveAttribute("data-probe", "same-node");
		await expect(status).toHaveCount(1);
	});

	test("#0140 the Removed line is put into that same node, and so is the answer to Undo", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await lurch(page).click();
		const status = formStatus(page);
		await status.evaluate((node) => {
			node.setAttribute("data-probe", "same-node");
		});
		await removeButton(page).click();
		await page.getByRole("button", { name: "Yes, remove it" }).click();
		await expect(status).toContainText("Removed. Lurch Hardware is out of the balance.");
		await expect(status).toHaveAttribute("data-probe", "same-node");
		await page.getByRole("button", { name: "Undo removing Lurch Hardware" }).click();
		await expect(status).toContainText("Undone. Lurch Hardware is back.");
		await expect(status).toHaveAttribute("data-probe", "same-node");
		await expect(status).toHaveCount(1);
	});

	test("#0141 the Remove question is described by its own words, so a screen reader reads what Yes does", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await lurch(page).click();
		await removeButton(page).click();
		const question = page.getByRole("group", { name: `Remove Lurch Hardware, ${out("32.10")}?` });
		await expect(question).toBeFocused();
		await expect(question).toHaveAccessibleDescription(
			/^(Remove Lurch Hardware, [-\u2212]\$32\.10\? )?It leaves the balance and its envelope, and it is deleted for good\. You can undo this right after/,
		);
	});
});

/**
 * Locked lines (a Posted line the bank confirmed). Today (Thu Dec 3) the day before, Tue Dec 1, holds two locked
 * Graveside Grocer lines; the one of $87.40 needed no note. The admin (Gomez) can fix a locked line's envelope and note
 * with no unlock, and unlock it to see its amount and day (still the bank's) and lock it again; a member (Morticia)
 * reads who can unlock it and has nothing to change but Private.
 * Amounts are written without their sign ("87.40"): the page draws money out as "-$" or "−$" depending on its version.
 */
test.describe("the Lynx Ledger: locked lines", { tag: "@ledger" }, () => {
	const locked = (page: Page) => entry(page, "Graveside Grocer", "87.40");
	const openLocked = async (page: Page, who: "admin" | "member") => {
		await openLedger(page, who);
		await showDay(page, "2026-12-01", "Tue Dec 1");
		await locked(page).click();
		await expect(page.getByRole("heading", { level: 2, name: "Graveside Grocer" })).toBeVisible();
	};

	test(
		"#0169 the admin fixes a locked line's envelope and note with one Save, and the day shows the fixed line",
		{ tag: "@unlock" },
		async ({ page }) => {
			await openLocked(page, "admin");
			await expect(
				page.getByText(/You can still fix its envelope and note here and press Save/),
			).toBeVisible();
			// Open, with no unlock: the note and the envelope; the amount and day are not fields at all.
			await expect(page.getByLabel("Amount")).toHaveCount(0);
			await expect(page.getByLabel("Which day?")).toHaveCount(0);
			await expect(page.getByLabel("Which envelope?")).toBeEnabled();
			await page.getByLabel("Which envelope?").selectOption({ label: "Shopping" });
			await page.getByLabel("What is it?").fill("Groceries for the wake");
			await page.getByRole("button", { name: "Save", exact: true }).click();
			await expect(page.getByText("Saved. Groceries for the wake, in Shopping.")).toBeVisible();
			// Same day, the fixed line is still locked and now reads the new note and envelope.
			await expect(dayHeading(page, "Tue Dec 1")).toBeVisible();
			const row = entryRow(page, "Groceries for the wake", "87.40");
			await expect(row).toContainText("Locked.");
			await expect(row).toContainText("Shopping");
			await expect(entryRow(page, "Graveside Grocer", "87.40")).toHaveCount(0);
			await expect(entry(page, "Groceries for the wake", "87.40")).toBeFocused();
			// Opened again it is still read-only where the bank decides, and says where it is now.
			await entry(page, "Groceries for the wake", "87.40").click();
			await expect(page.getByLabel("What is it?")).toHaveValue("Groceries for the wake");
			await expect(page.getByLabel("Which envelope?")).toHaveValue("shopping");
			await expect(page.getByRole("button", { name: "Unlock this line" })).toBeVisible();
		},
	);

	test(
		"#0170 the admin is asked before a line unlocks, and Keep it locked leaves it locked",
		{ tag: "@unlock" },
		async ({ page }) => {
			await openLocked(page, "admin");
			await page.getByRole("button", { name: "Unlock this line" }).click();
			const question = page.getByRole("group", { name: "Unlock this line?" });
			await expect(question).toBeFocused();
			await expect(question).toHaveAccessibleDescription(
				/opens for editing: its note, envelope, status and Private/,
			);
			await page.getByRole("button", { name: "Keep it locked" }).click();
			await expect(question).toHaveCount(0);
			// Focus goes back to the button that asked, and nothing was unlocked.
			await expect(page.getByRole("button", { name: "Unlock this line" })).toBeFocused();
			await expect(page.getByRole("button", { name: "Lock it again" })).toHaveCount(0);
		},
	);

	test(
		"#0171 an unlocked line opens for editing but its amount and day stay the bank's, drawn as read-only text",
		{ tag: "@unlock" },
		async ({ page }) => {
			await openLocked(page, "admin");
			await page.getByRole("button", { name: "Unlock this line" }).click();
			await page.getByRole("button", { name: "Yes, unlock it" }).click();
			await expect(page.getByText(/^Unlocked\. Graveside Grocer, .*87\.40 is open to edit\./)).toBeVisible();
			const amount = page.getByLabel("Amount");
			await expect(amount).toHaveAttribute("readonly", "");
			const day = page.getByLabel("Which day?");
			await expect(day).toHaveAttribute("type", "text");
			await expect(day).toHaveAttribute("readonly", "");
			await expect(day).toHaveValue("Dec 1, 2026");
			await expect(page.getByLabel("Status")).toBeEnabled();
			await expect(page.getByLabel("Which envelope?")).toBeEnabled();
			await expect(entryRow(page, "Graveside Grocer", "87.40")).toContainText("Unlocked");
		},
	);

	test(
		"#0172 Lock it again locks an unlocked line in one press, with no question",
		{ tag: "@unlock" },
		async ({ page }) => {
			await openLocked(page, "admin");
			await page.getByRole("button", { name: "Unlock this line" }).click();
			await page.getByRole("button", { name: "Yes, unlock it" }).click();
			await page.getByRole("button", { name: "Lock it again" }).click();
			await expect(
				page.getByText(/^Locked again\. Graveside Grocer, .*87\.40 is the bank's and fixed once more\./),
			).toBeVisible();
			await expect(page.getByRole("button", { name: "Unlock this line" })).toBeVisible();
			await expect(page.getByRole("button", { name: "Lock it again" })).toHaveCount(0);
			await expect(page.getByLabel("Amount")).toHaveCount(0);
			await expect(entryRow(page, "Graveside Grocer", "87.40")).not.toContainText("Unlocked");
			await expect(entryRow(page, "Graveside Grocer", "87.40")).toContainText("Locked.");
		},
	);

	test(
		"#0173 a member reads who can unlock a locked line and has nothing to change but its note and Private",
		{ tag: "@unlock" },
		async ({ page }) => {
			await openLocked(page, "member");
			await expect(page.getByText("Only Gomez can unlock it.")).toBeVisible();
			await expect(page.getByRole("button", { name: "Unlock this line" })).toHaveCount(0);
			await expect(page.getByRole("button", { name: "Lock it again" })).toHaveCount(0);
			await expect(page.getByLabel("What is it?")).toBeEditable();
			await expect(page.getByLabel("Which envelope?")).toHaveCount(0);
			await expect(page.getByLabel("Amount")).toHaveCount(0);
			await expect(page.getByRole("button", { name: "Remove this transaction" })).toHaveCount(0);
			await expect(page.getByRole("checkbox", { name: "Private" })).toBeEnabled();
			const form = page.getByRole("region", { name: "Graveside Grocer" });
			// The form's own buttons (the "Look at this later" group's is in a fieldset, and any line may be marked).
			await expect(form.getByRole("button").and(page.locator(":not(fieldset *)"))).toHaveText([
				"Save",
				"Close",
			]);
		},
	);
});

test.describe("the Lynx Ledger: Private", { tag: "@ledger" }, () => {
	test("#0119 another person's Private charge reads 'Private transaction' with its amount, and opens read-only", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await showDay(page, "2026-12-04", "Fri Dec 4");
		const row = entryRow(page, "Private transaction");
		await expect(row).toContainText("Money out");
		await expect(row).toContainText(out("48.00"));
		await expect(page.getByText("Birthday present for Gomez")).toHaveCount(0);
		await entry(page, "Private transaction").click();
		await expect(page.getByRole("heading", { level: 2, name: "Private transaction" }).first()).toBeVisible();
		await expect(page.getByText(/Only Morticia can undo it\./)).toBeVisible();
		await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
		await expect(page.getByRole("checkbox", { name: "Private" })).toHaveCount(0);
		await page.getByRole("button", { name: "Close" }).click();
		await expect(entry(page, "Private transaction")).toBeFocused();
	});

	test("#0120 the person who made it Private reads it, and can untick Private on their own", async ({
		page,
	}) => {
		await openLedger(page, "member");
		await showDay(page, "2026-12-04", "Fri Dec 4");
		const row = entryRow(page, "Birthday present for Gomez");
		await expect(row).toContainText(out("48.00"));
		await expect(row).toContainText("Private");
		await expect(page.getByText("Private transaction")).toHaveCount(0);
		await entry(page, "Birthday present for Gomez").click();
		const box = page.getByRole("checkbox", { name: "Private" });
		await expect(box).toBeChecked();
		await box.uncheck();
		await page.getByRole("button", { name: "Save changes" }).click();
		await expect(page.getByText(/^Saved\. Birthday present for Gomez/)).toBeVisible();
		await expect(entryRow(page, "Birthday present for Gomez")).not.toContainText("Private");
	});
});
