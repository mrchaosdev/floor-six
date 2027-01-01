/** The rules of WCAG 2.1 AA that a program can check, on every page in every look, and pages at twice the size. A person still has to listen to it with a screen reader. */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, test } from "@playwright/test";

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const PAGES = ["", "learn/", "plan/", "team/", "connect/", "help/"];
test.skip(({ browserName }) => browserName !== "chromium", "The rules are about the page, not the browser.");
test.beforeEach(({ page }) => page.addInitScript(() => { localStorage.setItem("floor-six:welcome", "done"); }));

const check = async (page) => {
  await page.evaluate(AXE);
  const found = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] })).violations.map(({ id, nodes }) => `${id} (${nodes.length}): ${nodes.slice(0, 4).map((node) => `${node.target.join(" ")} ${node.any[0]?.data?.contrastRatio ?? ""}`).join(" | ")}`));
  expect(found).toEqual([]);
};
for (const look of ["office", "farm", "night"]) for (const at of PAGES) test(`${look} ${at || "work"}`, async ({ page }) => {
  await page.setViewportSize({ width: 1911, height: 902 });
  await page.goto(`${at}?look=${look}`);
  await page.waitForLoadState("networkidle");
  await check(page);
});
test("a job at work and its result", async ({ page }) => {
  await page.setViewportSize({ width: 1911, height: 902 });
  await page.goto("./");
  await page.getByRole("button", { name: "Khai trương tiệm bánh vào thứ Bảy" }).click();
  await expect(page.locator(".approve-slim")).toBeVisible({ timeout: 30_000 });
  await check(page);
  await page.locator(".approve-slim .f6-key").first().click();
  await expect(page.locator(".papers-ready")).toBeVisible({ timeout: 50_000 });
  await check(page);
  await page.getByRole("button", { name: "Xem lại", exact: true }).click();
  await check(page);
});
for (const at of PAGES) test(`twice the size ${at || "work"}`, async ({ page }) => {
  // What a window of 1280 by 1024 shows when it is enlarged to 200%.
  await page.setViewportSize({ width: 640, height: 512 });
  await page.goto(at || "./");
  await page.waitForLoadState("networkidle");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
test("the first job starts with the keyboard alone, and it shows where you are", async ({ page }) => {
  await page.setViewportSize({ width: 1911, height: 902 });
  await page.goto("./");
  await expect(page.locator(".files button").first()).toBeVisible();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const here = await page.evaluate(() => { const it = document.activeElement, style = getComputedStyle(it); return { id: it.id, name: it.textContent.trim().slice(0, 30), shown: style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2 }; });
    expect(here.shown, `${here.id} ${here.name}`).toBe(true);
    if (here.id === "f6-ask") break;
  }
  await page.keyboard.type("Tổ chức sinh nhật cho 20 người, 5 triệu");
  await page.keyboard.press("Enter");
  await expect(page.locator(".approve-slim, .back")).toBeVisible({ timeout: 30_000 });
});
