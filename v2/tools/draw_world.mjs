// Draws the dawn backlot: SVG in Chrome, exported as WebP with alpha, plus world.json.
// Run from a folder that has Playwright installed:  node <path>/v2/tools/draw_world.mjs
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const V2 = join(dirname(fileURLToPath(import.meta.url)), '..');
const ART = join(V2, 'art');
const { chromium } = createRequire(process.cwd() + '/')('playwright');

const INK = '#1E2646';
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
let seed = 7, uid = 0;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const grad = stops => {
  const id = 'g' + uid++;
  return [`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`, `url(#${id})`];
};
const shaded = (top, bottom, draw) => { const [def, ref] = grad([[0, top], [1, bottom]]); return def + draw(ref); };
const glow = (x, y, r, color, a = 1) => {
  const id = 'r' + uid++;
  return `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${a}"/><stop offset=".45" stop-color="${color}" stop-opacity="${a * .35}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`;
};
const rect = (x, y, w, h, f, rx = 0, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${extra}/>`;
const path = (d, f, extra = '') => `<path d="${d}" fill="${f}" ${extra}/>`;
const line = (pts, color, w, extra = '') => `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const circle = (x, y, r, f, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${extra}/>`;

/* ---------- people: the same hand as the clips, 100 units tall, feet at 0,0 ---------- */
const SKIN = ['#E0A47E', '#A9684A', '#F0BC96', '#8A5138'];
function person(o, tone = c => c) {
  const skin = tone(o.skin ?? SKIN[0]), hair = tone(o.hair ?? '#2A1C22'), top = tone(o.top), leg = tone(o.leg ?? '#2F3557');
  const armL = o.armL ?? [[-17, -53], [-18, -39]], armR = o.armR ?? [[17, -53], [18, -39]], stance = o.stance ?? 8, shoe = tone('#231E33');
  let s = `<ellipse cx="0" cy="0" rx="22" ry="3.5" fill="${INK}" opacity=".14"/>`;
  s += [-1, 1].map(d => line([[d * 5, -40], [d * stance, -3]], o.skirt ? skin : leg, o.skirt ? 7 : 9)).join('');
  s += [-1, 1].map(d => `<ellipse cx="${d * (stance + 2)}" cy="-2" rx="7" ry="3.4" fill="${shoe}"/>`).join('');
  if (o.hairStyle === 'long') s += path('M-14,-88 q-3,18 1,26 l26,0 q4,-8 1,-26z', hair);
  s += path('M-13,-66 q0,-8 13,-8 q13,0 13,8 l-2,29 q-11,4 -22,0z', top);
  if (o.skirt) s += path('M-11,-42 L-23,-19 q23,8 46,0 L11,-42z', tone(o.skirt)) + path('M-23,-19 q23,8 46,0', 'none', `stroke="${tone('#FFF3DC')}" stroke-width="2.6" stroke-linecap="round"`);
  if (o.sash) s += line([[-10, -68], [9, -42]], tone('#FFF3DC'), 4);
  if (o.apron) s += rect(-9, -55, 18, 26, tone(o.apron), 4);
  s += rect(-4, -76, 8, 8, skin, 3) + circle(0, -86, 12.5, skin);
  const curls = pts => pts.map(([x, y]) => circle(x, y, 6.5, hair)).join('');
  if (o.back) s += circle(0, -87, 13, hair);
  else if (o.hairStyle !== 'curly') s += path('M-13,-85 q-2,-16 13,-15 q16,0 13,16 q-4,-9 -13,-9 q-8,1 -13,8z', hair);
  if (o.hairStyle === 'curly') s += curls([[-11, -91], [-5, -97], [4, -98], [11, -93], [-13, -83], [13, -84]]);
  if (o.hairStyle === 'bun') s += circle(0, -102, 6, hair) + path('M-5,-99 q5,3 10,0', 'none', `stroke="${tone('#FFF3DC')}" stroke-width="1.6"`);
  if (o.hairStyle === 'cap') s += path('M-13,-89 q1,-13 13,-13 q13,0 13,13z', tone('#F2A93B')) + rect(4, -91, 15, 4, tone('#F2A93B'), 2);
  if (!o.back) s += [-4, 4].map(x => circle(x + (o.look ?? 0), -85, 1.5, tone('#3A2230'))).join('') +
    path(`M${-3.6 + (o.look ?? 0)},-80.5 q3.6,3.4 7.2,0`, 'none', `stroke="${tone('#3A2230')}" stroke-width="1.3" stroke-linecap="round"`) +
    [-7.6, 7.6].map(x => circle(x + (o.look ?? 0) * .5, -81.5, 2.2, tone('#F0807A'), 'opacity=".45"')).join('');
  for (const [sx, [elbow, hand]] of [[-11, armL], [11, armR]]) s += line([[sx, -67], elbow, hand], top, 7.5) + circle(hand[0], hand[1], 4.3, skin);
  return s;
}
const at = (x, y, h, inner) => `<g transform="translate(${x},${y}) scale(${h / 100})">${inner}</g>`;
const UP = s => [[s * 20, -76], [s * 16, -97]];
const OUT = s => [[s * 24, -62], [s * 37, -68]];
const dancer = (i, extra) => ({ top: '#F0A63C', skirt: '#1F8276', sash: true, hairStyle: 'bun', skin: SKIN[i % 4], ...extra });
const crowdCols = ['#E4695A', '#8573C4', '#E8A23E', '#A6E3CC', '#4E86A8', '#FFF0D0', '#B44E70'];

/* ---------- the dropped clips' people. x = centre, y = ground, u = size ---------- */
const FIGURES = {
  C02: (x, y, u, t) => { // entry queue at the ticket window
    let s = at(x + 128 * u, y - 4, 100 * u,
      rect(-34, -112, 68, 112, t('#237066'), 4) + rect(-22, -96, 44, 50, t('#FFD9A0'), 20) +
      path('M-46,-108 L0,-142 L46,-108z', t('#E0604F')) + rect(-42, -112, 84, 12, t('#F0A63C'), 4) +
      `<g transform="translate(0,-34) scale(.62)">${person({ top: '#E8A23E', hairStyle: 'cap', skin: SKIN[1] }, t).replace(/<ellipse[^>]*opacity=".14"\/>/, '')}</g>` + rect(-30, -48, 60, 8, t('#8E5A3C'), 3));
    ['#E4695A', '#A6E3CC', '#E8A23E', '#8573C4', '#4E86A8'].forEach((c, i) => {
      s += at(x - 140 * u + i * 47 * u, y + (i % 2) * 4, (124 + (i * 7) % 14) * u, person({ top: c, skin: SKIN[i % 4], look: 4, hairStyle: ['', 'long', 'bun', '', 'curly'][i], armL: [[-12, -52], [-8, -40]], armR: [[17, -52], [22, -44]] }, t));
    });
    return s + line([[x - 170 * u, y + 12], [x + 80 * u, y + 12]], t('#E8B64A'), 4 * u) + [-170, -87, -4, 80].map(dx => line([[x + dx * u, y + 24 * u], [x + dx * u, y + 4]], t('#E8B64A'), 5 * u)).join('');
  },
  C04: (x, y, u, t) => // the welcome: host at a microphone on a riser
    path(`M${x - 62 * u},${y} L${x - 50 * u},${y - 26 * u} L${x + 50 * u},${y - 26 * u} L${x + 62 * u},${y}z`, t('#8E5A3C')) +
    at(x, y - 24 * u, 166 * u, person({ top: '#E4695A', hairStyle: 'curly', skin: SKIN[3], armL: [[-20, -57], [-4, -62]], armR: [[24, -66], [33, -86]] }, t) +
      line([[-3, -63], [6, 0]], t('#2B2A40'), 2.4) + circle(-3, -66, 4.5, t('#9AA0B8'))),
  C07: (x, y, u, t) => [0, 1, 2].map(i => at(x + (i - 1) * 56 * u, y + i * 8 * u, (128 + i * 14) * u,
    person(dancer(i + 1, { look: -4, stance: 12, armL: [[-24, -70], [-34, -88]], armR: [[20, -56], [32, -64]] }), t))).join(''),
  C09: (x, y, u, t) => { // crowd with raised hands, seen from behind
    let s = '';
    for (let row = 0; row < 2; row++) for (let i = 0; i < 6 - row; i++)
      s += at(x + (i - 2.5 + row * .5) * 48 * u + rnd() * 8, y - (1 - row) * 24 * u, (100 + row * 14 + rnd() * 12) * u,
        person({ back: true, top: crowdCols[(i * 3 + row) % 7], skin: SKIN[(i + row) % 4], hairStyle: ['curly', '', 'bun', 'long'][(i + row) % 4], armL: rnd() > .35 ? UP(-1) : OUT(-1), armR: rnd() > .35 ? UP(1) : OUT(1) }, t));
    return s;
  },
  C11: (x, y, u, t) => [0, 1, 2, 3, 4].map(i => at(x + (i - 2) * 51 * u, y, (134 - Math.abs(i - 2) * 3) * u, // curtain call, hands joined
    person(dancer(i, { armL: [[-20, -54], [-26, -48]], armR: [[20, -54], [26, -48]] }), t))).join(''),
  C12: (x, y, u, t) => // packing up: the cable coiler and the stagehand with chairs
    path(`M${x - 30 * u},${y - 66 * u} C${x - 16 * u},${y - 6 * u} ${x + 20 * u},${y + 18 * u} ${x + 100 * u},${y + 4}`, 'none', `stroke="${t('#F2A93B')}" stroke-width="${4.5 * u}" stroke-linecap="round"`) +
    at(x - 46 * u, y, 150 * u, person({ top: '#A6E3CC', apron: '#5B6C8E', hairStyle: 'long', armL: [[-18, -55], [-4, -48]], armR: [[19, -54], [22, -44]] }, t) +
      [13, 10, 7].map(r => circle(13, -40, r, 'none', `stroke="${t('#F2A93B')}" stroke-width="2.4"`)).join('')) +
    at(x + 52 * u, y - 5, 140 * u, person({ top: '#5C6386', hairStyle: 'cap', skin: SKIN[1], armL: [[-16, -54], [-2, -50]], armR: [[22, -55], [30, -48]] }, t) +
      [0, 1, 2].map(i => line([[24 + i * 3, -2 - i * 5], [28 + i * 3, -50 - i * 5], [42 + i * 3, -50 - i * 5], [44 + i * 3, -2 - i * 5]], t('#C98A5E'), 2.6) + rect(27 + i * 3, -32 - i * 5, 17, 4, t('#C98A5E'), 2)).join('')),
};

/* the two crew and their projector, C01. Origin: ground between them. */
function crew(x, y, u, t, cheer) {
  const table = rect(-70, -98, 190, 14, t('#8E5A3C'), 4) + line([[-56, -86], [-64, 0]], t('#6E4434'), 9) + line([[104, -86], [112, 0]], t('#6E4434'), 9);
  const projector = rect(-22, -152, 104, 54, t('#F4F1EA'), 12) + rect(-8, -138, 38, 6, t('#6B7085'), 3) + rect(-8, -124, 38, 6, t('#6B7085'), 3) +
    rect(76, -142, 22, 30, t('#59607C'), 8) + circle(99, -127, 11, t('#FFE2A8')) + circle(58, -110, 4, t('#F0654A'));
  const second = at(38, -8, 250, person({ top: '#A6E3CC', hairStyle: 'curly', skin: SKIN[1], armL: [[-17, -55], [-10, -46]], armR: cheer ? UP(1) : [[20, -56], [16, -47]] }, t)); // cheering: the projector runs, as in C01
  const first = at(-118, 0, 262, person({ top: '#E4695A', look: 5, stance: 13, armL: [[-2, -52], [20, -52]], armR: [[24, -54], [36, -50]] }, t));
  const cable = path('M-26,-128 C-60,-60 -110,20 -180,8 S-240,-6 -290,14', 'none', `stroke="${t('#2B2A40')}" stroke-width="7" stroke-linecap="round"`);
  return `<g transform="translate(${x},${y}) scale(${u})">${cable}${second}${table}${projector}${first}</g>`;
}
// dawn: one near-silhouette, warm rim on the sun side, the lamp already burning.
const crewDawn = (x, y, u) => `<g transform="translate(7,-4)">${crew(x, y, u, () => '#FFC39A')}</g>` + crew(x, y, u, c => mix(c, '#2B3260', .9)) +
  glow(x + 99 * u, y - 127 * u, 78 * u, '#FFD28A', .95) + circle(x + 99 * u, y - 127 * u, 9 * u, '#FFF3D6');
const beam = (x, y, u) => { const [def, ref] = grad([[0, '#FFE2A8', 0], [.5, '#FFF1DA', .35], [1, '#FFE2A8', 0]]); return def + path(`M${x + 104 * u},${y - 132 * u} L${x + 330 * u},${y - 268 * u} L${x + 360 * u},${y - 150 * u} L${x + 104 * u},${y - 120 * u}z`, ref, 'opacity=".9"') + glow(x + 96 * u, y - 126 * u, 120 * u, '#FFE2A8', .8); };
const crewLit = (x, y, u) => `<g transform="translate(${x},${y}) scale(1,.22)">${glow(0, 0, 250 * u, '#FFD9A0', 1)}</g>` + glow(x, y - 130 * u, 260 * u, '#FFF1DA', .6) + beam(x, y, u) + `<g transform="translate(4,-2)">${crew(x, y, u, () => '#FFE3BC', true)}</g>` + crew(x, y, u, c => c, true) + glow(x + 99 * u, y - 127 * u, 60 * u, '#FFE2A8', .9);

/* ---------- the world ---------- */
function sky(L, painting, morning) {
  const { W, H } = L, [sx, sy] = morning ? [L.sun[0], L.sun[1] * .58] : L.sun;
  const h = L.horizon / H;
  const base = grad(morning
    ? [[0, '#A9CBEA'], [h * .5, '#CFE0F2'], [h * .8, '#F3E9EA'], [h, '#FFF1DA'], [1, '#FFF6EA']]
    : [[0, '#A9BCE6'], [h * .38, '#CFBCE8'], [h * .64, '#F7B3D2'], [h * .89, '#FFB7A2'], [1, '#FFD2B2']]);
  const fade = grad([[0, '#fff', .35], [.25, '#fff', .6], [.55, '#fff', 1], [.8, '#fff', .35], [1, '#fff', 0]]);
  const ph = L.horizon * 1.12, pw = Math.max(W * 1.04, ph * 1024 / 916);
  return base[0] + fade[0] + rect(0, 0, W, H, base[1]) +
    `<mask id="m${morning ? 1 : 0}"><rect width="${W}" height="${ph}" fill="${fade[1]}"/></mask>
     <filter id="soft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="${W / 600}"/>
       <feColorMatrix type="saturate" values="1.3"/><feComponentTransfer><feFuncR type="linear" slope=".6" intercept=".45"/><feFuncG type="linear" slope=".58" intercept=".35"/><feFuncB type="linear" slope=".5" intercept=".46"/></feComponentTransfer></filter>
     <g mask="url(#m${morning ? 1 : 0})" opacity="${morning ? .55 : .82}"><image href="${painting}" x="${(W - pw) / 2}" y="${-ph * .04}" width="${pw}" height="${ph}" preserveAspectRatio="xMidYMid slice" filter="url(#soft)"/></g>` +
    `<g opacity="${morning ? .34 : .2}" filter="url(#soft)">` + [-168, -146, -121, -99, -72, -40, -12].map((a, i) => path(`M${sx},${sy} L${sx + Math.cos(a * Math.PI / 180) * W},${sy + Math.sin(a * Math.PI / 180) * W} L${sx + Math.cos((a + 5 + i % 3 * 2) * Math.PI / 180) * W},${sy + Math.sin((a + 5 + i % 3 * 2) * Math.PI / 180) * W}z`, '#FFF1DA', 'opacity=".55"')).join('') + '</g>' +
    (morning ? '' : `<g transform="translate(${sx},${L.horizon - 130 * L.k}) scale(1,.34)">${glow(0, 0, 1500 * L.k, '#FF7FA0', .72)}</g><g transform="translate(${sx},${L.horizon - 150 * L.k}) scale(1,.5)">${glow(0, 0, 820 * L.k, '#FFC98F', .85)}</g>`) +
    glow(sx, sy, L.H * .62, '#FFF1DA', morning ? 1 : .9) + glow(sx, sy, L.H * .2, '#FFFFFF', .85) + circle(sx, sy, L.H * .034, '#FFF9EE');
}

function ridge(L, y, amp, top, bottom, k) {
  const W = L.W + 160; let d = `M-80,${L.H} L-80,${y}`;
  for (let i = 0; i <= 8; i++) { const x = -80 + i * W / 8; d += ` S${x - W / 20},${y - amp * Math.sin(i * k)} ${x},${y - amp * .6 * Math.sin(i * k + 1.3)}`; }
  return shaded(top, bottom, f => path(d + ` L${L.W + 80},${L.H}z`, f));
}
const tree = (x, y, r, c) => [[0, 0, 1], [-.8, .35, .7], [.8, .3, .75], [0, .55, .9]].map(([dx, dy, k]) => circle(x + dx * r, y - r + dy * r, r * k, c)).join('') + rect(x - r * .1, y - r * .4, r * .2, r * .6, c, 3);

function far(L) {
  const y = L.horizon, s = L.k, sx = L.sun[0];
  let out = ridge(L, y - 196 * s, 92 * s, '#DFD0EA', '#FBE2DC', 3.4); // the palest, furthest ridge
  seed = 41;
  for (let i = 0; i < 70; i++) { const x = rnd() * L.W; out += tree(x, y - (142 + rnd() * 24) * s, (7 + rnd() * 13) * s, '#D2C3E2'); }
  out += ridge(L, y - 122 * s, 96 * s, '#C6B5DA', '#F5D3D6', 1.9);
  const [cx, cy] = L.campus, c = '#ADA6CF'; // campus hall and clock tower on the hill
  out += `<g transform="translate(${cx},${cy}) scale(${s})">` + rect(-150, -50, 300, 130, c, 5) + path('M-160,-48 L-96,-78 L96,-78 L160,-48z', c) +
    rect(-26, -150, 52, 120, c, 3) + path('M-34,-148 L0,-198 L34,-148z', c) + path('M26,-150 h-9 v230 h9z M150,-50 h-12 v130 h12z', '#FFD6C2') + circle(0, -118, 13, '#FFF1DA') +
    [-118, -84, -50, 36, 70, 104].map(x => rect(x, -22, 15, 32, '#FFE3CE', 7)).join('') + '</g>';
  out += ridge(L, y - 38 * s, 58 * s, '#9B86C6', '#DDB2D4', 2.7);
  seed = 11;
  for (let i = 0; i < 46; i++) { const x = rnd() * L.W, ty = y - (2 + rnd() * 30) * s, r = (14 + rnd() * 30) * s; out += tree(x + (x < sx ? 4 : -4), ty - 3, r, '#F1BFC2') + tree(x, ty, r, '#8472B6'); }
  return out + `<g transform="translate(${sx},${y - 70 * s}) scale(1,.42)">${glow(0, 0, 720 * s, '#FFD7B0', .75)}</g>`;
}

function stage(x, y, w, h, teeth, s, sunRight = true) { // a sound stage with a saw-tooth roof, lit from the right
  const tw = w / teeth, roof = 48 * s; let d = `M${x},${y} L${x},${y - h}`;
  for (let i = 0; i < teeth; i++) d += ` L${x + i * tw + tw * .78},${y - h - roof} L${x + (i + 1) * tw},${y - h}`;
  let out = shaded(sunRight ? '#A193D2' : '#C89FC8', sunRight ? '#8272BC' : '#A580B4', f => path(d + ` L${x + w},${y}z`, f));
  for (let i = 0; i < teeth; i++) out += path(`M${x + i * tw + tw * .78},${y - h - roof} L${x + (i + 1) * tw},${y - h} L${x + i * tw + tw * .78},${y - h}z`, '#FFD9C6', 'opacity=".8"');
  out += rect(x, y - h, w, 6 * s, '#EADDEB', 0, 'opacity=".75"') + rect(sunRight ? x + w - 18 * s : x, y - h, 18 * s, h, '#FFC7A4', 0, 'opacity=".85"');
  const dw = 88 * s, dx = x + w * .56;
  out += rect(dx, y - h * .66, dw, h * .66, '#727FAA', 6) + [1, 2, 3, 4].map(i => rect(dx, y - h * .66 + i * h * .13, dw, 2.5 * s, '#929DC2')).join('');
  for (let i = 0; i < 4; i++) out += rect(x + 30 * s + i * 46 * s, y - h * .7, 20 * s, 29 * s, i === 2 ? '#FFCE93' : '#CBC6E3', 4 * s);
  return out;
}

function waterTower(x, y, h, s) {
  const c = '#7E87B3', top = y - h, leg = top + 126 * s;
  let out = line([[x - 58 * s, y], [x - 38 * s, leg]], c, 9 * s) + line([[x + 58 * s, y], [x + 38 * s, leg]], c, 9 * s) + line([[x, y], [x, leg]], c, 6 * s);
  for (let i = 0; i < 3; i++) { const a = y - i * (y - leg) / 3, b = y - (i + 1) * (y - leg) / 3; out += line([[x - 52 * s, a], [x + 44 * s, b]], c, 3 * s) + line([[x + 52 * s, a], [x - 44 * s, b]], c, 3 * s); }
  out += shaded('#9CA2C8', '#7E87B3', f => rect(x - 70 * s, top + 30 * s, 140 * s, 98 * s, f, 12 * s));
  out += path(`M${x - 78 * s},${top + 36 * s} L${x},${top - 18 * s} L${x + 78 * s},${top + 36 * s}z`, c) + rect(x + 42 * s, top + 36 * s, 22 * s, 86 * s, '#FFD9C6', 9 * s, 'opacity=".75"');
  return out + rect(x - 78 * s, top + 126 * s, 156 * s, 7 * s, c, 3) + [56, 92].map(dy => rect(x - 70 * s, top + dy * s, 140 * s, 2.5 * s, '#C0BDDA')).join('');
}

function stages(L) {
  const y = L.horizon, s = L.k;
  let out = L.tower ? waterTower(L.tower[0], y + 30 * s, y + 30 * s - L.tower[1], s) : '';
  for (const [x, w, h, n] of L.stages) out += stage(x, y + 28 * s, w, h, n, s, x + w / 2 < L.sun[0]);
  const [gx] = L.truck; // generator truck
  return out + `<g transform="translate(${gx},${y + 44 * s}) scale(${s * .8})">` + rect(0, -118, 220, 98, '#8A93BD', 14) + rect(222, -92, 74, 72, '#7E87B3', 16) + rect(240, -80, 40, 28, '#F8E4DA', 8) +
    [20, 44, 68, 92].map(i => rect(i, -96, 10, 52, '#AAB0D3', 5)).join('') + [46, 176, 256].map(i => circle(i, -18, 23, '#4E5782') + circle(i, -18, 9, '#AAB0D3')).join('') + '</g>';
}

// A shadow runs from its foot away from the sun, so toward the viewer.
const shadow = (L, x, y, len, w, a = .3) => {
  const dx = x - L.sun[0], dy = 520 * L.k, d = Math.hypot(dx, dy), ex = x + dx / d * len, ey = y + dy / d * len;
  const [def, ref] = grad([[0, '#6A5F9C', 1], [1, '#6A5F9C', 0]]);
  return def + path(`M${x - w / 2},${y} L${x + w / 2},${y} L${ex + w},${ey} L${ex - w},${ey}z`, ref, `opacity="${a * 1.6}" filter="url(#sb)"`);
};
function ground(L) {
  const { W, H } = L, y = L.horizon, s = L.k, sx = L.sun[0], floor = L.screen.floor;
  const edge = `M-80,${y + 22 * s} Q${W / 2},${y - 4 * s} ${W + 80},${y + 26 * s} L${W + 80},${H} L-80,${H}z`;
  const g = grad([[0, '#F8C9CC'], [.22, '#DDAFDA'], [.58, '#9C86CC'], [1, '#4E3C90']]);
  let out = `<filter id="sb" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${9 * s}"/></filter><clipPath id="cg"><path d="${edge}"/></clipPath>` + g[0] + path(edge, g[1]);
  const cool = 'cool' + uid++;
  out += `<linearGradient id="${cool}"><stop offset="0" stop-color="#8266D8" stop-opacity=".6"/><stop offset=".55" stop-color="#A08AE4" stop-opacity="0"/></linearGradient><g clip-path="url(#cg)">` + rect(-80, y - 30, W + 160, H, `url(#${cool})`);
  const pool = (cx, cy, rx, ry, col, a) => `<g transform="translate(${cx},${cy}) scale(1,${ry / rx})">${glow(0, 0, rx, col, a)}</g>`;
  out += pool(sx - 60 * s, y + 40 * s, 1500 * s, 520 * s, '#FFBE9C', 1) + pool(sx - 120 * s, y + 50 * s, 900 * s, 270 * s, '#FFE3AE', 1) + pool(sx - 200 * s, y + 220 * s, 1100 * s, 190 * s, '#FFD2A6', .8);
  for (const p of [L.screen.x - 30 * s, L.screen.x + L.screen.w + 30 * s]) out += shadow(L, p, floor + 4 * s, 520 * s, 30 * s, .3);
  out += shadow(L, L.screen.x + L.screen.w / 2, floor - 10 * s, 150 * s, L.screen.w * .82, .16);
  for (const [lx] of L.poles) out += shadow(L, lx, floor - 16 * s, 360 * s, 8 * s, .24);
  for (const [x, sy, h, sc] of L.stands) out += shadow(L, x, sy, h * 1.1, 18 * sc, .34);
  out += shadow(L, L.crane[0], L.crane[1], 320 * L.crane[2], 110 * L.crane[2], .34);
  for (const [id, [fx, fy, u]] of Object.entries(L.figures)) out += shadow(L, fx, fy, (id === 'C01' ? 260 : 190) * u, (id === 'C01' ? 120 : id === 'C04' ? 36 : 90) * u, id === 'C01' ? .36 : .17);
  return out + '</g>';
}

const catenary = (a, b, sag, n, s) => {
  const p = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + sag * 4 * t * (1 - t)];
  let out = line(Array.from({ length: 41 }, (_, i) => p(i / 40)), '#5C6695', 2.2 * s);
  for (let i = 1; i < n; i++) { const [x, y] = p(i / n); out += glow(x, y + 8 * s, 24 * s, '#FFB66E', .85) + circle(x, y + 8 * s, 5 * s, '#FFE8BE') + rect(x - 2.5 * s, y - s, 5 * s, 5 * s, '#4E5782', 2); }
  return out;
};

function screenLayer(L) { // frame and scaffolding around the picture area, never over it
  const { x, y, w, h, floor } = L.screen, s = L.k;
  const steel = '#47548B', rim = '#F7C4A6';
  let out = '';
  for (const p of [x - 42 * s, x + w + 42 * s]) {
    const inner = p < x ? p + 28 * s : p - 28 * s;
    out += line([[p, floor], [p, y - 36 * s]], steel, 10 * s) + line([[inner, floor], [inner, y - 36 * s]], steel, 6 * s);
    for (let a = floor; a - 54 * s > y - 36 * s; a -= 54 * s) out += line([[p, a], [inner, a - 54 * s]], steel, 3.6 * s) + line([[p, a - 54 * s], [inner, a - 54 * s]], steel, 3.6 * s);
    out += line([[p + 5 * s, floor], [p + 5 * s, y - 36 * s]], rim, 2 * s) + rect(p - 34 * s, floor - 5 * s, 68 * s, 15 * s, '#34406C', 5 * s);
  }
  out += line([[x - 42 * s, y - 32 * s], [x + w + 42 * s, y - 32 * s]], steel, 8 * s);
  for (let i = 0; i < 12; i++) { const a = x - 12 * s + i * (w + 24 * s) / 12, b = a + (w + 24 * s) / 12; out += line([[a, y - 32 * s], [(a + b) / 2, y - 16 * s], [b, y - 32 * s]], steel, 3 * s); }
  out += shaded('#47548B', '#333F6C', f => rect(x - 15 * s, y - 15 * s, w + 30 * s, h + 30 * s, f, 8 * s));
  out += shaded('#EBE6F0', '#D7D2E4', f => rect(x, y, w, h, f)) + rect(x + w + 11 * s, y - 13 * s, 3.5 * s, h + 26 * s, rim);
  for (let i = 0; i <= 10; i++) out += [y - 7.5 * s, y + h + 7.5 * s].map(cy => circle(x + i * w / 10, cy, 2.6 * s, '#CFC8E0')).join('');
  out += line([[x - 8 * s, floor], [x + w * .24, y + h + 15 * s]], steel, 5 * s) + line([[x + w + 8 * s, floor], [x + w * .76, y + h + 15 * s]], steel, 5 * s);
  for (const [lx, ly] of L.poles) out += line([[lx, floor - 20 * s], [lx, ly]], '#5C6695', 6 * s);
  for (const [a, b, sag, n] of L.lights) out += catenary(a, b, sag, n, s);
  return out;
}

function lightStand(x, y, h, s, dir) {
  const c = '#2D3760';
  return line([[x - 34 * s, y], [x, y - 52 * s], [x + 34 * s, y]], c, 6 * s) + line([[x, y - 42 * s], [x, y - h]], c, 7 * s) +
    `<g transform="translate(${x},${y - h}) scale(${s * dir},${s}) rotate(12)">` + rect(-30, -34, 56, 56, c, 10) + path('M26,-34 L60,-54 L62,-30 L28,-22z', c) + path('M26,22 L60,42 L62,18 L28,10z', c) +
    `<ellipse cx="29" cy="-6" rx="10" ry="25" fill="#FFE2B4"/>` + rect(-30, -34, 56, 4, '#F7C4A6', 2) + '</g>' + glow(x + 40 * s * dir, y - h, 75 * s, '#FFB66E', .5);
}
function crane(x, y, s, lean) {
  const c = '#2F3A68', rim = '#FFB98C';
  const pivot = [0, -250], tip = [-lean, -790], back = [lean * .42, -250 + 580 * .42];
  const P = t => [back[0] + (tip[0] - back[0]) * t, back[1] + (tip[1] - back[1]) * t];
  const off = [34 * (tip[1] - back[1]) / Math.hypot(tip[0] - back[0], tip[1] - back[1]), -34 * (tip[0] - back[0]) / Math.hypot(tip[0] - back[0], tip[1] - back[1])];
  const Q = t => [P(t)[0] - off[0] * (1 - t * .5), P(t)[1] - off[1] * (1 - t * .5)];
  let out = `<g transform="translate(${x},${y}) scale(${s})">`;
  out += rect(-150, -92, 300, 44, c, 14) + [-104, 104].map(i => circle(i, -38, 40, '#1E2646') + circle(i, -38, 15, '#8A93BD')).join('') + path('M-64,-88 L-22,-262 L22,-262 L64,-88z', c);
  const n = [off[0] / 34, off[1] / 34], E = (pt, d) => `${pt[0] + n[0] * d},${pt[1] + n[1] * d}`;
  out += path(`M${E(back, 30)} L${E(tip, 12)} L${E(tip, -12)} L${E(back, -30)}z`, c) + line([[back[0] - n[0] * 30, back[1] - n[1] * 30], [tip[0] - n[0] * 12, tip[1] - n[1] * 12]], '#FFC08A', 6) + line([[back[0] + n[0] * 30, back[1] + n[1] * 30], [tip[0] + n[0] * 12, tip[1] + n[1] * 12]], '#FFE0B0', 3);
  for (let i = 1; i < 10; i++) out += circle(P(i / 10)[0], P(i / 10)[1], 15 - i * .9, '#8A93BD', 'opacity=".75"');
  out += line([back, [pivot[0], pivot[1] - 110], tip], c, 3.5) + line([pivot, [pivot[0], pivot[1] - 110]], c, 10);
  out += circle(pivot[0], pivot[1], 24, c) + circle(pivot[0], pivot[1], 9, '#8A93BD');
  out += rect(back[0] - 40, back[1] - 40, 100, 104, c, 12) + rect(back[0] - 40, back[1] - 40, 100, 7, rim, 3) + [0, 1, 2].map(i => rect(back[0] - 32, back[1] - 18 + i * 26, 84, 10, '#59639A', 3)).join('');
  // camera head hanging from the tip, lens towards the screen
  out += `<g transform="translate(${tip[0]},${tip[1]})">` + line([[0, 0], [0, 62]], c, 13) + rect(-66, 58, 118, 74, c, 14) + rect(-112, 72, 50, 44, c, 8) + rect(-132, 66, 24, 56, c, 5) +
    circle(-36, 40, 32, c) + circle(28, 40, 32, c) + circle(-36, 40, 11, '#8A93BD') + circle(28, 40, 11, '#8A93BD') + rect(-66, 58, 118, 7, rim, 3) + circle(-130, 94, 11, '#BBD4E8') + circle(38, 112, 7, '#F0654A') + '</g>';
  // operator seat beside the pivot
  out += rect(44, -238, 70, 16, c, 7) + line([[108, -232], [128, -312]], c, 16) + line([[78, -222], [78, -92]], c, 10) + line([[44, -180], [22, -180]], c, 8);
  return out + '</g>';
}
const flightCase = (x, y, w, h, c, s) => rect(x, y - h, w, h, c, 9 * s) + rect(x + 7 * s, y - h + 7 * s, w - 14 * s, h - 14 * s, 'none', 5 * s, `stroke="#7E87B3" stroke-width="${3 * s}"`) +
  rect(x + w * .4, y - h * .62, w * .2, 10 * s, '#B9BEDD', 4 * s) + rect(x + 6 * s, y - h, w - 12 * s, 4 * s, '#F7C4A6', 2) + [x + 16 * s, x + w - 16 * s].map(i => circle(i, y + 5 * s, 8 * s, INK)).join('');
const drum = (x, y, r, c, s) => circle(x, y - r, r, c) + circle(x, y - r, r * .62, 'none', `stroke="#F2A93B" stroke-width="${r * .2}"`) + circle(x, y - r, r * .18, '#B9BEDD') + path(`M${x + r * .55},${y - r * .6} q${34 * s},${34 * s} ${92 * s},${r * .58}`, 'none', `stroke="#F2A93B" stroke-width="${5 * s}" stroke-linecap="round"`);
const chair = (x, y, s, c) => `<g transform="translate(${x},${y}) scale(${s})">` + line([[-34, 0], [22, -86]], c, 8) + line([[34, 0], [-22, -86]], c, 8) + rect(-34, -92, 68, 14, c, 5) + line([[-28, -88], [-30, -150]], c, 7) + line([[28, -88], [30, -150]], c, 7) + rect(-36, -156, 72, 24, '#E4695A', 7) + '</g>';
const cans = (x, y, s, c) => [0, 1, 2].map(i => { const cx = x + i * 6 * s, top = y - (i * 20 + 17) * s; return `<ellipse cx="${cx}" cy="${y - i * 20 * s}" rx="${56 * s}" ry="${14 * s}" fill="${c}"/>` + rect(cx - 56 * s, top, 112 * s, 17 * s, c) + `<ellipse cx="${cx}" cy="${top}" rx="${56 * s}" ry="${14 * s}" fill="#7E87B3"/><ellipse cx="${cx}" cy="${top}" rx="${18 * s}" ry="${5 * s}" fill="${c}"/>`; }).join('');
const clapper = (x, y, s, c) => `<g transform="translate(${x},${y}) scale(${s}) rotate(-6)">` + rect(0, -96, 150, 96, c, 8) + `<g transform="translate(0,-100) rotate(-14)">` + rect(0, -26, 150, 26, c, 5) + [0, 1, 2, 3].map(i => path(`M${12 + i * 36},-26 h18 l-14,26 h-18z`, '#FFF6F0')).join('') + '</g>' + [0, 1].map(i => rect(14, -68 + i * 28, 122, 4, '#B9BEDD', 2)).join('') + '</g>';

const props = (list, c) => list.map(([kind, x, y, s]) => kind === 'case' ? flightCase(x, y, 180 * s, 118 * s, c, s) : kind === 'drum' ? drum(x, y, 58 * s, c, s) : kind === 'chair' ? chair(x, y, s, c) : kind === 'clap' ? clapper(x, y, s, c) : cans(x, y, s, c)).join('');
function camera(x, y, s, c = '#2A1436') { // film camera on a tripod, in the near dark
  return `<g transform="translate(${x},${y}) scale(${s})">` + line([[-92, 0], [0, -190]], c, 15) + line([[92, 0], [0, -190]], c, 15) + line([[10, 20], [0, -190]], c, 13) +
    rect(-80, -272, 150, 88, c, 16) + rect(-132, -254, 60, 52, c, 10) + rect(-156, -262, 30, 68, c, 7) + circle(-40, -310, 42, c) + circle(46, -306, 36, c) +
    circle(-40, -310, 14, '#59639A') + circle(46, -306, 12, '#59639A') + rect(-80, -272, 150, 7, '#FFB98C', 3) + rect(64, -246, 34, 16, c, 5) + circle(-156, -228, 12, '#BBD4E8') + '</g>';
}
const gear = L => L.stands.map(a => lightStand(...a)).join('') + crane(...L.crane) + props(L.props, '#3D4C78');

const leaf = (x, y, r, a, c) => `<path d="M0,0 q${r * .5},${-r * .42} ${r},0 q${-r * .5},${r * .42} ${-r},0z" fill="${c}" transform="translate(${x},${y}) rotate(${a})"/>`;
function front(L) {
  const { W, H } = L, s = L.k, y = H - L.frontH;
  const g = grad([[0, '#432468'], [1, '#2A1436']]);
  let out = g[0] + path(`M-80,${y - 30 * s} C${W * .1},${y - 46 * s} ${W * .2},${y + 46 * s} ${W * .34},${y + 58 * s} S${W * .62},${y + 76 * s} ${W * .74},${y + 38 * s} S${W * .9},${y - 22 * s} ${W + 80},${y - 54 * s} L${W + 80},${H} L-80,${H}z`, g[1]);
  seed = 31;
  for (let i = 0; i < 150; i++) { const x = rnd() * W, edge = Math.abs(x / W - .5) * 2, base = y + 70 * s - edge * edge * 106 * s; out += path(`M${x - 4 * s},${base + 24 * s} q${rnd() * 11 * s},${-24 * s} ${(rnd() - .35) * 24 * s},${-(18 + rnd() * 40 * edge) * s} q${-2 * s},${24 * s} ${6 * s},${(24 + rnd() * 16) * s}z`, '#2A1436'); }
  for (const [cx, cy, dir, size] of [[-40, y - 60 * s, 1, 1], [W + 60, y - 40 * s, -1, .7]]) for (let i = 0; i < 190; i++) { // leaves framing the lower corners
    const r = rnd() ** .8 * 250 * s * size, a = rnd() * 6.283; out += leaf(cx + dir * Math.abs(Math.cos(a)) * r, cy + Math.sin(a) * r * 1.1 + 60 * s, (40 + rnd() * 40) * s, rnd() * 360, mix('#2A1436', '#4C2A70', rnd() * .7));
  }
  out += props(L.frontProps, '#2A1436') + camera(...L.camera);
  // leaves over the case, so the left corner reads as one mass
  seed = 77;
  for (let i = 0; i < 70; i++) { const r = rnd() ** .7 * 150 * s, a = rnd() * 6.283; out += leaf(-10 + Math.abs(Math.cos(a)) * r, y - 20 * s + Math.sin(a) * r, (46 + rnd() * 34) * s, rnd() * 360, mix('#2A1436', '#4C2A70', rnd() * .7)); }
  return out + path(`M${W * .3},${H + 10} C${W * .36},${H - 80 * s} ${W * .52},${H - 10 * s} ${W * .62},${H - 44 * s} S${W * .74},${H - 20 * s} ${L.camera[0]},${H - 60 * s}`, 'none', `stroke="#180A22" stroke-width="${9 * s}"`);
}

function deep(L, H2) { // leaf masses, coiled cable, a curl of film and cans, thinning into flat plum
  const { W, H } = L, s = L.k, span = H2 - H;
  let out = ''; // its ground goes under the front layer, everything here over it, so no edge shows
  seed = 97;
  for (const [fx, fy, r, n] of [[.02, .05, 340, 110], [.98, .1, 300, 100], [.3, -.02, 170, 40], [.72, .0, 190, 46], [.14, .42, 240, 50], [.88, .5, 220, 44]])
    for (let i = 0; i < n; i++) { const d = rnd() ** .7 * r * s, a = rnd() * 6.283; out += leaf(W * fx + Math.cos(a) * d, H + span * fy + Math.sin(a) * d * .7, (46 + rnd() * 50) * s, rnd() * 360, mix('#2A1436', '#4C2A70', rnd() * (1 - Math.max(0, fy) * 1.4))); }
  const reel = (d, w, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w * s}" stroke-linecap="round"/>`;
  const strip = `M${W * .32},${H - 20} C${W * .22},${H + span * .22} ${W * .66},${H + span * .12} ${W * .58},${H + span * .34} S${W * .36},${H + span * .52} ${W * .5},${H + span * .68}`;
  out += reel(strip, 74, '#4A2566') + `<path d="${strip}" fill="none" stroke="#E07A8A" stroke-width="${62 * s}" stroke-dasharray="${11 * s} ${17 * s}" opacity=".75"/>` + reel(strip, 40, '#341947') + `<path d="${strip}" fill="none" stroke="#A65A86" stroke-width="${40 * s}" stroke-dasharray="${5 * s} ${62 * s}" opacity=".7"/>`;
  for (const [fx, fy, r] of [[.76, .24, 130], [.24, .2, 100]]) for (let i = 0; i < 4; i++) out += `<ellipse cx="${W * fx + i * 7 * s}" cy="${H + span * fy + i * 5 * s}" rx="${(r - i * 9) * s}" ry="${(r - i * 9) * .42 * s}" fill="none" stroke="${i % 2 ? '#4A2566' : '#180A22'}" stroke-width="${11 * s}"/>`;
  out += reel(`M${W * .76 + 100 * s},${H + span * .24} C${W * .95},${H + span * .36} ${W * .7},${H + span * .5} ${W * .82},${H + span * .72}`, 11, '#180A22');
  for (const [fx, fy, sc] of [[.1, .17, 1.9], [.9, .3, 1.6], [.66, .5, 1.1]]) out += cans(W * fx, H + span * fy, sc * s, '#4A2566') + `<ellipse cx="${W * fx + 12 * s * sc}" cy="${H + span * fy - 57 * s * sc}" rx="${56 * s * sc}" ry="${14 * s * sc}" fill="none" stroke="#E07A8A" stroke-width="${4 * s}"/>`;
  return out + (([def, ref]) => def + rect(-80, H + span * .45, W + 160, span * .56, ref))(grad([[0, '#2A1436', 0], [.75, '#2A1436', 1], [1, '#2A1436', 1]]));
}

/* ---------- two compositions, sizes agreed with the page ---------- */
const wide = {
  W: 2400, H: 1350, k: 1, horizon: 850, sun: [2060, 690], tower: [1215, 565], campus: [850, 740],
  stages: [[-80, 600, 155, 4], [1985, 500, 150, 3]], truck: [640],
  screen: { x: 1330, y: 330, w: 640, h: 360, floor: 930 },
  poles: [[960, 590], [2440, 470]],
  lights: [[[960, 590], [1288, 300], 46, 9], [[2012, 300], [2440, 470], 60, 11]],
  figures: { C02: [985, 935, .72], C04: [1215, 975, .82], C09: [1585, 1105, 1.08], C07: [2065, 1000, .86], C11: [1685, 958, .74], C12: [830, 1015, .82], C01: [565, 1190, 1.46] },
  stands: [[130, 1190, 430, 1.1, 1], [2075, 975, 260, .65, -1]],
  crane: [2250, 1210, .96, 135],
  props: [['chair', 250, 1215, .95], ['drum', 2030, 1255, .95]],
  frontH: 130, camera: [2010, 1405, 1.12], frontProps: [['case', -60, 1388, 1.7], ['clap', 190, 1372, 1.55]],
};
const phone = {
  W: 1000, H: 1780, k: .8, horizon: 1115, sun: [800, 1000], tower: [850, 455], campus: [230, 1040],
  stages: [[-80, 400, 125, 3], [740, 340, 110, 2]], truck: [110],
  screen: { x: 100, y: 640, w: 800, h: 450, floor: 1190 },
  poles: [], lights: [[[45, 605], [955, 605], 30, 15]],
  figures: { C02: [255, 1260, .66], C04: [500, 1250, .68], C11: [720, 1255, .62], C07: [800, 1370, .74], C09: [200, 1400, .74], C12: [775, 1560, .84], C01: [420, 1625, 1.42] },
  stands: [[40, 1520, 470, .7, 1], [975, 1650, 400, .62, -1]],
  crane: [945, 1690, .58, 80],
  props: [['drum', 850, 1700, .75]],
  frontH: 100, camera: [850, 1800, .82], frontProps: [['clap', 120, 1790, 1.05]],
};

const LAYERS = [['sky', 0, sky], ['far', .15, far], ['stages', .5, stages], ['ground', 1, ground], ['screen', 1, screenLayer], ['gear', 1.06, gear], ['front', 1.3, front]];
const HAZE = c => mix(c, '#E9C9CF', .1);
// One flat tone, pre-blurred, fading out before the ground: something to discover, not a sticker.
function misty(body, box, u, sunX) {
  const near = Math.min(1, Math.max(0, (u - .62) / .5)), tone = mix('#B4A6CC', '#7971A6', near), id = 'q' + uid++;
  return `<filter id="f${id}" x="-10%" y="-10%" width="120%" height="120%"><feFlood flood-color="${tone}"/><feComposite operator="in" in2="SourceAlpha"/><feGaussianBlur stdDeviation="${3.6 - near * 1.6}"/></filter>
    <linearGradient id="g${id}" x1="0" y1="0" x2="0" y2="1"><stop offset=".48" stop-color="#fff"/><stop offset=".97" stop-color="#000"/></linearGradient>
    <mask id="m${id}" maskUnits="userSpaceOnUse" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}">${rect(box.x, box.y, box.w, box.h, `url(#g${id})`)}</mask>
    <g mask="url(#m${id})" opacity="${.52 + near * .18}"><g filter="url(#f${id})">${body}</g></g>`;
}

/* ---------- small pieces and mist ---------- */
function mist(W, H, n, rx, ry, blur, alpha, at, sd) {
  seed = sd;
  let pools = '';
  for (let i = 0; i < n; i++) {
    const cx = (i + rnd() * .8) * W / n, cy = H * (at + (rnd() - .5) * .22), a = rx * (.6 + rnd() * .8), b = ry * (.6 + rnd() * .8), o = alpha * (.6 + rnd() * .4);
    const fill = i % 3 ? '#FFF6F0' : '#FFEBDD';
    pools += [-W, 0, W].map(d => `<ellipse cx="${cx + d}" cy="${cy}" rx="${a}" ry="${b}" fill="${fill}" opacity="${o}"/>`).join('');
  }
  return `<filter id="f" filterUnits="userSpaceOnUse" x="${-W}" y="${-H}" width="${W * 3}" height="${H * 3}"><feGaussianBlur stdDeviation="${blur}"/></filter>
    <linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset=".3" stop-color="#fff"/><stop offset=".75" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
    <mask id="k" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">${rect(0, 0, W, H, 'url(#v)')}</mask><g mask="url(#k)"><g filter="url(#f)">${pools}</g></g>`;
}
const peg = () => shaded('#EDC092', '#C4845A', f => path('M9,2 q9,-3 9,5 L18,80 q-1,7 -7,8 L5,88 q-3,-40 0,-80z', f) + path('M31,2 q-9,-3 -9,5 L22,80 q1,7 7,8 L35,88 q3,-40 0,-80z', f)) +
  line([[18, 9], [18, 80]], '#8E5A3C', 1.6) + line([[22, 9], [22, 80]], '#8E5A3C', 1.6) + rect(2, 34, 36, 7, '#7E87B3', 3) + rect(2, 34, 36, 2.4, '#E4E6F4', 1) + circle(20, 37.5, 6.5, 'none', 'stroke="#59607C" stroke-width="2.6"') + line([[9, 12], [8, 72]], '#F8D9B6', 2.4);
const rope = () => path('M0,6 H600', 'none', 'stroke="#3D4C78" stroke-width="4"') + path('M0,5 H600', 'none', 'stroke="#F7C4A6" stroke-width="1.2" stroke-dasharray="8 7"');
const filmEdge = () => `<mask id="h"><rect width="480" height="32" fill="#fff"/>${Array.from({ length: 20 }, (_, i) => rect(i * 24 + 7, 9, 10, 14, '#000', 2.5)).join('')}</mask><g mask="url(#h)">${rect(0, 0, 480, 32, INK)}</g>`;

/* ---------- export ---------- */
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage(), conv = await browser.newPage();
const painting = 'data:image/webp;base64,' + readFileSync(join(V2, 'tools', 'sky-study.webp')).toString('base64');
const written = [];
const toWebp = (png, q, width) => conv.evaluate(async ([src, q, width]) => {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'); c.width = width || img.width; c.height = Math.round(img.height * c.width / img.width);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/webp', q);
}, ['data:image/png;base64,' + png.toString('base64'), q, width]);
const save = (file, url) => { writeFileSync(join(ART, file), Buffer.from(url.split(',')[1], 'base64')); written.push(file); };
// Draws body (in world units) and saves the box {x,y,w,h} of it.
async function render(file, box, body, quality) {
  await page.setViewportSize({ width: box.w, height: box.h });
  await page.setContent(`<style>body{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${box.w}" height="${box.h}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}">${body}</svg>`);
  await page.evaluate(() => Promise.all([...document.querySelectorAll('image')].map(i => i.decode().catch(() => {}))));
  const png = await page.screenshot({ omitBackground: true });
  save(file, await toWebp(png, quality));
}
async function boxOf(body) { // from the drawing itself, so a figure can never drift from its art
  await page.setContent(`<svg width="10" height="10"><g id="t">${body}</g></svg>`);
  const b = await page.evaluate(() => { const b = document.getElementById('t').getBBox(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
  return { x: Math.floor(b.x) - 12, y: Math.floor(b.y) - 12, w: Math.ceil(b.w) + 24, h: Math.ceil(b.h) + 24 };
}

const world = {};
for (const [name, L, dir] of [['wide', wide, ''], ['phone', phone, 'phone/']]) {
  mkdirSync(join(ART, dir), { recursive: true });
  const W = world[name] = { w: L.W, h: L.H, layers: [], morning: dir + 'sky-morning.webp', soft: dir + 'soft.webp', screen: null, mist: [], figures: {} };
  for (const [layer, depth, draw] of LAYERS) {
    const box = depth ? { x: -80, y: 0, w: L.W + 160, h: L.H } : { x: 0, y: 0, w: L.W, h: L.H };
    let body = draw(L, painting);
    if (depth && layer !== 'ground') { // crop empty top rows to save weight and paint time
      const b = await boxOf(body), top = Math.max(0, b.y - 20); box.y = top; box.h = L.H - top;
    }
    if (layer === 'ground') { box.y = Math.round(L.horizon - 20); box.h = L.H - box.y; }
    await render(`${dir}${layer}.webp`, box, body, layer === 'sky' ? .8 : .84);
    W.layers.push({ src: `${dir}${layer}.webp`, ...box, depth });
  }
  await render(dir + 'sky-morning.webp', { x: 0, y: 0, w: L.W, h: L.H }, sky(L, painting, true), .74);
  const front1 = W.layers.at(-1), deepBox = { x: -80, y: front1.y, w: L.W + 160, h: name === 'phone' ? 1500 : 1160 };
  await render(dir + 'front-deep.webp', deepBox, rect(-80, L.H - 30 * L.k, L.W + 160, deepBox.y + deepBox.h - L.H + 40, '#2A1436') + front(L) + deep(L, deepBox.y + deepBox.h), .8);
  W.frontDeep = { src: dir + 'front-deep.webp', ...deepBox, depth: 1.3 };
  const { x, y, w, h } = L.screen;
  W.screen = { x, y, w, h, corners: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] };
  for (const [id, [fx, fy, u]] of Object.entries(L.figures)) {
    const isCrew = id === 'C01';
    const draw = () => { seed = 5; return isCrew ? crewDawn(fx, fy, u) : FIGURES[id](fx, fy, u, HAZE); };
    const lit = () => { seed = 5; return isCrew ? crewLit(fx, fy, u) : draw(); };
    const box = await boxOf(lit());
    const cover = isCrew // the crew stay readable; only their legs go into the mist
      ? `<linearGradient id="legs" gradientUnits="userSpaceOnUse" x1="0" y1="${fy - 110 * u}" x2="0" y2="${fy + 20}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#555"/></linearGradient><mask id="lm" maskUnits="userSpaceOnUse" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}">${rect(box.x, box.y, box.w, box.h, 'url(#legs)')}</mask><g mask="url(#lm)">${draw()}</g>`
      : misty(draw(), box, u, L.sun[0]);
    await render(`${dir}fig-${id}.webp`, box, cover, .82);
    await render(`${dir}fig-${id}-clear.webp`, box, lit(), .82);
    W.figures[id] = { src: `${dir}fig-${id}.webp`, ...box, clear: `${dir}fig-${id}-clear.webp` };
  }
  const mk = name === 'phone' ? .55 : 1, hz = L.horizon, mh = name === 'phone' ? 300 : 400;
  for (const [n, depth, top, count, rx, ry, blur, alpha, at, sd] of [
    ['far', .5, hz - 250 * L.k, 9, 300, 62, 30, .95, .64, 4],       // dense and low against the far hills
    ['mid', 1, hz + (name === 'phone' ? 285 : 85), 6, 330, 70, 42, .9, .62, 9], // pools in the low middle, clear air above
    ['near', 1.2, L.H - mh - 20, 4, 380, 48, 46, .55, .6, 15]]) {
    const box = { x: -80, y: Math.round(top), w: L.W + 160, h: mh };
    await render(`${dir}mist-${n}.webp`, { ...box, x: 0, y: 0 }, mist(box.w, mh, count, rx * mk, ry * mk, blur * mk, alpha, at, sd), .6);
    W.mist.push({ src: `${dir}mist-${n}.webp`, ...box, depth });
  }
  // The whole morning-before-the-answer scene, blurred once here so the page never blurs live.
  const url = f => 'data:image/webp;base64,' + readFileSync(join(ART, f)).toString('base64');
  const im = (o, f = o.src, a = 1) => `<img src="${url(f)}" style="position:absolute;left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px;opacity:${a}">`;
  const small = name === 'phone' ? 500 : 800, sc = small / L.W, blur = 6;
  const [sk, fa, st, gr, scn, ge, fr] = W.layers;
  const scene = im(sk) + im(fa) + im(st) + im(W.mist[0], undefined, .8) + im(gr) + im(scn) + Object.values(W.figures).map(f => im(f)).join('') + im(W.mist[1], undefined, .9) + im(ge) + im(W.mist[2], undefined, .6) + im(fr);
  await page.setViewportSize({ width: small, height: Math.round(L.H * sc) });
  await page.setContent(`<style>body{margin:0;overflow:hidden;width:${small}px;height:${Math.round(L.H * sc)}px;position:relative;background:#D8D2E6}</style><div style="position:absolute;inset:-${blur * 3}px;filter:blur(${blur}px);overflow:hidden"><div style="position:absolute;left:${blur * 3}px;top:${blur * 3}px;width:${L.W}px;height:${L.H}px;transform-origin:0 0;transform:scale(${sc * 1.0})">${scene}</div></div>`);
  await page.evaluate(() => Promise.all([...document.images].map(i => i.decode())));
  save(dir + 'soft.webp', await toWebp(await page.screenshot(), .7));
}
await render('peg.webp', { x: 0, y: 0, w: 40, h: 90 }, peg(), .9);
await render('line.webp', { x: 0, y: 0, w: 600, h: 12 }, rope(), .9);
await render('film-edge.webp', { x: 0, y: 0, w: 480, h: 32 }, filmEdge(), .9);
const before = (() => { try { return JSON.parse(readFileSync(join(ART, 'world.json'), 'utf8')); } catch { return {}; } })();
writeFileSync(join(ART, 'world.json'), JSON.stringify({ ...before, ...world, props: { peg: 'peg.webp', line: 'line.webp', filmEdge: 'film-edge.webp' } }, null, 1));
await browser.close();

const total = written.reduce((n, f) => n + statSync(join(ART, f)).size, 0);
console.log(`${written.length} files, ${(total / 1e6).toFixed(2)} MB`);
if (total > 2.2e6) { console.error('over the 2.2 MB budget'); process.exit(1); }
