// The journey's rooms: cutting room, crew portrait, cards, joins, deep foreground. Adds keys to art/world.json.
// Run after draw_world.mjs, from a folder that has Playwright:  node <path>/v2/tools/draw_rooms.mjs [part...]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const V2 = join(dirname(fileURLToPath(import.meta.url)), '..');
const ART = join(V2, 'art');
const { chromium } = createRequire(process.cwd() + '/')('playwright');

const PLUM = '#2A1436', GOLD = '#FFC46B', ROSE = '#E8607A';
let uid = 0, seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const grad = (stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1, extra = '') => {
  const id = 'g' + uid++;
  return [`<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${extra}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`, `url(#${id})`];
};
const shaded = (stops, draw, ...dir) => { const [def, ref] = grad(stops, ...dir); return def + draw(ref); };
const glow = (x, y, rx, color, a = 1, ry = rx) => {
  const id = 'r' + uid++;
  return `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${a}"/><stop offset=".45" stop-color="${color}" stop-opacity="${a * .38}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${id})"/>`;
};
const rect = (x, y, w, h, f, rx = 0, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${extra}/>`;
const path = (d, f, extra = '') => `<path d="${d}" fill="${f}" ${extra}/>`;
const stroke = (d, color, w, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const circle = (x, y, r, f, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${extra}/>`;
const blur = (sd, body, extra = '') => { const id = 'b' + uid++; return `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${sd}"/></filter><g filter="url(#${id})" ${extra}>${body}</g>`; };
const move = (x, y, s, body) => `<g transform="translate(${x},${y}) scale(${s})">${body}</g>`;

/* ---------- volume: any outline gets a shade side, a lit side and a thin rim ---------- */
// L points towards the light. tones = [base, shade, lit, rim]
function vol(d, [base, shade, lit, rim], L, depth = 22, edge = 5, soft = 3) {
  const id = uid++, huge = 'maskUnits="userSpaceOnUse" x="-3000" y="-3000" width="6000" height="6000"';
  const [def, ref] = grad([[.42, lit, 0], [1, lit, .85]], .5 - L[0] / 2, .5 - L[1] / 2, .5 + L[0] / 2, .5 + L[1] / 2);
  return `<clipPath id="c${id}"><path d="${d}"/></clipPath><mask id="m${id}" ${huge}><path d="${d}" fill="#fff"/><path d="${d}" fill="#000" transform="translate(${-L[0] * edge},${-L[1] * edge})"/></mask>${def}` +
    path(d, shade) + `<g clip-path="url(#c${id})">` + blur(soft, path(d, base, `transform="translate(${L[0] * depth},${L[1] * depth})"`)) + path(d, ref) + '</g>' + path(d, rim, `mask="url(#m${id})"`);
}
// a tapered limb from p (radius a) to q (radius b)
function limb([x1, y1], a, [x2, y2], b) {
  const t = Math.atan2(y2 - y1, x2 - x1), n = [-Math.sin(t), Math.cos(t)];
  return `M${x1 + n[0] * a},${y1 + n[1] * a} L${x2 + n[0] * b},${y2 + n[1] * b} A${b},${b} 0 0 0 ${x2 - n[0] * b},${y2 - n[1] * b} L${x1 - n[0] * a},${y1 - n[1] * a} A${a},${a} 0 0 0 ${x1 + n[0] * a},${y1 + n[1] * a}Z`;
}

/* ---------- a person's head, grown up. Origin: the pit of the throat. Head about 200 tall. ---------- */
const FACE = 'M-70,-152 C-74,-222 74,-222 70,-152 C72,-112 64,-78 44,-52 C28,-32 13,-22 0,-22 C-13,-22 -28,-32 -44,-52 C-64,-78 -72,-112 -70,-152Z';
const HAIR = {
  long: {
    back: 'M-92,-140 C-112,-262 112,-272 94,-150 C108,-92 82,-40 112,22 C88,52 52,34 48,-2 L-48,-2 C-52,34 -90,56 -114,30 C-82,-16 -108,-84 -92,-140Z',
    front: 'M-72,-138 C-88,-228 -4,-250 42,-228 C84,-210 84,-168 72,-122 C62,-164 44,-182 20,-190 C8,-160 -34,-136 -64,-136 C-66,-124 -68,-112 -67,-100 C-76,-110 -74,-126 -72,-138Z',
    strands: ['M30,-222 C0,-200 -30,-160 -62,-146', 'M52,-212 C68,-190 76,-164 74,-138', 'M-82,-120 C-92,-70 -78,-30 -100,18'],
  },
  short: {
    back: 'M-76,-136 C-92,-240 86,-252 78,-138 C70,-110 60,-96 56,-92 L-60,-92 C-68,-104 -72,-116 -76,-136Z',
    front: 'M-73,-132 C-92,-222 -24,-254 34,-236 C76,-232 90,-188 74,-126 C70,-150 64,-166 52,-180 C20,-170 -22,-176 -44,-196 C-50,-170 -62,-160 -70,-134Z',
    strands: ['M-40,-212 C-8,-190 24,-184 56,-194', 'M18,-232 C42,-226 62,-214 70,-192'],
  },
  curly: {
    back: null, front: null,
    curls: [[-78, -118, 30], [-88, -158, 34], [-72, -200, 38], [-36, -228, 40], [8, -236, 42], [50, -222, 40], [78, -190, 36], [86, -148, 32], [76, -112, 26]],
    top: [[-52, -196, 27], [-20, -207, 28], [16, -209, 28], [48, -196, 26], [-68, -170, 21], [68, -166, 20]],
  },
};
function head(p, L) {
  const { skin, hair, style } = p, H = HAIR[style], s = L[0] >= 0 ? 1 : -1;
  const curls = list => list.map(([x, y, r]) => vol(`M${x - r},${y} a${r},${r} 0 1 0 ${2 * r},0 a${r},${r} 0 1 0 ${-2 * r},0Z`, hair, L, r * .34, 3.4, 2)).join('');
  let out = H.back ? vol(H.back, hair, L, 30, 6) : curls(H.curls);
  out += vol(limb([0, -70], 31, [0, 6], 36), [skin[1], skin[1], skin[0], skin[3]], L, 12, 4) + (L[1] > .3 ? '' : blur(7, path('M-34,-60 C-14,-20 16,-20 34,-60 L34,-40 C14,-2 -16,-2 -34,-40Z', skin[1], 'opacity=".9"')));
  for (const d of [-1, 1]) out += vol(`M${d * 66},-128 c${d * 24},-14 ${d * 26},30 ${d * 6},40 c${d * -6},4 ${d * -12},-6 ${d * -8},-10Z`, skin, L, 7, 3, 1);
  out += vol(FACE, skin, L, 26, 5, 6);
  // cheek, jaw and nose shadows sit on the side away from the light
  out += blur(9, path(`M${-s * 66},-120 C${-s * 58},-70 ${-s * 30},-38 ${-s * 6},-26 C${-s * 30},-52 ${-s * 46},-80 ${-s * 50},-118Z`, skin[1], 'opacity=".55"') + circle(-34, -86, 15, '#E4606A', 'opacity=".34"') + circle(34, -86, 15, '#E4606A', 'opacity=".34"'));
  out += path(`M${-s * 3},-128 C${-s * 5},-108 ${-s * 15},-92 ${-s * 12},-84 C${-s * 4},-80 ${s * 2},-82 ${s * 6},-84 C${-s * 4},-90 ${-s * 3},-108 ${s * 3},-128Z`, skin[1], 'opacity=".62"');
  for (const d of [-1, 1]) {
    const x = d * 31;
    out += path(`M${x - 22},-132 Q${x},-149 ${x + 22},-134 Q${x},-140 ${x - 22},-132Z`, hair[1]); // brow
    const eye = `M${x - 17},-113 Q${x},-128 ${x + 17},-113 Q${x},-104 ${x - 17},-113Z`, id = uid++;
    out += `<clipPath id="e${id}"><path d="${eye}"/></clipPath>` + path(eye, '#F6E3DA') + `<g clip-path="url(#e${id})">` + circle(x + (p.look?.[0] ?? 0), -114 + (p.look?.[1] ?? 0), 10, '#3A1E24') + circle(x + (p.look?.[0] ?? 0), -114 + (p.look?.[1] ?? 0), 5, '#160A10') + circle(x + s * 4 + (p.look?.[0] ?? 0), -118 + (p.look?.[1] ?? 0), 2.8, '#FFF') + rect(x - 20, -130, 40, 12, skin[1], 0, 'opacity=".45"') + '</g>' +
      stroke(`M${x - 18},-113 Q${x},-129 ${x + 18},-113`, '#2A1018', 4);
  }
  out += path('M-22,-62 C-12,-68 -6,-68 0,-65 C6,-68 12,-68 22,-62 C8,-58 -8,-58 -22,-62Z', '#9A3D52') + path('M-22,-62 C-8,-58 8,-58 22,-62 C12,-48 -12,-48 -22,-62Z', '#C95A66') + blur(1.4, path('M-8,-53 Q0,-50 9,-54', 'none', 'stroke="#F5A0A0" stroke-width="3" stroke-linecap="round"')) + stroke('M-25,-64 q2,2 4,2 M25,-64 q-2,2 -4,2', '#7A2E44', 2);
  if (H.front) out += vol(H.front, hair, L, 14, 5) + H.strands.map(d => stroke(d, hair[2], 3, 'opacity=".5"')).join('');
  else out += curls(H.top);
  return out;
}

// A hand from the wrist at wr, pointing along angle a. Fingers have two joints and curl towards the table.
function hand(wr, a, skin, L) {
  const side = Math.cos(a) >= 0 ? 1 : -1, at = (f, o) => [wr[0] + Math.cos(a) * f - Math.sin(a) * o * side, wr[1] + Math.sin(a) * f + Math.cos(a) * o * side];
  const part = (p, r, q, t) => vol(limb(p, r, q, t), skin, L, 5, 2.4, 1.2);
  let out = [[-12, 44, 60], [-3.5, 48, 67], [5, 45, 63], [12.5, 39, 53]].map(([o, k, tip]) => part(at(30, o), 7, at(k, o * 1.15 + 1), 6) + part(at(k, o * 1.15 + 1), 6, at(tip, o * 1.2 + 6), 4.6)).join('');
  return out + vol(`M${at(-4, -18)} C${at(14, -23)} ${at(30, -22)} ${at(37, -15)} C${at(41, -4)} ${at(41, 8)} ${at(35, 17)} C${at(22, 22)} ${at(6, 22)} ${at(-4, 18)}Z`, skin, L, 8, 3, 2) +
    part(at(6, 13), 10, at(26, 24), 7.4) + part(at(26, 24), 7.4, at(42, 23), 5);
}
function torso(shirt, skin, L, extra = '') {
  return vol('M-42,-6 C-92,6 -158,22 -178,82 C-190,150 -158,250 -140,470 L140,470 C158,250 190,150 178,82 C158,22 92,6 42,-6 C28,16 -28,16 -42,-6Z', shirt, L, 58, 7, 10) +
    vol('M-34,-4 C-20,14 -8,44 0,68 C8,44 20,14 34,-4 C18,8 -18,8 -34,-4Z', [skin[1], skin[1], skin[0], skin[1]], L, 6, 2) + // open collar
    [-1, 1].map(d => vol(`M${d * 36},-12 C${d * 50},0 ${d * 62},26 ${d * 56},46 L${d * 8},66 C${d * 14},38 ${d * 24},12 ${d * 32},-6Z`, shirt, L, 10, 4, 2)).join('') +
    stroke('M0,72 C4,160 -2,260 2,370', shirt[1], 4) + [110, 180, 250].map(y => circle(7, y, 5.5, shirt[3])).join('') +
    // folds where the cloth pulls at the arms
    stroke('M-118,96 C-100,150 -108,190 -128,226', shirt[1], 9, 'opacity=".55"') + stroke('M116,104 C96,140 98,190 118,232', shirt[1], 9, 'opacity=".55"') + extra;
}
const sleeve = (shoulder, elbow, shirt, L) => vol(limb(shoulder, 41, elbow, 33.5), shirt, L, 18, 6, 2.5) + stroke(`M${shoulder[0] * .86},${shoulder[1] + 30} Q${(shoulder[0] + elbow[0]) * .47},${(shoulder[1] + elbow[1]) * .52} ${elbow[0] * .9},${elbow[1] - 22}`, shirt[1], 7, 'opacity=".6"') +
  (([x1, y1], [x2, y2]) => { const t = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI; return `<g transform="translate(${x2},${y2}) rotate(${t}) scale(.9)">` + vol('M-28,-44 C-10,-48 8,-46 14,-40 C22,-14 22,14 14,40 C8,46 -10,48 -28,44 C-20,14 -20,-14 -28,-44Z', shirt, [L[0] * Math.cos(t / 57.3) + L[1] * Math.sin(t / 57.3), -L[0] * Math.sin(t / 57.3) + L[1] * Math.cos(t / 57.3)], 9, 4, 2) + stroke('M-6,-43 C2,-14 2,14 -6,43', shirt[1], 3.5) + '</g>'; })(shoulder, elbow);

/* ---------- the cutting room ---------- */
const still = id => 'data:image/jpeg;base64,' + readFileSync(join(V2, 'clips', id + '.jpg')).toString('base64');
// a film frame lying or held: picture, black base, sprocket holes, warm glow
function frame(id, w, glowA = .9) {
  const h = w * .72, ph = w * 9 / 16 * .88, pw = w * .88;
  return glow(0, 0, w * .86, GOLD, glowA * .8, h * .9) + rect(-w / 2, -h / 2, w, h, '#3B1830', w * .035, `stroke="${GOLD}" stroke-width="${w * .014}"`) +
    `<image href="${still(id)}" x="${-pw / 2}" y="${-ph / 2}" width="${pw}" height="${ph}" preserveAspectRatio="none"/>` +
    rect(-pw / 2, -ph / 2, pw, ph, '#FFB45A', 0, 'opacity=".24" style="mix-blend-mode:screen"') +
    Array.from({ length: 9 }, (_, i) => [-h / 2 + h * .035, h / 2 - h * .105].map(y => rect(-w / 2 + w * .05 + i * w * .105, y, w * .055, h * .07, '#FFE2A8', w * .008)).join('')).join('');
}
const SKIN_E = ['#C98262', '#7E3D55', '#FFB27C', '#FFD6A0'];
const HAIR_T = ['#3A1C33', '#1E0C22', '#8A4455', '#FF9E6E'];
const MINT = ['#58A697', '#33386E', '#C9EDB4', '#FFE2A8'];
function editor(part) { // 'body' sits behind the bench, 'arms' lie on it
  const L = [.72, -.69];
  const look = { skin: SKIN_E, hair: HAIR_T, style: 'long', look: [-2, 2] };
  if (part === 'body') return torso(MINT, SKIN_E, L) + `<g transform="rotate(4 0,-40)">${head(look, L)}</g>` + sleeve([-130, 78], [-212, 244], MINT, L) + sleeve([130, 78], [206, 250], MINT, L);
  // resting arm: along the bench, hand flat
  let out = vol(limb([-214, 262], 31, [-92, 322], 18), SKIN_E, L, 16, 5, 3) + hand([-94, 321], .34, SKIN_E, L);
  // raised arm: a frame held up to the lamp
  out += vol(limb([212, 256], 31, [120, 196], 19), SKIN_E, L, 15, 5, 3);
  // fingers behind the frame she holds; the frame itself is the fifth of the cut
  out += [[[106, 170], 8, [64, 150], 6], [[104, 188], 8.5, [56, 174], 6.4], [[106, 203], 8, [62, 196], 6]].map(([a, r, b, t]) => vol(limb(a, r, b, t), SKIN_E, L, 5, 2.4, 1.2)).join('') +
    vol('M132,188 C120,172 100,168 90,176 C80,188 82,206 94,216 C106,222 122,216 132,206Z', SKIN_E, L, 8, 3, 2);
  return out;
}
const held = clip => { const L = [.72, -.69]; return `<g transform="translate(34,166) rotate(-9)">${frame(clip, 150, 1)}</g>` +
  vol(limb([104, 208], 12, [82, 212], 9.5), SKIN_E, L, 5, 2.4, 1.2) + vol(limb([82, 212], 9.5, [66, 196], 7), SKIN_E, L, 5, 2.4, 1.2); };

const can = (x, y, r, tone) => shaded([[0, tone[0]], [1, tone[1]]], f => rect(x - r, y - r * .42, 2 * r, r * .42, f, 5)) + `<ellipse cx="${x}" cy="${y - r * .42}" rx="${r}" ry="${r * .2}" fill="${tone[2]}"/><ellipse cx="${x}" cy="${y - r * .42}" rx="${r * .3}" ry="${r * .06}" fill="${tone[1]}"/>`;
const hanging = (x, y, len, sway, w, a) => {
  const d = `M${x},${y} C${x + sway},${y + len * .35} ${x - sway},${y + len * .65} ${x + sway * .6},${y + len}`;
  return stroke(d, '#150A20', w, `opacity="${a}"`) + stroke(d, '#A4618C', w * .62, `opacity="${a * .6}" stroke-dasharray="${w * .55} ${w * .3}" style="stroke-linecap:butt"`) + stroke(d, '#150A20', w * .42, `opacity="${a}"`) +
    rect(x - w * .35, y - 16, w * .7, 22, '#8A5138', 4) + circle(x, y - 14, 5, '#E0A47E');
};

function room(R) {
  const { w, h, lamp, bench, screen, person } = R;
  // wall: flat plum at the very top so it joins the scene above without a seam
  let wall = shaded([[0, PLUM], [.16, '#36173F'], [.62, '#4D2152'], [1, '#2A1436']], f => rect(0, 0, w, h, f));
  for (let x = 80; x < w; x += 200) wall += rect(x, h * .14, 7, h, '#2A1436', 0, 'opacity=".4"') + rect(x + 7, h * .14, 3, h, '#7B3A66', 0, 'opacity=".28"');
  wall += [h * .17, h * .66].map(y => rect(0, y, w, 12, '#2A1436', 0, 'opacity=".55"') + rect(0, y + 12, w, 4, '#8A4470', 0, 'opacity=".3"')).join('');
  wall += glow(lamp.x - w * .06, lamp.y + h * .3, Math.max(w, h) * .46, '#FF9A5C', .72, h * .62);
  // the editor's shadow on the wall, thrown away from the lamp
  wall += blur(14, move(person.x - 110, person.y - 14, person.s * 1.04, path(FACE, '#1B0A2C') + path(HAIR.long.back, '#1B0A2C') + path('M-178,82 C-158,22 -60,-20 60,-10 C158,22 190,150 140,380 L-140,380 C-158,250 -190,150 -178,82Z', '#1B0A2C')), 'opacity=".62"');

  let back = '';
  seed = 19;
  for (const [x, y, len, sway, sw, a] of R.strips) back += hanging(x, y, len, sway, sw, a);
  back += stroke(R.strips.length ? `M${R.rail[0]},${R.rail[1]} L${R.rail[2]},${R.rail[1]}` : '', '#1B0A2C', 10);
  for (const [sx, sy, sw, rows] of R.shelves) for (let r = 0; r < rows; r++) {
    const y = sy + r * 104;
    for (let i = 0, x = sx + 34; x < sx + sw - 20; i++, x += 58 + rnd() * 30) { const rr = 26 + rnd() * 12, n = 1 + Math.floor(rnd() * 3); for (let k = 0; k < n; k++) back += can(x + rnd() * 5, y - k * rr * .42, rr, [['#6A3462', '#33163E', '#9A4E77'], ['#4A3A72', '#241C46', '#6D5A9A'], ['#8A4456', '#451E36', '#C26A6A']][(i + r + k) % 3]); }
    back += rect(sx, y, sw, 14, '#230F30', 3) + rect(sx, y, sw, 3, '#C26A6A', 1, 'opacity=".5"');
  }
  { // the monitor the reel plays on
    const { x, y, w: sw, h: sh } = screen;
    back += glow(x + sw / 2, y + sh / 2, sw, '#9FB8FF', .3) + rect(x + sw * .42, y + sh, sw * .16, 46, '#1B0A2C') + rect(x + sw * .25, y + sh + 42, sw * .5, 14, '#1B0A2C', 6) + rect(x - 12, y - 12, sw + 24, sh + 24, '#1B0A2C', 10) +
      shaded([[0, '#8B93D6'], [1, '#3C3A76']], f => rect(x, y, sw, sh, f, 3)) + rect(x + sw + 7, y - 8, 4, sh + 16, '#FF9E6E', 2, 'opacity=".8"');
  }

  const lx = lamp.x, ly = lamp.y;
  const lampBody = stroke(`M${lx},-110 L${lx},${ly - 66}`, '#150A20', 5) + glow(lx, ly + 10, 210, GOLD, .75) +
    vol(`M${lx - 22},${ly - 66} L${lx + 22},${ly - 66} C${lx + 40},${ly - 40} ${lx + 82},${ly - 14} ${lx + 88},${ly + 16} L${lx - 88},${ly + 16} C${lx - 82},${ly - 14} ${lx - 40},${ly - 40} ${lx - 22},${ly - 66}Z`, ['#5A2A54', '#25102F', '#A85070', '#FFB27C'], [.4, .9], 20, 5) +
    `<ellipse cx="${lx}" cy="${ly + 16}" rx="88" ry="15" fill="#FFE9B8"/><ellipse cx="${lx}" cy="${ly + 20}" rx="44" ry="17" fill="#FFF9E4"/>` + glow(lx, ly + 24, 90, '#FFF3CC', 1);
  // the cone of light and its pool
  const cone = shaded([[0, '#FFD89A', .42], [1, '#FF9A5C', 0]], f => blur(16, path(`M${lx - 70},${ly + 22} L${lx + 70},${ly + 22} L${lx + R.spread * .55},${bench.y + 60} L${lx - R.spread},${bench.y + 60}Z`, f)));

  // bench in perspective
  const { y, inset, top } = bench;
  const topD = `M${inset},${y} L${w - inset},${y} L${w + 40},${y + top} L-40,${y + top}Z`;
  let table = shaded([[0, '#6E3450'], [1, '#A5565A']], f => path(topD, f));
  for (let i = 0; i <= 7; i++) table += stroke(`M${inset + (w - 2 * inset) * i / 7},${y} L${-40 + (w + 80) * i / 7},${y + top}`, '#4A1F3C', 3, 'opacity=".55"');
  table += glow(lx - R.spread * .22, y + top * .45, R.spread, '#FFC47A', .9, top * .9) + stroke(`M${inset},${y + 2} L${w - inset},${y + 2}`, '#FFB27C', 4, 'opacity=".85"');
  table += shaded([[0, '#5A2746'], [1, '#2A1436']], f => rect(-40, y + top, w + 80, h - y - top + 110, f)) + rect(-40, y + top, w + 80, 9, '#D98266') + rect(-40, y + top + 9, w + 80, 6, '#1B0A2C', 0, 'opacity=".5"');
  for (const [cx, cy, r, n] of R.benchCans) for (let k = 0; k < n; k++) table += can(cx, cy - k * r * .42, r, ['#8A4456', '#3A1836', '#E08A72']);

  { const [x1, x2, y1, y2] = R.box, o = 26; // the light box under the frames
    table += glow((x1 + x2) / 2, (y1 + y2) / 2, (x2 - x1) * .66, '#FFB45A', .8, (y2 - y1) * 1.5) +
      path(`M${x1},${y1} L${x2},${y1} L${x2 + o},${y2} L${x1 - o},${y2}Z`, '#3A1836') + path(`M${x1 - o},${y2} L${x2 + o},${y2} L${x2 + o - 6},${y2 + 16} L${x1 - o + 6},${y2 + 16}Z`, '#1F0C26') +
      shaded([[0, '#FFD08A'], [1, '#FFF0CE']], f => path(`M${x1 + 14},${y1 + 8} L${x2 - 14},${y1 + 8} L${x2 + o - 18},${y2 - 9} L${x1 - o + 18},${y2 - 9}Z`, f)) +
      [0, 1, 2].map(i => circle(x2 - 20 - i * 26, y2 + 8, 5, i ? '#C26A6A' : GOLD)).join(''); }
  { const [x, py] = R.tools; // splicing block and grease pencil
    table += `<g transform="translate(${x},${py}) rotate(-6)">` + rect(0, 0, 150, 30, '#3A1836', 6) + rect(0, 0, 150, 8, '#C26A6A', 4) + [24, 60, 96, 132].map(i => circle(i, 18, 4, '#E8A080')).join('') + rect(62, -6, 8, 34, '#E8E0EA', 3) + '</g>' +
      `<g transform="translate(${x + 20},${py + 62}) rotate(12)">` + rect(0, 0, 110, 11, ROSE, 5) + path('M110,0 L132,5.5 L110,11Z', '#FFE2C0') + '</g>'; }

  return { wall, back, light: cone + lampBody, editor: move(person.x, person.y, person.s, editor('body')), arms: move(person.x, person.y, person.s, editor('arms')), bench: table };
}

const ROOM = {
  wide: {
    w: 1600, h: 900, focus: [.7, .45], person: { x: 1135, y: 332, s: 1.12 }, lamp: { x: 1392, y: 150 }, spread: 520, bench: { y: 668, inset: 250, top: 176 },
    screen: { x: 628, y: 392, w: 272, h: 153 }, textSafe: { x: 72, y: 130, w: 500, h: 620 }, rail: [40, 128, 870, 128],
    strips: [[110, 140, 250, 18, 46, .5], [196, 140, 400, -14, 46, .45], [290, 140, 190, 10, 46, .4], [640, 140, 190, 14, 44, .85], [718, 140, 150, -12, 44, .9], [800, 140, 220, 16, 44, .8], [1555, 60, 420, -16, 50, .9]],
    shelves: [[1390, 430, 240, 3], [-10, 600, 300, 1]],
    benchCans: [[330, 724, 60, 3], [1500, 712, 54, 2]],
    box: [690, 1390, 716, 838], held: 'C10', tools: [300, 748],
    frames: [['C03', 760, 772, -8, 180], ['C05', 950, 786, -3, 184], ['C06', 1142, 786, 3, 184], ['C08', 1332, 772, 9, 180]],
  },
  phone: {
    w: 900, h: 1600, focus: [.52, .62], person: { x: 470, y: 850, s: 1.3 }, lamp: { x: 735, y: 590 }, spread: 520, bench: { y: 1270, inset: 70, top: 220 },
    screen: { x: 52, y: 800, w: 208, h: 117 }, textSafe: { x: 60, y: 110, w: 780, h: 420 }, rail: [20, 590, 330, 590],
    strips: [[70, 600, 170, 12, 38, .7], [140, 600, 130, -10, 38, .75], [215, 600, 180, 12, 38, .65], [866, 760, 300, -10, 38, .8]],
    shelves: [[748, 1070, 200, 2], [-10, 1150, 190, 1]],
    benchCans: [[80, 1330, 52, 3]],
    box: [90, 810, 1352, 1496], held: 'C10', tools: [590, 1268],
    frames: [['C03', 184, 1420, -9, 188], ['C05', 362, 1432, -3, 192], ['C06', 540, 1432, 3, 192], ['C08', 716, 1420, 9, 188]],
  },
};
const benchFrame = ([id, x, y, a, w]) => move(x, y, 1, `<ellipse cx="6" cy="${w * .2}" rx="${w * .6}" ry="${w * .2}" fill="#7A3A3A" opacity=".3"/>` + `<g transform="scale(1,.62) rotate(${a}) skewX(${a * -.6})">${frame(id, w)}</g>`);

/* ---------- the two crew in a tall film frame, lit from below by their projector ---------- */
const CORAL = ['#C2485C', '#48245E', '#FF9A6C', '#FFD090'], TEAL = ['#3F8890', '#252E66', '#BDECB4', '#FFE9AE'];
const SKIN_L = ['#B97466', '#5B2F60', '#FFC08A', '#FFE0A8'], SKIN_R = ['#86484E', '#3C2054', '#EC9862', '#FFD08A'];
const NIGHT_HAIR = ['#2B1836', '#150A26', '#6A3A60', '#FFA86E'];
// One of the crew: origin at the pit of the throat. arms = [[shoulder, elbow, hand], ...]
function mate(who, L, part) {
  const { x, y, s, skin, shirt, style, look, tilt, arms } = who;
  let out = part === 'arms' ? '' : torso(shirt, skin, L) + `<g transform="rotate(${tilt} 0,-30)">${head({ skin, hair: NIGHT_HAIR, style, look }, L)}</g>`;
  for (const [sh, el, wr] of arms) {
    const a = Math.atan2(wr[1] - el[1], wr[0] - el[0]);
    out += part !== 'arms' ? sleeve(sh, el, shirt, L) : vol(limb(el, 31, wr, 19), skin, L, 16, 5, 3) +
      hand(wr, a * .35 + (Math.cos(a) < 0 ? Math.PI * .65 * Math.sign(a || 1) : 0), skin, L);
  }
  return move(x, y, s, out);
}
function projector(x, y, s) { // lens up and to the left, towards the faces
  const tone = ['#D8CBE0', '#6A4C8E', '#FFE8C8', '#FFF3D0'], dark = ['#4A356E', '#23163E', '#9A72A8', '#FFC08A'], L = [-.5, -.87];
  const disc = (cx, cy, r) => vol(`M${cx - r},${cy} a${r},${r} 0 1 0 ${2 * r},0 a${r},${r} 0 1 0 ${-2 * r},0Z`, dark, L, 14, 5) + circle(cx, cy, r * .22, '#FFC08A') + [0, 1, 2, 3, 4].map(i => circle(cx + Math.cos(i * 1.256) * r * .58, cy + Math.sin(i * 1.256) * r * .58, r * .19, '#1A0F30')).join('');
  return move(x, y, s, disc(-22, -118, 56) + disc(84, -104, 46) +
    vol('M-92,-72 Q-96,-92 -74,-92 L128,-92 Q150,-92 150,-70 L146,50 Q146,72 122,72 L-70,72 Q-92,72 -92,50Z', tone, L, 26, 6, 5) +
    [0, 1, 2].map(i => rect(56, -50 + i * 26, 70, 11, '#6A4C8E', 5)).join('') + circle(112, 46, 7, ROSE) +
    vol('M-92,-52 L-140,-66 Q-162,-46 -158,-8 Q-154,30 -130,38 L-92,22Z', dark, L, 12, 5) +
    `<g transform="rotate(-24 -148,-16)"><ellipse cx="-150" cy="-16" rx="24" ry="48" fill="#FFF6DA"/></g>` + glow(-158, -30, 190, '#FFD48A', .95) + glow(-150, -18, 60, '#FFFFFF', 1));
}
function nightScene(w, h, floor) { // the backlot after dark
  let out = shaded([[0, '#151A48'], [.55, '#2D347A'], [1, '#6A4A8E']], f => rect(0, 0, w, h, f));
  seed = 61;
  for (let i = 0; i < w * h / 11000; i++) out += circle(rnd() * w, rnd() * floor * .6, .8 + rnd() * 1.8, '#FFF0DA', `opacity="${.25 + rnd() * .6}"`);
  const roof = (x, y, bw, n) => { const t = bw / n; let d = `M${x},${h} L${x},${y}`; for (let i = 0; i < n; i++) d += ` L${x + i * t + t * .75},${y - 38} L${x + (i + 1) * t},${y}`; return path(d + ` L${x + bw},${h}Z`, '#1F2058') + Array.from({ length: n }, (_, i) => rect(x + i * t + t * .3, y + 30, 20, 28, i % 3 === 1 ? '#FFB66E' : '#353478', 4)).join(''); };
  out += roof(-60, floor - 130, w * .34, 3) + roof(w * .68, floor - 160, w * .4, 3);
  const tx = w * .4; out += stroke(`M${tx - 40},${floor} L${tx - 28},${floor - 200} M${tx + 40},${floor} L${tx + 28},${floor - 200}`, '#1F2058', 8) + rect(tx - 50, floor - 270, 100, 78, '#1F2058', 10) + path(`M${tx - 56},${floor - 266} L${tx},${floor - 305} L${tx + 56},${floor - 266}Z`, '#1F2058');
  return out + rect(0, floor, w, h - floor, '#1A1646') + glow(w * .5, floor, w * .55, '#B0589A', .45, h * .16);
}
const bulbs = (x1, x2, y, sag, n) => { const p = t => [x1 + (x2 - x1) * t, y + sag * 4 * t * (1 - t)]; return stroke('M' + Array.from({ length: 21 }, (_, i) => p(i / 20).join(',')).join(' L'), '#120C30', 3) + Array.from({ length: n - 1 }, (_, i) => { const [x, py] = p((i + 1) / n); return glow(x, py + 8, 26, '#FFB66E', .9) + circle(x, py + 8, 5.5, '#FFE8BE'); }).join(''); };
function filmFrame({ x, y, w, h }) { // border and sprockets around an opening
  const b = 46, hole = (cx, cy) => rect(cx - 10, cy - 14, 20, 28, '#C9A6E0', 5);
  const open = `M${x},${y} h${w} v${h} h${-w}Z`, outer = `M${x - b},${y - b + 12} q0,-12 12,-12 h${w + 2 * b - 24} q12,0 12,12 v${h + 2 * b - 24} q0,12 -12,12 h${-(w + 2 * b - 24)} q-12,0 -12,-12Z`;
  let out = shaded([[0, '#2A1C52'], [1, '#170E30']], f => path(outer + ' ' + open, f, 'fill-rule="evenodd"'), 0, 0, 1, 1);
  for (let cy = y + 10; cy < y + h; cy += 58) out += hole(x - b / 2, cy) + hole(x + w + b / 2, cy);
  return out + stroke(outer, '#8E6CC0', 4) + rect(x - 3, y - 3, w + 6, h + 6, 'none', 3, `stroke="${GOLD}" stroke-width="5"`);
}
function portrait(P) {
  const { w, h, frame: F, lens } = P;
  const night = shaded([[0, '#141238'], [.6, '#241A52'], [1, '#170E30']], f => rect(0, 0, w, h, f)) + blur(3, nightScene(w, h, h * .72) + bulbs(-40, w * .5, h * .06, 50, 9), 'opacity=".6"') + glow(F.x + F.w / 2, F.y + F.h * .8, F.w * 1.1, '#8A4A98', .55);
  const clip = 'f' + uid++;
  const inside = `<clipPath id="${clip}"><rect x="${F.x}" y="${F.y}" width="${F.w}" height="${F.h}"/></clipPath><g clip-path="url(#${clip})">${move(F.x, F.y, 1, nightScene(F.w, F.h, F.h * .66) + bulbs(-20, F.w + 20, F.h * .06, 44, 11))}</g>`;
  const crewBody = P.mates.map(m => mate(m, m.L, 'body')).join(''), arms = P.mates.map(m => mate(m, m.L, 'arms')).join('');
  // the table of cases they lean on, with the cable running over its edge
  const T = P.table, case_ = (x, y, cw, ch) => shaded([[0, '#5A3A7E'], [1, '#221440']], f => rect(x, y, cw, ch, f, 14)) + rect(x + 10, y + 12, cw - 20, ch - 24, 'none', 8, 'stroke="#8E6CC0" stroke-width="5"') + rect(x, y, cw, 9, '#FFB27C', 4) + rect(x + cw * .42, y + ch * .42, cw * .16, 16, '#C9A6E0', 6);
  const desk = case_(T.x, T.y, T.w, T.h) + glow(lens.x, T.y + 6, 300, '#FFC47A', .8, 46);
  const cable = stroke(P.cable, '#120A26', 13) + stroke(P.cable, '#FFB27C', 3, 'opacity=".75" transform="translate(-2,-4)"');
  const proj = desk + arms + projector(lens.x + 150 * P.ps, lens.y + 18 * P.ps, P.ps) + cable;
  const beam = shaded([[0, '#FFE6B0', .34], [1, '#FFE6B0', 0]], f => blur(14, path(`M${lens.x - 14},${lens.y - 24} L${lens.x - 300},${F.y} L${lens.x + 90},${F.y} L${lens.x + 22},${lens.y - 30}Z`, f)), 0, 1, 0, 0) + glow(lens.x, lens.y, 150, '#FFD48A', .6);
  const cases = P.cases.map(([x, y, cw, ch]) => case_(x, y, cw, ch)).join('');
  return { night, inside, frame: filmFrame(F), crew: crewBody, projector: proj, beam, cases };
}
const PORTRAIT = {
  wide: {
    w: 1600, h: 900, focus: [.73, .5], textSafe: { x: 72, y: 130, w: 560, h: 640 }, frame: { x: 862, y: 70, w: 650, h: 672 }, lens: { x: 1108, y: 722 }, ps: .78,
    mates: [
      { x: 1064, y: 428, s: .98, skin: SKIN_L, shirt: CORAL, style: 'short', look: [4, 3], tilt: 5, L: [.5, .87], arms: [[[-128, 80], [-170, 358], [-30, 372]]] },
      { x: 1312, y: 452, s: .98, skin: SKIN_R, shirt: TEAL, style: 'curly', look: [-5, 3], tilt: -6, L: [-.5, .87], arms: [[[128, 80], [178, 336], [92, 356]]] },
    ],
    table: { x: 812, y: 806, w: 724, h: 190 }, cable: 'M1200,800 C1270,822 1330,788 1386,814 S1452,900 1420,1010', cases: [[770, 884, 190, 130], [1470, 850, 180, 160]],
  },
  phone: {
    w: 900, h: 1600, focus: [.5, .62], textSafe: { x: 60, y: 100, w: 780, h: 400 }, frame: { x: 120, y: 540, w: 660, h: 760 }, lens: { x: 380, y: 1292 }, ps: .8,
    mates: [
      { x: 310, y: 975, s: 1.06, skin: SKIN_L, shirt: CORAL, style: 'short', look: [4, 3], tilt: 5, L: [.5, .87], arms: [[[-128, 80], [-168, 372], [-28, 386]]] },
      { x: 600, y: 1000, s: 1.06, skin: SKIN_R, shirt: TEAL, style: 'curly', look: [-5, 3], tilt: -6, L: [-.5, .87], arms: [[[128, 80], [176, 348], [34, 362]]] },
    ],
    table: { x: 80, y: 1378, w: 744, h: 330 }, cable: 'M480,1370 C550,1395 610,1358 668,1388 S730,1490 690,1710', cases: [[20, 1500, 210, 150], [690, 1470, 210, 180]],
  },
};

/* ---------- cards, 600x900 ---------- */
const CARD = { w: 600, h: 900, window: { x: 48, y: 96, w: 504, h: 283.5 }, panel: { x: 48, y: 420, w: 504, h: 416 } };
const round = (x, y, w, h, r) => `M${x + r},${y} h${w - 2 * r} q${r},0 ${r},${r} v${h - 2 * r} q0,${r} ${-r},${r} h${2 * r - w} q${-r},0 ${-r},${-r} v${2 * r - h} q0,${-r} ${r},${-r}Z`;
const poly = (pts, f, extra = '') => path('M' + pts.map(q => q.join(',')).join(' L') + 'Z', f, extra);
// a raised rectangle: lit top and left bevels, shaded bottom and right
const bevel = (x, y, w, h, b, face, lit = '#A988E8', dark = '#231448') => rect(x, y, w, h, face) +
  poly([[x, y], [x + w, y], [x + w - b, y + b], [x + b, y + b]], lit) + poly([[x, y], [x + b, y + b], [x + b, y + h - b], [x, y + h]], lit, 'opacity=".65"') +
  poly([[x, y + h], [x + b, y + h - b], [x + w - b, y + h - b], [x + w, y + h]], dark) + poly([[x + w, y], [x + w, y + h], [x + w - b, y + h - b], [x + w - b, y + b]], dark, 'opacity=".75"');
const gem = (cx, cy, r) => { const P = i => [cx + Math.cos(i * Math.PI / 3 - Math.PI / 2) * r, cy + Math.sin(i * Math.PI / 3 - Math.PI / 2) * r], C = ['#FFE3A8', '#FF9E7A', '#C23A66', '#8E2458', '#E8607A', '#FFC46B']; return C.map((c, i) => poly([[cx, cy], P(i), P(i + 1)], c)).join('') + circle(cx, cy, r * .28, '#FFF1C8') + glow(cx, cy, r * 1.8, '#FF9E7A', .5); };
const corners = (inset, size) => [[1, 1, inset, inset], [-1, 1, 600 - inset, inset], [1, -1, inset, 900 - inset], [-1, -1, 600 - inset, 900 - inset]].map(([dx, dy, x, y]) => // clapper stripes, folded into each corner
  poly([[x, y], [x + dx * size, y], [x, y + dy * size]], '#22123F') + [0, 1, 2].map(i => { const a = size * (.18 + i * .28), b = a + size * .13; return poly([[x + dx * a, y], [x + dx * b, y], [x, y + dy * b], [x, y + dy * a]], '#FFE3BC'); }).join('') +
  stroke(`M${x + dx * size},${y} L${x},${y + dy * size}`, GOLD, 5)).join('');
const sprockets = () => Array.from({ length: 15 }, (_, i) => [22, 558].map(x => rect(x, 72 + i * 52, 20, 30, '#170B30', 6) + rect(x + 2, 74 + i * 52, 16, 5, '#8E6CC0', 2)).join('')).join('');
function cardBack() {
  let out = shaded([[0, '#5B3AA6'], [1, '#2C1862']], f => path(round(0, 0, 600, 900, 30), f), 0, 0, 1, 1) + bevel(52, 52, 496, 796, 14, '#3A2280');
  let lattice = '';
  for (let y = 66; y < 830; y += 64) for (let x = 66; x < 530; x += 64) lattice += poly([[x + 32, y], [x + 64, y + 32], [x + 32, y + 64], [x, y + 32]], '#4A2E98') + poly([[x + 32, y + 8], [x + 56, y + 32], [x + 32, y + 32]], '#5E3EB4') + poly([[x + 32, y + 56], [x + 8, y + 32], [x + 32, y + 32]], '#2E1A6A');
  out += `<clipPath id="lat"><rect x="66" y="66" width="468" height="768"/></clipPath><g clip-path="url(#lat)">${lattice}</g>` + glow(300, 450, 320, ROSE, .55);
  // the reel
  const R = 186;
  out += circle(300, 462, R + 8, '#1A0C3C', 'opacity=".6"') + shaded([[0, '#FFD7A0'], [.5, '#E8607A'], [1, '#7A2A70']], f => circle(300, 450, R, f), .8, 0, .2, 1) + circle(300, 450, R - 20, '#3A2280') + circle(300, 450, R - 26, '#5B3AA6');
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, x = 300 + Math.cos(a) * 104, y = 450 + Math.sin(a) * 104; out += circle(x, y, 46, '#FFD090') + circle(x + 3, y + 5, 42, '#1C0E44'); }
  out += circle(300, 450, 62, '#FFD090') + circle(300, 450, 54, '#2C1862') + gem(300, 450, 50);
  for (const y of [150, 750]) out += poly([[300, y - 44], [348, y], [300, y + 44], [252, y]], '#231448') + gem(300, y, 30) + stroke(`M110,${y} H232 M368,${y} H490`, GOLD, 6);
  return out + sprockets() + corners(14, 118) + stroke(round(7, 7, 586, 886, 25), GOLD, 6) + stroke(round(52, 52, 496, 796, 8), '#FFB27C', 3);
}
function cardFront() {
  const { window: W, panel: P } = CARD, hole = `M${W.x},${W.y} h${W.w} v${W.h} h${-W.w}Z`;
  let out = shaded([[0, '#5B3AA6'], [1, '#2C1862']], f => path(round(0, 0, 600, 900, 30) + ' ' + hole, f, 'fill-rule="evenodd"'), 0, 0, 1, 1) + sprockets();
  out += stroke(`M${W.x - 7},${W.y - 7} h${W.w + 14} v${W.h + 14} h${-W.w - 14}Z`, GOLD, 8) + stroke(`M${W.x - 14},${W.y - 14} h${W.w + 28} v${W.h + 28} h${-W.w - 28}Z`, '#231448', 6);
  out += bevel(P.x - 6, P.y - 6, P.w + 12, P.h + 12, 8, '#F4E9F6', '#FFF8F0', '#B49AD0') + rect(P.x + 10, P.y + 10, P.w - 20, P.h - 20, 'none', 6, `stroke="${ROSE}" stroke-width="2" opacity=".5"`);
  return out + gem(300, 48, 24) + gem(300, 867, 18) + corners(10, 62) + stroke(round(7, 7, 586, 886, 25), GOLD, 5);
}

/* ---------- first light, for the choose scene ---------- */
function dusk(w, h, end) {
  let out = shaded([[0, '#35245C'], [.2, '#7E68B4'], [.42, '#CBB8E2'], [.62, '#F4CBD6'], [.8, '#FFDCC4'], [1, end]], f => rect(0, 0, w, h, f));
  seed = 83;
  for (let i = 0; i < 70; i++) out += circle(rnd() * w, rnd() ** 1.6 * h * .24, .8 + rnd() * 1.8, '#FFF0DA', `opacity="${.3 + rnd() * .5}"`);
  out += glow(w * .72, h * .8, w * .55, '#FFE3AE', .85, h * .2);
  const y = h * .89, k = w / 1600 + .35;
  let low = path(`M0,${h} L0,${y} C${w * .2},${y - 60 * k} ${w * .35},${y + 20 * k} ${w * .52},${y - 16 * k} S${w * .85},${y - 50 * k} ${w},${y - 8 * k} L${w},${h}Z`, '#A98FC4');
  const roof = (x, n, t) => { let d = `M${x},${h} L${x},${y}`; for (let i = 0; i < n; i++) d += ` L${x + i * t + t * .75},${y - 30 * k} L${x + (i + 1) * t},${y}`; return path(d + ` L${x + n * t},${h}Z`, '#8D74B4'); };
  low += roof(w * .04, 3, 90 * k) + roof(w * .66, 4, 80 * k);
  const tx = w * .88; low += stroke(`M${tx - 30 * k},${h} L${tx - 20 * k},${y - 90 * k} M${tx + 30 * k},${h} L${tx + 20 * k},${y - 90 * k}`, '#8D74B4', 7 * k) + rect(tx - 36 * k, y - 140 * k, 72 * k, 56 * k, '#8D74B4', 8) + path(`M${tx - 42 * k},${y - 138 * k} L${tx},${y - 166 * k} L${tx + 42 * k},${y - 138 * k}Z`, '#8D74B4');
  // mist takes the foot of it, so it ends on one flat colour
  return out + low + shaded([[0, end, 0], [.75, end, 1], [1, end, 1]], f => rect(0, h * .87, w, h * .13, f));
}

/* ---------- joins: silhouette strips that tile sideways, solid along the bottom ---------- */
function join_(kind) {
  const W = 2400, H = 300, wrap = body => [-W, 0, W].map(d => `<g transform="translate(${d},0)">${body}</g>`).join('');
  const ridge = (y, amp, k, phase, f) => path(`M-40,${H} ` + Array.from({ length: 101 }, (_, i) => { const x = -40 + i * (W + 80) / 100; return `L${x},${y + amp * Math.sin(x / W * Math.PI * 2 * k + phase) + amp * .4 * Math.sin(x / W * Math.PI * 2 * (k * 2 + 1))}`; }).join(' ') + ` L${W + 40},${H}Z`, f);
  seed = { plum: 5, night: 9, firstLight: 13 }[kind];
  const base = { plum: PLUM, night: '#141238', firstLight: '#35245C' }[kind];
  const back = { plum: '#46235C', night: '#27235C', firstLight: '#7A5C9C' }[kind], rim = { plum: '#C2587A', night: '#5A5AA8', firstLight: '#FF9E8A' }[kind];
  let mid = '';
  if (kind === 'plum') for (let i = 0; i < 46; i++) { const x = rnd() * W, t = 40 + rnd() * 120; // grass, cables, cans
    mid += stroke(`M${x},290 q${rnd() * 40 - 20},${-t * .6} ${rnd() * 90 - 45},${-t}`, PLUM, 6 + rnd() * 6); }
  else for (let i = 0; i < 9; i++) { const x = i * W / 9 + rnd() * 90, t = 70 + rnd() * 90;
    mid += i % 3 === 0 ? stroke(`M${x},300 V${250 - t} M${x - 26},300 L${x},262 L${x + 26},300`, base, 9) + rect(x - 24, 225 - t, 48, 36, base, 8) + glow(x + 16, 243 - t, 46, '#FFB66E', .8) + rect(x + 10, 230 - t, 12, 26, '#FFE2B4', 5)
      : path(`M${x},300 V${230 - t * .4} l50,-34 v34 l50,-34 v34 l50,-34 V300Z`, base) + (i % 2 ? rect(x + 30, 240, 18, 24, '#FFB66E', 4) : ''); }
  let cans = '';
  if (kind === 'plum') for (const [x, n] of [[260, 3], [1180, 2], [1930, 4]]) for (let k = 0; k < n; k++) cans += can(x + k * 6, 272 - k * 26, 62, ['#3A1A48', PLUM, '#5A2A5E']) + stroke(`M${x + k * 6 - 58},${246 - k * 26} q58,-16 116,0`, rim, 3, 'opacity=".6"');
  return wrap(ridge(190, 34, 2, 1, back) + stroke(`M-40,${190} `, rim, 1) + mid + cans) + ridge(262, 22, 3, 4, base) + wrap(kind === 'plum' ? stroke('M0,268 C200,200 380,300 620,250 S1000,300 1300,252 S1900,300 2400,268', '#1A0A26', 9) : '');
}

/* ---------- export ---------- */
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage(), conv = await browser.newPage();
const svg = (box, body) => `<style>body{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${box.w}" height="${box.h}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}">${body}</svg>`;
async function render(file, box, body, quality = .86) {
  await page.setViewportSize({ width: box.w, height: box.h });
  await page.setContent(svg(box, body));
  await page.evaluate(() => Promise.all([...document.querySelectorAll('image')].map(i => i.decode().catch(() => {}))));
  const png = await page.screenshot({ omitBackground: true });
  const url = await conv.evaluate(async ([src, q]) => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0); return c.toDataURL('image/webp', q);
  }, ['data:image/png;base64,' + png.toString('base64'), quality]);
  writeFileSync(join(ART, file), Buffer.from(url.split(',')[1], 'base64'));
  return { src: file, ...box };
}
// crop to what is drawn, plus room for glow, inside the scene
async function boxOf(body, W, H, pad = 24) {
  await page.setContent(`<svg width="10" height="10"><g id="t">${body}</g></svg>`);
  const b = await page.evaluate(() => { const b = document.getElementById('t').getBBox(); return [b.x, b.y, b.x + b.width, b.y + b.height]; });
  const x = Math.max(0, Math.floor(b[0] - pad)), y = Math.max(-100, Math.floor(b[1] - pad));
  return { x, y, w: Math.min(W, Math.ceil(b[2] + pad)) - x, h: Math.min(H + 100, Math.ceil(b[3] + pad)) - y };
}

const parts = {
  async room() {
    const out = {};
    for (const [name, R] of Object.entries(ROOM)) {
      const dir = name === 'phone' ? 'phone/room/' : 'room/';
      mkdirSync(join(ART, dir), { recursive: true });
      const built = room(R), full = { x: 0, y: 0, w: R.w, h: R.h }, layers = [];
      for (const [layer, depth] of [['wall', 0], ['back', .4], ['light', .6], ['editor', 1], ['bench', 1], ['arms', 1]]) {
        const box = layer === 'wall' ? full : await boxOf(built[layer], R.w, R.h, layer === 'light' ? 40 : 16);
        layers.push({ ...await render(`${dir}${layer}.webp`, box, built[layer], layer === 'wall' ? .74 : .86), depth });
      }
      const frames = [];
      for (const [i, f] of [...R.frames, [R.held]].entries()) {
        const body = f.length > 1 ? benchFrame(f) : move(R.person.x, R.person.y, R.person.s, held(f[0]));
        frames.push({ ...await render(`${dir}frame-${i + 1}.webp`, await boxOf(body, R.w, R.h, 8), body), clip: f[0], depth: 1 });
      }
      out[name] = { w: R.w, h: R.h, focus: R.focus, layers, frames, lamp: R.lamp, screen: R.screen, textSafe: R.textSafe };
    }
    return { room: out };
  },
  async portrait() {
    const out = {};
    for (const [name, P] of Object.entries(PORTRAIT)) {
      const dir = name === 'phone' ? 'phone/portrait/' : 'portrait/';
      mkdirSync(join(ART, dir), { recursive: true });
      const built = portrait(P), layers = [];
      for (const [layer, depth, clip] of [['night', 0], ['inside', .5], ['frame', .8], ['crew', 1, 'C01'], ['projector', 1, 'C01'], ['beam', 1, 'C01'], ['cases', 1.3]]) {
        const box = layer === 'night' ? { x: 0, y: 0, w: P.w, h: P.h } : await boxOf(built[layer], P.w, P.h, layer === 'beam' || layer === 'projector' ? 60 : 16);
        layers.push({ ...await render(`${dir}${layer}.webp`, box, built[layer], layer === 'night' || layer === 'beam' ? .7 : .86), depth, ...(clip && { clip }) });
      }
      out[name] = { w: P.w, h: P.h, focus: P.focus, layers, frame: P.frame, lamp: P.lens, textSafe: P.textSafe };
    }
    return { portrait: out };
  },
  async card() {
    await render('card-back.webp', { x: 0, y: 0, w: 600, h: 900 }, cardBack(), .9);
    await render('card-front.webp', { x: 0, y: 0, w: 600, h: 900 }, cardFront(), .9);
    return { card: { back: 'card-back.webp', front: 'card-front.webp', w: CARD.w, h: CARD.h, window: CARD.window, panel: CARD.panel } };
  },
  async dusk() {
    // the ending continues out of this sky, so it ends on the colour along the top of the morning sky
    await page.setContent('');
    const end = await page.evaluate(async src => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement('canvas'); c.width = 1; c.height = 1;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, img.width, 2, 0, 0, 1, 1);
      return '#' + [...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');
    }, 'data:image/webp;base64,' + readFileSync(join(ART, 'sky-morning.webp')).toString('base64'));
    const out = {};
    for (const [name, w, h, dir] of [['wide', 1600, 1000, ''], ['phone', 900, 1800, 'phone/']]) {
      out[name] = { w, h, focus: [.5, .5], end, layers: [{ ...await render(dir + 'dusk.webp', { x: 0, y: 0, w, h }, dusk(w, h, end), .72), depth: 0 }] };
    }
    return { dusk: out };
  },
  async wall() { // behind the guess and the cards: flat at every edge, so it can repeat down the page
    const out = {};
    for (const [name, w, h, dir, k] of [['wide', 1600, 900, 'wall/', 1], ['phone', 900, 1600, 'phone/wall/', .55]]) {
      mkdirSync(join(ART, dir), { recursive: true });
      const full = { x: 0, y: 0, w, h }, id = 'pool' + uid++;
      const wall = rect(0, 0, w, h, '#3B1F4A') + `<radialGradient id="${id}"><stop offset="0" stop-color="#69385C"/><stop offset=".3" stop-color="#613459" /><stop offset=".65" stop-color="#48264F"/><stop offset="1" stop-color="#3B1F4A"/></radialGradient><ellipse cx="${w / 2}" cy="${h / 2}" rx="${w * .47}" ry="${h * (name === 'wide' ? .48 : .36)}" fill="url(#${id})"/>`;
      // x and width as fractions; the phone's stay at the very edges
      const at = name === 'wide' ? [[.028, .1, .62], [.082, .2, .42], [.922, .14, .5], [.972, .08, .74]] : [[.012, .14, .5], [.055, .3, .24], [.95, .2, .3], [.99, .1, .6]];
      const strips = blur(11 * k + 1, at.map(([x, y, len], i) => hanging(w * x, h * y, h * len, (i % 2 ? -1 : 1) * 16 * k, 52 * k, .9)).join(''));
      out[name] = { w, h, focus: [.5, .5], layers: [{ ...await render(dir + 'wall.webp', { x: 0, y: 0, w: w / 4, h: h / 4 }, `<g transform="scale(.25)">${wall}</g>`, 1), ...full, depth: 0 }, { ...await render(dir + 'strips.webp', full, strips, .7), depth: .5 }] };
    }
    return { wall: out };
  },
  async joins() {
    const out = {};
    for (const kind of ['plum', 'night', 'firstLight']) {
      const file = `join-${kind}.webp`;
      await render(file, { x: 0, y: 0, w: 2400, h: 300 }, join_(kind), .86);
      out[kind] = { src: file, w: 2400, h: 300, repeatX: true, bottom: { plum: PLUM, night: '#141238', firstLight: '#35245C' }[kind] };
    }
    return { joins: out };
  },
};

const json = join(ART, 'world.json');
const wanted = process.argv.slice(2);
for (const [name, draw] of Object.entries(parts)) {
  if (wanted.length && !wanted.includes(name)) continue;
  const added = await draw();
  writeFileSync(json, JSON.stringify({ ...JSON.parse(readFileSync(json, 'utf8')), ...added }, null, 1));
}
await browser.close();
