import { useState } from "react";
import type { Project, Revision } from "../api/types";
import { CutPlayer } from "../player/CutPlayer";
import { SlotStrip } from "../player/SlotStrip";
import { clipsOf } from "../state/editor";
import { tagLabel } from "../ui/labels";
import { describe, titleOf } from "./words";
import styles from "./History.module.css";

/** Every saved cut, any two comparable. */
export function History({ project }: { project: Project }) {
  const [chosen, setChosen] = useState<{ first?: string; second?: string }>({});
  const [comparing, setComparing] = useState(false);
  const newest = [...project.revisions].reverse();
  const byId = (id: string | null | undefined) => project.revisions.find((r) => r.id === id);
  const number = (revision: Revision) => project.revisions.indexOf(revision) + 1;
  const names = (ids: string[]) => ids.map((id) => titleOf(project, id)).join(", ");
  const first = byId(chosen.first) ?? newest[1];
  const second = byId(chosen.second) ?? newest[0];

  const tags = (revision: Revision) => new Set(clipsOf(project, revision.clip_ids).flatMap((c) => c.review.confirmed_tags));
  const minus = (from: Revision, other: Revision) => {
    const has = tags(other);
    return [...tags(from)].filter((t) => !has.has(t)).map(tagLabel).join(", ") || "Nothing";
  };

  return (
    <section className={`paper ${styles.panel}`} aria-labelledby="history-title">
      <h2 id="history-title" tabIndex={-1}>History</h2>
      {!newest.length && <p>No saved cut yet. Draft one to start the history.</p>}
      <ol className={styles.list} reversed>
        {newest.map((revision) => (
          <li key={revision.id}>
            <h3>
              {number(revision)}. {describe(project, revision)}
              {revision.id === project.head_id && <span className={styles.now}> (current)</span>}
            </h3>
            <p>{names(revision.clip_ids)}</p>
            <p className={styles.small}>{revision.locks.length ? `Locked: ${names(revision.locks)}` : "Nothing locked"}</p>
            {revision.blocked_ids.length > 0 && (
              <p className={styles.blocked}>Unavailable: {names(revision.blocked_ids)}</p>
            )}
          </li>
        ))}
      </ol>

      {first && second && (
        <div className={styles.compare}>
          <h3>Compare two saved cuts</h3>
          <div className={styles.pickers}>
            {([["first", "First cut", first], ["second", "Second cut", second]] as const).map(([key, label, value]) => (
              <label key={key}>
                {label}
                <select className="field" value={value.id} onChange={(e) => setChosen({ ...chosen, [key]: e.target.value })}>
                  {newest.map((r) => <option key={r.id} value={r.id}>{number(r)}. {describe(project, r)}</option>)}
                </select>
              </label>
            ))}
            <button type="button" className="btn" aria-expanded={comparing} onClick={() => setComparing(!comparing)}>
              {comparing ? "Close the comparison" : "Compare these cuts"}
            </button>
          </div>
          {comparing && (
            <>
              <p>Uses today’s labels and ratings</p>
              <dl className={styles.diff}>
                <dt>Gained in the second</dt>
                <dd>{minus(second, first)}</dd>
                <dt>Lost from the first</dt>
                <dd>{minus(first, second)}</dd>
              </dl>
              <div className={styles.pair}>
                {[first, second].map((revision, i) => {
                  const label = `${i ? "Second" : "First"} cut, number ${number(revision)}`;
                  const clips = clipsOf(project, revision.clip_ids);
                  return (
                    <section key={i} className={styles.side} aria-label={label}>
                      <h3>{label}</h3>
                      {revision.blocked_ids.length ? (
                        <p className={styles.blocked}>
                          Cannot play: {names(revision.blocked_ids)} is no longer available. Draft a new cut to continue.
                        </p>
                      ) : (
                        <div className={styles.stage}><CutPlayer label={label} clips={clips} /></div>
                      )}
                      <div className={styles.stage}>
                        <SlotStrip label={label} clips={clips}
                          marks={Object.fromEntries(revision.locks.map((id) => [id, "Locked"]))} />
                      </div>
                      <p className={styles.small}>Q: {clips.map((c) => `${c.title} ${c.q ?? "unrated"}`).join(" · ")}</p>
                    </section>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
