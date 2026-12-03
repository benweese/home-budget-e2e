import { expect, test } from "@playwright/test";
import { openLedger } from "./support/ledger";

/**
 * The ledger's envelope strip ("Envelopes this week"): on a phone it is folded behind one button that shows the Open total as
 * text, and a wide screen has no button and always shows the cards. Tagged @ledger and @ledger-collapse: the fold is the
 * shared envelope widget's change, so playwright.config.ts also leaves these out for an app whose widget doesn't have it yet.
 */
test.describe("the Lynx Ledger: the envelope strip", { tag: ["@ledger", "@ledger-collapse"] }, () => {
	test(
		"#0134 on a phone the strip is folded and shows the Open total as text; the button opens it",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await openLedger(page, "admin");
			const toggle = page.getByRole("button", { name: "Envelopes this week" });
			await expect(toggle).toHaveAttribute("aria-expanded", "false");
			await expect(page.getByText(/^Open \$[\d,]+\.\d\d/)).toBeVisible();
			await expect(page.getByText(/held back for this week's envelopes/)).toBeAttached();
			await expect(page.getByText("left", { exact: false }).first()).toBeHidden();
			await expect(page.getByText("Groceries").first()).toBeHidden();
			await toggle.click();
			await expect(toggle).toHaveAttribute("aria-expanded", "true");
			await expect(page.getByText("Groceries").first()).toBeVisible();
			await expect(page.getByText("$137.60 left")).toBeVisible();
			await expect(page.getByText(/^Open \$[\d,]+\.\d\d/)).toHaveCount(0);
			await toggle.click();
			await expect(toggle).toHaveAttribute("aria-expanded", "false");
		},
	);

	test(
		"#0135 on a wide screen there is no button: the heading is plain and the cards are always shown",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openLedger(page, "admin");
			await expect(page.getByRole("heading", { level: 2, name: "Envelopes this week" })).toBeVisible();
			await expect(page.getByRole("button", { name: "Envelopes this week" })).toHaveCount(0);
			await expect(page.getByText("Groceries").first()).toBeVisible();
			await expect(page.getByText("$137.60 left")).toBeVisible();
			await expect(page.getByText(/^Open \$/)).toHaveCount(0);
		},
	);
});
