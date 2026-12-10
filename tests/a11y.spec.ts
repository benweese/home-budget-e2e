import AxeBuilder from "@axe-core/playwright";
import { expectNoA11yViolations, WCAG_AA_TAGS } from "@benweese/playwright-test-commons";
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

	test(
		"#0181 no automated violations on Reconcile on a phone, with a failed pull",
		{
			tag: "@iphone-only",
		},
		async ({ page }) => {
			await page.goto("/reconcile?as=admin&mock=failedpull");
			await expect(
				page.getByRole("region", { name: "Last run" }).getByText(/The latest bank pull failed\./),
			).toBeVisible();
			await expectNoA11yViolations(page);
			await page.locator("details.rec-history summary").click();
			await expectNoA11yViolations(page);
		},
	);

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
			// The gallery holds tens of thousands of nodes (every state of every page). Loading it can take longer than
			// the default time on a busy runner, and axe's frame-by-frame scan is slow on it and can lose the page
			// ("Execution context was destroyed"), so allow the time before loading it and scan in one go (legacy
			// mode; the demo has no frames).
			if (path === "/gallery") test.setTimeout(300_000);
			await page.goto(path);
			await expect(page.getByRole("main")).toBeVisible();
			if (path !== "/gallery") return expectNoA11yViolations(page);
			const { violations } = await new AxeBuilder({ page })
				.withTags([...WCAG_AA_TAGS])
				.setLegacyMode()
				.analyze();
			expect(violations.map((v) => v.id)).toEqual([]);
		});
	}

	for (const path of ["/", "/gallery"]) {
		test(
			`#0007 forced colours on ${path}: no violations besides colour contrast`,
			{ tag: "@desktop-only" },
			async ({ page }) => {
				// The gallery holds tens of thousands of nodes: axe needs a long timeout there.
				if (path === "/gallery") test.setTimeout(300_000);
				await page.emulateMedia({ forcedColors: "active" });
				await page.goto(path);
				// axe's colour-contrast rule reads author colours, not the forced system palette Chromium draws.
				// Legacy mode scans the page in one go: the frame-by-frame scan loses a page this big ("Execution
				// context was destroyed"), and the demo has no frames.
				const { violations } = await new AxeBuilder({ page })
					.setLegacyMode()
					.disableRules(["color-contrast"])
					.analyze();
				expect(violations.map((v) => v.id)).toEqual([]);
			},
		);
	}
});
