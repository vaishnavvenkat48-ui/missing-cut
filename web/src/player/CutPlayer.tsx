import { useEffect, useImperativeHandle, useRef, useState, type Ref, type SyntheticEvent } from "react";
import type { Clip } from "../api/types";
import css from "./CutPlayer.module.css";
import { SHOT_MS, timecode } from "./time";

export interface CutPlayerHandle { play: (fromMs?: number) => void; pause: () => void; seek: (ms: number) => void }
export interface CutPlayerProps {
  /** Names the player for people and assistive technology, for example "Current cut". */
  label: string;
  /** Shots in playback order, 4 seconds each. Starting one CutPlayer pauses every other one. */
  clips: Clip[];
  onSlot?: (index: number) => void;
  ref?: Ref<CutPlayerHandle>;
}

// Only one player plays at a time, wherever it is on the page.
let stopActive: (() => void) | null = null;

const LAST_FRAME_S = SHOT_MS / 1000 - 1 / 30;
const source = (clip: Clip | undefined) =>
  clip && clip.status === "ready" && clip.proxy_url ? clip.proxy_url : undefined;

export function CutPlayer(props: CutPlayerProps) {
  // A different cut is a different player: fresh video elements, so nothing stale can fire.
  const key = props.clips.map((c) => `${c.id}:${c.status}:${c.proxy_url}`).join("|");
  return <Reel key={key} {...props} />;
}

function Reel({ label, clips, onSlot, ref }: CutPlayerProps) {
  const total = clips.length * SHOT_MS;
  const videos = useRef<(HTMLVideoElement | null)[]>([null, null]);
  // `front` is the visible video; the other one holds the next shot, already loaded.
  const [at, setAt] = useState({ index: 0, front: 0, offset: 0, jump: 0 });
  const [playing, setPlaying] = useState(false);
  const [ms, setMs] = useState(0);
  const [blocked, setBlocked] = useState(false);
  const [failed, setFailed] = useState<number | null>(() => {
    const i = clips.findIndex((c) => !source(c));
    return i < 0 ? null : i;
  });
  const applied = useRef(-1);

  const nextIndex = (at.index + 1) % Math.max(clips.length, 1);
  const held = (slot: number) => (slot === at.front ? at.index : nextIndex);

  function show(index: number, offset: number) {
    setAt((now) => {
      const other = 1 - now.front;
      const otherHolds = (now.index + 1) % clips.length;
      const front = index !== now.index && index === otherHolds ? other : now.front;
      return { index, front, offset, jump: now.jump + 1 };
    });
  }

  // Stable for the life of the player (refs and a setter only), so the one-player registry can hold it.
  const [stop] = useState(() => () => {
    for (const v of videos.current) v?.pause();
    setPlaying(false);
  });

  function seek(to: number) {
    if (!clips.length || !Number.isFinite(to)) return;
    const clamped = Math.min(Math.max(to, 0), total);
    const index = Math.min(Math.floor(clamped / SHOT_MS), clips.length - 1);
    const end = clamped >= total;
    show(index, Math.min((clamped - index * SHOT_MS) / 1000, LAST_FRAME_S));
    setMs(clamped);
    if (end) stop();
  }

  function play(fromMs?: number) {
    if (!clips.length || failed !== null) return;
    const from = fromMs ?? (ms >= total ? 0 : undefined);
    if (from !== undefined) seek(from);
    if (from !== undefined && from >= total) return;
    if (stopActive !== stop) stopActive?.();
    stopActive = stop;
    setBlocked(false);
    setPlaying(true);
  }

  useEffect(() => () => {
    if (stopActive === stop) stopActive = null;
    for (const v of videos.current) v?.pause();
  }, [stop]);

  useImperativeHandle(ref, () => ({ play, pause: stop, seek }));

  useEffect(() => {
    if (clips.length) onSlot?.(at.index);
  }, [at.index]);

  // Bring the two elements in line with the state.
  useEffect(() => {
    const front = videos.current[at.front];
    const back = videos.current[1 - at.front];
    if (!front || failed !== null) return;
    back?.pause();
    if (back && back.currentTime > 0) back.currentTime = 0;
    if (applied.current !== at.jump) {
      applied.current = at.jump;
      // Skip the no-op seek: it would make a preloaded shot decode again at the cut.
      if (Math.abs(front.currentTime - at.offset) > 0.001) front.currentTime = at.offset;
    }
    if (!playing) return front.pause();
    front.play()?.catch((error: unknown) => {
      // AbortError means a pause or a new source overtook this call, not that playback is refused.
      if (error instanceof Error && error.name === "AbortError") return;
      setPlaying(false);
      setBlocked(true);
    });
  }, [at, playing, failed]);

  // Parked at 20 s the element sits on the last frame, one frame short; the clock must still read 20 s.
  const clock = (v: HTMLVideoElement) =>
    setMs((now) => (now >= total && v.paused ? now : Math.min(at.index * SHOT_MS + v.currentTime * 1000, total)));

  // timeupdate fires about four times a second; frame callbacks keep the bar and clock exact where they exist.
  useEffect(() => {
    const v = videos.current[at.front];
    if (!playing || !v?.requestVideoFrameCallback) return;
    let handle = v.requestVideoFrameCallback(function tick() {
      clock(v);
      handle = v.requestVideoFrameCallback(tick);
    });
    return () => v.cancelVideoFrameCallback(handle);
  }, [at, playing]);

  function onEnded() {
    if (at.index < clips.length - 1) {
      setMs((at.index + 1) * SHOT_MS);
      show(at.index + 1, 0);
    } else {
      setMs(total);
      setPlaying(false);
    }
  }

  function onError(slot: number) {
    stop();
    setFailed(held(slot));
  }

  function retry() {
    const gone = clips.findIndex((c) => !source(c));
    if (gone >= 0) return setFailed(gone);
    for (const v of videos.current) v?.load();
    applied.current = -1;
    setFailed(null);
  }

  const front = (slot: number, e: SyntheticEvent<HTMLVideoElement>) => (slot === at.front ? e.currentTarget : null);
  const title = clips[at.index]?.title ?? "";
  const seconds = Math.floor(ms / 1000);

  if (!clips.length) return <p role="group" aria-label={label}>No shots to play. Make a draft first.</p>;

  return (
    <div className={css.player} role="group" aria-label={label}>
      <div className={css.stage}>
        {[0, 1].map((slot) => (
          <video
            key={slot}
            ref={(el) => { videos.current[slot] = el; }}
            className={slot === at.front ? css.video : `${css.video} ${css.back}`}
            src={source(clips[held(slot)])}
            aria-hidden={slot !== at.front}
            aria-label={`${label}: ${clips[held(slot)]?.title}`}
            muted
            playsInline
            preload="auto"
            onTimeUpdate={(e) => { const v = front(slot, e); if (v && !v.seeking) clock(v); }}
            onPause={(e) => { const v = front(slot, e); if (v && v.paused && !v.ended) setPlaying(false); }}
            onEnded={(e) => { if (front(slot, e)) onEnded(); }}
            onError={() => onError(slot)}
          />
        ))}
        {failed !== null && (
          <div className={css.cover} role="alert">
            <p>“{clips[failed]?.title}” cannot be played.</p>
            <button type="button" className="btn btn-primary" onClick={retry}>Retry</button>
          </div>
        )}
        {failed === null && blocked && (
          <div className={css.cover} role="alert">
            <p>The browser held playback back.</p>
            <button type="button" className="btn btn-primary" onClick={() => play()}>Play {label.toLowerCase()}</button>
          </div>
        )}
      </div>
      <p className={css.title} title={title}>Shot {at.index + 1} of {clips.length}: {title}</p>
      <div className={css.bar}>
        <button type="button" className={`btn ${css.toggle}`} disabled={failed !== null} onClick={() => (playing ? stop() : play())}>
          {playing ? "Pause" : "Play"}
        </button>
        <button type="button" className="btn" disabled={failed !== null} onClick={() => play(0)}>Replay</button>
        <input
          type="range"
          className={css.seek}
          min={0}
          max={total}
          step="any"
          value={ms}
          disabled={failed !== null}
          aria-label={`Seek ${label.toLowerCase()}`}
          aria-valuetext={`${seconds} seconds of ${total / 1000}, ${title}`}
          onChange={(e) => seek(Number(e.currentTarget.value))}
        />
        <span className="timecode">
          <time>{timecode(ms)}</time> / <time>{timecode(total)}</time>
        </span>
      </div>
    </div>
  );
}
