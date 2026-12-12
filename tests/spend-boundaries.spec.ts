import { expect, test, type Page } from "@playwright/test";
import { expectAnswer } from "./support/answers";
import { check, NO_TAX, openAs, spendReady } from "./support/people";

/**
 * The edges of Can I spend this?'s cash-flow rule, on the demo household (the fictional Addams family, "today" is
 * Thu, Dec 3, `?tax=off` so the total is the price typed). The rule is home-budget's `checkCashFlow`
 * (packages/core/src/spend.ts): the purchase comes off the forecast balance on each day from its date to the
 * horizon (the 15th of that month for a day before the 15th), and
 *  - no day under the cushion: Yes, and exactly the cushion is fine;
 *  - a day under the cushion that is inside the mortgage lock window: No, whatever the pot holds;
 *  - otherwise the mortgage pot is asked: it covers the shortfall (pot >= shortfall): Ask the admin; it doesn't: No.
 * The demo's numbers these cases stand on: the cushion is $500.00; the checking balance on Dec 3 is $5,447.50 and its
 * lowest day to Dec 15 is Dec 3 itself; from Dec 4 (the first mortgage payday, so the lock window is over) the lowest
 * day to Dec 15 is Sun, Dec 13 at $7,143.40; the pot holds $725.00 on Dec 13 (the Dec 4 set-aside).
 *
 * A Yes is the only answer these tests expect to be wrong in a way that matters: a wrong Yes is a release blocker
 * (`@blocker`), a wrong No or Ask where Yes is right is a warning (`@warning`), see support/answers.ts.
 * If the mocks change, these amounts change with them: work them out again from the rule above.
 */
test.describe("Can I spend this? at the edges", { tag: "@spend" }, () => {
	/** Opens the page as Morticia (no sales tax) and checks `amount` for `day` ("" is today). */
	async function checkOn(page: Page, amount: string, day = ""): Promise<void> {
		await openAs(page, "member", "/spend", NO_TAX);
		await spendReady(page);
		if (day !== "") {
			await page.getByRole("radio", { name: "Pick a day" }).check();
			await page.getByLabel("Which day?").fill(day);
		}
		await check(page, { amount, note: "edge" });
	}

	test("#0192 spending down to exactly the cushion is still a Yes", { tag: "@warning" }, async ({ page }) => {
		// $5,447.50 on Dec 3 less $4,947.50 leaves exactly the $500.00 cushion: "exactly the cushion is fine".
		await checkOn(page, "4947.50");
		// The "Lowest it gets" line belongs to the Yes card: after a warning it is not checked on that run, so the test stops.
		if (!(await expectAnswer(page, "yes"))) return;
		await expect(page.getByText("Lowest it gets is $500.00 on Thu, Dec 3")).toBeVisible();
	});

	test(
		"#0193 one cent past the cushion is a No, while the mortgage money is locked",
		{ tag: "@blocker" },
		async ({ page }) => {
			// $4,947.51 leaves $499.99, under the cushion on Dec 3, which is before the first mortgage payday: inside the lock window.
			await checkOn(page, "4947.51");
			// The reason belongs to the No: after a warning (the page said Ask) it is not checked.
			if (!(await expectAnswer(page, "no"))) return;
			await expect(
				page.getByText(/It would leave the account too low while the mortgage money is locked\./),
			).toBeVisible();
		},
	);

	test(
		"#0194 a day inside the lock window is a No, even when the pot could cover it",
		{ tag: "@blocker" },
		async ({ page }) => {
			// $6,700.00 on Dec 3 (inside the window) leaves the account under the cushion; the pot is not consulted.
			await checkOn(page, "6700");
			// The reasons belong to the No: after a warning (the page said Ask) they are not checked.
			if (!(await expectAnswer(page, "no"))) return;
			await expect(page.getByText(/while the mortgage money is locked\./)).toBeVisible();
			await expect(page.getByText(/from the mortgage pot/)).toHaveCount(0);
		},
	);

	test(
		"#0195 the first day outside the lock window asks the admin for the same amount",
		{ tag: "@blocker" },
		async ({ page }) => {
			// The same $6,700.00 on Fri, Dec 4 (the first mortgage payday: the window is over) dips $56.60 under the cushion on
			// Dec 13, and the pot's $725.00 covers it.
			await checkOn(page, "6700", "2026-12-04");
			// The plan belongs to the Ask: after a warning (the page said No) it is not checked.
			if (!(await expectAnswer(page, "ask"))) return;
			await expect(page.getByText("You'd need $56.60 from the mortgage pot by Sun, Dec 13.")).toBeVisible();
		},
	);

	test(
		"#0196 a pot that covers the shortfall by one cent still means Ask the admin",
		{ tag: "@blocker" },
		async ({ page }) => {
			// $7,368.39 on Tue, Dec 8 is $724.99 more than the most that fits ($6,643.40): the pot's $725.00 covers it by a cent.
			await checkOn(page, "7368.39", "2026-12-08");
			// The plan belongs to the Ask: after a warning (the page said No) it is not checked.
			if (!(await expectAnswer(page, "ask"))) return;
			await expect(page.getByText("You'd need $724.99 from the mortgage pot by Sun, Dec 13.")).toBeVisible();
		},
	);

	test("#0197 a pot one cent short of the shortfall is a No", { tag: "@blocker" }, async ({ page }) => {
		// $7,368.41 needs $725.01 and the pot holds $725.00.
		await checkOn(page, "7368.41", "2026-12-08");
		// The reason belongs to the No: after a warning (the page said Ask) it is not checked.
		if (!(await expectAnswer(page, "no"))) return;
		await expect(page.getByText(/The mortgage pot can't cover it on Sun, Dec 13\./)).toBeVisible();
	});
});
