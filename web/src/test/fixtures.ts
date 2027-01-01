// Test data only, built from the frozen festival dataset. Nothing in the app may import this file.
import { render } from "@testing-library/react";
import { createElement, type ReactElement } from "react";
import fest from "../../../fixtures/fest.json";
import type { Clip, Coverage, Project, Revision } from "../api/types";
import { EditorContext, type Editor } from "../state/editor";

const HEAD = ["C03", "C05", "C06", "C08", "C10"];

function clipFixture(source: (typeof fest.clips)[number]): Clip {
  const base = `/api/projects/p1/clips/${source.id}/media/v-${source.id}`;
  const { clarity, stability, framing } = source.ratings;
  return {
    id: source.id, title: source.title, source_order: source.source_order, media_version: `v-${source.id}`,
    media_kind: "illustration", first_frame: 0, frame_count: 120, status: "ready", reason: null,
    rights: { local: true, external: false, public: false },
    review: { proposal: null, confirmed_tags: source.confirmed_tags, basis: "Prepared sample label", organiser_note: "", status: "confirmed" },
    ratings: source.ratings, q: 10 * clarity + 6 * stability + 4 * framing, eligible: true,
    proxy_url: `${base}/proxy.mp4`, thumbnail_url: `${base}/thumb.jpg`,
    frames: [500, 2000, 3500].map((ms) => ({ ms, url: `${base}/${ms}.jpg` })), note: "",
  };
}

export function revisionFixture(overrides: Partial<Revision> = {}): Revision {
  const clip_ids = overrides.clip_ids ?? HEAD;
  return {
    id: "r1", parent_id: null, clip_ids, locks: [],
    action: { type: "draft", in: null, out: null, clip_id: null, restored_id: null },
    state_at_save: 2, media_versions: Object.fromEntries(clip_ids.map((id) => [id, `v-${id}`])), blocked_ids: [],
    ...overrides,
  };
}

const coverage: Coverage = {
  covered: ["award", "dance", "reaction"], missing: ["repair"], other_missing: ["curtain", "packdown", "welcome"],
  candidates: { curtain: ["C11"], packdown: ["C12"], repair: ["C01"], welcome: ["C04"] },
  unresolved_ids: [], other_angle_ids: ["C02", "C07", "C09"], priority_count: 3, priority_total: 4, mean_q: 94.4,
};

/** The reviewed festival with its first draft, as the engine returns it. A fresh copy every time. */
export function projectFixture(overrides: Partial<Project> = {}): Project {
  return structuredClone({
    id: "p1", name: "Campus festival", fps: 30, target_frames: 600,
    priorities: ["repair", "dance", "reaction", "award"], state_version: 2, head_id: "r1", approved_revision_id: null,
    clips: fest.clips.map(clipFixture), revisions: [revisionFixture()], coverage, undo_target_id: null,
    ...overrides,
  });
}

/** An editor whose writes really call the function they are given, with a fixed mutation. */
export function editorFixture(overrides: Partial<Editor> = {}): Editor {
  const project = overrides.project === undefined ? projectFixture() : overrides.project;
  const m = { base_version: project?.state_version ?? 1, request_id: "test-request" };
  return {
    project, connection: "ok", pending: null, notice: null, selectedId: null, comparison: null, changedId: null,
    dismiss: vi.fn(), openProject: vi.fn(async () => {}), closeProject: vi.fn(), refresh: vi.fn(async () => {}),
    run: vi.fn((_label, write) => write(m)), runJob: vi.fn((_label, start) => start(m)),
    select: vi.fn(), compare: vi.fn(), announce: vi.fn(),
    ...overrides,
  };
}

/** Renders with a fake editor and returns it beside the usual queries, so a test can check what was called. */
export function renderWithEditor(ui: ReactElement, overrides: Partial<Editor> = {}) {
  const editor = editorFixture(overrides);
  return { editor, ...render(ui, { wrapper: ({ children }) => createElement(EditorContext, { value: editor }, children) }) };
}
