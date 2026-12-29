// Gemalte Texturen und Modelle. Alles entsteht im Code, es gibt keine Bilddateien.
import * as THREE from './three.js';
import { W, D, H, rects, SITES } from './map.js';

let seed = 7; export const R = (a = 1, b = 0) => { seed = (seed * 16807) % 2147483647; return b + seed / 2147483647 * (a - b); };
export function canvas(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }
export function tex(c, rep) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const rgb = (c, k) => { const n = parseInt(c.slice(1), 16), f = v => Math.max(0, Math.min(255, v * k)) | 0; return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; };
function grain(g, w, h, n, a, dark = '#1b2a44', light = '#ffffff') {
  for (let i = 0; i < n; i++) { g.globalAlpha = R(a); g.fillStyle = R() < .5 ? dark : light; const s = R(3, .6); g.fillRect(R(w), R(h), s * R(3, 1), s); } g.globalAlpha = 1;
}
const INK = '#1a1c26';
function plank(g, x, y, w, h, c) {
  g.fillStyle = rgb(c, R(1.12, .85)); g.fillRect(x, y, w, h);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.lineWidth = 1;
  const up = h > w; for (let i = 0; i < 7; i++) { g.strokeStyle = `rgba(20,12,8,${R(.4, .1)})`; g.beginPath(); const o = R(up ? w : h); if (up) { g.moveTo(x + o, y); g.bezierCurveTo(x + o + R(4, -4), y + h / 3, x + o + R(4, -4), y + h * .6, x + o, y + h); } else { g.moveTo(x, y + o); g.bezierCurveTo(x + w / 3, y + o + R(4, -4), x + w * .6, y + o + R(4, -4), x + w, y + o); } g.stroke(); }
  g.fillStyle = 'rgba(255,240,215,.16)'; g.fillRect(x, y, up ? 3 : w, up ? h : 3); g.restore();
  g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(x, y, w, h);
}
function stones(g, x, y, w, h, c, bw, bh) {
  g.fillStyle = rgb(c, .5); g.fillRect(x, y, w, h);
  for (let j = 0; j * bh < h; j++) for (let i = -1; i * bw < w; i++) {
    const sx = x + i * bw + (j % 2 ? bw / 2 : 0), a = Math.max(x, sx + 2), b = Math.min(x + w, sx + bw - 2); if (b <= a) continue;
    g.fillStyle = rgb(c, R(1.15, .8)); g.beginPath(); g.roundRect(a, y + j * bh + 2, b - a, bh - 4, 6); g.fill();
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(a + 4, y + j * bh + 4, b - a - 8, 3);
    g.fillStyle = 'rgba(20,24,45,.22)'; g.fillRect(a + 3, y + j * bh + bh - 8, b - a - 6, 4);
  }
}
// Atlas für Hauswände: 4 x 2 Felder, jedes Feld ist etwa 4 m breit und 5 m hoch
export function facade() {
  const S = 512, lit = canvas(S * 4, S * 2, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); }), gl = lit.getContext('2d');
  const wood = '#5b3a26';
  const win = (g, x, y, w, h, on, shut) => {
    plank(g, x - 12, y - 12, w + 24, h + 24, wood);
    const q = g.createLinearGradient(x, y, x, y + h); q.addColorStop(0, on ? '#ffd98a' : '#4d6788'); q.addColorStop(1, on ? '#ff9a3c' : '#233650'); g.fillStyle = q; g.fillRect(x, y, w, h);
    if (on) { gl.fillStyle = q; gl.fillRect(g.ox + x, g.oy + y, w, h); gl.fillStyle = '#000'; } else { g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.moveTo(x, y + h * .6); g.lineTo(x + w * .6, y); g.lineTo(x + w * .85, y); g.lineTo(x, y + h * .85); g.fill(); }
    for (const [a, b, c, d] of [[x + w / 2 - 4, y, 8, h], [x, y + h * .42, w, 8]]) { g.fillStyle = '#efe6d6'; g.fillRect(a, b, c, d); if (on) gl.fillRect(g.ox + a, g.oy + b, c, d); }
    g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(x, y, w, h);
    if (shut) for (const sx of [x - 62, x + w + 14]) { plank(g, sx, y - 8, 48, h + 16, shut); for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(sx + 7, y + 6 + k * h / 6, 34, 5); } }
    g.fillStyle = '#f7fbff'; g.beginPath(); g.moveTo(x - 20, y + h + 14); g.quadraticCurveTo(x + w / 2, y + h - 12, x + w + 20, y + h + 14); g.fill(); g.strokeStyle = 'rgba(40,60,100,.5)'; g.stroke();
  };
  const c = canvas(S * 4, S * 2, (g) => {
    for (let k = 0; k < 8; k++) {
      const ox = (k % 4) * S, oy = (k >> 2) * S; g.save(); g.translate(ox, oy); g.beginPath(); g.rect(0, 0, S, S); g.clip(); g.ox = ox; g.oy = oy;
      g.fillStyle = '#e9ddc6'; g.fillRect(0, 0, S, S); for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${R() < .5 ? '150,120,90' : '255,250,235'},${R(.16)})`; g.beginPath(); g.ellipse(R(S), R(S), R(90, 20), R(50, 10), R(3), 0, 7); g.fill(); }
      grain(g, S, S, 900, .13, '#6b5a48');
      stones(g, 0, 420, S, 92, '#8d93a3', 74, 31);
      plank(g, -8, 0, 40, 420, wood); plank(g, S - 32, 0, 40, 420, wood); plank(g, -4, 0, S + 8, 34, wood); plank(g, -4, 205, S + 8, 30, wood); plank(g, -4, 396, S + 8, 30, wood);
      const beam = (x0, y0, x1, y1) => { g.save(); g.translate(x0, y0); g.rotate(Math.atan2(y1 - y0, x1 - x0)); plank(g, 0, -13, Math.hypot(x1 - x0, y1 - y0), 26, wood); g.restore(); };
      if (k === 0) { win(g, 205, 62, 100, 110, true, '#3d6b57'); win(g, 205, 262, 100, 106, false, '#3d6b57'); }
      if (k === 1) { beam(34, 392, 240, 238); beam(478, 392, 270, 238); beam(256, 205, 256, 34); }
      if (k === 2) { win(g, 100, 62, 84, 110, false); win(g, 328, 62, 84, 110, true); plank(g, 176, 230, 160, 282, '#7a2f26'); for (let i = 1; i < 4; i++) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(176 + i * 40, 232, 3, 278); } g.fillStyle = '#e4c26a'; g.beginPath(); g.arc(314, 380, 8, 0, 7); g.fill(); g.stroke(); stones(g, 160, 492, 192, 20, '#aab0bd', 64, 20); }
      if (k === 3) { win(g, 110, 262, 90, 104, true, '#8a3b2b'); win(g, 320, 262, 90, 104, true, '#8a3b2b'); beam(40, 200, 200, 40); beam(472, 200, 312, 40); }
      if (k === 4) { win(g, 206, 62, 100, 110, false, '#33507a'); beam(34, 238, 150, 392); beam(478, 238, 362, 392); }
      if (k === 5) { for (let i = 0; i < 9; i++) plank(g, i * 57, 0, 57, 420, '#6f4a31'); win(g, 200, 130, 110, 100, true); }
      if (k === 6) { for (let i = 0; i < 9; i++) plank(g, i * 57, 0, 57, 420, '#6f4a31'); plank(g, 96, 150, 320, 362, '#4b5a4a'); beam(104, 500, 408, 165); }
      if (k === 7) { stones(g, 0, 0, S, S, '#9aa0b0', 86, 43); }
      // Schmutz und Schnee am Sockel
      const q = g.createLinearGradient(0, 380, 0, S); q.addColorStop(0, 'rgba(30,40,70,0)'); q.addColorStop(1, 'rgba(30,40,70,.4)'); g.fillStyle = q; g.fillRect(0, 380, S, 132);
      g.fillStyle = '#f4f9ff'; g.beginPath(); g.moveTo(0, S); g.lineTo(0, 492); for (let x = 0; x <= S; x += 64) g.quadraticCurveTo(x + 32, 474 + R(18), x + 64, 492); g.lineTo(S, S); g.fill();
      g.restore();
    }
  });
  return [c, lit];
}
export const stoneTex = () => canvas(512, 512, g => { stones(g, 0, 0, 512, 512, '#9aa0b0', 128, 64); grain(g, 512, 512, 1500, .14); });
export const plankTex = () => canvas(256, 256, g => { for (let i = 0; i < 4; i++) plank(g, i * 64, 0, 64, 256, '#6f4a31'); });
export const crateTex = () => canvas(256, 256, g => {
  for (let i = 0; i < 4; i++) plank(g, 0, i * 64, 256, 64, '#a87843');
  plank(g, 0, 0, 36, 256, '#8a5d33'); plank(g, 220, 0, 36, 256, '#8a5d33'); plank(g, 0, 0, 256, 34, '#8a5d33'); plank(g, 0, 222, 256, 34, '#8a5d33');
  g.save(); g.translate(40, 216); g.rotate(-Math.PI / 4); plank(g, 0, -14, 250, 28, '#8a5d33'); g.restore();
  g.fillStyle = INK; for (const x of [18, 238]) for (const y of [17, 239]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
});
export const snowDetail = () => canvas(512, 512, (g, w, h) => {
  g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) { const x = R(w), y = R(h), r = R(16, 3); for (const ox of [0, x < 20 ? w : -w]) { g.fillStyle = `rgba(110,110,110,${R(.24)})`; g.beginPath(); g.ellipse(x + ox, y + 2, r, r * .5, 0, 0, 7); g.fill(); g.fillStyle = `rgba(255,255,255,${R(.42)})`; g.beginPath(); g.ellipse(x + ox, y - 2, r, r * .5, 0, 0, 7); g.fill(); } }
  grain(g, w, h, 4000, .3, '#808080');
});
// Wo Pflaster durch den Schnee kommt (weiß) und wo nicht (schwarz)
const WAYS = [[[[5, 8], [5, 44]], 3.4], [[[5, 7], [26, 7], [28, 13], [48, 12], [72, 11], [70, 30], [66, 40]], 3], [[[5, 25], [31, 24], [38, 28], [70, 27]], 3.6], [[[6, 43], [40, 43.5], [60, 41]], 3], [[[36, 30], [37, 38], [46, 41]], 2.6], [[[23, 29], [23, 42]], 2], [[[53, 28], [53, 40]], 2.6]];
export const wayMask = () => canvas(W * 8, D * 8, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.lineJoin = g.lineCap = 'round'; g.filter = 'blur(7px)';
  for (const [p, wd] of WAYS) { g.lineWidth = wd * 6.4; g.strokeStyle = '#c4c4c4'; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0] * 8, q[1] * 8) : g.moveTo(q[0] * 8, q[1] * 8)); g.stroke(); }
  g.fillStyle = '#e8e8e8'; g.beginPath(); g.ellipse(51.5 * 8, 40.5 * 8, 46, 34, 0, 0, 7); g.fill(); g.filter = 'none';
  for (let i = 0; i < 1500; i++) { const r = R(13, 3), x = R(w), y = R(h), q = g.createRadialGradient(x, y, 0, x, y, r), a = R(.4); q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
});
export const cobbles = () => canvas(1024, 1024, (g, w) => {
  g.fillStyle = '#c9d6ea'; g.fillRect(0, 0, w, w); const n = 16, s = w / n;
  for (let j = 0; j < n; j++) for (let i = 0; i <= n; i++) { let v = R(150, 92); const x = i * s - (j % 2) * s / 2, y = j * s, o = R(5), p = R(5); if (i === n && !(j % 2)) continue; if (i === 0 && j % 2) seed = 100 + j; if (i === n) seed = 100 + j; v = i === 0 && j % 2 || i === n ? 118 : v;
    g.fillStyle = '#3a4256'; g.beginPath(); g.roundRect(x + 4, y + 5, s - 7, s - 7, 17); g.fill(); g.fillStyle = `rgb(${v | 0},${v * 1.02 | 0},${v * 1.13 | 0})`; g.beginPath(); g.roundRect(x + 5, y + 4, s - 11, s - 12, 16); g.fill();
    g.fillStyle = 'rgba(240,247,255,.34)'; g.beginPath(); g.ellipse(x + s * .42, y + s * .3, s * .26, s * .1, -.2, 0, 7); g.fill(); }
  grain(g, w, w, 5000, .16);
});
export function groundTex() {
  const s = 27; return canvas(W * s, D * s, (g, w, h) => {
    g.fillStyle = '#e9f1fb'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) { const x = R(w), y = R(h), r = R(110, 20), q = g.createRadialGradient(x, y, 0, x, y, r), c = R() < .5 ? '170,195,232' : '255,255,255'; q.addColorStop(0, `rgba(${c},.3)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    // Ausgetretene Wege: Pflaster schimmert durch den Schnee
    const path = (pts, wd) => {
      const P = pts.map(p => [p[0] * s, p[1] * s]);
      const line = (lw, st) => { g.lineWidth = lw * s; g.strokeStyle = st; g.lineJoin = g.lineCap = 'round'; g.beginPath(); P.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); };
      line(wd, 'rgba(150,160,185,.28)'); line(wd * .75, 'rgba(125,130,150,.3)');
      for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = 0; for (let k = 0; k < n; k++) { const t = R(), o = (R() + R() - 1) * wd * s * .42, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; g.save(); g.translate(a[0] + (b[0] - a[0]) * t + nx * o, a[1] + (b[1] - a[1]) * t + ny * o); g.rotate(R(.4, -.4)); g.fillStyle = `rgba(${90 + R(40) | 0},${92 + R(35) | 0},${108 + R(35) | 0},${R(.75, .3)})`; g.beginPath(); g.roundRect(-5, -4, 11, 8, 3); g.fill(); g.restore(); } }
      for (const o of [-.75, .75]) { g.save(); g.translate(o * s * .5, o * s); line(.24, 'rgba(95,95,115,.45)'); g.restore(); }
    };
    path([[5, 8], [5, 44]], 3.4); path([[5, 7], [26, 7], [28, 13], [48, 12], [72, 11], [70, 30], [66, 40]], 3); path([[5, 25], [31, 24], [38, 28], [70, 27]], 3.6); path([[6, 43], [40, 43.5], [60, 41]], 3); path([[36, 30], [37, 38], [46, 41]], 2.6); path([[23, 29], [23, 42]], 2); path([[53, 28], [53, 40]], 2.6);
    g.fillStyle = 'rgba(105,110,130,.5)'; g.beginPath(); g.ellipse(51.5 * s, 40.5 * s, 6 * s, 4.6 * s, 0, 0, 7); g.fill();
    for (let i = 0; i < 0; i++) { const q = R(6.283), r = Math.sqrt(R()); g.fillStyle = `rgba(${120 + R(50) | 0},${122 + R(50) | 0},${140 + R(45) | 0},.8)`; g.beginPath(); g.roundRect(51.5 * s + Math.cos(q) * r * 5.8 * s, 40.5 * s + Math.sin(q) * r * 4.4 * s, 11, 8, 3); g.fill(); }
    // Bombenplätze: aufgesprühte Buchstaben
    for (const [t, x, y] of [['A', 47.5, 41.8], ['B', 43.5, 13.3]]) { g.strokeStyle = 'rgba(205,38,34,.85)'; g.lineWidth = 8; g.setLineDash([26, 12]); g.beginPath(); g.arc(x * s, y * s, 1.55 * s, 0, 7); g.stroke(); g.setLineDash([]); g.fillStyle = 'rgba(205,38,34,.85)'; g.font = `900 ${2 * s}px Arial Black, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x * s, y * s + 3); }
    // Weiche Schatten am Fuß von allem, was steht
    g.save(); g.shadowColor = 'rgba(35,55,105,.75)'; g.shadowBlur = 26; g.fillStyle = '#53617f'; for (const [x, z, a, b, k] of rects) if (k[0] !== 's' || k === 'stack' || k === 'stone') g.fillRect(x * s, z * s, a * s, b * s); g.restore();
  });
}
export const flakeTex = (hard) => canvas(64, 64, g => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 31); q.addColorStop(0, '#fff'); q.addColorStop(hard ? .7 : .25, `rgba(255,255,255,${hard ? 1 : .7})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
export const puffTex = () => canvas(256, 256, g => { for (let i = 0; i < 46; i++) { const a = R(6.283), r = R(66), x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r, s = R(58, 26), q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(255,255,255,.3)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); } });
export const burstTex = () => canvas(256, 256, g => {
  const star = (n, r0, r1, c, l) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r0 * R(1.1, .8) : r1 * R(1, .62), a = i * Math.PI / n; g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.closePath(); g.fillStyle = c; g.fill(); if (l) { g.lineWidth = 5; g.strokeStyle = '#7a1f0a'; g.lineJoin = 'round'; g.stroke(); } };
  star(9, 52, 124, '#ff8a1c', 1); star(9, 34, 88, '#ffd23c'); star(8, 20, 50, '#fffbe6');
});
export const splatTex = () => canvas(256, 256, g => { g.fillStyle = '#fff'; for (let i = 0; i < 26; i++) { const a = R(6.283), r = R(1) ** 1.7 * 100; g.beginPath(); g.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, R(34, 5) * (1.2 - r / 110), R(26, 4) * (1.2 - r / 110), a, 0, 7); g.fill(); } });
export const holeTex = () => canvas(64, 64, g => { g.fillStyle = 'rgba(40,38,48,.45)'; g.beginPath(); for (let i = 0; i < 14; i++) { const r = i % 2 ? 14 : R(29, 19), a = i * .4488; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.fill(); g.fillStyle = '#0c0c12'; g.beginPath(); g.arc(32, 32, 9, 0, 7); g.fill(); });
// Bergpanorama rundum
export const mountains = () => canvas(4096, 640, (g, w, h) => {
  const ridge = (base, amp, far, near, snow, n) => {
    const y = []; for (let i = 0; i <= n; i++) y.push(base - amp * (.35 + .65 * R()) * (i % 2 ? 1 : .35)); y[n] = y[0]; const st = w / n;
    for (let i = 0; i < n; i++) {
      const x0 = i * st, x1 = x0 + st, up = y[i] < y[i + 1], px = up ? x0 : x1, py = Math.min(y[i], y[i + 1]);
      g.fillStyle = up ? near : far; g.beginPath(); g.moveTo(x0, y[i]); g.lineTo(x1 + 1, y[i + 1]); g.lineTo(x1 + 1, h); g.lineTo(x0, h); g.fill();
      g.fillStyle = up ? '#c3d4f0' : snow; g.beginPath(); g.moveTo(px, py); const ex = up ? x1 : x0, ey = Math.max(y[i], y[i + 1]); g.lineTo(px + (ex - px) * .8, py + (ey - py) * .8); for (let k = 5; k >= 0; k--) g.lineTo(px + (ex - px) * k / 7, py + (ey - py) * k / 7 + (k % 2 ? 50 : 95) * R(1.2, .6)); g.fill();
    }
  };
  ridge(400, 330, '#a9bbdc', '#8fa5cd', '#fff1dc', 34); ridge(500, 220, '#8199c4', '#6d86b5', '#f3ecea', 46);
  for (let x = 0; x < w; x += 9) { const t = R(95, 40); g.fillStyle = R() < .5 ? '#3f5878' : '#4b678a'; g.beginPath(); g.moveTo(x - 13, h); g.lineTo(x, 600 - t); g.lineTo(x + 13, h); g.fill(); }
});

// ---- Modellbaukasten: Körper mit Farbe pro Teil und dunkler Comic-Kontur ----
export const toonRamp = () => { const t = new THREE.DataTexture(new Uint8Array([95, 130, 175, 215, 240, 255]), 6, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
export const M = {};
export function initMaterials() {
  M.toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() });
  M.ink = new THREE.MeshBasicMaterial({ color: 0x15161f, side: THREE.BackSide });
}
const mt = new THREE.Matrix4(), eu = new THREE.Euler(), qu = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
export class Kit {
  constructor(line = .014) { this.line = line; this.a = { p: [], n: [], c: [] }; this.o = { p: [], n: [], c: [] }; }
  put(t, geo, color, m) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, c = new THREE.Color(color), nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) { v3.fromBufferAttribute(p, i).applyMatrix4(m); t.p.push(v3.x, v3.y, v3.z); v3.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); t.n.push(v3.x, v3.y, v3.z); t.c.push(c.r, c.g, c.b); }
  }
  add(make, color, [x, y, z], [rx = 0, ry = 0, rz = 0] = []) { mt.compose(v3.set(x, y, z), qu.setFromEuler(eu.set(rx, ry, rz)), one); const m = mt.clone(); if (this.base) m.premultiply(this.base); this.put(this.a, make(0), color, m); if (this.line) this.put(this.o, make(this.line), 0, m); return this; }
  box(color, w, h, d, pos, rot) { return this.add(e => new THREE.BoxGeometry(w + 2 * e, h + 2 * e, d + 2 * e), color, pos, rot); }
  cyl(color, r0, r1, h, pos, rot, s = 10) { return this.add(e => new THREE.CylinderGeometry(r0 + e, r1 + e, h + 2 * e, s), color, pos, rot); }
  ball(color, r, sy, pos, rot, sx = 1) { return this.add(e => new THREE.SphereGeometry(r + e, 12, 9).scale(sx, sy, 1), color, pos, rot); }
  // Glied zwischen zwei Punkten
  limb(color, r0, r1, a, b) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize())); this.cyl(color, r0, r1, l, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [e.x, e.y, e.z], 8); return this.ball(color, r1 * 1.02, 1, b); }
  geo(t) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(t.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(t.c, 3)); return g; }
  build(shadow = true) { const g = new THREE.Group(), m = new THREE.Mesh(this.geo(this.a), M.toon); m.castShadow = shadow; m.receiveShadow = shadow; g.add(m); if (this.line) g.add(new THREE.Mesh(this.geo(this.o), M.ink)); return g; }
}
// Waffen zeigen nach -z, der Griff liegt im Ursprung. muzzle = Mündung.
const K = '#4a5163', G = '#77809a', T = '#c39a63', O = '#6f7d58';
export function gun(id, line = .006) {
  const k = new Kit(line); let m = -.3;
  if (id === 0) { k.box('#20222b', .035, .04, .13, [0, 0, .02]).box('#c9d4e4', .012, .045, .2, [0, .005, -.15]).box('#5a606e', .06, .06, .02, [0, 0, -.05]); }
  if (id === 1) { k.box(G, .04, .055, .22, [0, .05, -.08]).box(K, .036, .03, .19, [0, .012, -.07]).box(K, .036, .13, .055, [0, -.05, .015], [.22]).box('#15171d', .012, .012, .012, [0, .083, -.17]).box('#15171d', .03, .012, .012, [0, .083, .02]).cyl('#15171d', .012, .012, .03, [0, .052, -.2], [Math.PI / 2]); m = -.22; }
  if (id === 2) { k.box(K, .055, .085, .3, [0, .03, -.09]).cyl(G, .017, .017, .16, [0, .035, -.3], [Math.PI / 2]).box(K, .035, .12, .05, [0, -.06, .03], [.25]).box(G, .034, .2, .045, [0, -.09, -.13], [-.1]).box(G, .02, .02, .22, [0, .05, .17]).box(K, .035, .12, .03, [0, .02, .28]).box('#15171d', .025, .04, .05, [0, .095, -.05]); m = -.39; }
  if (id === 3) { k.box(K, .055, .09, .34, [0, .03, -.05]).box(T, .06, .07, .24, [0, .035, -.33]).cyl(G, .014, .014, .22, [0, .045, -.55], [Math.PI / 2]).cyl('#15171d', .022, .022, .07, [0, .045, -.67], [Math.PI / 2]).box(K, .036, .13, .05, [0, -.07, .06], [.3]).box(G, .036, .2, .07, [0, -.1, -.13], [-.22]).box(T, .045, .06, .2, [0, .02, .2]).box(T, .045, .13, .05, [0, -.005, .31]).box(K, .03, .035, .16, [0, .1, -.06]).cyl('#15171d', .024, .024, .08, [0, .135, -.05], [Math.PI / 2]).cyl('#e2452f', .012, .012, .004, [0, .135, -.092], [Math.PI / 2]); m = -.71; }
  if (id === 4) { k.box(O, .06, .085, .5, [0, .01, -.08]).cyl(K, .016, .02, .62, [0, .045, -.62], [Math.PI / 2]).cyl('#15171d', .028, .028, .09, [0, .045, -.95], [Math.PI / 2]).box(O, .05, .14, .24, [0, -.02, .29]).box(K, .055, .15, .03, [0, -.02, .42]).box(O, .04, .13, .055, [0, -.08, .09], [.35]).box(K, .035, .08, .1, [0, -.06, -.1]).cyl(K, .03, .03, .26, [0, .125, -.06], [Math.PI / 2]).cyl('#15171d', .042, .036, .08, [0, .125, -.21], [Math.PI / 2]).cyl('#15171d', .036, .036, .05, [0, .125, .08], [Math.PI / 2]).cyl(G, .008, .008, .08, [.05, .04, .06], [0, 0, 1.2]); m = -1; }
  if (id === 5) { k.box(K, .055, .085, .3, [0, .03, -.02]).cyl(G, .019, .019, .5, [0, .05, -.42], [Math.PI / 2]).cyl(K, .016, .016, .42, [0, .012, -.38], [Math.PI / 2]).box('#7a4a2b', .06, .055, .18, [0, .01, -.36]).box('#7a4a2b', .045, .08, .26, [0, -.01, .23], [-.12]).box('#7a4a2b', .038, .11, .05, [0, -.05, .08], [.5]); m = -.67; }
  if (id >= 6) { const c = ['#4d5b3c', '#8b96a5', '#d8dde4'][id - 6]; if (id === 6) k.ball(c, .045, 1.15, [0, .02, -.03]); else k.cyl(c, .034, .034, .12, [0, .02, -.03]).cyl(id === 7 ? '#3f74c9' : '#e9b52f', .035, .035, .025, [0, .03, -.03]); k.cyl(G, .014, .014, .04, [0, .09, -.03]).box(G, .012, .07, .02, [.03, .055, -.03], [0, 0, -.3]); }
  const g = k.build(false); g.userData.muzzle = m; return g;
}
export const LOOK = [ // Terroristen, Antiterror
  { coat: '#6d4a33', vest: '#3c3a34', pants: '#4b4a45', boots: '#231f1d', head: '#1f2026', skin: '#d9a07c', accent: '#e8742c', glove: '#26262c' },
  { coat: '#27456f', vest: '#18233a', pants: '#2c3a55', boots: '#14161f', head: '#1c2b48', skin: '#e2b08d', accent: '#58b4ff', glove: '#171a24' },
];
export function soldier(side) {
  const c = LOOK[side], root = new THREE.Group(), hips = new THREE.Group(), chest = new THREE.Group(), aim = new THREE.Group(), head = new THREE.Group(); root.add(hips);
  const leg = s => {
    const up = new THREE.Group(), low = new THREE.Group();
    up.add(new Kit().limb(c.pants, .105, .078, [0, 0, 0], [0, -.42, 0]).box(c.vest, .05, .13, .13, [s * .1, -.17, 0]).build());
    low.add(new Kit().limb(c.pants, .08, .06, [0, 0, 0], [0, -.32, 0]).box(c.vest, .13, .12, .06, [0, -.01, -.06]).cyl(c.boots, .072, .08, .17, [0, -.3, 0]).box(c.boots, .13, .09, .27, [0, -.395, -.05]).build());
    low.position.y = -.43; up.add(low); up.position.set(s * .11, 0, 0); hips.add(up); return { up, low };
  };
  const L = leg(-1), Rr = leg(1);
  const b = new Kit(.016); // Rumpf mit Weste, Taschen, Gürtel, Rucksack
  b.cyl(c.coat, .2, .165, .3, [0, .12, 0]).cyl(c.coat, .235, .2, .26, [0, .39, 0]).ball(c.coat, .2, .5, [0, .5, 0]).cyl('#1b1b20', .175, .175, .06, [0, 0, 0])
    .box(c.vest, .36, .36, .3, [0, .32, 0]).box(c.vest, .3, .34, .13, [0, .33, .2]).box(c.accent, .37, .035, .31, [0, .47, 0]);
  for (const x of [-.11, 0, .11]) b.box(c.vest, .085, .13, .06, [x, .2, -.17]);
  if (side) b.box('#dfe8f5', .2, .055, .012, [0, .42, .27]); else b.cyl(c.accent, .1, .13, .08, [0, .57, 0]);
  chest.add(b.build()); hips.add(chest);
  const h = new Kit(.014).cyl(c.skin, .06, .065, .12, [0, .02, 0]);
  if (side) h.ball(c.head, .135, 1.08, [0, .15, .005]).ball(c.skin, .1, 1.1, [0, .1, -.045]).box('#0f1420', .2, .07, .06, [0, .125, -.12]).box('#7fd0ff', .17, .04, .02, [0, .128, -.148]).box(c.vest, .13, .07, .05, [0, .045, -.12]);
  else h.ball(c.head, .122, 1.16, [0, .12, 0]).box(c.skin, .15, .042, .03, [0, .135, -.108]).box('#15151a', .03, .018, .012, [-.04, .137, -.124]).box('#15151a', .03, .018, .012, [.04, .137, -.124]).cyl(c.accent, .126, .13, .055, [0, .215, .003]).ball(c.head, .115, .7, [0, .23, 0]);
  head.add(h.build());
  // Helm, nur sichtbar wenn gekauft
  const hc = side ? '#6f8098' : '#6e7550', hk = new Kit(.014), dome = e => new THREE.SphereGeometry(.162 + e, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
  hk.add(dome, hc, [0, .17, 0]).cyl(hc, .164, .17, .035, [0, .165, 0], [], 14).box(hc, .2, .025, .07, [0, .165, -.165]).box('#22252e', .025, .12, .05, [.15, .1, 0]).box('#22252e', .025, .12, .05, [-.15, .1, 0]).box(c.accent, .05, .05, .02, [0, .24, -.15], [-.4]);
  const helmet = hk.build(); helmet.visible = false; head.add(helmet); head.position.y = .58; chest.add(head);
  const arms = new Kit(.014).limb(c.coat, .075, .06, [.24, 0, 0], [.27, -.22, -.1]).limb(c.coat, .06, .045, [.27, -.22, -.1], [.1, -.13, -.32]).ball(c.glove, .055, 1, [.09, -.12, -.35])
    .limb(c.coat, .075, .06, [-.24, 0, 0], [-.22, -.2, -.22]).limb(c.coat, .06, .045, [-.22, -.2, -.22], [.02, -.1, -.58]).ball(c.glove, .055, 1, [.045, -.09, -.61]);
  aim.add(arms.build()); aim.position.set(0, .46, 0); chest.add(aim);
  const hold = new THREE.Group(); hold.position.set(.08, -.07, -.36); aim.add(hold);
  hips.position.y = .92;
  return { root, hips, helmet, chest, head, aim, hold, L, R: Rr };
}
