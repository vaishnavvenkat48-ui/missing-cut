import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import sample from "../test/examples/03-open-guided-sample.json";
import history from "../test/examples/05-review-history.json";
import { api } from "../api/client";
import type { Clip, Job, Project, ReviewEvent } from "../api/types";
import { EditorContext, type Editor } from "../state/editor";
import { drafts } from "./drafts";
import { ReviewPanel } from "./ReviewPanel";
import { SourceTray } from "./SourceTray";

const fresh = () => structuredClone(sample.response.body) as unknown as Project;
const events = history.response.body.items as unknown as ReviewEvent[];
const c01 = (p: Project) => p.clips.find((c) => c.id === "C01")!;
const withClip = (p: Project, change: Partial<Clip>): Project => ({
  ...p, state_version: p.state_version + 1, clips: p.clips.map((c) => (c.id === "C01" ? { ...c, ...change } : c)),
});
const job = (change: Partial<Job>): Job => ({
  id: "j1", project_id: "p1", type: "media", clip_id: "C13", revision_id: null, status: "done",
  error_code: null, message: "Ready to review.", output_url: null, ...change,
});
const m = { base_version: 1, request_id: "r" };

function fake(over: Partial<Editor> = {}): Editor {
  return {
    project: null, connection: "ok", pending: null, notice: null, dismiss: vi.fn(),
    openProject: vi.fn(), closeProject: vi.fn(), refresh: vi.fn(),
    run: vi.fn((_, write) => write(m).catch(() => null)),
    runJob: vi.fn((_, start) => start(m).catch(() => null)),
    selectedId: null, select: vi.fn(), comparison: null, compare: vi.fn(), changedId: null, announce: vi.fn(), ...over,
  };
}
const view = (editor: Editor, node: React.ReactNode) => <EditorContext.Provider value={editor}>{node}</EditorContext.Provider>;
const panel = (editor: Editor, project: Project, clip = c01(project)) =>
  view(editor, <ReviewPanel project={project} clip={clip} />);

beforeEach(() => {
  drafts.clear();
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLMediaElement.prototype.pause = vi.fn();
  HTMLMediaElement.prototype.load = vi.fn();
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(api, "reviews").mockResolvedValue({ items: events.slice(0, 1) });
  vi.spyOn(api, "provider").mockResolvedValue({ available: false, provider: "gemini", model_id: null });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

test("C01 goes from unknown to confirmed repair and keeps the old suggestion and note", async () => {
  const project = fresh();
  const confirmed = withClip(project, { eligible: true, reason: null, review: events[1]!.review });
  const patch = vi.spyOn(api, "patchClip").mockResolvedValue(confirmed);
  const ui = render(panel(fake(), project));

  expect(screen.getByRole("heading", { name: "Precomputed example" })).toBeInTheDocument();
  expect(screen.getByText("Suggests: Unknown")).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "What the organiser said" })).toHaveValue("They restored the signal before doors opened.");
  expect(screen.getByRole("button", { name: "Choose an activity to confirm" })).toBeDisabled();

  fireEvent.click(screen.getByRole("checkbox", { name: "Repair" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Reason, in a few words" }), { target: { value: "Organiser confirmed" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm as Repair" }));
  await waitFor(() => expect(patch).toHaveBeenCalledWith("p1", "C01", m, { review: {
    status: "confirmed", confirmed_tags: ["repair"], basis: "Organiser confirmed",
    organiser_note: "They restored the signal before doors opened.",
  } }));

  vi.mocked(api.reviews).mockResolvedValue({ items: events });
  ui.rerender(panel(fake(), confirmed));
  expect(await screen.findByText("Earlier suggestions and decisions (2)")).toBeInTheDocument();
  expect(screen.getAllByText(/Precomputed example suggested Unknown/)).toHaveLength(2);
  expect(screen.getByText("Confirmed as Repair", { selector: "strong" })).toBeInTheDocument();
  await waitFor(() => expect(drafts.size).toBe(0));
});

test("clearing the tags of a confirmed clip saves it as unsure with none", () => {
  const project = fresh();
  const clip = project.clips.find((c) => c.id === "C02")!;
  const patch = vi.spyOn(api, "patchClip").mockResolvedValue(project);
  render(panel(fake(), project, clip));
  fireEvent.click(screen.getByRole("checkbox", { name: "Entry" }));
  expect(screen.getByRole("button", { name: "Choose an activity to confirm" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Save as unsure" }));
  expect(patch.mock.calls[0]![3].review).toMatchObject({ status: "unsure", confirmed_tags: [] });
});

test("without a provider manual review works and nothing offers to send frames", async () => {
  render(panel(fake(), fresh()));
  await waitFor(() => expect(api.provider).toHaveBeenCalled());
  expect(screen.getByText("Manual review works without an AI suggestion.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /AI suggestion/ })).not.toBeInTheDocument();
});

test("unsaved text survives switching source and is said out loud", () => {
  const project = fresh();
  const editor = fake();
  const ui = render(panel(editor, project));
  fireEvent.change(screen.getByRole("textbox", { name: "Reason, in a few words" }), { target: { value: "cable" } });
  ui.rerender(panel(editor, project, project.clips[1]!));
  expect(editor.announce).toHaveBeenCalledWith("Unsaved changes to C01 are kept.");
  expect(screen.getByText("Unsaved changes are kept for C01.")).toBeInTheDocument();
  ui.rerender(panel(editor, project));
  expect(screen.getByRole("textbox", { name: "Reason, in a few words" })).toHaveValue("cable");
  const leaving = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(leaving);
  expect(leaving.defaultPrevented).toBe(true);
});

test("a late suggestion needs fresh consent and never overwrites what was typed", async () => {
  vi.mocked(api.provider).mockResolvedValue({ available: true, provider: "gemini", model_id: "vision-1" });
  const project = withClip(fresh(), { rights: { local: true, external: true, public: false } });
  const analyse = vi.spyOn(api, "analyse").mockResolvedValue(job({ type: "analysis", clip_id: "C01" }));
  const editor = fake();
  const ui = render(panel(editor, project));

  fireEvent.click(await screen.findByRole("button", { name: "Ask for an AI suggestion…" }));
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText(/Google Gemini\. Model: vision-1/)).toBeInTheDocument();
  expect(within(dialog).getAllByRole("img").map((i) => i.getAttribute("src"))).toEqual(c01(project).frames.map((f) => f.url));
  expect(within(dialog).getByRole("button", { name: "Send three stills" })).toBeDisabled();
  expect(within(dialog).getByRole("checkbox")).toBeDisabled();
  within(dialog).getAllByRole("img").forEach((image) => fireEvent.load(image));
  fireEvent.click(screen.getByRole("checkbox", { name: "Repair" }));
  fireEvent.click(within(dialog).getByRole("checkbox"));
  fireEvent.click(within(dialog).getByRole("button", { name: "Send three stills" }));
  await waitFor(() => expect(analyse).toHaveBeenCalledWith("p1", "C01", m, { model_id: "vision-1", media_version: c01(project).media_version }));

  const review = { ...c01(project).review, proposal: {
    ...c01(project).review.proposal!, suggestion: "dance", observation: "<b>Two people</b> move.", source: "gemini" as const, model_id: "vision-1",
  } };
  await act(async () => ui.rerender(panel(editor, withClip(project, { review }))));
  expect(screen.getByRole("heading", { name: "vision-1" })).toBeInTheDocument();
  expect(screen.getByText("<b>Two people</b> move.")).toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: "Repair" })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Dance" })).not.toBeChecked();
});

test("withdrawal says what happens and stops playback before the engine answers", async () => {
  const project = fresh();
  let answer!: (p: Project) => void;
  const patch = vi.spyOn(api, "patchClip").mockReturnValue(new Promise((resolve) => { answer = resolve; }));
  const ui = render(panel(fake(), project));
  const video = ui.container.querySelector("video")!;

  fireEvent.click(screen.getByRole("button", { name: "Withdraw permission…" }));
  expect(screen.getByRole("dialog")).toHaveTextContent("Your original file is not touched");
  expect(patch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Withdraw C01" }));

  expect(video.pause).toHaveBeenCalled();
  expect(video).not.toHaveAttribute("src");
  expect(ui.container.querySelector("video")).toBeNull();
  expect(patch.mock.calls[0]![3]).toEqual({ rights: { local: false, external: false, public: false } });

  const gone = withClip(project, {
    status: "withdrawn", reason: "Permission was withdrawn.", title: "Withdrawn clip", proxy_url: null, thumbnail_url: null, frames: [],
    rights: { local: false, external: false, public: false },
  });
  await act(async () => answer(gone));
  ui.rerender(panel(fake(), gone));
  expect(screen.getByText("Unavailable: Permission was withdrawn.")).toBeInTheDocument();
});

test("a rejected upload shows the server's reason, claims no success, and can be retried", async () => {
  const project = fresh();
  const upload = vi.spyOn(api, "uploadClip")
    .mockRejectedValueOnce(new Error("Use an .mp4, .mov or .webm video."))
    .mockResolvedValueOnce(job({ status: "failed", message: "This file is shorter than four seconds." }))
    .mockResolvedValueOnce(job({}));
  const ui = render(view(fake(), <SourceTray project={project} />));
  const file = new File(["x"], "short.mp4", { type: "video/mp4" });
  fireEvent.change(screen.getByLabelText(/Video files/), { target: { files: [file] } });

  expect(screen.getByRole("checkbox", { name: /I have permission/ })).not.toBeChecked();
  expect(screen.getByRole("button", { name: "Import clips" })).toBeDisabled();
  expect(screen.getByRole("spinbutton", { name: "Event order" })).toHaveValue(13);
  fireEvent.click(screen.getByRole("checkbox", { name: /I have permission/ }));
  fireEvent.click(screen.getByRole("button", { name: "Import 1 clip" }));

  expect(await screen.findByText(/Use an \.mp4, \.mov or \.webm video\./)).toHaveTextContent("Not imported");
  expect(screen.queryByText(/Imported as/)).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText(/shorter than four seconds/)).toHaveTextContent("Not imported");
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Imported as C13. Review it in Sources.")).toBeInTheDocument();
  expect(upload.mock.calls[0]![2]).toMatchObject({ title: "short", source_order: 13, start_ms: 0 });
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  ui.unmount();
});

test("the tray says each state in words and filters by it", () => {
  const editor = fake();
  render(view(editor, <SourceTray project={fresh()} />));
  expect(screen.getByRole("button", { name: /Projector setup.*Needs review/ })).toBeInTheDocument();
  expect(screen.getByText(/11 of 12 confirmed/)).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", { name: "Review state" }), { target: { value: "pending" } });
  const cards = screen.getAllByRole("button", { pressed: false });
  expect(cards).toHaveLength(1);
  fireEvent.click(cards[0]!);
  expect(editor.select).toHaveBeenCalledWith("C01");
});

test("leaving the project stops the rest of the import queue", async () => {
  let answer!: (j: Job) => void;
  const upload = vi.spyOn(api, "uploadClip").mockReturnValue(new Promise((resolve) => { answer = resolve; }));
  const ui = render(view(fake(), <SourceTray project={fresh()} />));
  const files = ["a.mp4", "b.mp4"].map((name) => new File(["x"], name, { type: "video/mp4" }));
  fireEvent.change(screen.getByLabelText(/Video files/), { target: { files } });
  for (const box of screen.getAllByRole("checkbox", { name: /I have permission/ })) fireEvent.click(box);
  fireEvent.click(screen.getByRole("button", { name: "Import 2 clips" }));
  const leaving = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(leaving);
  expect(leaving.defaultPrevented).toBe(true);
  ui.unmount();
  await act(async () => answer(job({})));
  expect(upload).toHaveBeenCalledTimes(1);
});

test("text typed while a save is on its way is not thrown away", async () => {
  const project = fresh();
  let answer!: (p: Project) => void;
  vi.spyOn(api, "patchClip").mockReturnValue(new Promise((resolve) => { answer = resolve; }));
  const ui = render(panel(fake(), project));
  const note = () => screen.getByRole("textbox", { name: "Editor note for this shot" });
  fireEvent.change(note(), { target: { value: "first half" } });
  fireEvent.click(screen.getByRole("button", { name: "Save note" }));
  fireEvent.change(note(), { target: { value: "first half and the rest" } });
  const next = withClip(project, { note: "first half" });
  await act(async () => answer(next));
  ui.rerender(panel(fake(), next));
  expect(note()).toHaveValue("first half and the rest");
  expect(screen.queryByText(/Saved elsewhere/)).not.toBeInTheDocument();
});

test("a save made elsewhere is shown before unsaved text can replace it", () => {
  const project = fresh();
  const editor = fake();
  const ui = render(panel(editor, project));
  fireEvent.change(screen.getByRole("textbox", { name: "What the organiser said" }), { target: { value: "mine" } });
  ui.rerender(panel(editor, withClip(project, { review: { ...c01(project).review, organiser_note: "theirs" } })));
  expect(screen.getByRole("alert")).toHaveTextContent("Saved elsewhere since you started: theirs");
  expect(screen.getByRole("button", { name: "Save as unsure" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Keep mine" }));
  expect(screen.getByRole("button", { name: "Save as unsure" })).toBeEnabled();
  expect(screen.getByRole("textbox", { name: "What the organiser said" })).toHaveValue("mine");
});

test("stills that did not load cannot be agreed to or sent", async () => {
  vi.mocked(api.provider).mockResolvedValue({ available: true, provider: "gemini", model_id: "vision-1" });
  render(panel(fake(), withClip(fresh(), { rights: { local: true, external: true, public: false } })));
  fireEvent.click(await screen.findByRole("button", { name: "Ask for an AI suggestion…" }));
  const dialog = screen.getByRole("dialog");
  const [first, second, third] = within(dialog).getAllByRole("img");
  fireEvent.load(first!);
  fireEvent.load(second!);
  fireEvent.error(third!);
  expect(within(dialog).getByRole("alert")).toHaveTextContent("A still did not load");
  expect(within(dialog).getByRole("checkbox")).toBeDisabled();
  expect(within(dialog).getByRole("button", { name: "Send three stills" })).toBeDisabled();
});
