import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { startLocalApi, SEED_NOW, type LocalApi } from "../support/local-api";
import { expectApiSignedInAs } from "../support/menu";
import { noSalesTax, spendReady } from "../support/people";

/**
 * Partner's page, the dashboard and Reconcile against the real API: the Worker, a local D1 and the stub login, not the
 * demo's in-memory mock. What the demo can't prove: a write is still there after a reload, the Worker (not the page)
 * says who may do what, and one person's entry is seen by the other. The tests run in order on one database.
 */
test.describe.configure({ mode: "serial" });

let api: LocalApi | undefined;

test.beforeAll(async () => {
	// A vite build, a database and a Worker start cold: far more than the 30 seconds a hook gets by default.
	test.setTimeout(240_000);
	const appDir = path.resolve(process.env.APP_DIR ?? "../home-budget");
	api = await startLocalApi(
		appDir,
		Number(process.env.API_PORT ?? 8790),
		path.join(import.meta.dirname, "../../test-results/local-api"),
	);
});

test.afterAll(() => {
	api?.stop();
});

/** Opens a page as Gomez (admin) or Morticia (member), on the seed's Thursday. */
const open = (page: Page, who: "gomez" | "morticia", route: string) =>
	page.goto(`${route}?login=${who}&now=${SEED_NOW}`);
const recent = (page: Page) => page.getByRole("region", { name: "Recently added" });
const envelopes = (page: Page) => page.getByRole("region", { name: "Envelopes this week" });

test.describe("the real API", { tag: "@api" }, () => {
	test("#0074 this is the API build, not the demo: no demo login, and the signed-in person comes from the server", async ({
		page,
	}) => {
		await open(page, "morticia", "/spend");
		await expectApiSignedInAs(page, "Morticia");
		await expect(page.getByText("Demo data.")).toHaveCount(0);
		await expect(page.getByRole("button", { name: /^Log in as/ })).toHaveCount(0);
	});

	test("#0075 Add it is still there after a reload, with who added it", async ({ page }) => {
		await open(page, "morticia", "/spend");
		await spendReady(page);
		await noSalesTax(page);
		await page.getByLabel("Amount").fill("15");
		await page.getByLabel("What is it?").fill("wool socks");
		await page.getByLabel("Which envelope?").selectOption({ label: "Shopping" });
		await page.getByRole("button", { name: "Check" }).click();
		await page.getByRole("button", { name: "Add it" }).click();
		await expect(page.getByText(/^Added \$15\.00(?: \(no sales tax\))? for "wool socks"/)).toBeVisible();
		await page.reload();
		const row = recent(page).getByRole("listitem").filter({ hasText: "wool socks" });
		await expect(row).toContainText("Added today, 10:00 AM by Morticia");
		await expect(envelopes(page)).toContainText("$43.00 left");
	});

	test("#0076 the admin sees the member's entry on their own page", async ({ page }) => {
		await open(page, "gomez", "/spend");
		const row = recent(page).getByRole("listitem").filter({ hasText: "wool socks" });
		await expect(row).toContainText("by Morticia");
		await expect(row.getByRole("button", { name: /^Undo wool socks/ })).toBeVisible();
	});

	test("#0077 Undo takes the entry back, and it stays gone after a reload", async ({ page }) => {
		await open(page, "morticia", "/spend");
		await recent(page)
			.getByRole("button", { name: /^Undo wool socks/ })
			.click();
		await expect(recent(page).getByText("Undone. The entry is archived, not deleted.")).toBeVisible();
		await page.reload();
		await expect(recent(page).getByText("wool socks")).toHaveCount(0);
		await expect(envelopes(page)).toContainText("$58.00 left");
	});

	test("#0078 Move money persists: the cards show the same numbers after a reload", async ({ page }) => {
		await open(page, "morticia", "/spend");
		const move = page.getByRole("form", { name: "Move money" });
		await move.getByLabel("From envelope").selectOption({ label: "Groceries, $127.60 left" });
		await move.getByLabel("To envelope").selectOption({ label: "Shopping" });
		await move.getByLabel("How much to move?").fill("10");
		await move.getByRole("button", { name: "Move money" }).click();
		await expect(move.getByText("Moved $10.00 from Groceries to Shopping.")).toBeVisible();
		await expect(envelopes(page)).toContainText("$117.60 left");
		await page.reload();
		await expect(envelopes(page)).toContainText("$117.60 left");
		await expect(envelopes(page)).toContainText("$68.00 left");
	});

	test("#0079 the dashboard reads the same money as Partner's page", async ({ page }) => {
		await open(page, "gomez", "/dashboard");
		await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
		await expect(page.getByRole("heading", { level: 2, name: /okay|careful|trouble/i })).toBeVisible();
		await expect(envelopes(page)).toContainText("$117.60 left");
	});

	test("#0080 Reconcile: Skip this one is saved, and the item is still gone after a reload", async ({
		page,
	}) => {
		await open(page, "gomez", "/reconcile");
		await expect(page.getByRole("heading", { level: 1, name: "Reconcile" })).toBeVisible();
		await page.getByRole("button", { name: /^Skip this one: Cauldron repair/ }).click();
		await expect(
			page.getByRole("status").filter({ hasText: "Skipped. It's archived, not deleted" }),
		).toBeVisible();
		await page.reload();
		await expect(page.getByRole("heading", { level: 1, name: "Reconcile" })).toBeVisible();
		await expect(page.getByRole("region", { name: /^Didn't post/ })).toBeVisible();
		await expect(page.getByText("Cauldron repair")).toHaveCount(0);
	});

	test("#0081 the member is told Reconcile is for the admin and sees none of its items", async ({ page }) => {
		await open(page, "morticia", "/reconcile");
		await expect(page.getByRole("heading", { level: 1, name: "This page is for the admin" })).toBeVisible();
		await expect(page.getByText("Cauldron repair")).toHaveCount(0);
	});

	test("#0082 the Worker itself refuses Reconcile: 401 with no login, 403 for the member, 200 for the admin", async ({
		request,
	}) => {
		// Each person's stub login, straight to the API (unsigned and public by design; only the local Worker takes it).
		const b64 = (value: string) => Buffer.from(value).toString("base64url");
		const token = (sub: string) =>
			`${b64('{"alg":"none","typ":"JWT"}')}.${b64(JSON.stringify({ sub, iss: "stub", stub: true }))}.${b64("unsigned")}`;
		const ask = (sub?: string) =>
			request.get(
				"/api/reconcile",
				sub === undefined ? {} : { headers: { "Cf-Access-Jwt-Assertion": token(sub) } },
			);
		expect((await ask()).status(), "no login").toBe(401);
		expect((await ask("dev-morticia")).status(), "the member").toBe(403);
		expect((await ask("dev-gomez")).status(), "the admin").toBe(200);
	});
});
