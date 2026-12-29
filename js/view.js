// Darstellung: baut das Dorf aus map.js, zeigt Figuren, Waffe in der Hand und Effekte.
import * as THREE from './three.js';
import { W, D, H, KINDS, rects, SITES, heightAt, rayMap } from './map.js';
import { WEAPONS, KNIFE, SMOKE, dirOf } from './sim.js';
import * as A from './art.js';
const { R, Kit, tex } = A;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class Quads {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  quad(a, b, c, d, n, uv, col = [1, 1, 1], low = col) { // a,b unten; c,d oben
    const P = [a, b, c, a, c, d], U = [uv[0], uv[1], uv[2], uv[0], uv[2], uv[3]], C = [low, low, col, low, col, col];
    for (let i = 0; i < 6; i++) { this.p.push(...P[i]); this.n.push(...n); this.u.push(...U[i]); this.c.push(...C[i]); }
  }
  tri(a, b, c, n, uv, col = [1, 1, 1]) { for (const [p, u] of [[a, uv[0]], [b, uv[1]], [c, uv[2]]]) { this.p.push(...p); this.n.push(...n); this.u.push(...u); this.c.push(...col); } }
  mesh(mat) { const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; }
}
// Vier Seitenflächen eines Quaders: f(a, b, Länge, Normale), a nach b von links nach rechts gesehen
const sides = (x, z, w, d, f) => { f([x, z + d], [x + w, z + d], w, [0, 0, 1]); f([x + w, z + d], [x + w, z], d, [1, 0, 0]); f([x + w, z], [x, z], w, [0, 0, -1]); f([x, z], [x, z + d], d, [-1, 0, 0]); };

function buildWorld(scene) {
  const lam = (t, o = {}) => new THREE.MeshLambertMaterial({ map: t, vertexColors: true, ...o });
  const [fc, fl] = A.facade(), face = new Quads(), stone = new Quads(), planks = new Quads(), crate = new Quads(), snow = new Quads();
  const props = new Kit(.02), ice = new Kit(0), chimneys = [], tint = [[1, 1, 1], [1, .9, .78], [.86, .93, 1], [1, .84, .8]];
  const white = '#f3f8ff';
  const wall = (Q, x, z, w, d, y0, y1, m, col = [1, 1, 1]) => {
    sides(x, z, w, d, (a, b, l, n) => Q.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], n, [[0, y0 / m], [l / m, y0 / m], [l / m, y1 / m], [0, y1 / m]], col, y0 === 0 ? col.map(v => v * .72) : col));
    Q.quad([x, y1, z + d], [x + w, y1, z + d], [x + w, y1, z], [x, y1, z], [0, 1, 0], [[0, 0], [w / m, 0], [w / m, d / m], [0, d / m]], col);
  };
  const roof = (x, z, w, d, y, o = .55, steep = .78) => {
    const alongX = w >= d, len = (alongX ? w : d) / 2 + o, half = (alongX ? d : w) / 2 + o, rise = Math.min(5, half * steep), cx = x + w / 2, cz = z + d / 2, y0 = y - o * steep * .9, th = .34;
    const P = (l, s, h) => alongX ? [cx + l, h, cz + s] : [cx - s, h, cz + l], N = (l, s, h) => alongX ? [l, h, s] : [-s, h, l], k = Math.hypot(half, rise), uv = [[0, 0], [len, 0], [len, k / 2], [0, k / 2]];
    for (const s of [1, -1]) {
      const n = N(0, s * rise / k, half / k), a = -len * s, b = len * s;
      snow.quad(P(a, half * s, y0 + th), P(b, half * s, y0 + th), P(b, 0, y0 + rise + th), P(a, 0, y0 + rise + th), n, uv);
      snow.quad(P(a, half * s, y0), P(b, half * s, y0), P(b, half * s, y0 + th), P(a, half * s, y0 + th), N(0, s, 0), uv, [.86, .92, 1]);
      planks.quad(P(b, half * s, y0), P(a, half * s, y0), P(a, 0, y0 + rise), P(b, 0, y0 + rise), n.map(v => -v), [[0, 0], [len, 0], [len, 2], [0, 2]], [.5, .5, .55]);
      for (const e of [1, -1]) { const f = [P(e * len, half * s, y0), P(e * len, half * s, y0 + th), P(e * len, 0, y0 + rise + th), P(e * len, 0, y0 + rise)], g = s * e > 0 ? f : [f[3], f[2], f[1], f[0]]; snow.quad(g[0], g[3], g[2], g[1], N(e, 0, 0), uv, [.9, .95, 1]); }
      for (let l = -len + .3; l < len; l += R(.9, .3)) { const h = R(.6, .12); ice.cyl('#cfe6ff', .035, .003, h, P(l, half * s * .985, y0 - h / 2 + .03), undefined, 4); }
    }
    const hw = half - o, gy = y0 + (o / half) * rise;
    for (const e of [1, -1]) planks.tri(P(e * (len - o), -hw * e, gy), P(e * (len - o), hw * e, gy).map((v, i, q) => v), P(e * (len - o), 0, y0 + rise), N(e, 0, 0), [[0, 0], [hw, 0], [hw / 2, rise / 2]]);
    return { P, half, len, top: y0 + rise };
  };
  const at = (x, z, rot, y = 0) => { props.base = new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z); };
  const fir = (x, z, s, k = props) => { k.base = new THREE.Matrix4().makeScale(s, s, s).setPosition(x, 0, z); k.cyl('#4a3326', .16, .22, 1.4, [0, .7, 0], [], 6); for (let i = 0; i < 5; i++) { const y = 1.25 + i * .95, r = 1.5 - i * .27; k.cyl(i % 2 ? '#2f5a4a' : '#285044', .08, r, 1.35, [0, y + .5, 0], [0, i, 0], 9); k.cyl(white, .06, r * .72, .85, [0, y + .8, 0], [0, i + .4, 0], 9); } k.base = null; };

  for (const [x, z, w, d, kind, v = 0] of rects) {
    const h = KINDS[kind], cx = x + w / 2, cz = z + d / 2, X = w >= d, L = Math.max(w, d), rot = X ? 0 : Math.PI / 2;
    if (kind === 'house') {
      let q = x * 7 + z * 3 + v;
      sides(x, z, w, d, (a, b, l, n) => {
        const seg = Math.max(1, Math.round(l / 4));
        for (let i = 0; i < seg; i++) {
          const t = (l < 3 ? [1, 4] : v === 3 ? [5, 6, 5, 0] : [0, 1, 3, 2, 4, 1, 3])[(q++ * 5) % (l < 3 ? 2 : v === 3 ? 4 : 7)], u = (t % 4) / 4, vv = t < 4 ? .5 : 0, e = .001, m = (k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)], p = m(i / seg), r = m((i + 1) / seg);
          face.quad([p[0], 0, p[1]], [r[0], 0, r[1]], [r[0], h, r[1]], [p[0], h, p[1]], n, [[u + e, vv + e], [u + .25 - e, vv + e], [u + .25 - e, vv + .5 - e], [u + e, vv + .5 - e]], tint[v]);
        }
      });
      const r = roof(x, z, w, d, h);
      if (Math.min(w, d) > 4) { const p = r.P(r.len * R(.5, -.5), r.half * .45, r.top - .2); at(p[0], p[2], 0, p[1]); props.box('#8b5046', .8, 2.4, .8, [0, 0, 0]).box('#5e3630', .95, .2, .95, [0, 1.2, 0]).box(white, .9, .16, .9, [0, 1.36, 0]); chimneys.push([p[0], p[1] + 1.5, p[2]]); }
    } else if (kind === 'church' || kind === 'tower') {
      wall(stone, x, z, w, d, 0, h, 4, [1, .97, .92]);
      if (kind === 'church') {
        roof(x, z, w, d, h, .5, 1.1);
        for (let i = 0; i < 3; i++) { at(x + 1.8 + i * 3.2, z + d + .02, 0); props.box('#5c4a3c', 1.3, 2.6, .12, [0, 4.4, 0]).cyl('#5c4a3c', .65, .65, .12, [0, 5.7, 0], [Math.PI / 2], 16); for (const [c, q] of [['#ffb84d', -.28], ['#ff8d3a', .28]]) props.box(c, .46, 2.4, .1, [q, 4.4, .05]); }
      } else {
        at(cx, cz, 0, h); props.box('#7d8596', w + .5, .4, d + .5, [0, 0, 0]).cyl('#3b4a63', .1, 3.5, 6, [0, 3.2, 0], [0, Math.PI / 4], 4).cyl(white, .06, 2.4, 4, [0, 4.35, 0], [0, Math.PI / 4], 4).box('#e2b64a', .12, 1.4, .12, [0, 6.8, 0]).box('#e2b64a', .7, .12, .12, [0, 7, 0]);
        for (const [a, q, r] of [[0, d / 2, 0], [w / 2, 0, Math.PI / 2], [-w / 2, 0, -Math.PI / 2]]) { at(cx + a, cz + q, r, h - 3); props.cyl('#f4efe0', 1.1, 1.1, .12, [0, 0, 0], [Math.PI / 2], 20).box('#1a1c26', .09, .8, .05, [0, .32, .09]).box('#1a1c26', .55, .09, .05, [.22, 0, .09]); }
      }
      props.base = null;
    } else if (kind === 'border' || kind === 'stone') {
      wall(stone, x, z, w, d, 0, h, 4); for (let i = 0; i < L; i += 2) { at(X ? x + Math.min(i + 1, L - .5) : cx, X ? cz : z + Math.min(i + 1, L - .5), rot, h); props.box(white, Math.min(2.02, L), R(.3, .2), 1.16, [0, .08, 0]); }
    } else if (kind === 'crate' || kind === 'stack') {
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) for (let y = 0; y < h; y++) wall(crate, x + i + .01, z + j + .01, .98, .98, y, y + .99, .99, [1, .93 + ((i + j + y) % 2) * .1, .9]);
      at(cx, cz, 0, h); props.box(white, w - .12, .09, d - .12, [0, .01, 0]);
    } else if (kind === 'logs') {
      at(cx, cz, rot); const n = 4; for (let y = 0; y < n; y++) for (let i = 0; i < 4 - (y % 2); i++) { const zz = -.37 + (i + (y % 2) / 2) * .247; props.cyl(y % 3 ? '#6b452c' : '#7d5335', .122, .122, L - .06 - R(.08), [R(.03), .125 + y * .225, zz], [0, 0, Math.PI / 2], 8).cyl('#d9ab72', .095, .095, L - .02, [0, .125 + y * .225, zz], [0, 0, Math.PI / 2], 8); }
      props.box(white, L - .1, .12, .9, [0, .97, 0]);
    } else if (kind === 'sacks') {
      at(cx, cz, rot); for (let y = 0; y < 4; y++) for (let i = 0; i < L * 2 - (y % 2); i++) for (const q of [-.25, .25]) props.box(['#a79878', '#978865', '#b3a588'][(i + y) % 3], .47, .23, .48, [-L / 2 + .25 + i * .5 + (y % 2) * .25, .125 + y * .24, q], [0, R(.08, -.08), 0]); props.box(white, L - .2, .07, .8, [0, .98, 0]);
    } else if (kind === 'snow') {
      at(cx, cz, rot); props.ball('#e6effb', .5, 1, [0, .5, 0], [], L).box(white, L * .94, .8, .9, [0, .4, 0], [0, .05, 0]).box('#dce8f8', L, .45, 1, [0, .22, 0]);
    } else if (kind === 'well') {
      at(cx, cz, 0); props.cyl('#8f96a6', 1.48, 1.55, .5, [0, .25, 0], [], 12).cyl('#a5abb9', 1.38, 1.4, .6, [0, .8, 0], [], 12).cyl(white, 1.46, 1.46, .14, [0, 1.14, 0], [], 12).cyl('#7fb6e6', 1.12, 1.12, .06, [0, 1.2, 0], [], 12);
      if (v) props.cyl('#8f96a6', .25, .4, 1.6, [0, 1.9, 0], [], 8).cyl(white, .75, .3, .3, [0, 2.7, 0], [], 10).ball('#a9def9', .28, 1.4, [0, 3, 0]); // zugefrorener Marktbrunnen
      else { for (const s of [-1.15, 1.15]) props.box('#5b3a26', .16, 2.4, .16, [s, 1.9, 0]); props.cyl('#5b3a26', .09, .09, 2.3, [0, 2.4, 0], [0, 0, Math.PI / 2], 8).box('#4c2f20', 3.1, .1, 1.3, [0, 3.35, .5], [.6]).box('#4c2f20', 3.1, .1, 1.3, [0, 3.35, -.5], [-.6]).box(white, 3.1, .16, 1.25, [0, 3.48, .52], [.6]).box(white, 3.1, .16, 1.25, [0, 3.48, -.52], [-.6]).cyl('#6d7484', .16, .13, .3, [0, 1.75, 0]); }
    } else if (kind === 'car' || kind === 'van') {
      const van = kind === 'van', c = van ? ['#c9d1dc', '#d8a23a'][v] : ['#b23a32', '#3c6ea8', '#4d7a55'][v], l = L - .1, hh = van ? 2.15 : .9;
      at(cx, cz, rot); props.box(c, l, hh - .35, 1.86, [0, .35 + (hh - .35) / 2, 0]).box('#20222b', l + .04, .2, 1.9, [0, .42, 0]);
      if (van) props.box('#26364f', .06, .75, 1.55, [-l / 2 - .01, 1.55, 0]).box('#26364f', 1, .6, 1.9, [-l / 2 + .75, 1.6, 0]).box('#8d2f2a', l * .55, .16, 1.9, [l * .18, 1.15, 0]);
      else props.box('#26364f', l * .52, .5, 1.62, [.1, 1.12, 0]).box(c, l * .46, .1, 1.6, [.1, 1.38, 0]).box(c, .1, .5, 1.66, [.15, 1.12, 0]);
      for (const a of [-l * .31, l * .31]) for (const s of [-.86, .86]) props.cyl('#17181f', .36, .36, .24, [a, .36, s], [Math.PI / 2], 12).cyl('#9aa3b5', .18, .18, .26, [a, .36, s], [Math.PI / 2], 8);
      for (const s of [-.62, .62]) props.box('#fff2c2', .06, .17, .3, [-l / 2 - .01, .72, s]).box('#d6342c', .06, .17, .26, [l / 2 + .01, .72, s]);
      props.box(white, van ? l - .1 : l * .5, .16, van ? 1.8 : 1.55, [van ? 0 : .1, van ? 2.22 : 1.47, 0]); if (!van) props.box(white, l * .2, .1, 1.6, [-l * .37, .93, 0]).box(white, l * .14, .1, 1.6, [l * .41, .93, 0]);
    } else if (kind === 'tree') { fir(cx, cz, v ? 1.35 : 1.1); if (v) for (let i = 0; i < 46; i++) { const y = R(6.6, 2.2), r = (7.6 - y) * .33, a = i * 2.4; props.ball(['#ffd24a', '#ff5a3c', '#5ab8ff'][i % 3], .085, 1, [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]); } }
    else { wall(stone, x, z, w, d, 0, h, 2, [.95, .95, 1]); at(cx, cz, 0, h); if (kind === 'deck') props.box('#e9f1fb', w - .5, .03, d - .5, [0, 0, 0]); }
    props.base = null;
  }
  // Geländer der Terrasse, Laternen, Wimpel
  at(57, 44.1, 0, 1.6); for (let i = 0; i < 5; i++) props.box('#4c2f20', .08, .5, .08, [i * 1.45 + .1, .25, 0]); props.base = null;
  const glows = [];
  for (const [x, z] of [[9.4, 24], [24.4, 28.5], [38.6, 25.4], [51.4, 29.4], [33.5, 41.4], [41, 35.4], [56.4, 35.5], [63.4, 14.3], [50.7, 7.3], [29.6, 10.4], [24, 11.5], [70.6, 30], [21.5, 28.6]]) { at(x, z, 0); props.cyl('#23262f', .05, .07, 3.6, [0, 1.8, 0], [], 8).box('#23262f', .34, .06, .34, [0, 3.55, 0]).box('#ffcf73', .24, .34, .24, [0, 3.76, 0]).cyl('#23262f', .03, .28, .2, [0, 4.03, 0], [0, Math.PI / 4], 4).cyl(white, .02, .22, .12, [0, 4.12, 0], [0, Math.PI / 4], 4); glows.push([x, 3.75, z]); }
  props.base = null;
  // Wald außerhalb
  const wood = new Kit(0); for (let i = 0; i < 210; i++) { const a = R(6.283), r = R(1.75, 1.1); const x = W / 2 + Math.cos(a) * W * .62 * r, z = D / 2 + Math.sin(a) * D * .72 * r; if (x > -3 && x < W + 3 && z > -3 && z < D + 3) continue; fir(x, z, R(2.1, 1.2), wood); }

  const add = m => (scene.add(m), m);
  const atlas = tex(fc), lit = tex(fl);
  add(face.mesh(lam(atlas, { emissiveMap: lit, emissive: 0xffffff, emissiveIntensity: .85 })));
  add(stone.mesh(lam(tex(A.stoneTex(), 1)))); add(planks.mesh(lam(tex(A.plankTex(), 1)))); add(crate.mesh(lam(tex(A.crateTex(), 1))));
  add(snow.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xf6faff })));
  add(props.build()); const fo = wood.build(false); add(fo);
  const ic = ice.build(false); ic.children[0].material = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .8 }); add(ic);
  const detail = tex(A.snowDetail(), 1); detail.colorSpace = THREE.NoColorSpace;
  const ways = tex(A.wayMask()), cob = tex(A.cobbles(), 1); ways.colorSpace = THREE.NoColorSpace;
  const gm = new THREE.MeshLambertMaterial({ map: tex(A.groundTex()) });
  gm.onBeforeCompile = s => { s.uniforms.det = { value: detail }; s.uniforms.ways = { value: ways }; s.uniforms.cob = { value: cob }; s.fragmentShader = 'uniform sampler2D det, ways, cob;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n float dt = texture2D(det, vMapUv * vec2(30.4, 20.8)).r * .6 + texture2D(det, vMapUv * vec2(7.6, 5.2)).r * .4; diffuseColor.rgb *= .5 + dt * .66; vec3 cb = texture2D(cob, vMapUv * vec2(76./4.2, 52./4.2)).rgb; float wm = texture2D(ways, vMapUv).r; float mk = step(1.5, diffuseColor.r / max(.02, diffuseColor.b)); diffuseColor.rgb = mix(diffuseColor.rgb, cb * mix(vec3(1.), diffuseColor.rgb * 1.6, mk), smoothstep(.3, .62, wm + (dt - .75) * .5) * .92);'); };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2).translate(W / 2, 0, D / 2), gm); ground.receiveShadow = true; add(ground);
  const far = new THREE.Mesh(new THREE.RingGeometry(1, 260, 48).rotateX(-Math.PI / 2).translate(W / 2, -.06, D / 2), new THREE.MeshLambertMaterial({ color: 0xe6eefa })); add(far);
  const mtex = tex(A.mountains()); mtex.wrapS = THREE.RepeatWrapping;
  const mo = new THREE.Mesh(new THREE.CylinderGeometry(240, 240, 84, 64, 1, true).translate(W / 2, 36, D / 2), new THREE.MeshBasicMaterial({ map: mtex, side: THREE.BackSide, transparent: true, fog: false })); add(mo);
  const gt = tex(A.flakeTex()); for (const p of glows) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: 0xffa23c, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .55 })); s.position.set(...p); s.scale.setScalar(1.7); add(s); }
  return { chimneys };
}

export class View {
  constructor(cv) {
    A.initMaterials();
    const r = this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.2; r.autoClear = false;
    const s = this.scene = new THREE.Scene(); s.fog = new THREE.Fog(0xcddcf2, 45, 230);
    this.cam = new THREE.PerspectiveCamera(74, 1, .06, 600); this.cam.rotation.order = 'YXZ';
    this.sunDir = new THREE.Vector3(-.62, .62, .6).normalize();
    const sun = this.sun = new THREE.DirectionalLight(0xffdcae, 3.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 150 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .035; s.add(sun, sun.target);
    s.add(new THREE.HemisphereLight(0xb9d2ff, 0xc3cfe8, 1.75));
    const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { sun: { value: this.sunDir } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'varying vec3 d; uniform vec3 sun; void main(){ vec3 n = normalize(d); float h = clamp(n.y*1.6,0.,1.), k = max(dot(n,sun),0.); vec3 c = mix(vec3(.93,.83,.76), vec3(.28,.50,.80), pow(h,.55)); c += vec3(1.,.66,.32)*(pow(k,6.)*.35 + pow(k,90.)*.6) + vec3(1.)*smoothstep(.9985,.9992,k); gl_FragColor = vec4(c,1.); }' }));
    this.sky = sky; s.add(sky);
    this.world = buildWorld(s);
    // Waffe in der Hand bekommt eine eigene Szene, damit sie nie in Wänden steckt
    const v = this.vs = new THREE.Scene(); this.vc = new THREE.PerspectiveCamera(56, 1, .01, 10);
    this.vsun = new THREE.DirectionalLight(0xffdcae, 2.6); v.add(this.vsun, new THREE.HemisphereLight(0xb9d2ff, 0xc3cfe8, 1.6)); this.vflash = new THREE.PointLight(0xffb050, 0, 4); this.vflash.position.set(.1, 0, -1); v.add(this.vflash);
    this.arm = new THREE.Group(); this.arm.scale.setScalar(.86); v.add(this.arm);
    this.models = WEAPONS.map((_, i) => A.gun(i, .0022));
    this.sleeves = [0, 1].map(side => { const c = A.LOOK[side], g = new THREE.Group(), L = new Kit(.003), Q = new Kit(.003);
      Q.limb(c.coat, .075, .045, [.17, -.3, .42], [.015, -.09, .09]).ball(c.glove, .042, 1.1, [.004, -.05, .035]).box(c.glove, .03, .03, .07, [-.02, -.012, -.02]).cyl(c.accent, .056, .058, .02, [.038, -.115, .125], [.9, 0, .6]);
      L.limb(c.coat, .075, .045, [-.24, -.34, .2], [-.03, -.07, -.22]).ball(c.glove, .042, .9, [-.008, -.035, -.27]).box(c.glove, .035, .028, .09, [.024, -.005, -.28]);
      g.right = Q.build(false); g.left = L.build(false); g.add(g.right, g.left); return g; });
    this.flashTex = tex(A.burstTex());
    this.vmFlash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, depthTest: false, transparent: true })); this.vmFlash.visible = false; v.add(this.vmFlash);
    this.light = new THREE.PointLight(0xffa040, 0, 12); s.add(this.light);
    this.initFx(); this.actors = []; this.kick = 0; this.bob = 0; this.sway = [0, 0]; this.fov = 74; this.shake = 0; this.t = 0; this.q = 1;
    this.size();
  }
  size() {
    const w = this.r.domElement.clientWidth || innerWidth, h = this.r.domElement.clientHeight || innerHeight; this.r.setPixelRatio(Math.min(devicePixelRatio, 2) * this.q); this.r.setSize(w, h, false);
    this.cam.aspect = this.vc.aspect = w / h; this.vc.updateProjectionMatrix(); this.snow.material.uniforms.px.value = h * Math.min(devicePixelRatio, 2) * this.q;
  }

  // ---- Effekte ----
  initFx() {
    const s = this.scene, N = this.N = 900, g = new THREE.BufferGeometry();
    this.P = { p: new Float32Array(N * 3), c: new Float32Array(N * 4), s: new Float32Array(N), v: new Float32Array(N * 3), l: new Float32Array(N), m: new Float32Array(N).fill(1), g: new Float32Array(N), gr: new Float32Array(N), a: new Float32Array(N), i: 0 };
    g.setAttribute('position', new THREE.BufferAttribute(this.P.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.P.c, 4)); g.setAttribute('sz', new THREE.BufferAttribute(this.P.s, 1));
    const vs = 'attribute vec4 col; attribute float sz; varying vec4 c; varying float so; uniform float px; void main(){ c = col; so = step(.3, sz); vec4 m = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * m; gl_PointSize = sz * px / max(.1,-m.z); }';
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 700 } }, vertexShader: vs, fragmentShader: 'varying vec4 c; varying float so; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(c.rgb, c.a * smoothstep(.5, mix(.32, 0., so), d)); }' })); this.pts.frustumCulled = false; this.pts.renderOrder = 3; s.add(this.pts);
    // Schneefall: Würfel um die Kamera, läuft endlos um
    const n = 1500, f = new Float32Array(n * 3).map(() => Math.random() * 40), sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(f, 3));
    this.snow = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 700 }, t: { value: 0 }, cam: { value: new THREE.Vector3() } }, vertexShader: 'uniform float px,t; uniform vec3 cam; varying float a; void main(){ vec3 q = position + vec3(t*.7+sin(t*.6+position.y)*.5, -t*1.5, t*.35); q = mod(q - cam, 40.) - 20.; a = smoothstep(20.,12.,length(q))*smoothstep(.5,1.6,length(q)); vec4 m = viewMatrix * vec4(q + cam,1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(.03*px/max(.1,-m.z),1.5,14.); }', fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(1.,1.,1.,a*.85*smoothstep(.5,.2,length(gl_PointCoord-.5))); }' })); this.snow.frustumCulled = false; s.add(this.snow);
    const decal = (t, color, count, o) => { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex(t), color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, opacity: o }), count); m.count = 0; m.k = 0; m.max = count; m.frustumCulled = false; s.add(m); return m; };
    this.holes = decal(A.holeTex(), 0xffffff, 160, 1); this.blood = decal(A.splatTex(), 0x8e0d14, 140, .9);
    this.tracers = Array.from({ length: 30 }, () => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffe3a0, transparent: true, depthWrite: false })); m.visible = false; s.add(m); return m; }); this.ti = 0;
    this.flashes = Array.from({ length: 10 }, () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(A.burstTex()), transparent: true, depthWrite: false })); m.visible = false; s.add(m); return m; }); this.fi = 0;
    this.puff = tex(A.puffTex()); this.clouds = new Map(); this.nadeM = new Map(); this.itemM = new Map();
    const k = new Kit(.012); k.box('#3e3a30', .5, .16, .34, [0, .1, 0]).box('#b33a2c', .13, .1, .26, [-.13, .2, 0]).box('#b33a2c', .13, .1, .26, [.03, .2, 0]).box('#1b1d25', .1, .08, .18, [.18, .21, 0]); this.bomb = k.build(); s.add(this.bomb);
    this.lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(A.flakeTex()), color: 0xff2a1a, blending: THREE.AdditiveBlending, depthWrite: false })); this.lamp.position.set(.18, .3, 0); this.bomb.add(this.lamp);
  }
  part(x, y, z, vx, vy, vz, col, size, life, grav = 0, grow = 0, alpha = 1) {
    const P = this.P, i = P.i = (P.i + 1) % this.N; P.p.set([x, y, z], i * 3); P.v.set([vx, vy, vz], i * 3); P.c.set([col[0], col[1], col[2], alpha], i * 4); P.s[i] = size; P.l[i] = P.m[i] = life; P.g[i] = grav; P.gr[i] = grow; P.a[i] = alpha;
  }
  stamp(m, p, n, size) {
    const o = new THREE.Object3D(); o.position.set(p.x + n[0] * .012, p.y + n[1] * .012, p.z + n[2] * .012); o.lookAt(o.position.x + n[0], o.position.y + n[1], o.position.z + n[2]); o.rotateZ(Math.random() * 6.28); o.scale.setScalar(size); o.updateMatrix();
    m.setMatrixAt(m.k, o.matrix); m.k = (m.k + 1) % m.max; m.count = Math.min(m.max, m.count + 1); m.instanceMatrix.needsUpdate = true;
  }
  clearRound() { for (const m of [this.holes, this.blood]) { m.count = 0; m.k = 0; } for (const a of this.actors) a.pool = 0; }
  flashAt(x, y, z, s) { const f = this.flashes[this.fi = (this.fi + 1) % this.flashes.length]; f.position.set(x, y, z); f.scale.setScalar(s); f.material.rotation = Math.random() * 6; f.visible = true; f.life = s > 2 ? .13 : .045; }
  shot(e, me) {
    const own = e.a === me, gm = this.models[e.w].userData.muzzle, d = dirOf(e.a.yaw, e.a.pitch), rx = Math.cos(e.a.yaw), rz = -Math.sin(e.a.yaw);
    const mz = own ? { x: e.o.x + rx * .13 + d.x * .7, y: e.o.y - .1 + d.y * .7, z: e.o.z + rz * .13 + d.z * .7 } : { x: e.a.x + rx * .1 + d.x * (.4 - gm), y: e.a.y + e.a.tall * .74 + d.y * .8, z: e.a.z + rz * .1 + d.z * (.4 - gm) };
    if (own) { this.kick = Math.min(1.6, this.kick + (e.w === 4 || e.w === 5 ? 1.3 : .55)); this.vmFlash.visible = true; this.vmFlash.life = .04; this.vmFlash.scale.setScalar(.2 + Math.random() * .1); this.vmFlash.material.rotation = Math.random() * 6; this.vflash.intensity = 6; }
    else this.flashAt(mz.x, mz.y, mz.z, .55 + Math.random() * .25);
    this.light.position.set(mz.x, mz.y, mz.z); this.light.intensity = 14;
    e.ends.forEach((h, i) => {
      if (i % 3 === 0) { const t = this.tracers[this.ti = (this.ti + 1) % 30], l = Math.hypot(h.x - mz.x, h.y - mz.y, h.z - mz.z); if (l > 2) { t.position.set((h.x + mz.x) / 2, (h.y + mz.y) / 2, (h.z + mz.z) / 2); t.lookAt(h.x, h.y, h.z); t.scale.set(.018, .018, l); t.visible = true; t.life = .06; } }
      if (h.who || !h.n) return;
      this.stamp(this.holes, h, h.n, .13); const sn = h.n[1] > .5 && h.y < .1;
      for (let k = 0; k < (e.ends.length > 1 ? 2 : 6); k++) { const v = () => Math.random() - .5; this.part(h.x, h.y, h.z, h.n[0] * 1.6 + v() * 2, h.n[1] * 1.6 + 1 + v() * 2, h.n[2] * 1.6 + v() * 2, sn ? [1, 1, 1] : k % 2 ? [.8, .76, .7] : [.42, .36, .32], .05 + Math.random() * .07, .5, 7); }
      this.part(h.x + h.n[0] * .1, h.y + h.n[1] * .1, h.z + h.n[2] * .1, h.n[0], h.n[1] + .4, h.n[2], [.93, .94, .97], .25, .4, 0, 1.1, .6);
    });
  }
  hit(e) {
    const f = e.by && e.by !== e.b ? { x: e.b.x - e.by.x, z: e.b.z - e.by.z } : { x: Math.random() - .5, z: Math.random() - .5 }, l = Math.hypot(f.x, f.z) || 1, fx = f.x / l, fz = f.z / l, head = e.part === 'head';
    for (let i = 0; i < (e.kill ? 20 : 9); i++) { const v = () => Math.random() - .5, k = Math.random(); this.part(e.x, e.y, e.z, fx * k * 4 + v() * 1.8, v() * 1.8 + (head ? 1.8 : .9), fz * k * 4 + v() * 1.8, [.42 + k * .22, .015, .03], .04 + Math.random() * .08, .45 + k * .3, 9); }
    this.part(e.x, e.y, e.z, fx, .3, fz, [.62, .05, .06], .22, .22, 0, 1.6, .7);
    const o = { x: e.x, y: e.y, z: e.z }, dl = Math.hypot(1, .25), w = rayMap(o, { x: fx / dl, y: -.25 / dl, z: fz / dl }, 3.2);
    if (w) this.stamp(this.blood, { x: o.x + fx / dl * w.t, y: o.y - .25 / dl * w.t, z: o.z + fz / dl * w.t }, w.n, .35 + Math.random() * .5);
    if (e.kill || Math.random() < .4) this.stamp(this.blood, { x: e.b.x + (Math.random() - .5) * .7, y: heightAt(e.b.x, e.b.z), z: e.b.z + (Math.random() - .5) * .7 }, [0, 1, 0], .3 + Math.random() * .4);
  }
  boom(e, big = 1) {
    this.flashAt(e.x, e.y + .4 * big, e.z, 4 * big); this.light.position.set(e.x, e.y + 1, e.z); this.light.intensity = 90 * big;
    for (let i = 0; i < 50 * big; i++) { const a = Math.random() * 6.28, u = Math.random(), s = (3 + Math.random() * 7) * Math.sqrt(big), c = i % 3; this.part(e.x, e.y + .2, e.z, Math.cos(a) * s * (1 - u * .6), 2 + u * s, Math.sin(a) * s * (1 - u * .6), c === 0 ? [1, 1, 1] : c === 1 ? [1, .55, .15] : [.25, .24, .27], .1 + Math.random() * .16 * big, .6 + Math.random() * .8, c === 1 ? 3 : 10); }
    for (let i = 0; i < 16 * big; i++) { const a = Math.random() * 6.28, r = Math.random() * 1.2 * big; this.part(e.x + Math.cos(a) * r, e.y + .4 + Math.random() * big, e.z + Math.sin(a) * r, Math.cos(a) * 1.5, .7 + Math.random(), Math.sin(a) * 1.5, i % 2 ? [.3, .3, .34] : [.62, .62, .67], .8 * big, 1.3 + Math.random(), -.2, 1.3 * big, .6); }
    const d = Math.hypot(e.x - this.cam.position.x, e.z - this.cam.position.z); this.shake = Math.max(this.shake, clamp(1.4 * big - d / (14 * big), 0, 1.4));
    if (e.y < 3) this.stamp(this.holes, { x: e.x, y: heightAt(e.x, e.z), z: e.z }, [0, 1, 0], 2.6 * big);
  }

  // ---- Bild zeichnen. al = Anteil zwischen zwei Rechenschritten ----
  frame(game, o, dt, al) {
    this.t += dt; const s = this.scene, me = o.first ? o.target : null;
    if (this.game !== game) { this.game = game; for (const a of this.actors) s_remove(s, a.m.root); this.actors = []; for (const m of [this.nadeM, this.itemM, this.clouds]) { for (const x of m.values()) s.remove(x); m.clear(); } this.clearRound(); }
    game.actors.forEach((a, i) => this.actor(game, a, i, me, dt, al, o));
    const pos = a => ({ x: lerp(a.px, a.x, al), y: lerp(a.py, a.y, al), z: lerp(a.pz, a.z, al) }), c = this.cam;
    const wide = this.baseFov || 74; let fov = wide;
    if (o.first) {
      const a = o.target, p = pos(a); c.position.set(p.x, p.y + a.eye + a.stepOff, p.z); c.rotation.set(a.cmd.pitch + a.punchP, a.cmd.yaw + a.punchY, 0); fov = lerp(wide, 20, a.zoom);
    } else if (o.target) {
      const a = o.target, p = pos(a); this.sy = this.sy ?? a.yaw; let dy = (a.yaw - this.sy + Math.PI * 3) % (Math.PI * 2) - Math.PI; this.sy += dy * Math.min(1, dt * 5); this.sp = lerp(this.sp ?? 0, a.pitch, Math.min(1, dt * 5));
      const d = dirOf(this.sy, this.sp - .12), h = { x: p.x + Math.cos(this.sy) * .45, y: p.y + 1.75, z: p.z - Math.sin(this.sy) * .45 }, back = { x: -d.x, y: -d.y, z: -d.z }, w = rayMap(h, back, 2.7), t = w ? Math.max(.1, w.t - .2) : 2.5;
      c.position.set(h.x + back.x * t, h.y + back.y * t, h.z + back.z * t); c.rotation.set(this.sp - .12, this.sy, 0);
    } else { const q = this.t * .05; c.position.set(W / 2 + Math.cos(q) * 30, 13 + Math.sin(q * 1.7) * 2.5, D / 2 + Math.sin(q) * 21); c.lookAt(W / 2 + Math.cos(q + 2.4) * 11 + (o.shift || 0), 1, D / 2 + Math.sin(q + 2.4) * 8); fov = 58; }
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 2); const k = this.shake * this.shake * .05; c.rotation.x += (Math.random() - .5) * k; c.rotation.z += (Math.random() - .5) * k; }
    if (Math.abs(fov - c.fov) > .01 || c.aspect !== this.la) { c.fov = fov; this.la = c.aspect; c.updateProjectionMatrix(); }
    // Schatten folgen der Kamera
    const f = o.first || o.target ? dirOf(c.rotation.y, 0) : { x: 0, z: 0 }, base = o.first || o.target ? c.position : { x: W / 2, z: D / 2 }, ext = o.first || o.target ? 30 : 46, g = v => Math.round(v * 4) / 4;
    this.sun.target.position.set(g(base.x + f.x * 16), 0, g(base.z + f.z * 16)); this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 75);
    const sc = this.sun.shadow.camera; if (sc.right !== ext) { sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.updateProjectionMatrix(); }
    this.sky.position.copy(c.position);
    this.fx(game, dt, al);
    this.snow.material.uniforms.t.value = this.t; this.snow.material.uniforms.cam.value.copy(c.position); this.pts.material.uniforms.px.value = this.r.domElement.height / (2 * Math.tan(c.fov * Math.PI / 360));
    this.r.clear(); this.r.render(s, c);
    if (me && me.hp > 0 && !(WEAPONS[me.w].scope && me.zoom > .6)) { this.hand(me, o, dt); this.r.clearDepth(); this.r.render(this.vs, this.vc); }
  }
  actor(game, a, i, me, dt, al, o) {
    const side = game.side(a); let v = this.actors[i];
    if (!v || v.side !== side || v.name !== a.name) { if (v) s_remove(this.scene, v.m.root); v = this.actors[i] = { m: A.soldier(side), side, name: a.name, ph: 0, w: -1, fall: 0, pool: 0, guns: {} }; this.scene.add(v.m.root); v.tag = this.tag(a.name, side); this.scene.add(v.tag); v.m.root.tag = v.tag; }
    const m = v.m, r = m.root, x = lerp(a.px, a.x, al), y = lerp(a.py, a.y, al) + (a.stepOff || 0), z = lerp(a.pz, a.z, al);
    r.visible = a !== me && !a.off; v.tag.visible = false; if (!r.visible) { v.fall = 0; return; }
    r.position.set(x, y, z); m.helmet.visible = !!a.helmet;
    if (v.w !== a.w) { v.w = a.w; m.hold.clear(); m.hold.add(v.guns[a.w] ||= A.gun(a.w)); }
    if (a.hp <= 0) {
      v.fall = Math.min(1, v.fall + dt * 2.6); const k = v.fall ** 2, rel = (a.fallDir || 0) - a.yaw;
      r.rotation.set(0, 0, 0); r.rotation.order = 'YXZ'; r.rotation.y = (a.fallDir || 0); r.rotation.x = k * 1.5; m.hips.rotation.y = -rel; m.hips.position.y = lerp(.92, .86, k);
      const gy = heightAt(x, z); r.position.y = Math.max(gy, y) + k * .13; m.L.up.rotation.set(k * .5, 0, -k * .25); m.L.low.rotation.x = -k * .9; m.R.up.rotation.set(-k * .15, 0, k * .2); m.R.low.rotation.x = -k * .2; m.aim.rotation.set(-k * .8, 0, k * .5); m.head.rotation.x = -k * .4; m.hold.visible = k < .4;
      if (v.fall >= 1 && v.pool < 3) { v.pool++; this.stamp(this.blood, { x: x + Math.sin(a.fallDir || 0) * .9 + (Math.random() - .5) * .3, y: gy, z: z + Math.cos(a.fallDir || 0) * .9 + (Math.random() - .5) * .3 }, [0, 1, 0], .8 + v.pool * .3); }
      return;
    }
    if (v.fall) { v.fall = 0; v.pool = 0; m.hips.rotation.y = 0; m.L.up.rotation.set(0, 0, 0); m.R.up.rotation.set(0, 0, 0); m.head.rotation.set(0, 0, 0); m.hold.visible = true; }
    const sp = a.speed || 0, fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), fw = a.vx * fx + a.vz * fz, sd = a.vx * -fz + a.vz * fx, dk = clamp((1.62 - a.eye) / .5, 0, 1);
    v.ph += dt * sp * 1.75 * (fw < -.5 ? -1 : 1); const am = Math.min(1, sp / 4.5) * .75, sw = Math.sin(v.ph) * am, air = a.ground ? 0 : .5;
    r.rotation.set(0, a.yaw, 0); m.hips.position.y = .92 - dk * .42 + Math.abs(Math.cos(v.ph)) * am * .06;
    m.L.up.rotation.x = sw + dk * 1.25 + air; m.R.up.rotation.x = -sw + dk * .55 + air * .4; m.L.up.rotation.z = m.R.up.rotation.z = clamp(sd * .05, -.3, .3) * Math.cos(v.ph);
    m.L.low.rotation.x = -Math.max(0, Math.cos(v.ph)) * am * 1.25 - dk * 1.55 - air * 1.2; m.R.low.rotation.x = -Math.max(0, -Math.cos(v.ph)) * am * 1.25 - dk * 1.7 - air * .8;
    m.chest.rotation.set(-am * .14 - dk * .18 + a.pitch * .3, 0, sw * .05); m.head.rotation.x = a.pitch * .5 + am * .12 + dk * .15; m.aim.rotation.x = a.pitch * .7 + am * .14 + dk * .18 + (a.reloading ? -.45 : 0) + (a.busy ? -.7 : 0); m.aim.rotation.y = a.reloading ? .3 : 0;
    m.hold.position.z = -.36 + Math.max(0, .06 - (game.time - a.lastShot)) * 1.2;
    if (o.team === a.team) { const d = this.cam.position.distanceTo(r.position); v.tag.visible = d > 2.8; v.tag.position.set(x, y + a.tall + .45, z); const k = Math.max(.9, d * .055); v.tag.scale.set(k * 1.6, k * .4, 1); }
  }
  tag(name, side) { const c = A.canvas(256, 64, g => { g.font = '700 34px "Barlow Condensed", Arial Narrow, sans-serif'; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = 'rgba(14,22,40,.85)'; g.strokeText(name, 128, 34); g.fillStyle = side ? '#a9d6ff' : '#ffc490'; g.fillText(name, 128, 34); g.beginPath(); g.moveTo(118, 46); g.lineTo(138, 46); g.lineTo(128, 60); g.stroke(); g.fill(); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(c), depthTest: false, depthWrite: false, opacity: .85 })); s.renderOrder = 5; return s; }
  sync(map, list, make, upd) { const seen = new Set(); for (const o of list) { seen.add(o.id); let m = map.get(o.id); if (!m) { m = make(o); map.set(o.id, m); this.scene.add(m); } upd(m, o); } for (const [k, m] of map) if (!seen.has(k)) { this.scene.remove(m); map.delete(k); } }
  fx(game, dt, al) {
    const P = this.P;
    for (let i = 0; i < this.N; i++) if (P.l[i] > 0) {
      P.l[i] -= dt; const j = i * 3; if (P.l[i] <= 0) { P.c[i * 4 + 3] = 0; P.s[i] = 0; continue; }
      P.v[j + 1] -= P.g[i] * dt; for (let k = 0; k < 3; k++) P.p[j + k] += P.v[j + k] * dt; P.s[i] += P.gr[i] * dt; if (P.p[j + 1] < .02 && P.g[i] > 0) { P.p[j + 1] = .02; P.v[j] *= .5; P.v[j + 1] = 0; P.v[j + 2] *= .5; }
      P.c[i * 4 + 3] = P.a[i] * Math.min(1, P.l[i] / P.m[i] * 1.8);
    }
    for (const k of ['position', 'col', 'sz']) this.pts.geometry.attributes[k].needsUpdate = true;
    if (Math.random() < dt * 9 && this.world.chimneys.length) { const c = this.world.chimneys[(Math.random() * this.world.chimneys.length) | 0]; this.part(c[0], c[1], c[2], .5, .8, .2, [.86, .88, .93], .6, 5, -.04, .55, .4); }
    for (const l of [...this.tracers, ...this.flashes, this.vmFlash]) if (l.visible && (l.life -= dt) <= 0) l.visible = false;
    this.light.intensity *= Math.exp(-dt * 22); this.vflash.intensity *= Math.exp(-dt * 30);
    this.sync(this.nadeM, game.nades, n => A.gun(n.k), (m, n) => { m.position.set(lerp(n.px, n.x, al), lerp(n.py, n.y, al), lerp(n.pz, n.z, al)); m.rotation.x += n.vx * dt * 3; m.rotation.z += n.vz * dt * 3; });
    this.sync(this.itemM, game.items, n => { const g = A.gun(n.w); g.rotation.set(0, n.id * 6, Math.PI / 2); return g; }, (m, n) => m.position.set(n.x, n.y + .05, n.z));
    this.sync(this.clouds, game.smokes, () => { const g = new THREE.Group(); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt((i + .5) / 26) * 2.5, q = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.puff, color: i % 3 ? 0xdfe5ee : 0xc3ccda, transparent: true, depthWrite: false, rotation: i })); q.position.set(Math.cos(a) * r, ((i * 7) % 5) * .62 - .8, Math.sin(a) * r); g.add(q); } return g; }, (g, n) => { const k = Math.min(1, (14 - n.t) * 1.6), f = Math.min(1, n.t / 2); g.position.set(n.x, n.y, n.z); g.scale.setScalar(.25 + k * .75); g.children.forEach((q, i) => { q.scale.setScalar((3.6 + (i % 4) * .5) * (.25 + k * .75)); q.material.opacity = f; q.material.rotation += dt * (i % 2 ? .1 : -.1); }); });
    const b = game.bomb; this.bomb.visible = !!b && ['dropped', 'planted', 'defused'].includes(b.state); if (this.bomb.visible) { this.bomb.position.set(b.x, b.y, b.z); const on = b.state === 'planted' && (this.t * (b.t > 10 ? 1 : b.t > 5 ? 2 : 4)) % 1 < .3 || b.state === 'dropped'; this.lamp.scale.setScalar(on ? .9 : .001); }
  }
  hand(a, o, dt) {
    const g = this.arm, side = this.game.side(a);
    if (this.cur !== a.w || this.cs !== side) { this.cur = a.w; this.cs = side; g.clear(); g.add(this.models[a.w], this.sleeves[side]); }
    const w = WEAPONS[a.w], sp = a.ground ? a.speed || 0 : 0; this.bob += dt * sp * 1.55; const bm = Math.min(1, sp / 5) * (1 - a.zoom);
    this.kick *= Math.exp(-dt * 15); this.sway[0] = lerp(this.sway[0], clamp(-(o.dx || 0) * .0016, -.05, .05), Math.min(1, dt * 12)); this.sway[1] = lerp(this.sway[1], clamp((o.dy || 0) * .0016, -.05, .05), Math.min(1, dt * 12));
    let px = .19, py = -.215, pz = -.5, rx = 0, ry = 0, rz = 0;
    if (a.w === 1) { px = .15; py = -.17; pz = -.56; } if (a.w === 4) { px = .19; py = -.23; pz = -.46; } if (w.slot >= 2) { px = .16; py = -.15; pz = -.4; }
    px += Math.sin(this.bob) * .012 * bm + this.sway[0]; py += -Math.abs(Math.cos(this.bob)) * .014 * bm + this.sway[1] + Math.sin(this.t * 1.4) * .0015 + clamp(-(a.vy || 0) * .004, -.03, .03); pz += this.kick * .055; rx += this.kick * .055; ry += this.sway[0] * 1.5; rz = this.sway[0] * 2;
    const eq = Math.max(0, a.equip) / .5; py -= eq * eq * .3; rx -= eq * .6;
    const left = this.sleeves[side].left; left.position.set(0, 0, 0); left.visible = w.slot !== 2 && !w.nade; if (a.w === 1) left.position.set(.02, -.02, .22);
    if (a.reloading > 0) { const t = 1 - a.reloading / w.reload, k = Math.sin(Math.min(1, t * 1.05) * Math.PI) ** .6; rx += k * .32; rz -= k * .55; py -= k * .05; px -= k * .03; const q = Math.sin(clamp((t - .15) / .6, 0, 1) * Math.PI); left.position.x -= q * .06; left.position.y -= q * .24; left.position.z += q * .1; }
    if (a.busy) { rx -= .7; py -= .12; }
    const t = (this.game.time - a.lastShot) / .3; if (a.w === KNIFE && t < 1) { const k = Math.sin(t * Math.PI); px -= k * .22; pz -= k * .16; ry += k * 1; rz += k * .4; }
    if (a.throwing) { const k = 1 - a.throwing / .22; pz += .16 * k; py += .1 * k; rx += k * .7; }
    g.position.set(px, py, pz); g.rotation.set(rx, ry, rz);
    if (this.vmFlash.visible) { this.vmFlash.position.set(0, .04, this.models[a.w].userData.muzzle - .05).multiplyScalar(.86).applyEuler(g.rotation).add(g.position); this.vmFlash.scale.setScalar(.26); }
    this.vsun.position.copy(this.sunDir).applyQuaternion(this.cam.quaternion.clone().invert());
  }
}
function s_remove(scene, root) { scene.remove(root); if (root.tag) scene.remove(root.tag); }
