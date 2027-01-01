import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import draft from "../test/examples/06-first-draft.json";
import options from "../test/examples/07-options.json";
import swap from "../test/examples/09-swap.json";
import type { Options, Project } from "../api/types";
import { EditorContext, useEditor, type Comparison, type Editor } from "../state/editor";
import { EditorProvider, LAST_PROJECT } from "../state/EditorProvider";
import { CompareView } from "./CompareView";

const play = vi.fn();
vi.mock("../player/CutPlayer", async () => {
  const { useImperativeHandle } = await import("react");
  return {
    CutPlayer: ({ label, ref }: { label: string; ref?: React.Ref<unknown> }) => {
      useImperativeHandle(ref, () => ({ play: (ms?: number) => play(label, ms), pause() {}, seek() {} }));
      return <div role="group" aria-label={label} />;
    },
  };
});

const start = draft.response.body as unknown as Project;
const choices = options.response.body as unknown as Options;
let reply: Options;
let calls: { method: string; url: string; body: string }[];
const announce = vi.fn();
const refresh = vi.fn(async () => {});
let applied: Promise<Response> | null;
let change: (p: Project) => void;

beforeEach(() => {
  reply = structuredClone(choices);
  calls = [];
  applied = null;
  vi.clearAllMocks();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push({ method, url: String(url), body: String(init?.body ?? "") });
    if (method !== "GET") return applied ?? Response.json(swap.response.body, { status: 201 });
    return Response.json(reply);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Harness({ initial }: { initial: Project }) {
  const [project, setProject] = useState(initial);
  const [comparison, compare] = useState<Comparison | null>({ incoming: "C01", pinned: [] });
  change = setProject;
  const editor = {
    project, comparison, compare, announce, refresh, pending: null,
    run: async (_label: string, write: (m: { base_version: number; request_id: string }) => Promise<Project>) => {
      const next = await write({ base_version: project.state_version, request_id: "t-1" });
      setProject(next);
      return next;
    },
  } as unknown as Editor;
  return (
    <EditorContext.Provider value={editor}>
      {comparison ? <CompareView project={project} comparison={comparison} /> : <p>closed</p>}
      <button id="undo">Undo</button>
    </EditorContext.Provider>
  );
}
const open = async (project = start) => {
  render(<Harness initial={project} />);
  await act(async () => {});
};
const side = (letter: "A" | "B") => within(screen.getByRole("region", { name: new RegExp(`^${letter}: remove`) }));
const writes = () => calls.filter((c) => c.method !== "GET");

test("pins the first and last ranked choices and states what each costs", async () => {
  await open();
  expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Bring back Projector repair: what do you give up?");
  expect(side("A").getByRole("heading")).toHaveTextContent("Dance close");
  expect(side("A").getByText("Dance stays in Dance wide")).toBeInTheDocument();
  expect(side("A").getByText("86.4")).toBeInTheDocument();
  expect(side("A").getByText("4/4")).toBeInTheDocument();
  expect(side("A").getByText("20 seconds")).toBeInTheDocument();
  expect(side("B").getByText("Loses the only Reaction")).toBeInTheDocument();
  expect(side("B").getByText("86.8")).toBeInTheDocument();
  expect(side("B").getByText("3/4")).toBeInTheDocument();
  expect(screen.getByRole("list", { name: "Current cut" })).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: /^Pin removal of .* as A$/ })).toHaveLength(5);
});

test("comparing, pinning and replaying write nothing", async () => {
  await open();
  const pinAsA = screen.getByRole("button", { name: `Pin removal of Applause as A` });
  fireEvent.click(pinAsA);
  // B was applause, so the two pins swap and never match.
  expect(side("A").getByRole("heading")).toHaveTextContent("Applause");
  expect(side("B").getByRole("heading")).toHaveTextContent("Dance close");
  const slot = choices.options[4]!.clip_ids.indexOf("C01");
  fireEvent.click(screen.getByRole("button", { name: "Replay the change in A" }));
  expect(play).toHaveBeenCalledWith("Cut A", Math.max(0, slot * 4000 - 1000));
  expect(writes()).toEqual([]);
});

test("a double click applies once, then focuses Undo and says what went", async () => {
  await open();
  let release!: (r: Response) => void;
  applied = new Promise((resolve) => { release = resolve; });
  const button = screen.getByRole("button", { name: "Apply A" });
  fireEvent.click(button);
  fireEvent.click(button);
  await act(async () => release(Response.json(swap.response.body, { status: 201 })));
  await act(() => new Promise((r) => setTimeout(r, 10)));
  expect(writes()).toHaveLength(1);
  expect(JSON.parse(writes()[0]!.body)).toMatchObject({ operation: "swap", incoming: "C01", outgoing: "C06", base_version: 3 });
  expect(screen.getByText("closed")).toBeInTheDocument();
  expect(announce).toHaveBeenCalledWith("Applied A. Removed Dance close. No activity lost.");
  expect(announce).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Undo" })).toHaveFocus();
});

test("closes and explains when the project moves underneath", async () => {
  await open();
  await act(async () => change({ ...start, state_version: 4 }));
  expect(screen.getByText("closed")).toBeInTheDocument();
  expect(announce).toHaveBeenCalledWith(expect.stringContaining("This cut changed"));
  expect(writes()).toEqual([]);
});

test("refreshes and blocks Apply when the choices come from a newer version", async () => {
  reply.state_version = 9;
  await open();
  expect(refresh).toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Apply A" })).toBeDisabled();
});

test("Escape keeps the current cut", async () => {
  await open();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.getByText("closed")).toBeInTheDocument();
  expect(announce).toHaveBeenCalledWith("Kept the current cut.");
  expect(writes()).toEqual([]);
});

test("one choice works alone", async () => {
  reply.options = reply.options.slice(0, 1);
  await open();
  expect(screen.getByRole("button", { name: "Apply A" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Apply B" })).not.toBeInTheDocument();
});

test("no choices says every shot is locked", async () => {
  reply.options = [];
  await open();
  expect(screen.getByText(/Every shot in the current cut is locked/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Apply/ })).not.toBeInTheDocument();
});

test("under the real provider, previewing only reads and a second tab's change closes it", async () => {
  localStorage.setItem(LAST_PROJECT, start.id);
  let server = start;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ method: init?.method ?? "GET", url: String(url), body: "" });
    return Response.json(String(url).includes("/options") ? reply : server);
  }));
  function Screen() {
    const { project, comparison, compare, notice } = useEditor();
    if (!project) return null;
    return (
      <>
        <button onClick={() => compare({ incoming: "C01", pinned: [] })}>open</button>
        {comparison && <CompareView project={project} comparison={comparison} />}
        <p>{notice?.message}</p>
      </>
    );
  }
  render(<EditorProvider><Screen /></EditorProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "open" }));
  await screen.findByRole("button", { name: "Apply A" });
  server = { ...start, state_version: 4 };
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(screen.queryByRole("button", { name: "Apply A" })).not.toBeInTheDocument();
  expect(screen.getByText(/comparison was closed/)).toBeInTheDocument();
  expect(writes()).toEqual([]);
  localStorage.clear();
});
