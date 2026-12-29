// Karte als Höhenraster: jede Zelle ist 1 x 1 m und hat eine massive Höhe.
// Ohne DOM und ohne Grafik, damit später auch ein Server damit rechnen kann.
export const W = 76, D = 52;
export const NAME = 'Eisbach';
// Höhe je Bauteil: 1 m geht mit einem Sprung, 1,5 m (big, car) nur mit Duckjump. Wie ein Bauteil aussieht, steht nur in view.js.
export const KINDS = {
  house: 5, church: 8, tower: 15, border: 4, stone: 3, tree: 6,
  crate: 1, big: 1.5, logs: 1, sacks: 1, snow: 1, well: 1.2, car: 1.5, van: 2.3, stack: 2,
  s1: .4, s2: .8, s3: 1.2, deck: 1.6,
};
// [x, z, Breite, Tiefe, Bauteil, Variante]
export const rects = [
  [0, 0, W, 1, 'border'], [0, 1, 1, D - 2, 'border'], [W - 1, 1, 1, D - 2, 'border'], [0, D - 1, W, 1, 'border'],
  // Häuser: Nordreihe, Block zwischen Hohlweg und Hauptgasse, Kirche
  [1, 1, 14, 2, 'house', 0], [15, 1, 15, 2, 'house', 2], [30, 1, 3, 9, 'house', 1], [9, 11, 15, 11, 'house', 1], [24, 17, 10, 5, 'house', 3],
  [36, 1, 10, 6, 'church', 0], [46, 1, 4, 5, 'tower', 0], [34, 17, 18, 5, 'house', 0], [51, 1, 11, 6, 'house', 3], [62, 1, 13, 6, 'house', 1], [52, 14, 11, 8, 'house', 2],
  // Mitte und Süden
  [39, 22, 12, 3, 'house', 2], [39, 30, 12, 5, 'house', 1], [56, 30, 8, 5, 'house', 0], [71, 29, 4, 14, 'house', 2], [63, 43, 12, 8, 'house', 3], [38, 48, 25, 3, 'house', 0],
  [9, 29, 12, 12, 'house', 3], [25, 29, 8, 12, 'house', 0], [34, 40, 6, 1, 'stone'], [1, 47, 18, 4, 'house', 1], [19, 47, 19, 4, 'house', 2],
  // Hohlweg
  [11, 9, 3, 1, 'logs'], [17, 3, 4, 2, 'car', 0], [22, 9, 2, 1, 'crate'], [28, 3, 2, 1, 'stack'], [28, 4, 2, 1, 'big'], [24, 13, 2, 1, 'sacks'],
  // Kirchhof (B) und Zugang
  [35, 7, 12, 1, 's1'], [40, 10, 2, 4, 'van', 0], [36, 14, 2, 2, 'crate'], [44, 10, 3, 1, 'logs'], [48, 14, 1, 2, 'big'], [49, 14, 1, 2, 'stack'], [49, 7, 1, 1, 'tree'], [33, 10, 1, 1, 'snow'],
  [57, 8, 5, 2, 'van', 1], [53, 12, 1, 1, 'crate'], [66, 9, 1, 1, 'tree'],
  // Hauptgasse und Brunnen
  [13, 22, 4, 2, 'car', 1], [21, 27, 3, 1, 'logs'], [28, 22, 2, 1, 'crate'], [33, 25, 3, 3, 'well'],
  [44, 25, 5, 2, 'van', 0], [55, 28, 2, 1, 'crate'], [59, 24, 1, 3, 'sacks'],
  // Durchgang, Gasse am Bach
  [33, 35, 2, 2, 'crate'], [37, 31, 2, 1, 'snow'], [21, 34, 2, 1, 'logs'], [10, 45, 4, 2, 'car', 2], [18, 41, 2, 1, 'stack'], [18, 42, 2, 1, 'big'], [27, 45, 2, 2, 'crate'], [33, 43, 1, 2, 'snow'],
  // Marktplatz (A) mit Terrasse
  [50, 39, 3, 3, 'well', 1], [44, 37, 2, 2, 'crate'], [46, 37, 1, 1, 'stack'], [57, 36, 2, 4, 'van', 1], [42, 44, 1, 3, 'sacks'], [61, 36, 2, 1, 'stack'], [61, 37, 2, 1, 'big'],
  [54, 44, 1, 4, 's1'], [55, 44, 1, 4, 's2'], [56, 44, 1, 4, 's3'], [57, 44, 6, 4, 'deck'], [48, 46, 2, 1, 'crate'], [54, 35, 1, 1, 'tree', 1],
  // Startbereiche
  [2, 12, 1, 1, 'tree'], [1, 18, 1, 3, 'logs'], [7, 38, 2, 2, 'crate'], [2, 41, 1, 1, 'tree'], [66, 15, 5, 2, 'van', 0], [73, 27, 1, 1, 'tree'], [64, 21, 1, 2, 'sacks'],
];
// def: Richtung, aus der die Verteidiger kommen
export const SITES = [{ name: 'A', x: 45, z: 36, w: 11, d: 8, def: [66, 38] }, { name: 'B', x: 35, z: 8, w: 13, d: 8, def: [57, 11] }];
export const siteAt = (x, z) => SITES.findIndex(s => x > s.x && x < s.x + s.w && z > s.z && z < s.z + s.d);
export const zoneOf = (x, z) => z < 17 && x > 14 ? 1 : z > 32 && x > 25 ? 0 : x > 38 ? 2 : -1;
export const placeOf = (x, z) => houseAt(x, z)?.name || (siteAt(x, z) === 0 ? 'Marktplatz' : siteAt(x, z) === 1 ? 'Kirchhof' : z < 17 && x < 35 ? 'Hohlweg' : z < 17 && x > 48 ? 'Kirchgasse' : z > 40 && x < 40 ? 'Bachgasse' : z > 28 && x > 32 && x < 40 ? 'Durchgang' : x > 63 ? 'Feuerwehr' : z > 34 && x > 39 ? 'Marktplatz' : x < 9 ? 'Dorfrand' : x > 38 ? 'Lange Gasse' : 'Hauptgasse');
export const SPAWN = [ // 0 = Terroristen, 1 = Antiterror
  { yaw: -Math.PI / 2, p: [[5.5, 25.5], [3.5, 22.5], [3.5, 28.5], [6.5, 20.5], [6.5, 31.5]] },
  { yaw: Math.PI / 2, p: [[69.5, 21.5], [71.5, 18.5], [71.5, 24.5], [67.5, 18.5], [67.5, 25.5]] },
];
export const ROUTES = [ // Angriffswege je Platz, der erste ist der Hauptweg
  [[[11, 25], [27, 25], [36, 30], [37, 38]], [[5, 36], [14, 43], [30, 43], [40, 43]], [[11, 25], [24, 25], [29, 31.5, 2.7], [31.5, 34.5, 2.7], [37, 38]]],
  [[[5, 13], [14, 6], [26, 8], [30, 14]], [[5, 13], [14, 7], [26, 12], [32, 12]], [[11, 25], [41, 28], [60, 28], [66, 12]]],
];
// Posten der Verteidiger: Stelle und Blickpunkt
export const HOLD = [
  [[53.5, 42.5, 40, 38], [59, 46, 41, 42], [60, 40, 42, 38], [54, 32, 41, 28], [47, 45, 39, 42], [44.5, 33.5, 42, 42, 2.7], [48.5, 33.5, 52, 42, 2.7]],
  [[44, 15, 31, 13], [48, 9, 32, 13], [38, 7.5, 31, 14], [34.5, 5, 31, 14], [51, 11, 34, 12], [53.5, 16.5, 40, 12, 2.7]],
  [[62, 27, 42, 27], [53, 27, 40, 28], [37, 36, 34, 24], [53.5, 20.5, 48, 27, 2.7], [40.5, 32.5, 34, 27, 2.7]],
];
export const ROAM = [[5, 6], [20, 7], [27, 12], [38, 12], [47, 12], [55, 11], [69, 11], [11, 25], [25, 25], [31, 24], [42, 28], [54, 26], [70, 25], [7, 43], [22, 37], [25, 43], [36, 33], [42, 41], [53, 37], [61, 41], [67, 33], [60, 46], [47, 32.5, 2.7], [58, 18, 2.7], [29, 35, 2.7], [13, 15, 2.7], [20, 18]];
export const H = new Float32Array(W * D), SOLID = new Uint8Array(W * D);
for (const [x, z, w, d, k] of rects)
  for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) { H[j * W + i] = Math.max(H[j * W + i], KINDS[k]); if (k === 'border') SOLID[j * W + i] = 1; }

// ---- Begehbare Häuser: Erdgeschoss (g) und erster Stock (u) als Grundriss, eine Stelle je Quadratmeter ----
// # Wand, W Fenster ohne Glas, D offene Tür, 1-6 Treppenstufen, . Boden, Leerzeichen offen (über der Treppe)
// Möbel sind fest wie Kisten: C Kiste oder Werkbank, K Kommode, O Ofen, S Schrank, B halbes Bett. Zahl = Höhe in m
export const FURN = { C: 1, K: 1, O: 1, S: 2, B: .5 };
export const UP = 2.7, ROOF = 5;
export const HOUSES = [
  { x: 39, z: 30, w: 12, d: 5, name: 'Haus am Markt',
    g: ['#W########D#', '#.123456..S#', 'W..........W', '#O....C...K#', '##D##WW##W##'],
    u: ['#W##WW##WW##', '#.      ..S#', 'W..........W', '#..BB...K..#', '#WW##WW##WW#'] },
  { x: 52, z: 14, w: 11, d: 8, name: 'Haus an der Kirche',
    g: ['#W#####W#D#', '#.123456..#', 'W.........W', '#........S#', '#....CC...#', '#.........W', '#........K#', '#WW#D##WW##'],
    u: ['#WW#WW#WW##', '#.      ..#', 'W.........W', '#.........W', '#B.......S#', '#B........W', '#...K.....W', '##WW#WW#WW#'] },
  { x: 25, z: 29, w: 8, d: 12, name: 'Haus am Durchgang',
    g: ['##D##WW#', 'W......W', '#1.....#', '#2.....W', '#3.....W', '#4.....D', '#5..C.K#', '#6.....#', '#......W', '#S....O#', 'D......W', '##WW#W##'],
    u: ['#WW##WW#', 'W......W', '# .....W', '# ....S#', '# .....W', '# .....W', '# ....B#', '# ....B#', 'W......W', 'W......W', '#..K...#', '#WW##WW#'] },
  { x: 9, z: 11, w: 15, d: 11, name: 'Haus am Hohlweg',
    g: ['##WW##D###WW###', '#S..K.......OS#', 'W......#......W', 'W......#......W', '#......#......#', 'D.............W', '#......#......#', '#......#.C....#', '#.S....#K.....#', '#.123456......#', '#WW#######D#W##'],
    u: ['#WW##WW##WW#WW#', '#..BB.........#', 'W......#......W', 'W......#......W', '#K...........S#', 'W......#......W', '#......#.....B#', '#......#S....B#', '#.............#', '#.      ......#', '#WW#WW##WW##WW#'] },
];
export const houseAt = (x, z) => HOUSES.find(h => x >= h.x && x < h.x + h.w && z >= h.z && z < h.z + h.d);
// Woraus ist die Stelle? Im Haus: Boden, Decke, Treppe und Kisten aus Holz, der Rest verputzt
export const indoorWood = (x, y, z, flat) => { const h = houseAt(x, z); return h ? flat || /[CKSB1-6]/.test((y < 2.6 ? h.g : h.u)[Math.floor(z) - h.z][Math.floor(x) - h.x]) : null; };
const inside = (x, z) => x >= 0 && z >= 0 && x < W && z < D;
// Massive Abschnitte [unten, oben] je Zelle, nur dort, wo es mehrere Ebenen gibt. Überall sonst genügt H.
export const SPAN = Array(W * D).fill(null), FLOOR2 = new Uint8Array(W * D);
for (const h of HOUSES) for (let j = 0; j < h.d; j++) for (let i = 0; i < h.w; i++) {
  const g = h.g[j][i], u = h.u[j][i], c = (h.z + j) * W + h.x + i, L = [];
  if (g === '#') L.push([0, 2.55]); if (g === 'W') L.push([0, 1], [2.35, 2.55]); if (g === 'D') L.push([2.3, 2.55]); if (FURN[g]) L.push([0, FURN[g]]); if (g > '0' && g < '7') L.push([0, +g * .4]);
  if (u !== ' ') L.push([2.55, UP]); if (u === '#') L.push([UP, ROOF]); if (FURN[u]) L.push([UP, UP + FURN[u]]); if (u === 'W') L.push([UP, 3.5], [4.95, ROOF]); L.push([ROOF, 5.25]);
  const S = []; for (const [a, b] of L) S.length && S.at(-1)[1] >= a ? S.at(-1)[1] = b : S.push([a, b]);
  SPAN[c] = S; H[c] = 5.25; FLOOR2[c] = u === '.' ? 1 : 0;
}

// Was steht dort? Für Klang und Splitter bei Einschlägen
const KIND = Array(W * D); for (const [x, z, w, d, k] of rects) for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) KIND[j * W + i] = k;
export const kindAt = (x, z) => KIND[Math.floor(z) * W + Math.floor(x)] || '';
// Oberkante unter der Höhe y. Ohne y zählt das Bauteil im Ganzen, also samt Dach.
export const heightAt = (x, z, y = Infinity) => {
  const i = Math.floor(x), j = Math.floor(z); if (!inside(i, j)) return 99;
  const S = y < 9 && SPAN[j * W + i]; if (!S) return H[j * W + i];
  let h = 0; for (const s of S) if (s[0] <= y + .05) h = s[1]; return h;
};
// Unterkante der nächsten Decke über y
export const ceilAt = (x, z, y) => { const i = Math.floor(x), j = Math.floor(z), S = inside(i, j) && SPAN[j * W + i]; if (S) for (const s of S) if (s[0] >= y) return s[0]; return Infinity; };
// Höchster Punkt unter einer quadratischen Standfläche. Was über dem Kopf (y + tall) beginnt, zählt nicht.
export function footHeight(x, z, r, y = 0, tall = 1.8) {
  let h = 0;
  for (let j = Math.floor(z - r); j <= Math.floor(z + r); j++)
    for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++) {
      if (!inside(i, j) || SOLID[j * W + i]) return 99;
      const S = SPAN[j * W + i]; if (!S) h = Math.max(h, H[j * W + i]); else for (const s of S) if (s[0] < y + tall - 1e-3) h = Math.max(h, s[1]);
    }
  return h;
}
export function headRoom(x, z, r, y) { let c = Infinity; for (const u of [-r, r]) for (const v of [-r, r]) c = Math.min(c, ceilAt(x + u, z + v, y)); return c; }
// Strahl gegen die Karte. Liefert Entfernung und Flächennormale oder null.
export function rayMap(o, d, max) {
  let i = Math.floor(o.x), j = Math.floor(o.z), t = 0, n = [0, 1, 0];
  const sx = Math.sign(d.x), sz = Math.sign(d.z);
  const dx = sx ? Math.abs(1 / d.x) : Infinity, dz = sz ? Math.abs(1 / d.z) : Infinity;
  let tx = sx ? ((sx > 0 ? i + 1 : i) - o.x) / d.x : Infinity;
  let tz = sz ? ((sz > 0 ? j + 1 : j) - o.z) / d.z : Infinity;
  while (t <= max) {
    if (i < 0 || j < 0 || i >= W || j >= D) return null;
    const out = Math.min(tx, tz), S = SPAN[j * W + i], y = o.y + d.y * t;
    if (!S) {
      const h = H[j * W + i];
      if (y < h) return { t, n };
      if (d.y < 0) { const th = (h - o.y) / d.y; if (th <= out && th <= max) return { t: th, n: [0, 1, 0] }; }
    } else {
      let low = 0, top = Infinity; // freier Raum, in dem sich der Strahl gerade befindet
      for (const s of S) { if (y > s[0] && y < s[1]) return { t, n }; if (s[1] <= y) low = s[1]; else if (s[0] >= y && top === Infinity) top = s[0]; }
      if (d.y < 0) { const th = (low - o.y) / d.y; if (th <= out && th <= max) return { t: th, n: [0, 1, 0] }; }
      if (d.y > 0 && top < Infinity) { const th = (top - o.y) / d.y; if (th <= out && th <= max) return { t: th, n: [0, -1, 0] }; }
    }
    t = out;
    if (tx < tz) { i += sx; tx += dx; n = [-sx, 0, 0]; } else { j += sz; tz += dz; n = [0, 0, -sz]; }
  }
  return null;
}
export function sees(a, b) {
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, l = Math.hypot(d.x, d.y, d.z) || 1;
  d.x /= l; d.y /= l; d.z /= l;
  return !rayMap(a, d, l);
}

// ---- Wegsuche ----
// Ein Knoten ist eine Zelle auf einer Ebene: 0 = unten (auch Stufen), 1 = erster Stock.
const N = W * D, MAXH = 1.61, HEAD = 1.8;
const level = (c, l) => { if (l) return FLOOR2[c] ? UP : -1; const S = SPAN[c]; if (!S) return H[c] <= MAXH ? H[c] : -1; const h = S[0][0] ? 0 : S[0][1]; return h < 2.5 ? h : -1; };
const LV = new Float64Array(2 * N).fill(-1), CE = new Float64Array(2 * N).fill(99);
for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) for (const l of [0, 1]) { const c = j * W + i, h = level(c, l), t = c + l * N; if (h < 0) continue; CE[t] = Math.min(99, ceilAt(i + .5, j + .5, h)); if (CE[t] >= h + HEAD) LV[t] = h; }
// Kisten sind zu hoch für Bots: nur was über Stufen erreichbar ist, zählt als Boden. Tiefer als 1,7 m springen sie nicht.
const pass = (a, b) => { const u = LV[b] - LV[a], h = Math.max(LV[a], LV[b]) + HEAD; return u <= .45 && u >= -1.7 && CE[a] >= h && CE[b] >= h; };
export const nav = new Uint8Array(2 * N);
{
  const q = [25 * W + 5]; nav[q[0]] = 1;
  while (q.length) {
    const c = q.pop(), b = c % N;
    for (const o of [1, -1, W, -W]) for (const n of [b + o, b + o + N]) if (LV[n] >= 0 && !nav[n] && pass(c, n)) { nav[n] = 1; q.push(n); }
  }
}
// Kommt man zu Fuß nah genug heran, um dort etwas aufzuheben?
export const reachable = (x, z, y) => { const c = nearestNav(x, z, y); if (c < 0) return false; const p = navPos(c); return Math.hypot(p.x - x, p.z - z) < 1.25 && Math.abs(p.y - y) < 1.6; };
export function nearestNav(x, z, y) { // ohne y: das Erdgeschoss oder was dort steht
  let best = -1, bd = 1e9;
  const ci = Math.floor(x), cj = Math.floor(z), here = l => { const c = cj * W + ci + l * N; return nav[c] && (y == null || Math.abs(LV[c] - y) < 1.3); };
  if (inside(ci, cj)) for (const l of [0, 1]) if (here(l)) return cj * W + ci + l * N;
  for (let j = Math.max(1, cj - 6); j <= Math.min(D - 2, cj + 6); j++) for (let i = Math.max(1, ci - 6); i <= Math.min(W - 2, ci + 6); i++) for (const l of [0, 1]) {
    const c = j * W + i + l * N; if (nav[c]) { const e = (i + .5 - x) ** 2 + (j + .5 - z) ** 2 + (y == null ? l && 9 : 4 * (LV[c] - y) ** 2); if (e < bd) { bd = e; best = c; } } }
  return best;
}
export const navPos = c => ({ x: c % N % W + .5, y: LV[c], z: (c % N / W | 0) + .5 });
const g = new Float32Array(2 * N), from = new Int32Array(2 * N), shut = new Uint8Array(2 * N);
export function findPath(ax, az, bx, bz, ay, by) {
  const s = nearestNav(ax, az, ay), e = nearestNav(bx, bz, by);
  if (s < 0 || e < 0) return [];
  g.fill(1e9); shut.fill(0); g[s] = 0; from[s] = -1;
  const E = navPos(e), ei = E.x - .5, ej = E.z - .5, heap = [[0, s]];
  const push = v => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => {
    const r = heap[0], l = heap.pop(); if (heap.length) {
      heap[0] = l; let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; }
    } return r;
  };
  while (heap.length) {
    const c = pop()[1]; if (shut[c]) continue; if (c === e) break; shut[c] = 1;
    const b = c % N, L = c - b, i = b % W, j = (b / W) | 0;
    for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) {
      if (!x && !z) continue; const o = b + z * W + x;
      for (const l of [0, N]) {
        const n = o + l; if (!nav[n] || !pass(c, n)) continue;
        if (x && z) { const p = b + x + L, q = b + z * W + L; if (l !== L || !nav[p] || !nav[q] || LV[p] !== LV[c] || LV[q] !== LV[c] || LV[n] !== LV[c]) continue; }
        const k = g[c] + (x && z ? 1.414 : 1);
        if (k < g[n]) { g[n] = k; from[n] = c; push([k + Math.hypot(i + x - ei, j + z - ej), n]); }
      }
    }
  }
  if (g[e] > 1e8) return [];
  const cells = []; for (let c = e; c >= 0; c = from[c]) cells.push(c); cells.reverse();
  // Weg glätten: Punkte weglassen, solange die gerade Linie frei und eben ist
  const P = cells.map(c => { const p = navPos(c); return { x: p.x, z: p.z, h: p.y }; }), out = []; let k = 0;
  while (k < P.length - 1) {
    let m = k + 1;
    while (m + 1 < P.length && clear(P[k], P[m + 1])) m++;
    out.push(P[m]); k = m;
  }
  return out;
}
function clear(a, b) {
  const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l * 4); if (a.h !== b.h) return false;
  for (let q = 0; q <= n; q++) {
    const x = a.x + (b.x - a.x) * q / n, z = a.z + (b.z - a.z) * q / n;
    for (const [u, v] of [[.42, .42], [-.42, .42], [.42, -.42], [-.42, -.42]]) if (heightAt(x + u, z + v, a.h) !== a.h || ceilAt(x + u, z + v, a.h) < a.h + HEAD) return false;
  }
  return true;
}
