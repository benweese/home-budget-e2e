import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const token = (name: string) =>
	`getComputedStyle(document.documentElement).getPropertyValue("${name}").trim()`;

/** The names in home-budget's `GALLERY_PARTS` (`/gallery?part=<name>`). */
function galleryParts(): string[] {
	const file = path.resolve(process.env.APP_DIR ?? "../home-budget", "apps/web/src/gallery-parts.ts");
	// APP_DIR is this machine's own setting, never test input.
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	const names = [...readFileSync(file, "utf8").matchAll(/^\t"?([\w-]+)"?: \{/gm)].map(
		(match) => match[1] ?? "",
	);
	// No names would quietly check nothing but the home page.
	if (names.length === 0) throw new Error(`no gallery parts found in ${file}`);
	return names;
}

test.describe("reader settings", { tag: "@a11y" }, () => {
	test(
		"#0008 Increase Contrast (prefers-contrast: more) turns muted text full white",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await page.goto("/");
			const normal = await page.evaluate(token("--hb-color-text-muted"));
			await page.emulateMedia({ contrast: "more" });
			const more = await page.evaluate(token("--hb-color-text-muted"));
			// Proves the emulation reaches WebKit: the token must actually change, to the full text colour.
			const text = await page.evaluate(token("--hb-color-text"));
			expect(normal).not.toBe(text);
			expect(more).toBe(text);
		},
	);

	// One test for each part of the gallery, as the app's own accessibility check reads it: the whole page is tens of
	// thousands of nodes and times out on a busy runner, and so did all the parts in one test. The list is read from the app,
	// so a new part is checked without touching this file.
	for (const path of ["/", ...galleryParts().map((part) => `/gallery?part=${part}`)]) {
		const heading = path === "/" ? "Can I spend this?" : /^Component gallery: /;

		test(
			`#0009 ${path} never scrolls sideways at the largest text size (310%)`,
			{ tag: "@iphone-only" },
			async ({ page }) => {
				// The biggest parts are slow to lay out again at this text size.
				test.slow();
				await page.goto(path);
				// The right page: an unknown route or part name would still draw a heading, and measuring it proves nothing.
				// Longer than the default 5 s: the heaviest gallery parts need about that long to draw on a busy WebKit runner.
				await expect(page.getByRole("heading", { level: 1, name: heading }).first()).toBeVisible({
					timeout: 30_000,
				});
				// Through the CSSOM: the app's CSP blocks injected <style> tags.
				await page.evaluate(() => {
					document.documentElement.style.setProperty("font-size", "310%", "important");
				});
				const overflow = await page.evaluate(
					() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
				);
				expect(overflow, `${path} scrolls sideways at 310% text`).toBeLessThanOrEqual(1);
			},
		);
	}
});
