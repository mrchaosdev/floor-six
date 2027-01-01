/**
 * The ways people take through the page, in the browsers they use. Build the page first.
 *   npm run build && npx playwright install chromium firefox webkit && npm run test:browser
 */
import { defineConfig, devices } from "@playwright/test";

const PORT = 47810;
export default defineConfig({
  testDir: ".", testMatch: "*.test.mjs", outputDir: "../../test-results",
  fullyParallel: true, workers: process.env.CI ? 4 : 6, timeout: 90_000, expect: { timeout: 15_000 }, forbidOnly: Boolean(process.env.CI), retries: process.env.CI ? 1 : 0, reporter: "line",
  use: { baseURL: `http://localhost:${PORT}/`, locale: "vi-VN", trace: "retain-on-failure" },
  webServer: { command: `npx vite preview --port ${PORT} --strictPort`, url: `http://localhost:${PORT}/`, cwd: "../..", reuseExistingServer: false,
    // Nobody’s key is used by a test.
    env: { ANTHROPIC_API_KEY: "", OPENAI_API_KEY: "", GEMINI_API_KEY: "", GOOGLE_API_KEY: "", DEEPSEEK_API_KEY: "", ZAI_API_KEY: "" } },
  projects: ["Desktop Chrome", "Desktop Firefox", "Desktop Safari"].map((name) => ({ name, use: { ...devices[name], viewport: undefined, deviceScaleFactor: undefined } })),
});
