import { expect, test } from "@playwright/test";

test.describe("smoke", { tag: "@smoke" }, () => {
	test("#0001 home opens Partner's page, with the app name in the title and a working connection", async ({
		page,
	}) => {
		await page.goto("/");
		await expect(page).toHaveTitle(/^Can I spend this\? – Budget Bob$/);
		await expect(page.getByRole("heading", { level: 1, name: "Can I spend this?" })).toBeVisible();
		await expect(page.getByRole("contentinfo")).toContainText("Connected");
	});

	test("#0002 the skip link moves focus to the main content", async ({ page }) => {
		await page.goto("/");
		const skip = page.getByRole("link", { name: "Skip to main content" });
		await expect(skip).toBeAttached();
		// The first Tab can land before the app has settled: try again until the skip link has focus.
		await expect(async () => {
			// Start each try from the top of the page, so a miss doesn't push focus past the skip link.
			await page.evaluate(() => {
				if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
			});
			await page.keyboard.press("Tab");
			await expect(skip).toBeFocused({ timeout: 1000 });
		}).toPass({ timeout: 10_000 });
		await page.keyboard.press("Enter");
		await expect(page.getByRole("main")).toBeFocused();
	});

	test("#0003 an unknown path says Page not found, with a way home", async ({ page }) => {
		const response = await page.goto("/some/unknown/page");
		expect(response?.status()).toBe(200);
		await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
		await page.getByRole("link", { name: "Go to the home page" }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Can I spend this?" })).toBeVisible();
	});

	test("#0004 gallery: pressing Save counts the press", async ({ page }) => {
		await page.goto("/gallery?part=components");
		// Only the components part: the whole gallery is slow to load on a busy runner, and it holds other Save buttons too.
		await page.getByRole("button", { name: "Save", exact: true }).first().click();
		await expect(page.getByText("Pressed 1 times.")).toBeVisible();
	});

	test("#0011 gallery: the unavailable button is aria-disabled and says why", async ({ page }) => {
		await page.goto("/gallery?part=components");
		const addIt = page.getByRole("button", { name: "Add it", exact: true });
		await expect(addIt).toHaveAttribute("aria-disabled", "true");
		await expect(addIt).toHaveAccessibleDescription("Fill in a name first.");
	});

	test("#0005 pages are served with the security headers", async ({ request }) => {
		const headers = (await request.get("/")).headers();
		expect(headers["content-security-policy"]).toContain("default-src 'self'");
		expect(headers["x-content-type-options"]).toBe("nosniff");
	});

	test("#0012 the API health route answers ok", async ({ request }) => {
		const api = await request.get("/api/health");
		expect(api.ok()).toBe(true);
		expect(await api.json()).toEqual({ status: "ok" });
	});
});
