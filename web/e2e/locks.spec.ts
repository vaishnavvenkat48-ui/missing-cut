// D10: a lock changes the first candidate, five locks leave no choice, a new draft keeps the protected shots.
import { head, read, revise, sample } from "./helpers/api";
import { FIRST_CUT, TITLES, expectCut, openProject } from "./helpers/app";
import { expect, test } from "./helpers/test";

test("D10 lock Dance close, lock all five, unlock one, draft again", async ({ page, request }) => {
  let project = await sample(request, "D10");
  await openProject(page, project.name);
  await page.getByRole("button", { name: "Lock Dance close" }).click();
  await expect(page.getByRole("button", { name: "Unlock Dance close" })).toBeVisible();

  await page.getByRole("button", { name: "See what it would cost: Projector repair" }).click();
  await expect(page.getByRole("region", { name: /^A: remove / })).toHaveAccessibleName("A: remove Dance wide");
  await page.keyboard.press("Escape");

  for (const id of FIRST_CUT.filter((id) => id !== "C06")) {
    await page.getByRole("button", { name: `Lock ${TITLES[id]}`, exact: true }).click();
    await expect(page.getByRole("button", { name: `Unlock ${TITLES[id]}` }).first()).toBeVisible();
  }
  await expect(page.getByText("All 5 shots are locked, so nothing can be swapped in.")).toBeVisible();
  await expect(page.getByRole("button", { name: "See what it would cost: Projector repair" })).toBeDisabled();
  await page.getByRole("button", { name: "What would it cost? Add C01" }).click();
  await expect(page.getByText("Every shot in the current cut is locked")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Apply / })).toHaveCount(0);
  await page.getByRole("button", { name: "Unlock Applause" }).first().click();

  await expect(page.getByRole("button", { name: "Lock Applause", exact: true })).toBeVisible();
  const draftAgain = page.getByRole("button", { name: "Draft again" });
  await draftAgain.click();
  await expect.poll(async () => head(await read(request, project)).action.type).toBe("draft");
  project = await read(request, project);
  expect([...head(project).locks].sort()).toEqual(["C03", "C05", "C06", "C10"]);
  await expectCut(page, FIRST_CUT);
});

test("D10 a locked shot stays after a swap and a new draft", async ({ page, request }) => {
  let project = await sample(request, "D10b");
  project = await revise(request, project, { operation: "swap", incoming: "C01", outgoing: "C06" });
  project = await revise(request, project, { operation: "lock", clip_id: "C01" });
  await openProject(page, project.name);
  await page.getByRole("button", { name: "Draft again" }).click();
  await expect.poll(async () => head(await read(request, project)).action.type).toBe("draft");
  expect(head(await read(request, project)).clip_ids).toContain("C01");
  await expect(page.getByRole("button", { name: "Unlock Projector repair" })).toBeVisible();
});
