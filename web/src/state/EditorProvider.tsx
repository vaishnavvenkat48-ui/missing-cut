import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { api, ApiError, repeatIfDropped } from "../api/client";
import type { Job, Mutation, Project } from "../api/types";
import { EditorContext, headOf, type Editor, type Notice } from "./editor";

/** Only the ID is kept in the browser. Everything else lives in the engine. */
export const LAST_PROJECT = "missing-cut:last-project";
const WATCH_MS = 4_000;
const JOB_FIRST_MS = 300, JOB_SLOWEST_MS = 3_000, JOB_LIMIT_MS = 10 * 60_000;

type State = Pick<Editor, "project" | "connection" | "pending" | "notice" | "selectedId" | "comparison" | "changedId">
  & { spoken: { text: string; n: number } };

const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal.addEventListener("abort", () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
});

/** The one shot this change brought in, if exactly one slot changed. */
function slotChanged(before: Project, after: Project): string | null {
  const [was, now] = [headOf(before), headOf(after)];
  if (!was || !now || was.id === now.id) return null;
  const added = now.clip_ids.filter((id) => !was.clip_ids.includes(id));
  return added.length === 1 ? added[0]! : null;
}

function createStore() {
  let state: State = {
    project: null, connection: "checking", pending: null, notice: null,
    selectedId: null, comparison: null, changedId: null, spoken: { text: "", n: 0 },
  };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((tell) => tell()); };

  // Everything started for one project stops when another one opens.
  let scope = new AbortController();
  let writing: { label: string; done: Promise<unknown> } | null = null;
  /** Goes up when a write starts and again when it ends. */
  let writes = 0;
  let highlight: ReturnType<typeof setTimeout> | undefined;

  const announce = (text: string) => set({ spoken: { text, n: state.spoken.n + 1 } });
  const notify = (kind: Notice["kind"], message: string, action?: Notice["action"]) => set({ notice: { kind, message, action } });
  const isOpen = (id: string) => state.project?.id === id;

  /** The only way a project gets in. Older, replayed or foreign answers never replace a newer one. */
  function accept(next: Project, own = false) {
    const now = state.project;
    if (!now || now.id !== next.id || next.state_version < now.state_version) return;
    if (next.state_version === now.state_version) {
      // A note is saved without raising the version, because it never changes the cut.
      if (JSON.stringify(next) !== JSON.stringify(now)) set({ project: next });
      return;
    }
    const changedId = own ? slotChanged(now, next) : null;
    const closed = state.comparison !== null;
    set({
      project: next, comparison: null, changedId,
      selectedId: next.clips.some((c) => c.id === state.selectedId) ? state.selectedId : null,
    });
    if (changedId) {
      clearTimeout(highlight);
      highlight = setTimeout(() => set({ changedId: null }), 180);
    }
    if (closed && !own) notify("conflict", "This project changed, so the comparison was closed. Open it again to compare the latest cut.");
  }

  function leave(notice: Notice | null) {
    scope.abort();
    scope = new AbortController();
    localStorage.removeItem(LAST_PROJECT);
    set({ project: null, comparison: null, selectedId: null, changedId: null, pending: null, notice });
  }

  function enter(project: Project) {
    scope.abort();
    scope = new AbortController();
    localStorage.setItem(LAST_PROJECT, project.id);
    set({ project, connection: "ok", comparison: null, selectedId: null, changedId: null, pending: null, notice: null });
  }

  const gone: Notice = { kind: "error", message: "That project is no longer on this computer. Open another one or start a new one." };

  /** Failures of a read. Returns nothing: the screen shows the connection state or the notice. */
  function readFailed(error: unknown, signal: AbortSignal) {
    if (signal.aborted) return;
    if (!(error instanceof ApiError)) throw error;
    if (error.kind === "offline") return set({ connection: "unreachable" });
    set({ connection: "ok" });
    if (error.code === "not_found") return leave(gone);
    notify("error", error.message, { label: "Try again", run: () => void refresh() });
  }

  async function refresh(): Promise<void> {
    const { signal } = scope;
    try {
      if (state.project) {
        const before = writes;
        const next = await api.getProject(state.project.id, signal);
        if (signal.aborted) return;
        set({ connection: "ok" });
        // Read around a write, an equal version cannot show which answer is newer, so the write's own answer stays.
        if (before === writes || next.state_version !== state.project?.state_version) accept(next);
      } else await boot();
    } catch (error) { readFailed(error, signal); }
  }

  /** Reopen the last project, or just find out whether the engine is there. */
  async function boot() {
    const { signal } = scope;
    const last = localStorage.getItem(LAST_PROJECT);
    if (last) {
      const project = await api.getProject(last, signal);
      if (!signal.aborted) enter(project);
    } else {
      await api.health(signal);
      if (!signal.aborted) set({ connection: "ok" });
    }
  }

  async function openProject(id: string) {
    scope.abort();
    const { signal } = (scope = new AbortController());
    try {
      const project = await api.getProject(id, signal);
      if (!signal.aborted) enter(project);
    } catch (error) { readFailed(error, signal); }
  }

  /** One write, alone. A dropped reply is repeated once with the very same request. */
  async function send<T>(label: string, write: (m: Mutation) => Promise<T>, m: Mutation, projectId: string, again: () => void): Promise<T | null> {
    const focused = document.activeElement;
    writes++;
    const done = repeatIfDropped(() => write(m));
    const mine = (writing = { label, done });
    set({ pending: label, notice: null });
    try {
      const result = await done;
      if (isOpen(projectId)) set({ connection: "ok" });
      return result;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (!isOpen(projectId)) return null;
      await explain(label, error, again);
      return null;
    } finally {
      writes++;
      if (writing === mine) { writing = null; if (isOpen(projectId)) set({ pending: null }); }
      // Disabling the pressed button drops its focus to the page. Give it back unless something else took it.
      setTimeout(() => {
        if (document.activeElement === document.body && focused instanceof HTMLElement && focused.isConnected) focused.focus({ preventScroll: true });
      });
    }
  }

  async function explain(label: string, error: ApiError, again: () => void) {
    if (error.kind !== "http") {
      set({ connection: error.kind === "offline" ? "unreachable" : "ok" });
      return notify("error", error.kind === "offline"
        ? `“${label}” got no answer from the local engine, so it may not be saved. Retry is safe: it can only happen once.`
        : error.message, { label: "Retry", run: again });
    }
    await refresh(); // whatever was refused, this view may be behind
    if (!state.project) return;
    if (error.code === "stale_version") {
      set({ comparison: null });
      const latest = state.project.state_version >= (error.currentVersion ?? 0);
      notify("conflict", `This project changed since you last saw it, so “${label}” was not saved. Anything you typed is still here. ${
        latest ? "You are now looking at the latest version." : "Refresh to see the latest version."}`,
        latest ? undefined : { label: "Refresh", run: () => void refresh() });
    } else notify("error", error.message);
  }

  const mutation = (project: Project): Mutation => ({ base_version: project.state_version, request_id: crypto.randomUUID() });

  function run(label: string, write: (m: Mutation) => Promise<Project>, repeat?: Mutation): Promise<Project | null> {
    const project = state.project;
    if (!project) return Promise.resolve(null);
    if (writing) {
      // A second decision made on the same view would be stale by the time it is sent.
      notify("info", `Still saving “${writing.label}”. Try again in a moment.`);
      return Promise.resolve(null);
    }
    const m = repeat ?? mutation(project);
    return send(label, write, m, project.id, () => void run(label, write, m)).then((next) => {
      if (next) accept(next, true);
      return next;
    });
  }

  async function runJob(label: string, start: (m: Mutation) => Promise<Job>, onProgress?: (job: Job) => void, repeat?: Mutation): Promise<Job | null> {
    while (writing) await writing.done.catch(() => undefined);
    const project = state.project;
    if (!project) return null;
    const { signal } = scope;
    const m = repeat ?? mutation(project);
    let job = await send(label, start, m, project.id, () => void runJob(label, start, onProgress, m).then((ended) => {
      // The screen that asked has already been told null, so a late failure has to speak for itself.
      if (ended?.status === "failed") notify("error", ended.message);
    }));
    if (!job || signal.aborted) return null;
    const deadline = Date.now() + JOB_LIMIT_MS;
    let wait = JOB_FIRST_MS;
    try {
      // An import adds its clip at once, so show it while it is being prepared.
      if (job.type === "media") await refresh();
      while (job.status === "queued" || job.status === "running") {
        onProgress?.(job);
        if (Date.now() > deadline) {
          notify("error", `“${label}” is taking unusually long. Check again in a moment.`, { label: "Check again", run: () => void refresh() });
          return null;
        }
        await sleep(wait, signal);
        wait = Math.min(wait * 1.5, JOB_SLOWEST_MS);
        try {
          job = await api.job(project.id, job.id, signal);
          set({ connection: "ok" });
        } catch (error) {
          if (!(error instanceof ApiError) || error.kind !== "offline") throw error;
          set({ connection: "unreachable" }); // keep asking: the engine finishes jobs on its own
        }
      }
      onProgress?.(job);
      await refresh();
      return job;
    } catch (error) {
      if (signal.aborted) return null;
      if (!(error instanceof ApiError)) throw error;
      notify("error", error.message);
      return null;
    }
  }

  return {
    get: () => state,
    subscribe: (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; },
    /** First load. Returns the cleanup. */
    start: () => {
      scope = new AbortController();
      void refresh();
      return () => scope.abort();
    },
    actions: {
      dismiss: () => set({ notice: null }),
      openProject, refresh, run, runJob, announce,
      closeProject: () => leave(null),
      select: (selectedId: string | null) => set({ selectedId }),
      compare: (comparison: Editor["comparison"]) => set({ comparison }),
    },
  };
}

export function EditorProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createStore);
  const state = useSyncExternalStore(store.subscribe, store.get);
  useEffect(() => store.start(), [store]);

  useEffect(() => {
    const check = () => { if (!document.hidden) void store.actions.refresh(); };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => { window.removeEventListener("focus", check); document.removeEventListener("visibilitychange", check); };
  }, [store]);

  // Watch closely only when a change elsewhere matters now.
  const watch = state.comparison !== null || state.connection === "unreachable"
    || (state.project?.clips.some((c) => c.status === "processing") ?? false);
  useEffect(() => {
    if (!watch) return;
    const timer = setInterval(() => void store.actions.refresh(), WATCH_MS);
    return () => clearInterval(timer);
  }, [watch, store]);

  const editor = useMemo<Editor>(() => ({ ...state, ...store.actions }), [state, store]);
  return (
    <EditorContext value={editor}>
      {children}
      {/* The key makes a repeated message a new node, so it is read again. */}
      <div aria-live="polite" className="sr-only"><p key={state.spoken.n}>{state.spoken.text}</p></div>
    </EditorContext>
  );
}
