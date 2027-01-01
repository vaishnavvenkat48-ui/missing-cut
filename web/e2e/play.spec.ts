// D07 and S3: the first cut's numbers, and one real twenty-second playback across every join.
import { read } from "./helpers/api";
import type { Project } from "../src/api/types";
import { FIRST_CUT, covered, expectCut, fact, onShot, player, slots } from "./helpers/app";
import { expect, test } from "./helpers/test";

test("D07 draft the first cut, then play it through all four joins", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open reviewed festival" }).click();

  await expectCut(page, FIRST_CUT);
  await expect(fact(page, "Mean Q")).toHaveText("94.4");
  await expect(covered(page, 3)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Repair is not in this cut" })).toBeVisible();
  await expect(page.getByRole("button", { name: "See what it would cost: Entry queue" })).toBeVisible();

  const cut = player(page, "Current cut");
  const seek = cut.getByRole("slider", { name: "Seek current cut" });
  await cut.getByRole("button", { name: "Play", exact: true }).click();
  // Real media time: the shot number and the position only move if the video decodes and plays.
  for (const shot of [1, 2, 3, 4, 5]) {
    await expect(onShot(cut, shot)).toBeVisible({ timeout: 8_000 });
    await expect.poll(async () => Number(await seek.inputValue()), { timeout: 8_000 }).toBeGreaterThan((shot - 1) * 4000 + 500);
  }
  await expect.poll(async () => Number(await seek.inputValue()), { timeout: 10_000 }).toBe(20_000);
  await expect(cut.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(cut.getByText("0:20 / 0:20")).toBeVisible();

  // Seeking to exactly 20 s ends safely.
  await seek.focus();
  await page.keyboard.press("Home");
  await expect(onShot(cut, 1)).toBeVisible();
  await page.keyboard.press("End");
  await expect(onShot(cut, 5)).toBeVisible();
  await expect(cut.getByRole("alert")).toHaveCount(0);
  await expect(slots(page)).toHaveCount(5);
  const id = (await page.evaluate(() => localStorage.getItem("missing-cut:last-project")))!;
  expect((await read(request, { id } as Project)).revisions).toHaveLength(1);
});
