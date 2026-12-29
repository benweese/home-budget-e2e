import { expect, type Locator, type Page } from "@playwright/test";

/** The Ask Bob box that sits at the top of the Dashboard, Spend, Ledger and Envelopes pages. */
export function bobDock(page: Page): Locator {
	return page.getByRole("region", { name: "Ask Bob" });
}

/** Opens the box's "Suggested questions" fold, shut until asked for, and presses one. Returns Bob's answer. */
export async function askSuggested(page: Page, question: string): Promise<Locator> {
	const dock = bobDock(page);
	await dock.locator("summary", { hasText: "Suggested questions" }).click();
	await dock.getByRole("button", { name: question, exact: true }).click();
	return dock.getByRole("status");
}

/**
 * Types a question into the docked Ask Bob box and presses Ask. Returns Bob's answer (the turn that appears under the box), so a
 * test reads only what he said. The demo answers from the app's own numbers with no AI, so there is nothing to wait for but the text.
 */
export async function askBob(page: Page, question: string): Promise<Locator> {
	const dock = bobDock(page);
	await dock.getByLabel("Ask Bob").fill(question);
	await dock.getByRole("button", { name: "Ask", exact: true }).click();
	const answer = dock.getByRole("status");
	await expect(answer.getByText(question, { exact: true })).toBeVisible();
	return answer;
}
