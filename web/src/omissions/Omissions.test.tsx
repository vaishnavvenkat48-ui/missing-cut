import { fireEvent, screen } from "@testing-library/react";
import type { Project } from "../api/types";
import { projectFixture, renderWithEditor, revisionFixture } from "../test/fixtures";
import { Omissions } from "./Omissions";

const show = (p: Project = projectFixture()) => renderWithEditor(<Omissions project={p} />, { project: p });
const withCoverage = (patch: Partial<Project["coverage"]>, overrides: Partial<Project> = {}) => {
  const p = projectFixture(overrides);
  p.coverage = { ...p.coverage, ...patch };
  return p;
};

describe("Omissions", () => {
  it("leads with the missing priority, keeps C01 apart from the other entry angle C02, and compares", () => {
    const { editor } = show();
    const headings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual(["Repair is not in this cut", "Other activities left out", "Other angles of what is already shown"]);
    const repair = screen.getByRole("heading", { name: "Repair is not in this cut" }).parentElement!;
    expect(repair).toHaveTextContent("Projector repair");
    expect(repair).not.toHaveTextContent("Entry queue");
    fireEvent.click(screen.getByRole("button", { name: "See what it would cost: Projector repair" }));
    expect(editor.compare).toHaveBeenCalledWith({ incoming: "C01", pinned: [] });
    expect(screen.getByRole("button", { name: "See what it would cost: Entry queue" })).toBeEnabled();
  });

  it("says when there is no brief", () => {
    show(withCoverage({ missing: [] }, { priorities: [] }));
    expect(screen.getByText(/^No brief set/)).toBeInTheDocument();
  });

  it("says when nothing is missing", () => {
    show(withCoverage({ missing: [] }));
    expect(screen.getByText("Every priority in your brief is in this cut.")).toBeInTheDocument();
  });

  it("says when no footage exists", () => {
    const p = withCoverage({ candidates: { repair: [] }, other_missing: [] });
    p.clips = p.clips.filter((c) => c.id !== "C01");
    show(p);
    expect(screen.getByText(/No shot in this project is confirmed as showing repair/)).toBeInTheDocument();
  });

  it("says an unreviewed shot may show it, never that it does, and opens review", () => {
    const p = withCoverage({ candidates: { repair: [] }, unresolved_ids: ["C01"], other_missing: [] });
    const c01 = p.clips.find((c) => c.id === "C01")!;
    c01.review = {
      ...c01.review, status: "pending", confirmed_tags: [],
      proposal: { suggestion: "repair", observation: "", evidence_ms: [], needs_review: true, source: "saved", model_id: null, prompt_version: "1" },
    };
    const { editor } = show(p);
    expect(screen.getByText(/No reviewed shot shows repair/)).toBeInTheDocument();
    expect(screen.getByText(/^May show repair/)).toBeInTheDocument();
    const headings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(headings.slice(0, 2)).toEqual(["Repair is not in this cut", "Waiting for review"]);
    expect(screen.queryByText(/^Shows repair/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Review this shot: Projector repair" }));
    expect(editor.select).toHaveBeenCalledWith("C01");
  });

  it("says when the only footage is not rated", () => {
    const p = withCoverage({ candidates: { repair: [] }, other_missing: [] });
    Object.assign(p.clips.find((c) => c.id === "C01")!, { ratings: null, q: null, eligible: false });
    show(p);
    expect(screen.getAllByText("This shot is not rated yet. Rate it to use it.")).not.toHaveLength(0);
  });

  it("with all shots locked says so, disables comparing and offers unlock", () => {
    const head = ["C03", "C05", "C06", "C08", "C10"];
    show(projectFixture({ revisions: [revisionFixture({ locks: head })] }));
    expect(screen.getByText("All 5 shots are locked, so nothing can be swapped in.")).toBeInTheDocument();
    for (const b of screen.getAllByRole("button", { name: /^See what it would cost/ })) expect(b).toBeDisabled();
    expect(screen.getByRole("button", { name: "Unlock Doors open", hidden: true })).toBeInTheDocument();
  });
});
