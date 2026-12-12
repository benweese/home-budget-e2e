import assert from "node:assert/strict";
import { test } from "node:test";
import {
	answerOfHeading,
	classify,
	escapeData,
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
	assert.equal(classify("yes", "yes"), "ok");
	assert.equal(classify("ask", "ask"), "ok");
});

test("a wrong answer that is not a Yes either way still fails", () => {
	assert.equal(classify("ask", "no"), "mismatch");
	assert.equal(classify("no", "ask"), "mismatch");
	assert.equal(classify("no", "unknown"), "mismatch");
});

test("a test that expects Yes carries the warning tag, any other the blocker tag", () => {
	assert.equal(tagFor("yes"), "@warning");
	assert.equal(tagFor("no"), "@blocker");
	assert.equal(tagFor("ask"), "@blocker");
});

test("the description says what was expected and what the page said", () => {
	assert.equal(warningDescription("yes", "Ask Gomez"), 'expected Yes, got "Ask Gomez"');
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
	assert.equal(summary.warnings.total, 2);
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
