import { expect, test, type Page } from "@playwright/test";
import {
	addButton,
	addTransaction,
	announcement,
	dayHeading,
	entry,
	entryRow,
	openLedger,
	showDay,
} from "./support/ledger";
import { openMenu } from "./support/menu";
import { income, inOutTotals, out } from "./support/money";

/** The range between Last week and Next week (the envelope strip says the same words once more, above it, so the last one). */
const range = (page: Page, text: string) => page.getByText(text).last();

/**
 * The Lynx Ledger (home-budget's `/ledger`): the day-by-day view, moving between days, the Danger zone and Add a transaction.
 * Tagged @ledger.
 * The demo's Thursday, Dec 3, is today; a phone shows one day and a wide screen five (from 60rem).
 */
test.describe("the Lynx Ledger: days", { tag: "@ledger" }, () => {
	test(
		"#0092 a phone shows one day, today, with Checking today above it",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await openLedger(page, "admin");
			await expect(page.getByText("$1,089.90").first()).toBeVisible();
			await expect(page.getByText("Above the cushion").first()).toBeVisible();
			await expect(dayHeading(page, "Thu Dec 3")).toBeVisible();
			// The other days are in the page but not on this screen, so a screen reader meets one.
			for (const other of ["Tue Dec 1", "Wed Dec 2", "Fri Dec 4", "Sat Dec 5"]) {
				await expect(dayHeading(page, other)).toHaveCount(0);
			}
			await expect(page.getByRole("button", { name: "Last week" })).toHaveCount(0);
		},
	);

	test(
		"#0093 on a phone Tomorrow and Yesterday move a day, put focus on its heading and say its balance",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await openLedger(page, "admin");
			await page.getByRole("button", { name: "Tomorrow" }).click();
			await expect(dayHeading(page, "Fri Dec 4")).toBeFocused();
			await expect(announcement(page, "Fri Dec 4. End of day $3,132.55. Above the cushion.")).toHaveCount(1);
			await expect(dayHeading(page, "Thu Dec 3")).toHaveCount(0);
			// Away from today the buttons are Day before / Today / Day after.
			await expect(page.getByRole("button", { name: "Tomorrow" })).toHaveCount(0);
			await page.getByRole("button", { name: "Day before" }).click();
			await expect(dayHeading(page, "Thu Dec 3")).toBeFocused();
			await page.getByRole("button", { name: "Yesterday" }).click();
			await expect(dayHeading(page, "Wed Dec 2")).toBeFocused();
			await expect(announcement(page, /^Wed Dec 2\. End of day \$1,541\.50\./)).toHaveCount(1);
		},
	);

	test(
		"#0094 on a phone Today says why it does nothing on today, and brings you back from another day",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await openLedger(page, "admin");
			const today = page.getByRole("button", { name: "Today" });
			await expect(today).toHaveAttribute("aria-disabled", "true");
			await expect(today).toHaveAccessibleDescription("You are already on today.");
			await page.getByRole("button", { name: "Tomorrow" }).click();
			await expect(page.getByRole("button", { name: "Today" })).not.toHaveAttribute("aria-disabled");
			await page.getByRole("button", { name: "Day after" }).click();
			// A weekend that is still ahead keeps its days apart: Friday's next day is Saturday.
			await expect(dayHeading(page, "Sat Dec 5")).toBeFocused();
			await page.getByRole("button", { name: "Today" }).click();
			await expect(dayHeading(page, "Thu Dec 3")).toBeFocused();
		},
	);

	test(
		"#0095 a wide screen shows five days with today in the middle, and no Yesterday or Tomorrow",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openLedger(page, "admin");
			for (const day of ["Tue Dec 1", "Wed Dec 2", "Thu Dec 3", "Fri Dec 4", "Sat Dec 5"]) {
				await expect(dayHeading(page, day)).toBeVisible();
			}
			// Five days (the page has other level-2 headings, like the envelope strip's).
			await expect(
				page.getByRole("heading", { level: 2 }).filter({ hasText: /^(Tue|Wed|Thu|Fri|Sat|Sun|Mon) / }),
			).toHaveCount(5);
			await expect(range(page, "Tue Dec 1 to Sat Dec 5")).toBeVisible();
			await expect(page.getByRole("button", { name: "Tomorrow" })).toHaveCount(0);
			await expect(page.getByRole("button", { name: "Yesterday" })).toHaveCount(0);
			// Each day says what kind of day it is, in words.
			await expect(page.getByText("Day posted and locked")).toBeVisible();
			await expect(page.getByText("Payday", { exact: true })).toBeVisible();
			await expect(
				page.getByText("Tue Dec 1 is posted and locked, so nothing can be added to it."),
			).toBeVisible();
		},
	);

	test(
		"#0096 on a wide screen Last week, Next week and Back to today move five days at a time",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openLedger(page, "admin");
			const back = page.getByRole("button", { name: "Back to today" });
			await expect(back).toHaveAttribute("aria-disabled", "true");
			await expect(back).toHaveAccessibleDescription("You are already on today.");
			await page.getByRole("button", { name: "Last week" }).click();
			await expect(page.getByText("Mon Nov 23 to Mon Nov 30")).toBeVisible();
			await expect(dayHeading(page, "Thu Dec 3")).toHaveCount(0);
			await expect(announcement(page, /^Wed Nov 25\. End of day/)).toHaveCount(1);
			await page.getByRole("button", { name: "Next week" }).click();
			await expect(range(page, "Tue Dec 1 to Sat Dec 5")).toBeVisible();
			await page.getByRole("button", { name: "Next week" }).click();
			await expect(page.getByText("Sun Dec 6 to Thu Dec 10")).toBeVisible();
			await expect(dayHeading(page, "Thu Dec 10")).toBeVisible();
			await expect(back).not.toHaveAttribute("aria-disabled");
			await back.click();
			await expect(range(page, "Tue Dec 1 to Sat Dec 5")).toBeVisible();
			await expect(dayHeading(page, "Thu Dec 3")).toBeVisible();
			await expect(announcement(page, "Thu Dec 3. End of day $1,089.90. Above the cushion.")).toHaveCount(1);
		},
	);

	test("#0097 a weekend that is over and posted is folded into the next business day, and says so", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await showDay(page, "2026-11-30", "Mon Nov 30");
		await expect(page.getByText("Weekend folded in")).toBeVisible();
		await expect(
			page.getByText("Includes Sat Nov 28 and Sun Nov 29. The bank posts these on Mon."),
		).toBeVisible();
		// There is no column of its own for that Saturday or Sunday.
		await expect(dayHeading(page, "Sat Nov 28")).toHaveCount(0);
		await expect(dayHeading(page, "Sun Nov 29")).toHaveCount(0);
	});

	test(
		"#0142 a weekend still ahead keeps a column for each day, and nothing is folded in",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openLedger(page, "admin");
			await showDay(page, "2026-12-06", "Sun Dec 6");
			await expect(dayHeading(page, "Sat Dec 5")).toBeVisible();
			await expect(dayHeading(page, "Mon Dec 7")).toBeVisible();
			await expect(page.getByText("Weekend folded in")).toHaveCount(0);
			await expect(page.getByText("The bank posts these on Mon.")).toHaveCount(0);
		},
	);

	test("#0098 a holiday is folded into the next business day, and says so", async ({ page }) => {
		await openLedger(page, "admin");
		await showDay(page, "2026-11-27", "Fri Nov 27");
		await expect(page.getByText("Thanksgiving Day")).toBeVisible();
		await expect(page.getByText("Includes Thu Nov 26. The bank posts it on Fri.")).toBeVisible();
		await expect(dayHeading(page, "Thu Nov 26")).toHaveCount(0);
		// The folded charge says it came from Thursday, in its own tag, and keeps its amount.
		const folded = entryRow(page, "Raven Eats", "$58.30");
		await expect(folded).toBeVisible();
		await expect(folded.getByText("Thu", { exact: true })).toBeVisible();
	});

	test("#0099 Pick a day moves only when Show this day is pressed, and a missing day says why on the field", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		const pick = page.getByLabel("Pick a day");
		await pick.fill("2026-12-10");
		// Settled first (the field holds the day, today is still shown), then the negative.
		await expect(pick).toHaveValue("2026-12-10");
		await expect(dayHeading(page, "Thu Dec 3")).toBeVisible();
		await expect(dayHeading(page, "Thu Dec 10")).toHaveCount(0);
		await page.getByRole("button", { name: "Show this day" }).click();
		await expect(dayHeading(page, "Thu Dec 10")).toBeFocused();
		await expect(announcement(page, /^Thu Dec 10\. End of day \$1,896\.20\./)).toHaveCount(1);
		await pick.fill("");
		await page.getByRole("button", { name: "Show this day" }).click();
		await expect(pick).toHaveAttribute("aria-invalid", "true");
		// Typing takes the mistake away.
		await pick.fill("2026-12-11");
		await expect(pick).not.toHaveAttribute("aria-invalid");
	});

	test("#0100 the ledger is in the Menu for both people and opens from it", async ({ page }) => {
		for (const who of ["admin", "member"] as const) {
			await page.goto(`/spend?as=${who}`);
			const nav = await openMenu(page);
			await nav.getByRole("link", { name: "The Lynx Ledger", exact: true }).click();
			await expect(page.getByRole("heading", { level: 1, name: "The Lynx Ledger" })).toBeVisible();
			await expect(addButton(page)).toBeVisible();
		}
	});
});

test.describe("the Lynx Ledger: Danger zone", { tag: "@ledger" }, () => {
	test("#0101 yellow: Danger zone lists the days under the cushion and each press jumps to the next, then wraps", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		const button = page.getByRole("button", { name: "Danger zone" });
		await expect(page.getByText("1 day under the $500.00 cushion:")).toBeVisible();
		const list = page.getByRole("listitem").filter({ hasText: "under the cushion)" });
		await expect(list).toHaveText(["Mon Dec 14: $364.95 ($135.05 under the cushion)"]);
		await button.click();
		await expect(dayHeading(page, "Mon Dec 14")).toBeFocused();
		await expect(announcement(page, /^Danger zone 1 of 1/)).toHaveCount(1);
		// With one day listed, the next press wraps straight back to it.
		await button.click();
		await expect(dayHeading(page, "Mon Dec 14")).toBeFocused();
		await expect(announcement(page, /^Danger zone 1 of 1/)).toHaveCount(1);
	});

	test("#0102 red: a day below zero is listed and named in words, and each press jumps to the next", async ({
		page,
	}) => {
		await openLedger(page, "admin", "&mock=red");
		const button = page.getByRole("button", { name: "Danger zone" });
		await expect(page.getByText("at least one below zero:")).toBeVisible();
		await expect(
			page.getByText(`Mon Dec 14: ${out("335.05")} (below zero, $835.05 under the cushion)`),
		).toBeVisible();
		await button.click();
		await expect(dayHeading(page, "Fri Dec 11")).toBeFocused();
		await expect(announcement(page, /^Danger zone 1 of \d+: Fri Dec 11\./)).toHaveCount(1);
		await button.click();
		// A weekend ahead is a column per day, so each day is its own stop.
		await expect(announcement(page, /^Danger zone 2 of \d+: Sat Dec 12\./)).toHaveCount(1);
		await button.click();
		await expect(announcement(page, /^Danger zone 3 of \d+: Sun Dec 13\./)).toHaveCount(1);
		await button.click();
		await expect(announcement(page, /^Danger zone 4 of \d+: Mon Dec 14\..*below zero/)).toHaveCount(1);
		await expect(dayHeading(page, "Mon Dec 14")).toBeFocused();
		// Past the last of the listed days it starts again from the first.
		const total = await page
			.getByRole("listitem")
			.filter({ hasText: /under the cushion\)/ })
			.count();
		expect(total).toBeGreaterThan(4);
		for (let next = 5; next <= total; next++) {
			await button.click();
		}
		await expect(announcement(page, `Danger zone ${String(total)} of ${String(total)}:`)).toHaveCount(1);
		await button.click();
		await expect(announcement(page, `Danger zone 1 of ${String(total)}: Fri Dec 11.`)).toHaveCount(1);
		await expect(dayHeading(page, "Fri Dec 11")).toBeFocused();
	});

	test("#0103 all clear: no Danger zone button, and a line with a check says so", async ({ page }) => {
		await openLedger(page, "admin", "&mock=clear");
		await expect(page.getByRole("button", { name: "Danger zone" })).toHaveCount(0);
		await expect(page.getByText("No day in the next 90 days goes under the $500.00 cushion.")).toBeVisible();
		await expect(addButton(page)).toBeVisible();
	});
});

test.describe("the Lynx Ledger: Add a transaction", { tag: "@ledger" }, () => {
	test("#0104 the form opens on the page with focus on Amount, and Close puts it away and returns focus", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		const add = addButton(page);
		await expect(add).toHaveAttribute("aria-expanded", "false");
		await add.click();
		await expect(add).toHaveAttribute("aria-expanded", "true");
		await expect(page.getByRole("heading", { level: 2, name: "Add a transaction" })).toBeVisible();
		await expect(page.getByLabel("Amount")).toBeFocused();
		await expect(page.getByLabel("Which day?")).toHaveValue("2026-12-03");
		await expect(page.getByRole("radio", { name: "Charge (money out)" })).toBeChecked();
		await page.getByRole("button", { name: "Close" }).click();
		await expect(page.getByRole("heading", { level: 2, name: "Add a transaction" })).toHaveCount(0);
		await expect(add).toBeFocused();
	});

	test("#0105 a charge is added with its envelope, shows on the day, and Undo deletes it for good, in words", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await expect(page.getByText(inOutTotals("0.00", "51.60"))).toBeVisible();
		await addButton(page).click();
		await page.getByLabel("Amount").fill("6.40");
		await page.getByLabel("What is it?").fill("Test tea");
		await page.getByLabel("Which envelope?").selectOption({ label: "Groceries" });
		await page.getByRole("button", { name: "Add transaction" }).click();
		const added = page
			.getByRole("status")
			.filter({ hasText: /^Added\. Test tea, [-\u2212]\$6\.40, Thu Dec 3\./ });
		await expect(added).toBeVisible();
		await expect(added).toBeFocused();
		await expect(entryRow(page, "Test tea")).toContainText("Money out");
		await expect(entryRow(page, "Test tea")).toContainText(out("6.40"));
		await expect(entryRow(page, "Test tea")).toContainText("Charged");
		await expect(entryRow(page, "Test tea")).toContainText("Groceries");
		await expect(page.getByText(inOutTotals("0.00", "58.00"))).toBeVisible();
		// The form is ready for the next one.
		await expect(page.getByLabel("Amount")).toHaveValue("");
		await page.getByRole("button", { name: "Undo adding Test tea" }).click();
		await expect(page.getByText(/deleted for good/)).toBeVisible();
		await expect(entryRow(page, "Test tea")).toHaveCount(0);
		await expect(page.getByText(inOutTotals("0.00", "51.60"))).toBeVisible();
	});

	test("#0136 on today a charge comes out Charged, and on a day ahead it comes out Planned", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await addTransaction(page, { amount: "3.10", note: "Test today" });
		await expect(page.getByText(/^Added\. Test today, [-\u2212]\$3\.10, Thu Dec 3\./)).toBeVisible();
		await expect(entryRow(page, "Test today")).toContainText("Charged");
		await expect(entryRow(page, "Test today")).not.toContainText("Planned");
		await showDay(page, "2026-12-04", "Fri Dec 4");
		await page.getByRole("button", { name: "Add a transaction on Fri Dec 4" }).click();
		await page.getByLabel("Amount").fill("4.20");
		await page.getByLabel("What is it?").fill("Test ahead");
		await page.getByRole("button", { name: "Add transaction" }).click();
		await expect(page.getByText(/^Added\. Test ahead, [-\u2212]\$4\.20, Fri Dec 4\./)).toBeVisible();
		await expect(entryRow(page, "Test ahead")).toContainText("Planned");
		await expect(entryRow(page, "Test ahead")).not.toContainText("Charged");
	});

	test("#0106 income lists only funds (with the reason) and is added as money in", async ({ page }) => {
		await openLedger(page, "admin");
		await addButton(page).click();
		const envelope = page.getByLabel("Which envelope?");
		await expect(envelope).toBeEnabled();
		await page.getByRole("radio", { name: "Income (money in)" }).check();
		await expect(envelope).toBeEnabled();
		await expect(envelope).toHaveAccessibleDescription(/^Only a fund takes money in\./);
		await expect(envelope.getByRole("option", { name: "Groceries" })).toHaveCount(0);
		await expect(envelope.getByRole("option", { name: "Uncle Fester's gift" })).toHaveCount(1);
		await page.getByLabel("Amount").fill("40.00");
		await page.getByLabel("What is it?").fill("Test refund");
		await page.getByRole("button", { name: "Add transaction" }).click();
		await expect(page.getByText(`Added. Test refund, ${income("40.00")}, Thu Dec 3.`)).toBeVisible();
		await expect(entryRow(page, "Test refund")).toContainText("Money in");
		await expect(entryRow(page, "Test refund")).toContainText(income("40.00"));
		await expect(page.getByText(inOutTotals("40.00", "51.60"))).toBeVisible();
		// Back to a charge: the envelope comes back.
		await page.getByRole("radio", { name: "Charge (money out)" }).check();
		await expect(envelope).toBeEnabled();
	});

	test("#0107 an empty form names every mistake on its field, once in a summary, with focus on the first", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await addButton(page).click();
		await page.getByLabel("Which day?").fill("2030-01-01");
		await page.getByRole("button", { name: "Add transaction" }).click();
		await expect(
			page.getByText(/^Nothing was added\. Fix the 3 marked fields and try again\.$/),
		).toBeVisible();
		for (const field of ["Amount", "What is it?", "Which day?"]) {
			await expect(page.getByLabel(field)).toHaveAttribute("aria-invalid", "true");
		}
		await expect(page.getByLabel("Amount")).toBeFocused();
		// Nothing was written.
		await expect(page.getByText(inOutTotals("0.00", "51.60"))).toBeVisible();
	});

	test("#0108 a locked day is refused in words, on the day field, with focus there", async ({ page }) => {
		await openLedger(page, "admin");
		await addButton(page).click();
		await page.getByLabel("Amount").fill("12.50");
		await page.getByLabel("What is it?").fill("Test coffee");
		await page.getByLabel("Which day?").fill("2026-12-01");
		await page.getByRole("button", { name: "Add transaction" }).click();
		await expect(
			page.getByText(/Tue Dec 1 is posted and locked, so nothing can be added to it\./).first(),
		).toBeVisible();
		await expect(page.getByLabel("Which day?")).toHaveAttribute("aria-invalid", "true");
		await expect(page.getByLabel("Which day?")).toBeFocused();
		await expect(entryRow(page, "Test coffee")).toHaveCount(0);
	});

	test("#0109 a day's own Add button opens the form on that day", async ({ page }) => {
		await openLedger(page, "admin");
		await showDay(page, "2026-12-04", "Fri Dec 4");
		await page.getByRole("button", { name: "Add a transaction on Fri Dec 4" }).click();
		await expect(page.getByLabel("Which day?")).toHaveValue("2026-12-04");
		await expect(page.getByLabel("Amount")).toBeFocused();
		// A locked day has no Add button of its own.
		await showDay(page, "2026-12-01", "Tue Dec 1");
		await expect(page.getByRole("button", { name: "Add a transaction on Tue Dec 1" })).toHaveCount(0);
	});

	test("#0110 Private as it is added: the charge says Private on the day, with its words kept", async ({
		page,
	}) => {
		await openLedger(page, "member");
		await addButton(page).click();
		await page.getByLabel("Amount").fill("9.99");
		await page.getByLabel("What is it?").fill("Test surprise");
		await page.getByRole("checkbox", { name: "Private" }).check();
		await page.getByRole("button", { name: "Add transaction" }).click();
		await expect(page.getByText(/^Added\. Test surprise, [-\u2212]\$9\.99, Thu Dec 3\./)).toBeVisible();
		// Its owner still reads what it was; the tag says it is hidden from the other person.
		await expect(entryRow(page, "Test surprise")).toContainText("Private");
		await expect(entryRow(page, "Test surprise")).toContainText(out("9.99"));
	});
});

/**
 * The money rule on the ledger (home-budget's one rule for every amount): money out is red with a real minus (U+2212),
 * money in is green with no sign, and the sign is not the only cue for a screen reader. Fri Dec 4 holds a planned charge,
 * Pugsley's school trip ($60.00); Fri Jan 8 a planned income, Morticia's commission ($1,290.00).
 */
test.describe("the Lynx Ledger: money out and money in", { tag: ["@ledger", "@money-rule"] }, () => {
	test("#0165 money out reads with a minus, money in with no sign, and no amount on the page carries a plus", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await showDay(page, "2026-12-04", "Fri Dec 4");
		const trip = entryRow(page, "Pugsley's school trip", "$60.00");
		await expect(trip).toContainText(out("60.00"));
		await showDay(page, "2027-01-08", "Fri Jan 8");
		const commission = entryRow(page, "Morticia's commission", "$1,290.00");
		await expect(commission).toContainText("$1,290.00");
		await expect(commission).not.toContainText("+$1,290.00");
		await expect(commission).not.toContainText(out("1,290.00"));
		await expect(page.getByRole("main")).not.toContainText(/\+\$\d/);
	});

	test("#0166 a screen reader hears Money out or Money in before the amount, so the sign is not the only cue", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await showDay(page, "2026-12-04", "Fri Dec 4");
		await expect(entry(page, "Pugsley's school trip", "$60.00")).toHaveAccessibleName(/Money out/);
		await showDay(page, "2027-01-08", "Fri Jan 8");
		await expect(entry(page, "Morticia's commission", "$1,290.00")).toHaveAccessibleName(/Money in/);
	});

	test("#0167 money out is red and money in is green (the colours differ, and each leans the way it should)", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		const colour = async (name: string, amount: string) => {
			const rgb = await entryRow(page, name, amount)
				.locator(".hb-money")
				.first()
				.evaluate((node) => getComputedStyle(node).color);
			const [red = 0, green = 0] = (rgb.match(/[\d.]+/g) ?? []).map(Number);
			return { red, green };
		};
		await showDay(page, "2026-12-04", "Fri Dec 4");
		const spent = await colour("Pugsley's school trip", "$60.00");
		await showDay(page, "2027-01-08", "Fri Jan 8");
		const earned = await colour("Morticia's commission", "$1,290.00");
		expect(spent.red).toBeGreaterThan(spent.green);
		expect(earned.green).toBeGreaterThan(earned.red);
	});

	test("#4413 today's day says what the envelopes hold beside In and Out", async ({ page }) => {
		await openLedger(page, "admin");
		// Today (Thu Dec 3) has the custom envelope's reserve in its balance: money held, not a line.
		const today = page.getByRole("region", { name: "Thu Dec 3", exact: true });
		await expect(today.getByText(/Out .*\$[\d,.]+ · Held for envelopes /)).toBeVisible();
	});
});
