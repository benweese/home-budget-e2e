import { expect, test, type Page } from "@playwright/test";

/**
 * Low-vision checks on every page that reads from the demo: Increase Contrast (`prefers-contrast: more`) and browser zoom.
 * Browser zoom at 200% or 300% on a 402px phone is the same layout as a viewport 201px or 134px wide, so a viewport
 * change stands in for it. Written to pass on the app before and after its 7:1 Increase Contrast palette: the 7:1 test
 * is tagged @contrast-7 and left out (by playwright.config.ts) until the app has it.
 */
const PAGES = [
	"/spend",
	"/dashboard",
	"/ledger",
	"/envelopes",
	"/recurring",
	"/aliases",
	"/cleanup",
	"/cards",
	"/money-movements",
	"/settings",
	"/account",
	"/help",
	"/emergency",
] as const;

/** An iPhone 16 Pro in CSS pixels, then the narrowest standard width, then 200% and 300% zoom of the 402px screen. */
const WIDTHS = [
	{ label: "402px", width: 402, height: 874 },
	{ label: "320px", width: 320, height: 568 },
	{ label: "200% zoom (201px)", width: 201, height: 437 },
	{ label: "300% zoom (134px)", width: 134, height: 291 },
] as const;

async function openAdmin(page: Page, path: string): Promise<void> {
	await page.goto(`${path}?as=admin`);
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	// The page's data arrives after its heading: measure once it has settled.
	await expect(page.getByText("Loading…")).toHaveCount(0);
}

/** How far the page scrolls sideways (0 when it does not), and the first elements that stick out past the right edge. */
async function sideways(page: Page): Promise<{ extra: number; wide: string[] }> {
	return page.evaluate(() => {
		const de = document.documentElement;
		const wide = [...document.querySelectorAll("body *")]
			.filter((el) => el.getBoundingClientRect().right > de.clientWidth + 1)
			.slice(0, 3)
			.map((el) => `${el.tagName.toLowerCase()}.${el.getAttribute("class") ?? ""}`);
		return { extra: de.scrollWidth - de.clientWidth, wide };
	});
}

test.describe("zoom and Increase Contrast", { tag: ["@a11y", "@iphone-only"] }, () => {
	test("#0174 no page scrolls sideways at 402px, 320px, 200% or 300% zoom, with Increase Contrast on", async ({
		page,
	}) => {
		test.slow();
		await page.emulateMedia({ contrast: "more" });
		for (const { label, width, height } of WIDTHS) {
			await page.setViewportSize({ width, height });
			for (const path of PAGES) {
				await openAdmin(page, path);
				const { extra, wide } = await sideways(page);
				expect(extra, `${path} at ${label} scrolls sideways (${wide.join(", ")})`).toBeLessThanOrEqual(0);
			}
		}
	});

	test("#0175 the Can I spend this? Amount field sits inside the screen's width at 300% zoom", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 134, height: 291 });
		await openAdmin(page, "/spend");
		const amount = page.getByRole("textbox", { name: "Amount" });
		await amount.scrollIntoViewIfNeeded();
		// The whole field is inside the screen's width, so it can be read and typed in without panning.
		await expect
			.poll(async () => {
				const box = await amount.boundingBox();
				return box === null ? "none" : box.x >= 0 && box.x + box.width <= 134 + 1 ? "inside" : "outside";
			})
			.toBe("inside");
	});

	test("#0176 under Increase Contrast the pages' muted text is as strong as the main text", async ({
		page,
	}) => {
		await page.emulateMedia({ contrast: "more" });
		for (const path of ["/dashboard", "/envelopes", "/settings"]) {
			await openAdmin(page, path);
			const colours = await page.evaluate(() => {
				const root = getComputedStyle(document.documentElement);
				return {
					muted: root.getPropertyValue("--hb-color-text-muted").trim(),
					text: root.getPropertyValue("--hb-color-text").trim(),
					border: root.getPropertyValue("--hb-color-border").trim(),
				};
			});
			expect(colours.text, path).toMatch(/^#[0-9a-f]{6}$/i);
			expect(colours.muted, path).toBe(colours.text);
			expect(colours.border, path).toMatch(/^#[0-9a-f]{6}$/i);
			expect(colours.border, path).not.toBe(colours.text);
		}
	});

	test(
		"#0177 under Increase Contrast the link, red and green colour tokens are 7:1 or better on the page, card and inner tile",
		{ tag: "@contrast-7" },
		async ({ page }) => {
			await page.emulateMedia({ contrast: "more" });
			await openAdmin(page, "/dashboard");
			const result = await page.evaluate(() => {
				const root = getComputedStyle(document.documentElement);
				const hex = (name: string): string => root.getPropertyValue(name).trim();
				const channel = (part: string): number => {
					const c = parseInt(part, 16) / 255;
					return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
				};
				const lum = (h: string): number =>
					0.2126 * channel(h.slice(1, 3)) + 0.7152 * channel(h.slice(3, 5)) + 0.0722 * channel(h.slice(5, 7));
				const ratio = (a: string, b: string): number => {
					const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
					return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
				};
				const surfaces = ["--hb-color-bg", "--hb-color-surface-raised", "--hb-color-surface-inner"];
				const texts = ["--hb-color-text", "--hb-color-brand", "--hb-color-good", "--hb-color-bad"];
				return texts.flatMap((fg) =>
					surfaces.map((bg) => ({ pair: `${fg} on ${bg}`, ratio: ratio(hex(fg), hex(bg)) })),
				);
			});
			for (const { pair, ratio } of result) {
				expect(ratio, pair).toBeGreaterThanOrEqual(7);
			}
		},
	);
});
