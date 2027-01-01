import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import type { Option, Options, Project } from "../api/types";
import { CutPlayer, type CutPlayerHandle } from "../player/CutPlayer";
import { SlotStrip } from "../player/SlotStrip";
import { clipsOf, headOf, useEditor, type Comparison } from "../state/editor";
import { tagLabel } from "../ui/labels";
import styles from "./CompareView.module.css";

const LETTERS = ["A", "B"] as const;
type Letter = (typeof LETTERS)[number];

/** Every possible removal, two pinned side by side, each playable. Nothing is saved until Apply. */
export function CompareView({ project, comparison }: { project: Project; comparison: Comparison }) {
  const { run, refresh, compare, announce, pending } = useEditor();
  const { incoming } = comparison;
  const [options, setOptions] = useState<Options | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pins, setPins] = useState(comparison.pinned);
  const opened = useRef(project.state_version);
  const applying = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef(document.activeElement as HTMLElement | null);

  const title = (id: string) => project.clips.find((c) => c.id === id)?.title ?? id;
  const head = headOf(project);
  const current = clipsOf(project, head?.clip_ids ?? []);

  function keep() {
    compare(null);
    announce("Kept the current cut.");
    const back = opener.current;
    // The layout swap may have rebuilt the button that opened this, so find its twin by name.
    const name = (el: Element) => el.getAttribute("aria-label") ?? el.textContent;
    setTimeout(() => {
      const twin = back?.isConnected && back !== document.body ? back
        : back && [...document.querySelectorAll("button")].find((b) => name(b) === name(back));
      // Nothing to return to: the side panel is the next best place.
      (twin || document.querySelector<HTMLElement>('main [tabindex="-1"]'))?.focus();
    });
  }
  const keepRef = useRef(keep);
  keepRef.current = keep;

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !applying.current) keepRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    setError(null);
    api.options(project.id, incoming, abort.signal).then(
      (next) => !abort.signal.aborted && setOptions(next),
      (e: Error) => !abort.signal.aborted && setError(e.message),
    );
    return () => abort.abort();
  }, [project.id, incoming, attempt]);

  // The choices describe one saved state. If that state moves, they are wrong.
  useEffect(() => {
    if (applying.current) return;
    if (project.state_version === opened.current) {
      // The engine is ahead of this view: loading it closes the comparison and says why.
      if (options && options.state_version !== project.state_version) void refresh();
      return;
    }
    compare(null);
    announce("This cut changed, so the comparison closed. Compare again.");
  }, [project.state_version, options]);

  const ranked = options?.options ?? [];
  const stale = !!options && options.state_version !== project.state_version;
  const find = (id: string | undefined) => ranked.find((o) => o.outgoing === id);
  const a = find(pins[0]) ?? ranked[0];
  const chosenB = find(pins[1]);
  const b = chosenB && chosenB !== a ? chosenB : [...ranked].reverse().find((o) => o !== a);
  const pinned = [a, b].filter((o): o is Option => !!o);

  function pin(outgoing: string, slot: number) {
    const next = [a?.outgoing ?? "", b?.outgoing ?? ""];
    if (next[1 - slot] === outgoing) next[1 - slot] = next[slot] ?? "";
    next[slot] = outgoing;
    setPins(next);
    announce(`${title(outgoing)} removal pinned as ${LETTERS[slot]}.`);
  }

  async function apply(option: Option, letter: Letter) {
    if (applying.current) return;
    applying.current = true;
    const saved = await run(`Apply ${letter}`, (m) =>
      api.revise(project.id, m, { operation: "swap", incoming, outgoing: option.outgoing }));
    if (!saved) {
      applying.current = false;
      return;
    }
    compare(null);
    const lost = option.lost.length ? `Lost ${option.lost.map(tagLabel).join(", ")}.` : "No activity lost.";
    announce(`Applied ${letter}. Removed ${title(option.outgoing)}. ${lost}`);
    setTimeout(() => document.getElementById("undo")?.focus());
  }

  return (
    <section className={styles.view} aria-labelledby="compare-title">
      <header className={styles.header}>
        <h2 id="compare-title" ref={heading} tabIndex={-1}>
          Bring back {title(incoming)}: what do you give up?
        </h2>
        <button type="button" className="btn" onClick={keep}>Keep the current cut</button>
      </header>

      {error ? (
        <p role="alert" className={`paper ${styles.state}`}>
          {error} <button type="button" className="btn" onClick={() => setAttempt(attempt + 1)}>Try again</button>
        </p>
      ) : !options ? (
        <p className={`paper ${styles.state}`}>Working out the choices…</p>
      ) : !ranked.length ? (
        <div className={`paper ${styles.state}`}>
          <p>Every shot in the current cut is locked, so nothing can make room. Unlock one to compare.</p>
          <p className={styles.row}>
            {head?.locks.map((id) => (
              <button key={id} type="button" className="btn" disabled={!!pending}
                onClick={() => run(`Unlock ${title(id)}`, (m) => api.revise(project.id, m, { operation: "unlock", clip_id: id }))}>
                Unlock {title(id)}
              </button>
            ))}
          </p>
        </div>
      ) : (
        <div className={styles.pair}>
          {pinned.map((option, i) => (
            <Side key={LETTERS[i]} letter={LETTERS[i]!} option={option} project={project}
              disabled={!!pending || stale} onApply={() => apply(option, LETTERS[i]!)} />
          ))}
        </div>
      )}

      <section className={styles.current} aria-labelledby="compare-current">
        <h3 id="compare-current">Current cut, unchanged</h3>
        <SlotStrip label="Current cut" clips={current}
          marks={Object.fromEntries(pinned.map((o, i) => [o.outgoing, `Removed in ${LETTERS[i]}`]))} />
      </section>

      {ranked.length > 1 && (
        <section className={`paper ${styles.all}`} aria-labelledby="compare-all">
          <h3 id="compare-all">All {ranked.length} possible removals, in rank order</h3>
          <ol>
            {ranked.map((o, rank) => (
              <li key={o.outgoing}>
                <span className={styles.name}>
                  {rank + 1}. Remove {title(o.outgoing)}
                  <small>
                    {o.lost.length ? `Last shot lost: ${o.lost.map(tagLabel).join(", ")}` : "No activity lost"} · Mean Q {o.mean_q.toFixed(1)}
                  </small>
                </span>
                {LETTERS.map((letter, slot) => (
                  <button key={letter} type="button" className="btn" aria-pressed={pinned[slot] === o}
                    aria-label={`Pin removal of ${title(o.outgoing)} as ${letter}`} onClick={() => pin(o.outgoing, slot)}>
                    {pinned[slot] === o ? `Shown as ${letter}` : `Pin as ${letter}`}
                  </button>
                ))}
              </li>
            ))}
          </ol>
        </section>
      )}
    </section>
  );
}

function Side({ letter, option, project, disabled, onApply }: {
  letter: Letter; option: Option; project: Project; disabled: boolean; onApply: () => void;
}) {
  const player = useRef<CutPlayerHandle>(null);
  const clips = clipsOf(project, option.clip_ids);
  const removed = clipsOf(project, [option.outgoing])[0];
  const slot = option.clip_ids.indexOf(option.incoming);
  const name = removed?.title ?? option.outgoing;
  const last = [
    ...option.lost.map((tag) => `Loses the only ${tagLabel(tag)}`),
    ...(removed?.review.confirmed_tags ?? []).filter((tag) => !option.lost.includes(tag)).map((tag) => {
      const stays = clips.find((c) => c.review.confirmed_tags.includes(tag));
      return stays ? `${tagLabel(tag)} stays in ${stays.title}` : `${tagLabel(tag)} is not lost`;
    }),
  ];
  const total = project.coverage.priority_total;

  return (
    <section className={styles.side} aria-labelledby={`side-${letter}`}>
      <h3 id={`side-${letter}`}>{letter}: remove {name}</h3>
      <div className={`paper ${styles.facts}`}>
        <dl>
          <div className={styles.wide}>
            <dt>Shot removed</dt>
            <dd className={styles.big}>{name}</dd>
          </div>
          <div className={styles.wide}>
            <dt>Last shot lost</dt>
            <dd className={styles.big}>{last.map((line) => <span key={line}>{line}</span>)}</dd>
          </div>
          <div>
            <dt>Gained</dt>
            <dd>{option.gained.map(tagLabel).join(", ") || "No new activity"}</dd>
          </div>
          <div>
            <dt>Priorities kept</dt>
            <dd>{total ? `${option.priority_count}/${total}` : "No brief set"}</dd>
          </div>
          <div>
            <dt>Mean Q</dt>
            <dd>{option.mean_q.toFixed(1)}</dd>
          </div>
          <div>
            <dt>Length</dt>
            <dd>{project.target_frames / project.fps} seconds</dd>
          </div>
        </dl>
        <button type="button" className="btn btn-primary" disabled={disabled} onClick={onApply}>Apply {letter}</button>
      </div>
      <div className={styles.stage}>
        <CutPlayer ref={player} label={`Cut ${letter}`} clips={clips} />
      </div>
      <SlotStrip label={`Cut ${letter}`} clips={clips} marks={{ [option.incoming]: "Added" }} />
      <button type="button" className="btn" aria-label={`Replay the change in ${letter}`}
        onClick={() => player.current?.play(Math.max(0, slot * 4000 - 1000))}>
        Replay the change
      </button>
    </section>
  );
}
