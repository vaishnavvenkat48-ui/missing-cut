// The only file that talks to the engine. Relative URLs, and every reply is checked before anyone sees it.
import type {
  Action, Clip, ClipPatch, Coverage, Frame, Job, Mutation, Option, Options, Project, ProjectSummary, Proposal,
  ProviderStatus, Ratings, Review, ReviewEvent, Revision, RevisionOperation, Rights,
} from "./types";

export class ApiError extends Error {
  override name = "ApiError";
  constructor(
    readonly code: string,
    message: string,
    /** http: the engine refused. offline: no answer arrived. malformed: an answer arrived that breaks the contract. */
    readonly kind: "http" | "offline" | "malformed",
    readonly currentVersion?: number,
  ) { super(message); }
}

/** Repeats a request once if its reply was lost. Safe for writes only because `write` sends the same request_id again. */
export async function repeatIfDropped<T>(write: () => Promise<T>): Promise<T> {
  try { return await write(); } catch (error) {
    if (error instanceof ApiError && error.kind === "offline") return write();
    throw error;
  }
}

// --- runtime checks ---------------------------------------------------------

type Check<T> = (value: unknown, at: string) => T;

function bad(at: string): never {
  throw new ApiError("malformed", `The local engine sent an answer this editor cannot read (${at}). Update both to the same version.`, "malformed");
}
const str: Check<string> = (v, at) => (typeof v === "string" ? v : bad(at));
const num: Check<number> = (v, at) => (typeof v === "number" && Number.isFinite(v) ? v : bad(at));
const int: Check<number> = (v, at) => (Number.isInteger(v) ? (v as number) : bad(at));
const bool: Check<boolean> = (v, at) => (typeof v === "boolean" ? v : bad(at));
// Media and downloads only ever come from this engine.
const url: Check<string> = (v, at) => (typeof v === "string" && v.startsWith("/api/") ? v : bad(at));
const one = <const T extends string | number | boolean>(...allowed: T[]): Check<T> =>
  (v, at) => (allowed.includes(v as T) ? (v as T) : bad(at));
const nullable = <T>(check: Check<T>): Check<T | null> => (v, at) => (v === null ? null : check(v, at));
const list = <T>(check: Check<T>): Check<T[]> =>
  (v, at) => (Array.isArray(v) ? v.map((item, i) => check(item, `${at}[${i}]`)) : bad(at));
const record = (v: unknown, at: string) =>
  (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : bad(at));
const map = <T>(check: Check<T>): Check<Record<string, T>> =>
  (v, at) => Object.fromEntries(Object.entries(record(v, at)).map(([key, item]) => [key, check(item, `${at}.${key}`)]));
const shape = <T>(fields: { [K in keyof T]-?: Check<T[K]> }): Check<T> => (v, at) => {
  const source = record(v, at);
  return Object.fromEntries(
    Object.entries<Check<unknown>>(fields).map(([key, check]) => [key, check(source[key], `${at}.${key}`)]),
  ) as T;
};

const ratings = shape<Ratings>({ clarity: int, stability: int, framing: int });
const rights = shape<Rights>({ local: bool, external: bool, public: bool });
const proposal = shape<Proposal>({
  suggestion: str, observation: str, evidence_ms: list(int), needs_review: one(true),
  source: one("saved", "gemini"), model_id: nullable(str), prompt_version: str,
});
const review = shape<Review>({
  proposal: nullable(proposal), confirmed_tags: list(str), basis: str, organiser_note: str,
  status: one("pending", "unsure", "confirmed"),
});
const clip = shape<Clip>({
  id: str, title: str, source_order: int, media_version: str, media_kind: one("illustration", "recording"),
  first_frame: int, frame_count: int, status: one("processing", "ready", "failed", "withdrawn"), reason: nullable(str),
  rights, review, ratings: nullable(ratings), q: nullable(int), eligible: bool,
  proxy_url: nullable(url), thumbnail_url: nullable(url), frames: list(shape<Frame>({ ms: int, url })), note: str,
});
const action = shape<Action>({
  type: one("draft", "swap", "lock", "unlock", "undo"), in: nullable(str), out: nullable(str),
  clip_id: nullable(str), restored_id: nullable(str),
});
const revision = shape<Revision>({
  id: str, parent_id: nullable(str), clip_ids: list(str), locks: list(str), action,
  state_at_save: int, media_versions: map(str), blocked_ids: list(str),
});
const coverage = shape<Coverage>({
  covered: list(str), missing: list(str), other_missing: list(str), candidates: map(list(str)),
  unresolved_ids: list(str), other_angle_ids: list(str), priority_count: int, priority_total: int, mean_q: nullable(num),
});
const project = shape<Project>({
  id: str, name: str, fps: one(30), target_frames: one(600), priorities: list(str), state_version: int,
  head_id: nullable(str), approved_revision_id: nullable(str), clips: list(clip), revisions: list(revision),
  coverage, undo_target_id: nullable(str),
});
const rank: Check<Option["rank"]> = (v, at) => {
  if (!Array.isArray(v) || v.length !== 4) bad(at);
  return [int(v[0], `${at}[0]`), int(v[1], `${at}[1]`), int(v[2], `${at}[2]`), str(v[3], `${at}[3]`)];
};
const options = shape<Options>({
  state_version: int, head_id: str, incoming: str,
  options: list(shape<Option>({
    incoming: str, outgoing: str, clip_ids: list(str), gained: list(str), lost: list(str),
    rank, priority_count: int, mean_q: num,
  })),
});
const job = shape<Job>({
  id: str, project_id: str, type: one("media", "analysis", "edl", "mp4"), clip_id: nullable(str), revision_id: nullable(str),
  status: one("queued", "running", "done", "failed", "cancelled"), error_code: nullable(str), message: str, output_url: nullable(url),
});
const items = <T>(check: Check<T>) => shape<{ items: T[] }>({ items: list(check) });

// --- transport --------------------------------------------------------------

const TIMEOUT_MS = 20_000;
const offline = () => new ApiError("offline", "The local engine did not answer.", "offline");

function read<T>(status: number, text: string, check: Check<T>): T {
  let body: unknown;
  try { body = JSON.parse(text); } catch { body = undefined; }
  if (status >= 200 && status < 300) return check(body, "reply");
  const error = (body as { error?: Record<string, unknown> } | undefined)?.error;
  if (typeof error?.code === "string" && typeof error.message === "string") {
    const version = error.current_version;
    throw new ApiError(error.code, error.message, "http", Number.isInteger(version) ? (version as number) : undefined);
  }
  // The dev proxy answers a bare 5xx when the engine is down. The engine itself always sends the error shape.
  throw status >= 500 ? offline() : new ApiError("malformed", `The local engine sent an unexpected answer (${status}).`, "malformed");
}

async function send<T>(method: string, path: string, check: Check<T>, body?: unknown, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let status: number, text: string;
  try {
    const response = await fetch(`/api${path}`, {
      method,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    status = response.status;
    text = await response.text();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw offline();
  }
  return read(status, text, check);
}

const at = (id: string, rest = "") => `/projects/${encodeURIComponent(id)}${rest}`;
const clipAt = (id: string, clipId: string, rest = "") => at(id, `/clips/${encodeURIComponent(clipId)}${rest}`);

export interface Upload { file: File; title: string; source_order: number; start_ms: number }

export const api = {
  health: (signal?: AbortSignal) => send("GET", "/health", shape<{ ok: true }>({ ok: one(true) }), undefined, signal),
  listProjects: (signal?: AbortSignal) =>
    send("GET", "/projects", items(shape<ProjectSummary>({ id: str, name: str, state_version: int })), undefined, signal),
  getProject: (id: string, signal?: AbortSignal) => send("GET", at(id), project, undefined, signal),
  createProject: (input: { request_id: string; name: string; priorities: string[] }) =>
    send("POST", "/projects", project, { ...input, fps: 30, target_frames: 600 }),
  openSample: (input: { request_id: string; key: "fest" | "theatre"; mode: "reviewed" | "guided" }) =>
    send("POST", "/samples", project, input),
  patchProject: (id: string, m: Mutation, patch: { name?: string; priorities?: string[] }) =>
    send("PATCH", at(id), project, { ...m, ...patch }),
  patchClip: (id: string, clipId: string, m: Mutation, patch: ClipPatch) =>
    send("PATCH", clipAt(id, clipId), project, { ...m, ...patch }),
  reviews: (id: string, clipId: string, signal?: AbortSignal) =>
    send("GET", clipAt(id, clipId, "/reviews"), items(shape<ReviewEvent>({ at: str, review })), undefined, signal),
  draft: (id: string, m: Mutation, locked_ids: string[]) => send("POST", at(id, "/draft"), project, { ...m, locked_ids }),
  options: (id: string, incoming: string, signal?: AbortSignal) =>
    send("GET", at(id, `/options?in=${encodeURIComponent(incoming)}`), options, undefined, signal),
  revise: (id: string, m: Mutation, operation: RevisionOperation) =>
    send("POST", at(id, "/revisions"), project, { ...m, ...operation }),
  approve: (id: string, m: Mutation, revision_id: string) => send("POST", at(id, "/approve"), project, { ...m, revision_id }),
  exportCut: (id: string, m: Mutation, input: { revision_id: string; format: "edl" | "mp4"; audience: "local" | "public" }) =>
    send("POST", at(id, "/exports"), job, { ...m, ...input }),
  job: (id: string, jobId: string, signal?: AbortSignal) =>
    send("GET", at(id, `/jobs/${encodeURIComponent(jobId)}`), job, undefined, signal),
  provider: (id: string, signal?: AbortSignal) =>
    send("GET", at(id, "/provider"), shape<ProviderStatus>({ available: bool, provider: one("gemini"), model_id: nullable(str) }), undefined, signal),
  /** Call only after the person has seen the three stills and agreed to send them. */
  analyse: (id: string, clipId: string, m: Mutation, input: { model_id: string; media_version: string }) =>
    send("POST", clipAt(id, clipId, "/analysis"), job, {
      ...m, provider: "gemini", ...input, evidence_ms: [500, 2000, 3500], consent: true,
    }),

  /** Call only after the person ticked the permission for this clip: this sends local_approved=true. */
  uploadClip: (id: string, m: Mutation, input: Upload, onProgress?: (fraction: number) => void) =>
    new Promise<Job>((resolve, reject) => {
      const form = new FormData();
      const fields = {
        base_version: m.base_version, request_id: m.request_id, title: input.title,
        source_order: input.source_order, start_ms: input.start_ms, local_approved: true,
      };
      for (const [name, value] of Object.entries(fields)) form.append(name, String(value));
      form.append("file", input.file);
      const xhr = new XMLHttpRequest(); // fetch cannot report upload progress
      xhr.open("POST", `/api${at(id, "/clips")}`);
      xhr.timeout = 600_000;
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
      xhr.onload = () => { try { resolve(read(xhr.status, xhr.responseText, job)); } catch (error) { reject(error); } };
      xhr.onerror = xhr.ontimeout = xhr.onabort = () => reject(offline());
      xhr.send(form);
    }),
};
