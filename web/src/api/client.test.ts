import { projectFixture, revisionFixture } from "../test/fixtures";
import { api, ApiError, repeatIfDropped } from "./client";

const m = { base_version: 2, request_id: "r-1" };
const job = { id: "j1", project_id: "p1", type: "mp4", clip_id: null, revision_id: "r1", status: "queued", error_code: null, message: "", output_url: null };
const review = projectFixture().clips[0]!.review;
const option = { incoming: "C01", outgoing: "C06", clip_ids: ["C01"], gained: ["repair"], lost: [], rank: [0, 0, -432, "C06"], priority_count: 4, mean_q: 86.4 };
const options = { state_version: 2, head_id: "r1", incoming: "C01", options: [option] };

function answer(body: unknown, status = 200) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
const sent = (fetch: ReturnType<typeof answer>) => {
  const [url, init] = fetch.mock.calls[0]!;
  return { url, method: init!.method, body: init!.body ? JSON.parse(init!.body as string) : undefined };
};
const failure = (promise: Promise<unknown>) => promise.then(() => { throw new Error("expected a failure"); }, (e: ApiError) => e);

afterEach(() => vi.unstubAllGlobals());

describe("each route sends the contract's request and returns the checked reply", () => {
  const project = projectFixture({ clips: [{ ...projectFixture().clips[0]!, ratings: null, q: null, proxy_url: null, review: {
    ...review, proposal: { suggestion: "unknown", observation: "x", evidence_ms: [500], needs_review: true, source: "saved", model_id: null, prompt_version: "1" },
  } }] });
  const cases: [string, () => Promise<unknown>, unknown, { method: string; url: string; body?: unknown }][] = [
    ["health", () => api.health(), { ok: true }, { method: "GET", url: "/api/health" }],
    ["listProjects", () => api.listProjects(), { items: [{ id: "p1", name: "Fest", state_version: 1 }] }, { method: "GET", url: "/api/projects" }],
    ["getProject", () => api.getProject("p/1"), project, { method: "GET", url: "/api/projects/p%2F1" }],
    ["createProject", () => api.createProject({ request_id: "r", name: "A", priorities: [] }), project,
      { method: "POST", url: "/api/projects", body: { request_id: "r", name: "A", priorities: [], fps: 30, target_frames: 600 } }],
    ["openSample", () => api.openSample({ request_id: "r", key: "fest", mode: "guided" }), project,
      { method: "POST", url: "/api/samples", body: { request_id: "r", key: "fest", mode: "guided" } }],
    ["patchProject", () => api.patchProject("p1", m, { priorities: [] }), project, { method: "PATCH", url: "/api/projects/p1", body: { ...m, priorities: [] } }],
    ["patchClip", () => api.patchClip("p1", "C01", m, { note: "n" }), project, { method: "PATCH", url: "/api/projects/p1/clips/C01", body: { ...m, note: "n" } }],
    ["reviews", () => api.reviews("p1", "C01"), { items: [{ at: "2026-01-01T09:00:00Z", review }] }, { method: "GET", url: "/api/projects/p1/clips/C01/reviews" }],
    ["draft", () => api.draft("p1", m, ["C05"]), project, { method: "POST", url: "/api/projects/p1/draft", body: { ...m, locked_ids: ["C05"] } }],
    ["options", () => api.options("p1", "C 1"), options, { method: "GET", url: "/api/projects/p1/options?in=C%201" }],
    ["revise", () => api.revise("p1", m, { operation: "swap", incoming: "C01", outgoing: "C06" }), project,
      { method: "POST", url: "/api/projects/p1/revisions", body: { ...m, operation: "swap", incoming: "C01", outgoing: "C06" } }],
    ["approve", () => api.approve("p1", m, "r1"), project, { method: "POST", url: "/api/projects/p1/approve", body: { ...m, revision_id: "r1" } }],
    ["exportCut", () => api.exportCut("p1", m, { revision_id: "r1", format: "mp4", audience: "local" }), job,
      { method: "POST", url: "/api/projects/p1/exports", body: { ...m, revision_id: "r1", format: "mp4", audience: "local" } }],
    ["job", () => api.job("p1", "j1"), job, { method: "GET", url: "/api/projects/p1/jobs/j1" }],
    ["provider", () => api.provider("p1"), { available: false, provider: "gemini", model_id: null }, { method: "GET", url: "/api/projects/p1/provider" }],
    ["analyse", () => api.analyse("p1", "C01", m, { model_id: "x", media_version: "v" }), { ...job, type: "analysis" },
      { method: "POST", url: "/api/projects/p1/clips/C01/analysis", body: { ...m, provider: "gemini", model_id: "x", media_version: "v", evidence_ms: [500, 2000, 3500], consent: true } }],
  ];
  it.each(cases)("%s", async (_name, call, reply, request) => {
    const fetch = answer(reply);
    expect(await call()).toEqual(reply);
    expect(sent(fetch)).toEqual(request);
  });
});

describe("malformed replies are refused, and the message says where", () => {
  const good = projectFixture();
  it.each<[string, unknown]>([
    ["not JSON", "<html>"],
    ["an array", []],
    ["reply.state_version", { ...good, state_version: "2" }],
    ["reply.state_version", { ...good, state_version: 2.5 }],
    ["reply.fps", { ...good, fps: 25 }],
    ["reply.head_id", { ...good, head_id: undefined }],
    ["reply.clips[0].rights.local", { ...good, clips: [{ ...good.clips[0], rights: { local: 1, external: false, public: false } }] }],
    ["reply.clips[0].status", { ...good, clips: [{ ...good.clips[0], status: "gone" }] }],
    ["reply.clips[0].proxy_url", { ...good, clips: [{ ...good.clips[0], proxy_url: "https://elsewhere.example/a.mp4" }] }],
    ["reply.revisions[0].action.type", { ...good, revisions: [revisionFixture({ action: { type: "wipe" } as never })] }],
    ["reply.coverage.mean_q", { ...good, coverage: { ...good.coverage, mean_q: "94.4" } }],
    ["reply.coverage.candidates.repair", { ...good, coverage: { ...good.coverage, candidates: { repair: null } } }],
  ])("%s", async (where, body) => {
    answer(body);
    const error = await failure(api.getProject("p1"));
    expect(error).toMatchObject({ name: "ApiError", kind: "malformed" });
    if (where.startsWith("reply")) expect(error.message).toContain(where);
  });
  it("an option with a short rank", async () => {
    answer({ ...options, options: [{ ...option, rank: [0, 0] }] });
    expect((await failure(api.options("p1", "C01"))).kind).toBe("malformed");
  });
});

describe("failures", () => {
  it("keeps the code, message and version of a 409", async () => {
    answer({ error: { code: "stale_version", message: "This cut changed.", current_version: 18 } }, 409);
    expect(await failure(api.draft("p1", m, []))).toMatchObject({ code: "stale_version", message: "This cut changed.", currentVersion: 18, kind: "http" });
  });
  it("calls a refused connection and the dev proxy's empty 500 offline", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    expect((await failure(api.health())).kind).toBe("offline");
    answer("", 500);
    expect((await failure(api.health())).kind).toBe("offline");
  });
  it("passes a caller's own abort through instead of calling it offline", async () => {
    const abort = new AbortController();
    vi.stubGlobal("fetch", vi.fn(async () => { abort.abort(); throw abort.signal.reason; }));
    expect((await failure(api.health(abort.signal))).name).toBe("AbortError");
  });
  it("repeats a dropped request once, never a refused one", async () => {
    const dropped = vi.fn().mockRejectedValue(new ApiError("offline", "", "offline"));
    await failure(repeatIfDropped(dropped));
    expect(dropped).toHaveBeenCalledTimes(2);
    const refused = vi.fn().mockRejectedValue(new ApiError("stale_version", "", "http"));
    await failure(repeatIfDropped(refused));
    expect(refused).toHaveBeenCalledTimes(1);
  });
});

it("uploads the contract's form fields and reports progress", async () => {
  const seen: { form?: FormData; url?: string } = {};
  vi.stubGlobal("XMLHttpRequest", class {
    upload: { onprogress?: (e: object) => void } = {};
    status = 202; responseText = JSON.stringify({ ...job, type: "media", clip_id: "C01", revision_id: null });
    onload?: () => void;
    open(_method: string, url: string) { seen.url = url; }
    send(form: FormData) {
      seen.form = form;
      this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 });
      this.onload?.();
    }
  });
  const progress = vi.fn();
  const file = new File(["x"], "a.mp4", { type: "video/mp4" });
  const made = await api.uploadClip("p1", m, { file, title: "A", source_order: 3, start_ms: 500 }, progress);
  expect(made.clip_id).toBe("C01");
  expect(progress).toHaveBeenCalledWith(0.25);
  expect(seen.url).toBe("/api/projects/p1/clips");
  const { file: posted, ...fields } = Object.fromEntries(seen.form!);
  expect((posted as File).name).toBe("a.mp4");
  expect(fields).toEqual({ base_version: "2", request_id: "r-1", title: "A", source_order: "3", start_ms: "500", local_approved: "true" });
});
