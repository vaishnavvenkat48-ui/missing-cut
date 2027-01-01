import { act, render, waitFor } from "@testing-library/react";
import { api, ApiError } from "../api/client";
import type { Job, Mutation, Project } from "../api/types";
import { projectFixture, revisionFixture } from "../test/fixtures";
import { useEditor, type Editor } from "./editor";
import { EditorProvider, LAST_PROJECT } from "./EditorProvider";

let editor: Editor;
function Probe() { editor = useEditor(); return null; }

const at = (state_version: number, more: Partial<Project> = {}) => projectFixture({ state_version, ...more });
const offline = () => new ApiError("offline", "No answer.", "offline");
const http = (code: string, version?: number) => new ApiError(code, `Refused: ${code}`, "http", version);
const swapped = (version: number) => at(version, {
  head_id: "r2",
  revisions: [revisionFixture(), revisionFixture({ id: "r2", parent_id: "r1", clip_ids: ["C01", "C03", "C05", "C08", "C10"] })],
});
const getProject = vi.spyOn(api, "getProject");
const jobs = vi.spyOn(api, "job");

async function open(project = at(2)) {
  localStorage.setItem(LAST_PROJECT, "p1");
  getProject.mockResolvedValue(project);
  render(<EditorProvider><Probe /></EditorProvider>);
  await waitFor(() => expect(editor.project).not.toBeNull());
}
const focus = () => act(async () => { window.dispatchEvent(new Event("focus")); });

beforeEach(() => { localStorage.clear(); getProject.mockReset(); jobs.mockReset(); vi.spyOn(api, "health").mockResolvedValue({ ok: true }); });
afterEach(() => vi.useRealTimers());

describe("opening", () => {
  it("reopens the last project and stores only its ID", async () => {
    await open();
    expect(editor.project!.id).toBe("p1");
    expect({ ...localStorage }).toEqual({ [LAST_PROJECT]: "p1" });
  });
  it("forgets a project that is no longer there and says so", async () => {
    localStorage.setItem(LAST_PROJECT, "p1");
    getProject.mockRejectedValue(http("not_found"));
    render(<EditorProvider><Probe /></EditorProvider>);
    await waitFor(() => expect(editor.notice?.message).toMatch(/no longer on this computer/));
    expect(localStorage.getItem(LAST_PROJECT)).toBeNull();
    expect(editor.connection).toBe("ok");
  });
  it("keeps the saved ID when the engine is unreachable, and recovers on retry", async () => {
    localStorage.setItem(LAST_PROJECT, "p1");
    getProject.mockRejectedValue(offline());
    render(<EditorProvider><Probe /></EditorProvider>);
    await waitFor(() => expect(editor.connection).toBe("unreachable"));
    expect(localStorage.getItem(LAST_PROJECT)).toBe("p1");
    getProject.mockResolvedValue(at(2));
    await act(() => editor.refresh());
    expect(editor).toMatchObject({ connection: "ok", project: { id: "p1" } });
  });
});

describe("version guard", () => {
  it("drops the older of two replies that arrive out of order", async () => {
    await open();
    const replies: ((p: Project) => void)[] = [];
    getProject.mockImplementation(() => new Promise((resolve) => replies.push(resolve)));
    const both = [editor.refresh(), editor.refresh()];
    await act(async () => { replies[1]!(at(9)); replies[0]!(at(5)); await Promise.all(both); });
    expect(editor.project!.state_version).toBe(9);
  });
  it("never rolls back to a replayed write", async () => {
    await open(at(7));
    await act(async () => { await editor.run("Lock", async () => at(4)); });
    expect(editor.project!.state_version).toBe(7);
  });
  it("shows a saved note although the version stays the same, and no older read takes it away", async () => {
    await open();
    const noted = at(2);
    noted.clips[6]!.note = "Keep for the credits";
    let late!: (p: Project) => void;
    getProject.mockImplementation(() => new Promise((resolve) => { late = resolve; }));
    const reading = editor.refresh();
    act(() => editor.compare({ incoming: "C01", pinned: [] }));
    await act(async () => { await editor.run("Save note", async () => noted); });
    expect(editor.project!.clips[6]!.note).toBe("Keep for the credits");
    expect(editor.comparison).not.toBeNull();
    await act(async () => { late(at(2)); await reading; });
    expect(editor.project!.clips[6]!.note).toBe("Keep for the credits");
  });
  it("closes the comparison and explains when another tab changed the project", async () => {
    await open();
    act(() => editor.compare({ incoming: "C01", pinned: [] }));
    await focus();
    expect(editor.comparison).not.toBeNull(); // same version: nothing changed
    getProject.mockResolvedValue(at(3));
    await focus();
    expect(editor.comparison).toBeNull();
    expect(editor.notice).toMatchObject({ kind: "conflict" });
  });
  it("polls while a comparison is open, and not otherwise", async () => {
    await open();
    vi.useFakeTimers();
    getProject.mockClear();
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(getProject).not.toHaveBeenCalled();
    act(() => editor.compare({ incoming: "C01", pinned: [] }));
    await act(() => vi.advanceTimersByTimeAsync(9_000));
    expect(getProject).toHaveBeenCalledTimes(2);
  });
});

describe("run", () => {
  it("sends the seen version and marks the one slot that changed for 180 ms", async () => {
    await open();
    vi.useFakeTimers();
    const write = vi.fn(async (_: Mutation) => swapped(3));
    act(() => editor.compare({ incoming: "C01", pinned: [] }));
    await act(async () => { await editor.run("Apply A", write); });
    expect(write.mock.calls[0]![0]).toMatchObject({ base_version: 2, request_id: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(editor).toMatchObject({ changedId: "C01", comparison: null, notice: null, pending: null });
    act(() => vi.advanceTimersByTime(180));
    expect(editor.changedId).toBeNull();
  });
  it("replays a dropped reply once with the same request, and Retry still uses it", async () => {
    await open();
    const seen: Mutation[] = [];
    let up = false;
    const write = async (m: Mutation) => { seen.push(m); if (!up) throw offline(); return at(3); };
    await act(async () => { expect(await editor.run("Apply A", write)).toBeNull(); });
    expect(seen).toHaveLength(2);
    expect(editor).toMatchObject({ connection: "unreachable", notice: { kind: "error", action: { label: "Retry" } } });
    up = true;
    await act(async () => editor.notice!.action!.run());
    await waitFor(() => expect(editor.project!.state_version).toBe(3));
    expect(new Set(seen.map((m) => JSON.stringify(m))).size).toBe(1);
    expect(editor.connection).toBe("ok");
  });
  it("refreshes, closes the comparison and explains a stale version", async () => {
    await open();
    act(() => editor.compare({ incoming: "C01", pinned: [] }));
    getProject.mockResolvedValue(at(8));
    const write = vi.fn(async () => { throw http("stale_version", 8); });
    await act(async () => { expect(await editor.run("Apply A", write)).toBeNull(); });
    expect(write).toHaveBeenCalledTimes(1);
    expect(editor).toMatchObject({ comparison: null, project: { state_version: 8 }, notice: { kind: "conflict", message: expect.stringContaining("“Apply A” was not saved") } });
  });
  it("gives focus back to a button that was disabled while saving", async () => {
    await open();
    const button = document.body.appendChild(document.createElement("button"));
    button.focus();
    await act(async () => { await editor.run("Lock C08", async () => { button.blur(); return at(3); }); });
    await waitFor(() => expect(button).toHaveFocus());
    button.remove();
  });
  it("lets one write through at a time", async () => {
    await open();
    let finish!: (p: Project) => void;
    const first = editor.run("Lock C08", () => new Promise((resolve) => { finish = resolve; }));
    const second = vi.fn(async () => at(3));
    await act(async () => { expect(await editor.run("Undo", second)).toBeNull(); });
    expect(second).not.toHaveBeenCalled();
    expect(editor.pending).toBe("Lock C08");
    await act(async () => { finish(at(3)); await first; });
    expect(editor.pending).toBeNull();
  });
  it("ignores the answer of a project that was closed meanwhile", async () => {
    await open();
    let finish!: (p: Project) => void;
    const first = editor.run("Lock C08", () => new Promise((resolve) => { finish = resolve; }));
    act(() => editor.closeProject());
    await act(async () => { finish(at(3)); await first; });
    expect(editor).toMatchObject({ project: null, pending: null });
  });
});

describe("runJob", () => {
  const job = (status: Job["status"]): Job => ({ id: "j1", project_id: "p1", type: "mp4", clip_id: null, revision_id: "r1", status, error_code: null, message: "", output_url: null });
  it("polls slower and slower, then refreshes the project", async () => {
    await open();
    vi.useFakeTimers();
    jobs.mockResolvedValueOnce(job("running")).mockRejectedValueOnce(offline()).mockResolvedValue(job("done"));
    getProject.mockResolvedValue(at(3));
    const progress = vi.fn();
    let ended!: Promise<Job | null>;
    act(() => { ended = editor.runJob("Make the MP4", async () => job("queued"), progress); });
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(jobs).toHaveBeenCalledTimes(1);
    expect(editor.pending).toBeNull(); // the editor stays usable while the engine works
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(jobs).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect((await ended)?.status).toBe("done");
    expect(progress.mock.calls.map(([j]) => j.status)).toEqual(["queued", "running", "running", "done"]);
    expect(editor).toMatchObject({ connection: "ok", project: { state_version: 3 } });
  });
  it("stops asking when the project changes", async () => {
    await open();
    vi.useFakeTimers();
    jobs.mockResolvedValue(job("running"));
    let ended!: Promise<Job | null>;
    act(() => { ended = editor.runJob("Make the MP4", async () => job("queued")); });
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    act(() => editor.closeProject());
    expect(await ended).toBeNull();
    jobs.mockClear();
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(jobs).not.toHaveBeenCalled();
  });
  it("gives up after ten minutes with a way to check again", async () => {
    await open();
    vi.useFakeTimers();
    jobs.mockResolvedValue(job("running"));
    let ended!: Promise<Job | null>;
    act(() => { ended = editor.runJob("Make the MP4", async () => job("queued")); });
    await act(() => vi.advanceTimersByTimeAsync(11 * 60_000));
    expect(await ended).toBeNull();
    expect(editor.notice?.action?.label).toBe("Check again");
  });
});
