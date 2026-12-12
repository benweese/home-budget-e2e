import { appendFileSync } from "node:fs";
import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import { summaryMarkdown, warningCommand, WARNING_ANNOTATION, type Outcome } from "./spend-answers.ts";

/**
 * Reports the spend answer checks (tests tagged `@blocker` or `@warning`, see `tests/support/answers.ts`) after a run:
 * a table in the GitHub run summary (`$GITHUB_STEP_SUMMARY`), and a `::warning` line for each warning. It never changes
 * the run's result: a blocker fails its own test, and a warning is only an annotation on a passing test.
 */
export default class SpendAnswersReporter implements Reporter {
	private readonly outcomes: Outcome[] = [];

	onTestEnd(test: TestCase, result: TestResult): void {
		// A skipped test is kept: the summary says "run stopped early" when a spend answer test never ran.
		const warnings = test.annotations
			.filter((a) => a.type === WARNING_ANNOTATION)
			.map((a) => a.description ?? "");
		this.outcomes.push({
			project: test.parent.project()?.name ?? "",
			title: test.title,
			tags: test.tags,
			status: result.status,
			warnings,
		});
	}

	onEnd(result: FullResult): void {
		const markdown = summaryMarkdown(this.outcomes, result.status);
		if (markdown === "") return;
		const file = process.env.GITHUB_STEP_SUMMARY;
		if (file !== undefined && file !== "") {
			// The path is the runner's own file, never test input.
			// eslint-disable-next-line security/detect-non-literal-fs-filename
			appendFileSync(file, `${markdown}\n`);
		} else {
			console.log(`\n${markdown}`);
		}
		if (process.env.GITHUB_ACTIONS === "true") {
			for (const o of this.outcomes) {
				for (const w of o.warnings) {
					console.log(warningCommand(o, w));
				}
			}
		}
	}

	printsToStdio(): boolean {
		return false;
	}
}
