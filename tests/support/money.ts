/**
 * How the page writes money, in one place: money out has a real minus sign (U+2212, not a hyphen) and money in has no
 * sign. Specs build their expected text here so that rule is written once.
 */
const MINUS = "−";

/** Money out as the page writes it: `out("32.10")` is the minus sign and "$32.10". */
export function out(amount: string): string {
	return `${MINUS}$${amount}`;
}

/** Money in as the page writes it: `income("40.00")` is "$40.00". */
export function income(amount: string): string {
	return `$${amount}`;
}

/**
 * A figure the page draws as a balance or total (not a transaction): the drawn minus is hidden from a screen reader and
 * the word "minus" is written for it, so the page's text reads "−minus $12.40". `suffix` is what follows ("" or " left").
 * A regular expression, so it finds the amount with or without that word.
 */
export function outWithWord(amount: string, suffix = ""): RegExp {
	// The arguments are fixed text from the tests, never user input.
	// eslint-disable-next-line security/detect-non-literal-regexp
	return new RegExp(`\\u2212(?:minus )?\\$${escape(amount)}${escape(suffix)}`);
}

/** The ledger day's "In $0.00 · Out −$51.60" line, with or without the word "minus" beside the sign. */
export function inOutTotals(inAmount: string, outAmount: string): RegExp {
	// The arguments are fixed text from the tests, never user input.
	// eslint-disable-next-line security/detect-non-literal-regexp
	return new RegExp(`In \\$${escape(inAmount)} · Out \\u2212(?:minus )?\\$${escape(outAmount)}`);
}

function escape(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** An amount with its sign taken off: a hyphen, a minus sign and a plus sign all leave "$32.10". */
export function unsigned(amount: string): string {
	return amount.replace(/^[-−+]/, "");
}
