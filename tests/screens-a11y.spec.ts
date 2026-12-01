import AxeBuilder from "@axe-core/playwright";
import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { NOW, openDashboard, openPage, openReconcile } from "./support/partner";
import { expect, testDemo as test } from "./support/fixtures";

// Automated accessibility checks (axe, WCAG 2.0-2.2 A + AA) of the dashboard and Reconcile in each state, on a phone and a
// desktop, and with forced colours on a desktop. "No automated violations found" is all this says: it is not a claim that
// a screen is accessible. Reading order, focus and the rest are reviewed by hand against home-budget's accessibility notes.

test.describe("Accessibility: the dashboard", { tag: ["@dashboard", "@a11y"] }, () => {
	test("#0113 Gomez's dashboard: no automated violations found", async ({ page }) => {
		await openDashboard(page, { as: "gomez", now: NOW.thursday });
		await expect(page.getByRole("main")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0114 Gomez's dashboard with the chart's numbers open: no automated violations found", async ({
		page,
	}) => {
		await openDashboard(page, { as: "gomez", now: NOW.thursday });
		await page.getByText("Show the numbers").click();
		await expect(page.getByRole("table")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0115 Gomez's dashboard on a stale day: no automated violations found", async ({ page }) => {
		await openDashboard(page, { as: "gomez", now: NOW.staleSunday });
		await expect(page.getByText("Numbers may be out of date.")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0116 Morticia's dashboard (Reconcile disabled): no automated violations found", async ({ page }) => {
		await openDashboard(page, { as: "morticia", now: NOW.thursday });
		await expect(page.getByRole("button", { name: "Reconcile" })).toBeDisabled();
		await expectNoA11yViolations(page);
	});

	test(
		"#0117 forced colours on the dashboard: no violations besides colour contrast",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await page.emulateMedia({ forcedColors: "active" });
			await openDashboard(page, { as: "gomez", now: NOW.thursday });
			// axe's colour-contrast rule reads author colours, not the forced system palette Chromium draws.
			const { violations } = await new AxeBuilder({ page }).disableRules(["color-contrast"]).analyze();
			expect(violations.map((v) => v.id)).toEqual([]);
		},
	);
});

test.describe("Accessibility: Reconcile", { tag: ["@reconcile", "@a11y"] }, () => {
	test(
		"#0118 the page for Gomez: no automated violations found",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openReconcile(page, { as: "gomez", now: NOW.thursday });
			await expect(page.getByRole("main")).toBeVisible();
			await expectNoA11yViolations(page);
		},
	);

	test(
		"#0119 the page while Drop this? is asking: no automated violations found",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openReconcile(page, { as: "gomez", now: NOW.thursday });
			await page.getByRole("button", { name: /^Drop this\?/ }).click();
			await expect(page.getByRole("button", { name: /^No, keep it/ })).toBeFocused();
			await expectNoA11yViolations(page);
		},
	);

	test(
		"#0120 the page with the Failed runs filter on: no automated violations found",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openReconcile(page, { as: "gomez", now: NOW.thursday });
			await page.getByRole("radio", { name: "Failed runs (3)" }).check();
			await expect(page.getByText("Showing 3 of 3 runs.")).toBeVisible();
			await expectNoA11yViolations(page);
		},
	);

	test(
		"#0121 forced colours on the page: no violations besides colour contrast",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await page.emulateMedia({ forcedColors: "active" });
			await openReconcile(page, { as: "gomez", now: NOW.thursday });
			const { violations } = await new AxeBuilder({ page }).disableRules(["color-contrast"]).analyze();
			expect(violations.map((v) => v.id)).toEqual([]);
		},
	);

	test(
		"#0122 the desktop-only card on a phone: no automated violations found",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await openPage(page, "/reconcile", { as: "gomez", now: NOW.thursday }, "Reconcile");
			await expect(page.getByRole("region", { name: "This screen is desktop only" })).toBeVisible();
			await expectNoA11yViolations(page);
		},
	);

	test("#0123 Morticia's 'This page is for the admin': no automated violations found", async ({ page }) => {
		await openPage(page, "/reconcile", { as: "morticia", now: NOW.thursday }, "This page is for the admin");
		await expect(page.getByRole("main")).toBeVisible();
		await expectNoA11yViolations(page);
	});
});
