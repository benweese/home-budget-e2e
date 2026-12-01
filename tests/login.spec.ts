import { expect, test, type Page } from "@playwright/test";
import { openAs, PEOPLE, signedIn } from "./support/people";

/** The "Switch page" navigation, with its menu opened when it is one (from 56rem up; a phone has a row of links). */
async function openSwitchPage(page: Page) {
	const nav = page.getByRole("navigation", { name: "Switch page" });
	const menu = nav.locator("summary");
	// Wait for the navigation to be drawn (the row of links on a phone, the menu's summary on a wide screen) before
	// asking which of the two it is.
	await expect(nav.getByRole("link").or(menu).first()).toBeVisible();
	if (await menu.isVisible()) await menu.click();
	await expect(nav.getByRole("link").first()).toBeVisible();
	return nav;
}

/** The names of the page links under "Switch page". */
async function switchPageLinks(page: Page): Promise<string[]> {
	return (await openSwitchPage(page)).getByRole("link").allInnerTexts();
}

test.describe("login and avatars", { tag: "@login" }, () => {
	test("#0013 the home page opens Partner's page, signed in as Morticia", async ({ page }) => {
		await page.goto("/");
		await expect(page).toHaveURL(/\/spend$/);
		await expect(page.getByRole("heading", { level: 1, name: "Can I spend this?" })).toBeVisible();
		await expect(signedIn(page)).toHaveText("Signed in as Morticia");
	});

	test("#0014 Log in as Gomez switches the person and stays on the page", async ({ page }) => {
		await openAs(page, "member", "/spend");
		await expect(signedIn(page)).toContainText("Morticia");
		await page.getByRole("button", { name: "Log in as Gomez" }).click();
		await expect(signedIn(page)).toContainText("Gomez");
		await expect(page).toHaveURL(/as=admin/);
		await expect(page.getByRole("heading", { level: 1, name: "Can I spend this?" })).toBeVisible();
	});

	test("#0015 Log in as Morticia puts the admin back on the member's view", async ({ page }) => {
		await openAs(page, "admin", "/spend");
		await expect(signedIn(page)).toContainText("Gomez");
		await page.getByRole("button", { name: "Log in as Morticia" }).click();
		await expect(signedIn(page)).toContainText("Morticia");
		await expect(page).toHaveURL(/as=member/);
	});

	test("#0016 each login button is named by its words, with the avatar hidden from screen readers", async ({
		page,
	}) => {
		await page.goto("/spend");
		for (const person of Object.values(PEOPLE)) {
			const button = page.getByRole("button", { name: `Log in as ${person.name}` });
			await expect(button).toBeVisible();
			// The picture is decoration: the name is written next to it.
			await expect(button.locator("svg")).toHaveAttribute("aria-hidden", "true");
			const box = await button.boundingBox();
			expect(box?.height ?? 0, `${person.name}'s button is at least 44px tall`).toBeGreaterThanOrEqual(44);
		}
	});

	test("#0017 the header shows who is signed in with their avatar and their name written out", async ({
		page,
	}) => {
		await openAs(page, "admin", "/spend");
		const who = signedIn(page);
		await expect(who).toHaveText("Signed in as Gomez");
		await expect(who.locator("svg")).toBeVisible();
	});

	test(
		"#0018 on a wide screen the admin's menu also lists Reconcile; the member's does not",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openAs(page, "admin", "/spend");
			expect(await switchPageLinks(page)).toEqual(["Dashboard", "Can I spend this?", "Reconcile"]);
			await openAs(page, "member", "/spend");
			expect(await switchPageLinks(page)).toEqual(["Dashboard", "Can I spend this?"]);
		},
	);

	test(
		"#0032 on a phone nobody is offered Reconcile (it is a wide-screen page)",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await openAs(page, "admin", "/spend");
			expect(await switchPageLinks(page)).toEqual(["Dashboard", "Can I spend this?"]);
		},
	);

	test("#0019 the Switch page links keep who you are", async ({ page }) => {
		await openAs(page, "admin", "/spend");
		const nav = await openSwitchPage(page);
		await nav.getByRole("link", { name: "Dashboard" }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
		await expect(signedIn(page)).toContainText("Gomez");
	});
});
