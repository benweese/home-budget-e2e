import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import security from "eslint-plugin-security";
import playwright from "eslint-plugin-playwright";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
	{ ignores: ["node_modules/", "playwright-report/", "test-results/"] },
	js.configs.recommended,
	tseslint.configs.strictTypeChecked,
	// Security rules, alongside CodeQL.
	security.configs.recommended,
	{ languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } } },
	{ files: ["tests/**/*.ts"], ...playwright.configs["flat/recommended"] },
	{
		// Helpers in tests/support/menu.ts and answers.ts that end in an assertion count as one.
		files: ["tests/**/*.ts"],
		rules: {
			"playwright/expect-expect": [
				"warn",
				{ assertFunctionNames: ["expect", "expectMenu", "expectSignedInAs", "expectAnswer", "expectNoYes"] },
			],
		},
	},
	{
		// A warning ends a spend test early (`if (!(await expectAnswer(page, "yes"))) return;`, tests/support/answers.ts).
		files: ["tests/spend*.spec.ts"],
		rules: { "playwright/no-conditional-in-test": "off" },
	},
	{
		// node:test's `test()` returns a promise that node itself waits for.
		files: ["scripts/*.test.ts"],
		rules: { "@typescript-eslint/no-floating-promises": "off" },
	},
	{
		files: ["**/*.mjs"],
		extends: [tseslint.configs.disableTypeChecked],
		languageOptions: { globals: globals.node },
	},
	prettier,
);
