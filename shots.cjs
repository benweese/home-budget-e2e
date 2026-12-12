// Throwaway screenshot script (not committed): node shots.cjs <baseURL> <outDir>
const { chromium } = require("playwright");
const [base, out] = process.argv.slice(2);
const heights = {};
async function ctx(browser, w, h, dsf = 1) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, colorScheme: "dark" });
  return c;
}
async function open(browser, w, h, dsf = 1) {
  const c = await ctx(browser, w, h, dsf);
  const page = await c.newPage();
  await page.goto(`${base}/dashboard?as=admin`);
  await page.getByRole("heading", { level: 2, name: "At a glance" }).waitFor({ state: "attached" });
  await page.waitForTimeout(600);
  return page;
}
async function addTrend(page, wide) {
  await page.getByRole("button", { name: "Edit dashboard" }).click();
  await page.getByRole("button", { name: "Add Last few months" }).click();
  await page.getByText("Added Last few months.").first().waitFor();
  return;
}
(async () => {
  const browser = await chromium.launch();
  const full = async (page, name) => page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
  // Page at each width.
  for (const [name, w, h, dsf] of [
    ["phone-402", 402, 874, 2], ["phone-320", 320, 640, 2],
    ["desktop-1440-five-columns", 1440, 900, 1], ["desktop-1920-five-columns", 1920, 1000, 1],
    ["desktop-1280-three-columns", 1280, 800, 1], ["desktop-960-three-columns", 960, 800, 1],
    ["zoom-200pct-of-1440-window-css-720", 720, 450, 2], ["zoom-300pct-of-1440-window-css-480", 480, 300, 3],
  ]) {
    const page = await open(browser, w, h, dsf);
    await full(page, name);
    const cols = await page.locator(".dash-grid-widgets").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
    const wider = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    console.log(name, "columns", cols, "sideways overflow px", wider);
    await page.context().close();
  }
  // Edit mode with Hide on each card, then after a Hide, then Hidden cards.
  for (const [name, w, h, dsf] of [["desktop-1440", 1440, 900, 1], ["phone-402", 402, 874, 2]]) {
    const page = await open(browser, w, h, dsf);
    await page.getByRole("button", { name: "Edit dashboard" }).click();
    await page.getByRole("button", { name: "Hide Savings" }).waitFor();
    await page.waitForTimeout(400);
    await full(page, `edit-${name}-hide-on-each-card`);
    await page.getByRole("button", { name: "Hide Savings" }).click();
    await page.getByText("Savings hidden. Add it back from Hidden cards.").first().waitFor();
    await page.waitForTimeout(300);
    await full(page, `edit-${name}-after-hide-undo-and-hidden-cards`);
    await page.context().close();
  }
  // Last few months: before (6 months, what it showed) and after (3 months, phone default).
  for (const [name, w, h, dsf] of [["phone-402", 402, 874, 2], ["desktop-1440", 1440, 900, 1]]) {
    const page = await open(browser, w, h, dsf);
    await addTrend(page);
    const wide = w >= 900;
    if (wide) await page.getByRole("button", { name: /^Last few months, / }).click();
    await page.getByText("Settings, Last few months").click();
    const card = page.locator(".dash-w", { has: page.locator(".dash-insight--insights-trend") }).first();
    const pick = async (label, file) => {
      await page.getByLabel("Months Last few months shows").selectOption({ label });
      await page.waitForTimeout(500);
      await page.getByRole("button", { name: "Done editing" }).click();
      await page.waitForTimeout(500);
      await card.scrollIntoViewIfNeeded();
      const box = await card.boundingBox();
      heights[`${name} ${label}`] = Math.round(box.height);
      await card.screenshot({ path: `${out}/${file}.png` });
      await page.getByRole("button", { name: "Edit dashboard" }).click();
      if (wide) await page.getByRole("button", { name: /^Last few months, / }).click();
      if (!(await page.getByLabel("Months Last few months shows").isVisible())) await page.getByText("Settings, Last few months").click();
    };
    await pick("Last 6 months", `months-${name}-before-six-months`);
    await pick("Last 3 months", `months-${name}-after-three-months`);
    await pick("Last 12 months", `months-${name}-twelve-months`);
    await page.context().close();
  }
  console.log(JSON.stringify(heights, null, 1));
  await browser.close();
})();
