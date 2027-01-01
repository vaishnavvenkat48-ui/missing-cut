// How a person gets around the editor, by role and visible words only.
import { expect, type Locator, type Page } from "@playwright/test";

export const TITLES: Record<string, string> = {
  C01: "Projector repair", C02: "Entry queue", C03: "Doors open", C05: "Dance wide", C06: "Dance close",
  C08: "Applause", C10: "Trophy",
};
export const FIRST_CUT = ["C03", "C05", "C06", "C08", "C10"];

export async function openProject(page: Page, name: string) {
  await page.goto("/");
  // A new tab may resume the last open project by itself; otherwise pick it from the list.
  const entry = page.getByRole("button", { name });
  const title = page.getByRole("heading", { level: 1, name });
  await expect(entry.or(title)).toBeVisible();
  if (await entry.isVisible()) await entry.click();
  await expect(title).toBeVisible();
}

/** The brief's count, such as "3 of 4 in the cut". */
export const covered = (page: Page, n: number) => page.getByText(`${n} of 4 in the cut`);

export const slots = (page: Page) => page.getByRole("list", { name: "Shots in the current cut" }).getByRole("listitem");

/** The five slots hold these shots, in this order. */
export async function expectCut(page: Page, ids: string[]) {
  await expect(slots(page)).toHaveText(ids.map((id) => new RegExp(TITLES[id]!)));
}

/** A value shown next to its label in a description list, such as "Mean Q". */
export const fact = (scope: Page | Locator, term: string) =>
  scope.locator(`xpath=.//dt[normalize-space()="${term}"]/following-sibling::dd[1]`);

export const sourceCard = (page: Page, title: string) =>
  page.getByRole("region", { name: "Sources" }).getByRole("button", { name: new RegExp(`^(Still from )?${title}`) });

export const player = (page: Page, label: string) => page.getByRole("group", { name: label, exact: true });

/** "Shot 2 of 5: Dance wide" */
export const onShot = (scope: Locator, n: number) => scope.getByText(new RegExp(`^Shot ${n} of 5:`));
