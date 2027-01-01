import type { ReactNode } from "react";
import type { Clip } from "../api/types";
import css from "./SlotStrip.module.css";
import { SHOT_MS, timecode } from "./time";

/** Five thumbnails with timecodes. Used by the timeline, the comparison, history and the study. */
export interface SlotStripProps {
  clips: Clip[];
  label: string;
  /** Marks a slot in words as well as colour, for example { C01: "Added" }. */
  marks?: Record<string, string>;
  activeIndex?: number;
  onPick?: (index: number) => void;
  /** Extra controls under one slot, such as its lock. */
  controls?: (clip: Clip, index: number) => ReactNode;
  /** The slot that has just changed. */
  flashId?: string | null;
}

export function SlotStrip({ clips, label, marks, activeIndex, onPick, controls, flashId }: SlotStripProps) {
  return (
    // Focusable only when nothing inside is, so a keyboard can still scroll it on a phone.
    <ol className={css.strip} aria-label={label} tabIndex={onPick || controls ? undefined : 0}>
      {clips.map((clip, index) => {
        const mark = marks?.[clip.id];
        const active = index === activeIndex;
        const body = (
          <>
            {clip.thumbnail_url ? (
              <img className={css.thumb} src={clip.thumbnail_url} alt={`Still from ${clip.title}`} />
            ) : (
              <span className={css.thumb}>No preview</span>
            )}
            <span className={css.time}>
              <time>{timecode(index * SHOT_MS)}</time>
              {mark && <strong className={css.mark}>{mark}</strong>}
            </span>
            <span className={css.title}>{clip.title}</span>
          </>
        );
        return (
          <li key={clip.id} className={[css.slot, active && css.active, clip.id === flashId && css.flash].filter(Boolean).join(" ")}>
            {onPick ? (
              <button type="button" className={css.pick} aria-current={active || undefined} onClick={() => onPick(index)}>
                {body}
              </button>
            ) : (
              <div className={css.pick} aria-current={active || undefined}>{body}</div>
            )}
            {controls?.(clip, index)}
          </li>
        );
      })}
    </ol>
  );
}
