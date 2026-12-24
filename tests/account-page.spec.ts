import { expect, test } from "@playwright/test";
import {
	accountFootLink,
	accountPageLists,
	menuButton,
	menuPanel,
	openMenuPanel,
	switchPageNav,
	HUBS,
} from "./support/menu";
import { openAs } from "./support/people";

/**
 * home-budget's flat sidebar and Account page: one flat list of six pages (no groups, no Manage link), ONE plain link at the
 * sidebar's foot to the Account page, and the admin's editors, Settings, Help and Log out listed on the Account page. Tagged
 * `@account-page`: playwright.config.ts leaves them out against an app without `SidebarFoot.tsx` (ACCOUNT_PAGE=1 runs them).
 * Locators go by role and name: the only class names used are the ones the tests in home-budget's own suite also hold.
 */
// The Dashboard link may carry the count of open flags once the app has them ("Dashboard, 7 flags" for a screen reader, then the digits).
const SIX = [
	"Can I spend this?",
	// A fixed pattern over the link's own text, never input.
	// eslint-disable-next-line security/detect-unsafe-regex
	/^Dashboard(, \d.*)?$/,
	"The Lynx Ledger",
	"Envelopes",
	"Savings plans",
	"Ask Bob",
] as const;
// The What if page sits between Savings plans and Ask Bob once the app has it; the list holds with or without it.
const WITH_WHAT_IF = [...SIX.slice(0, 5), "What if", SIX[5]] as const;

const WITH_HUBS = [
	...SIX.slice(0, 4),
	// The count of what is due follows the hub's words once something is.
	// eslint-disable-next-line security/detect-unsafe-regex
	/^Bills and dates(, \d.*)?$/,
	"Goals",
	"Reports",
	"Ask Bob",
] as const;

const MANAGE = ["Reconcile", "Aliases", "Cards", "Tags", "Recurring", "Money movements"] as const;

test.describe("the flat sidebar and the Account page", { tag: ["@account-page", "@login"] }, () => {
	test("#0198 the sidebar is one flat list of pages in order, the same for both people, with no groups and no Manage link", async ({
		page,
	}) => {
		for (const who of ["admin", "member"] as const) {
			await openAs(page, who, "/spend");
			await openMenuPanel(page);
			const nav = switchPageNav(page);
			// The Bill calendar, Planned costs, Christmas, Reminders, Receipts, Debts, College and Taxes links sit among them, in an app without hubs, once the app has those
			// pages; they are checked in bill-calendar.spec.ts, planned-costs.spec.ts, christmas.spec.ts, reminders.spec.ts,
			// receipts.spec.ts, debts.spec.ts, college.spec.ts and taxes.spec.ts.
			const links = nav.getByRole("link").filter({
				hasNotText: /^(Bill calendar|Planned costs|Christmas|Receipts|Debts|College|Taxes)$|^Reminders/,
			});
			const flat = (await links.count()) === SIX.length + 1 ? WITH_WHAT_IF : SIX;
			// With the hubs the list is fixed: the pages that used to sit after Envelopes are inside Bills and dates, Goals and Reports.
			await expect(links).toHaveText([...(HUBS ? WITH_HUBS : flat)]);
			await expect(nav.getByRole("link", { name: "Can I spend this?", exact: true })).toHaveAttribute(
				"aria-current",
				"page",
			);
			// Nothing to fold: no group buttons, and no Manage (or Reconcile, Settings) link in the list.
			await expect(nav.locator("summary, details")).toHaveCount(0);
			for (const name of ["Manage", "Reconcile", "Aliases", "Settings"])
				await expect(nav.getByRole("link", { name, exact: true })).toHaveCount(0);
		}
	});

	test("#0199 the foot of the sidebar is one plain Account link; it opens the Account page and is marked there", async ({
		page,
	}) => {
		await openAs(page, "admin", "/spend");
		await openMenuPanel(page);
		const foot = accountFootLink(page);
		await expect(foot).toHaveAccessibleName(/^Gomez\s?Account and settings$/);
		await expect(foot).toHaveAttribute("href", /\/account/);
		await expect(foot).not.toHaveAttribute("aria-current", "page");
		// A plain link: nothing in the foot opens or closes.
		await expect(page.locator(".sidebar-foot").getByRole("button")).toHaveCount(0);
		await foot.click();
		await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
		await openMenuPanel(page);
		await expect(accountFootLink(page)).toHaveAttribute("aria-current", "page");
		// Opening the panel on a phone changes nothing about where we are.
		await expect(page).toHaveURL(/\/account/);
	});

	test("#0200 the admin's Account page lists the Manage editors, Settings and Help; each row opens its page", async ({
		page,
	}) => {
		await openAs(page, "admin", "/account");
		await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
		const manage = page.getByRole("main").getByRole("region", { name: "Manage", exact: true });
		await expect(manage).toBeVisible();
		// The Merchant cleanup row (its own spec, merchant-cleanup.spec.ts) comes after Aliases once the app has it, and the Household setup
		// row (its own spec) too; here they are set aside so the test holds with or without them.
		const rows = (await manage.getByRole("link").allTextContents()).filter(
			(name) => !["Merchant cleanup", "Household setup"].includes(name),
		);
		expect(rows).toEqual([...MANAGE]);
		const more = page.getByRole("main").getByRole("region", { name: "Settings and help", exact: true });
		// The Report a problem, Spending breakdown, Year in review and Monthly recap rows (everyone's, each its own spec), and the admin's
		// Retirement row (retirement.spec.ts), are left out of this list so the test holds with or without them.
		await expect(
			more.getByRole("link").filter({
				hasNotText: /Report a problem|Spending breakdown|Year in review|Monthly recap|Retirement/,
			}),
		).toHaveText(["Settings", "Help and emergency"]);
		await manage.getByRole("link", { name: "Aliases", exact: true }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Aliases" })).toBeVisible();
		// On an editor the foot link says "current section" and is not the current page.
		await openMenuPanel(page);
		await expect(accountFootLink(page)).toHaveAccessibleName(/current section$/);
		await expect(accountFootLink(page)).not.toHaveAttribute("aria-current", "page");
	});

	test("#0201 a Member's Account page has no Manage list and no Settings, only Help", async ({ page }) => {
		await openAs(page, "member", "/account");
		await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
		const main = page.getByRole("main");
		await expect(
			accountPageLists(page)
				.getByRole("link")
				.filter({ hasNotText: /Report a problem|Spending breakdown|Year in review|Monthly recap/ }),
		).toHaveText(["Help and emergency"]);
		await expect(main.getByRole("region", { name: "Manage", exact: true })).toHaveCount(0);
		for (const name of ["Settings", ...MANAGE, "Merchant cleanup"])
			await expect(main.getByRole("link", { name, exact: true })).toHaveCount(0);
	});

	test("#0202 the demo has no Log out row; the page points at the demo's own login button", async ({
		page,
	}) => {
		for (const who of ["admin", "member"] as const) {
			await openAs(page, who, "/account");
			await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
			await expect(page.getByRole("link", { name: "Log out" })).toHaveCount(0);
			await expect(page.getByText(/^This is the demo, so there is no login/)).toBeVisible();
		}
	});

	test("#0203 on a phone the Menu panel ends with the Account link, and picking it closes the panel", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 800 });
		await openAs(page, "member", "/spend");
		await expect(menuButton(page)).toBeVisible();
		await openMenuPanel(page);
		await expect(menuPanel(page).getByRole("link").last()).toHaveAccessibleName(/Account and settings$/);
		await accountFootLink(page).click();
		await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
		await expect(menuPanel(page)).toHaveCount(0);
	});
});
