// Pure study rules from MISSING_CUT.md section 8, "Fair pilot protocol".
export type StudyEvent = "fest" | "theatre";
export type Condition = "standard" | "missing_cut";
export type Task = { event: StudyEvent; condition: Condition };

export const DURATION_S = 240;
export const INSTRUCTION = "Create a coherent twenty-second story that reflects the four priorities. You may keep the draft or change it.";

const FS: Task = { event: "fest", condition: "standard" };
const FM: Task = { event: "fest", condition: "missing_cut" };
const TS: Task = { event: "theatre", condition: "standard" };
const TM: Task = { event: "theatre", condition: "missing_cut" };

export const ASSIGNMENTS: Readonly<Record<string, readonly [Task, Task]>> = {
  "01": [FS, TM], "02": [FS, TM],
  "03": [FM, TS], "04": [FM, TS],
  "05": [TS, FM], "06": [TS, FM],
  "07": [TM, FS], "08": [TM, FS],
};

export const COLUMNS = [
  "session_id", "event", "condition", "task_order", "elapsed_seconds", "timed_out", "decision", "incoming", "outgoing",
  "predicted_lost", "actual_lost", "prediction_correct", "final_revision", "priorities_kept", "pace_1", "pace_2", "pace_mean",
] as const;
export type Row = Record<(typeof COLUMNS)[number], string>;

/** "None" is an explicit answer; null is no answer. */
export function lostText(tags: readonly string[] | null): string {
  return tags === null ? "NA" : tags.length === 0 ? "None" : [...tags].sort().join(";");
}

export function scorePrediction(predicted: readonly string[] | null, actual: readonly string[] | null): "1" | "0" | "NA" {
  return predicted === null || actual === null ? "NA" : lostText(predicted) === lostText(actual) ? "1" : "0";
}

export function paceMean(a: string, b: string): string {
  return a === "NA" || b === "NA" ? "NA" : ((Number(a) + Number(b)) / 2).toFixed(1);
}

export interface RowInput {
  id: string; order: 0 | 1; startedAt: number; endedAt: number; timedOut: boolean;
  draft: readonly string[]; final: { revision: string; clipIds: readonly string[]; prioritiesKept: number };
  proposal: { incoming: string; outgoing: string } | null;
  predicted: readonly string[] | null; actual: readonly string[] | null;
}

export function buildRow(t: RowInput): Row {
  const { event, condition } = ASSIGNMENTS[t.id]![t.order];
  const elapsed = t.timedOut ? DURATION_S : Math.min(DURATION_S, Math.max(0, Math.round((t.endedAt - t.startedAt) / 1000)));
  return {
    session_id: t.id, event, condition, task_order: String(t.order + 1),
    elapsed_seconds: String(elapsed), timed_out: String(t.timedOut),
    decision: t.draft.join() === t.final.clipIds.join() ? "kept" : "changed",
    incoming: t.proposal?.incoming ?? "NA", outgoing: t.proposal?.outgoing ?? "NA",
    predicted_lost: lostText(t.predicted), actual_lost: lostText(t.actual),
    prediction_correct: scorePrediction(t.predicted, t.actual),
    final_revision: t.final.revision, priorities_kept: String(t.final.prioritiesKept),
    pace_1: "NA", pace_2: "NA", pace_mean: "NA",
  };
}

const median = (values: number[]): number | null => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2;
};

export interface Paired { n: number; improved: number; tied: number; declined: number }

function paired(pairs: [Row, Row][], column: "priorities_kept" | "pace_mean"): Paired {
  const out = { n: 0, improved: 0, tied: 0, declined: 0 };
  for (const [standard, cut] of pairs) {
    if (standard[column] === "NA" || cut[column] === "NA") continue;
    const diff = Number(cut[column]) - Number(standard[column]);
    out.n += 1;
    out[diff > 0 ? "improved" : diff < 0 ? "declined" : "tied"] += 1;
  }
  return out;
}

/** Descriptive counts only. "improved" means higher with Missing Cut than with Standard for the same person. */
export function summarise(rows: readonly Row[]) {
  const sessions = [...new Set(rows.map((r) => r.session_id))];
  const find = (id: string, c: Condition) => rows.find((r) => r.session_id === id && r.condition === c);
  const pairs = sessions.flatMap((id): [Row, Row][] => {
    const s = find(id, "standard"), m = find(id, "missing_cut");
    return s && m ? [[s, m]] : [];
  });
  const accuracy = (c: Condition) => {
    const scored = rows.filter((r) => r.condition === c && r.prediction_correct !== "NA");
    return { correct: scored.filter((r) => r.prediction_correct === "1").length, scored: scored.length };
  };
  return {
    sessions: sessions.length,
    rows: rows.length,
    // Against the sessions that were started, not an assumed eight.
    missingRows: sessions.length * 2 - rows.length,
    pairs: pairs.length,
    priorities: paired(pairs, "priorities_kept"),
    pace: paired(pairs, "pace_mean"),
    medianSeconds: {
      standard: median(pairs.map(([s]) => Number(s.elapsed_seconds))),
      missing_cut: median(pairs.map(([, m]) => Number(m.elapsed_seconds))),
    },
    slowerWithMissingCut: pairs.filter(([s, m]) => Number(m.elapsed_seconds) > Number(s.elapsed_seconds)).length,
    timeouts: rows.filter((r) => r.timed_out === "true").length,
    accuracy: { standard: accuracy("standard"), missing_cut: accuracy("missing_cut") },
  };
}
