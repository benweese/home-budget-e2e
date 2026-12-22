import { readFile } from "node:fs/promises";
import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test, type Page } from "@playwright/test";
import { accountFootLink, accountPageLists, openMenuPanel } from "./support/menu";
import { openAs } from "./support/people";

/**
 * "Spending breakdown": its row on the Account page (under Settings and help, for both people) and the page it opens: one fund or
 * tag, what will be sent, and the PDF made in the browser. The demo's own household; no network is used.
 */
async function openBreakdown(page: Page, who: "admin" | "member"): Promise<void> {
	await openAs(page, who, "/spend");
	await openMenuPanel(page);
	await accountFootLink(page).click();
	await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
	await accountPageLists(page).getByRole("link", { name: "Spending breakdown", exact: true }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Spending breakdown" })).toBeVisible();
}

/** Picks the first fund the demo household has, by its place in the list, so no test depends on a fund's name. */
async function pickFirstFund(page: Page): Promise<void> {
	const picker = page.getByRole("combobox", { name: "What is it for?" });
	await expect(picker.getByRole("option", { name: /^Fund: / }).first()).toBeAttached();
	await picker.selectOption({ index: 1 });
	await expect(page.getByRole("heading", { level: 2, name: "What's in the PDF" })).toBeVisible();
}

test.describe("spending breakdown", { tag: "@breakdown" }, () => {
	for (const who of ["admin", "member"] as const) {
		test(`#4520 ${who} opens it from the Account page, picks a fund and downloads the PDF`, async ({
			page,
		}) => {
			await openBreakdown(page, who);
			await pickFirstFund(page);
			await page.getByRole("button", { name: "Make the PDF", exact: true }).click();
			const link = page.getByRole("link", { name: "Download the PDF", exact: true });
			await expect(link).toBeVisible();
			const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
			expect(download.suggestedFilename()).toMatch(/\.pdf$/);
			// The path is Playwright's own download folder, never test input.
			// eslint-disable-next-line security/detect-non-literal-fs-filename
			const bytes = await readFile(await download.path());
			expect(bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
		});
	}

	test(
		"#4521 no automated violations on Spending breakdown: before a pick, the preview and the made PDF",
		{ tag: "@a11y" },
		async ({ page }) => {
			await openBreakdown(page, "member");
			await expectNoA11yViolations(page);
			await pickFirstFund(page);
			await expectNoA11yViolations(page);
			await page.getByRole("button", { name: "Make the PDF", exact: true }).click();
			await expect(page.getByRole("link", { name: "Download the PDF", exact: true })).toBeVisible();
			await expectNoA11yViolations(page);
		},
	);
});
