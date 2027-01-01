// What every screen may use. Lt. Ledger implements EditorProvider in EditorProvider.tsx.
import { createContext, useContext } from "react";
import type { Clip, Job, Mutation, Project, Revision } from "../api/types";

export interface Notice {
  kind: "error" | "conflict" | "info";
  message: string;
  /** Label and handler of the one useful next step, for example Retry. */
  action?: { label: string; run: () => void };
}
export interface Comparison { incoming: string; pinned: string[] }

export interface Editor {
  project: Project | null;
  /** "unreachable" means the local engine did not answer. It is not the same as working offline. */
  connection: "checking" | "ok" | "unreachable";
  /** Label of the write in flight, or null. Only one runs at a time; disable controls while it is set. */
  pending: string | null;
  notice: Notice | null;
  dismiss: () => void;

  openProject: (id: string) => Promise<void>;
  closeProject: () => void;
  refresh: () => Promise<void>;
  /**
   * Run one write. Adds base_version and a fresh request_id, repeats a dropped request once with the SAME id,
   * swaps in the returned project, and returns it. On stale_version it refreshes, closes the comparison, keeps
   * form text alone and returns null. Any other failure becomes a notice and returns null.
   */
  run: (label: string, write: (m: Mutation) => Promise<Project>) => Promise<Project | null>;
  /** Same rules, for the writes that answer with a Job. Resolves when the job ends, after the project is refreshed. */
  runJob: (label: string, start: (m: Mutation) => Promise<Job>, onProgress?: (job: Job) => void) => Promise<Job | null>;

  /** The source shown in the right panel. */
  selectedId: string | null;
  select: (clipId: string | null) => void;
  /** Open comparison. Any project change closes it. */
  comparison: Comparison | null;
  compare: (next: Comparison | null) => void;
  /** Slot that just changed, for the 180 ms highlight. */
  changedId: string | null;
  /** Say it in the polite live region. */
  announce: (message: string) => void;
}

export const EditorContext = createContext<Editor | null>(null);

export function useEditor(): Editor {
  const editor = useContext(EditorContext);
  if (!editor) throw new Error("useEditor needs EditorProvider");
  return editor;
}

export function headOf(project: Project): Revision | null {
  return project.revisions.find((r) => r.id === project.head_id) ?? null;
}
export function clipsOf(project: Project, ids: string[]): Clip[] {
  const byId = new Map(project.clips.map((clip) => [clip.id, clip]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}
