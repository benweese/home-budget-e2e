import { test as base } from "@playwright/test";
import { buildTemplate, startLocalServer, type LocalServer, type Template } from "./local-server";

/**
 * Two ways to get a local Worker, both on the app built for it (`npm run app:build:local` in the app folder):
 * - `test`: one Worker per Playwright worker, for tests that only READ. Nothing in these tests may write.
 * - `testWrites`: a new Worker and a new copy of the seeded database for every test, so a test that adds, undoes or
 *   moves money starts from the same numbers every time and can't affect another test.
 * `baseURL` points at that Worker, so `page.goto("/spend?...")` just works. The seeded database is built the first
 * time a test in a Playwright worker needs it (nothing at all happens in a run of the other specs).
 * `testDemo` and `testDemoWrites` are the same two with the app's Reconcile demo rows added to the database.
 */
type Seeded = { template: Template };

type TemplateFixture = [
	(args: object, use: (template: Template) => Promise<void>) => Promise<void>,
	{ scope: "worker"; timeout: number },
];

const templateFixture = (demo: boolean): TemplateFixture => [
	async ({}, use: (template: Template) => Promise<void>): Promise<void> => {
		const built = buildTemplate({ demo });
		try {
			await use(built);
		} finally {
			built.remove();
		}
	},
	{ scope: "worker", timeout: 120_000 },
];

const readOnlyOf = (demo: boolean) =>
	base.extend<object, Seeded & { readOnlyServer: LocalServer }>({
		template: templateFixture(demo),
		readOnlyServer: [
			async ({ template }, use) => {
				const server = await startLocalServer(template);
				await use(server);
				await server.stop();
			},
			{ scope: "worker", timeout: 120_000 },
		],
		baseURL: async ({ readOnlyServer }, use) => {
			await use(readOnlyServer.origin);
		},
	});

const writesOf = (demo: boolean) =>
	base.extend<{ server: LocalServer }, Seeded>({
		template: templateFixture(demo),
		server: [
			async ({ template }, use) => {
				const server = await startLocalServer(template);
				await use(server);
				await server.stop();
			},
			{ timeout: 120_000 },
		],
		baseURL: async ({ server }, use) => {
			await use(server.origin);
		},
	});

export const test = readOnlyOf(false);
export const testWrites = writesOf(false);
export const testDemo = readOnlyOf(true);
export const testDemoWrites = writesOf(true);

export { expect } from "@playwright/test";
