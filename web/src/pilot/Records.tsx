import { toCsv } from "./csv";
import type { Session } from "./db";
import css from "./Pilot.module.css";
import { summarise, type Paired } from "./protocol";

export const rowsOf = (sessions: Session[]) =>
  [...sessions].sort((a, b) => a.id.localeCompare(b.id)).flatMap((s) => s.trials.flatMap((t) => t.row ?? []));

function download(text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  link.download = "pilot-results.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

const counts = (p: Paired) => `${p.improved} improved, ${p.tied} tied, ${p.declined} declined (n = ${p.n})`;
const of = (a: { correct: number; scored: number }) => `${a.correct} of ${a.scored} scored`;

export function Records({ sessions, erase }: { sessions: Session[]; erase: () => Promise<void> }) {
  const rows = rowsOf(sessions);
  const s = summarise(rows);
  const seconds = (v: number | null) => (v === null ? "NA" : `${v} s`);
  const notes = sessions.flatMap((x) => (x.observation ? [x.observation] : []));
  const lines: [string, string][] = [
    ["Sessions with a finished task", String(s.sessions)],
    ["Task rows", `${s.rows} (${s.missingRows} missing)`],
    ["Complete pairs", String(s.pairs)],
    ["Priorities kept, Missing Cut against Standard", counts(s.priorities)],
    ["Pacing mean, Missing Cut against Standard", counts(s.pace)],
    ["Median time, Standard", seconds(s.medianSeconds.standard)],
    ["Median time, Missing Cut", seconds(s.medianSeconds.missing_cut)],
    ["Slower with Missing Cut", `${s.slowerWithMissingCut} of ${s.pairs} pairs`],
    ["Timed out", `${s.timeouts} of ${s.rows} rows`],
    ["Correct predictions, Standard", of(s.accuracy.standard)],
    ["Correct predictions, Missing Cut", of(s.accuracy.missing_cut)],
  ];
  return (
    <main className={css.page}>
      <section className={`paper ${css.panel}`}>
        <h1>Study records</h1>
        {rows.length === 0 ? <p>No finished tasks are stored in this browser. Run a session first.</p> : (
          <>
            <dl className={css.summary}>
              {lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
            <p>These counts describe these sessions only. Eight sessions cannot establish general effectiveness.</p>
          </>
        )}
        {notes.length > 0 && (
          <>
            <h2>Observations (not in the CSV)</h2>
            <ul>{notes.map((n, i) => <li key={i} className={css.note}>{n}</li>)}</ul>
          </>
        )}
        <div className={css.actions}>
          <button type="button" className="btn btn-primary" disabled={!rows.length} onClick={() => download(toCsv(rows))}>Export CSV</button>
          <button type="button" className="btn" disabled={!sessions.length} onClick={() => { if (confirm("Delete every study record in this browser? This cannot be undone.")) void erase(); }}>
            Delete all study records
          </button>
        </div>
        <a href="/#/pilot">Back to the study</a>
      </section>
    </main>
  );
}
