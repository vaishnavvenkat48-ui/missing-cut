import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import type { Job, Project } from "../api/types";
import { clipsOf, headOf, useEditor } from "../state/editor";
import styles from "./DeliverPanel.module.css";

const FORMATS = { edl: "cut list (EDL JSON)", mp4: "silent MP4" } as const;
const AUDIENCES = { local: "This computer", public: "Public use" } as const;
type Format = keyof typeof FORMATS;
type Audience = keyof typeof AUDIENCES;
const STATUS: Record<Job["status"], string> = {
  queued: "Waiting to start…", running: "Working…", done: "Ready to download.", failed: "Failed.", cancelled: "Cancelled.",
};

/** Approve, then export the cut list or the silent MP4. */
export function DeliverPanel({ project }: { project: Project }) {
  const { run, runJob, announce, pending } = useEditor();
  const [audience, setAudience] = useState<Audience>("local");
  const [jobs, setJobs] = useState<Record<string, Job>>({});
  const [progress, setProgress] = useState("");
  const render = useRef<HTMLButtonElement>(null);

  const head = headOf(project);
  const blocked = head?.blocked_ids ?? [];
  const approved = !!head && project.approved_revision_id === head.id && !blocked.length;
  const clips = clipsOf(project, head?.clip_ids ?? []);
  const uncleared = clips.filter((c) => !c.rights.public);
  const barred = audience === "public" && uncleared.length > 0;

  // Approving the same cut again must not bring back links the engine has already revoked.
  useEffect(() => {
    setJobs({});
    setProgress("");
  }, [project.id, project.approved_revision_id]);

  async function approve() {
    if (!head) return;
    if (!await run("Approve this cut", (m) => api.approve(project.id, m, head.id))) return;
    announce("Cut approved.");
    setTimeout(() => render.current?.focus()); // the Approve button is gone
  }

  async function make(format: Format) {
    if (!head) return;
    const key = `${format}-${audience}`;
    const what = `${FORMATS[format]} for ${AUDIENCES[audience].toLowerCase()}`;
    const words = (job: Job) => `${what}: ${STATUS[job.status]} ${job.status === "done" ? "" : job.message}`.trim();
    setJobs(({ [key]: _, ...rest }) => rest);
    setProgress(`${what}: ${STATUS.queued}`);
    const job = await runJob(
      format === "edl" ? "Make the cut list" : "Render the MP4",
      (m) => api.exportCut(project.id, m, { revision_id: head.id, format, audience }),
      (next) => setProgress(words(next)),
    );
    if (!job) return setProgress("");
    setJobs((all) => ({ ...all, [key]: job }));
    setProgress(words(job));
    announce(words(job));
  }

  const ready = (Object.keys(FORMATS) as Format[]).flatMap((format) =>
    (Object.keys(AUDIENCES) as Audience[]).flatMap((who) => {
      const job = jobs[`${format}-${who}`];
      const valid = approved && job?.status === "done" && job.revision_id === head?.id && job.output_url
        && !(who === "public" && uncleared.length);
      return valid ? [{ format, who, url: job.output_url! }] : [];
    }));

  return (
    <section className={`paper ${styles.panel}`} aria-labelledby="deliver-title">
      <h2 id="deliver-title">Deliver</h2>
      {!head ? (
        <p>No cut yet. Draft one, then approve it here.</p>
      ) : (
        <>
          <p>
            {blocked.length
              ? `This cut cannot be approved: ${clips.filter((c) => blocked.includes(c.id)).map((c) => c.title).join(", ")} is unavailable. Draft a new cut.`
              : approved ? "This cut is approved." : "This cut is not approved. Approve it to make files from it."}
          </p>
          <p className={styles.small}>
            Approval covers this exact cut. Changing the cut, a label, a rating, a permission or the brief clears it,
            removes the download links, and needs a new approval.
          </p>
          {!approved ? (
            <button type="button" className="btn btn-primary" disabled={!!blocked.length || !!pending} onClick={approve}>
              Approve this cut
            </button>
          ) : (
            <>
              <fieldset className={styles.row}>
                <legend>Who is the file for?</legend>
                {(Object.keys(AUDIENCES) as Audience[]).map((who) => (
                  <label key={who}>
                    <input type="radio" name="audience" checked={audience === who} onChange={() => setAudience(who)} />
                    {AUDIENCES[who]}
                  </label>
                ))}
              </fieldset>
              {barred && (
                <p className={styles.warn}>
                  Not cleared for public use: {uncleared.map((c) => c.title).join(", ")}. Record public permission for each, or choose this computer.
                </p>
              )}
              <div className={styles.row}>
                <button type="button" className="btn" disabled={barred || !!pending} onClick={() => make("edl")}>
                  Make the cut list (EDL JSON)
                </button>
                <button ref={render} type="button" className="btn btn-primary" disabled={barred || !!pending} onClick={() => make("mp4")}>
                  Render the silent MP4
                </button>
              </div>
              {progress && <p>{progress[0]!.toUpperCase() + progress.slice(1)}</p>}
              {ready.length > 0 && (
                <ul>
                  {ready.map(({ format, who, url }) => (
                    <li key={url}>
                      <a className={styles.link} href={url} download>
                        Download {FORMATS[format]}, {AUDIENCES[who].toLowerCase()}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
