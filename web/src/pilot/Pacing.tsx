import { useState } from "react";
import type { Session } from "./db";
import css from "./Pilot.module.css";
import { paceMean } from "./protocol";

/** For raters: neutral codes only, in code order, with no session, condition or interface labels. */
export function Pacing({ sessions, save }: { sessions: Session[]; save: (s: Session) => Promise<void> }) {
  const [rater, setRater] = useState<"pace_1" | "pace_2" | "">("");
  const items = sessions
    .flatMap((session) => session.trials.flatMap((trial, order) => (trial.row && trial.code ? [{ session, trial, order, code: trial.code }] : [])))
    .sort((a, b) => a.code.localeCompare(b.code));

  const rate = (item: (typeof items)[number], value: string) => {
    const row = { ...item.trial.row!, [rater]: value };
    row.pace_mean = paceMean(row.pace_1, row.pace_2);
    const trials = item.session.trials.map((t, i) => (i === item.order ? { ...t, row } : t));
    return save({ ...item.session, trials });
  };

  return (
    <main className={css.page}>
      <section className={`paper ${css.panel}`}>
        <h1>Pacing ratings</h1>
        <p>Watch each cut, then rate its pacing from 1 (poor) to 5 (very good).</p>
        <fieldset className={css.actions}>
          <legend>You are</legend>
          <label className={css.check}><input type="radio" name="rater" checked={rater === "pace_1"} onChange={() => setRater("pace_1")} />Rater 1</label>
          <label className={css.check}><input type="radio" name="rater" checked={rater === "pace_2"} onChange={() => setRater("pace_2")} />Rater 2</label>
        </fieldset>
        {items.length === 0 && <p>No finished cuts yet. Run a session first.</p>}
        {rater && items.map((item) => (
          <article key={`${rater}-${item.code}`} className={css.single}>
            <h2>{item.code}</h2>
            <Reel code={item.code} urls={item.trial.lastHead.urls} />
            <label>
              Pacing of {item.code}
              <select className="field" value={item.trial.row![rater]} onChange={(e) => rate(item, e.target.value)}>
                {["NA", "1", "2", "3", "4", "5"].map((v) => <option key={v} value={v}>{v === "NA" ? "Not rated" : v}</option>)}
              </select>
            </label>
          </article>
        ))}
        <a href="/#/pilot">Back to the study</a>
      </section>
    </main>
  );
}

// Not CutPlayer: it prints clip titles, and raters should see footage only.
function Reel({ code, urls }: { code: string; urls: string[] }) {
  const [index, setIndex] = useState(0);
  const [running, setRunning] = useState(false);
  return (
    <video
      controls muted playsInline preload="metadata" aria-label={`Cut ${code}`} src={urls[index]}
      autoPlay={running}
      onPlay={() => setRunning(true)}
      onEnded={() => { setRunning(index < urls.length - 1); setIndex(index < urls.length - 1 ? index + 1 : 0); }}
    />
  );
}
