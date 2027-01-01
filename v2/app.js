import { pickQuestion } from './rule.mjs';
import { paintScene, backlot, people, followScroll } from './world.mjs';
import { createDeck } from './cards.mjs';
import { createAir } from './air.mjs';
import { createSparks } from './sparks.mjs';
import { readRun, sourceLine, leadLine, count, sentence, question, offers, loss } from './story.mjs';

const $ = id => document.getElementById(id);
const SHOT = 4;  // seconds, the length every clip is cut to
const KEY = 'missing-cut';
const FADE = 24; // px at the foot of the bar in which words fade out
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const sparks = createSparks($('sparks'), calm);

let run, asked, pair, state, art;
const clip = id => run.clips.find(c => c.id === id);
const still = c => `clips/${c.file.replace(/mp4$/, 'jpg')}`;
const say = text => { $('say').textContent = text; };

function el(tag, props, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}
/** In this page's type, italic is always what is missing. */
const missing = text => el('em', {}, text);
const picture = c => el('img', { src: still(c), alt: '', width: 1280, height: 720 });

// ---- One shot, as a button that plays in place ----

let stopShot = () => {};

function shot(c) {
  const button = el('button', { type: 'button', className: 'shot' }, picture(c));
  const label = verb => button.setAttribute('aria-label', `${verb} “${c.title}”`);
  label('Play');
  button.onclick = () => {
    const playing = button.querySelector('video');
    stopShot();
    if (playing) return;
    const video = el('video', { muted: true, playsInline: true, src: `clips/${c.file}`, tabIndex: -1 });
    const stop = () => { video.remove(); label('Play'); stopShot = () => {}; };
    video.onended = stop;
    video.onerror = () => { stop(); say(`“${c.title}” did not load. Its still picture stays.`); };
    button.append(video);
    label('Stop');
    stopShot = stop;
    video.play().catch(() => {});
  };
  return button;
}

const strip = (node, cut) => node.replaceChildren(...cut.map(clip).map(c =>
  el('li', { className: c.id === asked?.id ? 'returned' : '' }, shot(c), el('p', {}, c.title))));

// ---- The film takes over the window: two stacked videos, one plays while the other loads the next shot ----

const videos = [...document.querySelectorAll('.stage video')];
let film = null;

function load(video, c) {
  video.dataset.id = c.id;
  video.src = `clips/${c.file}`;
}

/** Plays a cut from the picture `from`, grows to the whole window, and shrinks back before `done`. */
function playFilm(cut, { from, label = '', leave = 'Skip', done }) {
  stopShot();
  closeFilm();
  film = { cut, from, done, index: -1, still: 0, paused: false, last: performance.now() };
  $('film-label').textContent = label;
  $('pause').textContent = 'Pause';
  $('skip').textContent = leave;
  $('film').hidden = false;
  document.querySelector('main').inert = document.querySelector('header .quiet').inert = true;
  document.documentElement.classList.add('filming');
  $('pause').focus({ preventScroll: true });
  grow(from);
  nextShot();
  tick();
}

/** Where the small picture is now, as a transform of the full-size film. */
function grow(from, back = false) {
  const small = from?.getBoundingClientRect(), stage = document.querySelector('.stage'), full = stage.getBoundingClientRect();
  if (calm.matches || !small?.width || small.bottom < 0 || small.top > innerHeight) return Promise.resolve();
  const x = small.x + small.width / 2 - full.x - full.width / 2, y = small.y + small.height / 2 - full.y - full.height / 2;
  const frames = [{ transform: `translate(${x}px, ${y}px) scale(${small.width / full.width}, ${small.height / full.height})` }, { transform: 'none' }];
  return stage.animate(back ? frames.reverse() : frames, { duration: back ? 550 : 850, easing: 'cubic-bezier(.45, .05, .2, 1)' }).finished;
}

function closeFilm() {
  if (!film) return;
  cancelAnimationFrame(film.frame);
  videos.forEach(v => v.pause());
  film = null;
}

async function finishFilm() {
  const { done, from } = film;
  closeFilm();
  document.documentElement.classList.remove('filming');
  await grow(from, true);
  if (film) return; // another film began meanwhile
  $('film').hidden = true;
  document.querySelector('main').inert = document.querySelector('header .quiet').inert = false;
  videos.forEach(v => { v.classList.remove('front'); });
  done();
}

function nextShot() {
  const now = film, c = clip(now.cut[++now.index]);
  now.still = 0;
  if (!c) return finishFilm();
  const video = videos[now.index % 2], other = videos[(now.index + 1) % 2];
  if (video.dataset.id !== c.id || video.currentTime || video.error) load(video, c);
  say(`${c.title}. ${sentence(c.observation)}`);
  now.video = video;
  const show = () => {
    if (film !== now || now.video !== video || now.shown === now.index) return;
    now.shown = now.index;
    video.classList.add('front');
    other.classList.remove('front');
    const after = clip(now.cut[now.index + 1]);
    if (after) load(other, after);
  };
  // A clip that will not play is held as its still for the same four seconds.
  const hold = () => {
    if (film !== now || now.video !== video) return;
    now.video = null;
    $('still').src = still(c);
    videos.forEach(v => v.classList.remove('front'));
  };
  video.onended = () => { if (film === now && now.video === video) nextShot(); };
  video.onerror = hold;
  video.onplaying = show; // not the play() promise: a pause at that moment cancels it
  video.play().catch(error => { if (error.name !== 'AbortError') hold(); });
}

function tick(time = performance.now()) {
  if (!film) return;
  const step = Math.min(time - film.last, 1000) / 1000; // a stalled tab must not skip a shot
  film.last = time;
  if (!film.video && !film.paused) {
    film.still += step;
    if (film.still >= SHOT) { nextShot(); if (!film) return; }
  }
  const total = film.cut.length * SHOT;
  const at = Math.min(total, film.index * SHOT + (film.video?.currentTime ?? film.still));
  $('bar').style.transform = `scaleX(${at / total})`;
  $('time').textContent = `0:${String(Math.floor(at)).padStart(2, '0')}`;
  film.frame = requestAnimationFrame(tick);
}

function togglePause() {
  film.paused = !film.paused;
  $('pause').textContent = film.paused ? 'Play' : 'Pause';
  if (!film.video) return;
  if (film.paused) film.video.pause(); else film.video.play().catch(() => {});
}

// ---- The page: every step is a scene below the last one. A scene that needs an answer is added after it. ----

const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: this tab only */ } };
const quoted = text => `“${text.replaceAll('“', '‘').replaceAll('”', '’')}”`;
const words = () => state.answer?.kind === 'words' ? state.answer : null;
const dropped = () => run.clips.filter(c => !run.cut.includes(c.id));

const open = {
  cover: () => true,
  watch: () => true,
  guess: () => state.watched,
  see: () => state.guess !== null,
  ask: () => state.heard && Boolean(asked),
  choose: () => ['words', 'private'].includes(state.answer?.kind),
  end: () => state.decided,
};
const order = Object.keys(open);
const painted = {};
const airs = {};
const quiet = { x0: 0, x1: 0.45 }; // where the words are
const across = { x0: -1, x1: 2 }; // words the whole way over

/** Adds or removes scenes to match what has been answered, and refills the ones named. */
function update(...changed) {
  for (const id of order) {
    const node = $(id), was = node.hidden;
    node.hidden = !open[id]();
    if (!node.hidden && (was || changed.includes(id))) fill[id]();
  }
  document.body.classList.toggle('healed', Boolean(state.decided && asked && state.cut.includes(asked.id)));
  $('again').hidden = !state.watched;
  save();
}

/** Glides to a scene and moves focus to its heading, or to `focus`. */
function glide(id, focus = document.querySelector(`#${id} :is(h1, h2)`), sudden = calm.matches) {
  focus.focus({ preventScroll: true });
  const from = scrollY, way = $(id).getBoundingClientRect().top, start = performance.now();
  cancelAnimationFrame(gliding);
  if (sudden) return scrollTo({ top: from + way, behavior: 'instant' });
  const step = now => {
    const t = Math.min(1, (now - start) / 900), eased = t < 0.5 ? 4 * t ** 3 : 1 - 4 * (1 - t) ** 3;
    scrollTo({ top: from + way * eased, behavior: 'instant' });
    if (t < 1) gliding = requestAnimationFrame(step);
  };
  gliding = requestAnimationFrame(step);
}
let gliding = 0;
// The visitor's own scrolling always wins.
for (const act of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(act, () => cancelAnimationFrame(gliding), { passive: true });

/** Paints a scene the first time it is needed, and gives it something in the air. */
function paint(id, make, air) {
  const host = document.querySelector(`#${id} .art`);
  if (!painted[id]) painted[id] = make(host);
  else painted[id].fit();
  const canvas = document.querySelector(`#${id} .air`);
  if (air && !airs[id]) {
    airs[id] = createAir(canvas, { reduced: calm.matches, ...air });
    near.observe(canvas);
  }
}
const near = new IntersectionObserver(seen => {
  for (const { target, isIntersecting } of seen) airs[target.parentElement.id][isIntersecting ? 'start' : 'stop']();
});

/** A scene from world.json whose pictures are simply stacked. Pictures tied to another clip stay out. */
const stacked = (key, more = () => {}, view) => host => paintScene(host, art[key], {
  compose(set, add) {
    for (const l of set.layers) if (!l.clip || l.clip === asked?.id) add(`art/${l.src}`, l, l.depth, 'layer');
    more(set, add);
  },
  view: set => [...(view ?? set.focus), 1],
});

const onScreen = id => picture(clip(id));

const fill = {
  cover() {
    paint('cover', host => backlot(host, art, { screen: () => onScreen(run.cut[0]) }), { kind: 'confetti', density: 1.7, quiet });
    people(painted.cover, dropped().map(c => c.id), []);
  },
  watch() {
    paint('watch', stacked('room', (set, add) => {
      add(onScreen(run.cut[0]), set.screen, 1, 'on-screen monitor');
      // The frames on the bench are drawn in perspective for the clips they show; any other shot lies flat.
      const spare = set.frames.filter(f => !run.cut.includes(f.clip));
      run.cut.forEach((id, i) => {
        const drawn = set.frames.find(f => f.clip === id), f = drawn ?? spare.shift();
        add(drawn ? `art/${f.src}` : still(clip(id)), f, f.depth, `bench bench-${i}${drawn ? '' : ' flat'}`);
      });
    }), { kind: 'embers', density: 1.7, quiet });
  },
  guess() {
    paint('guess', stacked('wall'), { kind: 'embers', density: 1.1, quiet: across });
    strip(document.querySelector('#guess .strip'), run.cut);
    const given = state.guess !== null;
    $('guess-form').hidden = given;
    $('guess-kept').hidden = !given;
    $('guess-kept').textContent = state.guess ? `You guessed ${quoted(state.guess)}` : 'No one came to mind.';
  },
  see() {
    paint('see', stacked('wall'), { kind: 'embers', density: 1.3, quiet: across });
    const shots = dropped();
    $('see-title').replaceChildren('The AI left out ', missing(`${count(shots.length)} shots.`));
    $('guessed').textContent = state.guess ? quoted(state.guess) : 'no one';
    deck?.destroy();
    deck = null;
    $('deck').replaceChildren();
    $('deck').hidden = state.all;
    const wall = document.querySelector('.dropped');
    wall.hidden = !state.all;
    if (state.all) wall.replaceChildren(...shots.map(c => el('li', {},
      el('div', { className: 'print' }, shot(c), el('h3', {}, c.title), el('p', {}, quoted(sentence(c.reason)))))));
    else deck = createDeck($('deck'), {
      cards: shots.map(c => ({ id: c.id, title: c.title, reason: sentence(c.reason), video: `clips/${c.file}`, poster: still(c) })),
      art: art.card, reduced: calm.matches, turned: state.turned,
      onTurn(id) { sparkle(); if (!state.turned.includes(id)) state.turned.push(id); $('to-ask').hidden = false; save(); },
      onAll() {
        sparkle();
        state.all = true;
        $('to-ask').hidden = false;
        save();
        setTimeout(() => { if (!state.all) return; fill.see(); $('see-title').focus({ preventScroll: true }); }, calm.matches ? 0 : 1500);
      },
    });
    $('see-note').textContent = asked ? '' : 'The AI has no question: each shot is already covered by the reel, or it can say why the shot mattered.';
    $('to-ask').textContent = asked ? 'Hear the AI’s one question' : 'Keep this reel';
    // The next step is offered once somebody has been seen.
    $('to-ask').hidden = !state.all && !state.turned.length;
  },
  ask() {
    const mine = Object.values(art.portrait).every(set => set.layers.some(l => l.clip === asked.id));
    paint('ask', stacked('portrait', (set, add) => { if (!mine) add(onScreen(asked.id), set.frame, 0.9, 'on-screen'); }), { kind: 'dust', density: 1.5, quiet, ...beam() });
    const text = question(asked), { answer, asking } = state;
    $('question').textContent = quoted(text).replaceAll('I can’t', 'I\u00a0can’t');
    $('question').classList.toggle('long', text.length > 110);
    document.querySelector('#ask .picture').replaceChildren(shot(asked));
    const often = run.runs?.dropped?.[asked.id];
    $('how-often').textContent = often ? `It was left out in ${often} of ${run.runs.valid} valid runs.` : '';

    document.querySelector('.replies').hidden = Boolean(answer || asking);
    $('tell-form').hidden = !asking;
    $('ask').classList.toggle('telling', Boolean(asking));
    $('hand-over').hidden = asking !== 'witness';
    $('tell-form').reset();
    clearErrors();
    $('answered').hidden = !answer || Boolean(asking);
    if (!answer) return;
    document.querySelector('#answered p').textContent = {
      words: () => `They said: ${quoted(answer.words)}`,
      private: () => 'Someone answered, and asked to keep their words private.',
      didnt: () => 'You said it didn’t matter. The AI won’t ask again.',
      unknown: () => 'Nobody here knew. The AI won’t make up a reason.',
    }[answer.kind]();
    $('change-answer').hidden = answer.kind === 'didnt';
    $('change-answer').textContent = answer.kind === 'unknown' ? 'Answer it now' : 'Change the answer';
  },
  choose() {
    paint('choose', stacked('dusk', undefined, [0.5, 0]), { kind: 'embers', density: 1.1, quiet: across }); // its skyline stays below the words
    $('choose-note').textContent = `“${asked.title}” can come back, but the reel stays at twenty seconds.`;
    document.querySelector('.back .picture').replaceChildren(shot(asked));
    document.querySelector('.back figcaption').textContent = words() ? quoted(words().words) : asked.title;
    document.querySelector('.offers').replaceChildren(...pair.map((offer, i) => {
      const name = 'AB'[i], out = clip(offer.out), { title, detail } = loss(run.clips, offer);
      const button = (verb, primary, onclick) => {
        const b = el('button', { type: 'button', className: `btn ${primary}`, id: `${verb}-${name}`, onclick }, `${verb} ${name}`);
        b.setAttribute('aria-describedby', `offer-${name}`);
        return b;
      };
      const frames = el('ol', { className: 'strip mini' }, ...offer.cut.map(clip).map(c =>
        el('li', { className: c.id === asked.id ? 'returned' : '' }, picture(c), el('p', {}, c.title))));
      return el('article', {},
        el('h3', { id: `offer-${name}` }, title),
        el('p', {}, detail),
        frames,
        el('div', { className: 'lost' }, el('div', { className: 'print' }, shot(out))),
        el('p', { className: 'row' },
          button('Play', '', () => playFilm(offer.cut, {
            from: frames.querySelector('img'),
            label: `Playing ${name}. Your reel has not changed.`,
            leave: 'Back',
            done: () => $(`Play-${name}`).focus({ preventScroll: true }),
          })),
          button('Apply', 'primary', () => decide(offer.cut))));
    }));
  },
  end() {
    paint('end', host => backlot(host, art, { morning: true, screen: () => onScreen(state.cut[0]) }), { kind: 'confetti', quiet });
    document.querySelector('#end .on-screen').src = still(clip(state.cut[0]));
    // The mist is gone and everyone is visible, except the people nobody could or would speak for.
    const back = asked && (state.cut.includes(asked.id) || words());
    const left = dropped().map(c => c.id);
    people(painted.end, left, left.filter(id => id !== asked?.id || back));

    const gone = run.cut.find(id => !state.cut.includes(id)), { kind } = state.answer ?? {};
    $('end-title').replaceChildren(...gone ? [`“${asked.title}” is in. `, missing(`“${clip(gone).title}” is out.`)] : ['You kept the AI’s reel.']);
    $('end-note').textContent =
      !asked ? 'The AI had nothing to ask about the shots it left out.'
      : kind === 'didnt' ? `You said “${asked.title}” didn’t matter. The AI won’t ask again.`
      : kind === 'unknown' ? 'One shot stays unanswered, and the AI won’t make up a reason.'
      : words() ? 'The reel ends with their words.'
      : 'Their words stay private. Nothing is added to the reel.';
    const said = words(), unanswered = kind === 'unknown';
    const card = (title, quote, credit) => [el('h3', {}, title), el('blockquote', {}, quoted(quote)), ...credit ? [el('p', {}, credit)] : []];
    $('card').replaceChildren(...said ? card('Behind this cut', said.words, said.credit) : unanswered ? card('Unanswered', question(asked)) : []);
    // With nobody's words to show, what happened is said in the sky instead.
    const plain = !said && !unanswered;
    if (plain) $('card').replaceChildren(el('p', { className: 'told' }, $('end-note').textContent));
    $('end-note').hidden = plain;
    $('end').classList.toggle('long', $('card').textContent.length > 110);
    strip(document.querySelector('#end .strip'), state.cut);
    $('undo').hidden = !state.history.length;
    $('reopen').hidden = !['words', 'private', 'unknown'].includes(kind);
    $('reopen').textContent = kind === 'unknown' ? 'Answer it now' : 'Choose again';
  },
};
let deck = null;
const sparkle = () => setTimeout(() => { const card = document.querySelector('[data-place=middle]'); if (card) sparks.around(card.getBoundingClientRect()); }, 300); // as the card swings through

/** The lamp of the portrait, as fractions of the scene, for the dust in its beam. */
function beam() {
  const set = matchMedia('(max-aspect-ratio: 1/1)').matches ? art.portrait.phone : art.portrait.wide;
  return { beam: { x: set.lamp.x / set.w, y: set.lamp.y / set.h, angle: 3.75, spread: 0.7, length: 0.7 } };
}

// ---- Choices ----

/** The only way the reel changes. Undo walks back through what this pushed. */
function change(cut) {
  if (String(cut) === String(state.cut)) return;
  state.history.push(state.cut);
  state.cut = cut;
}

function decide(cut) {
  change(cut);
  state.decided = true;
  update('end');
  glide('end');
  // Paper flies only when somebody came back.
  if (asked && cut.includes(asked.id)) setTimeout(sparks.cheer, 1000);
}

/** Asking again undoes everything that came from the last answer. */
function reopen() {
  Object.assign(state, { answer: null, asking: null, decided: false, cut: run.cut, history: [] });
  update('ask');
  glide('ask');
}

function clearErrors() { $('words-error').textContent = $('show-error').textContent = ''; $('words').removeAttribute('aria-invalid'); }

function wire() {
  $('enter').onclick = () => glide('watch');
  $('play').onclick = () => playFilm(run.cut, {
    from: document.querySelector('#watch .monitor'),
    done() {
      const first = !state.watched;
      state.watched = true;
      update();
      if (first) glide('guess'); else $('play').focus({ preventScroll: true });
    },
  });
  $('pause').onclick = togglePause;
  $('skip').onclick = finishFilm;
  document.onkeydown = e => { if (e.key === 'Escape' && film) finishFilm(); };

  const guessed = text => { state.guess = text.trim(); update('guess'); glide('see'); };
  $('guess-form').onsubmit = e => { e.preventDefault(); guessed($('guess-text').value); };
  $('no-guess').onclick = () => guessed('');
  $('to-ask').onclick = () => {
    if (!asked) return decide(run.cut);
    state.heard = true;
    update();
    glide('ask');
  };

  for (const b of document.querySelectorAll('[data-reply]')) b.onclick = () => {
    const kind = b.dataset.reply;
    if (kind === 'self' || kind === 'witness') {
      state.asking = kind;
      update('ask');
      $('tell-title').focus();
    } else {
      state.answer = { kind };
      update('ask');
      decide(run.cut);
    }
  };
  $('words').oninput = () => { $('words-error').textContent = ''; $('words').removeAttribute('aria-invalid'); };
  for (const r of document.querySelectorAll('[name=show]')) r.onchange = () => { $('show-error').textContent = ''; };
  $('tell-back').onclick = () => { state.asking = null; update('ask'); glide('ask'); };
  $('tell-form').onsubmit = e => {
    e.preventDefault();
    clearErrors();
    const said = $('words').value.trim(), show = new FormData(e.target).get('show');
    if (!show) $('show-error').textContent = 'Choose yes or no. If you are not sure, choose no.';
    if (!said) { $('words-error').textContent = 'Write a few words, or go back.'; $('words').setAttribute('aria-invalid', 'true'); }
    if (!said || !show) return (said ? document.querySelector('[name=show]') : $('words')).focus();
    // A no means the words are never stored, so the next person at this screen cannot find them.
    state.answer = show === 'yes' ? { kind: 'words', words: said, credit: $('credit').value.trim() } : { kind: 'private' };
    state.asking = null;
    e.target.reset();
    update('ask', 'choose');
    glide('choose');
  };
  $('change-answer').onclick = reopen;

  $('keep').onclick = () => decide(run.cut);
  $('undo').onclick = () => {
    state.cut = state.history.pop();
    update('end');
    $('end-title').focus({ preventScroll: true });
    say('Undone. The previous reel is back.');
  };
  $('reopen').onclick = () => { if (state.answer.kind === 'unknown') reopen(); else glide('choose'); };
  $('play-final').onclick = () => playFilm(state.cut, {
    from: document.querySelector('#end .on-screen'),
    leave: 'Back',
    done: () => $('play-final').focus({ preventScroll: true }),
  });

  $('again').onclick = () => $('again-dialog').showModal();
  $('again-dialog').onclose = e => {
    if (e.target.returnValue !== 'yes') return;
    fresh();
    $('guess-form').reset();
    update('cover', 'watch');
    glide('cover', $('enter'), true);
  };
}

/** Which scene is under the bar (its colour) and in the middle (where a reload returns). */
function whereAmI() {
  const at = y => order.find(id => { const r = $(id).getBoundingClientRect(); return !$(id).hidden && r.top <= y && r.bottom > y; });
  const top = at(28), middle = at(innerHeight / 2);
  // The backlot is light until its dark foreground has reached the bar.
  const sunk = top && -$(top).getBoundingClientRect().top > innerHeight * 0.72;
  // Words fade out before they reach the bar, so nothing slides under it.
  const bar = document.querySelector('header').offsetHeight;
  for (const id of order) {
    const text = document.querySelector(`#${id} > .text`), box = text.getBoundingClientRect(), cut = bar - 18 - box.top;
    const crossing = cut > -FADE && box.bottom > 0;
    if (crossing) text.style.setProperty('--cut', `${cut}px`);
    text.classList.toggle('crossing', crossing);
  }
  document.body.dataset.top = top ?? '';
  if (top) document.body.dataset.bar = sunk ? 'dark' : $(top).dataset.bar ?? $(top).className.split(' ')[0];
  if (middle && middle !== state.at) { state.at = middle; save(); }
  document.body.dataset.at = state.at;
}

const runKey = () => [run.model, run.run_at, ...run.cut, ...run.clips.map(c => c.id)].join();
function fresh() {
  state = { run: runKey(), at: 'cover', watched: false, guess: null, turned: [], all: false, heard: false,
    asking: null, answer: null, decided: false, cut: run.cut, history: [] };
}

try {
  const reply = await fetch('run.json');
  if (!reply.ok) throw new Error('run.json did not load.');
  run = readRun(await reply.json().catch(() => { throw new Error('run.json is not valid JSON.'); }));
  asked = pickQuestion(run.clips, run.cut);
  pair = asked && offers(run, asked.id);
  const world = await fetch('art/world.json');
  if (!world.ok) throw new Error('art/world.json did not load.');
  art = await world.json();
  $('source').textContent = sourceLine(run);
  $('lead').textContent = leadLine(run);
  wire();
  try { state = JSON.parse(sessionStorage.getItem(KEY)); } catch { /* start fresh */ }
  if (state?.run !== runKey()) fresh();
  update();
  $('boot').hidden = true;
  history.scrollRestoration = 'manual';
  if (state.at !== 'cover') glide(state.at, undefined, true);
  matchMedia('(max-aspect-ratio: 1/1)').onchange = () => requestAnimationFrame(() => { // after the pictures are rebuilt
    for (const id in airs) { near.unobserve(document.querySelector(`#${id} .air`)); airs[id].destroy(); delete airs[id]; }
    update(...order);
  });
  followScroll(calm, moved => {
    whereAmI();
    if (moved) Object.values(airs).forEach(a => a.push?.(moved));
  });
} catch (error) {
  $('boot').hidden = false;
  $('boot').textContent = `The reel could not open. ${error.message} Check that file, then reload.`;
  $('boot').classList.add('failed');
}
