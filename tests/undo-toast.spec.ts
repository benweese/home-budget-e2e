import { expect, test, type Page } from "@playwright/test";
import { tabBar } from "./support/menu";
import { openAs } from "./support/people";

/**
 * home-budget's change notice: after an edit or a delete a polite `role=status` box says "Saved. ..." or "Deleted." with an Undo
 * and a Dismiss, above the phone's tab bar, with no timer. Tagged `@undo-toast`: playwright.config.ts leaves them out against an
 * app without `toast/ToastHost.tsx` (UNDO_TOAST=1 runs them). Locators go by role and name; the pages' own status lines are left
 * alone (a notice's words start with "Saved" or "Deleted" and its buttons are named "Undo: ..." and "Dismiss: ...").
 */
const addTag = async (page: Page, name: string, label: string): Promise<void> => {
	await openAs(page, "admin", "/tags");
	await page.getByRole("button", { name: "Add a tag" }).click();
	await page.getByLabel("Name", { exact: true }).fill(name);
	await page.getByLabel("Label", { exact: true }).fill(label);
	await page.getByRole("button", { name: "Save tag" }).click();
};

const notice = (page: Page, words: string | RegExp) => page.getByRole("status").filter({ hasText: words });

test.describe("the change notice after an edit or a delete", { tag: ["@undo-toast"] }, () => {
	test("#0294 saving a tag says Saved with an Undo of 44px or more, and Undo says what it put back", async ({
		page,
	}) => {
		await addTag(page, "pets", "Pets");
		const undo = page.getByRole("button", { name: /^Undo: Saved #pets\./ });
		await expect(undo).toBeVisible();
		const box = await undo.boundingBox();
		expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
		expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
		await expect(undo).toHaveText("Undo");
		await undo.click();
		await expect(notice(page, /Undone\. #pets is archived/)).toBeVisible();
		// The Undo is used up; Dismiss is what is left, and it has the focus.
		await expect(page.getByRole("button", { name: /^Undo: / })).toHaveCount(0);
		await expect(page.getByRole("button", { name: /^Dismiss: / })).toBeFocused();
	});

	test("#0295 a notice has no timer: it is still there a minute later, until it is dismissed", async ({
		page,
	}) => {
		await page.clock.install();
		await addTag(page, "pets", "Pets");
		const undo = page.getByRole("button", { name: /^Undo: Saved #pets\./ });
		await expect(undo).toBeVisible();
		await page.clock.fastForward(60_000);
		await expect(undo).toBeVisible();
		await page.getByRole("button", { name: /^Dismiss: Saved #pets\./ }).click();
		await expect(undo).toHaveCount(0);
	});

	test("#0296 a change that can't be undone says so in words and offers no Undo", async ({ page }) => {
		await openAs(page, "member", "/account");
		await page
			.getByRole("textbox", { name: "New phone number", exact: true })
			.fill(["555", "010", "4567"].join(""));
		await page.getByRole("button", { name: "Save phone", exact: true }).click();
		await expect(notice(page, /It can't be undone\./)).toBeVisible();
		await expect(page.getByRole("button", { name: /^Undo: / })).toHaveCount(0);
		await expect(page.getByRole("button", { name: /^Dismiss: / })).toBeVisible();
	});

	test(
		"#0297 the notice sits clear of the phone's tab bar and leaves the page's own buttons pressable",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await addTag(page, "pets", "Pets");
			const undo = page.getByRole("button", { name: /^Undo: Saved #pets\./ });
			await expect(undo).toBeVisible();
			const bar = await tabBar(page).boundingBox();
			const mine = await undo.boundingBox();
			expect((mine?.y ?? 0) + (mine?.height ?? 0)).toBeLessThanOrEqual((bar?.y ?? 0) + 1);
			// The page keeps its own controls reachable: the last button on the page scrolls clear of the notice.
			const add = page.getByRole("button", { name: "Add a tag" });
			await add.scrollIntoViewIfNeeded();
			await add.click();
			await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
		},
	);
});
