// Every record here is synthetic. No study session has been run.
import { parseCsv, toCsv } from "./csv";
import { ASSIGNMENTS, buildRow, COLUMNS, lostText, paceMean, scorePrediction, summarise, type Row, type RowInput } from "./protocol";

const input = (over: Partial<RowInput> = {}): RowInput => ({
  id: "01", order: 0, startedAt: 1000, endedAt: 91_000, timedOut: false,
  draft: ["C03", "C05"], final: { revision: "r2", clipIds: ["C01", "C03"], prioritiesKept: 4 },
  proposal: { incoming: "C01", outgoing: "C05" }, predicted: [], actual: [], ...over,
});

test("all eight IDs follow the protocol table: both events and both conditions once, in the stated order", () => {
  const short = (id: string) => ASSIGNMENTS[id]!.map((t) => `${t.event}:${t.condition}`).join(" ");
  const table = [
    ["01", "02", "fest:standard theatre:missing_cut"], ["03", "04", "fest:missing_cut theatre:standard"],
    ["05", "06", "theatre:standard fest:missing_cut"], ["07", "08", "theatre:missing_cut fest:standard"],
  ];
  expect(Object.keys(ASSIGNMENTS).sort()).toEqual(["01", "02", "03", "04", "05", "06", "07", "08"]);
  for (const [a, b, expected] of table) for (const id of [a!, b!]) expect(short(id)).toBe(expected);
  expect(buildRow(input({ id: "07", order: 1 }))).toMatchObject({ event: "fest", condition: "standard", task_order: "2" });
});

test("the row has the exact 17 columns", () => {
  expect(COLUMNS.join()).toBe(
    "session_id,event,condition,task_order,elapsed_seconds,timed_out,decision,incoming,outgoing,predicted_lost,actual_lost,prediction_correct,final_revision,priorities_kept,pace_1,pace_2,pace_mean",
  );
  expect(Object.keys(buildRow(input()))).toEqual([...COLUMNS]);
});

test("prediction scoring: explicit None, wrong answer, order ignored, no swap is NA", () => {
  expect(scorePrediction([], [])).toBe("1");
  expect(scorePrediction(["reaction"], [])).toBe("0");
  expect(scorePrediction([], ["award"])).toBe("0");
  expect(scorePrediction(["entry", "award"], ["award", "entry"])).toBe("1");
  expect(scorePrediction(null, null)).toBe("NA");
  expect(buildRow(input({ proposal: null, predicted: null, actual: null }))).toMatchObject({
    incoming: "NA", outgoing: "NA", predicted_lost: "NA", actual_lost: "NA", prediction_correct: "NA",
  });
  expect(lostText([])).toBe("None");
});

test("a timeout records 240 seconds and the flag; an unchanged cut is kept", () => {
  expect(buildRow(input({ timedOut: true, endedAt: 999_000 }))).toMatchObject({ elapsed_seconds: "240", timed_out: "true", decision: "changed" });
  expect(buildRow(input({ final: { revision: "r1", clipIds: ["C03", "C05"], prioritiesKept: 3 } }))).toMatchObject({ elapsed_seconds: "90", decision: "kept" });
});

test("CSV round trips hostile text and no cell can run as a formula", () => {
  const hostile = ['=HYPERLINK("x")', "+1", "-2", "@cmd", "\tx", "\r=1", "'=1", "a,b", 'say "hi"', "line\r\nbreak", "", "O'Neil", "'plain"];
  const rows = hostile.map((text) => ({ ...buildRow(input()), final_revision: text }) as Row);
  const csv = toCsv(rows);
  expect(parseCsv(csv)).toEqual(rows);
  expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  for (const text of ["+1", "-2", "@cmd"]) expect(csv).toContain(`,'${text},`);
  expect(() => parseCsv("a,b\r\n")).toThrow("header");
});

test("summary counts pairs with real denominators and skips missing values", () => {
  const row = (id: string, order: 0 | 1, over: Partial<Row> = {}) => ({ ...buildRow(input({ id, order })), ...over });
  const rows = [
    row("01", 0, { priorities_kept: "3", elapsed_seconds: "100" }), row("01", 1, { priorities_kept: "4", elapsed_seconds: "150" }),
    row("02", 0, { priorities_kept: "4", elapsed_seconds: "60", prediction_correct: "NA", timed_out: "true" }),
    row("02", 1, { priorities_kept: "4", elapsed_seconds: "50", prediction_correct: "0" }),
    row("03", 0, { priorities_kept: "1" }), // missing cut condition first, second task never finished
  ];
  rows[0]!.pace_mean = paceMean("3", "4");
  expect(paceMean("5", "NA")).toBe("NA");
  expect(summarise(rows)).toMatchObject({
    sessions: 3, rows: 5, missingRows: 1, pairs: 2,
    priorities: { n: 2, improved: 1, tied: 1, declined: 0 }, pace: { n: 0 },
    medianSeconds: { standard: 80, missing_cut: 100 }, slowerWithMissingCut: 1, timeouts: 1,
    accuracy: { standard: { correct: 1, scored: 1 }, missing_cut: { correct: 2, scored: 3 } },
  });
  expect(summarise([]).medianSeconds.standard).toBeNull();
});
