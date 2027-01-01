import { api } from "../api/client";
import type { Project } from "../api/types";
import { clipsOf, useEditor } from "../state/editor";
import styles from "./Undo.module.css";

/** Undo, with what it will bring back. The comparison moves focus here after Apply. */
export function Undo({ project }: { project: Project }) {
  const { run, announce, pending } = useEditor();
  const index = project.revisions.findIndex((r) => r.id === project.undo_target_id);
  const target = project.revisions[index];
  const names = target ? clipsOf(project, target.clip_ids).map((c) => c.title).join(", ") : "";

  async function undo() {
    const saved = await run("Undo", (m) => api.revise(project.id, m, { operation: "undo" }));
    if (!saved) return;
    announce(`Restored: ${names}.`);
    // With nothing left to undo the button disables itself and would drop focus.
    if (!saved.undo_target_id) setTimeout(() => document.getElementById("history-title")?.focus());
  }

  return (
    <div className={styles.undo}>
      <button type="button" id="undo" className="btn" disabled={!target || !!pending} onClick={undo}>Undo</button>
      <p>{target ? `Restores cut ${index + 1}: ${names}.` : "Nothing to undo yet."}</p>
    </div>
  );
}
