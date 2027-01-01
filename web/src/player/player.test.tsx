// jsdom cannot decode video: play, pause and media events here are simulations.
// Real playback is proven in a browser, not in this file.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import theatre from "../../../fixtures/theatre.json";
import { api } from "../api/client";
import { projectFixture, renderWithEditor, revisionFixture } from "../test/fixtures";
import { CutPlayer, type CutPlayerHandle } from "./CutPlayer";
import { SlotStrip } from "./SlotStrip";
import { Timeline } from "./Timeline";

const play = vi.fn(async () => {});
const pause = vi.fn();
beforeEach(() => {
  play.mockReset().mockImplementation(async () => {});
  pause.mockReset();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(pause);
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const project = projectFixture();
const shots = (...ids: string[]) => ids.map((id) => project.clips.find((c) => c.id === id)!);
const cut = shots("C03", "C05", "C06", "C08", "C10");

const front = (root: HTMLElement) => root.querySelector<HTMLVideoElement>('video[aria-hidden="false"]')!;
const back = (root: HTMLElement) => root.querySelector<HTMLVideoElement>('video[aria-hidden="true"]')!;
const bar = () => screen.getByRole("slider");

describe("CutPlayer (simulated media)", () => {
  it("preloads the next shot and moves to it when a shot ends", async () => {
    const onSlot = vi.fn();
    const { container } = render(<CutPlayer label="Current cut" clips={cut} onSlot={onSlot} />);
    expect(front(container).getAttribute("src")).toBe(cut[0]!.proxy_url);
    const preloaded = back(container);
    expect(preloaded.getAttribute("src")).toBe(cut[1]!.proxy_url);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Play" })));
    await act(async () => fireEvent.ended(front(container)));
    expect(front(container)).toBe(preloaded);
    expect(back(container).getAttribute("src")).toBe(cut[2]!.proxy_url);
    expect(screen.getByText("Shot 2 of 5: Dance wide")).toBeInTheDocument();
    expect(bar()).toHaveValue("4000");
    expect(onSlot).toHaveBeenLastCalledWith(1);
  });

  it("maps absolute time to the right slot and takes time from media events", () => {
    const { container } = render(<CutPlayer label="Current cut" clips={cut} />);
    fireEvent.change(bar(), { target: { value: "9500" } });
    expect(screen.getByText("Shot 3 of 5: Dance close")).toBeInTheDocument();
    expect(front(container).currentTime).toBeCloseTo(1.5);
    expect(bar()).toHaveAttribute("aria-valuetext", "9 seconds of 20, Dance close");
    front(container).currentTime = 2;
    fireEvent.timeUpdate(front(container));
    expect(bar()).toHaveValue("10000");
  });

  it("holds the last frame at exactly 20 s, then replays from the start", async () => {
    const ref = createRef<CutPlayerHandle>();
    const { container } = render(<CutPlayer label="Current cut" clips={cut} ref={ref} />);
    await act(async () => ref.current!.seek(20000));
    expect(screen.getByText("Shot 5 of 5: Trophy")).toBeInTheDocument();
    expect(front(container).currentTime).toBeCloseTo(4 - 1 / 30);
    expect(screen.getAllByText("0:20")).toHaveLength(2);
    expect(play).not.toHaveBeenCalled();
    fireEvent.timeUpdate(front(container));
    expect(bar()).toHaveValue("20000");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Play" })));
    expect(screen.getByText("Shot 1 of 5: Doors open")).toBeInTheDocument();
    expect(bar()).toHaveValue("0");
    expect(play).toHaveBeenCalled();
  });

  it("shows a Play button when the browser rejects play()", async () => {
    play.mockRejectedValue(new DOMException("no", "NotAllowedError"));
    render(<CutPlayer label="Current cut" clips={cut} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Play" })));
    expect(screen.getByRole("button", { name: "Play current cut" })).toBeInTheDocument();
  });

  it("stops, names the shot and offers Retry when a source fails", () => {
    const { container } = render(<CutPlayer label="Current cut" clips={cut} />);
    fireEvent.error(back(container));
    expect(screen.getByRole("alert")).toHaveTextContent("“Dance wide” cannot be played.");
    expect(screen.getByRole("button", { name: "Play" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("refuses a withdrawn shot and drops the old video elements when the cut changes", () => {
    const { container, rerender } = render(<CutPlayer label="Current cut" clips={cut} />);
    const old = front(container);
    const withdrawn = { ...cut[2]!, status: "withdrawn" as const, proxy_url: null };
    rerender(<CutPlayer label="Current cut" clips={[cut[0]!, cut[1]!, withdrawn]} />);
    expect(old.isConnected).toBe(false);
    expect(screen.getByRole("alert")).toHaveTextContent("“Dance close” cannot be played.");
  });

  it("pauses the other player when one starts", async () => {
    render(
      <>
        <CutPlayer label="Cut A" clips={cut} />
        <CutPlayer label="Cut B" clips={cut} />
      </>,
    );
    const [a, b] = screen.getAllByRole("button", { name: "Play" });
    await act(async () => fireEvent.click(a!));
    await act(async () => fireEvent.click(b!));
    expect(screen.getAllByRole("button", { name: "Pause" })).toHaveLength(1);
    expect(screen.getByRole("group", { name: "Cut B" })).toContainElement(screen.getByRole("button", { name: "Pause" }));
  });
});

describe("SlotStrip", () => {
  it("shows timecodes, marks in words, and buttons only when picking is possible", () => {
    const onPick = vi.fn();
    const { rerender } = render(<SlotStrip label="Cut" clips={cut} marks={{ C05: "Added" }} activeIndex={1} onPick={onPick} />);
    for (const t of ["0:00", "0:04", "0:08", "0:12", "0:16"]) expect(screen.getByText(t)).toBeInTheDocument();
    const second = screen.getByRole("button", { name: /Dance wide/ });
    expect(second).toHaveAttribute("aria-current", "true");
    expect(second).toHaveTextContent("Added");
    fireEvent.click(second);
    expect(onPick).toHaveBeenCalledWith(1);
    rerender(<SlotStrip label="Cut" clips={cut} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("Timeline", () => {
  const show = (p = projectFixture(), overrides = {}) =>
    renderWithEditor(<Timeline project={p} onPick={() => {}} activeIndex={0} />, { project: p, ...overrides });

  it("shows Q, mean Q, total time and why each shot is in", () => {
    show();
    expect(screen.getByText("94.4")).toBeInTheDocument();
    expect(screen.getByText("0:20")).toBeInTheDocument();
    expect(screen.getByText("Q 100")).toBeInTheDocument();
    expect(screen.getByText("Quality rank 1 of 12")).toBeInTheDocument();
    expect(screen.getAllByText("Not locked")).toHaveLength(5);
  });

  it("locks a shot and drafts only when asked, keeping locks", async () => {
    const draft = vi.spyOn(api, "draft").mockResolvedValue(projectFixture());
    const revise = vi.spyOn(api, "revise").mockResolvedValue(projectFixture());
    const p = projectFixture({ revisions: [revisionFixture({ locks: ["C06"] })] });
    show(p);
    expect(draft).not.toHaveBeenCalled();
    expect(screen.getByText("Locked by you")).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Lock Dance wide" })));
    expect(revise).toHaveBeenCalledWith("p1", expect.anything(), { operation: "lock", clip_id: "C05" });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Draft again" })));
    expect(draft).toHaveBeenCalledWith("p1", expect.anything(), ["C06"]);
  });

  it("offers the first draft and hands a refusal to run(), whose notice shows it", async () => {
    const message = "Four shots are ready. Five are needed.";
    vi.spyOn(api, "draft").mockRejectedValue(new Error(message));
    const p = projectFixture({ head_id: null, revisions: [] });
    const refused = vi.fn();
    show(p, { run: vi.fn((_l, write) => write({ base_version: 2, request_id: "x" }).catch((e: Error) => (refused(e.message), null))) });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Make the first draft" })));
    expect(refused).toHaveBeenCalledWith(message);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("releases the lock on an unavailable shot and drafts with the rest", async () => {
    const draft = vi.spyOn(api, "draft").mockResolvedValue(projectFixture());
    const p = projectFixture({ revisions: [revisionFixture({ locks: ["C05", "C06"], blocked_ids: ["C06"] })] });
    show(p);
    expect(screen.getByRole("alert")).toHaveTextContent("“Dance close” is unavailable");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Release its lock and draft again" })));
    expect(draft).toHaveBeenCalledWith("p1", expect.anything(), ["C05"]);
  });

  it("highlights and announces the changed slot", () => {
    const { editor } = show(projectFixture(), { changedId: "C06" });
    expect(editor.announce).toHaveBeenCalledWith("Slot 3 changed: Dance close");
  });

  it("maps the theatre sample's five shots to their time slots", () => {
    const ids = ["T01", "T03", "T05", "T06", "T08"];
    const base = project.clips[0]!;
    const clips = theatre.clips.map((c) => ({ ...base, id: c.id, title: c.title, thumbnail_url: `/api/${c.id}.jpg` }));
    const p = projectFixture({ clips, revisions: [revisionFixture({ clip_ids: ids })] });
    show(p);
    const buttons = screen.getAllByRole("button", { name: /Still from/ });
    expect(buttons.map((b) => b.querySelector("time")!.textContent)).toEqual(["0:00", "0:04", "0:08", "0:12", "0:16"]);
    ids.forEach((id, i) => expect(buttons[i]).toHaveTextContent(clips.find((c) => c.id === id)!.title));
  });
});
