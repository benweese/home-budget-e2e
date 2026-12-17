import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test } from "@playwright/test";
import {
	addButton,
	addTransaction,
	entry,
	moveForm,
	moveToDayButton,
	openLedger,
	reorderOn,
	showDay,
} from "./support/ledger";
import { out } from "./support/money";

/**
 * The Lynx Ledger under axe (WCAG 2.0 to 2.2 A and AA, through the repo's `expectNoA11yViolations`) in its main states, on a
 * phone and on a wide screen (the same tests run in both projects), and the reader-setting checks that are cheap here.
 * Tagged @ledger (see ledger.spec.ts). "No automated violations found" is all this says: VoiceOver, Dynamic Type, Increase
 * Contrast and Smart Invert still need a person with a device.
 */
test.describe("the Lynx Ledger: accessibility", { tag: ["@ledger", "@a11y"] }, () => {
	/** What each state says in words, so a broken `?mock=` switch (which would scan the default page) cannot pass silently. */
	const states: readonly (readonly [number, string, string, "admin" | "member", string])[] = [
		[121, "the default day", "", "admin", "Above the cushion"],
		[122, "the member's view", "", "member", "Above the cushion"],
		[
			123,
			"a red Danger zone",
			"&mock=red",
			"admin",
			`Mon Dec 14: ${out("335.05")} (below zero, $835.05 under the cushion)`,
		],
		[124, "all clear", "&mock=clear", "admin", "No day in the next 90 days"],
		[125, "numbers that may be out of date", "&mock=stale", "admin", "Numbers may be out of date"],
	];
	for (const [number, name, extra, who, words] of states) {
		test(`#0${String(number)} no automated violations on the ledger: ${name}`, async ({ page }) => {
			await openLedger(page, who, extra);
			await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
			await expect(page.getByText(words).first()).toBeVisible();
			await expectNoA11yViolations(page);
		});
	}

	test(
		"#0350 no automated violations with reordering on and the Move to a day form open",
		{ tag: "@ledger-place" },
		async ({ page }) => {
			await openLedger(page, "admin");
			await reorderOn(page);
			await expectNoA11yViolations(page);
			await moveToDayButton(page, "Gloom Coffee", "2 of 2").click();
			await expect(moveForm(page, "Gloom Coffee")).toBeVisible();
			await expectNoA11yViolations(page);
		},
	);

	test("#0126 no automated violations after a Danger zone jump", async ({ page }) => {
		await openLedger(page, "admin");
		await page.getByRole("button", { name: "Danger zone" }).click();
		await expect(page.getByRole("heading", { level: 2, name: "Mon Dec 14" })).toBeFocused();
		await expectNoA11yViolations(page);
	});

	test("#0127 no automated violations on another day, folded and locked", async ({ page }) => {
		await openLedger(page, "admin");
		await showDay(page, "2026-11-30", "Mon Nov 30");
		await expect(page.getByText("Weekend folded in")).toBeVisible();
		await expectNoA11yViolations(page);
		await showDay(page, "2026-12-01", "Tue Dec 1");
		await expectNoA11yViolations(page);
	});

	test("#0128 no automated violations with the Add form open, with mistakes, and after an add", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await addButton(page).click();
		await expect(page.getByLabel("Amount")).toBeFocused();
		await expectNoA11yViolations(page);
		await page.getByRole("radio", { name: "Income (money in)" }).check();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Add transaction" }).click();
		await expect(page.getByText(/^Nothing was added\./)).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Close" }).click();
		await addTransaction(page, { amount: "6.40", note: "Test tea" });
		await expect(page.getByRole("button", { name: "Undo adding Test tea" })).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test(
		"#0129 no automated violations with an edit form open, asking to Remove, and saved",
		{ tag: "@ledger" },
		async ({ page }) => {
			await openLedger(page, "admin");
			await entry(page, "Lurch Hardware", "$32.10").click();
			await expect(page.getByLabel("Amount")).toBeFocused();
			await expectNoA11yViolations(page);
			await page.getByRole("button", { name: "Remove this transaction" }).click();
			await expect(
				page.getByRole("group", { name: `Remove Lurch Hardware, ${out("32.10")}?` }),
			).toBeVisible();
			await expectNoA11yViolations(page);
			await page.getByRole("button", { name: "Keep it" }).click();
			await page.getByLabel("Amount").fill("0");
			await page.getByRole("button", { name: "Save changes" }).click();
			await expect(page.getByText(/^Nothing was saved\./)).toBeVisible();
			await expectNoA11yViolations(page);
			await page.getByLabel("Amount").fill("35.00");
			await page.getByRole("button", { name: "Save changes" }).click();
			await expect(page.getByRole("button", { name: "Undo editing Lurch Hardware" })).toBeVisible();
			await expectNoA11yViolations(page);
		},
	);

	test(
		"#0130 no automated violations on a locked entry and on another person's Private one",
		{ tag: "@ledger" },
		async ({ page }) => {
			await openLedger(page, "admin");
			await showDay(page, "2026-12-01", "Tue Dec 1");
			await entry(page, "Graveside Grocer", "$87.40").click();
			await expect(page.getByRole("checkbox", { name: "Private" })).toBeVisible();
			await expectNoA11yViolations(page);
			await showDay(page, "2026-12-04", "Fri Dec 4");
			await entry(page, "Private transaction").click();
			await expect(page.getByText(/Only Morticia can undo it\./)).toBeVisible();
			await expectNoA11yViolations(page);
		},
	);
});

test.describe("the Lynx Ledger: layout and reader settings", { tag: ["@ledger", "@layout"] }, () => {
	test(
		"#0131 at 390px the ledger never scrolls sideways, with a form open or not",
		{ tag: ["@iphone-only", "@ledger"] },
		async ({ page }) => {
			await page.setViewportSize({ width: 390, height: 844 });
			await openLedger(page, "admin");
			const overflow = () =>
				page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
			expect(await overflow(), "the day").toBeLessThanOrEqual(1);
			await entry(page, "Lurch Hardware", "$32.10").click();
			await expect(page.getByLabel("Amount")).toBeFocused();
			expect(await overflow(), "an edit form").toBeLessThanOrEqual(1);
			await page.getByRole("button", { name: "Close" }).click();
			await addButton(page).click();
			expect(await overflow(), "the Add form").toBeLessThanOrEqual(1);
		},
	);

	test(
		"#0132 at the largest text size (310%) the ledger never scrolls sideways, with the Add form open",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await openLedger(page, "admin");
			await addButton(page).click();
			// Through the CSSOM: the app's CSP blocks injected <style> tags.
			await page.evaluate(() => {
				document.documentElement.style.setProperty("font-size", "310%", "important");
			});
			const overflow = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
			);
			expect(overflow, "the ledger scrolls sideways at 310% text").toBeLessThanOrEqual(1);
			// Still one day, with the same controls.
			await expect(page.getByRole("button", { name: "Tomorrow" })).toBeVisible();
		},
	);

	test(
		"#0133 on a wide screen the five days sit side by side without scrolling sideways",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openLedger(page, "admin");
			const overflow = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
			);
			expect(overflow).toBeLessThanOrEqual(1);
			const tops = await page
				.getByRole("heading", { level: 2 })
				.filter({ hasText: /^(Tue|Wed|Thu|Fri|Sat|Sun|Mon) / })
				.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
			expect(tops).toHaveLength(5);
			// One row: the five days start at the same height.
			expect(new Set(tops).size).toBe(1);
		},
	);
});
