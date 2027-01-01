import { useEffect, useRef, useSyncExternalStore } from "react";
import { Pilot } from "./pilot/Pilot";
import { StartScreen } from "./start/StartScreen";
import { useEditor } from "./state/editor";
import { Workspace } from "./Workspace";
import css from "./App.module.css";

function focusTitle() {
  const title = document.querySelector("h1");
  if (!title) return;
  title.tabIndex = -1;
  title.focus();
}

function onHash(tell: () => void) {
  window.addEventListener("hashchange", tell);
  return () => window.removeEventListener("hashchange", tell);
}

export function App() {
  const { project, connection } = useEditor();
  const hash = useSyncExternalStore(onHash, () => location.hash);
  const shown = useRef<string | null | undefined>(undefined);
  const id = project?.id ?? null;
  useEffect(() => {
    if (connection === "checking") return;
    const first = shown.current === undefined;
    const same = shown.current === id;
    shown.current = id;
    // The button that changed the screen is gone with it. Start the new screen at its title, which is also read out.
    if (!first && !same) focusTitle();
  }, [id, connection]);
  return (
    <>
      <Bar />
      {hash.startsWith("#/pilot") ? <Pilot /> : project ? <Workspace key={project.id} project={project} /> : <StartScreen />}
    </>
  );
}

/** One message at a time, with the one thing to do about it. */
function Bar() {
  const { notice, dismiss, connection, refresh } = useEditor();
  const seen = useRef(notice);
  useEffect(() => {
    if (seen.current === notice) return;
    seen.current = notice;
    // The button that was pressed, here or in a closed comparison, may be gone. Do not leave focus nowhere.
    const timer = setTimeout(() => {
      if (document.activeElement === document.body) focusTitle();
    }, 50);
    return () => clearTimeout(timer);
  }, [notice]);
  // The live containers stay mounted, or their first message would not be read out.
  return (
    <div className={css.bar}>
      <div role="alert">
        {notice && notice.kind !== "info" && <p className={css.caution}>{notice.message}</p>}
        {!notice && connection === "unreachable" && (
          <p className={css.caution}>Cannot reach the local engine. Start Missing Cut on this computer, then retry. Saved work is safe, and no internet is needed.</p>
        )}
      </div>
      <div role="status">{notice?.kind === "info" && <p>{notice.message}</p>}</div>
      {notice ? (
        <div className={css.actions}>
          {notice.action && (
            <button type="button" className="btn btn-primary" onClick={() => { dismiss(); notice.action!.run(); }}>{notice.action.label}</button>
          )}
          <button type="button" className="btn" onClick={dismiss}>Dismiss</button>
        </div>
      ) : connection === "unreachable" && (
        <div className={css.actions}>
          <button type="button" className="btn btn-primary" onClick={() => void refresh()}>Retry</button>
        </div>
      )}
    </div>
  );
}
