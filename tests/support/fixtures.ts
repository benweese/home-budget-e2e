import { test as base } from "@playwright/test";
import { startLocalServer, type LocalServer } from "./local-server";

/**
 * Two ways to get a local Worker, both on the app built for it (`npm run app:build:local` in the app folder):
 * - `test`: one Worker per Playwright worker, for tests that only READ. Nothing in these tests may write.
 * - `testWrites`: a new Worker and a new copy of the seeded database for every test, so a test that adds, undoes or
 *   moves money starts from the same numbers every time and can't affect another test.
 * `baseURL` points at that Worker, so `page.goto("/spend?...")` just works.
 */
export const test = base.extend<object, { readOnlyServer: LocalServer }>({
	readOnlyServer: [
		async ({}, use) => {
			const server = await startLocalServer();
			await use(server);
			await server.stop();
		},
		{ scope: "worker", timeout: 120_000 },
	],
	baseURL: async ({ readOnlyServer }, use) => {
		await use(readOnlyServer.origin);
	},
});

export const testWrites = base.extend<{ server: LocalServer }>({
	server: [
		async ({}, use) => {
			const server = await startLocalServer();
			await use(server);
			await server.stop();
		},
		{ timeout: 120_000 },
	],
	baseURL: async ({ server }, use) => {
		await use(server.origin);
	},
});

export { expect } from "@playwright/test";
