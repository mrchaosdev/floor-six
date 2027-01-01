import { expect, test as base } from "@playwright/test";

const SIZES = { phone: { width: 360, height: 780 }, tablet: { width: 820, height: 1180 }, desk: { width: 1911, height: 902 } };

/** A page in Vietnamese for somebody who was here before, so the guide of the first visit stays away. Anything that breaks fails the test. */
const test = base.extend({
  page: async ({ page }, use) => {
    const broken = [];
    page.on("pageerror", (error) => broken.push(String(error)));
    page.on("console", (line) => { if (line.type() === "error") broken.push(line.text()); });
    await page.addInitScript(() => { localStorage.setItem("floor-six:welcome", "done"); });
    await use(page);
    expect(broken).toEqual([]);
  },
});
/** Nothing sticks out at the side. */
const fits = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
/** Says yes to the split and waits for the result. */
async function finish(page) {
  await page.locator(".approve .f6-key:visible, .approve-slim .f6-key:visible").first().click();
  const hurry = page.getByRole("button", { name: /^Nhanh lên|^Cho nhanh/ });
  if (await hurry.count()) await hurry.first().click();
  await expect(page.locator(".papers-ready")).toBeVisible({ timeout: 70_000 });
}

for (const [size, viewport] of Object.entries(SIZES)) test.describe(size, () => {
  test.use({ viewport });

  test("a job from the question to the paper to take along", async ({ page }) => {
    await page.goto("./");
    await page.getByRole("button", { name: "Khai trương tiệm bánh vào thứ Bảy" }).click();
    await finish(page);
    await fits(page);
    await page.getByRole("button", { name: "Mang về dùng" }).first().click();
    const card = page.getByRole("dialog");
    await expect(card).toBeVisible();
    const [file] = await Promise.all([page.waitForEvent("download"), card.getByRole("button", { name: /^Tải.*Word/ }).click()]);
    expect(file.suggestedFilename()).toMatch(/\.docx$/);
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
  });

  test("a lesson answers at once, and is remembered", async ({ page }) => {
    await page.goto("learn/");
    const cases = page.locator("#mishap article");
    await expect(cases).toHaveCount(4);
    for (const one of await cases.all()) for (const way of await one.getByRole("button").all()) { await way.click(); }
    await expect(page.locator("#learned")).toContainText("1 trên 7");
    await page.reload();
    await expect(page.locator("#learned")).toContainText("1 trên 7");
    await fits(page);
  });

  test("a plan of your own runs, and its link shows the same plan", async ({ page, context }) => {
    await page.goto("plan/");
    await page.getByRole("button", { name: "Thuyết trình", exact: true }).click();
    const first = page.getByLabel("Tên phần 1");
    const name = "Bằng chứng mới";
    await (await first.count() ? first : page.locator(".plan-your-own input").nth(1)).fill(name);
    await fits(page);
    await page.locator(".plan-your-own-buttons button").first().click();
    await expect(page.locator(".approve:visible, .approve-slim:visible, .papers-ready").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(name).first()).toBeVisible();
    await page.reload();
    await page.goto("plan/");
    await expect(page.locator(".plan-your-own input").nth(1)).toHaveValue(name);
    expect(context.pages()).toHaveLength(1);
  });

  test("the page of a job opens by itself, and starts that job", async ({ page }) => {
    await page.goto("viec/");
    await page.locator("main a[href*='/viec/']").nth(3).click();
    await expect(page.locator(".job-page-sheet").first()).toBeVisible();
    await expect(page).toHaveTitle(/Floor Six/);
    await fits(page);
    await page.goBack();
    await expect(page).toHaveURL(/\/viec\/$/);
  });

  test("a file is read here, and a language and a look can be changed", async ({ page }) => {
    await page.goto("./");
    const files = page.locator(".files");
    await files.locator("input").setInputFiles([{ name: "gia.csv", mimeType: "text/csv", buffer: Buffer.from("Món,Giá\nPhở,45.000đ") }, { name: "hong.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7 no") }]);
    await expect(files).toContainText("hong.pdf: File bị hỏng");
    await files.locator("summary").click();
    await expect(files.locator("pre")).toContainText("Phở,45.000đ");
    await fits(page);
    await page.goto("connect/");
    await page.locator("#f6-tile-claude").click();
    await expect(page.locator(".key-way a").first()).toHaveAttribute("href", /^https:\/\/platform\.claude\.com/);
    await page.goto("help/?look=farm");
    await expect(page.locator("h1:visible").first()).toBeVisible();
    await fits(page);
  });
});

test.describe("only once", () => {
  test.use({ viewport: SIZES.desk });

  test("a plan is taken along as a prompt and as files for Claude Code", async ({ page, context, browserName }) => {
    // Only this one lets a test read what was copied.
    if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("plan/");
    await page.getByRole("button", { name: "Thuyết trình", exact: true }).click();
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Tải cho Claude Code" }).click()]);
    expect(file.suggestedFilename()).toMatch(/^[a-z0-9-]+-claude-code\.zip$/);
    await expect(page.locator(".plan-your-own-buttons [role=status]").filter({ hasText: /./ })).toContainText("gõ /");
    if (browserName !== "chromium") return;
    await page.getByRole("button", { name: "Chép thành prompt" }).click();
    await expect(page.locator(".plan-your-own-buttons [role=status]").filter({ hasText: /./ })).toContainText("Đã chép");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Yêu cầu: [\s\S]+CÁC PHẦN[\s\S]+KIỂM TRA PHẦN 1/);
  });

  test("everything that is kept can be deleted", async ({ page }) => {
    await page.goto("plan/");
    await page.getByRole("button", { name: "Thuyết trình", exact: true }).click();
    await page.goto("help/");
    const traces = page.locator("#traces");
    await traces.getByRole("button", { name: "Xóa hết trong trình duyệt này" }).click();
    await traces.getByRole("button", { name: "Giữ lại" }).click();
    expect(await page.evaluate(() => localStorage.getItem("floor-six:plan"))).not.toBeNull();
    await traces.getByRole("button", { name: "Xóa hết trong trình duyệt này" }).click();
    await traces.getByRole("button", { name: "Ừ, xóa hết" }).click();
    await expect.poll(() => page.evaluate(() => localStorage.getItem("floor-six:plan"))).toBeNull();
  });
});
