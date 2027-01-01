import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import approval from "../test/examples/11-approve.json";
import withdrawn from "../test/examples/12-withdraw-clip.json";
import type { Job, Project } from "../api/types";
import { EditorContext, type Editor } from "../state/editor";
import { DeliverPanel } from "./DeliverPanel";
import { History } from "./History";
import { Undo } from "./Undo";

const project = approval.response.body as unknown as Project;
const done: Job = {
  id: "j1", project_id: project.id, type: "edl", clip_id: null, revision_id: project.head_id, status: "done",
  error_code: null, message: "", output_url: "/api/projects/p1/jobs/j1/download",
};
const fake = (over: Partial<Editor> = {}) =>
  ({ pending: null, announce: vi.fn(), run: vi.fn(async () => null), runJob: vi.fn(async () => done), ...over }) as unknown as Editor;
const wrap = (editor: Editor, node: React.ReactNode) => <EditorContext.Provider value={editor}>{node}</EditorContext.Provider>;
afterEach(cleanup);

test("download links come from the job and go when approval is cleared", async () => {
  const editor = fake();
  const view = render(wrap(editor, <DeliverPanel project={project} />));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /Make the cut list/ })));
  expect(screen.getByRole("link", { name: /Download cut list/ })).toHaveAttribute("href", done.output_url);
  view.rerender(wrap(editor, <DeliverPanel project={{ ...project, approved_revision_id: null }} />));
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  view.rerender(wrap(editor, <DeliverPanel project={project} />));
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});

test("public use names the shots not cleared and blocks the files", () => {
  render(wrap(fake(), <DeliverPanel project={project} />));
  fireEvent.click(screen.getByRole("radio", { name: "Public use" }));
  expect(screen.getByText(/Not cleared for public use: Doors open/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Render the silent MP4" })).toBeDisabled();
});

test("Undo says what returns, writes once and announces it", async () => {
  const run = vi.fn(async () => project);
  const announce = vi.fn();
  render(wrap(fake({ run, announce }), <Undo project={project} />));
  expect(screen.getByRole("button", { name: "Undo" })).toHaveAttribute("id", "undo");
  expect(screen.getByText(/^Restores cut 1:/)).toBeInTheDocument();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Undo" })));
  expect(run).toHaveBeenCalledOnce();
  expect(announce).toHaveBeenCalledWith(expect.stringMatching(/^Restored: Doors open/));
});

test("history lists newest first in words", () => {
  render(wrap(fake(), <History project={project} />));
  const entries = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
  expect(entries[0]).toMatch(/^4\. Undid.*\(current\)$/);
  expect(entries[1]).toBe("3. Swapped Dance close for Projector repair");
  fireEvent.click(screen.getByRole("button", { name: "Compare these cuts" }));
  expect(screen.getByText("Uses today’s labels and ratings")).toBeInTheDocument();
});

test("a cut with an unavailable shot is listed but not played", () => {
  render(wrap(fake(), <History project={withdrawn.response.body as unknown as Project} />));
  fireEvent.click(screen.getByRole("button", { name: "Compare these cuts" }));
  expect(screen.getAllByText(/Cannot play:/)).toHaveLength(2);
  expect(document.querySelector("video")).toBeNull();
});
