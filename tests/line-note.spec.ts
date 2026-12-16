import { expectNoA11yViolations } from "@benweese/playwright-test-commons";
import { expect, test, type Page } from "@playwright/test";
import { entry, entryRow, openLedger, showDay } from "./support/ledger";

// A person's own note on a Lynx Ledger line: its own group in the Edit transaction form (Note on this transaction, with its own Save
// note button), kept apart from the line's name, for either person, on a locked bank line too, shown under the line and found by
// Search. Every page load starts the demo over, so a page load is never used between a press and its check.
// Numbers #0420 and up; tagged @ledger (they always run) and @line-note (left out of runs against an app without the group).

const group = (page: Page) => page.getByRole("group", { name: "Note on this transaction" });
const noteBox = (page: Page) => page.getByRole("textbox", { name: "Your note" });
const saveButton = (page: Page, name: string) => page.getByRole("button", { name: `Save note: ${name}` });
const noteText = (page: Page) => page.locator("[data-line-note-text]");

test.describe("a person's note on a Ledger line", { tag: ["@ledger", "@line-note"] }, () => {
	async function openLurch(page: Page, who: "admin" | "member" = "admin"): Promise<void> {
		await openLedger(page, who);
		await entry(page, "Lurch Hardware", "$32.10").click();
		await expect(
			page.getByRole("heading", { level: 2, name: "Edit transaction: Lurch Hardware" }),
		).toBeVisible();
	}

	test("#0420 the Edit form has a labelled note group with a visible label, a hint and one 44px Save note button", async ({
		page,
	}) => {
		await openLurch(page);
		await expect(group(page)).toBeVisible();
		await expect(noteBox(page)).toBeVisible();
		await expect(group(page).getByText(/Either of you can add or change this/)).toBeVisible();
		await expect(group(page).getByRole("button")).toHaveCount(1);
		const box = await saveButton(page, "Lurch Hardware").boundingBox();
		expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
		await expect(group(page).getByRole("status", { includeHidden: true })).toHaveCount(1);
	});

	test("#0421 Save note keeps the note, says so, keeps focus, shows it under the line and changes nothing else", async ({
		page,
	}) => {
		await openLurch(page);
		await noteBox(page).fill("  Bolts for the   crypt door #xmas ");
		await saveButton(page, "Lurch Hardware").click();
		await expect(group(page).getByRole("status")).toContainText("Note saved.");
		await expect(noteBox(page)).toHaveValue("Bolts for the crypt door #xmas");
		await expect(saveButton(page, "Lurch Hardware")).toBeFocused();
		await expect(noteText(page)).toHaveText("Note: Bolts for the crypt door #xmas");
		// The form's own fields and the line's name are as they were.
		await expect(page.getByLabel("Amount")).toHaveValue("32.10");
		await expect(page.getByLabel("What is it?")).toHaveValue("Lurch Hardware");
		await expect(page.getByLabel("Status")).toHaveValue("charged");
		// The note sits outside the line's own button.
		await expect(entry(page, "Lurch Hardware", "$32.10").locator("[data-line-note-text]")).toHaveCount(0);
	});

	test("#0422 Enter in the box saves the note and leaves the form open", async ({ page }) => {
		await openLurch(page);
		await noteBox(page).fill("Saved with Enter");
		await noteBox(page).press("Enter");
		await expect(group(page).getByRole("status")).toContainText("Note saved.");
		await expect(
			page.getByRole("heading", { level: 2, name: "Edit transaction: Lurch Hardware" }),
		).toBeVisible();
		await expect(page.getByText(/^Saved\. Lurch Hardware/)).toHaveCount(0);
	});

	test("#0423 an empty note takes it off, and saving the same note again says nothing changed", async ({
		page,
	}) => {
		await openLurch(page);
		await noteBox(page).fill("Only for a minute");
		await saveButton(page, "Lurch Hardware").click();
		await expect(noteText(page)).toHaveCount(1);
		await saveButton(page, "Lurch Hardware").click();
		await expect(group(page).getByRole("status")).toContainText("That is already the note. Nothing changed.");
		await noteBox(page).fill("");
		await saveButton(page, "Lurch Hardware").click();
		await expect(group(page).getByRole("status")).toContainText("Note taken off.");
		await expect(noteText(page)).toHaveCount(0);
	});

	test("#0424 the Member writes a note on a locked bank line, and the line stays locked", async ({
		page,
	}) => {
		await openLedger(page, "member");
		await showDay(page, "2026-12-02", "Wed Dec 2");
		await entry(page, "Nevermore Pharmacy", "$34.80").click();
		await expect(group(page)).toBeVisible();
		await noteBox(page).fill("Prescription for the cat");
		await saveButton(page, "Nevermore Pharmacy").click();
		await expect(group(page).getByRole("status")).toContainText("Note saved.");
		await expect(
			entryRow(page, "Nevermore Pharmacy", "$34.80").getByText("Prescription for the cat"),
		).toBeVisible();
		await expect(entryRow(page, "Nevermore Pharmacy", "$34.80").getByText("Locked.")).toBeVisible();
	});

	test("#0425 someone else's Private line has no note group", async ({ page }) => {
		await openLedger(page, "admin");
		await showDay(page, "2026-12-04", "Fri Dec 4");
		await entry(page, "Private transaction").first().click();
		await expect(page.getByRole("heading", { level: 2, name: "Private transaction" })).toBeVisible();
		await expect(group(page)).toHaveCount(0);
	});

	test("#0426 an over-long word wraps: no sideways scroll with a long note", async ({ page }) => {
		await openLurch(page);
		await noteBox(page).fill(
			"Averyveryverylongwordwithoutanybreaksatallsothatitwouldpushthepagewide and some more words after it",
		);
		await saveButton(page, "Lurch Hardware").click();
		await expect(noteText(page)).toHaveCount(1);
		const scrolls = await page.evaluate(
			() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
		);
		expect(scrolls).toBe(false);
	});

	test("#0427 no automated violations with the note group open and after a note is saved", async ({
		page,
	}) => {
		await openLurch(page);
		await expectNoA11yViolations(page);
		await noteBox(page).fill("Checked by axe");
		await saveButton(page, "Lurch Hardware").click();
		await expect(group(page).getByRole("status")).toContainText("Note saved.");
		await expectNoA11yViolations(page);
	});

	test("#0428 Search finds a line by a word in its note and by a #tag in it, and shows the note", async ({
		page,
	}) => {
		await openLurch(page);
		await noteBox(page).fill("zorble for the crypt door #xmas");
		await saveButton(page, "Lurch Hardware").click();
		await expect(noteText(page)).toHaveCount(1);
		await page.getByRole("button", { name: "Close" }).click();
		// The Search link is a client-side move, so the demo's state (and the note) stays.
		await page.getByRole("link", { name: "Search", exact: true }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Search the Ledger" })).toBeVisible();
		await page.getByLabel("Find in names and notes").fill("zorble");
		await page.getByRole("button", { name: "Search", exact: true }).click();
		const row = page.getByRole("listitem").filter({ hasText: "Lurch Hardware" });
		await expect(row).toHaveCount(1);
		await expect(row.getByText("Note: zorble for the crypt door #xmas")).toBeVisible();
		await page.getByLabel("Find in names and notes").fill("");
		await page.getByText("More filters", { exact: true }).click();
		await page.getByLabel("Tag", { exact: true }).fill("#xmas");
		await page.getByRole("button", { name: "Search", exact: true }).click();
		await expect(page.getByRole("listitem").filter({ hasText: "Lurch Hardware" })).toHaveCount(1);
	});
});
