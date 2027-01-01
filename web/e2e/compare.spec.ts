// D08 and D09: both options, nothing written while previewing, apply, undo and reload.
import type { Page } from "@playwright/test";
import { read, sample } from "./helpers/api";
import { FIRST_CUT, TITLES, covered, expectCut, fact, onShot, openProject, player } from "./helpers/app";
import { expect, test } from "./helpers/test";

const A = ["C01", "C03", "C05", "C08", "C10"];
const B = ["C01", "C03", "C05", "C06", "C10"];
// MISSING_CUT.md section 3: outgoing, lost, priorities kept, mean Q, resulting order. In rank order.
const ROWS: [string, string | null, string, string, string[]][] = [
  ["C06", null, "4/4", "86.4", A],
  ["C05", null, "4/4", "85.6", ["C01", "C03", "C06", "C08", "C10"]],
  ["C03", "Entry", "4/4", "87.6", ["C01", "C05", "C06", "C08", "C10"]],
  ["C10", "Award", "3/4", "87.2", ["C01", "C03", "C05", "C06", "C08"]],
  ["C08", "Reaction", "3/4", "86.8", B],
];
const openComparison = (page: Page) => page.getByRole("button", { name: "See what it would cost: Projector repair" }).click();
const side = (page: Page, letter: "A" | "B") => page.getByRole("region", { name: new RegExp(`^${letter}: remove `) });
const comparing = (page: Page) => page.getByRole("heading", { name: /what do you give up/ });

test("D08 all five removals match section 3, both play, and previewing writes nothing", async ({ page, request }) => {
  const project = await sample(request, "D08");
  await openProject(page, project.name);
  const writes: string[] = [];
  page.on("request", (r) => { if (r.method() !== "GET" && r.method() !== "HEAD") writes.push(`${r.method()} ${r.url()}`); });
  await openComparison(page);
  await expect(comparing(page)).toBeVisible();

  const ranked = page.getByRole("region", { name: "All 5 possible removals, in rank order" }).getByRole("listitem");
  await expect(ranked).toHaveText(ROWS.map(([out, lost, , mean]) =>
    new RegExp(`Remove ${TITLES[out]}.*${lost ? `Last shot lost: ${lost}` : "No activity lost"}.*Mean Q ${mean}`)));

  for (const [out, lost, kept, mean, order] of ROWS) {
    const pin = page.getByRole("button", { name: `Pin removal of ${TITLES[out]} as A` });
    if ((await pin.getAttribute("aria-pressed")) !== "true") await pin.click();
    const a = side(page, "A");
    await expect(a).toHaveAccessibleName(`A: remove ${TITLES[out]}`);
    await expect(fact(a, "Shot removed")).toHaveText(TITLES[out]!);
    await expect(fact(a, "Gained")).toHaveText("Repair");
    await expect(fact(a, "Priorities kept")).toHaveText(kept);
    await expect(fact(a, "Mean Q")).toHaveText(mean);
    await expect(fact(a, "Length")).toHaveText("20 seconds");
    if (lost) await expect(fact(a, "Last shot lost")).toContainText(`Loses the only ${lost}`);
    else await expect(fact(a, "Last shot lost")).not.toContainText("Loses");
    await expect(a.getByRole("list", { name: "Cut A" }).getByRole("listitem"))
      .toHaveText(order.map((id) => new RegExp(TITLES[id]!)));
  }

  await page.getByRole("button", { name: "Pin removal of Dance close as A" }).click();
  await page.getByRole("button", { name: "Pin removal of Applause as B" }).click();
  const a = player(page, "Cut A");
  const b = player(page, "Cut B");
  const at = async (p: typeof a) => Number(await p.getByRole("slider").inputValue());
  await a.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => at(a)).toBeGreaterThan(1000);
  await b.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => at(b)).toBeGreaterThan(1000);
  await expect(a.getByRole("button", { name: "Play", exact: true })).toBeVisible(); // one player at a time
  await side(page, "B").getByRole("button", { name: "Replay the change in B" }).click();
  await expect(onShot(b, 1)).toBeVisible();
  await expect.poll(() => at(b)).toBeGreaterThan(500);

  await page.getByRole("button", { name: "Keep the current cut" }).click();
  await expect(comparing(page)).toBeHidden();
  await openComparison(page);
  await expect(side(page, "A")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(comparing(page)).toBeHidden();

  expect(writes, "writes made while previewing").toEqual([]);
  expect((await read(request, project)).state_version).toBe(project.state_version);
  await expectCut(page, FIRST_CUT);
});

test("D09 apply A, undo, apply B, reload and undo again", async ({ page, request }) => {
  const project = await sample(request, "D09");
  await openProject(page, project.name);
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  const expectState = async (cut: string[], mean: string, kept: number) => {
    await expectCut(page, cut);
    await expect(fact(page, "Mean Q")).toHaveText(mean);
    await expect(covered(page, kept)).toBeVisible();
  };

  await openComparison(page);
  await page.getByRole("button", { name: "Apply A" }).click();
  await expectState(A, "86.4", 4);
  await expect(undo).toBeFocused();
  await undo.click();
  await expectState(FIRST_CUT, "94.4", 3);

  await openComparison(page);
  await page.getByRole("button", { name: "Pin removal of Applause as B" }).click();
  await page.getByRole("button", { name: "Apply B" }).click();
  await expectState(B, "86.8", 3);
  await expect(page.getByRole("heading", { name: "Reaction is not in this cut" })).toBeVisible();

  await page.reload();
  await expectState(B, "86.8", 3);
  await undo.click();
  await expectState(FIRST_CUT, "94.4", 3);
});
