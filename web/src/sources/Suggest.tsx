import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { Clip, Project, ProviderStatus } from "../api/types";
import { useEditor } from "../state/editor";
import { openModal } from "./words";
import css from "./Suggest.module.css";

const COMPANY = { gemini: "Google Gemini" };

/** Asking a model for a suggestion: only with a provider, the external right, and consent given just now. */
export function Suggest({ project, clip }: { project: Project; clip: Clip }) {
  const { runJob, pending, announce } = useEditor();
  const [provider, setProvider] = useState<ProviderStatus | null>(null);
  // What the person is looking at when they agree. Null while the dialog is shut.
  const [asked, setAsked] = useState<{ model: string; version: string } | null>(null);
  const [agreed, setAgreed] = useState(false);
  // Consent is for pictures the person can see, so count the ones that actually appeared.
  const [seen, setSeen] = useState<number[]>([]);
  const [broken, setBroken] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    api.provider(project.id, abort.signal).then(setProvider, () => {});
    return () => abort.abort();
  }, [project.id]);

  const model = provider?.available ? provider.model_id : null;
  if (!model || !provider) return <p className={css.quiet}>Manual review works without an AI suggestion.</p>;
  if (!clip.rights.external) return <p className={css.quiet}>Manual review works without it. To ask the AI, allow external processing below.</p>;

  const visible = !broken && seen.length === 3;

  async function send(consent: { model: string; version: string }) {
    setAsked(null);
    setProblem("");
    let reason = "";
    const job = await runJob(`Ask the AI about ${clip.id}`, (m) =>
      api.analyse(project.id, clip.id, m, { model_id: consent.model, media_version: consent.version })
        .catch((error: Error) => { reason = error.message; throw error; }));
    if (job?.status === "done") announce(`Suggestion for ${clip.id} is ready. Your decision is unchanged.`);
    else setProblem(`No suggestion: ${job?.message || reason || "the request did not finish."} Choose the activities yourself.`);
  }

  return (
    <div>
      <button type="button" className="btn" disabled={!!pending || clip.frames.length !== 3}
        onClick={() => { setAgreed(false); setSeen([]); setBroken(false); setAsked({ model, version: clip.media_version }); }}>
        Ask for an AI suggestion…
      </button>
      <p role="status">{problem}</p>
      {asked && (
        <dialog ref={openModal} className={`paper ${css.dialog}`} aria-labelledby="consent-heading" onClose={() => setAsked(null)}>
          <h2 id="consent-heading">Send three stills of {clip.id}?</h2>
          <p>Provider: {COMPANY[provider.provider]}. Model: {asked.model}. Only these three pictures are sent.</p>
          <ul className={css.stills}>
            {clip.frames.map((frame) => (
              <li key={frame.ms}>
                <img src={frame.url} alt={`Still at ${(frame.ms / 1000).toFixed(1)} s`} onError={() => setBroken(true)}
                  onLoad={() => setSeen((list) => (list.includes(frame.ms) ? list : [...list, frame.ms]))} />
                <span className="timecode">{(frame.ms / 1000).toFixed(1)} s</span>
              </li>
            ))}
          </ul>
          {broken && <p role="alert">A still did not load, so nothing can be sent. Close this and try again.</p>}
          <label className={css.check}>
            <input type="checkbox" checked={agreed} disabled={!visible} onChange={(e) => setAgreed(e.target.checked)} />
            I agree to send these three stills to {COMPANY[provider.provider]}
          </label>
          <div className={css.actions}>
            <button type="button" className="btn" onClick={() => setAsked(null)}>Cancel</button>
            <button type="button" className="btn btn-primary" disabled={!agreed || !visible || !!pending || asked.version !== clip.media_version}
              onClick={() => void send(asked)}>Send three stills</button>
          </div>
        </dialog>
      )}
    </div>
  );
}
