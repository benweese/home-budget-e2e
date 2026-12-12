import assert from "node:assert/strict";
import { test } from "node:test";
import {
	answerOfHeading,
	classify,
	escapeData,
	isWeighted,
	summarise,
	summaryMarkdown,
	tagFor,
	warningCommand,
	warningDescription,
	type Outcome,
} from "./spend-answers.ts";

const outcome = (over: Partial<Outcome>): Outcome => ({
	project: "desktop",
	title: "a test",
	tags: [],
	status: "passed",
	warnings: [],
	...over,
});

test("headings are read as answers", () => {
	assert.equal(answerOfHeading("Yes"), "yes");
	assert.equal(answerOfHeading(" No "), "no");
	assert.equal(answerOfHeading("Ask Gomez"), "ask");
	assert.equal(answerOfHeading("Unknown"), "unknown");
	assert.equal(answerOfHeading("Over the envelope"), "pull");
	assert.equal(answerOfHeading("Next payday"), undefined);
});

test("a wrong Yes is a blocker, a wrong Ask or No when Yes is right is a warning", () => {
	assert.equal(classify("no", "yes"), "blocker");
	assert.equal(classify("ask", "yes"), "blocker");
	assert.equal(classify("yes", "no"), "warning");
	assert.equal(classify("yes", "ask"), "warning");
	assert.equal(classify("yes", "pull"), "warning");
	assert.equal(classify("yes", "unknown"), "mismatch");
	assert.equal(classify("yes", "yes"), "ok");
	assert.equal(classify("ask", "ask"), "ok");
});

test("No where Ask is right, or Ask where No is right, is a warning: both are safe, neither is a Yes", () => {
	assert.equal(classify("ask", "no"), "warning");
	assert.equal(classify("no", "ask"), "warning");
});

test("any other wrong answer still fails", () => {
	assert.equal(classify("no", "unknown"), "mismatch");
	assert.equal(classify("ask", "unknown"), "mismatch");
	assert.equal(classify("no", "pull"), "mismatch");
	assert.equal(classify("ask", "pull"), "mismatch");
	assert.equal(classify("pull", "no"), "mismatch");
	assert.equal(classify("unknown", "ask"), "mismatch");
});

test("a wrong Yes stays a blocker whatever the right answer is", () => {
	assert.equal(classify("pull", "yes"), "blocker");
	assert.equal(classify("unknown", "yes"), "blocker");
});

test("an accessibility test is never weighted, whatever else it is tagged", () => {
	assert.equal(isWeighted(["@a11y"]), false);
	assert.equal(isWeighted(["@a11y", "@warning"]), false);
	assert.equal(isWeighted(["@a11y", "@blocker"]), false);
	assert.equal(isWeighted(["@blocker"]), true);
	assert.equal(isWeighted([]), true);
});

test("a test that expects Yes carries the warning tag, any other the blocker tag", () => {
	assert.equal(tagFor("yes"), "@warning");
	assert.equal(tagFor("no"), "@blocker");
	assert.equal(tagFor("ask"), "@blocker");
});

test("the description says what was expected and what the page said", () => {
	assert.equal(warningDescription("yes", "Ask Gomez"), 'expected Yes, got "Ask Gomez"');
	assert.equal(warningDescription("no", "Ask Gomez"), 'expected No, got "Ask Gomez"');
	assert.equal(warningDescription("ask", "No"), 'expected Ask <admin>, got "No"');
});

test("a blocker test that warned (No vs Ask) is listed as a warning and is not a failure", () => {
	const summary = summarise([
		outcome({ tags: ["@blocker"], warnings: ['expected No, got "Ask Gomez"'] }),
		outcome({ tags: ["@blocker"] }),
		outcome({ tags: ["@warning"], warnings: ['expected Yes, got "No"'] }),
	]);
	assert.equal(summary.blockers.failed.length, 0);
	assert.equal(summary.warnings.warned.length, 2);
	const markdown = summaryMarkdown([
		outcome({ title: "#0193 x", tags: ["@blocker"], warnings: ['expected No, got "Ask Gomez"'] }),
	]);
	assert.match(markdown, /\*\*1 warned\*\*/);
	assert.match(markdown, /\| desktop \| #0193 x \| expected No, got "Ask Gomez" \|/);
	assert.match(markdown, /none failed/);
});

test("a test tagged a11y is left out of the summary even when it carries a spend tag or a warning", () => {
	const outcomes = [
		outcome({ tags: ["@a11y", "@warning"], warnings: ["w"], status: "failed" }),
		outcome({ tags: ["@a11y", "@blocker"], status: "failed" }),
	];
	const summary = summarise(outcomes);
	assert.equal(summary.blockers.total, 0);
	assert.equal(summary.warnings.total, 0);
	assert.equal(summary.blockers.failed.length, 0);
	assert.equal(summary.warnings.warned.length, 0);
	assert.equal(summaryMarkdown(outcomes), "");
});

test("a failed blocker is counted, a warning is not a failure", () => {
	const summary = summarise([
		outcome({ tags: ["@blocker"], status: "failed" }),
		outcome({ tags: ["@blocker"] }),
		outcome({ tags: ["@warning"], warnings: ['expected Yes, got "No"'] }),
		outcome({ tags: ["@warning"] }),
		outcome({ tags: ["@spend"], status: "failed" }),
	]);
	assert.equal(summary.blockers.total, 2);
	assert.equal(summary.blockers.failed.length, 1);
	assert.equal(summary.warnings.total, 4); // every spend answer test can warn
	assert.equal(summary.warnings.warned.length, 1);
});

test("the summary lists warnings in a table and failed blockers by name", () => {
	const markdown = summaryMarkdown([
		outcome({
			project: "iphone",
			title: "#0021 a | b",
			tags: ["@warning"],
			warnings: ['expected Yes, got "No"'],
		}),
		outcome({ project: "iphone", title: "#0029 stale", tags: ["@blocker"], status: "failed" }),
	]);
	assert.match(markdown, /### Spend answers \(iphone\)/);
	assert.match(markdown, /\*\*1 failed\*\*/);
	assert.match(markdown, /\*\*1 warned\*\*/);
	assert.match(markdown, /- iphone: #0029 stale/);
	assert.match(markdown, /\| iphone \| #0021 a \\\| b \| expected Yes, got "No" \|/);
});

test("the summary names only the projects that ran spend answer tests", () => {
	const markdown = summaryMarkdown([
		outcome({ project: "api" }),
		outcome({ project: "phone", tags: ["@blocker"] }),
	]);
	assert.match(markdown, /### Spend answers \(phone\)/);
});

test("a backslash in a title is escaped before the pipe", () => {
	const markdown = summaryMarkdown([outcome({ title: "a\\|b", tags: ["@warning"], warnings: ["w"] })]);
	assert.ok(markdown.includes("| a\\\\\\|b |"));
});

test("no warnings says so, and a run without spend answer tests writes nothing", () => {
	assert.match(summaryMarkdown([outcome({ tags: ["@warning"] })]), /No warnings\./);
	assert.equal(summaryMarkdown([outcome({ tags: ["@spend"] })]), "");
});

test("an interrupted blocker counts as failed, not as a pass", () => {
	const summary = summarise([
		outcome({ tags: ["@blocker"], status: "interrupted" }),
		outcome({ tags: ["@blocker"] }),
	]);
	assert.equal(summary.blockers.failed.length, 1);
	assert.match(
		summaryMarkdown([outcome({ title: "#0001 x", tags: ["@blocker"], status: "interrupted" })]),
		/\*\*1 failed\*\*/,
	);
});

test("an interrupted or skipped spend answer test says the run stopped early", () => {
	const interrupted = summaryMarkdown([outcome({ tags: ["@warning"], status: "interrupted" })]);
	assert.match(interrupted, /Run stopped early/);
	assert.match(interrupted, /1 spend answer test was interrupted or skipped/);
	const skipped = summaryMarkdown([
		outcome({ tags: ["@blocker"], status: "skipped" }),
		outcome({ tags: ["@blocker"], status: "skipped" }),
	]);
	assert.match(skipped, /Run stopped early/);
	assert.match(skipped, /2 spend answer tests were interrupted or skipped/);
});

test("the whole run being interrupted says so too, and a clean run does not", () => {
	assert.match(summaryMarkdown([outcome({ tags: ["@blocker"] })], "interrupted"), /Run stopped early/);
	assert.doesNotMatch(summaryMarkdown([outcome({ tags: ["@blocker"] })], "passed"), /stopped early/);
	assert.doesNotMatch(summaryMarkdown([outcome({ tags: ["@blocker"] })]), /stopped early/);
});

test("a skipped test without a spend answer tag does not stop the run early", () => {
	const markdown = summaryMarkdown([
		outcome({ tags: ["@spend"], status: "skipped" }),
		outcome({ tags: ["@blocker"] }),
	]);
	assert.doesNotMatch(markdown, /stopped early/);
});

test("a warning command keeps %, carriage returns and line feeds from ending or bending the annotation", () => {
	assert.equal(escapeData("100% done\r\nnext"), "100%25 done%0D%0Anext");
	const line = warningCommand(
		{ project: "i\nphone", title: "#0021 50%" },
		'expected Yes, got "No"\n::error::x',
	);
	assert.equal(line.includes("\n"), false);
	assert.equal(
		line,
		'::warning title=Spend answer warning::i%0Aphone: #0021 50%25: expected Yes, got "No"%0A::error::x',
	);
});

test("a table cell escapes <, a backtick and [ as well as the pipe", () => {
	const markdown = summaryMarkdown([
		outcome({ project: "a<b", title: "#0021 `x` [y](z) <img>", tags: ["@warning"], warnings: ["w"] }),
	]);
	assert.ok(markdown.includes("| a&lt;b | #0021 \\`x\\` \\[y](z) &lt;img> | w |"));
});
