/** The same rules as in access.test.mjs for 3AM, on the recording that the page plays without a server. */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, test } from "@playwright/test";

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
test.skip(({ browserName }) => browserName !== "chromium", "The rules are about the page, not the browser.");
test.use({ viewport: { width: 1911, height: 902 } });

const check = async (page, where) => {
  await page.evaluate(AXE);
  const found = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] })).violations.map(({ id, nodes }) => `${id} (${nodes.length}): ${nodes.slice(0, 6).map((node) => `${node.target.join(" ")} ${node.any[0]?.data?.contrastRatio ?? ""}`).join(" | ")}`));
  expect.soft(found, where).toEqual([]);
};
const command = async (page, name) => { await page.keyboard.press("Control+k"); await page.keyboard.type(name); await page.keyboard.press("Enter"); };

test("3AM from the job to the papers", async ({ page }) => {
  await page.goto("./?dev=1");
  await expect(page.locator(".dev-brief")).toBeVisible();
  await check(page, "before the job");
  await page.locator(".dev-brief button[type=submit]").click();
  await expect(page.locator(".dev-you-approve, .dev-plan").first()).toBeVisible();
  await page.getByRole("button", { name: "Duyệt kế hoạch" }).first().click();
  await expect(page.locator(".dev-allow").first()).toBeVisible({ timeout: 60_000 });
  await check(page, "a question");
  // It may ask more than once before it is done.
  const ready = page.locator(".dev-you-ready"), yes = page.locator(".dev-allow-answers button:enabled").nth(1);
  while (!(await ready.isVisible())) { if (await yes.isVisible()) await yes.click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(300); }
  await check(page, "the result");
  for (const name of ["Giấy tờ của việc", "Cài đặt"]) { await command(page, name); await page.waitForTimeout(600); await check(page, name); }
});
