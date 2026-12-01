import { apiHeaders, NOW } from "./support/partner";
import { expect, test } from "./support/fixtures";

// Who may call what, asked of the local Worker directly (the same checks the pages rely on). Read-only: the guarded
// writes are refused for a Member before anything is read or written, and an Admin's call here carries no body.

const READS = [
	{ path: "/api/settings", can: "see or change Settings" },
	{ path: "/api/reconcile", can: "open the Reconcile page" },
	{ path: "/api/recurring", can: "see or change the recurring items" },
	{ path: "/api/aliases", can: "see or change the aliases" },
	{ path: "/api/cards", can: "see or change the cards" },
	{ path: "/api/money-movements", can: "see or change the money movements" },
	{ path: "/api/simplefin", can: "see or change the SimpleFIN connection" },
	{ path: "/api/envelopes/groceries/weekly-amounts", can: "see or change weekly envelope amounts" },
] as const;

const WRITES = [
	{ method: "PUT", path: "/api/settings/add_sanity_cap" },
	{ method: "POST", path: "/api/recurring" },
	{ method: "POST", path: "/api/aliases" },
	{ method: "POST", path: "/api/cards" },
	{ method: "POST", path: "/api/money-movements" },
	{ method: "POST", path: "/api/simplefin/token" },
	{ method: "POST", path: "/api/simplefin/test" },
	{ method: "DELETE", path: "/api/simplefin" },
	{ method: "POST", path: "/api/entries/entry-001/unlock" },
	{ method: "POST", path: "/api/days/2026-12-01/unlock" },
	{ method: "PUT", path: "/api/envelopes/groceries/weekly-amounts" },
	{ method: "POST", path: "/api/reconcile/actions" },
] as const;

test.describe("Roles: the admin-only reads", { tag: "@roles" }, () => {
	for (const { path, can } of READS) {
		test(`#0092 GET ${path}: the admin may, a Member is refused in words, no login is refused`, async ({
			request,
		}) => {
			const admin = await request.get(path, { headers: apiHeaders("gomez", NOW.thursday) });
			expect(admin.status()).toBe(200);
			const member = await request.get(path, { headers: apiHeaders("morticia", NOW.thursday) });
			expect(member.status()).toBe(403);
			expect(await member.json()).toEqual({
				error: { code: "forbidden", message: `Only an Admin can ${can}.` },
			});
			const nobody = await request.get(path, { headers: apiHeaders(undefined, NOW.thursday) });
			expect(nobody.status()).toBe(401);
		});
	}
});

test.describe("Roles: the admin-only writes", { tag: "@roles" }, () => {
	for (const { method, path } of WRITES) {
		test(`#0093 ${method} ${path}: a Member is refused (403) and no login is refused (401)`, async ({
			request,
		}) => {
			const member = await request.fetch(path, {
				method,
				headers: apiHeaders("morticia", NOW.thursday),
				data: {},
			});
			expect(member.status()).toBe(403);
			const nobody = await request.fetch(path, {
				method,
				headers: apiHeaders(undefined, NOW.thursday),
				data: {},
			});
			expect(nobody.status()).toBe(401);
		});
	}

	test("#0094 an Admin is not refused on those routes (the ones that aren't built yet answer 501, not 403)", async ({
		request,
	}) => {
		for (const { method, path } of WRITES) {
			const admin = await request.fetch(path, {
				method,
				headers: apiHeaders("gomez", NOW.thursday),
				data: {},
			});
			expect([403, 401], `${method} ${path}`).not.toContain(admin.status());
		}
	});
});

test.describe("Roles: what both may read", { tag: "@roles" }, () => {
	test("#0095 a Member can read who she is, the dashboard's data and the job-health line, and is told her role", async ({
		request,
	}) => {
		const headers = apiHeaders("morticia", NOW.thursday);
		const me = await request.get("/api/me", { headers });
		expect(me.status()).toBe(200);
		expect(await me.json()).toMatchObject({ role: "member" });
		for (const path of ["/api/snapshot/dashboard", "/api/snapshot/partner", "/api/job-health"]) {
			expect((await request.get(path, { headers })).status(), path).toBe(200);
		}
	});
});
