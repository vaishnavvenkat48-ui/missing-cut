// D12: a shot note and two saved cuts survive closing and reopening.
import { revise, sample } from "./helpers/api";
import { expectCut, FIRST_CUT, openProject, sourceCard } from "./helpers/app";
import { expect, test } from "./helpers/test";

test("D12 notes, history comparison and the undo target survive a reload and a new tab", async ({ context, page, request }) => {
  let project = await sample(request, "D12");
  project = await revise(request, project, { operation: "lock", clip_id: "C08" });
  project = await revise(request, project, { operation: "swap", incoming: "C01", outgoing: "C06" });
  await openProject(page, project.name);

  await sourceCard(page, "Applause").click();
  const note = page.getByRole("textbox", { name: "Editor note for this shot" });
  await note.fill("Hold this one for the ending.");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Unsaved changes.")).toBeHidden();

  await page.close();
  const again = await context.newPage();
  await openProject(again, project.name);
  await sourceCard(again, "Applause").click();
  await expect(again.getByRole("textbox", { name: "Editor note for this shot" })).toHaveValue("Hold this one for the ending.");

  const history = again.getByRole("region", { name: "History", exact: true });
  await expect(history.getByRole("heading", { name: /Swapped Dance close for Projector repair \(current\)/ })).toBeVisible();
  await expect(history.getByText("Locked: Applause").first()).toBeVisible();
  await history.getByRole("combobox", { name: "First cut" }).selectOption({ label: "1. Drafted the first cut" });
  await history.getByRole("button", { name: "Compare these cuts" }).click();
  await expect(history.getByText(/today’s labels and ratings/)).toBeVisible();
  const first = history.getByRole("list", { name: "First cut, number 1" }).getByRole("listitem");
  await expect(first).toHaveText([/Doors open/, /Dance wide/, /Dance close/, /Applause/, /Trophy/]);
  await expect(history.getByRole("list", { name: "Second cut, number 3" }).getByRole("listitem").first()).toContainText("Projector repair");

  await again.getByRole("button", { name: "Undo", exact: true }).click();
  await expectCut(again, FIRST_CUT);
});
