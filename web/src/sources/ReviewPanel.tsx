import { useEffect, useReducer, useRef, useState } from "react";
import { api } from "../api/client";
import { TAGS, type Clip, type ClipPatch, type Project, type Ratings, type ReviewStatus } from "../api/types";
import { useEditor } from "../state/editor";
import { tagLabel } from "../ui/labels";
import { draftKey, drafts, editDraft, startedFrom, type Draft } from "./drafts";
import { History, proposalSource } from "./History";
import { Permissions } from "./Permissions";
import { Suggest } from "./Suggest";
import { stateWords, tagWords, unavailable } from "./words";
import css from "./ReviewPanel.module.css";

const SCALES = [["clarity", "Clarity"], ["stability", "Stability"], ["framing", "Framing"]] as const;
const RUBRIC: Record<number, string> = { 1: "hard to see", 3: "usable", 5: "clear" };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const savedOf = (clip: Clip): Required<Omit<Draft, "ratings">> & { ratings: Ratings | null } => ({
  tags: TAGS.filter((tag) => clip.review.confirmed_tags.includes(tag)),
  basis: clip.review.basis, organiser: clip.review.organiser_note, note: clip.note, ratings: clip.ratings,
});

/** Right panel for the selected source: playback, stills, suggestion, human review, ratings, rights, note. */
export function ReviewPanel({ project, clip }: { project: Project; clip: Clip }) {
  return <Panel key={draftKey(project.id, clip.id)} project={project} clip={clip} />;
}

function Panel({ project, clip }: { project: Project; clip: Clip }) {
  const { run, pending, announce } = useEditor();
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [withdrawing, setWithdrawing] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const key = draftKey(project.id, clip.id);
  const draft: Draft = drafts.get(key) ?? {};
  const review = clip.review;

  const saved = savedOf(clip);
  const tags = draft.tags ?? saved.tags;
  const basis = draft.basis ?? saved.basis;
  const organiser = draft.organiser ?? saved.organiser;
  const note = draft.note ?? saved.note;
  const ratings: Partial<Ratings> = draft.ratings ?? clip.ratings ?? {};
  const rated = SCALES.every(([name]) => ratings[name]);

  // A value put back to what is saved is no longer a change.
  function edit<F extends keyof Draft>(field: F, value: NonNullable<Draft[F]>) {
    if (draft[field] === undefined) startedFrom.set(`${key}/${field}`, saved[field]);
    editDraft(key, { [field]: same(value, saved[field]) ? undefined : value });
    redraw();
  }

  /** True when this field was saved elsewhere after the unsaved change to it began. */
  const clashes = (field: keyof Draft) => draft[field] !== undefined
    && !same(startedFrom.get(`${key}/${field}`), saved[field]) && !same(draft[field], saved[field]);

  const clash = (field: keyof Draft, words: string) => clashes(field) && (
    <div className={`${css.actions} ${css.warn}`} role="alert">
      <p>Saved elsewhere since you started: {words || "nothing"}</p>
      <button type="button" className="btn" onClick={() => { editDraft(key, { [field]: undefined }); redraw(); }}>Use the saved one</button>
      <button type="button" className="btn" onClick={() => { startedFrom.set(`${key}/${field}`, saved[field]); redraw(); }}>Keep mine</button>
    </div>
  );
  const blocked = (["tags", "basis", "organiser"] as const).some(clashes);

  useEffect(() => () => {
    if (drafts.has(key)) announce(`Unsaved changes to ${clip.id} are kept.`);
  }, [key]);

  async function save(label: string, patch: ClipPatch, fields: (keyof Draft)[]) {
    const sent: Draft = { ...drafts.get(key) };
    const next = await run(label, (m) => api.patchClip(project.id, clip.id, m, patch));
    if (!next) return;
    const now = savedOf(next.clips.find((c) => c.id === clip.id) ?? clip);
    for (const field of fields) {
      // Anything typed while this was on its way is still unsaved.
      if (same(drafts.get(key)?.[field], sent[field])) editDraft(key, { [field]: undefined });
      else startedFrom.set(`${key}/${field}`, now[field]);
    }
    redraw();
    announce(`${label}: saved.`);
  }

  const decide = (status: ReviewStatus) => {
    const confirmed = status === "confirmed" ? tags : [];
    return save(status === "confirmed" ? `Confirm ${clip.id}` : `Leave ${clip.id} unsure`,
      { review: { status, confirmed_tags: confirmed, basis, organiser_note: organiser } }, ["tags", "basis", "organiser"]);
  };

  async function withdraw() {
    // Playback stops before the request leaves, not when the answer arrives.
    const player = video.current;
    player?.pause();
    player?.removeAttribute("src");
    player?.load();
    setWithdrawing(true);
    const saved = await run(`Withdraw ${clip.id}`, (m) =>
      api.patchClip(project.id, clip.id, m, { rights: { local: false, external: false, public: false } }));
    if (saved) {
      drafts.delete(key);
      announce(`Permission for ${clip.id} withdrawn.`);
    }
    setWithdrawing(false);
  }

  const heading = (
    <header>
      <h2 className={css.title}>{clip.title}</h2>
      <p className={css.quiet}>
        {clip.id}, event order {clip.source_order}
        {clip.media_kind === "illustration" && ", illustrative footage"}
        . <strong className={css.state}>{stateWords(clip)}</strong>
      </p>
    </header>
  );

  const why = unavailable(clip);
  if (why || withdrawing) {
    return (
      <div className={`paper ${css.panel}`}>
        {heading}
        <p>
          {withdrawing ? "Withdrawing permission…"
            : clip.status === "processing" ? "This clip is still processing. It will appear here when it is ready."
            : "This clip cannot be played or used. Import the file again, with permission, to use it."}
        </p>
        {!withdrawing && clip.status !== "withdrawn" && clip.rights.local
          && <Permissions project={project} clip={clip} onWithdraw={() => void withdraw()} />}
      </div>
    );
  }

  const others = [...drafts.keys()].filter((k) => k !== key && k.startsWith(`${project.id}/`)).map((k) => k.slice(project.id.length + 1));
  const proposal = review.proposal;

  return (
    <div className={`paper ${css.panel}`}>
      {heading}
      {others.length > 0 && <p className={css.warn}>Unsaved changes are kept for {others.join(", ")}.</p>}

      <div className={css.media}>
      {clip.proxy_url
        ? <video ref={video} key={clip.proxy_url} className={css.video} src={clip.proxy_url} poster={clip.thumbnail_url ?? undefined}
            controls muted playsInline preload="metadata" aria-label={`${clip.title}, ${clip.id}`} />
        : <p>No video for this clip. Import the file again.</p>}
      <ul className={css.stills}>
        {clip.frames.map((frame) => {
          const time = `${(frame.ms / 1000).toFixed(1)} s`;
          return (
            <li key={frame.ms}>
              <button type="button" aria-label={`Show ${time} in the video`}
                onClick={() => { if (video.current) { video.current.pause(); video.current.currentTime = frame.ms / 1000; } }}>
                <img src={frame.url} alt={`Still at ${time}`} />
                <span className="timecode">{time}</span>
              </button>
            </li>
          );
        })}
      </ul>
      </div>

      <section className={css.block} aria-labelledby="suggestion-heading">
        <h3 id="suggestion-heading">{proposal ? proposalSource(proposal) : "Suggestion"}</h3>
        {proposal ? (
          <>
            <p><span>Suggests: {tagWords([proposal.suggestion])}</span>. <span className={css.text}>{proposal.observation}</span></p>
            <p className={css.quiet}>Seen in the stills at {proposal.evidence_ms.map((ms) => `${(ms / 1000).toFixed(1)} s`).join(", ")}. Not a decision.</p>
          </>
        ) : <p>No suggestion for this clip.</p>}
        <Suggest project={project} clip={clip} />
      </section>

      <section className={css.block} aria-labelledby="organiser-heading">
        <h3 id="organiser-heading">What the organiser said</h3>
        {clash("organiser", saved.organiser)}
        <textarea className={`field ${css.organiser}`} rows={1} maxLength={500} aria-labelledby="organiser-heading" value={organiser}
          placeholder="Nothing recorded" onChange={(e) => edit("organiser", e.target.value)} />
      </section>

      <section className={css.block} aria-labelledby="decision-heading">
        <h3 id="decision-heading">Your decision</h3>
        {clash("tags", tagWords(saved.tags))}
        {clash("basis", saved.basis)}
        <fieldset className={css.tags}>
          <legend className="sr-only">Activities in this clip</legend>
          {TAGS.map((tag) => (
            <label key={tag} className={css.choice}>
              <input type="checkbox" checked={tags.includes(tag)}
                onChange={(e) => edit("tags", TAGS.filter((t) => (t === tag ? e.target.checked : tags.includes(t))))} />
              {tagLabel(tag)}
            </label>
          ))}
        </fieldset>
        <div className={css.decide}>
          <label>
            Reason, in a few words
            <input className="field" maxLength={500} value={basis} onChange={(e) => edit("basis", e.target.value)} />
          </label>
          <button type="button" className="btn btn-primary" disabled={!!pending || blocked || !tags.length} onClick={() => void decide("confirmed")}>
            {tags.length ? `Confirm as ${tagWords(tags)}` : "Choose an activity to confirm"}
          </button>
          <button type="button" className="btn" disabled={!!pending || blocked} onClick={() => void decide("unsure")}>Save as unsure</button>
        </div>
      </section>

      <section className={css.block} aria-labelledby="ratings-heading">
        <h3 id="ratings-heading">Ratings</h3>
        <p className={css.quiet}>Your judgement, 1 to 5. Q = 10 × clarity + 6 × stability + 4 × framing.</p>
        {clash("ratings", SCALES.map(([name, label]) => (saved.ratings ? `${label} ${saved.ratings[name]}` : "")).filter(Boolean).join(", "))}
        {SCALES.map(([name, label]) => (
          <fieldset key={name} className={css.scale}>
            <legend>{label}</legend>
            {[1, 2, 3, 4, 5].map((value) => (
              <label key={value}>
                <input type="radio" name={`${key}-${name}`} checked={ratings[name] === value}
                  onChange={() => edit("ratings", { ...ratings, [name]: value })} />
                <span>{value}</span>
                <small>{RUBRIC[value]}</small>
              </label>
            ))}
          </fieldset>
        ))}
        <p className={css.tabular}>{clip.q === null ? "Not rated yet." : `Saved Q: ${clip.q}`}</p>
        <div className={css.actions}>
          <button type="button" className="btn" disabled={!!pending || !rated || !draft.ratings || clashes("ratings")}
            onClick={() => void save(`Rate ${clip.id}`, { ratings: ratings as Ratings }, ["ratings"])}>Save ratings</button>
        </div>
      </section>

      <section className={css.block}>
        {clash("note", saved.note)}
        <label>
          Editor note for this shot
          <textarea className="field" rows={2} maxLength={500} value={note} onChange={(e) => edit("note", e.target.value)} />
        </label>
        <div className={css.actions}>
          <button type="button" className="btn" disabled={!!pending || draft.note === undefined || clashes("note")}
            onClick={() => void save(`Note on ${clip.id}`, { note }, ["note"])}>Save note</button>
        </div>
      </section>

      {drafts.has(key) && (
        <div className={css.actions}>
          <p className={css.warn}>Unsaved changes.</p>
          <button type="button" className="btn" onClick={() => { drafts.delete(key); redraw(); }}>Discard changes</button>
        </div>
      )}

      <Permissions project={project} clip={clip} onWithdraw={() => void withdraw()} />
      <History project={project} clip={clip} />
    </div>
  );
}
