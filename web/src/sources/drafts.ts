// Text and choices typed but not yet saved. Outlives the panel, so switching source or closing a project keeps them.
import type { Ratings, Tag } from "../api/types";

export interface Draft { tags?: Tag[]; basis?: string; organiser?: string; note?: string; ratings?: Partial<Ratings> }

// shortcut: lives in memory, so a reload loses it after the browser's warning. Persist it if reviewers ask.
export const drafts = new Map<string, Draft>();
/** What was saved when each unsaved field was first touched, to notice a save made elsewhere meanwhile. */
export const startedFrom = new Map<string, unknown>();
export const draftKey = (projectId: string, clipId: string) => `${projectId}/${clipId}`;

export function editDraft(key: string, change: Draft) {
  const next = { ...drafts.get(key), ...change };
  for (const field of Object.keys(next) as (keyof Draft)[]) if (next[field] === undefined) delete next[field];
  if (Object.keys(next).length) drafts.set(key, next);
  else drafts.delete(key);
}

window.addEventListener("beforeunload", (event) => {
  if (drafts.size) event.preventDefault();
});
