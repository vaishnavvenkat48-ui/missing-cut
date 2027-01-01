// D04: five real files go from import to a downloaded export through the UI; four eligible clips say why.
import { statSync } from "node:fs";
import { basename } from "node:path";
import type { APIRequestContext, Page } from "@playwright/test";
import type { Project } from "../src/api/types";
import { blank, patchClip, read } from "./helpers/api";
import { openProject, slots, sourceCard } from "./helpers/app";
import { VALID } from "./helpers/env";
import { expect, test } from "./helpers/test";

const TAGGED = ["Entry", "Welcome", "Dance", "Reaction", "Award"];

async function importFiles(page: Page, request: APIRequestContext, what: string, files: string[]) {
  const project = await blank(request, what, ["dance", "award"]);
  await openProject(page, project.name);
  await page.getByLabel("Video files (.mp4, .mov or .webm)").setInputFiles(files);
  for (const file of files) {
    await page.getByRole("listitem", { name: basename(file) })
      .getByRole("checkbox", { name: "I have permission to review this clip on this computer" }).check();
  }
  await page.getByRole("button", { name: `Import ${files.length} clips` }).click();
  for (const file of files) {
    await expect(page.getByRole("listitem", { name: basename(file) }).getByText(/^Imported as /)).toBeVisible({ timeout: 60_000 });
  }
  return project;
}

test("D04 import five files, tag, rate, draft, edit and export", async ({ page, request }, info) => {
  test.setTimeout(150_000);
  const project = await importFiles(page, request, "D04", VALID);

  for (const [i, file] of VALID.entries()) {
    const title = basename(file, ".mp4");
    await sourceCard(page, title).click();
    await page.getByRole("group", { name: "Activities in this clip" }).getByRole("checkbox", { name: TAGGED[i]! }).check();
    await page.getByRole("button", { name: `Confirm as ${TAGGED[i]}` }).click();
    for (const scale of ["Clarity", "Stability", "Framing"]) {
      await page.getByRole("group", { name: scale }).getByRole("radio", { name: /^4/ }).check();
    }
    await page.getByRole("button", { name: "Save ratings" }).click();
    await expect(page.getByText("Saved Q: 80")).toBeVisible();
    await page.getByRole("button", { name: /^Close / }).click();
  }

  await page.getByRole("button", { name: "Make the first draft" }).click();
  await expect(slots(page)).toHaveText([/valid-01/, /valid-02/, /valid-03/, /valid-04/, /valid-05/]);
  await page.getByRole("button", { name: "Lock valid-03" }).click();
  await expect(page.getByRole("button", { name: "Unlock valid-03" })).toBeVisible();
  await page.getByRole("button", { name: "Approve this cut" }).click();
  await page.getByRole("button", { name: "Render the silent MP4" }).click();
  await expect(page.getByRole("link", { name: "Download silent MP4, this computer" })).toBeVisible({ timeout: 45_000 });
  const [download] = await Promise.all([
    page.waitForEvent("download"), page.getByRole("link", { name: "Download silent MP4, this computer" }).click(),
  ]);
  const saved = info.outputPath("five.mp4");
  await download.saveAs(saved);
  expect(statSync(saved).size).toBeGreaterThan(10_000);
  expect((await read(request, project)).clips).toHaveLength(5);
});

test("D04 four eligible clips cannot be drafted, and the message says why", async ({ page, request }) => {
  let project: Project = await importFiles(page, request, "D04four", VALID.slice(0, 4));
  project = await read(request, project);
  for (const clip of project.clips) {
    project = await patchClip(request, project, clip.id, {
      review: { status: "confirmed", confirmed_tags: ["dance"], basis: "E2E", organiser_note: "" },
    });
    project = await patchClip(request, project, clip.id, { ratings: { clarity: 4, stability: 4, framing: 4 } });
  }
  await page.reload();
  await page.getByRole("button", { name: "Make the first draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /\b4\b|four/i }).first()).toBeVisible();
  await expect(page.getByRole("list", { name: "Shots in the current cut" })).toHaveCount(0);
  expect((await read(request, project)).head_id).toBeNull();
});
