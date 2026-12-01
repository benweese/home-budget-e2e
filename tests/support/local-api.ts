import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";

/** A running local Worker with the API build of the app and its own fresh local D1. */
export interface LocalApi {
	readonly origin: string;
	stop(): void;
}

const NOW = "2026-12-03T15:00:00Z";
/** The seed's Thursday, 10:00 in the household's zone: add `now=` to a page address and every run reads the same day. */
export const SEED_NOW = NOW;

/**
 * Starts home-budget's Worker the way a developer would, but never against anything remote:
 *  1. builds the front end for the local API (`vite build --mode localdev`: API data source + stub login) into its own
 *     folder, so the demo build the other tests use is left alone;
 *  2. makes a fresh local D1 in its own folder (migrate, the Addams seed, the local Reconcile demo rows);
 *  3. runs `wrangler dev --local` on `port`, serving that build and that database.
 * The stub login (`?login=gomez|morticia`) only exists in that local build and only works with the Worker's local
 * `AUTH_MODE=stub`. Nothing here deploys, uses `--remote` or reads a secret.
 */
export async function startLocalApi(appDir: string, port: number, workDir: string): Promise<LocalApi> {
	const origin = `http://127.0.0.1:${String(port)}`;
	const web = path.join(appDir, "apps/web");
	const worker = path.join(appDir, "apps/worker");
	const dist = path.join(workDir, "web");
	const state = path.join(workDir, "state");
	const env = { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "true" };
	const run = (cwd: string, file: string, args: string[]) => {
		execFileSync(file, args, { cwd, env, stdio: ["ignore", "ignore", "inherit"] });
	};

	rmSync(workDir, { recursive: true, force: true });
	run(web, "npx", ["--no-install", "vite", "build", "--mode", "localdev", "--outDir", dist, "--emptyOutDir"]);
	run(worker, "npx", [
		"--no-install",
		"wrangler",
		"d1",
		"migrations",
		"apply",
		"DB",
		"--local",
		"--persist-to",
		state,
	]);
	run(worker, "node", ["scripts/write-seed-sql.mjs"]);
	run(worker, "npx", [
		"--no-install",
		"wrangler",
		"d1",
		"execute",
		"DB",
		"--local",
		"--persist-to",
		state,
		"--file=.wrangler/seed.sql",
	]);
	run(worker, "node", ["scripts/write-demo-sql.mjs"]);
	run(worker, "npx", [
		"--no-install",
		"wrangler",
		"d1",
		"execute",
		"DB",
		"--local",
		"--persist-to",
		state,
		"--file=.wrangler/demo-reconcile.sql",
	]);

	const wrangler: ChildProcess = spawn(
		"npx",
		[
			"--no-install",
			"wrangler",
			"dev",
			"--local",
			"--port",
			String(port),
			"--ip",
			"127.0.0.1",
			"--log-level",
			"warn",
			"--persist-to",
			state,
			"--assets",
			dist,
		],
		// Its own process group, so stopping it also stops workerd under it.
		{ cwd: worker, env, stdio: "inherit", detached: true },
	);
	let failure: string | undefined;
	wrangler.on("error", (error) => {
		failure = `Couldn't start wrangler dev: ${error.message}`;
	});
	wrangler.on("exit", (code, signal) => {
		failure ??= `wrangler dev stopped before it was ready (${signal ?? `exit code ${String(code)}`}).`;
	});
	const stop = () => {
		try {
			if (wrangler.pid !== undefined) process.kill(-wrangler.pid, "SIGTERM");
		} catch {
			// already gone
		}
	};
	for (let i = 0; i < 240; i++) {
		if (failure !== undefined) {
			stop();
			throw new Error(failure);
		}
		const answered = await fetch(`${origin}/api/health`).then(
			(r) => r.ok,
			() => false,
		);
		if (answered) return { origin, stop };
		await new Promise((resolve) => setTimeout(resolve, 500));
	}
	stop();
	throw new Error("wrangler dev didn't answer /api/health within 2 minutes");
}
