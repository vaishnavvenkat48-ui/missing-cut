import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api, ApiError } from "../api/client";
import { App } from "../App";
import { projectFixture, renderWithEditor } from "../test/fixtures";
import { Brief } from "./Brief";
import { StartScreen } from "./StartScreen";

const list = vi.spyOn(api, "listProjects");
const openSample = vi.spyOn(api, "openSample");
const createProject = vi.spyOn(api, "createProject");
const draft = vi.spyOn(api, "draft");
const patchProject = vi.spyOn(api, "patchProject");
beforeEach(() => {
  localStorage.clear();
  for (const spy of [openSample, createProject, draft, patchProject]) spy.mockReset().mockResolvedValue(projectFixture());
  list.mockReset().mockResolvedValue({ items: [{ id: "p1", name: "Older", state_version: 1 }, { id: "p2", name: "Newer", state_version: 4 }] });
});
const button = (name: string | RegExp) => screen.getByRole("button", { name });

describe("StartScreen", () => {
  it("opens the guided festival and then asks for the first draft", async () => {
    const { editor } = renderWithEditor(<StartScreen />, { project: null });
    await userEvent.click(button("Open festival"));
    await waitFor(() => expect(draft).toHaveBeenCalledWith("p1", expect.anything(), []));
    expect(openSample).toHaveBeenCalledWith({ request_id: expect.any(String), key: "fest", mode: "guided" });
    expect(editor.openProject).toHaveBeenCalledWith("p1");
  });
  it("uses the same request ID when the person tries a lost request again, and a new one after success", async () => {
    openSample.mockRejectedValueOnce(new ApiError("offline", "", "offline")).mockRejectedValueOnce(new ApiError("offline", "", "offline"));
    renderWithEditor(<StartScreen />, { project: null });
    await userEvent.click(button("Open rehearsal"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/did not answer/);
    await userEvent.click(button("Open rehearsal"));
    await waitFor(() => expect(draft).toHaveBeenCalled());
    await userEvent.click(button("Open rehearsal"));
    const ids = openSample.mock.calls.map(([input]) => input.request_id);
    expect(ids).toHaveLength(4);
    expect(new Set(ids.slice(0, 3)).size).toBe(1);
    expect(ids[3]).not.toBe(ids[0]);
  });
  it("shows the engine's remedy when the sample pack is missing", async () => {
    openSample.mockRejectedValue(new ApiError("sample_unavailable", "Run the setup script first.", "http"));
    renderWithEditor(<StartScreen />, { project: null });
    await userEvent.click(button("Open festival"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Run the setup script first.");
    expect(draft).not.toHaveBeenCalled();
  });
  it("creates a named blank project with no brief and no draft", async () => {
    renderWithEditor(<StartScreen />, { project: null });
    await userEvent.click(button("Import clips"));
    await userEvent.type(screen.getByLabelText("Project name"), "  My event ");
    await userEvent.click(button("Create project"));
    expect(createProject).toHaveBeenCalledWith({ request_id: expect.any(String), name: "My event", priorities: [] });
    expect(draft).not.toHaveBeenCalled();
  });
  it("lists saved projects, newest first, and opens one", async () => {
    const { editor } = renderWithEditor(<StartScreen />, { project: null });
    const rows = within(await screen.findByRole("list")).getAllByRole("button");
    expect(rows.map((row) => row.textContent)).toEqual(["Newer3 changes", "OlderNo changes yet"]);
    await userEvent.click(rows[1]!);
    expect(editor.openProject).toHaveBeenCalledWith("p1");
  });
  it("says the engine is unreachable, with Retry, and does not look empty", async () => {
    const { editor } = renderWithEditor(<App />, { project: null, connection: "unreachable" });
    expect(screen.getByRole("alert")).toHaveTextContent(/Cannot reach the local engine/);
    expect(screen.queryByText(/Nothing saved yet/)).toBeNull();
    expect(button("Open festival")).toBeDisabled();
    await userEvent.click(button("Retry"));
    expect(editor.refresh).toHaveBeenCalled();
  });
});

describe("Brief", () => {
  it("shows the covered count and where each priority stands", () => {
    const project = projectFixture();
    project.priorities.push("packdown", "curtain");
    Object.assign(project.coverage, { missing: ["repair", "packdown", "curtain"], unresolved_ids: ["C01"], priority_total: 6 });
    Object.assign(project.coverage.candidates, { repair: [], packdown: ["C12"], curtain: [] });
    renderWithEditor(<Brief project={project} />, { project });
    expect(screen.getByText("3 of 6 in the cut")).toBeVisible();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Repair No reviewed source yet", "Dance In the cut", "Reaction In the cut", "Award In the cut",
      "Packing up Missing, 1 left out", "Curtain call No reviewed source yet",
    ]);
    expect(screen.getByText("1 clip needs review")).toBeVisible();
  });
  it("adds, orders and removes priorities with the keyboard", async () => {
    const project = projectFixture();
    renderWithEditor(<Brief project={project} />, { project });
    await userEvent.click(button("Edit brief"));
    await userEvent.click(screen.getByRole("checkbox", { name: "Award" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Welcome" }));
    const up = button("Move Welcome up");
    up.focus();
    await userEvent.keyboard("{Enter}{Enter}");
    expect(button("Move Welcome up")).toHaveFocus();
    await userEvent.click(button("Save brief"));
    expect(patchProject).toHaveBeenCalledWith("p1", expect.anything(), { priorities: ["repair", "welcome", "dance", "reaction"] });
  });
  it("allows no priorities at all", async () => {
    const project = projectFixture({ priorities: ["repair"] });
    const { unmount } = renderWithEditor(<Brief project={project} />, { project });
    await userEvent.click(button("Edit brief"));
    await userEvent.click(screen.getByRole("checkbox", { name: "Repair" }));
    expect(screen.getByText(/No brief set/)).toBeVisible();
    await userEvent.click(button("Save brief"));
    expect(patchProject).toHaveBeenCalledWith("p1", expect.anything(), { priorities: [] });
    unmount();
    const empty = projectFixture({ priorities: [] });
    empty.coverage.priority_total = 0;
    renderWithEditor(<Brief project={empty} />, { project: empty });
    expect(screen.getByText("No brief set")).toBeVisible();
  });
  it("keeps the choices when saving fails, and Escape drops them", async () => {
    const project = projectFixture();
    renderWithEditor(<Brief project={project} />, { project, run: async () => null });
    await userEvent.click(button("Edit brief"));
    await userEvent.click(screen.getByRole("checkbox", { name: "Entry" }));
    await userEvent.click(button("Save brief"));
    expect(screen.getByRole("checkbox", { name: "Entry" })).toBeChecked();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(button("Edit brief")).toHaveFocus());
  });
});
