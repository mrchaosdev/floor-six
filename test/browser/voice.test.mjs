import { expect, test as base } from "@playwright/test";

const test = base.extend({ page: async ({ page }, use) => { await page.addInitScript(() => localStorage.setItem("floor-six:welcome", "done")); await use(page); } });

/** A browser that hears what the test says. Nobody needs a microphone or the internet for that. */
const ears = () => {
  globalThis.SpeechRecognition = globalThis.webkitSpeechRecognition = class {
    constructor() { globalThis.heard = this; }
    start() { this.going = true; }
    stop() { this.going = false; this.onend?.(); }
    abort() { this.going = false; }
  };
  globalThis.hear = (...words) => globalThis.heard.onresult?.({ results: words.map((transcript) => Object.assign([{ transcript }], { isFinal: true })) });
};

test("what you say goes behind what you typed, and is sent only by you", async ({ page }) => {
  await page.addInitScript(ears);
  await page.goto("./?lang=vi");
  const box = page.locator("#f6-ask");
  await box.fill("Viết email");
  const mic = page.getByRole("button", { name: "Nói thay vì gõ" });
  await mic.click();
  await expect(page.locator(".mic [role=status]")).toContainText("Đang nghe");
  expect(await page.evaluate(() => globalThis.heard.lang)).toBe("vi-VN");
  await page.evaluate(() => globalThis.hear("từ chối", "một khách hàng"));
  await expect(box).toHaveValue("Viết email từ chối một khách hàng");
  await expect(page.locator(".mic [role=status]")).toBeEmpty();
  await page.getByRole("button", { name: "Thôi nghe" }).click();
  await expect(mic).toBeVisible();
  // Typing ends it, so the two never write over each other.
  await mic.click();
  await box.fill("Khác hẳn");
  await expect(mic).toBeVisible();
  expect(await page.evaluate(() => globalThis.heard.going)).toBe(false);
  await mic.click();
  await page.evaluate(() => { globalThis.heard.onerror({ error: "not-allowed" }); globalThis.heard.onend(); });
  await expect(page.locator(".mic [role=status]")).toContainText("Micro đang bị chặn");
});

test("without ears there is no button for it", async ({ page }) => {
  await page.addInitScript(() => { delete globalThis.SpeechRecognition; delete globalThis.webkitSpeechRecognition; });
  await page.goto("./?lang=vi");
  await expect(page.locator("#f6-ask")).toBeVisible();
  await expect(page.locator(".mic")).toHaveCount(0);
});
