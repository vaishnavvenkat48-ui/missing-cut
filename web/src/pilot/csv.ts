import { COLUMNS, type Row } from "./protocol";

// A spreadsheet runs cells that start like this. Already-apostrophed ones get one more, so parsing can undo it exactly.
const RISKY = /^'*[=+\-@\t\r\n]/;

const cell = (value: string) => {
  const safe = RISKY.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

export function toCsv(rows: readonly Row[]): string {
  return [COLUMNS, ...rows.map((row) => COLUMNS.map((c) => row[c]))].map((line) => line.map(cell).join(",") + "\r\n").join("");
}

export function parseCsv(text: string): Row[] {
  const lines: string[][] = [];
  let line: string[] = [], value = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { line.push(value); value = ""; }
    else if (ch === "\n") { lines.push([...line, value]); line = []; value = ""; }
    else if (ch !== "\r") value += ch;
  }
  if (quoted) throw new Error("CSV ends inside a quoted value");
  if (value || line.length) lines.push([...line, value]);
  const [header, ...body] = lines;
  if (header?.join() !== COLUMNS.join()) throw new Error("Not a pilot CSV: wrong header");
  return body.map((cells) => {
    if (cells.length !== COLUMNS.length) throw new Error("CSV row has the wrong number of columns");
    return Object.fromEntries(COLUMNS.map((c, i) => {
      const v = cells[i]!;
      return [c, v.startsWith("'") && RISKY.test(v.slice(1)) ? v.slice(1) : v];
    })) as Row;
  });
}
