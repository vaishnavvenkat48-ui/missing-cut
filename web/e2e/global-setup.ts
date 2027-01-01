// Stops the run with one clear reason when the browser, engine, sample packs, test clips or UI are missing.
import { existsSync } from "node:fs";
import { chromium, request, type FullConfig } from "@playwright/test";
import { checkBrowser } from "./check-browser.mjs";
import { INPUTS, VALID } from "./helpers/env";

export default async function globalSetup(config: FullConfig) {
  await checkBrowser();
  const baseURL = config.projects[0]!.use.baseURL!;
  const api = await request.newContext({ baseURL });
  try {
    const health = await api.get("/api/health").catch(() => null);
    if (!health?.ok()) throw new Error(`The engine does not answer at ${baseURL}/api/health. Start it, or set MC_BASE_URL.`);
    for (const key of ["fest", "theatre"]) {
      const sample = await api.post("/api/samples", { data: { request_id: crypto.randomUUID(), key, mode: "reviewed" } });
      if (sample.status() !== 201) throw new Error(`The ${key} sample pack is missing: ${sample.status()} ${await sample.text()}`);
    }
  } finally {
    await api.dispose();
  }
  const missing = VALID.filter((file) => !existsSync(file));
  if (missing.length) throw new Error(`Test clips are missing from ${INPUTS}. Prepare them or set MC_TEST_INPUTS.`);
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    await page.goto(baseURL);
    await page.getByRole("button", { name: /open festival/i }).waitFor({ timeout: 15_000 }).catch(() => {
      throw new Error(`The UI is missing at ${baseURL}: no “Open festival” button. Build web/ or point MC_BASE_URL at the editor.`);
    });
  } finally {
    await browser.close();
  }
}
