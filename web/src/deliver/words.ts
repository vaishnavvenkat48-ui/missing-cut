import type { Project, Revision } from "../api/types";

export const titleOf = (project: Project, id: string | null) =>
  project.clips.find((c) => c.id === id)?.title ?? id ?? "a shot";

/** A saved cut in words, named by what the person did. */
export function describe(project: Project, revision: Revision): string {
  const { action } = revision;
  switch (action.type) {
    case "draft": return revision.parent_id ? "Drafted a new cut" : "Drafted the first cut";
    case "swap": return `Swapped ${titleOf(project, action.out)} for ${titleOf(project, action.in)}`;
    case "lock": return `Locked ${titleOf(project, action.clip_id)}`;
    case "unlock": return `Unlocked ${titleOf(project, action.clip_id)}`;
    case "undo": {
      const restored = project.revisions.find((r) => r.id === action.restored_id);
      // Undo never targets another undo, so this recursion is one level deep.
      return restored && restored.action.type !== "undo" ? `Undid, back to “${describe(project, restored)}”` : "Undid a change";
    }
  }
}
