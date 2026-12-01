import AxeBuilder from "@axe-core/playwright";
import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { check, moveForm, NOW, openSpend, recentRow, verdict } from "./support/partner";
import { expect, test } from "./support/fixtures";

// Partner's page in the states that only need reading: a stale day, what Recently added says about rows that can't be
// undone, what the admin sees, and an automated accessibility pass over the states above. Nothing here writes.
test.describe("Partner's page: a stale day", { tag: "@partner" }, () => {
	test.beforeEach(async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.staleSunday });
	});

	test("#0035 stale numbers: a banner says so and the cards say which day they are from", async ({
		page,
	}) => {
		await expect(page.getByText("Numbers may be out of date — ask Gomez.").first()).toBeVisible();
		await expect(page.getByText("The cards below show the last numbers we have.")).toBeVisible();
		await expect(page.getByText("Updated Thu, Dec 3, 9:00 AM")).toBeVisible();
		await expect(page.getByText("As of Thu, Dec 3").first()).toBeVisible();
	});

	test("#0036 stale numbers: the answer is Ask Gomez, even for a small purchase", async ({ page }) => {
		await check(page, { amount: "5", what: "wool socks", envelope: "Groceries" });
		await expect(verdict(page, "Ask Gomez")).toBeVisible();
		await expect(
			page.getByText("Message: Numbers may be out of date — can I spend $5.00 on wool socks?"),
		).toBeVisible();
	});

	test("#0037 stale numbers: no pull is offered for an envelope that looks over", async ({ page }) => {
		await check(page, { amount: "150", what: "party food", envelope: "Groceries" });
		await expect(verdict(page, "Ask Gomez")).toBeVisible();
		await expect(page.getByRole("button", { name: /^Yes, take/ })).toHaveCount(0);
		await expect(page.getByRole("button", { name: "No thanks" })).toHaveCount(0);
	});

	test("#0038 stale numbers: Move money says nothing was moved", async ({ page }) => {
		const form = moveForm(page);
		await form.getByLabel("From envelope").selectOption({ label: "Shopping, $58.00 left" });
		await form.getByLabel("To envelope").selectOption({ label: "Groceries" });
		await form.getByLabel("How much to move?").fill("10");
		await form.getByRole("button", { name: "Move money" }).click();
		await expect(form.getByText("Numbers may be out of date, so nothing was moved.")).toBeVisible();
	});
});

test.describe("Partner's page: what can't be changed", { tag: "@partner" }, () => {
	test("#0039 Undo refused: a bank-posted entry has no Undo button and says why", async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.thursday });
		const row = recentRow(page, "Hemlock & Co.");
		await expect(row.getByRole("button", { name: /Undo/ })).toHaveCount(0);
		await expect(row).toContainText(
			"The bank has already posted this one and reconcile locked it, so it can't be undone.",
		);
	});

	test("#0040 Undo refused: the other person's entry has no Undo button for a Member", async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.thursday });
		// Gomez's entry is on a private envelope: the Member sees it as "Private" and may not undo it.
		const row = recentRow(page, "Private");
		await expect(row).toContainText("Only the person who added this, or the admin, can undo it.");
		await expect(row.getByRole("button", { name: /Undo/ })).toHaveCount(0);
		// Her view never names it: not the envelope's real name, not its tag.
		await expect(page.getByText(/Model Rail|trains/i)).toHaveCount(0);
	});

	test("#0042 a Member's Needs a note is the Member's job: the admin's page doesn't list it", async ({
		page,
	}) => {
		await openSpend(page, { as: "gomez", now: NOW.thursday });
		await expect(page.getByRole("region", { name: "Recently added" })).toBeVisible();
		await expect(page.getByRole("region", { name: "Needs a note" })).toHaveCount(0);
		// Positive control: the same payments are listed for the Member on the same day.
		await openSpend(page, { as: "morticia", now: NOW.thursday });
		await expect(page.getByRole("region", { name: "Needs a note" }).getByRole("listitem")).toHaveCount(2);
	});

	test("#0043 Needs a note: an empty note is refused in words and nothing is saved", async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.thursday });
		const notes = page.getByRole("region", { name: "Needs a note" });
		await page.getByRole("button", { name: /^Save note for Venmo, sent \$20\.00/ }).click();
		await expect(notes.getByRole("listitem")).toHaveCount(2);
		await expect(notes.getByText("Type what it was for.")).toBeVisible();
		await page.reload();
		await expect(notes.getByRole("listitem")).toHaveCount(2);
	});

	test("#0044 Log it anyway can be cancelled: Add it comes back and nothing is added", async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.thursday });
		await check(page, { amount: "3900", what: "pool table" });
		await page.getByRole("button", { name: "Add it" }).click();
		await page.getByRole("button", { name: "Cancel" }).click();
		await expect(page.getByRole("button", { name: "Add it" })).toBeVisible();
		await expect(page.getByRole("button", { name: "Log it anyway" })).toHaveCount(0);
		await expect(recentRow(page, "pool table")).toHaveCount(0);
	});

	test("#0045 Pick a day: the 28th day back is accepted and the 29th is refused in words", async ({
		page,
	}) => {
		await openSpend(page, { as: "morticia", now: NOW.thursday });
		// Thu Dec 3 minus 28 days is Thu Nov 5.
		await check(page, { amount: "5", what: "old receipt", day: "2026-11-05" });
		await expect(verdict(page, "Yes")).toBeVisible();
		await check(page, { amount: "5", what: "old receipt", day: "2026-11-04" });
		await expect(page.getByText("Can't check that yet")).toBeVisible();
		await expect(verdict(page, "Yes")).toHaveCount(0);
	});
});

test.describe("Partner's page: accessibility", { tag: ["@partner", "@a11y"] }, () => {
	test("#0046 no automated violations on the page as it opens", async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.thursday });
		await expect(page.getByRole("main")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0047 no automated violations on the Yes answer", async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.thursday });
		await check(page, { amount: "5", what: "wool socks", envelope: "Groceries" });
		await expect(verdict(page, "Yes")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0048 no automated violations on the pull offer", async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.thursday });
		await check(page, { amount: "150", what: "party food", envelope: "Groceries" });
		await expect(verdict(page, "Over the envelope")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0049 no automated violations on Ask Gomez and No", async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.thursday });
		await check(page, { amount: "6000", what: "piano lessons", day: "2026-12-10" });
		await expect(verdict(page, "Ask Gomez")).toBeVisible();
		await expectNoA11yViolations(page);
		await check(page, { amount: "3900", what: "pool table", day: "2026-12-03" });
		await expect(verdict(page, "No")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0050 no automated violations on a stale day", async ({ page }) => {
		await openSpend(page, { as: "morticia", now: NOW.staleSunday });
		await expect(page.getByText("The cards below show the last numbers we have.")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test(
		"#0051 forced colours: no violations besides colour contrast",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openSpend(page, { as: "morticia", now: NOW.thursday });
			await check(page, { amount: "150", what: "party food", envelope: "Groceries" });
			await expect(verdict(page, "Over the envelope")).toBeVisible();
			await page.emulateMedia({ forcedColors: "active" });
			// axe's colour-contrast rule reads author colours, not the forced system palette Chromium draws.
			const { violations } = await new AxeBuilder({ page }).disableRules(["color-contrast"]).analyze();
			expect(violations.map((v) => v.id)).toEqual([]);
		},
	);
});
