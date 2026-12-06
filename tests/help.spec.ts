import { expect, test } from "@playwright/test";
import { expectSignedInAs, openMenu } from "./support/menu";
import { openAs } from "./support/people";

test.describe("Help and Emergency", { tag: "@help" }, () => {
	test("#0052 Help explains each answer with example cards that say they are examples", async ({ page }) => {
		await openAs(page, "member", "/help");
		await expect(page.getByRole("heading", { level: 1, name: "Help" })).toBeVisible();
		for (const answer of ["Yes", "Ask Gomez", "No", "Unknown", "Over the envelope"]) {
			await expect(page.getByRole("group", { name: `Example ${answer}` })).toBeVisible();
		}
	});

	test("#0053 Help for the member names the admin and offers a Text link", async ({ page }) => {
		await openAs(page, "member", "/help");
		await expect(page.getByText("Gomez is the person to ask.")).toBeVisible();
		await expect(page.getByRole("link", { name: "Text Gomez" }).first()).toHaveAttribute("href", /^sms:/);
	});

	test(
		"#0073 on a wide screen Help also offers Copy message, since a computer can't text",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openAs(page, "member", "/help");
			await expect(page.getByRole("button", { name: "Copy message" }).first()).toBeVisible();
		},
	);

	test("#0054 the admin's Help has no Text link to themselves", async ({ page }) => {
		await openAs(page, "admin", "/help");
		await expect(page.getByRole("heading", { level: 1, name: "Help" })).toBeVisible();
		await expect(page.getByRole("link", { name: /^Text / })).toHaveCount(0);
	});

	test("#0055 the Help footer link on Partner's page opens Help, keeping who you are", async ({ page }) => {
		await openAs(page, "member", "/spend");
		await page.getByRole("link", { name: "Help", exact: true }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Help" })).toBeVisible();
		await expectSignedInAs(page, "Morticia");
	});

	test("#0083 Help's link to the Emergency page opens it, keeping who you are", async ({ page }) => {
		await openAs(page, "member", "/help");
		await page.getByRole("link", { name: "Open the Emergency page" }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Emergency" })).toBeVisible();
		await expectSignedInAs(page, "Morticia");
	});

	test("#0056 Emergency tells the member what to do when the admin can't be reached, with no links to a vault", async ({
		page,
	}) => {
		await openAs(page, "member", "/emergency");
		await expect(page.getByRole("heading", { level: 1, name: "Emergency" })).toBeVisible();
		await expect(
			page.getByText("Use this page if something is wrong and Gomez cannot be reached."),
		).toBeVisible();
		await expect(page.getByText(/call your local emergency number first/)).toBeVisible();
		// The page only points to a vault; it holds no password and no address for it.
		await expect(page.getByRole("main").getByRole("link", { name: /vault/i })).toHaveCount(0);
	});

	test("#0057 the 'If it breaks' card lists the steps in order", async ({ page }) => {
		await openAs(page, "member", "/emergency");
		const card = page.getByRole("region", { name: /If Budget Bob breaks/ });
		await expect(card.getByRole("listitem")).toHaveCount(5);
		await expect(card.getByRole("listitem").first()).toContainText("Reload the page.");
	});

	test(
		"#0058 Back to Can I spend this? goes back to Partner's page",
		{ tag: "@no-money-rule" },
		async ({ page }) => {
			await openAs(page, "member", "/help");
			await page.getByRole("link", { name: "Back to Can I spend this?" }).click();
			await expect(page.getByRole("heading", { level: 1, name: "Can I spend this?" })).toBeVisible();
		},
	);

	test(
		"#0160 Help and Emergency have no Back to link in the page, and the Menu still reaches Can I spend this?",
		{ tag: "@money-rule" },
		async ({ page }) => {
			for (const path of ["/help", "/emergency"]) {
				await openAs(page, "member", path);
				await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
				await expect(page.getByRole("main").getByRole("link", { name: /^Back to / })).toHaveCount(0);
			}
			await openAs(page, "member", "/help");
			const nav = await openMenu(page);
			await nav.getByRole("link", { name: "Can I spend this?" }).click();
			await expect(page.getByRole("heading", { level: 1, name: "Can I spend this?" })).toBeVisible();
			await expectSignedInAs(page, "Morticia");
		},
	);
});
