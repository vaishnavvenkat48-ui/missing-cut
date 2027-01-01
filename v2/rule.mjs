// One question per reel: the first dropped clip whose activity is absent
// from the cut and whose importance the model could not explain.
export function pickQuestion(clips, cut) {
  const shown = new Set(clips.filter(c => cut.includes(c.id)).map(c => c.activity));
  return clips.find(c => !cut.includes(c.id)
    && !shown.has(c.activity) && !c.meaning_known) ?? null;
}
// What a swap costs: the outgoing shot, plus its activity if that was the last one.
export function swapCost(clips, cut, out, incoming) {
  const by = Object.fromEntries(clips.map(c => [c.id, c]));
  const after = clips.map(c => c.id)
    .filter(id => id === incoming || (cut.includes(id) && id !== out));
  const kept = after.some(id => by[id].activity === by[out].activity);
  return { cut: after, lostShot: by[out].title, lostActivity: kept ? null : by[out].activity };
}
