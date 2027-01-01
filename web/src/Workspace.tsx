import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { api } from "./api/client";
import type { Project } from "./api/types";
import { CompareView } from "./compare/CompareView";
import { DeliverPanel } from "./deliver/DeliverPanel";
import { History } from "./deliver/History";
import { Omissions } from "./omissions/Omissions";
import { CutPlayer, type CutPlayerHandle } from "./player/CutPlayer";
import { Timeline } from "./player/Timeline";
import { ReviewPanel } from "./sources/ReviewPanel";
import { SourceTray } from "./sources/SourceTray";
import { Brief } from "./start/Brief";
import { clipsOf, headOf, useEditor } from "./state/editor";
import css from "./Workspace.module.css";

const phone = typeof matchMedia === "function" ? matchMedia("(max-width: 899px)") : null;
const onPhone = (tell: () => void) => {
  phone?.addEventListener("change", tell);
  return () => phone?.removeEventListener("change", tell);
};

export function Workspace({ project }: { project: Project }) {
  const { selectedId, select, comparison } = useEditor();
  const narrow = useSyncExternalStore(onPhone, () => phone?.matches ?? false);
  const [slot, setSlot] = useState(0);
  const player = useRef<CutPlayerHandle>(null);
  const side = useRef<HTMLDivElement>(null);
  const compare = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  const head = headOf(project);
  const cut = head ? clipsOf(project, head.clip_ids) : [];
  const source = project.clips.find((c) => c.id === selectedId);
  const comparing = comparison !== null && head !== null;

  useEffect(() => setSlot(0), [head?.id]);

  // The tray sits below the panel it opens, so go there, and come back to the same place afterwards.
  useEffect(() => {
    if (selectedId) {
      if (!side.current?.contains(document.activeElement)) opener.current = document.activeElement;
      // Focusing alone would scroll a tall panel to its middle.
      side.current?.focus({ preventScroll: true });
      side.current?.scrollTo?.(0, 0);
      side.current?.scrollIntoView?.({ block: narrow ? "start" : "nearest" });
    } else if (opener.current) {
      const back = opener.current;
      opener.current = null;
      if (back instanceof HTMLElement && back.isConnected && back !== document.body) back.focus();
      else side.current?.focus();
    }
  }, [selectedId]);

  // Opened from far down the page, so show it from its first line.
  useEffect(() => { if (comparing) compare.current?.scrollIntoView?.({ block: "start" }); }, [comparing]);

  const panel = source ? (
    <>
      <div className={css.close}>
        <button type="button" className="btn" aria-label={`Close ${source.id}`} onClick={() => select(null)}>Close</button>
      </div>
      <ReviewPanel project={project} clip={source} />
    </>
  ) : <Omissions project={project} />;

  const areas: Record<string, [className: string | undefined, content: ReactNode]> = {
    brief: [css.full, <Brief project={project} />],
    compare: [css.full, comparing && <CompareView key={comparison.incoming} project={project} comparison={comparison} />],
    player: [css.seven, <><h2>Current cut</h2><CutPlayer ref={player} label="Current cut" clips={cut} onSlot={setSlot} /></>],
    side: [!head ? css.review : source ? `${css.five} ${css.reviewing}` : css.five, panel],
    timeline: [css.full, <Timeline project={project} activeIndex={slot} onPick={(index) => { setSlot(index); player.current?.seek(index * 4000); }} />],
    tray: [!head && source ? css.seven : css.full, <SourceTray project={project} />],
    deliver: [css.six, <DeliverPanel project={project} />],
    history: [css.six, <History project={project} />],
  };
  // Reading order follows what is on screen, so the DOM moves with the layout instead of using CSS order.
  const order = !head ? ["brief", "tray", source && "side", project.clips.length > 0 && "timeline"]
    : comparing ? ["brief", "compare", "tray", "deliver", "history"]
    : narrow ? ["player", "brief", "timeline", "side", "tray", "deliver", "history"]
    : ["brief", "player", "side", "timeline", "tray", "deliver", "history"];

  return (
    <main className={css.workspace}>
      <Header project={project} />
      <div className={css.grid}>
        {order.map((name) => name && (
          <div key={name} className={`${css.area} ${areas[name]![0]}`} {...(name === "side" ? { ref: side, tabIndex: -1 } : name === "compare" && { ref: compare })}>
            {areas[name]![1]}
          </div>
        ))}
      </div>
    </main>
  );
}

function Header({ project }: { project: Project }) {
  const { closeProject, pending, connection } = useEditor();
  return (
    <header className={css.header}>
      <button type="button" className="btn" onClick={closeProject}>All projects</button>
      <Name project={project} />
      {project.clips.some((c) => c.media_kind === "illustration") && <p className={css.label}>Illustrative footage</p>}
      <p className={css.saved}>{pending ? `${pending}…` : connection === "ok" ? "Saved on this computer" : "Not connected"}</p>
    </header>
  );
}

function Name({ project }: { project: Project }) {
  const { run, pending, announce } = useEditor();
  const [draft, setDraft] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);

  const close = () => { setDraft(null); setTimeout(() => button.current?.focus()); };
  async function save(event: FormEvent) {
    event.preventDefault();
    const name = draft!.trim();
    if (!name) return;
    if (name !== project.name) {
      if (!await run("Rename project", (m) => api.patchProject(project.id, m, { name }))) return;
      announce(`Renamed to ${name}.`);
    }
    close();
  }

  if (draft === null) {
    return (
      <div className={css.name}>
        <h1 title={project.name}>{project.name}</h1>
        <button ref={button} type="button" className="btn" onClick={() => setDraft(project.name)}>Rename</button>
      </div>
    );
  }
  return (
    <form className={css.name} onSubmit={save} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <label htmlFor="project-name" className="sr-only">Project name</label>
      <input id="project-name" className="field" autoFocus required maxLength={100} value={draft} onChange={(e) => setDraft(e.target.value)} />
      <button className="btn btn-primary" disabled={pending !== null || !draft.trim()}>Save name</button>
      <button type="button" className="btn" onClick={close}>Cancel</button>
    </form>
  );
}
