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
export const placeOf = (x, z) => siteAt(x, z) === 0 ? 'Marktplatz' : siteAt(x, z) === 1 ? 'Kirchhof' : z < 17 && x < 35 ? 'Hohlweg' : z < 17 && x > 48 ? 'Kirchgasse' : z > 40 && x < 40 ? 'Bachgasse' : z > 28 && x > 32 && x < 40 ? 'Durchgang' : x > 63 ? 'Feuerwehr' : z > 34 && x > 39 ? 'Marktplatz' : x < 9 ? 'Dorfrand' : x > 38 ? 'Lange Gasse' : 'Hauptgasse';
export const SPAWN = [ // 0 = Terroristen, 1 = Antiterror
  { yaw: -Math.PI / 2, p: [[5.5, 25.5], [3.5, 22.5], [3.5, 28.5], [6.5, 20.5], [6.5, 31.5]] },
  { yaw: Math.PI / 2, p: [[69.5, 21.5], [71.5, 18.5], [71.5, 24.5], [67.5, 18.5], [67.5, 25.5]] },
];
export const ROUTES = [ // Angriffswege je Platz, der erste ist der Hauptweg
  [[[11, 25], [27, 25], [36, 30], [37, 38]], [[5, 36], [14, 43], [30, 43], [40, 43]], [[11, 25], [31, 23], [41, 28], [53, 29]]],
  [[[5, 13], [14, 6], [26, 8], [30, 14]], [[5, 13], [14, 7], [26, 12], [32, 12]], [[11, 25], [41, 28], [60, 28], [66, 12]]],
];
// Posten der Verteidiger: Stelle und Blickpunkt
export const HOLD = [
  [[53.5, 42.5, 40, 38], [59, 46, 41, 42], [60, 40, 42, 38], [54, 32, 41, 28], [47, 45, 39, 42]],
  [[44, 15, 31, 13], [48, 9, 32, 13], [38, 7.5, 31, 14], [34.5, 5, 31, 14], [51, 11, 34, 12]],
  [[62, 27, 42, 27], [53, 27, 40, 28], [37, 36, 34, 24]],
];
export const ROAM = [[5, 6], [20, 7], [27, 12], [38, 12], [47, 12], [55, 11], [69, 11], [11, 25], [25, 25], [31, 24], [42, 28], [54, 26], [70, 25], [7, 43], [22, 37], [25, 43], [36, 33], [42, 41], [53, 37], [61, 41], [67, 33], [60, 46]];
export const H = new Float32Array(W * D), SOLID = new Uint8Array(W * D);
for (const [x, z, w, d, k] of rects)
  for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) { H[j * W + i] = Math.max(H[j * W + i], KINDS[k]); if (k === 'border') SOLID[j * W + i] = 1; }

// Was steht dort? Für Klang und Splitter bei Einschlägen
const KIND = Array(W * D); for (const [x, z, w, d, k] of rects) for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) KIND[j * W + i] = k;
export const kindAt = (x, z) => KIND[Math.floor(z) * W + Math.floor(x)] || '';
export const heightAt = (x, z) => {
  const i = Math.floor(x), j = Math.floor(z);
  return i < 0 || j < 0 || i >= W || j >= D ? 99 : H[j * W + i];
};
// Höchster Punkt unter einer quadratischen Standfläche
export function footHeight(x, z, r) {
  let h = 0;
  for (let j = Math.floor(z - r); j <= Math.floor(z + r); j++)
    for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++)
      h = Math.max(h, i < 0 || j < 0 || i >= W || j >= D || SOLID[j * W + i] ? 99 : H[j * W + i]);
  return h;
}
// Strahl gegen die Karte. Liefert Entfernung und Flächennormale oder null.
export function rayMap(o, d, max) {
  let i = Math.floor(o.x), j = Math.floor(o.z), t = 0, n = [0, 1, 0];
  const sx = Math.sign(d.x), sz = Math.sign(d.z);
  const dx = sx ? Math.abs(1 / d.x) : Infinity, dz = sz ? Math.abs(1 / d.z) : Infinity;
  let tx = sx ? ((sx > 0 ? i + 1 : i) - o.x) / d.x : Infinity;
  let tz = sz ? ((sz > 0 ? j + 1 : j) - o.z) / d.z : Infinity;
  while (t <= max) {
    if (i < 0 || j < 0 || i >= W || j >= D) return null;
    const h = H[j * W + i], out = Math.min(tx, tz);
    if (o.y + d.y * t < h) return { t, n };
    if (d.y < 0) { const th = (h - o.y) / d.y; if (th <= out && th <= max) return { t: th, n: [0, 1, 0] }; }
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
const MAXH = 1.61;
const ok = (i, j) => i > 0 && j > 0 && i < W - 1 && j < D - 1 && H[j * W + i] <= MAXH;
const pass = (a, b) => H[b] - H[a] <= .45;
// Kisten sind zu hoch für Bots: nur was über Stufen erreichbar ist, zählt als Boden.
export const nav = new Uint8Array(W * D);
{
  const q = [25 * W + 5]; nav[q[0]] = 1;
  while (q.length) {
    const c = q.pop(), i = c % W, j = (c / W) | 0;
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = (j + z) * W + i + x;
      if (ok(i + x, j + z) && !nav[n] && pass(c, n)) { nav[n] = 1; q.push(n); }
    }
  }
}
export function nearestNav(x, z) {
  let best = -1, bd = 1e9;
  const ci = Math.floor(x), cj = Math.floor(z);
  if (ci >= 0 && cj >= 0 && ci < W && cj < D && nav[cj * W + ci]) return cj * W + ci;
  for (let j = Math.max(1, cj - 6); j <= Math.min(D - 2, cj + 6); j++) for (let i = Math.max(1, ci - 6); i <= Math.min(W - 2, ci + 6); i++)
    if (nav[j * W + i]) { const e = (i + .5 - x) ** 2 + (j + .5 - z) ** 2; if (e < bd) { bd = e; best = j * W + i; } }
  return best;
}
const g = new Float32Array(W * D), from = new Int32Array(W * D), shut = new Uint8Array(W * D);
export function findPath(ax, az, bx, bz) {
  const s = nearestNav(ax, az), e = nearestNav(bx, bz);
  if (s < 0 || e < 0) return [];
  g.fill(1e9); shut.fill(0); g[s] = 0; from[s] = -1;
  const ei = e % W, ej = (e / W) | 0, heap = [[0, s]];
  const push = v => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => {
    const r = heap[0], l = heap.pop(); if (heap.length) {
      heap[0] = l; let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; }
    } return r;
  };
  while (heap.length) {
    const c = pop()[1]; if (shut[c]) continue; if (c === e) break; shut[c] = 1;
    const i = c % W, j = (c / W) | 0;
    for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) {
      if (!x && !z) continue;
      const n = (j + z) * W + i + x;
      if (!nav[n] || !pass(c, n)) continue;
      if (x && z) { const p = j * W + i + x, q = (j + z) * W + i; if (!nav[p] || !nav[q] || H[p] !== H[c] || H[q] !== H[c] || H[n] !== H[c]) continue; }
      const k = g[c] + (x && z ? 1.414 : 1);
      if (k < g[n]) { g[n] = k; from[n] = c; push([k + Math.hypot(i + x - ei, j + z - ej), n]); }
    }
  }
  if (g[e] > 1e8) return [];
  const cells = []; for (let c = e; c >= 0; c = from[c]) cells.push(c); cells.reverse();
  // Weg glätten: Punkte weglassen, solange die gerade Linie frei und eben ist
  const P = cells.map(c => ({ x: c % W + .5, z: ((c / W) | 0) + .5, h: H[c] })), out = []; let k = 0;
  while (k < P.length - 1) {
    let m = k + 1;
    while (m + 1 < P.length && clear(P[k], P[m + 1])) m++;
    out.push(P[m]); k = m;
  }
  return out;
}
function clear(a, b) {
  const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l * 4);
  for (let q = 0; q <= n; q++) {
    const x = a.x + (b.x - a.x) * q / n, z = a.z + (b.z - a.z) * q / n;
    for (const [u, v] of [[.42, .42], [-.42, .42], [.42, -.42], [-.42, -.42]]) if (heightAt(x + u, z + v) !== a.h) return false;
  }
  return true;
}
