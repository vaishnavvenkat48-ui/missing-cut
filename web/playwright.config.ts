import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  workers: 4,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  outputDir: "test-results",
  use: {
    baseURL: process.env.MC_BASE_URL ?? "http://127.0.0.1:8000",
    channel: "chrome",
    viewport: { width: 1366, height: 768 },
    actionTimeout: 10_000,
    // Chrome cancels a large download when the folder is too deep for Windows (test-results/ here passes 260 characters).
    launchOptions: { downloadsPath: join(tmpdir(), "mc-e2e-downloads") },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
