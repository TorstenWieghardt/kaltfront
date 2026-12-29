// Oberflächen: Fototexturen (Ordner tex/) auf physikalischen Materialien, dazu ein kleiner Geometrie-Sammler.
import * as THREE from './three.js';

// Handys bekommen eine leichtere Fassung ohne Relieftexturen
export const LOW = matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches;
let seed = 7; export const R = (a = 1, b = 0) => { seed = (seed * 16807) % 2147483647; return b + seed / 2147483647 * (a - b); };
export function canvas(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }
export function tex(c, rep, srgb = true) { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

// ---- Laden ----
const jobs = [], ldr = new THREE.TextureLoader();
export const loaded = () => Promise.race([Promise.all(jobs), new Promise(r => setTimeout(r, 12000))]); // fehlt ein Bild, geht es trotzdem los
export function photo(name, srgb = true) {
  let ok; jobs.push(new Promise(r => { ok = r; })); const t = ldr.load(new URL(`../tex/${name}.jpg`, import.meta.url).href, ok, undefined, ok);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = LOW ? 4 : 16; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---- Rauschen, auch im Shader ----
const hash = (x, y, z = 0) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }, sm = t => t * t * (3 - 2 * t);
export function noise(x, y, z = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k), L = (a, b, t) => a + (b - a) * t;
  const f = q => L(L(hash(i, j, q), hash(i + 1, j, q), u), L(hash(i, j + 1, q), hash(i + 1, j + 1, q), u), v); return z ? L(f(k), f(k + 1), w) : f(0);
}
export const fbm = (x, y, o = 4, z = 0) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x = x * 2.03 + 17; y = y * 2.03 + 9; z *= 2; a *= .5; } return s; };
export const GLN = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return vn(p)*.55 + vn(p*2.7+3.1)*.3 + vn(p*6.1+7.7)*.15; }
`;
// Gibt einem Material Ort und Lage in der Welt: große Flecken gegen Kachelmuster, Schnee auf allem, was nach oben zeigt
export function dress(m, { snow = 0, vary = .25, extra = '', head = '', uniforms = {}, rough = '1.' } = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'varying vec3 vWp; varying vec3 vWn;\n' + s.vertexShader.replace('#include <project_vertex>', `vec4 wq = vec4(transformed, 1.); vec3 wr = objectNormal;
#ifdef USE_INSTANCING
 wq = instanceMatrix * wq; wr = mat3(instanceMatrix) * wr;
#endif
 vWp = (modelMatrix * wq).xyz; vWn = normalize(mat3(modelMatrix) * wr);
#include <project_vertex>`);
    s.fragmentShader = 'varying vec3 vWp; varying vec3 vWn;\n' + GLN + head + '\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 vec2 wq2 = abs(vWn.y) > .7 ? vWp.xz : vec2(vWp.x + vWp.z, vWp.y); float mac = fb(wq2 * .55); diffuseColor.rgb *= 1. + (mac - .5) * ${(vary * 2).toFixed(3)}; float sno = 0.;
 ${snow ? `sno = smoothstep(.5, .85, vWn.y + (fb(vWp.xz * 2.3) - .5) * .5) * smoothstep(${(1 - snow).toFixed(3)}, ${(1.25 - snow).toFixed(3)}, fb(vWp.xz * 1.1 + 5.) + .35); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.85,.92), sno);` : ''}
 ${extra}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor * (${rough}), .85, sno);`).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= 1. - sno;');
  };
  m.customProgramCacheKey = () => [snow, vary, extra, head, rough].join('|'); return m;
}
// Maserung und Körnung hängen an der Waffe, nicht an der Welt
export function local(m) { if (m.userData.loc) return m; m.userData.loc = 1; const old = m.onBeforeCompile; m.onBeforeCompile = s => { old(s); s.vertexShader = 'varying vec3 vOb; varying float vEd;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOb = position; vEd = clamp(uv.x - 50., 0., 1.);'); }; return m; }
export function stuff(name, { rough = .85, metal = 0, bump = 1, color = 0xffffff, ...d } = {}) {
  const o = { vertexColors: true, roughness: rough, metalness: metal, color }; if (name) { o.map = photo(name); if (!LOW && bump) { o.normalMap = photo(name + '_n', false); o.normalScale = new THREE.Vector2(bump, bump); } }
  return dress(new THREE.MeshStandardMaterial(o), d);
}

// ---- Geometrie sammeln: ein Netz je Material ----
const rgbOf = c => { if (Array.isArray(c)) return c; const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
const V = new THREE.Vector3(), N3 = new THREE.Matrix3();
export class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  v(p, n, u, c) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u[0], u[1]); this.c.push(c[0], c[1], c[2]); }
  quad(a, b, c, d, n, uv, col = [1, 1, 1], low = col) { const P = [a, b, c, a, c, d], U = [uv[0], uv[1], uv[2], uv[0], uv[2], uv[3]], C = [low, low, col, low, col, col]; for (let i = 0; i < 6; i++) this.v(P[i], n, U[i], C[i]); return this; }
  tri(a, b, c, n, uv, col = [1, 1, 1]) { this.v(a, n, uv[0], col); this.v(b, n, uv[1], col); this.v(c, n, uv[2], col); return this; }
  // Beliebige three-Geometrie einsetzen. s = Meter je Kachel; ohne eigene UV wird von der Seite projiziert
  add(g, m, col = [1, 1, 1], s = 1, box = true) {
    col = rgbOf(col); g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, vc = g.attributes.color; if (m) N3.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      V.fromBufferAttribute(p, i); const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      const uv = !box && u ? [u.getX(i) * s, u.getY(i) * s] : ay > ax && ay > az ? [V.x / s, V.z / s] : ax > az ? [V.z / s, V.y / s] : [V.x / s, V.y / s];
      if (m) V.applyMatrix4(m); const q = [V.x, V.y, V.z]; V.set(nx, ny, nz); if (m) V.applyMatrix3(N3).normalize(); this.v(q, [V.x, V.y, V.z], uv, vc ? [vc.getX(i) * col[0], vc.getY(i) * col[1], vc.getZ(i) * col[2]] : col);
    } return this;
  }
  // Quader in einem Rahmen m; die Maserung (u) läuft immer an der langen Seite entlang
  box(m, x, y, z, w, h, d, col = [1, 1, 1], s = 1) {
    col = rgbOf(col); if (m) N3.getNormalMatrix(m); const o = R(9), X = w / 2, Y = h / 2, Z = d / 2;
    for (const [n, a, b, la, lb] of [[[0, 0, 1], [1, 0, 0], [0, 1, 0], X, Y], [[0, 0, -1], [-1, 0, 0], [0, 1, 0], X, Y], [[1, 0, 0], [0, 0, -1], [0, 1, 0], Z, Y], [[-1, 0, 0], [0, 0, 1], [0, 1, 0], Z, Y], [[0, 1, 0], [1, 0, 0], [0, 0, -1], X, Z], [[0, -1, 0], [1, 0, 0], [0, 0, 1], X, Z]]) {
      const k = n[0] ? X : n[1] ? Y : Z, P = (i, j) => { V.set(x + n[0] * k + a[0] * la * i + b[0] * lb * j, y + n[1] * k + a[1] * la * i + b[1] * lb * j, z + n[2] * k + a[2] * la * i + b[2] * lb * j); if (m) V.applyMatrix4(m); return [V.x, V.y, V.z]; };
      const A = P(-1, -1), B = P(1, -1), C = P(1, 1), D = P(-1, 1); V.set(...n); if (m) V.applyMatrix3(N3).normalize(); const f = la >= lb ? (i, j) => [o + i * la / s, o + j * lb / s] : (i, j) => [o + j * lb / s, o + i * la / s];
      this.quad(A, B, C, D, [V.x, V.y, V.z], [f(-1, -1), f(1, -1), f(1, 1), f(-1, 1)], col);
    } return this;
  }
  // Balken mit gebrochenen Kanten, damit Licht daran entlangläuft; auf dem Handy ein einfacher Quader
  bar(m, x, y, z, w, h, d, col = [1, 1, 1], s = 1, b = .014) {
    if (LOW) return this.box(m, x, y, z, w, h, d, col, s); col = rgbOf(col); if (m) N3.getNormalMatrix(m); const H = [w / 2, h / 2, d / 2], C = [x, y, z], o = R(9), L = H.indexOf(Math.max(...H)); b = Math.min(b, H[0] * .4, H[1] * .4, H[2] * .4);
    const P = (a, i, j, k) => { const q = [0, 0, 0]; q[a] = i; q[(a + 1) % 3] = j; q[(a + 2) % 3] = k; return q; }, put = (q, n, uv, c) => { V.set(C[0] + q[0], C[1] + q[1], C[2] + q[2]); if (m) V.applyMatrix4(m); const e = [V.x, V.y, V.z]; V.set(...n); if (m) V.applyMatrix3(N3); V.normalize(); this.v(e, [V.x, V.y, V.z], uv, c); };
    const face = (Q, n, c) => { const [A, B, , D] = Q, e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], f = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], k = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2]; const O = k > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2], uv = q => [o + q[L] / s, o + (q[(L + 1) % 3] + q[(L + 2) % 3]) / s]; for (const i of O) put(Q[i], n, uv(Q[i]), c); }, hi = col.map(v => v * 1.18);
    for (let a = 0; a < 3; a++) { const A = H[a], B = H[(a + 1) % 3], D = H[(a + 2) % 3]; for (const g of [1, -1]) { face([P(a, g * A, -B + b, -D + b), P(a, g * A, B - b, -D + b), P(a, g * A, B - b, D - b), P(a, g * A, -B + b, D - b)], P(a, g, 0, 0), col); for (const f of [1, -1]) face([P(a, -A + b, g * B, f * (D - b)), P(a, A - b, g * B, f * (D - b)), P(a, A - b, g * (B - b), f * D), P(a, -A + b, g * (B - b), f * D)], P(a, 0, g, f), hi); } } return this;
  }
  cyl(m, x, y, z, r0, r1, h, col, seg = 12, s = 1, rx = 0, rz = 0) { if (LOW) seg = Math.min(seg, 9); const g = new THREE.CylinderGeometry(r0, r1, h, seg), q = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 6.28 * Math.max(r0, r1) / s, u.getY(i) * h / s); return this.add(g, m ? m.clone().multiply(q) : q, col, 1, false); }
  // Gewölbte Fläche aus einer Funktion f(u, v) mit u, v von 0 bis 1
  grid(nu, nv, f, col = [1, 1, 1], s = 1, shade) {
    const e = .002, at = (i, j) => { const u = i / nu, v = j / nv, p = f(u, v), a = f(Math.min(1, u + e), v), b = f(Math.max(0, u - e), v), c = f(u, Math.min(1, v + e)), d = f(u, Math.max(0, v - e)), x = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], y = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; let n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l); const k = shade ? shade(u, v, p) : 1; return [p, n, [p[0] / s + p[1] * .3 / s, p[2] / s + p[1] * .7 / s], col.map(q => q * k)]; };
    const G = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) G.push(at(i, j)); const w = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = G[j * w + i], b = G[j * w + i + 1], c = G[(j + 1) * w + i + 1], d = G[(j + 1) * w + i]; for (const q of [a, b, c, a, c, d]) this.v(...q); } return this;
  }
  geometry() { const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); return g; }
  mesh(mat, shadow = true) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = m.receiveShadow = shadow; return m; }
}
