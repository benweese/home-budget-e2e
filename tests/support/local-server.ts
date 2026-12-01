/* eslint-disable security/detect-non-literal-fs-filename -- every path here is made from os.tmpdir(), mkdtemp or APP_DIR, never from input */
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Local Workers for the tests that write. Each one is its own `wrangler dev --local` with its own copy of the same
 * freshly migrated and seeded local database (never `--remote`, never production), so a test that writes can't
 * touch another test's numbers. The database is built once per run (`buildTemplate`, from global setup) in a
 * temporary folder, then copied for every server.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = (): string => path.resolve(process.env.APP_DIR ?? "../home-budget");
const workerDir = (): string => path.join(appDir(), "apps/worker");

const run = (command: string, args: string[], cwd: string): string =>
	execFileSync(command, args, {
		cwd,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
		env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "true" },
	});

/**
 * Migrates and seeds a local database into a new temporary folder: the app's own Addams seed (with the stub logins),
 * plus `venmo-payments.sql`. Returns a function that removes the folder.
 */
export function buildTemplate(): () => void {
	const dir = mkdtempSync(path.join(os.tmpdir(), "hb-e2e-db-"));
	const state = path.join(dir, "state");
	const cwd = workerDir();
	run("node", ["scripts/write-seed-sql.mjs"], cwd);
	const seed = readFileSync(path.join(cwd, ".wrangler/seed.sql"), "utf8");
	const sqlFile = path.join(dir, "seed.sql");
	writeFileSync(sqlFile, `${seed}\n${readFileSync(path.join(here, "venmo-payments.sql"), "utf8")}`);
	const wrangler = (...args: string[]): string =>
		run("npx", ["--no-install", "wrangler", "d1", ...args, "DB", "--local", "--persist-to", state], cwd);
	wrangler("migrations", "apply");
	wrangler("execute", "--file", sqlFile);
	// The one environment variable that carries the template's folder from global setup to the test workers.
	process.env.E2E_DB_TEMPLATE = state;
	return () => {
		rmSync(dir, { recursive: true, force: true });
	};
}

const freePort = (): Promise<number> =>
	new Promise((resolve, reject) => {
		const probe = net.createServer();
		probe.once("error", reject);
		probe.listen(0, "127.0.0.1", () => {
			const address = probe.address();
			const port = typeof address === "object" && address !== null ? address.port : 0;
			probe.close(() => {
				resolve(port);
			});
		});
	});

export interface LocalServer {
	/** `http://127.0.0.1:<port>`. */
	readonly origin: string;
	stop(): Promise<void>;
}

/** Starts a Worker on its own copy of the template database and waits until it answers. */
export async function startLocalServer(): Promise<LocalServer> {
	const template = process.env.E2E_DB_TEMPLATE;
	if (template === undefined || !existsSync(template)) {
		throw new Error("The test database wasn't built: global setup didn't run.");
	}
	const dir = mkdtempSync(path.join(os.tmpdir(), "hb-e2e-run-"));
	const state = path.join(dir, "state");
	mkdirSync(state);
	cpSync(template, state, { recursive: true });
	const port = await freePort();
	const inspector = await freePort();
	const child: ChildProcess = spawn(
		"npx",
		[
			"--no-install",
			"wrangler",
			"dev",
			"--local",
			"--persist-to",
			state,
			"--port",
			String(port),
			"--inspector-port",
			String(inspector),
			"--ip",
			"127.0.0.1",
			"--log-level",
			"error",
		],
		{
			cwd: workerDir(),
			env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "true" },
			stdio: "ignore",
			// Its own process group, so stopping it also stops workerd under it.
			detached: true,
		},
	);
	const origin = `http://127.0.0.1:${String(port)}`;
	const stop = async (): Promise<void> => {
		if (child.pid !== undefined) {
			try {
				process.kill(-child.pid, "SIGTERM");
			} catch {
				// already gone
			}
		}
		await new Promise((resolve) => setTimeout(resolve, 200));
		rmSync(dir, { recursive: true, force: true });
	};
	for (let i = 0; i < 240; i++) {
		try {
			const res = await fetch(`${origin}/api/health`);
			if (res.ok && (res.headers.get("content-type") ?? "").includes("json")) return { origin, stop };
		} catch {
			// not up yet
		}
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	await stop();
	throw new Error("wrangler dev didn't answer /api/health within 60 seconds");
}
