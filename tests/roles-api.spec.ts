import { apiHeaders, NOW } from "./support/partner";
import { expect, test } from "./support/fixtures";

// Who may call what, asked of the local Worker directly (the same checks the pages rely on). Read-only: a Member's
// guarded write is refused before anything is read or written, the stub routes write nothing for an Admin, and the one
// built admin write (Reconcile's buttons) is sent an item that isn't there, which it refuses without writing. The labels
// are `ADMIN_ACTIONS` in the app's `apps/worker/src/api/access.ts`.

const refusal = (can: string) => ({ error: { code: "forbidden", message: `Only an Admin can ${can}.` } });
const NO_LOGIN = { error: { code: "unauthorized", message: "Sign in to use the budget." } };
const NOT_BUILT = { error: { code: "not_implemented", message: "This isn't built yet." } };

test.describe("Roles: the admin-only reads", { tag: "@roles" }, () => {
	const reads = [
		{ n: "0092", path: "/api/settings", can: "see or change Settings" },
		{ n: "0093", path: "/api/reconcile", can: "open the Reconcile page" },
		{ n: "0094", path: "/api/recurring", can: "see or change the recurring items" },
		{ n: "0095", path: "/api/aliases", can: "see or change the aliases" },
		{ n: "0096", path: "/api/cards", can: "see or change the cards" },
		{ n: "0097", path: "/api/money-movements", can: "see or change the money movements" },
		{ n: "0098", path: "/api/simplefin", can: "see or change the SimpleFIN connection" },
		{
			n: "0099",
			path: "/api/envelopes/groceries/weekly-amounts",
			can: "see or change weekly envelope amounts",
		},
	] as const;
	for (const { n, path, can } of reads) {
		test(`#${n} GET ${path}: the admin may, a Member is refused in words, no login is refused`, async ({
			request,
		}) => {
			const admin = await request.get(path, { headers: apiHeaders("gomez", NOW.thursday) });
			expect(admin.status()).toBe(200);
			const member = await request.get(path, { headers: apiHeaders("morticia", NOW.thursday) });
			expect(member.status()).toBe(403);
			expect(await member.json()).toEqual(refusal(can));
			const nobody = await request.get(path, { headers: apiHeaders(undefined, NOW.thursday) });
			expect(nobody.status()).toBe(401);
			expect(await nobody.json()).toEqual(NO_LOGIN);
		});
	}
});

test.describe("Roles: the admin-only writes", { tag: "@roles" }, () => {
	const writes = [
		{ n: "0100", method: "PUT", path: "/api/settings/add_sanity_cap", can: "see or change Settings" },
		{ n: "0101", method: "POST", path: "/api/recurring", can: "see or change the recurring items" },
		{ n: "0102", method: "POST", path: "/api/aliases", can: "see or change the aliases" },
		{ n: "0103", method: "POST", path: "/api/cards", can: "see or change the cards" },
		{ n: "0104", method: "POST", path: "/api/money-movements", can: "see or change the money movements" },
		{
			n: "0105",
			method: "POST",
			path: "/api/simplefin/token",
			can: "see or change the SimpleFIN connection",
		},
		{ n: "0106", method: "POST", path: "/api/simplefin/test", can: "see or change the SimpleFIN connection" },
		{ n: "0107", method: "DELETE", path: "/api/simplefin", can: "see or change the SimpleFIN connection" },
		{ n: "0108", method: "POST", path: "/api/entries/entry-001/unlock", can: "unlock an entry or a day" },
		{ n: "0109", method: "POST", path: "/api/days/2026-12-01/unlock", can: "unlock an entry or a day" },
		{
			n: "0110",
			method: "PUT",
			path: "/api/envelopes/groceries/weekly-amounts",
			can: "see or change weekly envelope amounts",
		},
	] as const;
	for (const { n, method, path, can } of writes) {
		test(`#${n} ${method} ${path}: a Member is refused in words, no login is refused, the admin gets "not built yet"`, async ({
			request,
		}) => {
			const member = await request.fetch(path, {
				method,
				headers: apiHeaders("morticia", NOW.thursday),
				data: {},
			});
			expect(member.status()).toBe(403);
			expect(await member.json()).toEqual(refusal(can));
			const nobody = await request.fetch(path, {
				method,
				headers: apiHeaders(undefined, NOW.thursday),
				data: {},
			});
			expect(nobody.status()).toBe(401);
			expect(await nobody.json()).toEqual(NO_LOGIN);
			// Today these routes only guard: they answer an Admin 501 and write nothing. When one is built this test is the
			// reminder to give it a test of its own.
			const admin = await request.fetch(path, {
				method,
				headers: apiHeaders("gomez", NOW.thursday),
				data: {},
			});
			expect(admin.status()).toBe(501);
			expect(await admin.json()).toEqual(NOT_BUILT);
		});
	}

	test("#0111 POST /api/reconcile/actions: a Member is refused in words, no login is refused, the admin's press on an item that isn't there writes nothing", async ({
		request,
	}) => {
		const body = { itemId: "didntPost:entry-not-there", action: "skip", requestId: "e2e-roles-press" };
		const member = await request.post("/api/reconcile/actions", {
			headers: apiHeaders("morticia", NOW.thursday),
			data: body,
		});
		expect(member.status()).toBe(403);
		expect(await member.json()).toEqual(refusal("open the Reconcile page"));
		const nobody = await request.post("/api/reconcile/actions", {
			headers: apiHeaders(undefined, NOW.thursday),
			data: body,
		});
		expect(nobody.status()).toBe(401);
		expect(await nobody.json()).toEqual(NO_LOGIN);
		const admin = await request.post("/api/reconcile/actions", {
			headers: apiHeaders("gomez", NOW.thursday),
			data: body,
		});
		expect(admin.status()).toBe(200);
		expect(await admin.json()).toEqual({
			kind: "refused",
			message: "That item isn't waiting on you any more. Reload the page.",
		});
	});
});

test.describe("Roles: what both may read", { tag: "@roles" }, () => {
	test("#0112 a Member can read who she is, the pages' data and the job-health line, and is told her role", async ({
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
