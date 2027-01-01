import assert from 'node:assert';
import fs from 'node:fs';
import { pickQuestion } from './rule.mjs';
import { readRun, sourceLine, question, offers, loss } from './story.mjs';

const raw = JSON.parse(fs.readFileSync(new URL('fixtures/example-run.json', import.meta.url)));
const run = readRun(raw);
const edit = change => { const r = structuredClone(raw); change(r, Object.fromEntries(r.clips.map(c => [c.id, c]))); return r; };

// The example run.
assert.equal(pickQuestion(run.clips, run.cut).id, 'C01');
assert.equal(question(run.clips[0]), 'I left out two people working on a cable. I can’t tell why it mattered. Do you know?');
const [a, b] = offers(run, 'C01');
assert.deepEqual([a.out, b.out], ['C06', 'C08']);
assert.deepEqual(a.cut, ['C01', 'C03', 'C05', 'C08', 'C10']);
assert.deepEqual(b.cut, ['C01', 'C03', 'C05', 'C06', 'C10']);
assert.equal(loss(run.clips, a).detail, '“Dance close” is cut. “Dance wide” still shows the dance.');
assert.equal(loss(run.clips, b).title, 'Lose the audience’s only reaction');

// A model that answers in full sentences is quoted, not spliced into ours.
assert.equal(question({ observation: 'Two people adjust a cable.' }),
  'I left this out: “Two people adjust a cable.” I can’t tell why it mattered. Do you know?');

// Every possible cut of five: two different offers, event order, and true words.
const ids = run.clips.map(c => c.id);
const pick = (from, n) => n ? from.flatMap((x, i) => pick(from.slice(i + 1), n - 1).map(r => [x, ...r])) : [[]];
let checked = 0;
for (const cut of pick(ids, 5)) for (const incoming of ids.filter(i => !cut.includes(i))) {
  const pair = offers({ clips: run.clips, cut }, incoming);
  assert.equal(new Set(pair.map(o => o.out)).size, 2);
  for (const o of pair) {
    assert.ok(cut.includes(o.out) && o.cut.includes(incoming) && !o.cut.includes(o.out) && o.cut.length === 5);
    const by = id => run.clips.find(c => c.id === id);
    const still = o.cut.some(id => by(id).activity === by(o.out).activity);
    assert.equal(/Nothing else/.test(loss(run.clips, o).detail), !still);
  }
  checked++;
}

// Where it came from.
assert.equal(sourceLine(run), 'Example AI run, written by the team. Illustrative footage.');
assert.equal(sourceLine(readRun(edit(r => Object.assign(r, { source: 'model', model: 'some-model', run_at: '2027-01-02T10:00:00+00:00' })))),
  'Saved run of some-model, 2 January 2027. Illustrative footage.');
assert.equal(sourceLine(readRun(edit(r => Object.assign(r, { source: 'model', model: 'some-model', run_at: '2027-01-02T10:00:00+00:00', footage: 'recording' })))),
  'Saved run of some-model, 2 January 2027');

// Broken files are refused.
for (const bad of [null, {}, edit(r => r.cut.pop()), edit(r => { r.cut[1] = 'C03'; }), edit(r => { r.source = 'model'; }),
  edit((r, c) => { c.C01.file = '../x.mp4'; }), edit((r, c) => { c.C01.reason = ''; }), edit((r, c) => { c.C02.id = 'C01'; })])
  assert.throws(() => readRun(bad));
// Whatever run is live now, it must load.
readRun(JSON.parse(fs.readFileSync(new URL('run.json', import.meta.url))));
console.log(`story: example, ${checked} cut and incoming pairs, source line, 8 broken files and the live run.json pass`);
