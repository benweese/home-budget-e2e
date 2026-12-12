import { expect, test, type Page } from "@playwright/test";
import { openAs } from "./support/people";

/**
 * The dashboard's edit mode: Hide on every card (no card picked first), the Hidden cards list, the grid's columns at each
 * width (five from 90rem of page, three below that, one on a phone; zoom only narrows the window in CSS pixels, so it never makes five cramped columns), and the months
 * Last few months shows. The demo keeps writes in memory, so each test starts from the usual layout.
 */

/** Whether the page shows the wide grid (from 56rem): a card is picked by its button before its Move and Width controls act. */
const isWide = (page: Page): boolean => (page.viewportSize()?.width ?? 0) >= 900;

async function edit(page: Page): Promise<void> {
	await openAs(page, "admin", "/dashboard");
	await page.getByRole("button", { name: "Edit dashboard" }).click();
}

/** How many columns the dashboard's grid has right now, read from the browser's own layout. */
async function columnsOf(page: Page): Promise<number> {
	// The grid has no role or label of its own: its class is the one place that holds the columns.
	const grid = page.locator(".dash-grid-widgets");
	await expect(grid).toBeVisible();
	return grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
}

test.describe("dashboard editing", { tag: ["@dashboard", "@dash-five"] }, () => {
	test("#0293 every card has its own Hide button while editing, big enough to press", async ({ page }) => {
		await edit(page);
		const hide = page.getByRole("button", { name: "Hide Savings" });
		await expect(hide).toBeVisible();
		const box = await hide.boundingBox();
		expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
		expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
		// Not editing: no Hide button anywhere.
		await page.getByRole("button", { name: "Done editing" }).click();
		await expect(page.getByRole("button", { name: /^Hide / })).toHaveCount(0);
	});

	test("#0294 Hide takes the card off the page, says so, and Hidden cards puts it back", async ({ page }) => {
		await edit(page);
		await page.getByRole("button", { name: "Hide Savings" }).click();
		await expect(
			page.getByText("Savings hidden. Add it back from Hidden cards or press Undo.").first(),
		).toBeVisible();
		await expect(page.getByRole("heading", { level: 2, name: "Savings", exact: true })).toHaveCount(0);
		await expect(page.getByRole("heading", { level: 2, name: "Hidden cards" })).toBeVisible();
		await page.getByRole("button", { name: "Add Savings" }).click();
		await expect(page.getByRole("heading", { level: 2, name: "Savings", exact: true })).toBeVisible();
		await expect(page.getByRole("button", { name: "Hide Savings" })).toBeVisible();
	});

	test(
		"#0295 on a phone the hidden card leaves an Undo in its place",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await edit(page);
			await page.getByRole("button", { name: "Hide Savings" }).click();
			const undo = page.getByRole("button", { name: "Undo hiding Savings" });
			await expect(undo).toBeVisible();
			await expect(undo).toBeFocused();
			await undo.click();
			await expect(page.getByRole("heading", { level: 2, name: "Savings", exact: true })).toBeVisible();
		},
	);

	// A wide card is picked by its own button; a phone's card has a bar of buttons instead.
	test(
		"#0296 the Hide button is reached by keyboard, right after its card's own button",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await edit(page);
			const card = page.getByRole("button", { name: /^Savings, / });
			await card.focus();
			await page.keyboard.press("Tab");
			await expect(page.getByRole("button", { name: "Hide Savings" })).toBeFocused();
			await page.keyboard.press("Enter");
			await expect(
				page.getByText("Savings hidden. Add it back from Hidden cards or press Undo.").first(),
			).toBeVisible();
		},
	);
});

test.describe("dashboard columns", { tag: ["@dashboard", "@dash-five", "@desktop-only"] }, () => {
	for (const [id, width, columns] of [
		["#0297", 1920, 5],
		// 1500, not exactly 90rem (1440): a classic scrollbar takes width off the page on a headed run.
		["#0298", 1500, 5],
		["#0299", 1280, 3],
		["#0300", 960, 3],
		// Zoom shrinks the window in CSS pixels (200% halves it, 300% takes a third): a window this narrow is the phone's one column.
		["#0301", 640, 1],
		["#0302", 427, 1],
	] as const) {
		test(`${id} a ${String(width)}px window shows ${String(columns)} column${columns === 1 ? "" : "s"}, with no sideways scroll`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 900 });
			await openAs(page, "admin", "/dashboard");
			await expect(page.getByRole("heading", { level: 2, name: "At a glance" })).toBeAttached();
			expect(await columnsOf(page)).toBe(columns);
			const wider = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
			);
			expect(wider).toBeLessThanOrEqual(1);
		});
	}

	test("#0303 on five columns Savings, Owed to family and Add a charge share one row", async ({ page }) => {
		await page.setViewportSize({ width: 1500, height: 900 });
		await openAs(page, "admin", "/dashboard");
		const tops = await Promise.all(
			["Savings", "Owed to Uncle Fester", "Add a charge"].map(async (name) => {
				const box = await page.getByRole("heading", { level: 2, name }).boundingBox();
				return Math.round(box?.y ?? -1);
			}),
		);
		expect(new Set(tops).size).toBe(1);
		expect(tops[0]).toBeGreaterThan(0);
	});

	test("#0304 on five columns the Width choice runs from 1 to 5 and the card's own buttons still move it", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1500, height: 900 });
		await edit(page);
		await page.getByRole("button", { name: /^Savings, / }).click();
		const width = page.getByLabel("Width of Savings");
		await expect(width.getByRole("option")).toHaveText([
			"1 column",
			"2 columns",
			"3 columns",
			"4 columns",
			"5 columns",
		]);
		await width.selectOption({ label: "3 columns" });
		await expect(page.getByText("Savings is now 3 columns wide.").first()).toBeVisible();
		await page.getByRole("button", { name: "Move down, Savings" }).click();
		await expect(page.getByText(/^Moved Savings down\./).first()).toBeVisible();
	});
});

/** Opens the card's settings: a wide card is picked first, a phone's card shows them at once. */
async function openTrendSettings(page: Page): Promise<void> {
	if (isWide(page)) await page.getByRole("button", { name: /^Last few months, / }).click();
	await page.getByText("Settings, Last few months").click();
}

test.describe("Last few months", { tag: ["@dashboard", "@dash-five"] }, () => {
	async function addTrend(page: Page): Promise<void> {
		await edit(page);
		await page.getByRole("button", { name: "Add Last few months" }).click();
		await expect(page.getByText("Added Last few months.").first()).toBeVisible();
	}

	test(
		"#0305 on a phone it starts at three months, so it is short, and says so",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await addTrend(page);
			await expect(page.getByText("Showing the last 3 months.", { exact: true })).toBeVisible();
		},
	);

	test(
		"#0306 on a wide screen it starts at six months and says when there is less history",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await addTrend(page);
			await expect(
				page.getByText(/^Showing the last 6 months\. Only \d+ months of history so far\.$/),
			).toBeVisible();
		},
	);

	test("#0307 its card setting offers 3, 6 and 12 months and changes what the card says", async ({
		page,
	}) => {
		await addTrend(page);
		await openTrendSettings(page);
		const months = page.getByLabel("Months Last few months shows");
		await expect(months.getByRole("option")).toHaveText(["Last 3 months", "Last 6 months", "Last 12 months"]);
		await months.selectOption({ label: "Last 12 months" });
		await expect(page.getByText("Last few months now shows the last 12 months.").first()).toBeVisible();
		await expect(page.getByText(/^Showing the last 12 months\./)).toBeVisible();
	});
});
