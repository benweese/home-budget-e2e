import type { Page } from "@playwright/test";
import { apiHeaders, NOW, openPage, openReconcile } from "./support/partner";
import { expect, testDemo as test } from "./support/fixtures";

// The Reconcile page, on a desktop (it is a desktop-only page: a phone gets a card, tested at the end). The seeded
// household plus the app's local demo rows give it three "Didn't post", one "Drop this?", one "Not at bank" and the
// "Amount differs" the seed already had, and 30 older runs (see support/reconcile-history.sql) give the history a
// second page. Today is Thu, Dec 3, pinned in the address.

const groupOf = (page: Page, heading: RegExp) => page.getByRole("region", { name: heading });

test.describe("Reconcile: what the admin reads", { tag: ["@reconcile", "@desktop-only"] }, () => {
	test.beforeEach(async ({ page }) => {
		await openReconcile(page, { as: "gomez", now: NOW.thursday });
	});

	test("#0070 the mode line says a dry run writes nothing, and a link goes back to the dashboard", async ({
		page,
	}) => {
		await expect(page.getByText("Dry run: runs report what they would do and write nothing.")).toBeVisible();
		await page.getByRole("link", { name: "Back to the dashboard" }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
	});

	test("#0071 Last run: the mode, when, how it went, the balance check and the counts", async ({ page }) => {
		const last = page.getByRole("region", { name: "Last run" });
		await expect(last).toContainText("Live run, today, 9:00 AM. It worked.");
		await expect(last).toContainText("The bank's balance and the record match.");
		await expect(last.getByRole("term")).toHaveText([
			"Matched",
			"Amount differs",
			"At the bank, not in the record",
			"In the record, not at the bank",
			"Still pending",
			"Added",
			"Changed",
		]);
		await expect(last.getByRole("definition")).toHaveText(["4", "1", "0", "0", "1", "0", "1"]);
	});

	test("#0072 Needs you: the count, and that it comes from the last live run", async ({ page }) => {
		const needs = page.getByRole("region", { name: "Needs you" });
		await expect(needs).toContainText("4 items need you.");
		await expect(needs).toContainText("These come from the last live run: a dry run writes nothing.");
	});

	test("#0073 Didn't post: each entry says how long it has waited and has Still coming, Skip this one and Ended", async ({
		page,
	}) => {
		const group = groupOf(page, /^Didn't post/);
		await expect(group.getByRole("heading", { level: 3 })).toHaveText("Didn't post (3)");
		const rows = group.getByRole("listitem");
		await expect(rows).toHaveCount(3);
		const manicure = rows.filter({ hasText: "Thing's manicure" });
		await expect(manicure).toContainText("$30.00");
		await expect(manicure).toContainText("Waiting 8 business days.");
		await expect(manicure).toContainText("It was expected Sat, Nov 21 and has not shown up at the bank.");
		await expect(manicure.getByRole("button")).toHaveText(["Still coming", "Skip this one", "Ended"]);
		await expect(
			manicure.getByRole("button", { name: "Skip this one: Thing's manicure, Sat, Nov 21" }),
		).toBeVisible();
		await expect(rows.filter({ hasText: "Bat feed delivery" })).toContainText("Waiting 6 business days.");
		await expect(rows.filter({ hasText: "Cauldron repair" })).toContainText("$45.00");
	});

	test("#0074 Drop this?: a pending entry that vanished from the bank, with one button", async ({ page }) => {
		const group = groupOf(page, /^Drop this\?/);
		await expect(group.getByRole("heading", { level: 3 })).toHaveText("Drop this? (1)");
		const row = group.getByRole("listitem");
		await expect(row).toContainText("Wolfsbane Wholesale");
		await expect(row).toContainText("Gone for 13 days.");
		await expect(row).toContainText("It was pending at the bank, then vanished on Fri, Nov 20.");
		await expect(row.getByRole("button")).toHaveText("Drop this?");
	});

	test("#0075 For your information: Not at bank and Amount differs are listed and have no buttons", async ({
		page,
	}) => {
		const info = page.getByRole("region", { name: "For your information" });
		await expect(info).toContainText(
			"These have no button: nothing to press here. They don't count as needing you.",
		);
		await expect(info.getByRole("button")).toHaveCount(0);
		await expect(groupOf(page, /^Not at bank/)).toContainText("Sundial polish");
		const differs = groupOf(page, /^Amount differs/);
		await expect(differs).toContainText("Hemlock & Co.");
		await expect(differs.getByRole("term")).toHaveText(["Bank's amount", "It was"]);
		await expect(differs.getByRole("definition")).toHaveText(["$42.00", "$40.00"]);
		await expect(differs).toContainText("Added by Morticia");
	});

	test("#0076 the run filter: All, Live, Dry and Failed runs, with a count on each and a status line", async ({
		page,
	}) => {
		const history = page.getByRole("region", { name: "History" });
		const filter = history.getByRole("group", { name: "Show runs" });
		await expect(filter.getByRole("radio")).toHaveCount(4);
		await expect(filter.getByRole("radio", { name: "All runs (33)" })).toBeChecked();
		await expect(history.getByRole("status")).toHaveText("Showing 25 of 33 runs.");
		await filter.getByRole("radio", { name: "Dry runs (7)" }).check();
		await expect(history.getByRole("status")).toHaveText("Showing 7 of 7 runs.");
		await expect(history.getByRole("listitem").filter({ hasText: "Dry run" })).toHaveCount(7);
		await expect(history.getByRole("listitem").filter({ hasText: "Live run" })).toHaveCount(0);
		await filter.getByRole("radio", { name: "Failed runs (3)" }).check();
		await expect(history.getByRole("status")).toHaveText("Showing 3 of 3 runs.");
		await expect(history.getByRole("listitem").first()).toContainText("The latest bank pull failed.");
		await filter.getByRole("radio", { name: "Live runs (26)" }).check();
		await expect(history.getByRole("status")).toHaveText("Showing 25 of 26 runs.");
	});

	test("#0077 Show more: 25 runs at a time, then the button says all are shown", async ({ page }) => {
		const history = page.getByRole("region", { name: "History" });
		await expect(history.getByRole("status")).toHaveText("Showing 25 of 33 runs.");
		const more = history.getByRole("button", { name: "Show more" });
		await more.click();
		await expect(history.getByRole("status")).toHaveText("Showing 33 of 33 runs.");
		await expect(more).toHaveAttribute("aria-disabled", "true");
		await expect(more).toHaveAccessibleDescription("All runs are shown.");
		await expect(more).toBeFocused();
	});

	test("#0078 Bank pulls: a table with a row for each account in each pull, newest first", async ({
		page,
	}) => {
		const table = page.getByRole("table", { name: /^Bank pulls, newest first/ });
		await expect(table.getByRole("columnheader")).toHaveText([
			"When",
			"Account",
			"Result",
			"Items",
			"Pending",
			"Bank updated",
		]);
		await expect(table.getByRole("row")).toHaveCount(10);
		await expect(
			table.getByRole("row", { name: /^today, 9:00 AM Checking Worked 20 items 1 pending/ }),
		).toBeVisible();
		await expect(
			table.getByRole("row", { name: /^yesterday, 9:00 AM Trust Worked 2 items 0 pending/ }),
		).toBeVisible();
	});
});

test.describe("Reconcile: who and what screen", { tag: "@reconcile" }, () => {
	test("#0079 Morticia gets 'This page is for the admin' and a way back to her own page", async ({
		page,
	}) => {
		await openPage(page, "/reconcile", { as: "morticia", now: NOW.thursday }, "This page is for the admin");
		await expect(page.getByText("It isn't available to you.")).toBeVisible();
		await expect(page.getByRole("heading", { level: 2, name: "Last run" })).toHaveCount(0);
		await expect(page.getByRole("button", { name: /Skip this one|Still coming|Ended/ })).toHaveCount(0);
		await page.getByRole("link", { name: "Open Can I spend this?" }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Can I spend this?" })).toBeVisible();
	});

	test("#0080 the Worker refuses Morticia the Reconcile data (403) and a person with no login (401)", async ({
		request,
	}) => {
		const refused = { error: { code: "forbidden", message: "Only an Admin can open the Reconcile page." } };
		const asMember = await request.get("/api/reconcile", { headers: apiHeaders("morticia", NOW.thursday) });
		expect(asMember.status()).toBe(403);
		expect(await asMember.json()).toEqual(refused);
		const body = { itemId: "didntPost:entry-demo-bats", action: "skip", requestId: "e2e-member-press" };
		const press = await request.post("/api/reconcile/actions", {
			headers: apiHeaders("morticia", NOW.thursday),
			data: body,
		});
		expect(press.status()).toBe(403);
		expect(await press.json()).toEqual(refused);
		const noLogin = { error: { code: "unauthorized", message: "Sign in to use the budget." } };
		const anonymous = await request.get("/api/reconcile", { headers: apiHeaders(undefined, NOW.thursday) });
		expect(anonymous.status()).toBe(401);
		expect(await anonymous.json()).toEqual(noLogin);
		const anonymousPress = await request.post("/api/reconcile/actions", {
			headers: apiHeaders(undefined, NOW.thursday),
			data: body,
		});
		expect(anonymousPress.status()).toBe(401);
		expect(await anonymousPress.json()).toEqual(noLogin);
		// And the Member's refused press changed nothing: the entry is still waiting for the admin.
		const asAdmin = await request.get("/api/reconcile", { headers: apiHeaders("gomez", NOW.thursday) });
		expect(asAdmin.status()).toBe(200);
		expect(JSON.stringify(await asAdmin.json())).toContain("entry-demo-bats");
	});

	test(
		"#0081 on a phone Reconcile is a card that says it is desktop only, with links to the pages that fit",
		{ tag: "@iphone-only" },
		async ({ page }) => {
			await openPage(page, "/reconcile", { as: "gomez", now: NOW.thursday }, "Reconcile");
			const card = page.getByRole("region", { name: "This screen is desktop only" });
			await expect(card).toBeVisible();
			await expect(card).toContainText("Reconcile needs a wider screen than this one.");
			await expect(card.getByRole("link")).toHaveText(["Open the dashboard", "Open Can I spend this?"]);
			// None of the page itself is on screen.
			await expect(page.getByRole("heading", { level: 2, name: "Last run" })).toBeHidden();
			await expect(page.getByRole("button", { name: /Skip this one/ })).toHaveCount(0);
		},
	);

	test(
		"#0082 on a desktop Reconcile is the page, and the desktop-only card is not on screen",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await openReconcile(page, { as: "gomez", now: NOW.thursday });
			await expect(page.getByRole("region", { name: "This screen is desktop only" })).toBeHidden();
			await expect(page.getByRole("button", { name: /^Skip this one/ }).first()).toBeVisible();
		},
	);

	test(
		"#0083 Morticia on a phone gets the same 'for the admin' page, not the desktop-only card",
		{
			tag: "@iphone-only",
		},
		async ({ page }) => {
			await openPage(page, "/reconcile", { as: "morticia", now: NOW.thursday }, "This page is for the admin");
			await expect(page.getByRole("region", { name: "This screen is desktop only" })).toHaveCount(0);
		},
	);
});
