import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError, repeatIfDropped } from "../api/client";
import type { ProjectSummary } from "../api/types";
import { useEditor } from "../state/editor";
import { LAST_PROJECT } from "../state/EditorProvider";
import css from "./StartScreen.module.css";

const STILLS = Object.values(import.meta.glob<string>("./stills/*.jpg", { eager: true, import: "default" }));

/** Five of the twelve, by chance. It must never hint at what the engine will choose. */
function anyFive(): Set<number> {
  const kept = new Set<number>();
  while (kept.size < 5) kept.add(Math.floor(Math.random() * 12));
  return kept;
}

export function StartScreen() {
  const { connection, openProject, run } = useEditor();
  const [kept] = useState(anyFive);
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  // One ID per intent. It survives a lost reply, so trying again can never make a second project.
  const intents = useRef(new Map<string, string>());

  useEffect(() => {
    if (connection !== "ok") return;
    const abort = new AbortController();
    api.listProjects(abort.signal).then(
      ({ items }) => setProjects(items.reverse()),
      (e: Error) => { if (!abort.signal.aborted) setError(e.message); },
    );
    return () => abort.abort();
  }, [connection]);

  async function start(intent: string, label: string, create: (request_id: string) => Promise<{ id: string }>, after?: (id: string) => Promise<unknown>) {
    const request_id = intents.current.get(intent) ?? crypto.randomUUID();
    intents.current.set(intent, request_id);
    setBusy(label);
    setError(null);
    try {
      const { id } = await repeatIfDropped(() => create(request_id));
      await openProject(id);
      await after?.(id);
      intents.current.delete(intent);
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      if (e.kind === "http") intents.current.delete(intent);
      setError(e.kind === "offline" ? "The local engine did not answer. Try again: it can only open once." : e.message);
    } finally { setBusy(null); }
  }

  const sample = (key: "fest" | "theatre", mode: "guided" | "reviewed", label: string) =>
    start(`${key} ${mode}`, label, (request_id) => api.openSample({ request_id, key, mode }),
      (id) => run("Make the first draft", (m) => api.draft(id, m, [])));

  function createBlank(event: FormEvent) {
    event.preventDefault();
    const title = name.trim();
    if (title) void start(`blank ${title}`, "Creating your project", (request_id) => api.createProject({ request_id, name: title, priorities: [] }));
  }

  if (connection === "checking" && localStorage.getItem(LAST_PROJECT)) {
    return <main className={css.opening}><p role="status">Opening your last project…</p></main>;
  }

  const off = busy !== null || connection !== "ok";
  return (
    <main className={css.start}>
      <header className={css.top}>
        <p className={css.product}>The Missing Cut</p>
        <p>Illustrative footage</p>
      </header>

      <div className={css.sheet} role="img" aria-label="Twelve illustrated clips from a student festival. Five are bright and seven have faded.">
        {STILLS.map((src, i) => <img key={src} src={src} alt="" width={480} height={270} className={kept.has(i) ? undefined : css.gone} />)}
      </div>

      <div className={css.columns}>
        <section className={css.ask}>
          <h1>Who disappears when AI edits the story?</h1>
          <p className={css.lede}>Twelve clips came in. A twenty-second cut has room for five, and here a fixed rule picks the best-rated ones. See who that leaves out, and what it costs to bring them back.</p>
          <div className={css.samples}>
            <button type="button" className="btn btn-primary" disabled={off} onClick={() => void sample("fest", "guided", "Opening the festival")}>Open festival</button>
            <p>A first draft is made for you. One clip still needs your eyes.</p>
            <button type="button" className="btn" disabled={off} onClick={() => void sample("theatre", "reviewed", "Opening the rehearsal")}>Open rehearsal</button>
            <p>Theatre night. Twelve other clips, a different loss.</p>
            <button type="button" className="btn" disabled={off} onClick={() => void sample("fest", "reviewed", "Opening the reviewed festival")}>Open reviewed festival</button>
            <p>The same festival with every clip already confirmed.</p>
          </div>
          <p role="status" className={css.busy}>{busy && `${busy}…`}</p>
          {error && <p role="alert" className={css.error}>{error}</p>}
        </section>

        <section className={`paper ${css.projects}`} aria-labelledby="projects-title">
          <h2 id="projects-title">Your projects</h2>
          {naming ? (
            <form onSubmit={createBlank} onKeyDown={(e) => { if (e.key === "Escape") setNaming(false); }}>
              <label htmlFor="new-name">Project name</label>
              <input id="new-name" className="field" autoFocus required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
              <div className={css.row}>
                <button className="btn btn-primary" disabled={off || !name.trim()}>Create project</button>
                <button type="button" className="btn" onClick={() => setNaming(false)}>Cancel</button>
              </div>
            </form>
          ) : <button type="button" className="btn btn-primary" disabled={off} onClick={() => setNaming(true)}>Import clips</button>}
          <Saved projects={projects} offline={connection === "unreachable"} disabled={off} onOpen={(id) => void openProject(id)} />
        </section>
      </div>
      <footer className={css.foot}><a href="#/pilot">Study mode</a></footer>
    </main>
  );
}

function Saved({ projects, offline, disabled, onOpen }: { projects: ProjectSummary[] | null; offline: boolean; disabled: boolean; onOpen: (id: string) => void }) {
  if (!projects) return <p>{offline ? "Saved projects appear here once the local engine answers." : "Looking for saved projects…"}</p>;
  if (projects.length === 0) return <p>Nothing saved yet. Open the festival, or import clips of your own.</p>;
  return (
    <ul className={css.list}>
      {projects.map((p) => (
        <li key={p.id}>
          <button type="button" disabled={disabled} onClick={() => onOpen(p.id)}>
            <span>{p.name}</span>
            <small>{p.state_version === 1 ? "No changes yet" : p.state_version === 2 ? "1 change" : `${p.state_version - 1} changes`}</small>
          </button>
        </li>
      ))}
    </ul>
  );
}
