import { expect, test, type Page } from "@playwright/test";
import { out } from "./support/money";
import { check, NO_TAX, openAs, openEnvelopes, spendReady } from "./support/people";

const recent = (page: Page) => page.getByRole("region", { name: "Recently added" });
const move = (page: Page) => page.getByRole("form", { name: "Move money" });
const envelopes = openEnvelopes;
/** The empty demo: nothing added lately (the ordinary demo seeds four rows, so a count of one needs this). */
const EMPTY = "&mock=empty";

/** Check and Add it, ending with the row in Recently added. */
async function addSocks(page: Page): Promise<void> {
	await check(page, { amount: "15", note: "wool socks", envelope: "Shopping" });
	await page.getByRole("button", { name: "Add it" }).click();
	await expect(recent(page).getByText("wool socks")).toBeVisible();
}

test.describe("Recently added and Undo", { tag: "@undo" }, () => {
	test("#0294 the ordinary demo already shows four rows added by Gomez and Morticia, newest first", async ({
		page,
	}) => {
		await openAs(page, "member", "/spend");
		await spendReady(page);
		const rows = recent(page).getByRole("listitem");
		await expect(rows).toHaveCount(4);
		await expect(recent(page)).not.toContainText("Nothing added lately.");
		await expect(rows.first()).toContainText("The Raven's Roost");
		await expect(rows.first()).toContainText("by Morticia");
		await expect(rows.filter({ hasText: "Venmo payment" })).toContainText("by Gomez");
		// Gomez's Model Rail Emporium is in his private envelope: Morticia only sees "Private".
		await expect(rows.filter({ hasText: "Private" })).toContainText("by Gomez");
	});

	test("#0040 with nothing added the list says so", async ({ page }) => {
		await openAs(page, "member", "/spend", EMPTY);
		await spendReady(page);
		await expect(recent(page)).toContainText("Nothing added lately.");
	});

	test("#0041 Add it puts the entry in Recently added with who added it and an Undo", async ({ page }) => {
		await openAs(page, "member", "/spend", NO_TAX + EMPTY);
		await addSocks(page);
		const row = recent(page).getByRole("listitem");
		await expect(row).toHaveCount(1);
		await expect(row).toContainText("$15.00");
		await expect(row).toContainText("Shopping");
		await expect(row).toContainText("Added today, 10:00 AM by Morticia");
		await expect(row.getByRole("button", { name: /^Undo wool socks, \$15\.00/ })).toBeVisible();
	});

	test(
		"#0168 Recently added shows money out with a minus, so a charge never reads like money in",
		{ tag: "@money-rule" },
		async ({ page }) => {
			await openAs(page, "member", "/spend", NO_TAX + EMPTY);
			await addSocks(page);
			const row = recent(page).getByRole("listitem");
			await expect(row).toContainText(out("15.00"));
			await expect(row).toContainText("Money out");
		},
	);

	test("#0042 Undo takes the entry off the list, gives the money back and says it is archived", async ({
		page,
	}) => {
		await openAs(page, "member", "/spend", NO_TAX + EMPTY);
		await addSocks(page);
		await expect(await envelopes(page)).toContainText("$43.00 left");
		await recent(page)
			.getByRole("button", { name: /^Undo wool socks/ })
			.click();
		await expect(recent(page).getByText("Undone. The entry is archived, not deleted.")).toBeVisible();
		await expect(recent(page).getByRole("listitem")).toHaveCount(0);
		await expect(recent(page)).toContainText("Nothing added lately.");
		await expect(await envelopes(page)).toContainText("$58.00 left");
	});

	test("#0043 after Undo the keyboard lands on the message, since the button is gone", async ({ page }) => {
		await openAs(page, "member", "/spend", NO_TAX + EMPTY);
		await addSocks(page);
		await recent(page)
			.getByRole("button", { name: /^Undo wool socks/ })
			.click();
		await expect(recent(page).getByRole("status")).toBeFocused();
	});
});

test.describe("Move money", { tag: "@move" }, () => {
	test("#0045 moves money from one envelope to another and the cards change", async ({ page }) => {
		await openAs(page, "member", "/spend");
		await spendReady(page);
		await move(page).getByLabel("From envelope").selectOption({ label: "Groceries, $127.60 left" });
		await move(page).getByLabel("To envelope").selectOption({ label: "Shopping" });
		await move(page).getByLabel("How much to move?").fill("10");
		await move(page).getByRole("button", { name: "Move money" }).click();
		await expect(move(page).getByText("Moved $10.00 from Groceries to Shopping.")).toBeVisible();
		await expect(await envelopes(page)).toContainText("$117.60 left");
		await expect(await envelopes(page)).toContainText("$68.00 left");
	});

	test("#0046 asking to move more than the envelope has is refused on the amount field", async ({ page }) => {
		await openAs(page, "member", "/spend");
		await spendReady(page);
		await move(page).getByLabel("From envelope").selectOption({ label: "Groceries, $127.60 left" });
		await move(page).getByLabel("To envelope").selectOption({ label: "Shopping" });
		await move(page).getByLabel("How much to move?").fill("500");
		await move(page).getByRole("button", { name: "Move money" }).click();
		await expect(move(page).getByText("Groceries only has $127.60 left.")).toBeVisible();
		await expect(move(page).getByText(/^Moved/)).toHaveCount(0);
		await expect(await envelopes(page)).toContainText("$127.60 left");
	});

	test("#0047 pressing Move money with nothing filled in says what is missing, field by field", async ({
		page,
	}) => {
		await openAs(page, "member", "/spend");
		await spendReady(page);
		await move(page).getByRole("button", { name: "Move money" }).click();
		await expect(move(page).getByText("Pick the envelope to put it in.")).toBeVisible();
		await expect(move(page).getByText("Enter an amount in dollars and cents, like 12.50.")).toBeVisible();
		await expect(move(page).getByText(/^Moved/)).toHaveCount(0);
	});

	test("#0048 moving into the same envelope is refused", async ({ page }) => {
		await openAs(page, "member", "/spend");
		await spendReady(page);
		await move(page).getByLabel("From envelope").selectOption({ label: "Groceries, $127.60 left" });
		await move(page).getByLabel("To envelope").selectOption({ label: "Groceries" });
		await move(page).getByLabel("How much to move?").fill("5");
		await move(page).getByRole("button", { name: "Move money" }).click();
		await expect(move(page).getByText("Pick a different envelope to put it in.")).toBeVisible();
	});

	test("#0049 old numbers: nothing is moved and the form says why", async ({ page }) => {
		await openAs(page, "member", "/spend", "&mock=stale");
		await spendReady(page);
		await move(page).getByLabel("From envelope").selectOption({ label: "Groceries, $127.60 left" });
		await move(page).getByLabel("To envelope").selectOption({ label: "Shopping" });
		await move(page).getByLabel("How much to move?").fill("5");
		await move(page).getByRole("button", { name: "Move money" }).click();
		await expect(move(page).getByText("Numbers may be out of date, so nothing was moved.")).toBeVisible();
	});
});

test.describe("Recently added: who may undo what", { tag: "@undo" }, () => {
	test("#0050 only an entry core says can be undone has an Undo; the others say why in words", async ({
		page,
	}) => {
		await openAs(page, "member", "/spend", "&mock=recent");
		const rows = recent(page).getByRole("listitem");
		await expect(rows).toHaveCount(5);
		// Morticia's own, still undoable.
		await expect(
			rows.filter({ hasText: "socks" }).getByRole("button", { name: /^Undo socks/ }),
		).toBeVisible();
		// Someone else's, locked by the bank, changed after it was added, and a private one: no button, a reason.
		await expect(rows.filter({ hasText: "lunch" })).toContainText(
			"The bank has already posted this one and reconcile locked it, so it can't be undone.",
		);
		await expect(rows.filter({ hasText: "bus pass" })).toContainText(
			"This one changed after it was added, so it can't be undone here.",
		);
		await expect(rows.filter({ hasText: /^tea/ })).toContainText(
			"Only the person who added this, or the admin, can undo it.",
		);
		await expect(recent(page).getByRole("button")).toHaveCount(1);
	});

	test("#0051 the admin may undo the member's entry", async ({ page }) => {
		await openAs(page, "admin", "/spend", "&mock=recent");
		const rows = recent(page).getByRole("listitem");
		await expect(
			rows.filter({ hasText: "socks" }).getByRole("button", { name: /^Undo socks/ }),
		).toBeVisible();
		await expect(rows.filter({ hasText: /^tea/ }).getByRole("button", { name: /^Undo tea/ })).toBeVisible();
	});
});
