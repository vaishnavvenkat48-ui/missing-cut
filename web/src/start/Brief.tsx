import { useLayoutEffect, useRef, useState } from "react";
import { api } from "../api/client";
import { TAGS, type Project } from "../api/types";
import { useEditor } from "../state/editor";
import { tagLabel } from "../ui/labels";
import css from "./Brief.module.css";

/** Where one priority stands, in words. Coverage comes from the engine; this only reads it. */
function standing(project: Project, tag: string): { text: string; missing: boolean } {
  const { covered, candidates, unresolved_ids } = project.coverage;
  if (covered.includes(tag)) return { text: "In the cut", missing: false };
  const ready = candidates[tag]?.length ?? 0;
  if (ready) return { text: project.head_id ? `Missing, ${ready} left out` : `${ready} ready`, missing: project.head_id !== null };
  if (unresolved_ids.length) return { text: "No reviewed source yet", missing: true };
  return { text: "No source", missing: true };
}

/** The priorities, always visible at the top of the workspace, editable in place. */
export function Brief({ project }: { project: Project }) {
  const { run, pending, announce } = useEditor();
  const [draft, setDraft] = useState<string[] | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const moved = useRef<string | null>(null);
  const { priority_count: count, priority_total: total, unresolved_ids } = project.coverage;

  // Moving a row takes the focused button out of the page for a moment, so give the focus back.
  useLayoutEffect(() => {
    if (moved.current) document.getElementById(moved.current)?.focus();
    moved.current = null;
  }, [draft]);

  const close = () => { setDraft(null); setTimeout(() => editButton.current?.focus()); };

  function move(tag: string, step: -1 | 1) {
    const from = draft!.indexOf(tag), to = from + step;
    if (to < 0 || to >= draft!.length) return;
    const next = [...draft!];
    next.splice(from, 1);
    next.splice(to, 0, tag);
    moved.current = `brief-${tag}-${step}`;
    setDraft(next);
    announce(`${tagLabel(tag)} is now ${to + 1} of ${next.length}.`);
  }

  async function save() {
    const priorities = draft!;
    if (priorities.join() !== project.priorities.join()) {
      const saved = await run("Save brief", (m) => api.patchProject(project.id, m, { priorities }));
      if (!saved) return;
      announce(priorities.length ? `Brief saved. ${saved.coverage.priority_count} of ${saved.coverage.priority_total} in the cut.` : "Brief saved. No brief set.");
    }
    close();
  }

  return (
    <section className={css.brief} aria-labelledby="brief-title">
      <h2 id="brief-title">Brief</h2>
      {draft === null ? (
        <>
          {total === 0 ? <p className={css.none}>No brief set</p> : (
            <>
              <p className={css.count}>{project.head_id ? `${count} of ${total} in the cut` : `${total} to cover`}</p>
              <ol className={css.list}>
                {project.priorities.map((tag) => {
                  const { text, missing } = standing(project, tag);
                  return <li key={tag} className={missing ? css.missing : undefined}><strong>{tagLabel(tag)}</strong> <span>{text}</span></li>;
                })}
              </ol>
              {unresolved_ids.length > 0 && <p className={css.waiting}>{unresolved_ids.length === 1 ? "1 clip needs review" : `${unresolved_ids.length} clips need review`}</p>}
            </>
          )}
          <button ref={editButton} type="button" className="btn" onClick={() => setDraft(project.priorities)}>Edit brief</button>
        </>
      ) : (
        <form className={css.form} onSubmit={(e) => { e.preventDefault(); void save(); }} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
          <fieldset>
            <legend>What must this cut show?</legend>
            <div className={css.choices}>
              {TAGS.map((tag, i) => (
                <label key={tag}>
                  <input type="checkbox" autoFocus={i === 0} checked={draft.includes(tag)}
                    onChange={(e) => setDraft(e.target.checked ? [...draft, tag] : draft.filter((t) => t !== tag))} />
                  {tagLabel(tag)}
                </label>
              ))}
            </div>
          </fieldset>
          {draft.length === 0 ? <p>No brief set. Every activity counts the same.</p> : (
            <ol className={css.order} aria-label="Order of priorities">
              {draft.map((tag, i) => (
                <li key={tag}>
                  <span>{i + 1}. {tagLabel(tag)}</span>
                  <button type="button" id={`brief-${tag}--1`} className="btn" aria-disabled={i === 0} aria-label={`Move ${tagLabel(tag)} up`} onClick={() => move(tag, -1)}>Up</button>
                  <button type="button" id={`brief-${tag}-1`} className="btn" aria-disabled={i === draft.length - 1} aria-label={`Move ${tagLabel(tag)} down`} onClick={() => move(tag, 1)}>Down</button>
                </li>
              ))}
            </ol>
          )}
          <div className={css.actions}>
            <button className="btn btn-primary" disabled={pending !== null}>Save brief</button>
            <button type="button" className="btn" onClick={close}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  );
}
