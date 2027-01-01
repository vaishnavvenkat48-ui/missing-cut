import { api } from "../api/client";
import { TAGS, type Clip, type Project } from "../api/types";
import { clipsOf, headOf, useEditor } from "../state/editor";
import { tagLabel } from "../ui/labels";
import css from "./Omissions.module.css";

const name = (tag: string) => tagLabel(tag).toLowerCase();
const usable = (clip: Clip) => clip.status === "ready" && clip.rights.local;

/** Why a shot confirmed for an activity still cannot be offered. */
function obstacle(clip: Clip): string {
  if (clip.status === "withdrawn") return "was withdrawn. Import it again with fresh permission.";
  if (clip.status === "failed") return "could not be processed. Import it again.";
  if (clip.status === "processing") return "is still being processed.";
  if (!clip.rights.local) return "has no permission for local review yet.";
  if (!clip.ratings) return "is not rated yet. Rate it to use it.";
  return "cannot be used yet.";
}

/** What the cut leaves out. Each available source offers "See what it would cost", which calls compare(). */
export function Omissions({ project }: { project: Project }) {
  const { compare, select, run, pending } = useEditor();
  const head = headOf(project);
  const { coverage } = project;
  const blocked = !!head && head.blocked_ids.length > 0;
  const allLocked = !!head && head.clip_ids.length > 0 && head.locks.length === head.clip_ids.length;
  const inCut = new Set(head?.clip_ids);
  const unresolved = clipsOf(project, coverage.unresolved_ids);
  const unrated = project.clips.filter(
    (c) => usable(c) && c.review.status === "confirmed" && !c.ratings && !inCut.has(c.id),
  );

  const row = (clip: Clip, detail: string, action: "compare" | "review") => {
    const text = action === "compare" ? "See what it would cost" : "Review this shot";
    return (
      <li key={clip.id} className={css.row}>
        {clip.thumbnail_url ? (
          <img className={css.thumb} src={clip.thumbnail_url} alt={`Still from ${clip.title}`} />
        ) : (
          <span className={css.thumb}>No preview</span>
        )}
        <div className={css.words}>
          <p className={css.title}>{clip.title}</p>
          <p className={css.detail}>{detail}</p>
        </div>
        <button
          type="button"
          className={`btn ${css.action}`}
          aria-label={`${text}: ${clip.title}`}
          disabled={action === "compare" && (allLocked || blocked)}
          onClick={() => (action === "compare" ? compare({ incoming: clip.id, pinned: [] }) : select(clip.id))}
        >
          {text}
        </button>
      </li>
    );
  };
  const shows = (clip: Clip) => `Shows ${clip.review.confirmed_tags.map((t) => name(t)).join(" and ")}.`;
  const may = (clip: Clip) => {
    const guess = TAGS.find((t) => t === clip.review.proposal?.suggestion);
    return guess
      ? `May show ${name(guess)}. It does not count until you confirm it.`
      : "What it shows is not confirmed, so it does not count yet.";
  };

  const offered = (tag: string) => clipsOf(project, coverage.candidates[tag] ?? []);
  const held = (tag: string) => project.clips.filter((c) => c.review.confirmed_tags.includes(tag) && !inCut.has(c.id));
  const onlyUnreviewed = (tag: string) => !offered(tag).length && !held(tag).length && unresolved.length > 0;

  function absent(tag: string) {
    if (offered(tag).length) return <ul className={css.rows}>{offered(tag).map((c) => row(c, `Q ${c.q}`, "compare"))}</ul>;
    if (held(tag).length) {
      return <ul className={css.rows}>{held(tag).map((c) => row(c, `This shot ${obstacle(c)}`, "review"))}</ul>;
    }
    if (unresolved.length) return <p>No reviewed shot shows {name(tag)}. Footage still waiting for review may show it.</p>;
    return <p>No shot in this project is confirmed as showing {name(tag)}. Add a clip that does.</p>;
  }

  if (!head) {
    return (
      <section className={`paper ${css.panel}`} aria-labelledby="omissions-title">
        <h2 id="omissions-title">Left out</h2>
        <p>Make the first draft to see what it leaves out.</p>
      </section>
    );
  }

  // A priority with nothing but unreviewed footage goes last, so the review rows sit directly under it.
  const missing = [...coverage.missing].sort((a, b) => Number(onlyUnreviewed(a)) - Number(onlyUnreviewed(b)));
  const reviewFirst = missing.some(onlyUnreviewed);
  const suggested = (c: Clip) => Number(coverage.missing.includes(c.review.proposal?.suggestion ?? ""));
  const waiting = [...unresolved].sort((a, b) => suggested(b) - suggested(a)).concat(unrated);
  const others = [...new Set(coverage.other_missing.flatMap(offered))];
  const otherDetail = (c: Clip) => {
    const tags = coverage.other_missing.filter((t) => coverage.candidates[t]?.includes(c.id));
    const words = tags.map(tagLabel).join(", ");
    return words === c.title ? `Q ${c.q}` : `${words} · Q ${c.q}`;
  };
  const review = waiting.length > 0 && (
    <div className={css.group}>
      <h3>Waiting for review</h3>
      <ul className={css.rows}>
        {waiting.map((c) => row(c, c.review.status === "confirmed" ? `This shot ${obstacle(c)}` : may(c), "review"))}
      </ul>
    </div>
  );
  const angles = clipsOf(project, coverage.other_angle_ids);

  return (
    <section className={`paper ${css.panel}`} aria-labelledby="omissions-title">
      <h2 id="omissions-title">Left out</h2>

      {blocked && <p className={css.caution}>This cut has an unavailable shot. Draft again before comparing.</p>}
      {allLocked && (
        <div className={css.caution}>
          <p>All {head.locks.length} shots are locked, so nothing can be swapped in.</p>
          <details>
            <summary>Unlock a shot</summary>
            <div className={css.unlocks}>
              {clipsOf(project, head.clip_ids).map((clip) => (
                <button
                  key={clip.id}
                  type="button"
                  className="btn"
                  disabled={pending !== null}
                  onClick={() => void run(`Unlock ${clip.title}`, (m) =>
                    api.revise(project.id, m, { operation: "unlock", clip_id: clip.id }))}
                >
                  Unlock {clip.title}
                </button>
              ))}
            </div>
          </details>
        </div>
      )}

      {project.priorities.length === 0 ? (
        <p className={css.lead}>No brief set. Choose priorities in the brief to see what is missing.</p>
      ) : coverage.missing.length === 0 ? (
        <p className={css.lead}>Every priority in your brief is in this cut.</p>
      ) : (
        missing.map((tag) => (
          <div key={tag} className={`${css.group} ${css.missing}`}>
            <h3 className={css.lead}>{tagLabel(tag)} is not in this cut</h3>
            {absent(tag)}
          </div>
        ))
      )}

      {reviewFirst && review}

      {others.length > 0 && (
        <div className={css.group}>
          <h3>Other activities left out</h3>
          <ul className={css.rows}>{others.map((c) => row(c, otherDetail(c), "compare"))}</ul>
        </div>
      )}

      {!reviewFirst && review}

      {angles.length > 0 && (
        <div className={css.group}>
          <h3>Other angles of what is already shown</h3>
          <ul className={css.rows}>{angles.map((c) => row(c, shows(c), "compare"))}</ul>
        </div>
      )}
    </section>
  );
}
