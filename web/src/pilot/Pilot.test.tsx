// Synthetic sessions against a faked engine. No study session has been run.
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "../api/client";
import { projectFixture, revisionFixture } from "../test/fixtures";
import type { Session, Store, Trial } from "./db";
import { Pilot } from "./Pilot";
import { buildRow } from "./protocol";

const FORBIDDEN = /missing|lost|\bgain|omission|recommend|rank|warning|compar|cover|consequence|removed|mean q/i;

function memory(...seed: Session[]): Store {
  const map = new Map(seed.map((s) => [s.id, structuredClone(s)]));
  return {
    all: async () => structuredClone([...map.values()]),
    add: async (s) => { if (map.has(s.id)) throw new Error("exists"); map.set(s.id, structuredClone(s)); },
    put: async (s) => { map.set(s.id, structuredClone(s)); },
    remove: async (id) => { map.delete(id); },
    clear: async () => map.clear(),
  };
}

const trial = (over: Partial<Trial> = {}): Trial => ({
  projectId: "p1", startedAt: Date.now() - 140_000, deadline: Date.now() + 100_000,
  draft: ["C03", "C05", "C06", "C08", "C10"],
  lastHead: { revision: "r1", clipIds: ["C03", "C05", "C06", "C08", "C10"], prioritiesKept: 3, urls: [] },
  proposal: null, predicted: null, actual: null, row: null, code: null, ...over,
});
// ID 01 starts with Standard, ID 03 with Missing Cut.
const session = (id: string, over: Partial<Trial> = {}): Session => ({ id, trials: [trial(over)], observation: null, done: false });
const saved = async (store: Store) => (await store.all())[0]!.trials[0]!;

const option = (outgoing: string, lost: string[]) => ({
  incoming: "C01", outgoing, clip_ids: ["C01", "C03", "C05", "C08", "C10"], gained: ["repair"], lost,
  rank: [0, 0, 0, outgoing] as [number, number, number, string], priority_count: 4, mean_q: 86.4,
});

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  history.replaceState(null, "", "/#/pilot");
  vi.spyOn(api, "getProject").mockResolvedValue(projectFixture());
  vi.spyOn(api, "options").mockResolvedValue({ state_version: 2, head_id: "r1", incoming: "C01", options: [option("C06", []), option("C08", ["reaction"])] });
  vi.spyOn(api, "revise").mockResolvedValue(projectFixture({ head_id: "r2", revisions: [revisionFixture({ id: "r2", clip_ids: ["C01", "C03", "C05", "C08", "C10"] })] }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function propose() {
  const add = await screen.findByRole("group", { name: "Source to add" });
  const [first] = within(add).getAllByRole("radio");
  await userEvent.click(first!);
  await userEvent.click(within(screen.getByRole("group", { name: "Shot to replace" })).getByRole("radio", { name: /Dance close/i }));
  await userEvent.click(screen.getByRole("button", { name: "Propose swap" }));
}

test("consent gates practice, and an ID that already has a record is refused", async () => {
  const store = memory({ id: "01", trials: [], observation: null, done: true });
  render(<Pilot store={store} />);
  const go = await screen.findByRole("button", { name: "Start practice" });
  expect(go).toBeDisabled();
  await userEvent.click(screen.getByRole("checkbox"));
  await userEvent.click(go);
  await userEvent.click(screen.getByRole("button", { name: "Finish practice" }));
  await userEvent.type(screen.getByRole("textbox"), "01");
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("already has a record");
  expect(await store.all()).toHaveLength(1);
});

test("a refresh resumes with the same end time and nothing preselected", async () => {
  const store = memory(session("01"));
  render(<Pilot store={store} />);
  expect(await screen.findByText(/^1:(40|39)$/)).toBeInTheDocument();
  await screen.findByRole("group", { name: "Source to add" });
  expect(screen.queryAllByRole("radio").filter((r) => (r as HTMLInputElement).checked)).toHaveLength(0);
});

test("time out takes the last saved cut, flags it and leaves the prediction NA", async () => {
  vi.mocked(api.getProject).mockRejectedValue(new Error("down"));
  const store = memory(session("01", { deadline: Date.now() - 1 }));
  render(<Pilot store={store} />);
  await waitFor(async () => expect((await saved(store)).row).toMatchObject({
    timed_out: "true", elapsed_seconds: "240", final_revision: "r1", priorities_kept: "3", decision: "kept", prediction_correct: "NA",
  }));
});

test("Standard: slots in timeline order, and no cue anywhere in the markup before or after predicting", async () => {
  const store = memory(session("01"));
  const { container } = render(<Pilot store={store} />);
  await screen.findByRole("group", { name: "Source to add" });
  expect(container.innerHTML).not.toMatch(FORBIDDEN);
  const order = () => within(screen.getByRole("group", { name: "Shot to replace" })).getAllByRole("radio").map((r) => r.closest("label")!.textContent);
  const timeline = order();
  expect(timeline).toHaveLength(5);

  await propose();
  expect(screen.getByRole("group", { name: "Which activities, if any, would disappear?" })).toBeInTheDocument();
  expect(api.options).not.toHaveBeenCalled();
  expect(container.innerHTML).not.toMatch(FORBIDDEN);
  await userEvent.click(screen.getByRole("checkbox", { name: "Reaction" })); // wrong: the engine says nothing is lost for C06
  await userEvent.click(screen.getByRole("button", { name: "Save answer" }));

  await waitFor(() => expect(screen.getByRole("button", { name: "Apply swap" })).toBeEnabled());
  expect(container.innerHTML).not.toMatch(FORBIDDEN);
  expect(order()).toEqual(timeline);
  await userEvent.click(screen.getByRole("button", { name: "Apply swap" }));
  await userEvent.click(await screen.findByRole("button", { name: "Finish with this cut" }));
  await waitFor(async () => expect((await saved(store)).row).toMatchObject({
    condition: "standard", outgoing: "C06", predicted_lost: "reaction", actual_lost: "None", prediction_correct: "0", timed_out: "false",
  }));
});

test("Missing Cut: consequences and ranking appear only after the answer is saved", async () => {
  const store = memory(session("03"));
  const { container } = render(<Pilot store={store} />);
  await screen.findByRole("group", { name: "Source to add" });
  expect(container.innerHTML).toContain("Missing: Repair");
  expect(container.innerHTML).not.toMatch(/recommended|Last shot lost/);
  await propose();
  expect(container.innerHTML).not.toMatch(/recommended|Last shot lost/);
  await userEvent.click(screen.getByRole("checkbox", { name: "None" }));
  await userEvent.click(screen.getByRole("button", { name: "Save answer" }));
  expect(await screen.findByText(/\(recommended\)/)).toBeInTheDocument();
  expect(screen.getByRole("group", { name: "Cut with this swap" })).toBeInTheDocument();
  expect((await saved(store))).toMatchObject({ predicted: [], actual: [] });
});

test("raters see only a neutral code; export and confirmed deletion work from the records screen", async () => {
  const row = buildRow({
    id: "03", order: 0, startedAt: 0, endedAt: 60_000, timedOut: false, draft: ["C03"],
    final: { revision: "r1", clipIds: ["C03"], prioritiesKept: 3 }, proposal: null, predicted: null, actual: null,
  });
  const store = memory({ ...session("03", { row, code: "P-TEST", lastHead: { revision: "r1", clipIds: ["C03"], prioritiesKept: 3, urls: ["/api/x.mp4"] } }), done: true });
  history.replaceState(null, "", "/?study=pacing#/pilot");
  const first = render(<Pilot store={store} />);
  await userEvent.click(await screen.findByRole("radio", { name: "Rater 1" }));
  await userEvent.selectOptions(screen.getByRole("combobox", { name: /P-TEST/ }), "4");
  await userEvent.click(screen.getByRole("radio", { name: "Rater 2" }));
  expect(screen.getByRole("combobox")).toHaveValue("NA"); // the other rating stays hidden
  await userEvent.selectOptions(screen.getByRole("combobox"), "5");
  expect(first.container.innerHTML).not.toMatch(/standard|missing|fest|theatre|session/i);
  await waitFor(async () => expect((await saved(store)).row).toMatchObject({ pace_1: "4", pace_2: "5", pace_mean: "4.5" }));
  cleanup();

  history.replaceState(null, "", "/?study=records#/pilot");
  render(<Pilot store={store} />);
  expect(await screen.findByRole("button", { name: "Export CSV" })).toBeEnabled();
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
  await userEvent.click(screen.getByRole("button", { name: "Delete all study records" }));
  expect(await store.all()).toHaveLength(1);
  await userEvent.click(screen.getByRole("button", { name: "Delete all study records" }));
  expect(await screen.findByText(/No finished tasks/)).toBeInTheDocument();
  expect(confirm).toHaveBeenCalledTimes(2);
});

test("focus moves to each new step's heading, but not on first load", async () => {
  render(<Pilot store={memory()} />);
  const focused = async (name: string | RegExp) => waitFor(() => expect(screen.getByRole("heading", { name })).toHaveFocus());
  await screen.findByRole("heading", { name: "Editing study" });
  expect(document.body).toHaveFocus();
  await userEvent.click(screen.getByRole("checkbox"));
  await userEvent.click(screen.getByRole("button", { name: "Start practice" }));
  await focused("Practice");
  await userEvent.click(screen.getByRole("button", { name: "Finish practice" }));
  await focused("Your number");
  await userEvent.type(screen.getByRole("textbox"), "01");
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await focused("Task 1 of 2");
  vi.spyOn(api, "openSample").mockResolvedValue(projectFixture());
  vi.spyOn(api, "draft").mockResolvedValue(projectFixture());
  await userEvent.click(screen.getByRole("button", { name: "Start task 1" }));
  await screen.findByRole("group", { name: "Source to add" });
  await focused("Task 1 of 2");
  await propose();
  await userEvent.click(screen.getByRole("checkbox", { name: "None" }));
  await userEvent.click(screen.getByRole("button", { name: "Save answer" }));
  await focused("Replace a shot");
  await userEvent.click(screen.getByRole("button", { name: "Finish with this cut" }));
  await focused("Task 2 of 2");
});

test("a time out is said in words on the next step", async () => {
  render(<Pilot store={memory(session("01", { deadline: Date.now() - 1 }))} />);
  expect(await screen.findByText("Time is up. Your last saved cut was kept.")).toHaveAttribute("role", "status");
});

test("the participant's first screen links to no records or ratings", async () => {
  render(<Pilot store={memory()} />);
  await screen.findByRole("button", { name: "Start practice" });
  expect(screen.queryAllByRole("link")).toHaveLength(0);
});

test("a failed read of the choices says so, and Try again recovers", async () => {
  vi.mocked(api.options).mockRejectedValueOnce(new Error("down"));
  render(<Pilot store={memory(session("03", { proposal: { incoming: "C01", outgoing: "C06" }, predicted: [], actual: [] }))} />);
  const add = await screen.findByRole("group", { name: "Source to add" });
  await userEvent.click(within(add).getAllByRole("radio")[0]!);
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("The swap could not be read.");
  expect(alert.textContent).not.toMatch(FORBIDDEN);
  expect(within(add).getAllByRole("radio")[0]).toBeChecked();
  await userEvent.click(within(alert).getByRole("button", { name: "Try again" }));
  expect(await screen.findByText(/\(recommended\)/)).toBeInTheDocument();
});
