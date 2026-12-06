/**
 * How the page writes money, in one place. home-budget's money rule draws money out with a real minus sign (U+2212) and
 * money in with no sign; before it, out was "-$" and in was "+$". `playwright.config.ts` decides which app this is
 * (E2E_MONEY_RULE, "1" for the rule) so the same spec passes against both. Delete the old branch once the rule is on
 * home-budget's main.
 */
const rule = process.env.E2E_MONEY_RULE !== "0";

/** What money out wears in front of the dollar sign. */
export const MINUS = rule ? "−" : "-";

/** Money out as the page writes it: `out("32.10")` is the minus sign and "$32.10" (a hyphen on the old page). */
export function out(amount: string): string {
	return `${MINUS}$${amount}`;
}

/** Money in as the page writes it: `income("40.00")` is "$40.00" ("+$40.00" on the old page). */
export function income(amount: string): string {
	return rule ? `$${amount}` : `+$${amount}`;
}

/**
 * A figure the page draws as a balance or total (not a transaction): the drawn minus is hidden from a screen reader and
 * the word "minus" is written for it, so the page's text reads "−minus $12.40". `suffix` is what follows ("" or " left").
 * A regular expression, so it finds the amount with or without that word. Only on the app with the money rule.
 */
export function outWithWord(amount: string, suffix = ""): RegExp {
	// The arguments are fixed text from the tests, never user input.
	// eslint-disable-next-line security/detect-non-literal-regexp
	return new RegExp(`\\u2212(?:minus )?\\$${escape(amount)}${escape(suffix)}`);
}

/**
 * The ledger day's "In $0.00 · Out $51.60" line as a regular expression: with the money rule the total out wears the
 * minus (and the word "minus" beside it); before it the total had no sign.
 */
export function inOutTotals(inAmount: string, outAmount: string): RegExp {
	const sign = rule ? "\\u2212(?:minus )?" : "";
	// The arguments are fixed text from the tests, never user input.
	// eslint-disable-next-line security/detect-non-literal-regexp
	return new RegExp(`In \\$${escape(inAmount)} · Out ${sign}\\$${escape(outAmount)}`);
}

function escape(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** An amount with its sign taken off: a hyphen, a minus sign and a plus sign all leave "$32.10". */
export function unsigned(amount: string): string {
	return amount.replace(/^[-−+]/, "");
}
