import { useEffect } from "react";
import { api } from "../api/client";
import type { Project } from "../api/types";
import { Undo } from "../deliver/Undo";
import { clipsOf, headOf, useEditor } from "../state/editor";
import { SlotStrip } from "./SlotStrip";
import { SHOT_MS, timecode } from "./time";
import css from "./Timeline.module.css";

/** Current cut: five slots, locks, Q, draft and regenerate. */
export function Timeline({ project, onPick, activeIndex }: { project: Project; onPick: (index: number) => void; activeIndex: number }) {
  const { run, pending, changedId, announce } = useEditor();
  const head = headOf(project);
  const clips = head ? clipsOf(project, head.clip_ids) : [];
  const busy = pending !== null;

  // The provider clears changedId after 180 ms, so it drives the highlight directly.
  useEffect(() => {
    const index = clips.findIndex((c) => c.id === changedId);
    const clip = clips[index];
    if (clip) announce(`Slot ${index + 1} changed: ${clip.title}`);
  }, [changedId]);

  // A refusal is shown by run()'s notice, with the server's message.
  const draft = (label: string, locked: string[]) => void run(label, (m) => api.draft(project.id, m, locked));

  if (!head) {
    return (
      <section className={css.timeline} aria-labelledby="timeline-title">
        <h2 id="timeline-title">Timeline</h2>
        <p>No cut yet. A draft picks five reviewed shots.</p>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => draft("Make the first draft", [])}>
          Make the first draft
        </button>
      </section>
    );
  }

  const blocked = clips.filter((c) => head.blocked_ids.includes(c.id));
  const kept = head.locks.filter((id) => !head.blocked_ids.includes(id));
  const releases = kept.length < head.locks.length;
  // The engine's own order for a draft (Q, then ID), shown as a place in the queue.
  const ranked = project.clips
    .filter((c) => c.eligible && c.q !== null)
    .sort((a, b) => b.q! - a.q! || (a.id < b.id ? -1 : 1))
    .map((c) => c.id);
  const why = (id: string) => {
    if (head.blocked_ids.includes(id)) return "No longer usable";
    if (head.locks.includes(id)) return "Locked by you";
    if (head.action.type === "swap" && head.action.in === id) return "You swapped it in";
    return `Quality rank ${ranked.indexOf(id) + 1} of ${ranked.length}`;
  };
  const mean = project.coverage.mean_q;

  return (
    <section className={css.timeline} aria-labelledby="timeline-title">
      <div className={css.head}>
        <h2 id="timeline-title">Timeline</h2>
        <dl className={css.totals}>
          <div><dt>Total</dt><dd><time>{timecode(clips.length * SHOT_MS)}</time></dd></div>
          <div><dt>Mean Q</dt><dd className="timecode">{mean === null ? "not available" : mean.toFixed(1)}</dd></div>
        </dl>
      </div>

      {blocked.length > 0 && (
        <div className={css.blocked}>
          <p className={css.warn} role="alert">
            {blocked.map((c) => `“${c.title}”`).join(" and ")} {blocked.length > 1 ? "are" : "is"} unavailable, so this cut cannot be used.
          </p>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => draft("Draft again", kept)}>
            {releases ? "Release its lock and draft again" : "Draft again without it"}
          </button>
        </div>
      )}

      <SlotStrip
        label="Shots in the current cut"
        clips={clips}
        activeIndex={activeIndex}
        onPick={onPick}
        flashId={changedId}
        marks={Object.fromEntries(blocked.map((c) => [c.id, "Unavailable"]))}
        controls={(clip) => {
          const locked = head.locks.includes(clip.id);
          const verb = locked ? "Unlock" : "Lock";
          return (
            <div className={css.controls}>
              <p className={css.state}>
                <strong>{locked ? "Locked" : "Not locked"}</strong>
                <span className="timecode">{clip.q === null ? "Not rated" : `Q ${clip.q}`}</span>
              </p>
              <p className={css.why}>{why(clip.id)}</p>
              {(locked || !head.blocked_ids.includes(clip.id)) && (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  aria-label={`${verb} ${clip.title}`}
                  onClick={() => void run(`${verb} ${clip.title}`, (m) =>
                    api.revise(project.id, m, { operation: locked ? "unlock" : "lock", clip_id: clip.id }))}
                >
                  {verb}
                </button>
              )}
            </div>
          );
        }}
      />

      <div className={css.again}>
        {blocked.length === 0 && (
          <>
            <button type="button" className="btn" disabled={busy} onClick={() => draft("Draft again", head.locks)}>
              Draft again
            </button>
            <p>Replaces this cut. Locked shots stay.</p>
          </>
        )}
        <Undo project={project} />
      </div>
    </section>
  );
}
