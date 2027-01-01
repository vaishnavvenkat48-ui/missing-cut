// D02: a blank project's brief, including none at all and priorities no clip can meet.
import type { Page } from "@playwright/test";
import { uniqueName } from "./helpers/api";
import { openProject } from "./helpers/app";
import { expect, test } from "./helpers/test";

const brief = (page: Page) => page.getByRole("region", { name: "Brief", exact: true });

test("D02 create an empty project, edit the brief, reload and reopen", async ({ page }) => {
  const name = uniqueName("D02");
  await page.goto("/");
  await page.getByRole("button", { name: "Import clips" }).click();
  await page.getByRole("textbox", { name: "Project name" }).fill(name);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(brief(page).getByText("No brief set", { exact: true })).toBeVisible();

  await brief(page).getByRole("button", { name: "Edit brief" }).click();
  await brief(page).getByRole("checkbox", { name: "Repair" }).check();
  await brief(page).getByRole("checkbox", { name: "Curtain call" }).check();
  await brief(page).getByRole("button", { name: "Move Curtain call up" }).click();
  await brief(page).getByRole("button", { name: "Save brief" }).click();
  const expectSaved = async () => {
    await expect(brief(page).getByText("2 to cover")).toBeVisible();
    await expect(brief(page).getByRole("listitem")).toHaveText([/Curtain call.*No source/, /Repair.*No source/]);
  };
  await expectSaved();
  await page.reload();
  await expectSaved();

  await page.getByRole("button", { name: "All projects" }).click();
  await page.reload();
  await openProject(page, name);
  await expectSaved();

  await brief(page).getByRole("button", { name: "Edit brief" }).click();
  await brief(page).getByRole("checkbox", { name: "Repair" }).uncheck();
  await brief(page).getByRole("checkbox", { name: "Curtain call" }).uncheck();
  await brief(page).getByRole("button", { name: "Save brief" }).click();
  await expect(brief(page).getByText("No brief set", { exact: true })).toBeVisible();
  await page.reload();
  await expect(brief(page).getByText("No brief set", { exact: true })).toBeVisible();
});
