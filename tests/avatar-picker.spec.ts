import { expect, test } from "@playwright/test";
import { avatarSection, nameCardAvatar, tinyPng } from "./support/avatar";
import { openAs } from "./support/people";

/**
 * home-budget's avatar picker on the Account page: a colour from a fixed palette and an icon (or the initials), or the person's
 * own picture, which the page crops and shrinks in the browser. Tagged `@avatar-picker`: playwright.config.ts leaves them out
 * against an app without it (AVATAR_PICKER=1 runs them). The demo keeps what is saved only until the page loads again, so each
 * test saves and looks inside one page load. Locators go by role and label; `data-avatar` (the icon's key, or `picture`) is the
 * one attribute read, since the badge is decoration and has no name of its own.
 */
const COLOURS = ["Violet", "Teal", "Pink", "Blue", "Sand", "Orange", "Green", "Silver"] as const;
const ICONS = [
	"Diamond",
	"Crescent moon",
	"Leaf",
	"Waves",
	"Sparkle",
	"Hills",
	"Bobcat",
	"Owl",
	"Fish",
	"Bird",
	"Paw print",
	"Heart",
	"Star",
	"Initials",
] as const;

test.describe("the avatar picker", { tag: ["@avatar-picker", "@login"] }, () => {
	test("#0720 the Account page has a Colour group and an Icon group of native radios, each with its written name", async ({
		page,
	}) => {
		await openAs(page, "member", "/account");
		const section = avatarSection(page);
		await expect(section).toBeVisible();
		const colour = section.getByRole("group", { name: "Colour", exact: true });
		const icon = section.getByRole("group", { name: "Icon", exact: true });
		await expect(colour.getByRole("radio")).toHaveCount(COLOURS.length);
		await expect(icon.getByRole("radio")).toHaveCount(ICONS.length);
		for (const name of COLOURS) await expect(colour.getByRole("radio", { name, exact: true })).toBeAttached();
		for (const name of ICONS) await expect(icon.getByRole("radio", { name, exact: true })).toBeAttached();
		// Exactly one of each is chosen, and the file field has a visible label.
		await expect(colour.getByRole("radio", { checked: true })).toHaveCount(1);
		await expect(icon.getByRole("radio", { checked: true })).toHaveCount(1);
		await expect(section.getByLabel("Or upload your own picture")).toBeVisible();
	});

	test("#0721 every choice is a 44px target and is never colour alone: the written name is beside a badge that carries the icon", async ({
		page,
	}) => {
		await openAs(page, "member", "/account");
		const choices = avatarSection(page)
			.locator("label")
			.filter({ has: page.getByRole("radio") });
		await expect(choices).toHaveCount(COLOURS.length + ICONS.length);
		for (let index = 0; index < COLOURS.length + ICONS.length; index += 1) {
			const choice = choices.nth(index);
			const box = await choice.boundingBox();
			expect(box?.height ?? 0).toBeGreaterThanOrEqual(43.5);
			await expect(choice).toHaveText(/\S/);
			// Each badge holds a drawn icon or the initials, so a colour is never the only difference.
			await expect(choice.locator("[data-avatar]")).toHaveCount(1);
		}
	});

	test("#0722 pick a colour and an icon, Save: the status says so and the name card shows the new avatar", async ({
		page,
	}) => {
		await openAs(page, "member", "/account");
		const section = avatarSection(page);
		await section.getByRole("radio", { name: "Bobcat", exact: true }).check();
		await section.getByRole("radio", { name: "Green", exact: true }).check();
		// The preview follows the pick before anything is saved.
		await expect(
			section.getByText("How it looks").locator("..").locator('[data-avatar="bobcat"]'),
		).toBeVisible();
		await expect(nameCardAvatar(page)).not.toHaveAttribute("data-avatar", "bobcat");
		await section.getByRole("button", { name: "Save avatar" }).click();
		await expect(section.getByRole("status")).toContainText("Saved. Your avatar is updated.");
		await expect(nameCardAvatar(page)).toHaveAttribute("data-avatar", "bobcat");
		await expect(section.getByRole("radio", { name: "Green", exact: true })).toBeChecked();
	});

	test("#0723 Cancel shows only after a change and puts the choices back", async ({ page }) => {
		await openAs(page, "member", "/account");
		const section = avatarSection(page);
		await expect(section.getByRole("button", { name: "Cancel" })).toHaveCount(0);
		const before = await section
			.getByRole("group", { name: "Icon" })
			.getByRole("radio", { checked: true })
			.getAttribute("value");
		await section.getByRole("radio", { name: "Owl", exact: true }).check();
		await section.getByRole("button", { name: "Cancel" }).click();
		await expect(section.getByRole("radio", { name: "Owl", exact: true })).not.toBeChecked();
		await expect(
			section.getByRole("group", { name: "Icon" }).getByRole("radio", { checked: true }),
		).toHaveAttribute("value", before ?? "");
		await expect(section.getByRole("button", { name: "Cancel" })).toHaveCount(0);
	});

	test("#0724 upload a tiny picture, Save, then Remove picture goes back to the colour and icon", async ({
		page,
	}) => {
		await openAs(page, "member", "/account");
		const section = avatarSection(page);
		await section.getByLabel("Or upload your own picture").setInputFiles({
			name: "me.png",
			mimeType: "image/png",
			buffer: tinyPng(),
		});
		await expect(section.getByRole("status")).toContainText("Your picture is ready");
		// The preview is a round picture the page made itself (a data address), not the file.
		const preview = section.locator('img[data-avatar="picture"]');
		await expect(preview).toBeVisible();
		await expect(preview).toHaveAttribute("src", /^data:image\/jpeg;base64,/);
		await expect(preview).toHaveAttribute("alt", "");
		await section.getByRole("button", { name: "Save avatar" }).click();
		await expect(section.getByRole("status")).toContainText("Saved. Your picture is your avatar.");
		await expect(nameCardAvatar(page)).toHaveAttribute("data-avatar", "picture");
		await section.getByRole("button", { name: "Remove picture" }).click();
		await expect(section.getByRole("status")).toContainText("Your picture will be removed when you save.");
		await section.getByRole("button", { name: "Save avatar" }).click();
		await expect(section.getByRole("status")).toContainText("Your picture is gone");
		await expect(nameCardAvatar(page)).not.toHaveAttribute("data-avatar", "picture");
		await expect(section.getByRole("button", { name: "Remove picture" })).toHaveCount(0);
	});

	test("#0725 a file that isn't a JPEG, PNG or WebP is refused in words and nothing changes", async ({
		page,
	}) => {
		await openAs(page, "member", "/account");
		const section = avatarSection(page);
		const upload = section.getByLabel("Or upload your own picture");
		await upload.setInputFiles({ name: "me.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
		await expect(section.getByText("Use a JPEG, PNG or WebP picture.")).toBeVisible();
		await expect(upload).toHaveAttribute("aria-invalid", "true");
		await expect(section.locator('img[data-avatar="picture"]')).toHaveCount(0);
		// A file that says it is a PNG and isn't can't be read.
		await upload.setInputFiles({
			name: "me.png",
			mimeType: "image/png",
			buffer: Buffer.from("not a picture"),
		});
		await expect(section.getByText("The app couldn't read that picture. Pick another one.")).toBeVisible();
		await expect(section.getByRole("button", { name: "Cancel" })).toHaveCount(0);
	});

	test(
		"#0726 forced colours: the colour goes, the icon and a ring stay",
		{ tag: "@desktop-only" },
		async ({ page }) => {
			await page.emulateMedia({ forcedColors: "active" });
			await openAs(page, "member", "/account");
			const section = avatarSection(page);
			await section.getByRole("radio", { name: "Owl", exact: true }).check();
			const badge = section.getByText("How it looks").locator("..").locator('[data-avatar="owl"]');
			await expect(badge).toBeVisible();
			const box = await badge.boundingBox();
			expect(box?.width ?? 0).toBeGreaterThan(20);
			// The badge's own shapes are still drawn (an icon, not a bare disc).
			expect(await badge.locator("path, circle, ellipse").count()).toBeGreaterThan(1);
		},
	);
});
