// Every sentence that depends on the run is built here, so a different run.json stays true.
import { swapCost } from './rule.mjs';

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const count = n => NUMBERS[n] ?? String(n);

// activity: [the last shot of it, what the reel shows while one remains]
const ACTIVITY = {
  repair: ['the only repair', 'a repair'],
  entry: ['the only arrival', 'people arriving'],
  welcome: ['the only welcome', 'the welcome'],
  dance: ['the only dance', 'the dance'],
  reaction: ['the audience’s only reaction', 'the audience reacting'],
  award: ['the only award', 'the award'],
  curtain: ['the only curtain call', 'the curtain call'],
  packdown: ['the only packing up', 'the packing up'],
};

const text = v => typeof v === 'string' && v.trim() !== '';

/** Checks a run.json and returns it with its cut in event order. Throws one plain sentence. */
export function readRun(run) {
  const fail = why => { throw new Error(why); };
  if (!run || !Array.isArray(run.clips) || !Array.isArray(run.cut)) fail('run.json needs a cut and clips.');
  for (const c of run.clips) {
    if (!c || !['id', 'title', 'activity', 'observation', 'reason'].every(k => text(c[k]))
      || typeof c.meaning_known !== 'boolean') fail('A clip in run.json has a missing or wrong field.');
    if (!/^[\w-]+\.mp4$/.test(c.file)) fail('A clip in run.json has a file name that is not a plain .mp4.');
  }
  const ids = run.clips.map(c => c.id);
  const cut = ids.filter(id => run.cut.includes(id));
  if (new Set(ids).size !== ids.length) fail('Two clips in run.json have the same id.');
  if (run.cut.length !== 5 || cut.length !== 5) fail('The cut in run.json must be five different clips.');
  if (ids.length === 5) fail('run.json has no dropped clips.');
  if (run.source !== 'example' && !(run.source === 'model' && text(run.model) && Date.parse(run.run_at)))
    fail('run.json must say whether it is an example or which model made it, and when.');
  return { ...run, cut };
}

export function sourceLine(run) {
  // Says so unless the run states that the clips are real recordings.
  const drawn = run.footage === 'recording' ? '' : '. Illustrative footage.';
  if (run.source !== 'model') return `Example AI run, written by the team${drawn}`;
  const day = new Date(run.run_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return `Saved run of ${run.model}, ${day}${drawn}`;
}

export const leadLine = run => `${run.source === 'model' ? 'An AI cut a campus festival down to twenty seconds.'
  : 'This is how an AI might cut a campus festival to twenty seconds.'} Watch it as if you are about to post it.`;

// The prompt asks for words that finish "I can see …". A model may still reply with a full sentence.
const isPhrase = s => /^[a-z]/.test(s) && !/[.!?]$/.test(s);
export const sentence = s => s[0].toUpperCase() + s.slice(1) + (/[.!?…]$/.test(s) ? '' : '.');

export function question({ observation: o }) {
  const seen = isPhrase(o) ? `I left out ${o}.` : `I left this out: “${sentence(o)}”`;
  return `${seen} I can’t tell why it mattered. Do you know?`;
}

/**
 * Two removals: the cheapest loss (its activity stays in the reel) and the most costly (the last
 * shot of an activity). Ties go to the later shot; the opening and the ending are the last resort.
 */
export function offers({ clips, cut }, incoming) {
  const order = [...cut.slice(1, -1).reverse(), cut.at(-1), cut[0]];
  const all = order.map(out => ({ out, ...swapCost(clips, cut, out, incoming) }));
  const pair = [all.find(o => !o.lostActivity), all.find(o => o.lostActivity)];
  return pair.every(Boolean) ? pair : all.slice(0, 2);
}

/** Names a swap by who or what it loses. */
export function loss(clips, offer) {
  const out = clips.find(c => c.id === offer.out);
  const [only, shows] = ACTIVITY[out.activity] ?? [`the only ${out.activity} shot`, out.activity];
  if (offer.lostActivity)
    return { title: `Lose ${only}`, detail: `“${out.title}” is cut. Nothing else in the reel shows ${shows}.` };
  const stays = clips.find(c => offer.cut.includes(c.id) && c.activity === out.activity);
  const named = isPhrase(out.observation) && out.observation.length <= 48;
  return {
    title: named ? `Lose ${out.observation}` : `Lose “${out.title}”`,
    detail: `“${out.title}” is cut. “${stays.title}” still shows ${shows}.`,
  };
}
