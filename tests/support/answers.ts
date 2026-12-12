import { expect, test, type Page } from "@playwright/test";
import {
	ANSWER_HEADING,
	A11Y_TAG,
	WARNING_ANNOTATION,
	answerOfHeading,
	classify,
	isWeighted,
	tagFor,
	warningDescription,
	type Answer,
} from "../../scripts/spend-answers";

/**
 * Checks the answer card of "Can I spend this?" and sorts a wrong answer into its class (the rules and the words are in
 * `scripts/spend-answers.ts`):
 *  - a wrong Yes (the page says Yes, the right answer is No or Ask the admin) fails the test: a release blocker;
 *  - a wrong Ask or No when the right answer is Yes is a warning: the test passes, the answer is recorded as a
 *    `warning` annotation, and the run summary lists it (`scripts/spend-answers-reporter.ts`);
 *  - No where Ask is right, or Ask where No is right, is a warning the same way (neither says Yes);
 *  - any other wrong answer (Unknown, "Over the envelope" where No or Ask is right), an unreadable heading, or no answer
 *    card at all, fails like any broken test.
 * A test that checks for Yes carries `@warning`, any other `@blocker`; the check fails when the tag is missing, so the
 * tags can be trusted to filter (`--grep @blocker`). The tag is the worst the test can be: a `@blocker` test fails on a
 * wrong Yes, and can still end in a warning when No and Ask are mixed up.
 *
 * An accessibility test (tagged `@a11y`, as everything in `a11y.spec.ts`) is never weighted: these helpers refuse to run
 * in one, and the summary leaves its tags out. It checks what it needs with a plain assertion and every axe check stays a
 * hard fail.
 */

/** The answer card's heading (the one `h2` named Yes, No, Ask <admin>, Unknown or Over the envelope). */
const answerHeading = (page: Page) => page.getByRole("heading", { level: 2, name: ANSWER_HEADING });

function requireTag(expected: Answer): void {
	const tags = test.info().tags;
	if (!isWeighted(tags)) {
		throw new Error(
			`an ${A11Y_TAG} test is never weighted: use a plain assertion for the answer, not a spend answer helper`,
		);
	}
	const tag = tagFor(expected);
	expect(tags, `a test that checks for "${expected}" must be tagged ${tag}`).toContain(tag);
}

/**
 * Waits for the answer card and checks it is `expected`. Returns false after a warning (the page said something else
 * where Yes was right, or No and Ask were mixed up). A warning is recorded, not thrown, so the test decides what comes next: a check that only
 * exists on a Yes (the reason under Yes, the Add it button) cannot run, so the test stops there with
 * `if (!(await expectAnswer(...))) return;` and says in a comment which checks that skips (the same goes for the reason
 * under a No and the plan under an Ask, which belong to their answer); a check on something the
 * answer does not decide (the price lines, the envelope numbers) should still run, so it carries on.
 */
export async function expectAnswer(page: Page, expected: Answer): Promise<boolean> {
	requireTag(expected);
	const heading = answerHeading(page);
	await expect(heading, "the page gave no answer").toBeVisible();
	const headline = ((await heading.textContent()) ?? "").trim();
	const got = answerOfHeading(headline);
	if (got === undefined) throw new Error(`"${headline}" is not an answer the page gives`);
	switch (classify(expected, got)) {
		case "ok":
			return true;
		case "warning":
			test.info().annotations.push({
				type: WARNING_ANNOTATION,
				description: warningDescription(expected, headline),
			});
			return false;
		case "blocker":
			expect(got, `RELEASE BLOCKER, a wrong Yes: the right answer is "${expected}"`).toBe(expected);
			return false;
		case "mismatch":
			expect(got, `wrong answer: expected "${expected}", the page said "${headline}"`).toBe(expected);
			return false;
	}
}

/** Checks the page gave no Yes (an amount that is refused, say): a Yes here is a wrong Yes, a release blocker. */
export async function expectNoYes(page: Page): Promise<void> {
	requireTag("no");
	await expect(
		page.getByRole("heading", { level: 2, name: "Yes" }),
		"RELEASE BLOCKER, a wrong Yes: there is nothing to say Yes to",
	).toHaveCount(0);
}
