// Zeichnet die begehbaren Häuser aus map.js: Wände mit offenen Türen und Fenstern, Böden, Treppe, Balken, Lampen.
import * as THREE from './three.js';
import { W, SPAN, UP, ROOF, FURN, heightAt } from './map.js';
import { furniture, inside, rug, wall as deco } from './deko.js';
import { LOW, R } from './mat.js';

// Was von den Abschnitten S übrig bleibt, wenn man N davorstellt
const minus = (S, N) => { let L = S.map(s => [...s]); for (const [a, b] of N) L = L.flatMap(([p, q]) => b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]].filter(([u, v]) => v - u > .001)); return L; };
const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];

export function walkIn(h, { on, crate, pillow, drift, roof, frameOf, wood, plaster, shutter }) {
  const at = (l, i, j) => i < 0 || j < 0 || i >= h.w || j >= h.d ? '' : h[l][j][i], T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  const spans = (i, j) => at('g', i, j) ? SPAN[(h.z + j) * W + h.x + i].filter(s => !(FURN[at('g', i, j)] && s[0] === 0)).map(s => FURN[at('u', i, j)] && s[0] < UP && s[1] > UP ? [s[0], UP] : s) : (y => y > .1 ? [[0, y]] : [])(heightAt(h.x + i + .5, h.z + j + .5));
  const inner = [1.3, 1.14, .94], dim = (c, k) => c.map(v => v * k);

  // ---- Wände: jede Zellseite, die an Luft grenzt; gleiche Stücke nebeneinander werden zusammengefasst ----
  for (const [dx, dz] of DIRS) {
    const along = dz ? 1 : 0, rows = along ? h.d : h.w, cols = along ? h.w : h.d;
    for (let r = 0; r < rows; r++) {
      let run = null; const flush = e => {
        if (!run) return; const { s, L, kind } = run; run = null;
        for (const [y0, y1] of L) {
          // Linke und rechte Ecke, von vorn gesehen
          const P = q => along ? [h.x + q, h.z + r + (dz > 0 ? 1 : 0)] : [h.x + r + (dx > 0 ? 1 : 0), h.z + q], flip = along ? dz < 0 : dx > 0, A = P(flip ? e : s), B = P(flip ? s : e), u = q => (along ? q[0] : q[1]) * (flip ? -1 : 1);
          const cuts = [y0, y1, UP, .5, 2.2, ROOF - .5].filter(v => v >= y0 && v <= y1).sort((a, b) => a - b).filter((v, i, q) => !i || v > q[i - 1] + .01);
          const k = kind === 'step' ? ['floor', [.95, .82, .7], 1.6] : kind === 'in' ? ['inner', inner, 2.6] : kind === 'reveal' ? ['inner', dim(inner, 1.15), 2.6] : ['plaster', plaster, 3.2];
          // Innen dunkler zum Boden, zur Decke und in den Ecken
          const sh = y => kind === 'out' ? (y < .1 ? .62 : y > ROOF ? .7 : 1) : kind === 'reveal' ? .95 : kind === 'step' ? .8 : (d => .5 + .3 * Math.min(1, d / .7))(y < 2.6 ? Math.min(y, 2.55 - y) : Math.min(y - UP, ROOF - y));
          for (let i = 0; i < cuts.length - 1; i++) { const a = cuts[i], b = cuts[i + 1], uv = (q, y) => [u(q) / k[2], y / k[2]]; on(k[0]).quad([A[0], a, A[1]], [B[0], a, B[1]], [B[0], b, B[1]], [A[0], b, A[1]], [dx, 0, dz], [uv(A, a), uv(B, a), uv(B, b), uv(A, b)], dim(k[1], sh(b)), dim(k[1], sh(a))); }
        }
      };
      for (let c = 0; c < cols; c++) {
        const i = along ? c : r, j = along ? r : c, g = at('g', i, j), n = at('g', i + dx, j + dz), L = minus(spans(i, j), spans(i + dx, j + dz)), hole = q => q === 'W' || q === 'D';
        const kind = !n ? 'out' : g > '0' && g < '7' && L[0]?.[0] === 0 ? 'step' : hole(g) || hole(n) || at('u', i, j) === 'W' || at('u', i + dx, j + dz) === 'W' ? (i % (h.w - 1) && j % (h.d - 1) ? 'in' : (i + dx) % (h.w - 1) && (j + dz) % (h.d - 1) ? 'in' : 'reveal') : 'in';
        const key = kind + JSON.stringify(L); if (run && run.key !== key) flush(c); if (L.length && !run) run = { s: c, L, kind, key };
      }
      flush(cols);
    }
  }
  // ---- Böden, Decken, Stufen ----
  const flat = (test, y, up, k, col) => { for (let j = 0; j < h.d; j++) for (let i = 0; i < h.w; i++) { if (!test(i, j)) continue; let e = i; while (e + 1 < h.w && test(e + 1, j)) e++; const a = h.x + i, b = h.x + e + 1, c = h.z + j, d = c + 1, U = (x, z) => [x / 1.7, -z / 1.7]; if (up) on(k).quad([a, y, d], [b, y, d], [b, y, c], [a, y, c], [0, 1, 0], [U(a, d), U(b, d), U(b, c), U(a, c)], col); else on(k).quad([a, y, c], [b, y, c], [b, y, d], [a, y, d], [0, -1, 0], [U(a, c), U(b, c), U(b, d), U(a, d)], col); i = e; } };
  const g = (i, j) => at('g', i, j), u = (i, j) => at('u', i, j), edge = (i, j) => !i || !j || i === h.w - 1 || j === h.d - 1;
  flat((i, j) => (g(i, j) === '.' || g(i, j) === 'D' || FURN[g(i, j)]), .014, true, 'floor', [.78, .72, .66]);
  flat((i, j) => (g(i, j) === '.' || FURN[g(i, j)]) && u(i, j) !== ' ', 2.55, false, 'floor', [.42, .37, .32]);
  flat((i, j) => u(i, j) === '.' || FURN[u(i, j)], UP, true, 'floor', [.92, .82, .72]);
  flat((i, j) => !'#W'.includes(u(i, j)), ROOF, false, 'floor', [.45, .4, .35]);
  for (const [t, l, y, up] of [['W', 'g', 1, 1], ['W', 'g', 2.35, 0], ['D', 'g', 2.3, 0], ['W', 'u', 3.5, 1], ['W', 'u', 4.95, 0]]) flat((i, j) => at(l, i, j) === t, y, !!up, 'inner', dim(inner, up ? 1 : .6));
  for (let j = 0; j < h.d; j++) for (let i = 0; i < h.w; i++) {
    const c = g(i, j), y = +c * .4, x = h.x + i, z = h.z + j;
    if (c > '0' && c < '7') { const X = [g(i + 1, j), g(i - 1, j)].some(q => q > '0' && q < '7'); on('floor').box(null, x + .5, y - .03, z + .5, X ? 1.05 : 1.02, .06, X ? 1.02 : 1.05, [1.1, .95, .8], 1.6); }
  }
  // ---- Möbel: Rücken zur nächsten Wand ----
  for (const [l, y] of [['g', 0], ['u', UP]]) for (let j = 0; j < h.d; j++) for (let i = 0; i < h.w; i++) {
    const c = at(l, i, j), n = (h.x + i) * 7 + (h.z + j) * 3 + (y ? 1 : 0); if (!FURN[c]) continue; const solid = (a, b) => '#W'.includes(at(l, i + a, j + b)) && at(l, i + a, j + b); let ry = 0; for (const [a, b, r] of [[1, 0, -Math.PI / 2], [-1, 0, Math.PI / 2], [0, 1, Math.PI], [0, -1, 0]]) if (solid(a, b)) ry = r;
    const m = T(h.x + i + .5, y, h.z + j + .5);
    if (c === 'B') { if (at(l, i - 1, j) === 'B' || at(l, i, j - 1) === 'B') continue; const e = at(l, i + 1, j) === 'B'; furniture(on, 'B', T(h.x + i + (e ? 1 : .5), y, h.z + j + (e ? .5 : 1)).multiply(new THREE.Matrix4().makeRotationY(e ? 0 : -Math.PI / 2)), n); }
    else if (c === 'C' && n % 2) crate(m, 1, [1.25, 1.02, .78], true); else furniture(on, c === 'C' ? 'T' : c, m.multiply(new THREE.Matrix4().makeRotationY(ry)), n);
  }
  // ---- Innenwände: Sockelleiste, halbhohe Täfelung, Bilder, Regale, Haken, Vorhänge ----
  let q0 = h.x + h.z; for (const [l, y] of [['g', 0], ['u', UP]]) for (const [dx, dz] of DIRS) {
    const along = dz ? 1 : 0; for (let r = 0; r < (along ? h.d : h.w); r++) for (let k = 0; k < (along ? h.w : h.d); k++) {
      const cell = q => along ? at(l, q, r) : at(l, r, q), front = q => along ? at(l, q, r + dz) : at(l, r + dx, q), room = c => c && c !== '#' && c !== 'W' && c !== 'D', c0 = cell(k), f0 = front(k); if (!(c0 === '#' || c0 === 'W') || !room(f0) || cell(k - 1) === c0 && room(front(k - 1)) && k) continue;
      let e = k; while (cell(e + 1) === c0 && room(front(e + 1))) e++; const n = e - k + 1, pos = along ? h.z + r + (dz > 0 ? 1 : 0) : h.x + r + (dx > 0 ? 1 : 0), fw = dz > 0 || dx < 0, P = v => along ? [h.x + v, pos] : [pos, h.z + v], F = frameOf(P(fw ? k : e + 1), P(fw ? e + 1 : k), n, [dx, 0, dz]).multiply(T(0, y, 0)), fr = Array.from({ length: n }, (_, v) => front(fw ? k + v : e - v)), stairs = fr.some(v => v > '0' && v < '7' || v === ' ');
      if (c0 === 'W') { if (y || q0++ % 2) inside.curtain(on, F, n / 2, n, .9, 1.35, ['#6a4038', '#5a6450', '#4c5866', '#93866a'][(q0 + h.z) % 4]); on('floor').box(F, n / 2, .47, .012, n, .94, .024, [.86, .66, .5], 1.4).box(F, n / 2, .06, .03, n, .12, .035, [.6, .45, .35], 1); on('floor').box(F, n / 2, y ? .79 : .985, .03, n, .04, .16, [1.1, .86, .66], 1); continue; }
      if (stairs) continue; on('floor').box(F, n / 2, .47, .012, n, .94, .024, [.86, .66, .5], 1.4); on('beam').box(F, n / 2, .96, .025, n, .05, .05, wood, .8); on('floor').box(F, n / 2, .06, .03, n, .12, .035, [.6, .45, .35], 1); if (!LOW) for (let v = .5; v < n; v += .5) on('floor').box(F, v, .54, .026, .05, .8, .014, [.72, .54, .41], 1);
      for (let v = 0; v < n; v++) { if (fr[v] !== '.') { if ('KB'.includes(fr[v])) inside.picture(on, F, v + .5, 1.65, q0++); continue; } if ((q0++ + v) % 2) continue; const w = q0 % 5; if (w === 0) inside.shelf(on, F, v + .5, 1.55); else if (w === 1 && !y) inside.hooks(on, F, v + .5); else if (w === 2) inside.clock(on, F, v + .5, 1.9); else inside.picture(on, F, v + .5, 1.65, q0); }
    }
  }
  // ---- Teppiche: größte freie Fläche je Stockwerk ----
  for (const [l, y] of [['g', .014], ['u', UP]]) { let best = [0]; for (let j = 1; j < h.d - 1; j++) for (let i = 1; i < h.w - 1; i++) for (const [w, d] of [[4, 3], [3, 4], [3, 2], [2, 3]]) { let ok = true; for (let b = 0; b < d && ok; b++) for (let a = 0; a < w; a++) if (at(l, i + a, j + b) !== '.') { ok = false; break; } const mid = Math.abs(i + w / 2 - h.w / 2) + Math.abs(j + d / 2 - h.d / 2), s = w * d - mid * .3; if (ok && s > best[0]) best = [s, i + w / 2, j + d / 2, w - .7, d - .5]; } if (best[0]) rug(on, h.x + best[1], y, h.z + best[2], best[3], best[4], h.x + (y > 1 ? 1 : 0)); }
  // ---- Treppe: Geländer mit Stäben an der offenen Seite ----
  { const S = []; for (let j = 0; j < h.d; j++) for (let i = 0; i < h.w; i++) { const c = g(i, j); if (c > '0' && c < '7') S.push([+c, i, j]); } S.sort((a, b) => a[0] - b[0]); if (S.length > 1) { const ax = S[1][1] !== S[0][1], [, i, j] = S[0], o = [1, -1].find(v => !'#W'.includes(ax ? g(i, j + v) : g(i + v, j))) || 1, at3 = (n, off) => ax ? [h.x + S[n][1] + .5 + off * (S[1][1] - i), h.z + j + .5 + o * .47] : [h.x + i + .5 + o * .47, h.z + S[n][2] + .5 + off * (S[1][2] - j)];
    for (let n = 0; n < S.length; n++) for (const off of [-.25, .25]) { const [x, z] = at3(n, off), y = S[n][0] * .4, t = y + .92 + off * .4, H = Math.min(t, 9) - y; on('beam').box(null, x, y + H / 2, z, .035, H, .035, wood, .8); }
    const A = at3(0, -.5), B = at3(S.length - 1, .5), y0 = .4 + .92 - .2, y1 = S.length * .4 + .92 + .2, L = Math.hypot(B[0] - A[0], B[1] - A[1], y1 - y0), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(B[0] - A[0], y1 - y0, B[1] - A[1]).normalize()); on('beam').box(new THREE.Matrix4().makeRotationFromQuaternion(q).setPosition((A[0] + B[0]) / 2, (y0 + y1) / 2, (A[1] + B[1]) / 2), 0, 0, 0, L, .06, .07, wood, .8); on('beam').box(null, A[0], .6, A[1], .1, 1.2, .1, wood, .8); } }
  // Deckenbalken quer zum Raum, unten und oben
  const X = h.w >= h.d; for (let q = 2.5; q < (X ? h.w : h.d) - 1.5; q += 1.5) for (const y of [2.47, ROOF - .1]) { const len = (X ? h.d : h.w) - 2; if (y < 3 && Array.from({ length: len }, (_, k) => X ? u(Math.floor(q), k + 1) : u(k + 1, Math.floor(q))).includes(' ')) continue; if (X) on('beam').box(null, h.x + q, y, h.z + h.d / 2, .15, .17, len, wood, .8); else on('beam').box(null, h.x + h.w / 2, y, h.z + q, len, .17, .15, wood, .8); }

  // ---- Außen: Sockel, Fachwerk, Rahmen, Fensterläden, Türblätter ----
  const S = [[[h.x, h.z + h.d], [h.x + h.w, h.z + h.d], h.w, [0, 0, 1], k => [k, h.d - 1]], [[h.x + h.w, h.z + h.d], [h.x + h.w, h.z], h.d, [1, 0, 0], k => [h.w - 1, h.d - 1 - k]], [[h.x + h.w, h.z], [h.x, h.z], h.w, [0, 0, -1], k => [h.w - 1 - k, 0]], [[h.x, h.z], [h.x, h.z + h.d], h.d, [-1, 0, 0], k => [0, k]]];
  for (const [a, b, l, n, cell] of S) {
    const F = frameOf(a, b, l, n), doors = [], cl = Array.from({ length: l }, (_, k) => cell(k)), free = cl.map(([i, j]) => heightAt(h.x + i + n[0] + .5, h.z + j + n[2] + .5) < 4), low = cl.map(([i, j]) => heightAt(h.x + i + n[0] + .5, h.z + j + n[2] + .5) < .5);
    const beam = (x, y, w, t, d = .06) => on('wood').bar(F, x, y, d / 2, w, t, d, wood, .8), runs = (f, act) => { for (let k = 0; k < l; k++) if (f(k)) { let e = k; while (e + 1 < l && f(e + 1)) e++; act(k, e + 1); k = e; } };
    const G = k => g(...cl[k]), U = k => u(...cl[k]);
    runs(k => free[k] && G(k) !== 'D', (s, e) => { on('stone').box(F, (s + e) / 2, .36, .025, e - s, .72, .05, [.66, .64, .62], 2.2); beam((s + e) / 2, .81, e - s, .17, .08); });
    runs(k => free[k], (s, e) => { beam((s + e) / 2, 2.75, e - s, .24, .08); beam((s + e) / 2, ROOF + .1, e - s, .22, .07); });
    for (let k = 0; k <= l; k++) { const L = k > 0 && free[k - 1], Q = k < l && free[k]; if (!L && !Q) continue; const hole = (f, t) => (k > 0 && f(k - 1) === t) !== (k < l && f(k) === t), x = Math.max(.1, Math.min(l - .1, k)); if (!k || k === l || hole(G, 'W') || hole(G, 'D')) beam(x, 1.6, .17, 2.1); if (!k || k === l || hole(U, 'W')) beam(x, 3.95, .17, 2.2); }
    for (const f of [G, U]) { let last = 0; for (let k = 1; k < l; k++) { if (f(k) !== '#' || f(k - 1) !== '#') { last = k; continue; } if (k - last > 1 && k < l - 1 && f(k + 1) === '#' && free[k] && free[k - 1]) { beam(k, f === G ? 1.6 : 3.95, .17, 2.2); last = k; } } } // lange Wände unterteilen
    for (const [f, y0, y1] of [[G, 1, 2.35], [U, 3.5, 4.95]]) runs(k => free[k] && f(k) === 'W', (s, e) => {
      const w = e - s, m = (s + e) / 2, c = '#cfc7b8', yh = y1 - y0; for (const z of [-.06]) { on('beam').box(F, m, y0 + .035, z, w, .07, .12, c, .5).box(F, m, y1 - .035, z, w, .07, .12, c, .5); for (const x of [s + .035, e - .035]) on('beam').box(F, x, (y0 + y1) / 2, z, .07, yh, .12, c, .5); }
      on('beam').box(F, m, y0 - .03, .1, w + .16, .06, .22, '#6b5c4c', .5); pillow(m, .12, w + .1, .19, y0, .05, F);
      // Offene Läden, an die Wand geklappt
      for (const [x, t] of [[s - .3, s - 1], [e + .3, e]]) if (x > .3 && x < l - .3 && f(t) === '#' && (t < 1 || t >= l - 1 || true)) { on('planks').box(F, x, (y0 + y1) / 2, .085, .5, yh, .04, shutter, 1.1); for (const q of [.18, .82]) on('planks').box(F, x, y0 + yh * q, .115, .48, .09, .03, shutter, 1.1); }
    });
    runs(k => free[k] && G(k) === 'D', (s, e) => {
      const m = (s + e) / 2; doors.push(m); for (const x of [s + .04, e - .04]) on('beam').box(F, x, 1.15, -.07, .08, 2.3, .14, wood, .7); on('beam').box(F, m, 2.26, -.07, e - s, .08, .14, wood, .7); on('stone').box(F, m, .0, .05, e - s + .2, .05, .4, [.8, .78, .75], 2.2);
      on('planks').box(F, s + .115, 1.12, -.52, .05, 2.2, .86, shutter, 1.2); for (const y of [.4, 1.85]) on('iron').box(F, s + .15, y, -.5, .02, .06, .8, '#25262a'); on('iron').box(F, s + .16, 1.1, -.86, .05, .16, .04, '#8b8478'); // Türblatt steht offen
    });
    runs(k => low[k], (s, e) => { if (e - s > 2 && !doors.some(d => d > s - .5 && d < e + .5)) deco.pipe(on, F, (s + e) / 2 > l / 2 ? l - .3 : .3, .25, ROOF - .05); if (e - s > 1) { const P = q => [a[0] + (b[0] - a[0]) * q / l, a[1] + (b[1] - a[1]) * q / l]; drift(P(s), P(e), e - s, n, doors.map(d => d - s)); } });
  }
  roof(h.x, h.z, h.w, h.d, ROOF + .25);
  // ---- Licht: eine Lampe je Raum und Stockwerk ----
  const lamps = []; for (const y of [2.55, ROOF]) for (const f of h.w * h.d > 100 ? [.27, .73] : [.5]) {
    const x = h.x + (X ? h.w * f : h.w * .58), z = h.z + (X ? h.d * .55 : h.d * f), m = T(x, y, z); on('iron').cyl(m, 0, -.09, 0, .008, .008, .18, '#1c1e22', 4).cyl(m, 0, -.22, 0, .05, .17, .12, '#2c3a34', 14); on('bulb').cyl(m, 0, -.285, 0, .07, .045, .05, '#ffd9a0', 10); lamps.push([x, y - .3, z]);
  }
  return lamps;
}
