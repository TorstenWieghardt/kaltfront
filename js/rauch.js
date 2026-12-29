// Rauch als Volumen: füllt den Raum bis zu den Wänden, lässt Licht durch und öffnet sich dort, wo Schüsse oder Splittergranaten hindurchgehen.
import * as THREE from './three.js';
import { heightAt, ceilAt } from './map.js';
import { HOLE, GAP } from './sim.js';
import { LOW } from './mat.js';

const NX = 24, NY = 14, S = .36, HOLES = 8; // Zellen und Zellgröße in Metern
let grain; // gemeinsames Rauschen, nahtlos
const noiseTex = () => {
  if (grain) return grain; const n = 32, d = new Uint8Array(n ** 3), L = [4, 8, 16].map(m => [m, Float32Array.from({ length: m ** 3 }, () => Math.random())]), f = t => t * t * (3 - 2 * t);
  for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { let v = 0, a = .55; for (const [m, g] of L) { const k = m / n, X = x * k, Y = y * k, Z = z * k, x0 = X | 0, y0 = Y | 0, z0 = Z | 0, u = f(X - x0), q = f(Y - y0), w = f(Z - z0), G = (a, b, c) => g[((c % m) * m + b % m) * m + a % m]; for (const [c, cw] of [[0, 1 - w], [1, w]]) for (const [b, bw] of [[0, 1 - q], [1, q]]) v += a * cw * bw * (G(x0, y0 + b, z0 + c) * (1 - u) + G(x0 + 1, y0 + b, z0 + c) * u); a *= .5; } d[i] = Math.min(255, v * 265); }
  grain = new THREE.Data3DTexture(d, n, n, n); grain.format = THREE.RedFormat; grain.minFilter = grain.magFilter = THREE.LinearFilter; grain.wrapS = grain.wrapT = grain.wrapR = THREE.RepeatWrapping; grain.unpackAlignment = 1; grain.needsUpdate = true; return grain;
};
// Von der Granate aus in alle freien Zellen ausbreiten
function fill(s) {
  const d = new Uint8Array(NX * NY * NX), x0 = s.x - NX * S / 2, z0 = s.z - NX * S / 2, y0 = s.y - 1.35, id = (i, j, k) => (k * NY + j) * NX + i, seen = new Uint8Array(d.length), q = [[NX / 2, 4, NX / 2]]; seen[id(...q[0])] = 1;
  for (let h = 0; h < q.length; h++) {
    const [i, j, k] = q[h], x = x0 + (i + .5) * S, y = y0 + (j + .5) * S, z = z0 + (k + .5) * S, r = Math.hypot(x - s.x, (y - s.y) * 1.15, z - s.z) / s.r; d[id(i, j, k)] = 255 * Math.max(0, Math.min(1, (1.08 - r) * 3.2));
    for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const I = i + a, J = j + b, K = k + c; if (I < 1 || J < 0 || K < 1 || I > NX - 2 || J > NY - 2 || K > NX - 2 || seen[id(I, J, K)]) continue; seen[id(I, J, K)] = 1; const X = x + a * S, Y = y + b * S, Z = z + c * S; if (Y > 0 && heightAt(X, Z, Y) > Y || b > 0 && ceilAt(X, Z, y) < Y || b < 0 && Y > 0 && heightAt(X, Z, y) > Y) continue; q.push([I, J, K]); }
  }
  const t = new THREE.Data3DTexture(d, NX, NY, NX); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return [t, new THREE.Vector3(x0, y0, z0)];
}
const vertexShader = 'varying vec3 wp; void main(){ vec4 w = modelMatrix * vec4(position, 1.); wp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const fragmentShader = `precision highp sampler3D; uniform sampler3D vol, grain; uniform vec3 lo, size, mid, sun; uniform float grow, fade, time, gapR; uniform vec3 gapC; uniform vec4 ho[${HOLES}], hd[${HOLES}]; uniform mat4 vp; varying vec3 wp;
float dens(vec3 p){ float d = texture(vol, (p - lo) / size).r; if (d < .01) return 0.; float n = texture(grain, p * .16 + vec3(time * .012, -time * .02, time * .008)).r, m = texture(grain, p * .52 - vec3(0., time * .05, 0.)).r;
 d = smoothstep(.12, .75, d + (n - .5) * 1.35 + (m - .5) * .5); d *= smoothstep(grow, grow - 1.1, distance(p, mid)); if (gapR > 0.) d *= smoothstep(gapR - 1., gapR + .3, distance(p, gapC) + (n - .5) * 1.2);
 for (int i = 0; i < ${HOLES}; i++) { if (hd[i].w <= 0.) break; vec3 q = p - ho[i].xyz; q -= hd[i].xyz * clamp(dot(q, hd[i].xyz), 0., ho[i].w); float r = .42 * hd[i].w; d *= smoothstep(r * .55, r + .16, length(q) + (m - .5) * .12); } return d; }
void main(){ vec3 rd = normalize(wp - cameraPosition), iv = 1. / rd, a = (lo - cameraPosition) * iv, b = (lo + size - cameraPosition) * iv, mn = min(a, b), mx = max(a, b); float t0 = max(.08, max(mn.x, max(mn.y, mn.z))), t1 = min(mx.x, min(mx.y, mx.z)); if (t1 <= t0) discard;
 const int N = STEPS; float st = (t1 - t0) / float(N), t = t0 + st * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))), al = 0., first = -1.; vec3 col = vec3(0.);
 for (int i = 0; i < N; i++) { vec3 p = cameraPosition + rd * t; float d = dens(p); if (d > .01) { float k = (1. - exp(-d * 3.1 * st)) * (1. - al), sh = texture(vol, (p + sun * 1.1 - lo) / size).r * .6 + texture(grain, (p + sun * .5) * .3).r * .55; float lump = texture(grain, p * .42 + vec3(0., -time * .02, 0.)).r - texture(grain, (p + sun * .55) * .42 + vec3(0., -time * .02, 0.)).r; sh -= lump * 1.5; vec3 c = mix(vec3(.50, .465, .42), vec3(.115, .135, .175), clamp(sh * 1.25 - .12 - (p.y - mid.y) * .13, 0., 1.)); col += c * k; al += k; if (first < 0. && al > .12) first = t; if (al > .985) break; } t += st; }
 al *= fade; if (al < .012) discard; vec4 c = vp * vec4(cameraPosition + rd * (first < 0. ? t1 : first), 1.); gl_FragDepth = clamp(c.z / c.w * .5 + .5, 0., 1.); gl_FragColor = vec4(col * fade / al, al);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function cloud(s, sun, steps = LOW ? 14 : 30) {
  const [vol, lo] = fill(s), size = new THREE.Vector3(NX * S, NY * S, NX * S), V = () => Array.from({ length: HOLES }, () => new THREE.Vector4());
  const m = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), new THREE.ShaderMaterial({ vertexShader, fragmentShader, defines: { STEPS: steps }, side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { vol: { value: vol }, grain: { value: noiseTex() }, lo: { value: lo }, size: { value: size }, mid: { value: new THREE.Vector3(s.x, s.y, s.z) }, sun: { value: sun }, grow: { value: 0 }, fade: { value: 1 }, time: { value: 0 }, gapR: { value: 0 }, gapC: { value: new THREE.Vector3() }, ho: { value: V() }, hd: { value: V() }, vp: { value: new THREE.Matrix4() } } }));
  m.position.copy(lo).addScaledVector(size, .5); m.renderOrder = 2; m.frustumCulled = false; return m;
}
export function stir(m, s, T, cam, t) {
  const u = m.material.uniforms, age = 14 - s.t; u.grow.value = .6 + 4.6 * (1 - Math.exp(-age * 3)); u.fade.value = Math.min(1, s.t / 2.2); u.time.value = t; u.vp.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  const L = (s.holes || []).filter(h => T - h.t < HOLE); for (let i = 0; i < HOLES; i++) { const h = L[i], k = h ? Math.min(1, (HOLE - (T - h.t)) / (HOLE * .5)) : 0; u.hd.value[i].w = k; if (h) { u.ho.value[i].set(h.o.x, h.o.y, h.o.z, h.l); u.hd.value[i].set(h.d.x, h.d.y, h.d.z, k); } }
  const g = s.gap && T - s.gap.t < GAP ? Math.min(1, (GAP - (T - s.gap.t)) / (GAP * .45)) * Math.min(1, (T - s.gap.t) * 9) : 0; u.gapR.value = g * 3.3; if (g) u.gapC.value.set(s.gap.x, s.gap.y, s.gap.z);
}
export const clearCloud = m => { m.geometry.dispose(); m.material.uniforms.vol.value.dispose(); m.material.dispose(); };
