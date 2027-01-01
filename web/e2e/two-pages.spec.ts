// D11: a second tab changes the project during a preview; a repeated request saves once.
import { read, sample } from "./helpers/api";
import { FIRST_CUT, expectCut, openProject } from "./helpers/app";
import { expect, test } from "./helpers/test";

test("D11 a lock in a second tab discards the first tab's stale choices", async ({ context, page, request }) => {
  const project = await sample(request, "D11");
  await openProject(page, project.name);
  await page.getByRole("button", { name: "See what it would cost: Projector repair" }).click();
  await expect(page.getByRole("button", { name: "Apply A" })).toBeVisible();

  const other = await context.newPage();
  await openProject(other, project.name);
  await other.getByRole("button", { name: "Lock Dance close" }).click();
  await expect(other.getByRole("button", { name: "Unlock Dance close" })).toBeVisible();

  await page.bringToFront();
  await expect(page.getByRole("button", { name: /^Apply / })).toHaveCount(0);
  await expect(page.getByText(/changed/i).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Unlock Dance close" })).toBeVisible();
  await expectCut(page, FIRST_CUT);
  expect((await read(request, project)).state_version).toBe(project.state_version + 1);
});

test("D11 an old tab cannot overwrite a newer cut", async ({ context, page, request }) => {
  const project = await sample(request, "D11b");
  await openProject(page, project.name);
  const other = await context.newPage();
  await openProject(other, project.name);
  await other.getByRole("button", { name: "Lock Dance wide" }).click();
  await expect(other.getByRole("button", { name: "Unlock Dance wide" })).toBeVisible();

  // Deliberately without focusing the first tab: it still shows the old version when it writes.
  await page.getByRole("button", { name: "Lock Doors open" }).click();
  await expect(page.getByRole("button", { name: "Unlock Dance wide" })).toBeVisible();
  await expect(page.getByText(/was not saved/)).toBeVisible();
  expect((await read(request, project)).revisions.at(-1)!.locks).toEqual(["C05"]);
});

test("D11 the same request ID saves once, a changed body under it fails", async ({ request }) => {
  const project = await sample(request, "D11c");
  const url = `/api/projects/${project.id}/revisions`;
  const data = { base_version: project.state_version, request_id: crypto.randomUUID(), operation: "lock", clip_id: "C08" };
  expect((await request.post(url, { data })).status()).toBe(201);
  expect((await request.post(url, { data })).status()).toBe(201);
  expect((await read(request, project)).state_version).toBe(project.state_version + 1);
  const changed = await request.post(url, { data: { ...data, clip_id: "C05" } });
  expect(changed.status()).toBe(409);
  expect((await changed.json()).error.code).toBe("request_id_reused");
});
