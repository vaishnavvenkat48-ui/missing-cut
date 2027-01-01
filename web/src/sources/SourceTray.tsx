import { useState } from "react";
import { TAGS, type Project } from "../api/types";
import { headOf, useEditor } from "../state/editor";
import { tagLabel } from "../ui/labels";
import { draftKey, drafts } from "./drafts";
import { ImportQueue } from "./ImportQueue";
import { reviewState, stateWords, unavailable } from "./words";
import css from "./SourceTray.module.css";

/** All clips with filters, plus the import queue. Choosing one calls select(id). */
export function SourceTray({ project }: { project: Project }) {
  const { selectedId, select, compare } = useEditor();
  const [state, setState] = useState("");
  const [activity, setActivity] = useState("");
  const head = headOf(project);

  const usable = project.clips.filter((clip) => !unavailable(clip));
  const count = (status: string) => usable.filter((clip) => clip.review.status === status).length;
  const shown = [...project.clips]
    .sort((a, b) => a.source_order - b.source_order || a.id.localeCompare(b.id))
    .filter((clip) => (!state || reviewState(clip) === state) && (!activity || clip.review.confirmed_tags.includes(activity)));

  return (
    <section className={css.tray} aria-labelledby="sources-heading">
      <header className={css.header}>
        <div>
          <h2 id="sources-heading">Sources</h2>
          {project.clips.length > 0 && (
            <p className={css.soft}>
              {count("confirmed")} of {usable.length} confirmed, {count("unsure")} unsure, {count("pending")} to review
            </p>
          )}
        </div>
        {project.clips.length > 0 && (
          <>
            <label>
              Review state
              <select className="field" value={state} onChange={(e) => setState(e.target.value)}>
                <option value="">All</option>
                <option value="pending">Needs review</option>
                <option value="unsure">Unsure</option>
                <option value="confirmed">Confirmed</option>
                <option value="unavailable">Unavailable</option>
              </select>
            </label>
            <label>
              Activity
              <select className="field" value={activity} onChange={(e) => setActivity(e.target.value)}>
                <option value="">All</option>
                {TAGS.map((tag) => <option key={tag} value={tag}>{tagLabel(tag)}</option>)}
              </select>
            </label>
          </>
        )}
      </header>

      {!project.clips.length ? (
        <p>No clips yet. Choose video files below to import them.</p>
      ) : !shown.length ? (
        <p>
          No clips match these filters.{" "}
          <button type="button" className="btn" onClick={() => { setState(""); setActivity(""); }}>Show all clips</button>
        </p>
      ) : (
        <ul className={css.grid}>
          {shown.map((clip) => {
            const inCut = !!head?.clip_ids.includes(clip.id);
            return (
              <li key={clip.id} className={clip.id === selectedId ? `${css.card} ${css.selected}` : css.card}>
                <button type="button" className={css.pick} aria-pressed={clip.id === selectedId} onClick={() => select(clip.id)}>
                  {clip.thumbnail_url && !unavailable(clip)
                    ? <img src={clip.thumbnail_url} alt="" loading="lazy" />
                    : <span className={css.blank}>No picture</span>}
                  <span className={css.title}>{clip.title}</span>
                  <span className={css.soft}>{clip.id}, order {clip.source_order}</span>
                  <span>{stateWords(clip)}</span>
                  {inCut && <span className={css.mark}>In the cut</span>}
                  {clip.reason === "unrated" && <span className={css.soft}>Not rated yet</span>}
                  {drafts.has(draftKey(project.id, clip.id)) && <span className={css.warn}>Unsaved changes</span>}
                </button>
                {head && !inCut && clip.eligible && (
                  <button type="button" className="btn" aria-label={`What would it cost? Add ${clip.id}`}
                    onClick={() => compare({ incoming: clip.id, pinned: [] })}>
                    What would it cost?
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ImportQueue project={project} />
    </section>
  );
}
