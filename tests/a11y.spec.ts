import AxeBuilder from "@axe-core/playwright";
import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test } from "@playwright/test";

test.describe("accessibility", { tag: "@a11y" }, () => {
	// The pages people use, as each person, in the demo's default state.
	const pages = [
		"/spend?as=member",
		"/spend?as=admin",
		"/dashboard?as=admin",
		"/dashboard?as=member",
		"/help",
		"/emergency",
	];
	for (const path of pages) {
		test(`#0070 no automated violations on ${path}`, async ({ page }) => {
			await page.goto(path);
			await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
			await expectNoA11yViolations(page);
		});
	}

	test("#0071 no automated violations on Reconcile", { tag: "@desktop-only" }, async ({ page }) => {
		await page.goto("/reconcile?as=admin");
		await expect(page.getByText("3 items need you.")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0072 no automated violations on Partner's page after a Yes answer", async ({ page }) => {
		await page.goto("/spend?as=member");
		await page.getByLabel("Amount").fill("12.50");
		await page.getByLabel("What is it?").fill("tea");
		await page.getByRole("button", { name: "Check" }).click();
		await expect(page.getByRole("heading", { level: 2, name: "Yes" })).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0084 no automated violations on Partner's page after Add it, with the new row in Recently added", async ({
		page,
	}) => {
		await page.goto("/spend?as=member");
		await page.getByLabel("Amount").fill("12.50");
		await page.getByLabel("What is it?").fill("tea");
		await page.getByRole("button", { name: "Check" }).click();
		await page.getByRole("button", { name: "Add it" }).click();
		await expect(page.getByRole("button", { name: /^Undo tea/ })).toBeVisible();
		await expectNoA11yViolations(page);
	});

	for (const path of ["/", "/gallery"]) {
		test(`#0006 no automated violations on ${path} (WCAG 2.0–2.2 A + AA)`, async ({ page }) => {
			// The gallery holds every state of every page, so axe has a lot to read (about 30 s on CI and growing).
			if (path === "/gallery") test.slow();
			await page.goto(path);
			await expect(page.getByRole("main")).toBeVisible();
			await expectNoA11yViolations(page);
		});
	}

	for (const path of ["/", "/gallery"]) {
		test(
			`#0007 forced colours on ${path}: no violations besides colour contrast`,
			{ tag: "@desktop-only" },
			async ({ page }) => {
				if (path === "/gallery") test.slow();
				await page.emulateMedia({ forcedColors: "active" });
				await page.goto(path);
				// axe's colour-contrast rule reads author colours, not the forced system palette Chromium draws.
				const { violations } = await new AxeBuilder({ page }).disableRules(["color-contrast"]).analyze();
				expect(violations.map((v) => v.id)).toEqual([]);
			},
		);
	}
});
