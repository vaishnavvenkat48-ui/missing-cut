// D15: withdrawing permission during playback and after an export.
import type { Page } from "@playwright/test";
import { read, sample } from "./helpers/api";
import { openProject, player, sourceCard } from "./helpers/app";
import { expect, test } from "./helpers/test";

async function withdrawApplause(page: Page) {
  await sourceCard(page, "Applause").click();
  await page.getByRole("button", { name: "Withdraw permission…" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Withdraw C08" }).click();
}

test("D15 withdrawing during playback stops it and hides the footage", async ({ page, request }) => {
  const project = await sample(request, "D15a");
  const proxy = project.clips.find((c) => c.id === "C08")!.proxy_url!;
  await openProject(page, project.name);
  const cut = player(page, "Current cut");
  await cut.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(async () => Number(await cut.getByRole("slider").inputValue())).toBeGreaterThan(500);

  await withdrawApplause(page);
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("video")].filter((v) => !v.paused).length)).toBe(0);
  await expect(page.getByText(/is unavailable, so this cut cannot be used/)).toBeVisible();
  await expect.poll(() => page.evaluate((url) => [...document.querySelectorAll("video")].some((v) => v.src.endsWith(url)), proxy)).toBe(false);
  expect((await request.get(proxy)).ok(), "withdrawn media is still served").toBe(false);
  await expect(page.getByRole("button", { name: "Approve this cut" })).toBeDisabled();

  await page.getByRole("button", { name: /Draft again without it|Release its lock and draft again/ }).click();
  await expect(page.getByText(/so this cut cannot be used/)).toBeHidden();
  await expect(page.getByRole("list", { name: "Shots in the current cut" })).not.toContainText("Applause");
  await expect(page.getByRole("button", { name: "Approve this cut" })).toBeEnabled();
});

test("D15 withdrawing after an export removes the download and denies the old link", async ({ page, request }) => {
  const project = await sample(request, "D15b");
  await openProject(page, project.name);
  await page.getByRole("button", { name: "Approve this cut" }).click();
  await page.getByRole("button", { name: "Render the silent MP4" }).click();
  const link = page.getByRole("link", { name: "Download silent MP4, this computer" });
  await expect(link).toBeVisible({ timeout: 45_000 });
  const url = (await link.getAttribute("href"))!;
  expect((await request.get(url)).ok()).toBe(true);

  await withdrawApplause(page);
  await expect(page.getByRole("link", { name: /^Download/ })).toHaveCount(0);
  expect((await request.get(url)).ok(), "the old download still works").toBe(false);
  const after = await read(request, project);
  expect(after.approved_revision_id).toBeNull();
  expect(after.clips.find((c) => c.id === "C08")!.status).toBe("withdrawn");
});
