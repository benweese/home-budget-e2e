/* eslint-disable security/detect-non-literal-fs-filename -- every path here is made from os.tmpdir(), mkdtemp or APP_DIR, never from input */
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Local Workers for the Partner's-page tests. Each one is its own `wrangler dev --local` with its own copy of the same
 * freshly migrated and seeded local database (never `--remote`, never production), so a test that writes can't touch
 * another test's numbers. The database is built lazily, once per Playwright worker, the first time a test asks for it
 * (`buildTemplate`, from a worker fixture), in a temporary folder, then copied for every server. Plain runs of the
 * older specs never get here.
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

/** Temporary folders this process made and hasn't removed: removed on exit or interrupt too. */
const tempDirs = new Set<string>();
const makeTempDir = (prefix: string): string => {
	const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
	tempDirs.add(dir);
	return dir;
};
const removeTempDir = (dir: string): void => {
	rmSync(dir, { recursive: true, force: true });
	tempDirs.delete(dir);
};

export interface Template {
	/** The seeded database's folder (`--persist-to`). */
	readonly state: string;
	remove(): void;
}

/**
 * Migrates and seeds a local database into a new temporary folder: the app's own Addams seed (with the stub logins),
 * plus `venmo-payments.sql`. With `demo`, the app's local Reconcile demo rows too (`npm run db:seed:demo:local` in the
 * app: three Didn't post, one Drop this?, one Not at bank) and `reconcile-history.sql` (30 older runs), which only the
 * Reconcile tests want.
 */
export function buildTemplate({ demo = false }: { demo?: boolean } = {}): Template {
	const dir = makeTempDir("hb-e2e-db-");
	const state = path.join(dir, "state");
	const cwd = workerDir();
	run("node", ["scripts/write-seed-sql.mjs"], cwd);
	const seed = readFileSync(path.join(cwd, ".wrangler/seed.sql"), "utf8");
	const sqlFile = path.join(dir, "seed.sql");
	let sql = `${seed}\n${readFileSync(path.join(here, "venmo-payments.sql"), "utf8")}`;
	if (demo) {
		run("node", ["scripts/write-demo-sql.mjs"], cwd);
		sql += `\n${readFileSync(path.join(cwd, ".wrangler/demo-reconcile.sql"), "utf8")}`;
		sql += `\n${readFileSync(path.join(here, "reconcile-history.sql"), "utf8")}`;
	}
	writeFileSync(sqlFile, sql);
	const wrangler = (...args: string[]): string =>
		run("npx", ["--no-install", "wrangler", "d1", ...args, "DB", "--local", "--persist-to", state], cwd);
	wrangler("migrations", "apply");
	wrangler("execute", "--file", sqlFile);
	return {
		state,
		remove: () => {
			removeTempDir(dir);
		},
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

/** Every Worker this process started and hasn't stopped: killed (with workerd under it) if the process goes away first. */
const running = new Set<ChildProcess>();
const killGroup = (child: ChildProcess, signal: NodeJS.Signals): void => {
	if (child.pid === undefined) return;
	try {
		process.kill(-child.pid, signal);
	} catch {
		// already gone
	}
};
const killAll = (): void => {
	for (const child of running) killGroup(child, "SIGKILL");
	for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
};
process.once("exit", killAll);
for (const signal of ["SIGINT", "SIGTERM"] as const) {
	process.once(signal, () => {
		killAll();
		process.exit(signal === "SIGINT" ? 130 : 143);
	});
}

const exited = (child: ChildProcess): Promise<void> =>
	new Promise((resolve) => {
		if (child.exitCode !== null || child.signalCode !== null) resolve();
		else
			child.once("exit", () => {
				resolve();
			});
	});

/** Starts a Worker on its own copy of the template database and waits until it answers. */
export async function startLocalServer(template: Template): Promise<LocalServer> {
	const dir = makeTempDir("hb-e2e-run-");
	const state = path.join(dir, "state");
	mkdirSync(state);
	cpSync(template.state, state, { recursive: true });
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
			stdio: ["ignore", "ignore", "pipe"],
			// Its own process group, so stopping it also stops workerd under it.
			detached: true,
		},
	);
	running.add(child);
	// What wrangler said on stderr (kept short), so a Worker that won't start explains itself.
	let said = "";
	child.stderr?.on("data", (chunk: Buffer) => {
		said = (said + chunk.toString()).slice(-4000);
	});
	let failure: Error | undefined;
	child.on("error", (error) => {
		failure = error;
	});
	const origin = `http://127.0.0.1:${String(port)}`;
	const stop = async (): Promise<void> => {
		killGroup(child, "SIGTERM");
		await Promise.race([exited(child), new Promise((resolve) => setTimeout(resolve, 5000))]);
		killGroup(child, "SIGKILL");
		running.delete(child);
		removeTempDir(dir);
	};
	for (let i = 0; i < 240; i++) {
		if (failure !== undefined || child.exitCode !== null) break;
		try {
			const res = await fetch(`${origin}/api/health`);
			if (res.ok && (res.headers.get("content-type") ?? "").includes("json")) return { origin, stop };
		} catch {
			// not up yet
		}
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	await stop();
	throw new Error(
		`wrangler dev didn't answer /api/health${failure === undefined ? "" : ` (${failure.message})`}. ` +
			`wrangler said: ${said.trim() === "" ? "(nothing)" : said.trim()}`,
	);
}
