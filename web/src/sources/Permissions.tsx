import { useState } from "react";
import { api } from "../api/client";
import type { Clip, Project, Rights } from "../api/types";
import { useEditor } from "../state/editor";
import { openModal } from "./words";
import css from "./Permissions.module.css";

interface Props { project: Project; clip: Clip; onWithdraw: () => void }

export function Permissions({ project, clip, onWithdraw }: Props) {
  const { run, pending } = useEditor();
  const [asking, setAsking] = useState(false);
  const { rights } = clip;

  const set = (label: string, patch: Partial<Rights>) =>
    run(label, (m) => api.patchClip(project.id, clip.id, m, { rights: { ...rights, ...patch } }));

  return (
    <section className={css.block} aria-labelledby="permissions-heading">
      <h3 id="permissions-heading">Permissions</h3>
      <div className={css.row}>
        <p><strong>Review on this computer: allowed.</strong> {clip.id} can be watched and used in cuts here.</p>
        <button type="button" className="btn" disabled={!!pending} onClick={() => setAsking(true)}>Withdraw permission…</button>
      </div>
      <div className={css.row}>
        <p>
          <strong>External processing: {rights.external ? "allowed" : "not allowed"}.</strong>{" "}
          {rights.external ? "Three stills may be sent to an AI provider, after you agree each time." : "No stills leave this computer."}
        </p>
        <button type="button" className="btn" disabled={!!pending}
          onClick={() => void set(`External processing for ${clip.id}`, { external: !rights.external })}>
          {rights.external ? "Stop external processing" : "Allow external processing"}
        </button>
      </div>
      <div className={css.row}>
        <p>
          <strong>Public use: {rights.public ? "allowed" : "not allowed"}.</strong>{" "}
          {rights.public ? "It may appear in a public export." : "It cannot appear in a public export."}
        </p>
        <button type="button" className="btn" disabled={!!pending}
          onClick={() => void set(`Public use of ${clip.id}`, { public: !rights.public })}>
          {rights.public ? "Stop public use" : "Allow public use"}
        </button>
      </div>

      {asking && (
        <dialog ref={openModal} className={`paper ${css.dialog}`} aria-labelledby="withdraw-heading" onClose={() => setAsking(false)}>
          <h2 id="withdraw-heading">Withdraw permission for {clip.id}?</h2>
          <ul>
            <li>It stops playing now.</li>
            <li>Its video, stills, title, notes, ratings and review text are removed from this project. Undo cannot bring them back.</li>
            <li>Cuts that use it cannot be played or exported, and approval is cleared.</li>
            <li>Your original file is not touched. Copies already downloaded or shared stay where they are.</li>
            <li>To use it again, import it again with fresh permission.</li>
          </ul>
          <div className={css.actions}>
            <button type="button" className="btn" autoFocus onClick={() => setAsking(false)}>Keep {clip.id}</button>
            <button type="button" className={`btn ${css.danger}`} onClick={() => { setAsking(false); onWithdraw(); }}>
              Withdraw {clip.id}
            </button>
          </div>
        </dialog>
      )}
    </section>
  );
}
