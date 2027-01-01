// D05: C01 stays unsure, then is confirmed as repair; the suggestion and the human evidence stay visible.
import { sample } from "./helpers/api";
import { openProject, sourceCard } from "./helpers/app";
import { expect, test } from "./helpers/test";

test("D05 guided C01: unsure, confirm repair, reclassify", async ({ page, request }) => {
  const project = await sample(request, "D05", { mode: "guided" });
  await openProject(page, project.name);
  const repairRow = page.getByRole("button", { name: /(See what it would cost): (Projector setup|Projector repair)/ });
  await expect(page.getByText("No reviewed shot shows repair.")).toBeVisible();
  await expect(repairRow).toHaveCount(0);

  await sourceCard(page, "Projector setup").click();
  await expect(page.getByRole("heading", { name: "Precomputed example" })).toBeVisible();
  await expect(page.getByText("Suggests: Unknown")).toBeVisible();
  await expect(page.getByText("Two people adjust a cable on a projector.").first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "What the organiser said" })).toHaveValue("They restored the signal before doors opened.");
  await page.getByRole("button", { name: "Save as unsure" }).click();
  await expect(sourceCard(page, "Projector setup")).toContainText("Unsure");

  const activities = page.getByRole("group", { name: "Activities in this clip" });
  await activities.getByRole("checkbox", { name: "Repair" }).check();
  await page.getByRole("textbox", { name: "Reason, in a few words" }).fill("Organiser confirmed");
  await page.getByRole("button", { name: "Confirm as Repair" }).click();
  const card = page.getByRole("region", { name: "Sources" }).getByRole("listitem").filter({ hasText: "C01," });
  await expect(card).toContainText("Confirmed as Repair");
  await expect(page.getByText("Suggests: Unknown")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "What the organiser said" })).toHaveValue("They restored the signal before doors opened.");
  await expect(page.getByText(/^Earlier suggestions and decisions/)).toBeVisible();

  await page.reload();
  await expect(repairRow).toBeVisible(); // coverage now counts C01 as repair

  await card.getByRole("button").first().click();
  await activities.getByRole("checkbox", { name: "Repair" }).uncheck();
  await activities.getByRole("checkbox", { name: "Entry" }).check();
  await page.getByRole("button", { name: "Confirm as Entry" }).click();
  await expect(card).toContainText("Confirmed as Entry");
  await page.reload();
  await expect(page.getByText("No shot in this project is confirmed as showing repair.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Brief" }).getByRole("listitem").filter({ hasText: "Repair" })).toHaveText(/No source/);
});
