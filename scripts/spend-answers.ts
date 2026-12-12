/**
 * How wrong a "Can I spend this?" answer is, and how a run reports it. Pure functions with no Playwright import, so
 * `scripts/spend-answers.test.ts` can run them with `node --test` (`npm run test:unit`).
 *
 * Two ways to be wrong, one rule each:
 *  - a wrong Yes (the page says Yes, the right answer is No or Ask the admin) is a release blocker: the test fails;
 *  - a wrong Ask or No when the right answer is Yes is a warning: the run stays green and the summary lists it.
 * Anything else that is wrong (No where Ask is right, or the other way round) is not safe to wave through either, so
 * it fails like any other broken test.
 */

/** What the answer card's heading says, as a word. */
export type Answer = "yes" | "no" | "ask" | "pull" | "unknown";

/** What a mismatch is worth: `ok` passes, `warning` is reported only, `blocker` and `mismatch` fail the test. */
export type Verdict = "ok" | "warning" | "blocker" | "mismatch";

/** The tags a spend test carries, by class. */
export const BLOCKER_TAG = "@blocker";
export const WARNING_TAG = "@warning";

/** The annotation type a warning is recorded under (`test.info().annotations`). */
export const WARNING_ANNOTATION = "warning";

/**
 * The answer card's headings as the page words them (home-budget `packages/core` `partnerCheck`): "Yes", "No",
 * "Ask <admin>", "Unknown" and "Over the envelope" (the offer to pull from another envelope).
 */
export const ANSWER_HEADING = /^(?:Yes|No|Ask \S+|Unknown|Over the envelope)$/;

/** The answer a heading's words mean, or undefined when the words are not an answer. */
export function answerOfHeading(text: string): Answer | undefined {
	const words = text.trim();
	if (words === "Yes") return "yes";
	if (words === "No") return "no";
	if (/^Ask \S+$/.test(words)) return "ask";
	if (words === "Unknown") return "unknown";
	if (words === "Over the envelope") return "pull";
	return undefined;
}

/** What it means that the page gave `got` when the right answer is `expected`. */
export function classify(expected: Answer, got: Answer): Verdict {
	if (expected === got) return "ok";
	if (got === "yes") return "blocker";
	if (expected === "yes") return "warning";
	return "mismatch";
}

/** The tag a test must carry when it checks for `expected`: a Yes is a warning check, anything else a blocker check. */
export function tagFor(expected: Answer): string {
	return expected === "yes" ? WARNING_TAG : BLOCKER_TAG;
}

/** The words for the annotation and the summary row: what was expected and what the page said. */
export function warningDescription(expected: Answer, headline: string): string {
	return `expected ${wordsOf(expected)}, got "${headline}"`;
}

function wordsOf(answer: Answer): string {
	return answer === "yes" ? "Yes" : answer === "no" ? "No" : answer === "ask" ? "Ask <admin>" : answer;
}

/** One finished test, as much of it as the summary needs. */
export interface Outcome {
	readonly project: string;
	readonly title: string;
	readonly tags: readonly string[];
	/**
	 * Playwright's own result. "failed", "timedOut" and "interrupted" count as failing; "skipped" (not run, say after
	 * `maxFailures` was reached) is not a pass either, and marks the run as stopped early.
	 */
	readonly status: string;
	/** The descriptions of the test's `warning` annotations. */
	readonly warnings: readonly string[];
}

export interface Summary {
	readonly blockers: { readonly total: number; readonly failed: readonly Outcome[] };
	readonly warnings: { readonly total: number; readonly warned: readonly Outcome[] };
	/** The spend answer tests that never finished: interrupted, or skipped (not run). */
	readonly notRun: readonly Outcome[];
}

const failing = (o: Outcome): boolean =>
	o.status === "failed" || o.status === "timedOut" || o.status === "interrupted";

const notRun = (o: Outcome): boolean => o.status === "interrupted" || o.status === "skipped";

const isSpendAnswer = (o: Outcome): boolean => o.tags.includes(BLOCKER_TAG) || o.tags.includes(WARNING_TAG);

/** Counts the tests of each class, and picks out the failed blockers and the tests that warned. */
export function summarise(outcomes: readonly Outcome[]): Summary {
	const blockers = outcomes.filter((o) => o.tags.includes(BLOCKER_TAG));
	const warnings = outcomes.filter((o) => o.tags.includes(WARNING_TAG));
	return {
		blockers: { total: blockers.length, failed: blockers.filter(failing) },
		warnings: { total: warnings.length, warned: warnings.filter((o) => o.warnings.length > 0) },
		notRun: outcomes.filter((o) => isSpendAnswer(o) && notRun(o)),
	};
}

/** A table cell: no pipe or line break that would end the cell early, and no `<`, backtick or `[` that Markdown would act on. */
const cell = (text: string): string =>
	text
		.replace(/\\/g, "\\\\")
		.replace(/\|/g, "\\|")
		.replace(/</g, "&lt;")
		.replace(/`/g, "\\`")
		.replace(/\[/g, "\\[")
		.replace(/\s*\n\s*/g, " ");

/**
 * The message part of a GitHub Actions workflow command (`::warning ::message`): `%`, carriage return and line feed
 * would end or corrupt the command, so they are percent-encoded as the runner expects.
 */
export function escapeData(text: string): string {
	return text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}

/** The `::warning` line for one warning of one test, with the project and title escaped like the rest. */
export function warningCommand(o: Pick<Outcome, "project" | "title">, warning: string): string {
	return `::warning title=Spend answer warning::${escapeData(`${o.project}: ${o.title}: ${warning}`)}`;
}

/** The run summary as Markdown (for `$GITHUB_STEP_SUMMARY`), or "" when no spend answer test ran. */
export function summaryMarkdown(outcomes: readonly Outcome[], runStatus = ""): string {
	const { blockers, warnings, notRun: stopped } = summarise(outcomes);
	if (blockers.total + warnings.total === 0) return "";
	const tagged = outcomes.filter(isSpendAnswer);
	const projects = [...new Set(tagged.map((o) => cell(o.project)))].sort().join(", ");
	const lines = [
		`### Spend answers (${projects})`,
		"",
		"| Class | Tests | Result |",
		"| --- | ---: | --- |",
		`| Release blockers (\`${BLOCKER_TAG}\`: a wrong Yes) | ${String(blockers.total)} | ${
			blockers.failed.length === 0 ? "none failed" : `**${String(blockers.failed.length)} failed**`
		} |`,
		`| Warnings (\`${WARNING_TAG}\`: a wrong Ask or No when Yes is right) | ${String(warnings.total)} | ${
			warnings.warned.length === 0 ? "none" : `**${String(warnings.warned.length)} warned**`
		} |`,
		"",
	];
	if (stopped.length > 0 || runStatus === "interrupted") {
		lines.push(
			`**Run stopped early:** ${String(stopped.length)} spend answer test${stopped.length === 1 ? " was" : "s were"} interrupted or skipped (not run), so the counts above are incomplete.`,
			"",
		);
	}
	if (blockers.failed.length > 0) {
		lines.push(
			"Release blockers that failed:",
			"",
			...blockers.failed.map((o) => `- ${cell(o.project)}: ${cell(o.title)}`),
			"",
		);
	}
	if (warnings.warned.length === 0) {
		lines.push("No warnings.", "");
	} else {
		lines.push(
			"Warnings (the run is still green):",
			"",
			"| Project | Test | What the page said |",
			"| --- | --- | --- |",
			...warnings.warned.flatMap((o) =>
				o.warnings.map((w) => `| ${cell(o.project)} | ${cell(o.title)} | ${cell(w)} |`),
			),
			"",
		);
	}
	return lines.join("\n");
}
