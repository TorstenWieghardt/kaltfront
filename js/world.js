// Baut das Dorf aus map.js: Fachwerkhäuser, Kirche, Autos, Bäume, Gelände. Nur Optik, keine Regeln.
import * as THREE from './three.js';
import { W, D, KINDS, rects, SITES, HOUSES, heightAt } from './map.js';
import { walkIn } from './haus.js';
import { LOW, R, Geo, canvas, tex, photo, stuff, dress, noise, fbm } from './mat.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), step = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const M4 = (x, y, z, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
// Vier Seiten eines Quaders: f(a, b, Länge, Normale), a nach b von links nach rechts gesehen
const sides = (x, z, w, d, f) => { f([x, z + d], [x + w, z + d], w, [0, 0, 1]); f([x + w, z + d], [x + w, z], d, [1, 0, 0]); f([x + w, z], [x, z], w, [0, 0, -1]); f([x, z], [x, z + d], d, [-1, 0, 0]); };
// Lokaler Rahmen einer Wand: x läuft an der Wand entlang, z zeigt nach außen
const frameOf = (a, b, l, n) => new THREE.Matrix4().makeBasis(new THREE.Vector3((b[0] - a[0]) / l, 0, (b[1] - a[1]) / l), new THREE.Vector3(0, 1, 0), new THREE.Vector3(...n)).setPosition(a[0], 0, a[1]);

// ---- Karten für den Boden: Rot = Pflaster, Grün = Schatten am Wandfuß, Blau = aufgesprühte Farbe ----
const WAYS = [[[[5, 8], [5, 44]], 3.4], [[[5, 7], [26, 7], [28, 13], [48, 12], [72, 11], [70, 30], [66, 40]], 3], [[[5, 25], [31, 24], [38, 28], [70, 27]], 3.6], [[[6, 43], [40, 43.5], [60, 41]], 3], [[[36, 30], [37, 38], [46, 41]], 2.6], [[[23, 29], [23, 42]], 2], [[[53, 28], [53, 40]], 2.6]];
function groundInfo() {
  const s = 14, w = W * s, h = D * s, layer = f => canvas(w, h, g => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); f(g); }).getContext('2d').getImageData(0, 0, w, h).data;
  const ways = layer(g => {
    g.lineJoin = g.lineCap = 'round'; g.filter = `blur(${s * .55}px)`;
    for (const [p, wd] of WAYS) { g.lineWidth = wd * s * .78; g.strokeStyle = '#bdbdbd'; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0] * s, q[1] * s) : g.moveTo(q[0] * s, q[1] * s)); g.stroke(); }
    g.fillStyle = '#d8d8d8'; g.beginPath(); g.ellipse(51.5 * s, 40.5 * s, 5.6 * s, 4.2 * s, 0, 0, 7); g.fill(); g.filter = 'none';
    for (let i = 0; i < 1500; i++) { const r = R(1.5, .3) * s, x = R(w), y = R(h), q = g.createRadialGradient(x, y, 0, x, y, r), a = R(.4); q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    // Reifenspuren in den Gassen
    g.strokeStyle = 'rgba(200,200,200,.5)'; g.lineWidth = .3 * s; g.filter = 'blur(2px)'; for (const o of [-.8, .8]) for (const [p] of WAYS.slice(0, 4)) { g.beginPath(); p.forEach((q, i) => { const x = (q[0] + o * .6) * s, y = (q[1] + o) * s; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
  });
  const ao = layer(g => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#000'; for (const [f, a] of [[1.5, .5], [.5, .55]]) { g.filter = `blur(${s * f}px)`; g.globalAlpha = a; for (const [x, z, b, d, k] of rects) if (k !== 'tree') g.fillRect(x * s, z * s, b * s, d * s); } g.globalAlpha = 1; });
  const paint = layer(g => { for (const [t, x, y] of [['A', 47.5, 41.8], ['B', 43.5, 13.3]]) { g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = .24 * s; g.setLineDash([s * .95, s * .45]); g.beginPath(); g.arc(x * s, y * s, 1.55 * s, 0, 7); g.stroke(); g.setLineDash([]); g.font = `900 ${1.9 * s}px Arial Black, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x * s, y * s + 2); } });
  const t = tex(canvas(w, h, g => { const I = g.createImageData(w, h), d = I.data; for (let i = 0; i < d.length; i += 4) { d[i] = ways[i]; d[i + 1] = ao[i]; d[i + 2] = paint[i]; d[i + 3] = 255; } g.putImageData(I, 0, 0); }), false, false); t.flipY = false; return t;
}
function groundMaterial(info) {
  const m = new THREE.MeshStandardMaterial({ map: photo('schnee'), roughness: .8 }), cob = photo('pflaster'), u = { info: { value: info }, cob: { value: cob } }; if (!LOW) { m.normalMap = photo('schnee_n', false); m.normalScale.set(1.1, 1.1); u.cobn = { value: photo('pflaster_n', false) }; }
  dress(m, { vary: .1, uniforms: u, head: `uniform sampler2D info, cob; ${LOW ? '' : 'uniform sampler2D cobn;'} float way;\n`, extra: `
 vec3 inf = texture2D(info, vWp.xz / vec2(${W}., ${D}.)).rgb; vec2 cu = vWp.xz / 2.6; vec3 cc = texture2D(cob, cu).rgb; float cl = dot(cc, vec3(.33)); float n1 = fb(vWp.xz * 1.7), n2 = fb(vWp.xz * .45 + 9.);
 vec3 sn = diffuseColor.rgb * vec3(1.55, 1.62, 1.74); sn = mix(sn, sn * vec3(.74, .76, .80), smoothstep(.12, .6, inf.r) * (.35 + n1 * .8));
 way = smoothstep(.34, .60, inf.r + (n1 - .5) * .55 + (n2 - .5) * .35 - (cl - .2) * .5);
 vec3 stone = cc * mix(.62, 1.05, n2); stone = mix(stone, vec3(.62,.67,.74), smoothstep(.52, .8, n1) * .55);
 diffuseColor.rgb = mix(sn, stone, way);
 float pt = smoothstep(.35, .7, inf.b) * smoothstep(.2, .55, n1 + .12); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .028, .02), pt * .85);
 diffuseColor.rgb *= mix(vec3(.50, .55, .66), vec3(1.), inf.g);` });
  const old = m.onBeforeCompile; m.onBeforeCompile = s => { old(s); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .42 + n1 * .35, way);\n'); if (!LOW) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(/texture2D\( normalMap, vNormalMapUv \)/g, 'mix(texture2D(normalMap, vNormalMapUv), texture2D(cobn, vWp.xz / 2.6), way)')); };
  return m;
}

// ---- Fichtenzweig: Nadeln und Schnee gemalt, auf gebogene Flächen gelegt ----
const branchTex = () => { const t = tex(canvas(512, 256, g => {
  const twig = (x0, y0, a, l, w) => { const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l; g.strokeStyle = '#2c2118'; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    for (let i = 0; i < l * 1.5; i++) { const t = i / (l * 1.5), x = lerp(x0, x1, t), y = lerp(y0, y1, t), s = i % 2 ? 1 : -1, b = a + s * R(1.05, .55), n = R(15, 9) * (1 - t * .3); g.strokeStyle = `hsl(${R(155, 125) | 0},${R(36, 20) | 0}%,${R(27, 12) | 0}%)`; g.lineWidth = R(2.4, 1.3); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * n, y + Math.sin(b) * n); g.stroke(); }
    return [x1, y1]; };
  const S = []; for (let i = 0; i < 17; i++) { const x = 26 + i * 27, l = (1 - (i / 17) ** 1.7) * 92 + 16; for (const s of [1, -1]) { const a = s * R(1.0, .75); S.push([x, 128, a, l]); twig(x, 128, a, l, 3); if (l > 50) for (const q of [.4, .68]) { const x2 = x + Math.cos(a) * l * q, y2 = 128 + Math.sin(a) * l * q; twig(x2, y2, a - s * .65, l * .4, 2); twig(x2, y2, a + s * .5, l * .36, 2); } } }
  twig(4, 128, 0, 490, 6); g.lineCap = 'round';
  for (const [x, y, a, l] of S) for (let i = 0; i < 9; i++) { const t = R(.95), r = R(7.5, 2.5); g.fillStyle = `rgba(${R(250, 222) | 0},${R(252, 232) | 0},255,${R(.95, .55)})`; g.beginPath(); g.ellipse(x + Math.cos(a) * l * t, y + Math.sin(a) * l * t, r * 1.5, r * .8, a, 0, 7); g.fill(); }
  for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(240,246,255,.9)'; g.beginPath(); g.ellipse(R(480, 10), 128 + R(5, -5), R(11, 4), R(6, 3), 0, 0, 7); g.fill(); }
})); t.generateMipmaps = true; return t; };
function firGeo(full) {
  const G = new Geo(), T = new Geo(), top = 7.2, rows = full ? 17 : 11; T.cyl(null, 0, 3.4, 0, .03, .17, 6.8, [1, 1, 1], 8, 1.2);
  for (let i = 0; i < rows; i++) {
    const y = .95 + (i / (rows - 1)) ** .93 * (full ? 5.9 : 5.1), r = 1.95 * (1 - y / top) ** .82 + .16, n = Math.max(4, Math.round((full ? 8 : 6) * (1 - i / rows * .45)));
    for (let k = 0; k < n; k++) {
      const a = k / n * 6.283 + i * 2.1 + R(.35), l = r * R(1.12, .84), wd = l * .62, dr = .16 + (1 - i / rows) * .22, ca = Math.cos(a), sa = Math.sin(a), sh = lerp(.55, 1.1, i / rows), seg = full ? 3 : 2;
      for (const tw of full ? [.45, -.45] : [0]) { const P = (t, s) => { const x = l * t, h = -dr * l * Math.sin(t * 2.1) + .1 * l * t * t + s * Math.sin(tw) * wd / 2, o = s * Math.cos(tw) * wd / 2; return [ca * x - sa * o, y + h, sa * x + ca * o]; };
        for (let q = 0; q < seg; q++) { const t0 = q / seg, t1 = (q + 1) / seg, nn = [ca * .45, .85, sa * .45], c = [sh * .62, sh * .62, sh * .66], e = [sh, sh, sh]; const A = P(t0, -1), B = P(t1, -1), C = P(t1, 1), E = P(t0, 1); for (const [p, uv, k2] of [[A, [t0, 0], t0], [B, [t1, 0], t1], [C, [t1, 1], t1], [A, [t0, 0], t0], [C, [t1, 1], t1], [E, [t0, 1], t0]]) G.v(p, nn, uv, c.map((v, z) => lerp(v, e[z], k2))); } }
    }
  }
  if (!full) for (const [y, r, h] of [[2.1, 1.15, 3], [3.9, .8, 2.6], [5.5, .45, 2.4]]) T.cyl(null, 0, y, 0, .02, r, h, [.34, .5, .46], 9, 1.2);
  return [G.geometry(), T.geometry()];
}

// ---- Gelände ringsum: verschneite Hügel, Wald, Berge ----
function land() {
  const G = new Geo(), H = (x, z) => { const d = Math.hypot(Math.max(0, -x, x - W), Math.max(0, -z, z - D)), hill = step(2, 60, d) * fbm(x * .02 + 3, z * .02, 3) * 9, k = step(85, 330, d); let r = 0, a = .55, q = .0085; for (let i = 0; i < 5; i++) { r += a * (1 - Math.abs(noise(x * q + 40 + i * 7, z * q + 11) * 2 - 1)) ** 1.6; q *= 2.05; a *= .48; } return -.07 + hill + k * r * 150; };
  const nu = LOW ? 120 : 220, nv = LOW ? 34 : 60, rad = v => 1 + v ** 1.7 * 9.2, P = (u, v) => { const a = u * 6.2832, q = rad(v), x = W / 2 + Math.cos(a) * W * .62 * q ** 1.02, z = D / 2 + Math.sin(a) * D * .78 * q ** 1.08; return [x, H(x, z), z]; };
  const pts = [], w = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = P(i / nu, j / nv), e = 1.2 + j * .06, n = [H(p[0] - e, p[2]) - H(p[0] + e, p[2]), 2 * e, H(p[0], p[2] - e) - H(p[0], p[2] + e)], l = Math.hypot(...n); n.forEach((v, q) => { n[q] = v / l; });
    const t = fbm(p[0] * .05, p[2] * .05, 4), rock = step(.80, .62, n[1] + (t - .5) * .3), wood = step(2.5, 9, p[1]) * step(62, 30, p[1] + t * 26) * step(.36, .5, fbm(p[0] * .03 + 8, p[2] * .03, 3) + .08); let c = [.80, .85, .93]; c = c.map((v, q) => lerp(v, [.17, .18, .21][q], rock * .9)); c = c.map((v, q) => lerp(v, [.06, .085, .085][q] * (.7 + t), wood * .92)); pts.push([p, n, [p[0] / 6, p[2] / 6], c]); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = pts[j * w + i], b = pts[j * w + i + 1], c = pts[(j + 1) * w + i + 1], d = pts[(j + 1) * w + i]; for (const q of [a, c, b, a, d, c]) G.v(...q); }
  return [G, H];
}

export function buildWorld(scene) {
  const add = m => (scene.add(m), m), Q = {}, on = k => Q[k] ||= new Geo(), chimneys = [];
  const info = groundInfo(), WOOD = ['#4d3626', '#3d2b1f', '#5a4636', '#46352a'], WALL = [[1.62, 1.54, 1.38], [1.66, 1.38, 1.02], [1.28, 1.36, 1.36], [1.5, 1.2, 1.08]], SHUT = ['#2f4a3c', '#5a2a22', '#2e3d52', '#4a3a2a'];
  // Schneekissen auf einer Fläche, mit weich abfallendem Rand
  const pillow = (x, z, w, d, y, h, m) => { const nx = clamp(Math.round(w * 4), 3, 40), nz = clamp(Math.round(d * 4), 3, 40), q = new THREE.Vector3(), sx = x * 1.7 + z; on('snow').grid(nx, nz, (u, v) => { const a = 2 * u - 1, b = 1 - 2 * v, e = (1 - Math.abs(a) ** 7) * (1 - Math.abs(b) ** 7); q.set(x + a * w / 2, y + h * e * (.75 + .5 * noise(sx + a * w * 1.3, z + b * d * 1.3 + 50)) - (1 - e) * .02, z + b * d / 2); if (m) q.applyMatrix4(m); return [q.x, q.y, q.z]; }, [1, 1, 1], 2.4); };
  // Schneewehe am Fuß einer Wand
  const drift = (a, b, l, n, gap = []) => { const nu = Math.max(2, Math.round(l * 2)); on('snow').grid(nu, 5, (u, v) => { const x = lerp(a[0], b[0], u), z = lerp(a[1], b[1], u), t = u * l, open = gap.reduce((s, g) => s * step(.5, 1, Math.abs(t - g)), 1), k = (.35 + .9 * noise(x * .9 + 7, z * .9)) * lerp(.12, 1, open), o = (1 - v) * (.28 + .55 * k); return [x + n[0] * (o - .02), .012 + .34 * k * v ** 2.1 - .02 * (1 - v), z + n[2] * (o - .02)]; }, [1, 1, 1], 2.4, (u, v) => lerp(1, .74, v)); };
  const open = (a, b, n, h = 4) => [.1, .5, .9].some(t => heightAt(lerp(a[0], b[0], t) + n[0] * .5, lerp(a[1], b[1], t) + n[2] * .5) < h), flat = (a, b, n) => [.25, .75].every(t => heightAt(lerp(a[0], b[0], t) + n[0] * .5, lerp(a[1], b[1], t) + n[2] * .5) === 0);
  const wall = (k, x, z, w, d, y0, y1, m, col) => sides(x, z, w, d, (a, b, l, n) => { if (!open(a, b, n, y1)) return; const o = R(3), cut = [y0, Math.min(y1, y0 + .9), Math.max(y0 + 1, y1 - .8), y1].filter((v, i, L) => !i || v > L[i - 1] + .01), sh = [y0 ? 1 : .62, 1, 1, .8]; for (let i = 0; i < cut.length - 1; i++) { const u = cut[i], v = cut[i + 1]; on(k).quad([a[0], u, a[1]], [b[0], u, b[1]], [b[0], v, b[1]], [a[0], v, a[1]], n, [[o, u / m], [o + l / m, u / m], [o + l / m, v / m], [o, v / m]], col.map(c => c * sh[i + 1]), col.map(c => c * sh[i])); } });

  // Fenster in einem Wandrahmen: x = Mitte, y = Unterkante
  const win = (F, x, y, w, h, lit, shut, deep = .07) => {
    const wc = '#d9d2c4', b = .075; on(lit ? 'lit' : 'glass').quad(...[[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([i, j]) => { const v = new THREE.Vector3(x + i * w / 2, y + j * h, .022).applyMatrix4(F); return [v.x, v.y, v.z]; }), new THREE.Vector3(0, 0, 1).transformDirection(F).toArray(), [[0, 0], [1, 0], [1, 1], [0, 1]]);
    for (const [dx, dy, ww, hh] of [[-w / 2, h / 2, b, h + b], [w / 2, h / 2, b, h + b], [0, h, w + b, b], [0, 0, w + b, b]]) on('wood').box(F, x + dx, y + dy, deep / 2 + .01, ww, hh, deep + .02, wc, .5);
    on('wood').box(F, x, y + h / 2, .035, .045, h, .035, wc, .5).box(F, x, y + h * .62, .035, w, .04, .035, wc, .5).box(F, x, y - .07, .09, w + .26, .06, .2, '#6b5c4c', .5); pillow(x, .1, w + .22, .19, y - .045, .07, F);
    if (shut) for (const s of [-1, 1]) { const cx = x + s * (w / 2 + .06 + w * .24); on('planks').box(F, cx, y + h / 2, .045, w * .46, h + .06, .04, shut, 1.1); for (const q of [.18, .82]) on('planks').box(F, cx, y + h * q, .075, w * .44, .09, .03, shut, 1.1); }
  };
  const roof = (x, z, w, d, y, o = .55, steep = .78, gable = 'planks') => {
    const alongX = w >= d, len = (alongX ? w : d) / 2 + o, half = (alongX ? d : w) / 2 + o, rise = Math.min(5, half * steep), cx = x + w / 2, cz = z + d / 2, y0 = y - o * steep * .9, th = .3, k = Math.hypot(half, rise);
    const P = (l, s, h) => alongX ? [cx + l, h, cz + s] : [cx - s, h, cz + l], N = (l, s, h) => alongX ? [l, h, s] : [-s, h, l];
    for (const s of [1, -1]) {
      const n = N(0, s * rise / k, half / k), a = -len * s, b = len * s;
      // Schneedecke: unten rund überhängend, oben leicht gewellt
      on('snow').grid(clamp(Math.round(len * 2.4), 4, 60), 9, (u, v) => { const l = lerp(a, b, u), e = Math.min(1, v * 6), t = Math.max(0, (v - .12) / .88), edge = Math.min(1, (1 - Math.abs(2 * u - 1)) * len * 3.2), nn = noise(l * .8 + x, s * v * 4 + z), h = v < .12 ? th * Math.sin(e * 1.35) * (.8 + .4 * noise(l * 1.7, x)) : th * (.85 + .4 * nn); return P(l, (half * (1 - t) + (v < .12 ? .10 * Math.sin(e * 2.4) : 0)) * s, y0 + rise * t + h * (.55 + .45 * edge)); }, [1, 1, 1], 2.6);
      planks2(P, a, b, half * s, y0, y0 + rise, n.map(v => -v), len, k);
      for (const e of [1, -1]) { const f = [P(e * len, half * s, y0), P(e * len, half * s, y0 + th * .7), P(e * len, 0, y0 + rise + th * .8), P(e * len, 0, y0 + rise)], g = s * e > 0 ? f : [f[3], f[2], f[1], f[0]]; on('snow').quad(g[0], g[3], g[2], g[1], N(e, 0, 0), [[0, 0], [2, 0], [2, .2], [0, .2]], [.8, .85, .92]); }
      for (let l = -len + .4; l < len - .2; l += .85) on('wood').box(new THREE.Matrix4().makeTranslation(...P(l, (half - .28) * s, y0 + .28 * steep - .07)).multiply(new THREE.Matrix4().makeRotationY(alongX ? 0 : -Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationX(s * Math.atan(steep))), 0, 0, 0, .1, .13, .75, WOOD[1], .5);
      for (let l = -len + .3; l < len; l += R(.55, .16)) { const h = R(.5, .1) * (noise(l * .6, x) + .35); on('ice').cyl(null, ...P(l, half * s * 1.004, y0 - h / 2 + .05), .026, .003, h, [1, 1, 1], 5); }
    }
    const hw = half - o, gy = y0 + (o / half) * rise;
    for (const e of [1, -1]) { const A = P(e * (len - o), -hw * e, gy), B = P(e * (len - o), hw * e, gy), T = P(e * (len - o), 0, y0 + rise), n = N(e, 0, 0); if (heightAt(P(e * (len - o + .5), 0, 0)[0], P(e * (len - o + .5), 0, 0)[2]) >= 5) continue;
      on(gable).tri(A, B, T, n, gable === 'planks' ? [[0, 0], [0, hw / .9], [rise / 1.8, hw / 1.8]] : [[0, 0], [hw, 0], [hw / 2, rise / 2]], gable === 'planks' ? [.55, .44, .36] : [1, 1, 1]);
      if (gable === 'planks') for (const s of [1, -1]) { const p = P(e * len, half * s * .5, y0 + rise * .5 - .06), m = new THREE.Matrix4().makeTranslation(...p).multiply(new THREE.Matrix4().makeRotationY(alongX ? Math.PI / 2 : 0)); on('wood').box(m.multiply(new THREE.Matrix4().makeRotationZ((alongX ? s : s) * Math.atan(steep) * (alongX ? 1 : 1))), 0, 0, 0, k, .2, .05, WOOD[1], .5); } }
    return { P, half, len, top: y0 + rise };
  };
  const planks2 = (P, a, b, s, y0, y1, n, len, k) => on('planks').quad(P(b, s, y0), P(a, s, y0), P(a, 0, y1), P(b, 0, y1), n, [[0, 0], [len, 0], [len, k / 1.8], [0, k / 1.8]], [.3, .26, .23]);

  const ghost = (a, b) => clamp(a * 7 + b * 13, 0, 1e9), trees = [], lamps = [], sill = .72;
  for (const [x, z, w, d, kind, v = 0] of rects) {
    const h = KINDS[kind], cx = x + w / 2, cz = z + d / 2, X = w >= d, L = Math.max(w, d), T = M4(cx, 0, cz, X ? 0 : Math.PI / 2);
    const open2 = kind === 'house' && HOUSES.find(q => q.x === x && q.z === z);
    if (open2) { lamps.push(...walkIn(open2, { on, crate, pillow, drift, roof, frameOf, wood: WOOD[(x + z) % 4], plaster: WALL[(x * 3 + z + v) % 4], shutter: SHUT[(x + z * 2) % 4] })); continue; }
    if (kind === 'house') {
      let q = ghost(x, z) + v; const barn = v === 3, wc = WOOD[(x + z) % 4], pc = WALL[(x * 3 + z + v) % 4], sc = SHUT[(x + z * 2) % 4];
      if (barn) wall('stone', x - .03, z - .03, w + .06, d + .06, 0, sill, 2.2, [.62, .60, .58]);
      if (barn) sides(x, z, w, d, (a, b, l, n) => { if (open(a, b, n)) for (const [y0, y1, c0, c1] of [[sill, 4, .85, 1], [4, h, 1, .6]]) on('planks').quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], n, [[0, y0 / 1.8], [l / 1.8, y0 / 1.8], [l / 1.8, y1 / 1.8], [0, y1 / 1.8]], [.62, .52, .45].map(c => c * c1), [.62, .52, .45].map(c => c * c0)); });
      else { wall('plaster', x, z, w, d, 0, h, 3.2, pc); wall('stone', x - .05, z - .05, w + .1, d + .1, 0, sill, 2.2, [.66, .64, .62]); }
      sides(x, z, w, d, (a, b, l, n) => {
        if (!open(a, b, n)) { q += Math.max(1, Math.round(l / 4)); return; } const F = frameOf(a, b, l, n), seg = Math.max(1, Math.round(l / 4)), s = l / seg, bw = .2, dp = .055, doors = [];
        const beam = (px, py, ww, hh, rot = 0, deep = dp) => on('wood').box(F.clone().multiply(new THREE.Matrix4().makeRotationZ(rot).setPosition(px, py, 0)), 0, 0, deep / 2, ww, hh, deep, wc, .8);
        const brace = (x0, y0, x1, y1) => beam((x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0), bw * .85, Math.atan2(y1 - y0, x1 - x0), dp * .85);
        if (!barn) { beam(l / 2, sill + .09, l, .2, 0, .08); beam(l / 2, 2.78, l, .24, 0, .075); beam(l / 2, h - .13, l, .24, 0, .07); }
        for (let i = 0; i <= seg; i++) beam(clamp(i * s, .11, l - .11), (h + sill) / 2, bw, h - sill, 0, barn ? .03 : dp + .008);
        for (let i = 0; i < seg; i++) {
          const t = (l < 3 ? [1, 4] : barn ? [5, 6, 5, 0] : [0, 1, 3, 2, 4, 1, 3])[(q++ * 5) % (l < 3 ? 2 : barn ? 4 : 7)], m = (i + .5) * s, clear = heightAt(...[0, 1].map(k => lerp(a[k], b[k], m / l) + n[k * 2] * .5)) < 4, lit = (q * 7 + x) % 5 < 2; if (!clear) continue;
          if (t === 0 || t === 4) { win(F, m, 3.2, .95, 1.15, lit, sc); if (t === 0) { win(F, m, 1.25, .95, 1.2, !lit && q % 3 === 0, sc); for (const e of [-1, 1]) beam(m + e * .98, 1.83, .14, 1.9); } else { brace(i * s + .2, 2.66, m - .5, .95); brace((i + 1) * s - .2, 2.66, m + .5, .95); beam(m, 1.8, bw * .8, 1.9); } }
          if (t === 1) { brace(i * s + .2, .95, m - .1, 2.66); brace((i + 1) * s - .2, .95, m + .1, 2.66); beam(m, 3.85, bw, 2); }
          if (t === 3) { for (const e of [-1, 1]) win(F, m + e * s * .23, 1.25, .8, 1.15, e > 0 && lit, null); beam(m, 1.8, bw * .8, 1.9); brace(i * s + .2, 2.9, m - .5, 4.75); brace((i + 1) * s - .2, 2.9, m + .5, 4.75); beam(m, 3.85, bw * .8, 2); }
          if (t === 2) { for (const e of [-1, 1]) win(F, m + e * s * .23, 3.2, .75, 1.1, e < 0 && lit, null); beam(m, 3.85, bw * .8, 2); door(F, m, 1.15, 2.25, sc); doors.push(m); for (const e of [-1, 1]) beam(m + e * .68, 1.45, .17, 2.6, 0, .09); beam(m, 2.36, 1.5, .18, 0, .1); }
          if (t === 5) win(F, m, 2.7, 1, .8, lit, null);
          if (t === 6) { door(F, m, 2.4, 2.75, '#4c4a3e', true); doors.push(m, m - .6, m + .6); }
        }
        if (flat(a, b, n)) drift(a, b, l, n, doors);
      });
      const r = roof(x, z, w, d, h);
      if (Math.min(w, d) > 4) { const p = r.P(r.len * R(.5, -.5), r.half * .45, r.top - .2), m = M4(...p); on('brick').box(m, 0, 0, 0, .8, 2.4, .8, [.8, .74, .7], 1.1).box(m, 0, 1.2, 0, .95, .18, .95, [.55, .5, .5], 1.1); pillow(0, 0, .95, .95, 1.29, .16, m); chimneys.push([p[0], p[1] + 1.5, p[2]]); }
    } else if (kind === 'church' || kind === 'tower') {
      wall('stone', x, z, w, d, 0, h, 2.4, [.92, .88, .80]); wall('stone', x - .08, z - .08, w + .16, d + .16, 0, 1, 2.4, [.60, .58, .56]);
      sides(x, z, w, d, (a, b, l, n) => { if (!open(a, b, n)) return; const F = frameOf(a, b, l, n); if (flat(a, b, n)) drift(a, b, l, n); for (let y = 1.2, i = 0; y < h - .3; y += .5, i++) for (const e of [0, l]) on('stone').box(F, e + (e ? -1 : 1) * (i % 2 ? .22 : .16), y, .02, i % 2 ? .46 : .32, .44, .07, [1.05, 1, .92], 2.4); });
      if (kind === 'church') {
        roof(x, z, w, d, h, .5, 1.1, 'stone'); const F = frameOf([x, z + d], [x + w, z + d], w, [0, 0, 1]);
        for (let i = 0; i < 3; i++) arch(F, 1.8 + i * 3.2, 3, 1.15, 2.4);
      } else {
        const m = M4(cx, h, cz); on('stone').box(m, 0, .1, 0, w + .4, .4, d + .4, [.8, .77, .72], 2.4); on('slate').cyl(m, 0, 3.4, 0, .06, 3.3, 6.2, [1, 1, 1], 4, 2); on('iron').box(m, 0, 7.1, 0, .09, 1.5, .09, '#b48a3a').box(m, 0, 7.35, 0, .6, .09, .09, '#b48a3a');
        for (const [a, q, r] of [[0, d / 2, 0], [w / 2, 0, Math.PI / 2], [-w / 2, 0, -Math.PI / 2]]) { const c = M4(cx + a, h - 3, cz + q, r); on('iron').cyl(c, 0, 0, .03, 1.2, 1.2, .1, '#2a2c33', 32, 1, Math.PI / 2).cyl(c, 0, 0, .06, 1.08, 1.08, .1, '#cfc8b4', 32, 1, Math.PI / 2).box(c, 0, .32, .13, .07, .78, .03, '#17181d').box(c, .22, 0, .13, .5, .07, .03, '#17181d'); for (let i = 0; i < 12; i++) on('iron').box(c.clone().multiply(new THREE.Matrix4().makeRotationZ(i * Math.PI / 6)), 0, .92, .12, .05, .16, .02, '#17181d'); }
      }
    } else if (kind === 'border' || kind === 'stone') {
      wall('stone', x, z, w, d, 0, h, 2.2, kind === 'border' ? [.74, .72, .70] : [.84, .80, .74]); sides(x, z, w, d, (a, b, l, n) => { if (flat(a, b, n)) drift(a, b, l, n); }); pillow(cx, cz, w + .12, d + .12, h - .01, .22);
      on('stone').quad([x, h, z + d], [x + w, h, z + d], [x + w, h, z], [x, h, z], [0, 1, 0], [[0, 0], [w, 0], [w, d], [0, d]], [.7, .7, .7]);
    } else if (kind === 'crate' || kind === 'stack' || kind === 'big') {
      const uh = kind === 'big' ? 1.5 : 1; for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) for (let y = 0; y < h - .1; y += uh) crate(M4(x + i + .5 + (y ? R(.02, -.02) : 0), y, z + j + .5, ((i + j) % 2) * Math.PI / 2 + (y ? R(.03, -.03) : 0)), uh, kind === 'big' ? [1.02, .98, .84] : [1.25, 1.02, .78]);
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) if ((i * 3 + j * 5 + x) % 3) pillow(x + i + .5, z + j + .5, .96, .96, h, .055);
    } else if (kind === 'logs') {
      for (let y = 0; y < 4; y++) for (let i = 0; i < 4 - (y % 2); i++) { const zz = -.37 + (i + (y % 2) / 2) * .247, l = L - .06 - R(.12), o = R(.05, -.05); on('bark').cyl(T, o, .125 + y * .225, zz, .122, .118, l, [.9, .82, .75], 12, .7, 0, Math.PI / 2); on('wood').cyl(T, o, .125 + y * .225, zz, .1, .1, l + .008, '#b08a5c', 12, .4, 0, Math.PI / 2); }
      pillow(0, 0, L - .08, .86, .93, .12, T);
    } else if (kind === 'sacks') {
      const g = new THREE.SphereGeometry(1, 14, 10), p = g.attributes.position, f = q => Math.sign(q) * Math.abs(q) ** .55; for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i)) * .25, f(p.getY(i)) * .125, f(p.getZ(i)) * .25); g.computeVertexNormals();
      for (let y = 0; y < 4; y++) for (let i = 0; i < L * 2 - (y % 2); i++) for (const e of [-.25, .25]) on('sack').add(g, T.clone().multiply(M4(-L / 2 + .25 + i * .5 + (y % 2) * .25, .125 + y * .236, e, R(.12, -.12), 0, R(.05, -.05))), ['#8f8266', '#7d7156', '#9a8c6e'][(i + y) % 3], .6); pillow(0, 0, L - .1, .9, .93, .09, T);
    } else if (kind === 'snow') {
      const G = on('snow'), q = new THREE.Vector3(); G.grid(16, 12, (u, a) => { const s = 2 * u - 1, c = 1 - 2 * a, e = Math.max(0, 1 - Math.hypot(Math.abs(s) ** 1.6, Math.abs(c) ** 1.6)); q.set(s * L * .66, 1.12 * step(0, .75, e) * (.8 + .4 * noise(s * 3 + x, c * 3 + z)), c * .72).applyMatrix4(T); return [q.x, q.y - .02, q.z]; }, [1, 1, 1], 2.4);
    } else if (kind === 'well') {
      const m = M4(cx, 0, cz), st = [.9, .87, .82]; on('stone').cyl(m, 0, .3, 0, 1.46, 1.52, .6, st, 24, 2).cyl(m, 0, .86, 0, 1.38, 1.4, .56, st, 24, 2).cyl(m, 0, 1.14, 0, 1.5, 1.5, .12, [1.05, 1.02, .97], 24, 2); on('ice').cyl(m, 0, 1.17, 0, 1.12, 1.12, .08, [.75, .85, .95], 24);
      ring(m, 1.21, 1.18, 1.5, .07); for (let i = 0; i < 4; i++) { const a = i * 1.571 + .8; if (heightAt(cx + Math.cos(a) * 2.2, cz + Math.sin(a) * 2.2) === 0) pillow(cx + Math.cos(a) * 1.5, cz + Math.sin(a) * 1.5, 1.2, 1.2, 0, .14); }
      if (v) { on('stone').cyl(m, 0, 1.9, 0, .22, .36, 1.5, st, 16, 2).cyl(m, 0, 2.72, 0, .8, .25, .24, st, 20, 2).cyl(m, 0, 3, 0, .1, .2, .5, st, 12, 2); pillow(0, 0, 1.35, 1.35, 2.82, .14, m); for (let i = 0; i < 22; i++) { const a = i * .2856, l = R(.75, .2); on('ice').cyl(m, Math.cos(a) * .79, 2.68 - l / 2, Math.sin(a) * .79, .03, .004, l, [1, 1, 1], 5); } }
      else { for (const s of [-1.15, 1.15]) on('wood').box(m, s, 2, 0, .16, 2.6, .16, WOOD[1], .8); on('wood').cyl(m, 0, 2.45, 0, .1, .1, 2.3, WOOD[2], 10, .8, 0, Math.PI / 2).cyl(m, 0, 1.72, .06, .17, .14, .3, WOOD[0], 14, .8); on('iron').cyl(m, 0, 2.15, .06, .012, .012, .7, '#3a3a3e', 6); for (const s of [1, -1]) { const r = m.clone().multiply(M4(0, 3.3, .5 * s, 0, .6 * s)); on('planks').box(r, 0, 0, 0, 3, .06, 1.25, [.5, .4, .33], 1.8); pillow(0, 0, 3.05, 1.28, .03, .2, r); } }
    } else if (kind === 'car' || kind === 'van') vehicle(T, L - .1, kind === 'van', v);
    else if (kind === 'tree') { trees.push([cx, cz, v ? 1.35 : 1.1]); if (v) for (let i = 0; i < 90; i++) { const y = R(7.6, 1.7), r = (9.4 - y) * .285, a = i * 2.4; on('bulb').add(new THREE.SphereGeometry(.045, 6, 5), M4(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r), ['#ffc766', '#ffb040', '#ffd890'][i % 3]); } }
    else { wall('stone', x, z, w, d, 0, h, 2.2, [.86, .83, .78]); on('pave').quad([x, h, z + d], [x + w, h, z + d], [x + w, h, z], [x, h, z], [0, 1, 0], [[x / 2.6, -(z + d) / 2.6], [(x + w) / 2.6, -(z + d) / 2.6], [(x + w) / 2.6, -z / 2.6], [x / 2.6, -z / 2.6]], [.95, .97, 1]); }
  }
  function door(F, x, w, h, c, big) {
    const n = big ? 2 : 1; for (let i = 0; i < n; i++) { const ww = w / n - .02, px = x + (i - (n - 1) / 2) * (w / n), m = F.clone().multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(px, h / 2 + .06, 0)); on('planks').box(m, 0, 0, .03, h, ww, .06, c, 1.5); for (const y of big ? [.4, h - .4] : [.35, h - .4]) on(big ? 'planks' : 'iron').box(F, px, y, .075, ww * .92, big ? .18 : .06, .03, big ? c : '#25262a', 1.5); }
    on('iron').box(F, x + (big ? .12 : w * .38), 1.1, .1, .035, .2, .05, '#8b8478'); on('stone').box(F, x, .06, .2, w + .3, .12, .42, [.8, .78, .75], 2.2); if (!big) on('planks').box(F, x, h * .72, .066, w * .5, .5, .01, '#1c2026', 1);
  }
  function arch(F, x, y, w, h) {
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI); s.lineTo(-w / 2, 0); const o = s.clone(), g = new THREE.ShapeGeometry(s, 16), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / w + .5, p.getY(i) / h); on('stained').add(g, F.clone().multiply(M4(x, y, .03)), [1, 1, 1], 1, false);
    const f = new THREE.Shape(); const b = .16; f.moveTo(-w / 2 - b, -b); f.lineTo(w / 2 + b, -b); f.lineTo(w / 2 + b, h - w / 2); f.absarc(0, h - w / 2, w / 2 + b, 0, Math.PI); f.lineTo(-w / 2 - b, -b); f.holes.push(o); on('stone').add(new THREE.ExtrudeGeometry(f, { depth: .12, bevelEnabled: false, curveSegments: 16 }), F.clone().multiply(M4(x, y, 0)), [1.15, 1.1, 1.0], 2.4); pillow(x, .08, w + .3, .16, y - .0, .08, F);
    for (const q of [-.17, .17]) on('iron').box(F, x + q * w, y + h * .46, .04, .025, h * .92, .02, '#202126'); for (let i = 1; i < 6; i++) on('iron').box(F, x, y + i * h / 6.4, .04, w, .02, .02, '#202126');
  }
  function crate(m, h, c) {
    const a = .485, y = h / 2; c = c.map(v => v * R(1.08, .9)); on('planks').box(m, 0, y, 0, .93, h - .05, .93, c.map(v => v * .86), 1.35); const e = c.map(v => v * .98);
    for (const s of [-1, 1]) for (const t of [-1, 1]) { on('wood').box(m, s * (a - .045), y, t * (a - .045), .1, h - .012, .1, e, .9); for (const q of [.055, h - .055]) { on('wood').box(m, 0, q, t * (a - .04), .8, .1, .085, e, .9).box(m, s * (a - .04), q, 0, .085, .1, .8, e, .9); } }
    for (const [r, s] of [[0, 1], [Math.PI, 1], [Math.PI / 2, -1], [-Math.PI / 2, -1]]) on('wood').box(m.clone().multiply(M4(0, y, 0, r)).multiply(new THREE.Matrix4().makeRotationZ(s * Math.atan2(h - .2, .8)).setPosition(0, 0, a - .035)), 0, 0, 0, Math.hypot(.72, h - .28), .085, .04, e, .9);
  }
  function ring(m, y, r0, r1, h) { const q = new THREE.Vector3(); on('snow').grid(40, 5, (u, v) => { const a = -u * 6.2832, r = lerp(r1 + .02, r0, v), e = 1 - Math.abs(2 * v - 1) ** 4; q.set(Math.cos(a) * r, y + h * e * (.5 + noise(Math.cos(a) * 3, Math.sin(a) * 3 + 9)), Math.sin(a) * r).applyMatrix4(m); return [q.x, q.y, q.z]; }, [1, 1, 1], 2.4); }
  // Fahrzeuge: Seitenlinie mit Radkästen, in die Breite gezogen, Front zeigt nach -x
  function vehicle(T, l, van, v) {
    const c = van ? ['#a9b0b8', '#b88a2c'][v] : ['#6d1f1c', '#2f4a66', '#3c4f40'][v], f = -l / 2, b = l / 2, wx = [f + l * .19, b - l * .2], wr = van ? .37 : .33, wd = van ? 1.86 : 1.74, ex = (P, w, bev, k = 0) => { const g = new THREE.ExtrudeGeometry(P, { depth: w - 2 * bev, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 3, curveSegments: 14 }); g.translate(0, 0, -(w - 2 * bev) / 2); if (k) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1 - k * Math.max(0, p.getY(i) - .82))); g.computeVertexNormals(); } return g; };
    const poly = P => { const s = new THREE.Shape(); P.forEach((p, i) => p.length > 2 ? s.quadraticCurveTo(...p) : i ? s.lineTo(...p) : s.moveTo(...p)); return s; };
    const under = s => { s.lineTo(wx[1] + wr + .06, .28); s.absarc(wx[1], .36, wr + .07, -.2, Math.PI + .2, false); s.lineTo(wx[0] + wr + .06, .28); s.absarc(wx[0], .36, wr + .07, -.2, Math.PI + .2, false); return s; };
    if (van) {
      on('paint').add(ex(under(poly([[f + .02, .3], [f, .85], [f + .08, 1.1], [f + .62, 1.95], [f + .75, 2.12, f + 1, 2.14], [b - .12, 2.16], [b, 2.14, b, 2.0], [b, .32]])), wd, .07), T, c);
      const g = T.clone(); on('glass').add(ex(poly([[f + .13, 1.2], [f + .56, 1.9], [f + .62, 1.9], [f + .62, 1.2]]), wd - .24, .01), g.clone().multiply(M4(-.035, .01, 0)), [1, 1, 1]); for (const s of [-1, 1]) on('glass').add(new THREE.ShapeGeometry(poly([[f + .32, 1.2], [f + .7, 1.85], [f + 1.25, 1.85], [f + 1.25, 1.2]])), T.clone().multiply(M4(0, 0, s * (wd / 2 + .004), 0)).multiply(s < 0 ? new THREE.Matrix4().makeScale(1, 1, -1) : new THREE.Matrix4()), [1, 1, 1]);
      for (const s of [-1, 1]) { for (const q of [f + 1.38, f + 1.42 + l * .3]) on('dark').box(T, q, 1.22, s * wd / 2, .012, 1.65, .012, '#14151a'); on('dark').box(T, f + 1.42 + l * .15, 1.1, s * wd / 2, l * .3, .012, .012, '#14151a').box(T, 0, .55, s * wd / 2, l * .5, .1, .03, '#1d1e22'); }
      pillow(.35, 0, l - 1.15, wd - .08, 2.13, .15, T);
    } else {
      on('paint').add(ex(under(poly([[f + .03, .3], [f, .62], [f + .06, .76, f + .25, .78], [f + l * .27, .88], [b - l * .15, .92], [b - .05, .86, b, .7], [b - .01, .34]])), wd, .07), T, c);
      const g0 = f + l * .25, g1 = b - l * .1; on('glass').add(ex(poly([[g0, .86], [g0 + .55, 1.34], [g0 + .7, 1.38], [g1 - .62, 1.38], [g1 - .48, 1.35], [g1, .9]]), wd - .1, .04, .38), T, [1, 1, 1]); on('paint').add(ex(poly([[g0 + .58, 1.355], [g0 + .75, 1.42], [g1 - .7, 1.42], [g1 - .52, 1.36]]), wd - .2, .03, .38), T, c);
      for (const s of [-1, 1]) { const zt = s * (wd / 2 - .08), P = (x0, x1, lean) => on('paint').box(T.clone().multiply(M4((x0 + x1) / 2, 1.12, zt * .955, 0, -s * .33, 0)).multiply(new THREE.Matrix4().makeRotationZ(-lean)), 0, 0, 0, .07, .58, .035, c); P(g0 + .05, g0 + .6, .82); P((g0 + g1) / 2 + .05, (g0 + g1) / 2 + .05, 0); P(g1 - .5, g1 - .02, -.72); for (const q of [g0 + .5, (g0 + g1) / 2 + .05]) on('dark').box(T, q, .62, s * (wd / 2 + .001), .01, .5, .01, '#101116'); on('dark').box(T, (g0 + g1) / 2 - .15, .76, s * (wd / 2 + .01), .16, .025, .025, '#a8adb5').box(T, g0 + .32, .98, s * (wd / 2 + .06), .1, .12, .18, '#17181c'); }
      pillow((g0 + g1) / 2 + .03, 0, g1 - g0 - 1.2, wd - .3, 1.4, .1, T); pillow(f + l * .14, 0, l * .19, wd - .22, .83, .06, T); pillow(b - l * .06, 0, l * .08, wd - .3, .9, .06, T);
    }
    on('dark').box(T, f - .01, .42, 0, .12, .18, wd - .1, '#1b1c20').box(T, b + .01, .45, 0, .12, .18, wd - .1, '#1b1c20').box(T, 0, .3, 0, l - 1.1, .16, wd - .3, '#0e0f12').box(T, f - .012, .62, 0, .04, .14, wd * .4, '#121317').box(T, b + .07, .5, 0, .01, .11, .5, '#cfd2d6').box(T, f - .075, .45, 0, .01, .11, .5, '#cfd2d6');
    for (const s of [-1, 1]) { on('lamp').box(T, f + .015, van ? .82 : .66, s * (wd / 2 - .24), .06, .14, .3, '#dfe4ea').box(T, b - .015, van ? .95 : .72, s * (wd / 2 - .17), .06, van ? .34 : .14, .2, '#6e1410'); for (const a of wx) { on('dark').cyl(T, a, wr, s * (wd / 2 - .12), wr, wr, .22, '#131417', 26, 1, Math.PI / 2); on('iron').cyl(T, a, wr, s * (wd / 2 - .1), wr * .62, wr * .62, .2, '#7c828b', 20, 1, Math.PI / 2).cyl(T, a, wr, s * (wd / 2 - .09), wr * .2, wr * .2, .2, '#3a3d44', 12, 1, Math.PI / 2); for (let i = 0; i < 5; i++) on('dark').box(T.clone().multiply(new THREE.Matrix4().makeRotationZ(i * 1.2566).setPosition(a, wr, s * (wd / 2 + .003))), 0, wr * .42, 0, .05, .1, .005, '#1a1b1f'); } }
  }
  // Geländer der Terrasse, Laternen
  for (let i = 0; i < 5; i++) on('wood').box(null, 57.1 + i * 1.45, 1.85, 44.1, .09, .5, .09, WOOD[1], .8); on('wood').box(null, 60, 2.1, 44.1, 5.9, .07, .1, WOOD[1], .8);
  const glows = [];
  for (const [x, z] of [[9.4, 24], [24.4, 28.5], [38.6, 25.4], [51.4, 29.4], [33.5, 41.4], [41, 35.4], [56.4, 35.5], [63.4, 14.3], [50.7, 7.3], [29.6, 10.4], [24, 11.5], [70.6, 30], [21.5, 28.6]]) {
    const m = M4(x, 0, z), i = on('iron'), c = '#1c1e22'; i.cyl(m, 0, .25, 0, .06, .11, .5, c, 10).cyl(m, 0, 1.9, 0, .035, .05, 3.3, c, 10).cyl(m, 0, .54, 0, .08, .08, .06, c, 10).cyl(m, 0, 3.5, 0, .1, .04, .12, c, 8).cyl(m, 0, 4.08, 0, .03, .22, .2, c, 6).cyl(m, 0, 4.22, 0, .015, .03, .12, c, 6); for (let k = 0; k < 6; k++) { const a = k * 1.047; i.cyl(m, Math.cos(a) * .15, 3.78, Math.sin(a) * .15, .009, .008, .42, c, 4); } on('bulb').cyl(m, 0, 3.76, 0, .075, .055, .26, '#ffc070', 8); on('pane').cyl(m, 0, 3.77, 0, .145, .115, .4, [1, 1, 1], 6); pillow(0, 0, .34, .34, 4.1, .07, m); glows.push([x, 3.76, z]);
  }

  glows.push(...lamps);

  // ---- Materialien und Netze ----
  const std = (o, d) => dress(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), d || {}), pane = glass => tex(canvas(128, 160, g => { const q = g.createLinearGradient(0, 0, 0, 160); q.addColorStop(0, glass ? '#a8662a' : '#d98a3c'); q.addColorStop(.55, glass ? '#c47e34' : '#f0b060'); q.addColorStop(1, '#7a4418'); g.fillStyle = q; g.fillRect(0, 0, 128, 160); if (glass) { for (let i = 0; i < 90; i++) { g.fillStyle = `hsla(${[28, 40, 14, 205, 350][i % 5]},${R(75, 45)}%,${R(52, 24)}%,.55)`; g.fillRect(R(128) & ~15, R(160) & ~15, 16, 16); } } else { for (const s of [0, 1]) for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(${i % 2 ? '236,214,182' : '150,110,76'},.5)`; const w = 5.5 - i * .15; g.beginPath(); const x = s ? 128 - i * 5 : i * 5; g.moveTo(x, 0); g.lineTo(x + (s ? -w : w), 0); g.lineTo(x + (s ? -w * .4 : w * .4) * (1 - i / 9), 160); g.lineTo(s ? 128 : 0, 160); g.fill(); } g.fillStyle = 'rgba(40,22,12,.75)'; g.fillRect(50, 118, 9, 42); g.beginPath(); g.ellipse(54, 108, 15, 17, 0, 0, 7); g.fill(); } }));
  const litM = t => new THREE.MeshStandardMaterial({ color: 0x201408, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .95, roughness: .12 });
  // Lampenschein in den Häusern: ohne echte Lichter, nur als Aufhellung im Material
  const glow = `vec3 ld; float lg = 0.; ${lamps.map(q => `ld = vec3(${q.map(v => v.toFixed(2))}) - vWp; if (ld.y > -.2 && ld.y < 2.6) lg += 1. / (1. + dot(ld, ld) * .3);`).join(' ')} diffuseColor.rgb *= 1. + vec3(1.5, .95, .42) * lg;`;
  const mats = {
    inner: () => stuff('putz', { rough: .95, bump: .9, vary: .3, extra: glow }), floor: () => stuff('bretter', { rough: .72, bump: 1.2, vary: .3, extra: glow }), beam: () => stuff('balken', { rough: .82, bump: 1.4, vary: .22, extra: glow }), // innen, ohne Schnee
    plaster: () => stuff('putz', { rough: .95, bump: 1.3, vary: .28 }), stone: () => stuff('stein', { color: 0xd2d2d6, rough: .9, bump: 1.4, snow: .45, vary: .3 }), wood: () => stuff('balken', { rough: .82, bump: 1.6, vary: .22, snow: .2 }), planks: () => stuff('bretter', { rough: .85, bump: 1.4, vary: .22, snow: .3 }), brick: () => stuff('ziegel', { rough: .92, bump: 0, snow: .35 }),
    snow: () => stuff('schnee', { rough: .78, bump: 1.1, vary: .06, color: new THREE.Color(1.55, 1.62, 1.74) }), pave: () => stuff('pflaster', { rough: .8, snow: .72, vary: .25 }), bark: () => stuff('rinde', { rough: .95, bump: 0, vary: .2 }), slate: () => std({ color: 0x3a4048, roughness: .7 }, { snow: 0, vary: .4, extra: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8,.85,.92), smoothstep(.4,.6, fb(vec2(atan(vWp.x-48., vWp.z-3.5)*2.2, vWp.y*.9))) * .85);' }),
    paint: () => std({ roughness: .34, metalness: .35, envMapIntensity: 1.2 }, { snow: .3, vary: .12, extra: 'float dirt = smoothstep(.95, .25, vWp.y + (fb(vWp.xz*3.+vWp.y*2.)-.5)*.6); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36,.37,.39), dirt * .5);' }), dark: () => std({ roughness: .8 }, { snow: .1 }), lamp: () => std({ roughness: .15, metalness: .1 }), iron: () => std({ roughness: .5, metalness: .65 }, { snow: .1 }), sack: () => std({ roughness: .98 }, { snow: .3, vary: .4, extra: 'diffuseColor.rgb *= .86 + .28 * vn(vec2(vWp.x + vWp.z, vWp.y) * 60.);' }),
    glass: () => new THREE.MeshStandardMaterial({ color: 0x0d1218, roughness: .06, metalness: .55, envMapIntensity: 1.35 }), lit: () => litM(pane(false)), stained: () => litM(pane(true)), bulb: () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), pane: () => new THREE.MeshStandardMaterial({ color: 0xffd9a0, transparent: true, opacity: .22, roughness: .1, depthWrite: false }), ice: () => new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xc4dcf2, roughness: .08, metalness: .1, transparent: true, opacity: .62, envMapIntensity: 1.4 }),
  };
  for (const k in Q) if (Q[k].p.length) add(Q[k].mesh(mats[k](), !['lit', 'glass', 'stained', 'bulb', 'pane', 'ice'].includes(k)));

  const gm = new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2).translate(W / 2, 0, D / 2), gu = gm.attributes.uv, gp = gm.attributes.position; for (let i = 0; i < gu.count; i++) gu.setXY(i, gp.getX(i) / 3.1, -gp.getZ(i) / 3.1); const ground = new THREE.Mesh(gm, groundMaterial(info)); ground.receiveShadow = true; add(ground);
  const [LG, H] = land(), lm = LG.mesh(dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), { vary: .14, extra: 'float hi = smoothstep(14., 50., vWp.y), rk = smoothstep(.12, -.10, vWn.y - .66 + (fb(vWp.xz * .11 + vWp.y * .04) - .5) * .75 + (fb(vWp.xz * .5) - .5) * .25) * hi; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13,.145,.175) * (.6 + fb(vWp.xy * .3)), rk);' }), false); add(lm);

  // Bäume: im Dorf genau, im Wald ringsum vereinfacht
  const bt = branchTex(), bm = dress(new THREE.MeshStandardMaterial({ map: bt, vertexColors: true, side: THREE.DoubleSide, alphaTest: .34, roughness: .95, alphaToCoverage: !LOW }), { vary: .3 }), fm = dress(new THREE.MeshStandardMaterial({ map: bt, vertexColors: true, side: THREE.DoubleSide, alphaTest: .12, roughness: .95 }), { vary: .3 }), tm = mats.bark(), O = new THREE.Object3D();
  const plant = (L, full) => { const [g, t] = firGeo(full); for (const [q, m] of [[g, full ? bm : fm], [t, tm]]) { const I = new THREE.InstancedMesh(q, m, L.length); L.forEach(([x, z, s, y = 0], i) => { O.position.set(x, y, z); O.rotation.y = i * 2.3; O.scale.set(s, s * (full ? 1 : R(1.15, .9)), s); O.updateMatrix(); I.setMatrixAt(i, O.matrix); }); I.castShadow = I.receiveShadow = full; I.frustumCulled = false; add(I); } };
  plant(trees, true);
  const wood = []; for (let i = 0; i < (LOW ? 300 : 900); i++) { const a = R(6.283), r = 1.12 + R() ** 1.5 * 1.15, x = W / 2 + Math.cos(a) * W * .62 * r, z = D / 2 + Math.sin(a) * D * .78 * r; if (x > -4 && x < W + 4 && z > -4 && z < D + 4 || fbm(x * .06, z * .06, 2) < .3) continue; wood.push([x, z, R(2, .95), H(x, z) - .2]); } plant(wood, false);
  const gt = tex(canvas(64, 64, g => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 31); q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(.25, 'rgba(255,255,255,.28)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); })); for (const p of glows) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: 0xff9a40, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .4 })); s.position.set(...p); s.scale.setScalar(1.5); add(s); }
  return { chimneys };
}
