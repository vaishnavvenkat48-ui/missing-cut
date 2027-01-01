import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import type { Project } from "../api/types";
import { useEditor } from "../state/editor";
import css from "./ImportQueue.module.css";

interface Item {
  key: string; file: File; title: string; order: number; start: number; permitted: boolean;
  status: "ready" | "waiting" | "uploading" | "done" | "failed"; message: string; progress: number;
}

export function ImportQueue({ project }: { project: Project }) {
  const editor = useEditor();
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  // The upload loop spans many renders, so it reads the latest of both through refs.
  const latest = useRef({ editor, items });
  latest.current = { editor, items };
  // Leaving the project unmounts the queue, and its loop must not go on writing.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const change = (key: string, patch: Partial<Item>) =>
    setItems((list) => list.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  function add(files: File[]) {
    let order = Math.max(0, ...project.clips.map((c) => c.source_order), ...latest.current.items.map((i) => i.order));
    setItems((list) => [...list, ...files.map((file): Item => ({
      key: crypto.randomUUID(), file, title: file.name.replace(/\.[^.]+$/, "").slice(0, 100) || "Clip",
      order: ++order, start: 0, permitted: false, status: "ready", message: "", progress: 0,
    }))]);
  }

  async function upload(keys: string[]) {
    setBusy(true);
    for (const key of keys) change(key, { status: "waiting", message: "" });
    for (const key of keys) {
      if (!here.current || (latest.current.editor.project && latest.current.editor.project.id !== project.id)) return;
      const item = latest.current.items.find((i) => i.key === key);
      if (!item) continue; // removed while waiting
      let reason = "";
      change(key, { status: "uploading", progress: 0, message: "Uploading…" });
      const job = await latest.current.editor.runJob(
        `Import ${item.title}`,
        (m) => api.uploadClip(project.id, m, {
          file: item.file, title: item.title.trim(), source_order: item.order, start_ms: Math.round(item.start * 1000),
        }, (progress) => change(key, { progress })).catch((error: Error) => { reason = error.message; throw error; }),
        (update) => change(key, { progress: 1, message: update.message || "Processing…" }),
      );
      const done = job?.status === "done";
      const message = done
        ? `Imported as ${job.clip_id}. Review it in Sources.`
        : job?.message || reason || "The import did not finish. Check Sources, then try again.";
      change(key, { status: done ? "done" : "failed", message });
      latest.current.editor.announce(`${item.title}: ${message}`);
    }
    setBusy(false);
  }

  const sendable = items.filter((i) => i.status === "ready" && i.permitted && i.title.trim() && i.order >= 1);
  const unpermitted = items.filter((i) => i.status === "ready" && !i.permitted).length;

  return (
    <section className={`paper ${css.queue}`} aria-labelledby="import-heading">
      <h3 id="import-heading">Import clips</h3>
      <label>
        Video files (.mp4, .mov or .webm)
        <input className="field" type="file" multiple accept=".mp4,.mov,.webm,video/*"
          onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ""; }} />
      </label>

      {items.length > 0 && (
        <ul className={css.list}>
          {items.map((item) => {
            const locked = busy && (item.status === "uploading" || item.status === "waiting");
            return (
              <li key={item.key} className={css.item} aria-label={item.file.name}>
                {item.status !== "done" && <Preview item={item} locked={locked} change={change} />}
                <div className={css.fields}>
                  <p className={css.name}>{item.file.name}</p>
                  {item.status !== "done" && (
                    <>
                      <label>
                        Title
                        <input className="field" value={item.title} maxLength={100} disabled={locked}
                          onChange={(e) => change(item.key, { title: e.target.value })} />
                      </label>
                      <label>
                        Event order
                        <input className="field" type="number" min={1} step={1} value={item.order || ""} disabled={locked}
                          onChange={(e) => change(item.key, { order: Math.max(0, Math.trunc(Number(e.target.value))) })} />
                      </label>
                      <label className={css.check}>
                        <input type="checkbox" checked={item.permitted} disabled={locked}
                          onChange={(e) => change(item.key, { permitted: e.target.checked })} />
                        I have permission to review this clip on this computer
                      </label>
                    </>
                  )}
                  {item.status === "uploading" && (
                    <progress aria-label={`Upload of ${item.file.name}`} value={item.progress < 1 ? item.progress : undefined} max={1} />
                  )}
                  {item.status === "waiting" && <p>Waiting for the clip before it…</p>}
                  {item.message && <p className={item.status === "failed" ? css.error : undefined}>
                    {item.status === "failed" && "Not imported: "}{item.message}
                  </p>}
                  <div className={css.actions}>
                    {item.status === "failed" && (
                      <button type="button" className="btn" disabled={busy || !!editor.pending || !item.permitted || !item.title.trim() || item.order < 1}
                        onClick={() => void upload([item.key])}>Try again</button>
                    )}
                    <button type="button" className="btn" disabled={locked}
                      onClick={() => setItems((list) => list.filter((i) => i.key !== item.key))}>
                      {item.status === "done" ? "Clear from list" : "Remove"}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {items.some((i) => i.status === "ready") && (
        <div className={`${css.actions} ${css.send}`}>
          <button type="button" className="btn btn-primary" disabled={busy || !!editor.pending || !sendable.length}
            onClick={() => void upload(sendable.map((i) => i.key))}>
            {sendable.length ? `Import ${sendable.length} ${sendable.length === 1 ? "clip" : "clips"}` : "Import clips"}
          </button>
          {unpermitted > 0 && <p>{unpermitted} waiting for your permission tick.</p>}
        </div>
      )}
    </section>
  );
}

const WINDOW = 4;

/** The file as it is on disk, looping over the four seconds that will be kept. */
function Preview({ item, locked, change }: { item: Item; locked: boolean; change: (key: string, patch: Partial<Item>) => void }) {
  const [url, setUrl] = useState<string>();
  const [duration, setDuration] = useState<number>();
  const [broken, setBroken] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const made = URL.createObjectURL(item.file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [item.file]);

  const last = duration === undefined ? 0 : Math.max(0, Math.floor((duration - WINDOW) * 10) / 10);
  const seek = (value: number) => {
    const start = Math.min(last, Math.max(0, value || 0));
    change(item.key, { start });
    if (video.current) video.current.currentTime = start;
  };

  return (
    <div className={css.preview}>
      {broken ? (
        <p>This browser cannot play the file. The import will say whether it can be used.</p>
      ) : (
        <video ref={video} src={url} muted playsInline controls preload="metadata" aria-label={`Preview of ${item.file.name}`}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          onError={() => setBroken(true)}
          onTimeUpdate={(e) => {
            const at = e.currentTarget.currentTime;
            if (at >= item.start + WINDOW || at < item.start - 0.25) e.currentTarget.currentTime = item.start;
          }} />
      )}
      {duration !== undefined && duration < WINDOW && (
        <p className={css.error}>This file is {duration.toFixed(1)} s long. A clip needs {WINDOW} s.</p>
      )}
      <div className={css.window}>
        <label>
          Start of the 4 s window
          <input type="range" min={0} max={last} step={0.1} value={item.start} disabled={locked || !last}
            onChange={(e) => seek(Number(e.target.value))} />
        </label>
        <label>
          Start (seconds)
          <input className="field" type="number" min={0} max={last} step={0.1} value={item.start} disabled={locked || !last}
            onChange={(e) => seek(Number(e.target.value))} />
        </label>
      </div>
      <p className="timecode">Keeps {item.start.toFixed(1)} s to {(item.start + WINDOW).toFixed(1)} s</p>
    </div>
  );
}
