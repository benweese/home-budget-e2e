import { expect, test, type Page } from "@playwright/test";
import { entry, entryRow, openLedger, showDay } from "./support/ledger";
import {
	closeMenuPanel,
	fineButtons,
	flagItem,
	flagsCard,
	LOOK_LATER_CHIP,
	LOOK_LATER_TITLE,
	lookLaterGroup,
	markButton,
	unmarkButton,
	undoButton,
} from "./support/flags";
import { openMenu, pageLink } from "./support/menu";

// "Look at this later": a hand-set mark on a Lynx Ledger line, made in its Edit form, that shows in the Flags card and under the
// line for both people. The demo starts with one mark, Morticia's on Nevermore Pharmacy (Wed Dec 2, $34.80). Every page load
// starts the demo over, so a page load is never used between a press and its check: the Dashboard is reached through the menu.

test.describe("look at this later: a hand-set mark on a line", { tag: ["@flags", "@look-later"] }, () => {
	/** Opens today's Lurch Hardware ($32.10, Thu Dec 3) in its form. */
	async function openLurch(page: Page): Promise<void> {
		await openLedger(page, "admin");
		await entry(page, "Lurch Hardware", "$32.10").click();
		await expect(
			page.getByRole("heading", { level: 2, name: "Edit transaction: Lurch Hardware" }),
		).toBeVisible();
	}

	/** Goes to the Lynx Ledger through the menu (a page load would start the demo over). */
	async function toLedger(page: Page): Promise<void> {
		const nav = await openMenu(page);
		await nav.getByRole("link", { name: "The Lynx Ledger", exact: true }).click();
		await expect(page.getByRole("heading", { level: 1, name: "The Lynx Ledger" })).toBeVisible();
		await closeMenuPanel(page);
	}

	/** Goes to the Dashboard through the menu (a page load would start the demo over). */
	async function toDashboard(page: Page): Promise<void> {
		const nav = await openMenu(page);
		await pageLink(nav, "Dashboard").first().click();
		await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
		await closeMenuPanel(page);
	}

	test("#0207 the Edit form has a Look at this later group with one button and a status line", async ({
		page,
	}) => {
		await openLurch(page);
		const group = lookLaterGroup(page);
		await expect(group).toBeVisible();
		await expect(group.getByRole("button")).toHaveCount(1);
		await expect(markButton(page, "Lurch Hardware")).toHaveText("Mark to look at later");
		await expect(group.getByText("Now: not marked.")).toBeVisible();
		await expect(group.getByRole("status", { includeHidden: true })).toHaveCount(1);
		const box = await markButton(page, "Lurch Hardware").boundingBox();
		expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
	});

	test("#0208 Mark to look at later says so, keeps focus on the button and changes nothing else", async ({
		page,
	}) => {
		await openLurch(page);
		await markButton(page, "Lurch Hardware").click();
		const group = lookLaterGroup(page);
		await expect(group.getByRole("status")).toContainText("Marked to look at later.");
		await expect(group.getByText("Now: marked to look at later.")).toBeVisible();
		// The same button, with its other words, still holding focus.
		await expect(unmarkButton(page, "Lurch Hardware")).toBeFocused();
		// The form's own fields are as they were.
		await expect(page.getByLabel("Amount")).toHaveValue("32.10");
		await expect(page.getByLabel("What is it?")).toHaveValue("Lurch Hardware");
		await expect(page.getByLabel("Status")).toHaveValue("charged");
	});

	test("#0209 a marked line shows its flag under the line, and the Flags card lists it", async ({ page }) => {
		await openLurch(page);
		await markButton(page, "Lurch Hardware").click();
		await expect(unmarkButton(page, "Lurch Hardware")).toBeVisible();
		await page.getByRole("button", { name: "Close" }).click();
		await entryRow(page, "Lurch Hardware", "$32.10").getByText(LOOK_LATER_CHIP).click();
		await expect(page.getByText("Gomez marked Lurch Hardware to look at later.")).toBeVisible();
		await toDashboard(page);
		const card = flagsCard(page);
		await expect(card.getByRole("heading", { level: 3, name: LOOK_LATER_TITLE })).toHaveCount(2);
		await expect(card.getByText("Gomez marked Lurch Hardware to look at later.")).toBeVisible();
	});

	test("#0210 the other person sees a mark, and the line it is on, in the Ledger and in the Flags card", async ({
		page,
	}) => {
		// The demo's own mark is Morticia's on Nevermore Pharmacy: Gomez sees it, and so does she.
		const reason = "Morticia marked Nevermore Pharmacy to look at later.";
		for (const who of ["admin", "member"] as const) {
			await openLedger(page, who);
			await showDay(page, "2026-12-02", "Wed Dec 2");
			await expect(page.getByText(LOOK_LATER_CHIP)).toBeVisible();
			await page.getByText(LOOK_LATER_CHIP).click();
			await expect(page.getByText(reason)).toBeVisible();
			// The same mark in the Flags card (reached through the menu: a page load would start the demo over).
			await toDashboard(page);
			const card = flagsCard(page);
			await expect(card.getByText(reason)).toBeVisible();
			await expect(
				flagItem(card, reason).getByRole("heading", { level: 3, name: LOOK_LATER_TITLE }),
			).toBeVisible();
		}
	});

	test("#0211 It's fine hides the flag, and the form still says the line is marked", async ({ page }) => {
		await openLurch(page);
		await markButton(page, "Lurch Hardware").click();
		await expect(unmarkButton(page, "Lurch Hardware")).toBeVisible();
		await toDashboard(page);
		const card = flagsCard(page);
		// The flag of the mark just made (not the first flag in the card: that is a different, more urgent one).
		const mine = flagItem(card, "Gomez marked Lurch Hardware to look at later.");
		await expect(mine.getByRole("heading", { level: 3, name: LOOK_LATER_TITLE })).toBeVisible();
		const before = await card.getByRole("heading", { level: 3 }).count();
		await fineButtons(mine).click();
		await expect(flagItem(card, "Gomez marked Lurch Hardware to look at later.")).toHaveCount(0);
		await expect(card.getByRole("heading", { level: 3 })).toHaveCount(before - 1);
		await expect(undoButton(card).first()).toBeVisible();
		// Answering the flag hides the flag, never the mark: the line's form still offers to take it off.
		await toLedger(page);
		await entry(page, "Lurch Hardware", "$32.10").click();
		await expect(unmarkButton(page, "Lurch Hardware")).toBeVisible();
		await expect(lookLaterGroup(page).getByText("Now: marked to look at later.")).toBeVisible();
	});

	test("#0212 Take the mark off removes the flag from the line and from the card", async ({ page }) => {
		await openLedger(page, "admin");
		await showDay(page, "2026-12-02", "Wed Dec 2");
		await expect(page.getByText(LOOK_LATER_CHIP)).toBeVisible();
		await entry(page, "Nevermore Pharmacy", "$34.80").click();
		await expect(unmarkButton(page, "Nevermore Pharmacy")).toBeVisible();
		await unmarkButton(page, "Nevermore Pharmacy").click();
		await expect(lookLaterGroup(page).getByRole("status")).toContainText("The mark is off.");
		await expect(markButton(page, "Nevermore Pharmacy")).toBeFocused();
		await page.getByRole("button", { name: "Close" }).click();
		await expect(page.getByText(LOOK_LATER_CHIP)).toHaveCount(0);
		await toDashboard(page);
		await expect(flagsCard(page).getByRole("heading", { level: 3, name: LOOK_LATER_TITLE })).toHaveCount(0);
	});

	test("#0213 the Ledger's list has no Mark button of its own (the mark is made in the form)", async ({
		page,
	}) => {
		await openLedger(page, "admin");
		await expect(page.getByRole("button", { name: /^Mark to look at later/ })).toHaveCount(0);
	});
});
