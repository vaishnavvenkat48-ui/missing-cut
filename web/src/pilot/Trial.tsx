import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/client";
import { TAGS, type Clip, type Mutation, type Option, type Project } from "../api/types";
import { CutPlayer } from "../player/CutPlayer";
import { SlotStrip } from "../player/SlotStrip";
import { clipsOf, headOf } from "../state/editor";
import { tagLabel } from "../ui/labels";
import type { Session, Trial as TrialRecord } from "./db";
import { Heading } from "./Heading";
import css from "./Pilot.module.css";
import { ASSIGNMENTS, buildRow, DURATION_S, INSTRUCTION } from "./protocol";

const names = (tags: readonly string[]) => (tags.length ? tags.map(tagLabel).join(", ") : "none");
const newId = () => crypto.randomUUID();
const newCode = () => "P-" + [...crypto.getRandomValues(new Uint8Array(4))].map((b) => "ACDEFGHJKMNPQRTUVWXY34679"[b % 25]).join("");

function snapshot(project: Project): TrialRecord["lastHead"] {
  const head = headOf(project)!;
  return {
    revision: head.id, clipIds: head.clip_ids, prioritiesKept: project.coverage.priority_count,
    urls: clipsOf(project, head.clip_ids).flatMap((c) => c.proxy_url ?? []),
  };
}

export function Trial({ session, order, save }: { session: Session; order: 0 | 1; save: (s: Session) => Promise<void> }) {
  const { event, condition } = ASSIGNMENTS[session.id]![order];
  const guided = condition === "missing_cut";
  const trial = session.trials[order];
  const [project, setProject] = useState<Project | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const finishing = useRef(false);
  const remaining = trial ? Math.max(0, Math.ceil((trial.deadline - now) / 1000)) : DURATION_S;

  // Once finishing starts, only the finished row may be written, so a late reply cannot erase it.
  const keep = (next: TrialRecord) => (finishing.current && !next.row ? Promise.resolve() : save({ ...session, trials: Object.assign([...session.trials], { [order]: next }) }));

  async function start() {
    setBusy(true);
    setProblem("");
    try {
      const opened = await api.openSample({ request_id: newId(), key: event, mode: "reviewed" });
      const drafted = await api.draft(opened.id, { base_version: opened.state_version, request_id: newId() }, []);
      const startedAt = Date.now();
      setProject(drafted);
      setNow(startedAt);
      await keep({
        projectId: drafted.id, startedAt, deadline: startedAt + DURATION_S * 1000, draft: headOf(drafted)!.clip_ids,
        lastHead: snapshot(drafted), proposal: null, predicted: null, actual: null, row: null, code: null,
      });
    } catch {
      setProblem("The task could not be opened. Check that the local engine is running, then try again.");
    }
    setBusy(false);
  }

  // Resume after a refresh: the server's head is the last saved cut.
  useEffect(() => {
    if (!trial || project) return;
    let live = true;
    api.getProject(trial.projectId).then(
      (p) => { if (live) { setProject(p); setProblem(""); } },
      () => { if (live) setProblem("The local engine did not answer. Start it, then try again."); },
    );
    return () => { live = false; };
  }, [trial?.projectId, attempt]);

  useEffect(() => {
    if (!trial) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [trial?.deadline]);

  async function finish(timedOut: boolean) {
    if (!trial || finishing.current) return;
    finishing.current = true;
    setBusy(true);
    const latest = await api.getProject(trial.projectId).catch(() => null);
    const final = latest?.head_id ? snapshot(latest) : trial.lastHead;
    const row = buildRow({
      id: session.id, order, startedAt: trial.startedAt, endedAt: Date.now(), timedOut,
      draft: trial.draft, final, proposal: trial.proposal, predicted: trial.predicted, actual: trial.actual,
    });
    await keep({ ...trial, lastHead: final, row, code: newCode() });
  }

  // A write in flight at the deadline is waited for, so the cut taken is the one actually saved.
  useEffect(() => {
    if (trial && !busy && remaining === 0) void finish(true);
  }, [trial, busy, remaining]);

  async function write(run: (m: Mutation) => Promise<Project>) {
    if (!trial || !project || busy || Date.now() >= trial.deadline) return false;
    setBusy(true);
    setProblem("");
    let saved: Project | null = null;
    try {
      saved = await run({ base_version: project.state_version, request_id: newId() });
    } catch {
      setProblem("That change could not be saved. Check the cut below and try again.");
      saved = await api.getProject(project.id).catch(() => null);
    }
    if (saved?.head_id) {
      setProject(saved);
      await keep({ ...trial, lastHead: snapshot(saved) });
    }
    setBusy(false);
    return true;
  }

  // The answer is already frozen here; only now is the exact result for that pair read from the engine.
  const unread = !!trial?.proposal && trial.predicted !== null && trial.actual === null;
  useEffect(() => {
    if (!unread || !trial?.proposal) return;
    let live = true;
    const { incoming, outgoing } = trial.proposal;
    api.options(trial.projectId, incoming).then(
      (result) => {
        const match = result.options.find((o) => o.outgoing === outgoing);
        if (live && match) void keep({ ...trial, actual: match.lost });
      },
      () => { if (live) setProblem("The swap could not be read. Check the local engine, then try again."); },
    );
    return () => { live = false; };
  }, [unread, attempt]);

  const heading = <Heading>Task {order + 1} of 2</Heading>;

  if (!trial) {
    return (
      <section className={`paper ${css.panel}`}>
        {heading}
        <p>{INSTRUCTION}</p>
        <p>You have {DURATION_S / 60} minutes. The clock starts when the footage appears.</p>
        {problem && <p role="alert">{problem}</p>}
        <button type="button" className="btn btn-primary" disabled={busy} onClick={start}>{busy ? "Opening…" : `Start task ${order + 1}`}</button>
      </section>
    );
  }

  const clock = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`;
  const left = remaining <= 30 ? "30 seconds left." : remaining <= 60 ? "1 minute left." : remaining <= 120 ? "2 minutes left." : "";
  const retry = problem && (
    <p role="alert" className={css.alert}>
      {problem} <button type="button" className="btn" onClick={() => { setProblem(""); setAttempt(attempt + 1); }}>Try again</button>
    </p>
  );

  return (
    <div className={css.task}>
      <header className={css.head}>
        {heading}
        <p className={css.clock}>Time left <time>{clock}</time></p>
        <p className="sr-only" role="status">{left}</p>
      </header>
      <p>{INSTRUCTION}</p>
      {retry}
      {!project?.head_id ? <p role="status">Opening your cut…</p> : (
        <Edit
          project={project} trial={trial} guided={guided} busy={busy} write={write} attempt={attempt} fail={setProblem}
          propose={(incoming, outgoing) => keep({ ...trial, proposal: { incoming, outgoing } })}
          answer={(predicted) => keep({ ...trial, predicted })}
        />
      )}
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => finish(false)}>Finish with this cut</button>
    </div>
  );
}

function Edit({ project, trial, guided, busy, write, attempt, fail, propose, answer }: {
  project: Project; trial: TrialRecord; guided: boolean; busy: boolean; attempt: number; fail: (problem: string) => void;
  write: (run: (m: Mutation) => Promise<Project>) => Promise<boolean>;
  propose: (incoming: string, outgoing: string) => Promise<void>;
  answer: (predicted: string[]) => Promise<void>;
}) {
  const head = headOf(project)!;
  const cut = useMemo(() => clipsOf(project, head.clip_ids), [project]);
  const sources = [...project.clips].filter((c) => c.eligible && !head.clip_ids.includes(c.id)).sort((a, b) => a.source_order - b.source_order);
  // Nothing is chosen for the participant.
  const [incoming, setIncoming] = useState("");
  const [outgoing, setOutgoing] = useState("");
  const [options, setOptions] = useState<Option[] | null>(null);
  const asked = !!trial.proposal && trial.predicted === null;
  const answered = trial.predicted !== null;
  const frozen = busy || asked || (answered && trial.actual === null);
  // Consequences appear only after the first prediction is saved.
  const reveal = guided && answered && trial.actual !== null;
  const source = sources.find((c) => c.id === incoming);
  const title = (id: string) => project.clips.find((c) => c.id === id)?.title ?? id;

  useEffect(() => {
    setOptions(null);
    if (!reveal || !source) return;
    let live = true;
    api.options(project.id, incoming).then((r) => { if (live) setOptions(r.options); }, () => { if (live) fail("The swap could not be read. Check the local engine, then try again."); });
    return () => { live = false; };
  }, [reveal, incoming, project.state_version, attempt]);

  const replace = useRef<HTMLHeadingElement>(null);
  const wasAsked = useRef(asked);
  useEffect(() => {
    if (wasAsked.current && !asked) replace.current?.focus();
    wasAsked.current = asked;
  }, [asked]);

  const clear = () => { setIncoming(""); setOutgoing(""); };
  const chosen = options?.find((o) => o.outgoing === outgoing);
  const unlocked = cut.filter((c) => !head.locks.includes(c.id));
  const ready = !!source && unlocked.some((c) => c.id === outgoing) && !frozen && (!reveal || !!chosen);

  async function swap() {
    if (!answered) return propose(incoming, outgoing);
    if (await write((m) => api.revise(project.id, m, { operation: "swap", incoming, outgoing }))) clear();
  }

  const label = (clip: Clip) => (
    <span>
      {clip.title}
      <span className={css.tags}>{names(clip.review.confirmed_tags)}</span>
    </span>
  );

  return (
    <>
      <p>The four priorities: <strong>{names(project.priorities)}</strong></p>

      <section className={css.panel}>
        <h2>Current cut</h2>
        <div className={css.single}><CutPlayer label="Current cut" clips={cut} /></div>
        <SlotStrip
          label="Current cut shots"
          clips={cut}
          marks={Object.fromEntries(head.locks.map((id) => [id, "Locked"]))}
          controls={(clip) => {
            const locked = head.locks.includes(clip.id);
            return (
              <button
                type="button" className="btn" disabled={frozen} aria-label={`${locked ? "Unlock" : "Lock"} ${clip.title}`}
                onClick={() => write((m) => api.revise(project.id, m, { operation: locked ? "unlock" : "lock", clip_id: clip.id }))}
              >
                {locked ? "Unlock" : "Lock"}
              </button>
            );
          }}
        />
        <button type="button" className="btn" disabled={frozen || !project.undo_target_id} onClick={() => write((m) => api.revise(project.id, m, { operation: "undo" }))}>
          Undo last change
        </button>
        {guided && (
          <div aria-live="polite">
            <p>{project.coverage.priority_count} of {project.coverage.priority_total} priorities in this cut.</p>
            {project.coverage.missing.map((tag) => (
              <p key={tag}>Missing: {tagLabel(tag)}. Available: {project.coverage.candidates[tag]?.map(title).join(", ") || "no source"}.</p>
            ))}
            {project.coverage.other_missing.length > 0 && <p>Also not in this cut: {names(project.coverage.other_missing)}.</p>}
          </div>
        )}
      </section>

      {asked ? <Predict answer={answer} /> : (
        <section className={`paper ${css.panel}`}>
          <h2 ref={replace} tabIndex={-1}>Replace a shot</h2>
          <fieldset disabled={frozen}>
            <legend>Source to add</legend>
            <div className={css.cards}>
              {sources.map((clip) => (
                <label key={clip.id} className={css.card}>
                  <input type="radio" name="incoming" checked={incoming === clip.id} onChange={() => { setIncoming(clip.id); setOutgoing(""); }} />
                  {clip.thumbnail_url && <img src={clip.thumbnail_url} alt="" />}
                  {label(clip)}
                </label>
              ))}
            </div>
          </fieldset>
          {source && <div className={css.single}><CutPlayer label="Source to add" clips={[source]} /></div>}
          <fieldset disabled={frozen}>
            <legend>Shot to replace</legend>
            {reveal && options ? (
              options.length === 0 ? <p>Every shot is locked. Unlock one to swap.</p> : options.map((o, i) => (
                <label key={o.outgoing} className={css.check}>
                  <input type="radio" name="outgoing" checked={outgoing === o.outgoing} onChange={() => setOutgoing(o.outgoing)} />
                  <span>
                    Shot removed: {title(o.outgoing)}{i === 0 && " (recommended)"}
                    <span className={css.tags}>
                      Gained: {names(o.gained)}. Last shot lost: {names(o.lost)}. {o.priority_count} of {project.coverage.priority_total} priorities. Mean Q {o.mean_q.toFixed(1)}.
                    </span>
                  </span>
                </label>
              ))
            ) : (
              unlocked.map((clip) => (
                <label key={clip.id} className={css.check}>
                  <input type="radio" name="outgoing" checked={outgoing === clip.id} onChange={() => setOutgoing(clip.id)} />
                  {label(clip)}
                </label>
              ))
            )}
            {!reveal && unlocked.length === 0 && <p>Every shot is locked. Unlock one to swap.</p>}
          </fieldset>
          {chosen && <div className={css.single}><CutPlayer label="Cut with this swap" clips={clipsOf(project, chosen.clip_ids)} /></div>}
          <div className={css.actions}>
            <button type="button" className="btn btn-primary" disabled={!ready} onClick={swap}>{answered ? "Apply swap" : "Propose swap"}</button>
            <button type="button" className="btn" disabled={frozen || (!incoming && !outgoing)} onClick={clear}>Keep current cut</button>
          </div>
        </section>
      )}
    </>
  );
}

function Predict({ answer }: { answer: (predicted: string[]) => Promise<void> }) {
  const [picked, setPicked] = useState<string[] | null>(null);
  const box = useRef<HTMLFieldSetElement>(null);
  useEffect(() => box.current?.focus(), []);
  const toggle = (tag: string, on: boolean) => {
    const next = on ? [...(picked ?? []), tag] : (picked ?? []).filter((t) => t !== tag);
    setPicked(next.length ? next : null);
  };
  return (
    <section className={`paper ${css.panel}`}>
      <fieldset ref={box} tabIndex={-1}>
        <legend>Which activities, if any, would disappear?</legend>
        <div className={css.cards}>
          {TAGS.map((tag) => (
            <label key={tag} className={css.check}>
              <input type="checkbox" checked={picked?.includes(tag) ?? false} onChange={(e) => toggle(tag, e.target.checked)} />
              {tagLabel(tag)}
            </label>
          ))}
          <label className={css.check}>
            <input type="checkbox" checked={picked?.length === 0} onChange={(e) => setPicked(e.target.checked ? [] : null)} />
            None
          </label>
        </div>
      </fieldset>
      <button type="button" className="btn btn-primary" disabled={!picked} onClick={() => answer(picked!)}>Save answer</button>
    </section>
  );
}
