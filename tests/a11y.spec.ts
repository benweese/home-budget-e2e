import AxeBuilder from "@axe-core/playwright";
import { expectNoA11yViolations, WCAG_AA_TAGS } from "@benweese/playwright-test-commons";
import { expect, test, type Page } from "@playwright/test";
import { tinyPng } from "./support/avatar";

/**
 * Scans the component gallery with axe in pieces. The page holds more than a hundred thousand nodes (every state of every
 * page), and one scan of the whole of it loses the page ("Execution context was destroyed") once it grows past what the
 * browser's scan can hold. So the `section.gallery-section`s are scanned in batches of at most `BATCH_NODES` nodes (a scan
 * has a fixed cost of seconds on this page whatever it covers, so one scan per section would take minutes), then the page
 * once more with every section's contents left out, so the heading, the landmarks and anything outside a section still meet
 * the page-level rules. The batches are dealt out to `GALLERY_PARTS` tests, each with its own time, so one slow runner or one
 * hung scan costs a part, not the whole scan, and the parts run side by side. Legacy mode: the demo has no frames. Rules that compare nodes across batches are not run by axe over
 * the pieces, so the one the WCAG tags carry (duplicate ids) is checked on the whole page in `duplicateIds`.
 */
const GALLERY_SECTION = "section.gallery-section";
const BATCH_NODES = 20_000;
/** How many tests share the gallery scan. A part with no batch left (the gallery shrank) just passes. */
const GALLERY_PARTS = 4;
/** A slow runner can take over two minutes to draw it. Leaves time to scan inside the test's own limit. */
const GALLERY_DRAW_MS = 240_000;

/**
 * Opens the whole gallery and waits for it to be drawn: its script arrives after the page does (in an app that fetches
 * it on its own), and a scan of the empty page would pass while checking nothing.
 */
async function openGallery(page: Page): Promise<void> {
	await page.goto("/gallery");
	await expect(page.locator(GALLERY_SECTION).first()).toBeAttached({ timeout: GALLERY_DRAW_MS });
}

/** The sections' label ids, in page order, split into batches that each hold about `BATCH_NODES` nodes (a big one alone). */
async function galleryBatches(page: Page): Promise<string[][]> {
	const sections = await page.locator(GALLERY_SECTION).evaluateAll((all) =>
		all.map((section) => ({
			id: section.getAttribute("aria-labelledby") ?? "",
			nodes: section.querySelectorAll("*").length + 1,
		})),
	);
	// A section without its label could not be picked out: fail loudly rather than scan nothing.
	expect(
		sections.filter((section) => section.id === ""),
		"every gallery section is named by its heading",
	).toEqual([]);
	expect(sections.length, "the gallery has sections").toBeGreaterThan(0);
	const batches: string[][] = [];
	let size = 0;
	for (const section of sections) {
		const last = batches.at(-1);
		if (last === undefined || size + section.nodes > BATCH_NODES) {
			batches.push([section.id]);
			size = section.nodes;
		} else {
			last.push(section.id);
			size += section.nodes;
		}
	}
	return batches;
}

/** The violations on the gallery as one line each, naming the piece they were found in. `build` sets the rules. */
async function scanGallery(
	page: Page,
	build: (builder: AxeBuilder) => AxeBuilder,
	part: { index: number; of: number },
): Promise<string[]> {
	const found: string[] = [];
	const run = async (label: string, scan: AxeBuilder): Promise<void> => {
		const { violations } = await build(scan).setLegacyMode().analyze();
		for (const v of violations) {
			const first = v.nodes.at(0)?.target.join(" ") ?? "";
			found.push(`${label}: ${v.id} on ${String(v.nodes.length)} element(s), the first ${first}`);
		}
	};
	// Everything but the sections' contents: the page-level rules (in the first part only).
	if (part.index === 0) await run("page", new AxeBuilder({ page }).exclude(GALLERY_SECTION));
	for (const [at, ids] of (await galleryBatches(page)).entries()) {
		if (at % part.of !== part.index) continue;
		let scan = new AxeBuilder({ page });
		for (const id of ids) scan = scan.include(`${GALLERY_SECTION}[aria-labelledby="${id}"]`);
		await run(`sections ${ids.at(0) ?? ""} to ${ids.at(-1) ?? ""}`, scan);
	}
	return found;
}

/** Every id that appears more than once on the page: axe's duplicate-id rules only see one piece at a time. */
const duplicateIds = (page: Page): Promise<string[]> =>
	page.evaluate(() => {
		const seen = new Set<string>();
		const twice = new Set<string>();
		for (const el of document.querySelectorAll("[id]")) {
			if (seen.has(el.id)) twice.add(el.id);
			seen.add(el.id);
		}
		return [...twice];
	});

test.describe("accessibility", { tag: "@a11y" }, () => {
	// The pages people use, as each person, in the demo's default state.
	const pages = [
		"/spend?as=member",
		"/spend?as=admin",
		"/dashboard?as=admin",
		"/dashboard?as=member",
		"/help",
		"/emergency",
	];
	for (const path of pages) {
		test(`#0070 no automated violations on ${path}`, async ({ page }) => {
			await page.goto(path);
			await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
			// A page still loading has its heading too: scan what it draws.
			await expect(page.getByText("Loading…")).toHaveCount(0);
			await expectNoA11yViolations(page);
		});
	}

	test("#0227 no automated violations on Merchant cleanup: a step, the end, nothing to do, names no alias can fix", async ({
		page,
	}) => {
		const open = async (state: string): Promise<void> => {
			await page.goto(`/cleanup?as=admin&cleanup=${state}`);
			await expect(page.getByRole("heading", { level: 1, name: "Merchant cleanup" })).toBeVisible();
			await expect(page.getByText("Loading…")).toHaveCount(0);
		};
		await open("list");
		await expect(page.getByRole("heading", { level: 2, name: "Name 1 of 4" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Skip" }).click();
		await expect(page.getByRole("heading", { level: 2, name: "Name 2 of 4" })).toBeVisible();
		await expectNoA11yViolations(page);
		await open("one");
		await page.getByRole("button", { name: "Skip" }).click();
		await expect(page.getByRole("heading", { name: "All done" })).toBeVisible();
		await expectNoA11yViolations(page);
		for (const state of ["empty", "elsewhere"]) {
			await open(state);
			await expectNoA11yViolations(page);
		}
	});

	test("#0272 no automated violations on Report a problem: the form, a sent report and the resting page", async ({
		page,
	}) => {
		await page.goto("/report?as=member");
		await expect(page.getByRole("heading", { level: 1, name: "Report a problem" })).toBeVisible();
		await expect(page.getByRole("textbox", { name: "What went wrong?" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("textbox", { name: "What went wrong?" }).fill("It broke");
		await page.getByRole("button", { name: "Send report" }).click();
		await expect(page.getByRole("status").filter({ hasText: "Report sent" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.goto("/report?as=member&bugreport=off");
		await expect(page.getByText("Reporting isn't set up yet")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0736 no automated violations on the Household setup wizard: a step, a mistake, the checklist and the summary", async ({
		page,
	}) => {
		await page.goto("/setup?as=admin&setup=empty");
		await expect(page.getByRole("heading", { level: 2, name: "Who is in the household" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Skip for now" }).click();
		await page.getByRole("button", { name: "Skip for now" }).click();
		await expect(page.getByRole("heading", { level: 2, name: "Paydays" })).toBeVisible();
		await page.getByRole("button", { name: "Add this paycheck" }).click();
		await expect(page.getByRole("link", { name: /^Enter an amount in dollars/ })).toBeVisible();
		await expectNoA11yViolations(page);
		for (let i = 0; i < 3; i += 1) await page.getByRole("button", { name: "Skip for now" }).click();
		await expect(page.getByRole("heading", { level: 2, name: "All set" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.goto("/setup?as=admin&setup=done");
		await expect(page.getByText("5 of 5 steps are done.").first()).toBeVisible();
		await expectNoA11yViolations(page);
		await page.goto("/spend?as=admin&setup=empty");
		await expect(page.getByText("Finish setting up")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test(
		"#4474 no automated violations on the Taxes page: the admin's list with its reminders and worksheet, and as a Member sees it (the result, no numbers)",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await page.goto("/taxes?as=admin");
			await expect(page.getByRole("heading", { level: 2, name: "Forms to collect" })).toBeVisible();
			await expectNoA11yViolations(page);
			await page.goto("/taxes?as=member&taxes=owed");
			await expect(
				page.getByText(
					"Only the admin adds or changes a form, and only the admin sees the numbers copied off them.",
				),
			).toBeVisible();
			await expectNoA11yViolations(page);
		},
	);

	test(
		"#4475 no automated violations on the Taxes forms: a W-2 with its box 12 and its mistakes listed, and the form's details",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await page.goto("/taxes?as=admin");
			await page.getByRole("button", { name: "Enter the numbers: Sample Bakery" }).click();
			await page.getByRole("button", { name: "Add a code" }).click();
			await expectNoA11yViolations(page);
			await page.getByLabel("Box 1: Wages, tips, other compensation", { exact: true }).fill("lots");
			await page.getByLabel("Box 2: Federal income tax withheld", { exact: true }).fill("x");
			await page.getByRole("button", { name: "Save the numbers" }).click();
			await expect(page.getByRole("heading", { level: 3, name: "There is a problem" })).toBeVisible();
			await expectNoA11yViolations(page);
			await page.getByRole("button", { name: "Cancel" }).click();
			await page.getByRole("button", { name: "Change details: Sample Bakery" }).click();
			await expectNoA11yViolations(page);
			await page.getByRole("button", { name: "Cancel" }).click();
			await page.getByRole("button", { name: "Type the result of the return" }).click();
			await page.getByLabel("Amount, in dollars").fill("lots");
			await page.getByRole("button", { name: "Save the result" }).click();
			await expect(page.getByRole("heading", { level: 3, name: "There is a problem" })).toBeVisible();
			await expectNoA11yViolations(page);
			await page.getByRole("button", { name: "Cancel" }).click();
			await page.getByRole("button", { name: "Enter the numbers: Sample Daycare" }).click();
			await expect(page.getByText("No provider tax ID is saved.")).toBeVisible();
			await expectNoA11yViolations(page);
		},
	);

	test(
		"#4476 no automated violations on the Taxes page with Remove asking first, a year with no forms and no year yet",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await page.goto("/taxes?as=admin");
			await page.getByRole("button", { name: "Remove: Sample Daycare" }).click();
			await expect(page.getByText("Remove this form from the list?")).toBeVisible();
			await expectNoA11yViolations(page);
			await page.goto("/taxes?as=admin&taxes=empty");
			await expect(page.getByRole("heading", { level: 3, name: "No forms yet" })).toBeVisible();
			await expectNoA11yViolations(page);
			await page.goto("/taxes?as=admin&taxes=none");
			await expect(page.getByRole("heading", { level: 2, name: "No tax year yet" })).toBeVisible();
			await expectNoA11yViolations(page);
		},
	);

	test("#5320 no automated violations on the College page as the admin and as a Member, with two kids in college at once, none yet, and one in college and one finished", async ({
		page,
	}) => {
		await page.goto("/college?as=admin");
		await expect(page.getByText("Two kids are in college at once", { exact: false })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.goto("/college?as=member");
		await expect(page.getByRole("heading", { level: 2, name: "Kids", exact: true })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.goto("/college?as=admin&college=empty");
		await expect(page.getByRole("button", { name: "Add a kid", exact: true })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.goto("/college?as=member&college=edges");
		await expect(page.getByText("College finished")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#5321 no automated violations on College's forms: add a kid with its mistakes listed, Remove asking first, and the assumptions", async ({
		page,
	}) => {
		await page.goto("/college?as=admin");
		await page.getByRole("button", { name: "Add a kid", exact: true }).click();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(page.getByRole("heading", { name: "There is a problem" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Cancel", exact: true }).click();
		await page.getByRole("button", { name: "Remove Kid C", exact: true }).click();
		await expect(page.getByText("Remove Kid C?")).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Keep them", exact: true }).click();
		await page.getByRole("button", { name: "Change assumptions" }).click();
		await expectNoA11yViolations(page);
	});

	test("#0930 no automated violations on the Debts page: the list with a store deal reminder, and the extra-money field with its mistake", async ({
		page,
	}) => {
		await page.goto("/debts?as=admin");
		await expect(page.getByRole("heading", { level: 2, name: "Store deals to watch" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByLabel("Extra each month", { exact: true }).fill("lots");
		await expect(page.getByText("Enter an amount in dollars and cents, like 12.50.")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0932 no automated violations on the Debts add form: as it opens and with its mistakes listed", async ({
		page,
	}) => {
		await page.goto("/debts?as=admin");
		await page.getByRole("button", { name: "Add a debt", exact: true }).click();
		await page.getByLabel("What kind of debt is it?").selectOption({ label: "Store deal" });
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Save the debt" }).click();
		await expect(page.getByText("Type a name for this debt.").first()).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0933 no automated violations on the Debts page with Mark paid off asking first", async ({
		page,
	}) => {
		await page.goto("/debts?as=admin");
		await page.getByRole("button", { name: "Mark paid off: Uncle Fester" }).click();
		await expect(page.getByText("Mark this debt paid off?")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0934 no automated violations on the Debts page as a Member sees it, with a debt that never pays off, store deals past and near their deadline, and no debts", async ({
		page,
	}) => {
		await page.goto("/debts?as=member");
		await expect(page.getByRole("heading", { level: 2, name: "Store deals to watch" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.goto("/debts?as=member&debts=never");
		await expect(page.getByText("Does not pay off at these payments").first()).toBeVisible();
		await expectNoA11yViolations(page);
		await page.goto("/debts?as=member&debts=promo");
		await expect(page.getByText("Past the deadline").first()).toBeVisible();
		await expectNoA11yViolations(page);
		await page.goto("/debts?as=admin&debts=empty");
		await expect(page.getByRole("heading", { level: 3, name: "No debts yet" })).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#4436 no automated violations on the Debts page with a debt management plan: as the admin and a Member see it, and with no plan", async ({
		page,
	}) => {
		await page.goto("/debts?as=admin&debts=plan");
		await expect(page.getByRole("heading", { level: 3, name: "Debts in the plan" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.goto("/debts?as=member&debts=plan");
		await expect(page.getByRole("heading", { level: 3, name: "Debts in the plan" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.goto("/debts?as=admin&debts=list");
		await expect(page.getByRole("button", { name: "Set up a debt management plan" })).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#4437 no automated violations on the plan's forms: set up with its mistake, change, and ending it asking first", async ({
		page,
	}) => {
		await page.goto("/debts?as=admin&debts=list");
		await page.getByRole("button", { name: "Set up a debt management plan" }).click();
		await expect(
			page.getByRole("heading", { level: 2, name: "Set up a debt management plan" }),
		).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Save the plan" }).click();
		await expect(page.getByText("Type a name for this plan.")).toBeVisible();
		await expectNoA11yViolations(page);
		await page.goto("/debts?as=admin&debts=plan");
		await page.getByRole("button", { name: "Change plan", exact: true }).click();
		await expect(page.getByRole("heading", { level: 2, name: "Change the plan" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.goto("/debts?as=admin&debts=plan");
		for (const name of ["Sample Medical Card", "Sample Store Card", "Sample Personal Loan"]) {
			await page.getByRole("button", { name: `Mark paid off: ${name}` }).click();
			await page.getByRole("button", { name: `Yes, mark ${name} paid off` }).click();
			await expect(page.getByText("Marked paid off.")).toBeVisible();
		}
		await page.getByRole("button", { name: "End plan", exact: true }).click();
		await expect(page.getByRole("group", { name: "End this plan?" })).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#4438 no automated violations on the debt form with the plan's box ticked and a tag refused", async ({
		page,
	}) => {
		await page.goto("/debts?as=admin&debts=plan");
		await page.getByRole("button", { name: "Add a debt", exact: true }).click();
		await page.getByRole("checkbox", { name: "In the Example Credit Counseling plan" }).check();
		await expect(page.getByLabel("Rate in the plan (%)")).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByLabel("Name", { exact: true }).fill("Test Tag Card");
		await page.getByLabel("What is owed now").fill("500");
		await page.getByLabel("Rate in the plan (%)").fill("0");
		await page.getByLabel("Monthly amount in the plan").fill("25");
		await page.getByRole("textbox", { name: "Tag (optional)" }).fill("groceries");
		await page.getByRole("button", { name: "Save the debt" }).click();
		await expect(page.getByText(/#groceries is already an envelope's tag/)).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test(
		"#5334 no automated violations on the plan's pulls and the agency boxes, with their mistakes",
		{ tag: "@bank-and-pulls" },
		async ({ page }) => {
			await page.goto("/debts?as=admin&debts=plan");
			await page.getByRole("button", { name: "Change plan", exact: true }).click();
			await page
				.getByLabel("First pull from checking", { exact: true })
				.selectOption({ label: "Add it for me" });
			await page
				.getByLabel("Second pull from checking", { exact: true })
				.selectOption({ label: "Electric (Fester's light bulbs)" });
			await page.getByRole("button", { name: "Save the changes" }).click();
			await expect(page.getByLabel("Amount of the first pull", { exact: true })).toBeFocused();
			await expectNoA11yViolations(page);
			await page.goto("/debts?as=admin&debts=list");
			await page.getByRole("button", { name: "Add a debt", exact: true }).click();
			await page.getByRole("checkbox", { name: "A debt management agency handles this one" }).check();
			await page.getByLabel("Last 4 digits at the bank (optional)").fill("12");
			await page.getByRole("button", { name: "Save the debt" }).click();
			await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
			await expectNoA11yViolations(page);
		},
	);

	test("#0727 no automated violations on the Account page's avatar picker: as it opens, with a picture ready, and with a refused file", async ({
		page,
	}) => {
		await page.goto("/account?as=member");
		await expect(page.getByRole("heading", { level: 2, name: "Your avatar" })).toBeVisible();
		await expectNoA11yViolations(page);
		const upload = page.getByLabel("Or upload your own picture");
		await upload.setInputFiles({ name: "me.png", mimeType: "image/png", buffer: tinyPng() });
		await expect(page.getByRole("status").filter({ hasText: "Your picture is ready" })).toBeVisible();
		await expectNoA11yViolations(page);
		await upload.setInputFiles({
			name: "me.svg",
			mimeType: "image/svg+xml",
			buffer: Buffer.from("<svg/>"),
		});
		await expect(page.getByText("Use a JPEG, PNG or WebP picture.")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0071 no automated violations on Bank", { tag: "@desktop-only" }, async ({ page }) => {
		await page.goto("/reconcile?as=admin");
		await expect(page.getByText("3 items need you.")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test(
		"#0181 no automated violations on Bank on a phone, with a failed pull",
		{
			tag: "@iphone-only",
		},
		async ({ page }) => {
			await page.goto("/reconcile?as=admin&mock=failedpull");
			await expect(
				page.getByRole("region", { name: "Last run" }).getByText(/The latest bank pull failed\./),
			).toBeVisible();
			await expectNoA11yViolations(page);
			await page.locator("details.rec-history summary").click();
			await expectNoA11yViolations(page);
		},
	);

	test(
		"#0250 no automated violations on Bank while Undo asks, and with the Activity list",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await page.goto("/reconcile?as=admin");
			await page.locator("details.rec-undo summary").click();
			await page.getByRole("button", { name: "Undo the last reconcile" }).click();
			await expect(page.getByRole("group", { name: "Undo the last reconcile?" })).toBeVisible();
			await page.locator("details.rec-activity-fold summary").click();
			await expect(page.getByText("Showing 25 of 32 changes.")).toBeVisible();
			await expectNoA11yViolations(page);
		},
	);

	test(
		"#0251 no automated violations on Bank on a phone, with Undo asking and the Activity list open",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await page.goto("/reconcile?as=admin");
			await page.locator("details.rec-undo summary").click();
			await page.getByRole("button", { name: "Undo the last reconcile" }).click();
			await expect(page.getByRole("group", { name: "Undo the last reconcile?" })).toBeVisible();
			await page.locator("details.rec-activity-fold summary").click();
			await expect(page.getByText("Showing 25 of 32 changes.")).toBeVisible();
			await expectNoA11yViolations(page);
		},
	);

	test("#0072 no automated violations on Partner's page after a Yes answer", async ({ page }) => {
		await page.goto("/spend?as=member");
		await page.getByLabel("Amount").fill("12.50");
		await page.getByLabel("What is it?").fill("tea");
		await page.getByRole("button", { name: "Check" }).click();
		// An accessibility check, never weighted as a spend answer (no expectAnswer, no @warning): this page must show a Yes
		// for the scan to cover the Yes card, so a missing Yes fails the test, like every axe check.
		await expect(page.getByRole("heading", { level: 2, name: "Yes" })).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0084 no automated violations on Partner's page after Add it, with the new row in Recently added", async ({
		page,
	}) => {
		await page.goto("/spend?as=member");
		await page.getByLabel("Amount").fill("12.50");
		await page.getByLabel("What is it?").fill("tea");
		await page.getByRole("button", { name: "Check" }).click();
		await page.getByRole("button", { name: "Add it" }).click();
		await expect(page.getByRole("button", { name: /^Undo tea/ })).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0006 no automated violations on / (WCAG 2.0–2.2 A + AA)", async ({ page }) => {
		await page.goto("/");
		await expect(page.getByRole("main")).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0496 no automated violations on the Bill calendar", async ({ page }) => {
		await page.goto("/bill-calendar?as=member");
		await expect(page.getByRole("heading", { level: 1, name: "Bill calendar" })).toBeVisible();
		await expect(page.getByRole("region", { name: "December 2026" })).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#0746 no automated violations on Planned costs: the list, the add form with its mistakes, and Remove asking first", async ({
		page,
	}) => {
		await page.goto("/planned-costs?as=admin&planned=list");
		await expect(page.getByRole("heading", { level: 2, name: "Needs", exact: true })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Remove: Chandelier", exact: true }).click();
		await expect(page.getByText("Remove this planned cost?")).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Keep it: Chandelier", exact: true }).click();
		await page.getByRole("button", { name: "Add a planned cost", exact: true }).click();
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(page.getByRole("heading", { name: "There is a problem" })).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#4541 no automated violations on Christmas: the list, the add form with its mistakes, Remove asking first, and a closed year", async ({
		page,
	}) => {
		await page.goto("/christmas?as=admin&christmas=list");
		await expect(page.getByRole("heading", { level: 2, name: "Budget and spending" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Shop and wrap", exact: true }).click();
		await expect(page.getByRole("heading", { level: 2, name: "Shop and wrap" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Wishlist", exact: true }).click();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Remove: Dynamite plunger for Pugsley", exact: true }).click();
		await expect(page.getByText("Remove this gift?")).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Keep it: Dynamite plunger for Pugsley", exact: true }).click();
		await page.getByRole("button", { name: "Add a gift", exact: true }).click();
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(page.getByRole("heading", { name: "There is a problem" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.goto("/christmas?as=member&christmas=closed");
		await expect(page.getByText(/This year is read-only\./)).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#4553 no automated violations on Christmas with a named buyer and Ledger tags, or on its buyer list", async ({
		page,
	}) => {
		await page.goto("/christmas?as=admin&christmas=tagged");
		await expect(page.getByRole("heading", { level: 2, name: "Budget and spending" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Buyers", exact: true }).click();
		await expect(page.getByRole("heading", { level: 2, name: "Who buys" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Remove: Santa", exact: true }).click();
		await expect(page.getByText("Remove this buyer?")).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Yes, remove it: Santa", exact: true }).click();
		await expect(page.getByRole("heading", { level: 2, name: "Removed buyers" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Add a buyer", exact: true }).click();
		await page.getByRole("textbox", { name: "Name", exact: true }).fill("Family");
		await page.getByRole("textbox", { name: "Ledger tag" }).fill("Not A Tag");
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(page.getByRole("heading", { name: "There is a problem" })).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#4550 no automated violations on Christmas's cards and plans, or on a card form with a mistake", async ({
		page,
	}) => {
		await page.goto("/christmas?as=admin&christmas=list");
		for (const name of ["Plans", "Cards"]) {
			await page.getByRole("button", { name, exact: true }).click();
			await expectNoA11yViolations(page);
		}
		await page.getByRole("button", { name: "Add a card", exact: true }).click();
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(page.getByText("Enter a name.").first()).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#4425 no automated violations on Reminders: the list, the add form with its mistakes, and Remove asking first", async ({
		page,
	}) => {
		await page.goto("/reminders?as=admin&reminders=list");
		await expect(page.getByRole("heading", { level: 2, name: "To do", exact: true })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Remove: Renew the hearse parking permit", exact: true }).click();
		await expect(page.getByText("Remove this reminder?")).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Keep it: Renew the hearse parking permit", exact: true }).click();
		await page.getByRole("button", { name: "Add a reminder", exact: true }).click();
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(page.getByRole("heading", { name: "There is a problem" })).toBeVisible();
		await expectNoA11yViolations(page);
	});

	test("#4527 no automated violations on Receipts: the list, checking one, and the form with its mistakes", async ({
		page,
	}) => {
		await page.goto("/receipts?as=member&receipts=list");
		await expect(page.getByRole("heading", { level: 2, name: "To check", exact: true })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: /^Check it: Crypt Hardware/ }).click();
		await expect(page.getByRole("img", { name: "The receipt you added" })).toBeVisible();
		await expectNoA11yViolations(page);
		await page.getByRole("button", { name: "Cancel", exact: true }).click();
		await page.getByRole("button", { name: "Type one in", exact: true }).click();
		await page.getByRole("button", { name: "Save the receipt", exact: true }).click();
		await expect(page.getByRole("heading", { name: "There is a problem" })).toBeVisible();
		await expectNoA11yViolations(page);
	});

	for (let index = 0; index < GALLERY_PARTS; index++) {
		test(
			`#0006 no automated violations on /gallery (WCAG 2.0–2.2 A + AA), part ${String(index + 1)} of ${String(GALLERY_PARTS)}`,
			{ tag: "@chromium-only" },
			async ({ page }) => {
				// Chromium only: the scan takes about seven minutes in WebKit on a CI runner, each for iPhone and iPad, and axe reads the DOM,
				// so desktop and phone (Chromium) already cover it; WebKit still loads the gallery's components part in the smoke tests (#0004, #0011).
				// The gallery holds over a hundred thousand nodes (every state of every page). Loading it can take longer than
				// the default time on a busy runner, and one scan of the whole page loses it, so scan it in pieces (scanGallery),
				// each part in its own test.
				test.setTimeout(420_000);
				await openGallery(page);
				expect(
					await scanGallery(page, (b) => b.withTags([...WCAG_AA_TAGS]), { index, of: GALLERY_PARTS }),
				).toEqual([]);
			},
		);
	}

	test("#0006 no id is used twice on /gallery", { tag: "@chromium-only" }, async ({ page }) => {
		// axe's duplicate-id rules only see one piece at a time, so the whole page is checked here.
		test.setTimeout(420_000);
		await openGallery(page);
		expect(await duplicateIds(page), "ids used twice on the gallery").toEqual([]);
	});

	test(
		"#0007 forced colours on /: no violations besides colour contrast",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			// axe's colour-contrast rule reads author colours, not the forced system palette Chromium draws.
			// Legacy mode: the demo has no frames.
			await page.emulateMedia({ forcedColors: "active" });
			await page.goto("/");
			const { violations } = await new AxeBuilder({ page })
				.setLegacyMode()
				.disableRules(["color-contrast"])
				.analyze();
			expect(violations.map((v) => v.id)).toEqual([]);
		},
	);

	for (let index = 0; index < GALLERY_PARTS; index++) {
		test(
			`#0007 forced colours on /gallery: no violations besides colour contrast, part ${String(index + 1)} of ${String(GALLERY_PARTS)}`,
			{ tag: "@desktop-only" },
			async ({ page }) => {
				// The gallery holds over a hundred thousand nodes: axe needs a long timeout there, and the page is scanned in pieces.
				test.setTimeout(420_000);
				await page.emulateMedia({ forcedColors: "active" });
				await openGallery(page);
				expect(
					await scanGallery(page, (b) => b.disableRules(["color-contrast"]), { index, of: GALLERY_PARTS }),
				).toEqual([]);
			},
		);
	}
});
