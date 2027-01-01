// D14: the real downloads of the original, A and B, checked with ffprobe and frame by frame against the proxies.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { APIRequestContext, Page, TestInfo } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import type { Project } from "../src/api/types";
import { head, read, sample } from "./helpers/api";
import { FIRST_CUT, expectCut, openProject } from "./helpers/app";
import { expect, test } from "./helpers/test";

const tool = (name: string, args: string[]) => execFileSync(name, args, { encoding: "utf8", maxBuffer: 1 << 26 });
const frameHashes = (file: string) =>
  tool("ffmpeg", ["-v", "error", "-i", file, "-map", "0:v:0", "-f", "framemd5", "-"])
    .split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split(",").at(-1)!.trim());

async function proxyHashes(request: APIRequestContext, project: Project, id: string, info: TestInfo) {
  const file = info.outputPath(`${id}.mp4`);
  await writeFile(file, await (await request.get(project.clips.find((c) => c.id === id)!.proxy_url!)).body());
  return frameHashes(file);
}

async function download(page: Page, link: string, info: TestInfo, name: string) {
  await expect(page.getByRole("link", { name: link })).toBeVisible({ timeout: 45_000 }); // rendering and verifying takes a while
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: link }).click()]);
  const path = info.outputPath(name);
  await file.saveAs(path);
  return path;
}

async function exportAndCheck(page: Page, request: APIRequestContext, start: Project, ids: string[], info: TestInfo, tag: string) {
  await page.getByRole("button", { name: "Approve this cut" }).click();
  await page.getByRole("button", { name: "Make the cut list (EDL JSON)" }).click();
  const edlFile = await download(page, "Download cut list (EDL JSON), this computer", info, `${tag}.json`);
  await page.getByRole("button", { name: "Render the silent MP4" }).click();
  const mp4 = await download(page, "Download silent MP4, this computer", info, `${tag}.mp4`);

  const project = await read(request, start);
  expect(project.approved_revision_id).toBe(project.head_id);
  const edl = JSON.parse(readFileSync(edlFile, "utf8"));
  expect(edl.project_id).toBe(project.id);
  expect(edl.revision).toBe(project.head_id);
  expect(edl.parent).toBe(head(project).parent_id);
  expect([edl.fps, edl.target_frames]).toEqual([30, 600]);
  expect(edl.clip_ids).toEqual(ids);
  expect(edl.shots.map((s: { id: string; frame_count: number }) => [s.id, s.frame_count])).toEqual(ids.map((id) => [id, 120]));
  for (const id of ids) expect(edl.media_versions[id]).toBe(project.clips.find((c) => c.id === id)!.media_version);
  expect(JSON.stringify(edl), "no file paths or notes in the cut list").not.toMatch(/[A-Za-z]:\\|\/Users\/|"note"/);

  const probe = JSON.parse(tool("ffprobe", ["-v", "error", "-count_frames", "-show_entries",
    "stream=codec_type,codec_name,width,height,avg_frame_rate,nb_read_frames,pix_fmt:format=duration", "-of", "json", mp4]));
  expect(probe.streams, "one video stream and no audio").toHaveLength(1);
  expect(probe.streams[0]).toMatchObject({
    codec_type: "video", codec_name: "h264", width: 1280, height: 720, avg_frame_rate: "30/1", nb_read_frames: "600", pix_fmt: "yuv420p",
  });
  expect(Number(probe.format.duration)).toBeCloseTo(20, 2);
  const expected: string[] = [];
  for (const id of ids) expected.push(...(await proxyHashes(request, project, id, info)));
  expect(frameHashes(mp4), "every frame, including both sides of each join, is the approved shot's").toEqual(expected);
  return edl;
}

test("D14 approve and download the original, A and B", async ({ page, request }, info) => {
  test.setTimeout(150_000);
  const project = await sample(request, "D14");
  await openProject(page, project.name);
  await exportAndCheck(page, request, project, FIRST_CUT, info, "original");

  for (const [letter, out] of [["A", "C06"], ["B", "C08"]] as const) {
    await page.getByRole("button", { name: "See what it would cost: Projector repair" }).click();
    if (letter === "B") await page.getByRole("button", { name: "Pin removal of Applause as B" }).click();
    await page.getByRole("button", { name: `Apply ${letter}` }).click();
    // The approval and its links belong to the previous cut.
    await expect(page.getByRole("link", { name: /^Download/ })).toHaveCount(0);
    const ids = ["C01", ...FIRST_CUT.filter((id) => id !== out)];
    const edl = await exportAndCheck(page, request, project, ids, info, letter);
    expect(edl.action).toMatchObject({ type: "swap", in: "C01", out });
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expectCut(page, FIRST_CUT);
  }
});
