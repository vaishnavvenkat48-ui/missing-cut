import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { idbStore, type Session, type Store } from "./db";
import { Heading, Moved } from "./Heading";
import css from "./Pilot.module.css";
import { Records } from "./Records";
import { Pacing } from "./Pacing";
import { ASSIGNMENTS, DURATION_S, INSTRUCTION } from "./protocol";
import { Trial } from "./Trial";

/** Local study mode at #/pilot. Uses the real API and its own fresh projects. */
export function Pilot({ store = idbStore }: { store?: Store }) {
  // Staff screens are a query, not a deeper hash: the app mounts this page for "#/pilot" only.
  const view = new URLSearchParams(location.search).get("study");
  const moved = useRef(false);
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      setSessions(await store.all());
      setError("");
    } catch {
      setError("Study records cannot be read. Allow site storage for this page, then reload.");
    }
  }, [store]);

  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => {
    const title = document.title;
    // The product name would itself be a cue in the Standard condition.
    document.title = "Editing study";
    return () => { document.title = title; };
  }, []);
  // Runs after the first screen's own effects, so that screen does not take focus.
  useEffect(() => { if (sessions) moved.current = true; }, [sessions]);

  const save = async (session: Session) => {
    try {
      await store.put(session);
    } catch {
      setError("The record could not be saved. Check free disk space, then reload.");
      return;
    }
    await reload();
  };

  if (error) return <main className={css.page}><p role="alert">{error}</p></main>;
  if (!sessions) return <main className={css.page}><p role="status">Opening study records…</p></main>;
  if (view === "pacing") return <Pacing sessions={sessions} save={save} />;
  if (view === "records") return <Records sessions={sessions} erase={async () => { await store.clear(); await reload(); }} />;
  const active = sessions.find((s) => !s.done);
  return (
    <Moved value={moved}>
      <main className={css.page}>
        <p role="status">{active?.trials.at(-1)?.row?.timed_out === "true" && "Time is up. Your last saved cut was kept."}</p>
        <Run active={active} store={store} save={save} reload={reload} />
      </main>
    </Moved>
  );
}

function Run({ active, store, save, reload }: {
  active: Session | undefined; store: Store; save: (s: Session) => Promise<void>; reload: () => Promise<void>;
}) {
  const [stage, setStage] = useState<"consent" | "practice" | "id" | "thanks">("consent");

  if (!active) {
    if (stage === "practice") return <Practice next={() => setStage("id")} />;
    if (stage === "id") return <Identify store={store} done={reload} />;
    if (stage === "thanks") {
      return (
        <section className={`paper ${css.panel}`}>
          <Heading>Session saved. Thank you.</Heading>
          <button type="button" className="btn btn-primary" onClick={() => setStage("consent")}>Start another session</button>
        </section>
      );
    }
    return <Consent next={() => setStage("practice")} />;
  }

  const withdraw = async () => {
    if (!confirm("Stop and delete everything recorded in this session?")) return;
    await store.remove(active.id);
    setStage("consent");
    await reload();
  };
  const index = active.trials.findIndex((t) => !t.row);
  const current = index >= 0 ? index : active.trials.length;
  const leave = <button type="button" className={`btn ${css.leave}`} onClick={withdraw}>Withdraw and delete my session</button>;

  if (current >= 2) {
    return (
      <>
        <Observation finish={async (observation) => { setStage("thanks"); await save({ ...active, observation, done: true }); }} />
        {leave}
      </>
    );
  }
  return (
    <>
      <Trial key={`${active.id}-${current}`} session={active} order={current as 0 | 1} save={save} />
      {leave}
    </>
  );
}

function Consent({ next }: { next: () => void }) {
  const [agreed, setAgreed] = useState(false);
  return (
    <section className={`paper ${css.panel}`}>
      <Heading>Editing study</Heading>
      <p>You will practise, then edit two short videos, {DURATION_S / 60} minutes each. The footage is illustrative.</p>
      <p>This computer records your choices, your answers and your times under a two-digit number. It records no name, voice or picture, and sends nothing anywhere.</p>
      <p>Taking part is voluntary. You can stop at any time and delete your record.</p>
      <label className={css.check}>
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        I have read this and agree to take part.
      </label>
      <button type="button" className="btn btn-primary" disabled={!agreed} onClick={next}>Start practice</button>
    </section>
  );
}

// Practice clips are unrelated to both scored tasks and the choice is never saved.
function Practice({ next }: { next: () => void }) {
  const [cut, setCut] = useState(["01", "02"]);
  const [out, setOut] = useState("");
  const spare = ["01", "02", "03"].find((n) => !cut.includes(n))!;
  const video = (n: string, name: string) => (
    <figure>
      <video controls muted playsInline preload="metadata" src={`/api/practice/${n}.mp4`} aria-label={name} />
      <figcaption>{name}</figcaption>
    </figure>
  );
  return (
    <section className={`paper ${css.panel}`}>
      <Heading>Practice</Heading>
      <p>Play the clips. Swap the spare clip into the cut, then undo it if you like. Nothing here is saved.</p>
      <div className={css.cards}>
        {cut.map((n, i) => <div key={n}>{video(n, `Shot ${i + 1}: practice clip ${n}`)}</div>)}
        <div>{video(spare, `Spare: practice clip ${spare}`)}</div>
      </div>
      <fieldset>
        <legend>Shot to replace</legend>
        {cut.map((n) => (
          <label key={n} className={css.check}>
            <input type="radio" name="practice-out" checked={out === n} onChange={() => setOut(n)} />
            Practice clip {n}
          </label>
        ))}
      </fieldset>
      <div className={css.actions}>
        <button type="button" className="btn" disabled={!out} onClick={() => { setCut(cut.map((n) => (n === out ? spare : n))); setOut(""); }}>Apply swap</button>
        <button type="button" className="btn" disabled={cut.join() === "01,02"} onClick={() => { setCut(["01", "02"]); setOut(""); }}>Undo</button>
        <button type="button" className="btn btn-primary" onClick={next}>Finish practice</button>
      </div>
    </section>
  );
}

function Identify({ store, done }: { store: Store; done: () => Promise<void> }) {
  const [id, setId] = useState("");
  const [problem, setProblem] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ASSIGNMENTS[id]) return setProblem("Enter the two-digit number you were given, 01 to 08.");
    try {
      await store.add({ id, trials: [], observation: null, done: false });
    } catch {
      return setProblem(`Number ${id} already has a record. Use a different number.`);
    }
    await done();
  };
  return (
    <form className={`paper ${css.panel}`} onSubmit={submit}>
      <Heading>Your number</Heading>
      <label>
        Two-digit number, 01 to 08
        <input className="field" inputMode="numeric" autoComplete="off" maxLength={2} value={id} onChange={(e) => { setId(e.target.value.trim()); setProblem(""); }} />
      </label>
      {problem && <p role="alert">{problem}</p>}
      <p>{INSTRUCTION}</p>
      <button type="submit" className="btn btn-primary">Continue</button>
    </form>
  );
}

function Observation({ finish }: { finish: (text: string | null) => void }) {
  const [text, setText] = useState("");
  return (
    <section className={`paper ${css.panel}`}>
      <Heading>Last question</Heading>
      <label>
        Why did you keep or change the edit, and what confused you? Optional. Leave out names.
        <textarea className="field" rows={4} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <button type="button" className="btn btn-primary" onClick={() => finish(text.trim() || null)}>Save and finish</button>
    </section>
  );
}
