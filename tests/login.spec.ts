import { expect, test } from "@playwright/test";
import {
	expectSignedInAs,
	expectedLoginNames,
	loginButtons,
	expectAdminPages,
	expectMenu,
	openMenu,
	switchTo,
	whoIsIn,
} from "./support/menu";
import { openAs, PEOPLE } from "./support/people";

test.describe("login and avatars", { tag: "@login" }, () => {
	test("#0013 the home page opens Partner's page, signed in as Morticia", async ({ page }) => {
		await page.goto("/");
		await expect(page).toHaveURL(/\/spend$/);
		await expect(page.getByRole("heading", { level: 1, name: "Can I spend this?" })).toBeVisible();
		await expectSignedInAs(page, "Morticia");
	});

	test("#0014 logging in as Gomez switches the person and stays on the page", async ({ page }) => {
		await openAs(page, "member", "/spend");
		await expectSignedInAs(page, "Morticia");
		await switchTo(page, "Gomez");
		await expect(page).toHaveURL(/as=admin/);
		await expect(page.getByRole("heading", { level: 1, name: "Can I spend this?" })).toBeVisible();
	});

	test("#0015 logging in as Morticia puts the admin back on the member's view", async ({ page }) => {
		await openAs(page, "admin", "/spend");
		await expectSignedInAs(page, "Gomez");
		await switchTo(page, "Morticia");
		await expect(page).toHaveURL(/as=member/);
	});

	test("#0016 the login button is named by its words, with the avatar hidden from screen readers", async ({
		page,
	}) => {
		await page.goto("/spend");
		// The old header has one button per person; the new one has a single button for the person who is in.
		const expected = await expectedLoginNames(
			page,
			Object.values(PEOPLE).map((person) => person.name),
			PEOPLE.member.name,
		);
		const buttons = loginButtons(page);
		await expect(buttons).toHaveCount(expected.length);
		for (const name of expected) {
			const button = page.getByRole("banner").getByRole("button", { name, exact: true });
			await expect(button).toBeVisible();
			// The picture is decoration: the name is written next to it.
			await expect(button.locator("svg")).toHaveAttribute("aria-hidden", "true");
			const box = await button.boundingBox();
			expect(box?.height ?? 0, `${name} is at least 44px tall`).toBeGreaterThanOrEqual(44);
		}
	});

	test("#0017 the header shows who is logged in with their avatar and their name written out", async ({
		page,
	}) => {
		await openAs(page, "admin", "/spend");
		const who = whoIsIn(page);
		await expect(who).toHaveText(/^(Signed|Logged) in as Gomez$/);
		await expect(who.locator("svg")).toBeVisible();
	});

	test(
		"#0018 on a wide screen the admin is offered Reconcile (in the menu, or on the Account page); the member has neither Reconcile nor Settings",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openAs(page, "admin", "/spend");
			await expectMenu(page, { has: ["Dashboard", "Can I spend this?"] });
			await expectAdminPages(page, { has: ["Reconcile"] });
			await openAs(page, "member", "/spend");
			await expectMenu(page, { has: ["Dashboard", "Can I spend this?"], lacks: ["Reconcile", "Settings"] });
			await expectAdminPages(page, { has: [], lacks: ["Reconcile", "Settings"] });
		},
	);

	test(
		"#0032 on a phone the admin is offered Reconcile (in the menu, or on the Account page) and the member is not",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await openAs(page, "admin", "/spend");
			await expectMenu(page, { has: ["Dashboard", "Can I spend this?"] });
			await expectAdminPages(page, { has: ["Reconcile"] });
			await openAs(page, "member", "/spend");
			await expectMenu(page, { has: ["Dashboard", "Can I spend this?"], lacks: ["Reconcile"] });
			await expectAdminPages(page, { has: [], lacks: ["Reconcile"] });
		},
	);

	test("#0019 the menu links keep who you are", async ({ page }) => {
		await openAs(page, "admin", "/spend");
		const nav = await openMenu(page);
		await nav.getByRole("link", { name: "Dashboard" }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
		await expectSignedInAs(page, "Gomez");
	});
});
