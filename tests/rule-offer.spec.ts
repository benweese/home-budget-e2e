import { expect, test, type Page } from "@playwright/test";
import { entry, openLedger } from "./support/ledger";

/**
 * "Always put X in Y?" after the admin moves a charge to another envelope on the Lynx Ledger. Tagged @ledger. Every page load
 * starts the demo over. Today (Thu Dec 3) holds Lurch Hardware (-$32.10) in Shopping.
 */
test.describe("the Lynx Ledger: always put it there?", { tag: "@ledger" }, () => {
	const offer = (page: Page) =>
		page.getByRole("group", { name: /^(Always put|Change the rule for) Lurch Hardware/ });

	/** Opens today's Lurch Hardware, picks Eating out and presses Save changes. */
	async function moveToEatingOut(page: Page): Promise<void> {
		await entry(page, "Lurch Hardware", "$32.10").click();
		await page.getByLabel("Which envelope?").selectOption({ label: "Eating out" });
		await page.getByRole("button", { name: "Save changes" }).click();
	}

	test("#0498 the admin is asked, with the box off and focus on the question", async ({ page }) => {
		await openLedger(page, "admin");
		await moveToEatingOut(page);
		await expect(offer(page)).toBeVisible();
		await expect(offer(page)).toContainText("Eating out");
		await expect(offer(page)).toBeFocused();
		await expect(page.getByRole("checkbox", { name: "Also apply to earlier entries" })).not.toBeChecked();
		await expect(page.getByRole("button", { name: /^Yes, (always|change it)$/ })).toBeVisible();
		await expect(page.getByRole("button", { name: "Just this once" })).toBeVisible();
	});

	test("#0499 Just this once makes no rule and says so, and focus goes to the words", async ({ page }) => {
		await openLedger(page, "admin");
		await moveToEatingOut(page);
		await page.getByRole("button", { name: "Just this once" }).click();
		await expect(offer(page)).toHaveCount(0);
		const said = page.getByText("Okay, just this once. No rule for Lurch Hardware.");
		await expect(said).toBeVisible();
		await expect(said.locator("..")).toBeFocused();
	});

	test("#0500 Yes writes the rule and says what it did", async ({ page }) => {
		await openLedger(page, "admin");
		await moveToEatingOut(page);
		await page.getByRole("button", { name: /^Yes, (always|change it)$/ }).click();
		await expect(offer(page)).toHaveCount(0);
		await expect(page.getByText(/^Done\. .*Lurch Hardware.*Eating out\./)).toBeVisible();
	});

	test("#0501 a Member is asked nothing", async ({ page }) => {
		await openLedger(page, "member");
		await moveToEatingOut(page);
		await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);
		await expect(offer(page)).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Just this once" })).toHaveCount(0);
	});

	test("#0502 ticking the box says how many earlier entries would change before Yes, and Yes still says what it did", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await moveToEatingOut(page);
		await page.getByRole("checkbox", { name: "Also apply to earlier entries" }).check();
		await expect(offer(page)).toContainText(/(No earlier entries|\d+ earlier entr(y|ies)) would change\./);
		// Nothing is saved yet: the question is still there.
		await expect(offer(page)).toBeVisible();
		await page.getByRole("button", { name: /^Yes, (always|change it)$/ }).click();
		await expect(offer(page)).toHaveCount(0);
		await expect(page.getByText(/^Done\. .*Lurch Hardware.*Eating out\./)).toBeVisible();
	});

	test("#0503 the offer's polite live region is on the page before it has words, and the words go into the same node", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await moveToEatingOut(page);
		const live = page.locator(".rule-offer-status");
		await expect(live).toHaveAttribute("aria-live", "polite");
		await expect(live).not.toHaveAttribute("role", /.+/);
		await expect(live).toBeEmpty();
		await live.evaluate((node) => {
			node.setAttribute("data-probe", "same-node");
		});
		await page.getByRole("button", { name: "Just this once" }).click();
		await expect(live).toContainText("Okay, just this once. No rule for Lurch Hardware.");
		await expect(live).toHaveAttribute("data-probe", "same-node");
	});
});
