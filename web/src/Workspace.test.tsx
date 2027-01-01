import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readdirSync, readFileSync } from "node:fs";
import { api } from "./api/client";
import { projectFixture, renderWithEditor } from "./test/fixtures";
import { Workspace } from "./Workspace";

vi.mock("./player/CutPlayer", () => ({ CutPlayer: ({ label }: { label: string }) => <p>player: {label}</p> }));
vi.mock("./compare/CompareView", () => ({ CompareView: () => <p>comparison</p> }));
vi.mock("./sources/ReviewPanel", () => ({ ReviewPanel: ({ clip }: { clip: { id: string } }) => <p>review {clip.id}</p> }));
const patchProject = vi.spyOn(api, "patchProject").mockResolvedValue(projectFixture());
const project = projectFixture();

it("shows the cut beside what it leaves out, and labels illustrations", () => {
  renderWithEditor(<Workspace project={project} />, { project });
  expect(screen.getByText("player: Current cut")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Left out" })).toBeVisible();
  expect(screen.getByText("Illustrative footage")).toBeVisible();
});
it("does not call recordings illustrations", () => {
  const real = projectFixture({ clips: project.clips.map((c) => ({ ...c, media_kind: "recording" as const })) });
  renderWithEditor(<Workspace project={real} />, { project: real });
  expect(screen.queryByText("Illustrative footage")).toBeNull();
});
it("gives the whole row to a comparison", () => {
  renderWithEditor(<Workspace project={project} />, { project, comparison: { incoming: "C01", pinned: [] } });
  expect(screen.getByText("comparison")).toBeVisible();
  expect(screen.queryByText("player: Current cut")).toBeNull();
});
it("swaps the right panel for the selected source, moves focus there, and offers a way back", async () => {
  const { editor } = renderWithEditor(<Workspace project={project} />, { project, selectedId: "C02" });
  expect(screen.getByText("review C02").parentElement).toHaveFocus();
  await userEvent.click(screen.getByRole("button", { name: "Close C02" }));
  expect(editor.select).toHaveBeenCalledWith(null);
});
it("starts an empty project with the import, not with an empty player", () => {
  const empty = projectFixture({ clips: [], revisions: [], head_id: null });
  renderWithEditor(<Workspace project={empty} />, { project: empty });
  expect(screen.queryByText(/player:/)).toBeNull();
  expect(screen.getByRole("region", { name: "Sources" })).toBeVisible();
});
it("renames the project", async () => {
  renderWithEditor(<Workspace project={project} />, { project });
  await userEvent.click(screen.getByRole("button", { name: "Rename" }));
  const input = screen.getByLabelText("Project name");
  await userEvent.clear(input);
  await userEvent.type(input, "Spring fest{Enter}");
  expect(patchProject).toHaveBeenCalledWith("p1", expect.anything(), { name: "Spring fest" });
  await waitFor(() => expect(screen.getByRole("button", { name: "Rename" })).toHaveFocus());
});

it("has no test data or mocks within reach of the production code", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$|^test[\\/-]/.test(f));
  expect(files.length).toBeGreaterThan(20);
  const reaching = files.filter((f) => /from "[^"]*(test\/|fixtures)|\bvi\./.test(readFileSync(`src/${f}`, "utf8")));
  expect(reaching).toEqual([]);
});
