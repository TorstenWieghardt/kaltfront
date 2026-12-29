// Soldaten: gescannte Menschen (Microsoft Rocketbox, siehe figuren/) mit Knochen. Beine, Arme und Hände werden in jedem Bild ausgerechnet:
// Füße laufen passend zur Geschwindigkeit, Hände liegen immer an der Waffe.
import * as THREE from './three.js';
import { LOW, dress } from './mat.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const [PEL, SP, SP1, SP2, NECK, HEAD, LC, LU, LF, LH, RC, RU, RF, RH, LT, LK, LA, LO, RT, RK, RA, RO] = Array.from({ length: 22 }, (_, i) => i);

// ---- Laden: Punkte und Knochen aus einer Datei, Bilder dazu ----
const url = n => new URL(`../figuren/${n}`, import.meta.url).href, ldr = new THREE.TextureLoader();
const image = (n, srgb) => { let ok; const p = new Promise(r => { ok = r; }), t = ldr.load(url(n + '.webp'), ok, undefined, ok); t.anisotropy = LOW ? 2 : 16; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return [t, p]; };
async function fetchBin(side) { for (let i = 0; ; i++) try { const r = await fetch(url(side + '.bin')); if (!r.ok) throw r.status; return await r.arrayBuffer(); } catch (e) { if (i > 4) throw e; await new Promise(r => setTimeout(r, 400 * 2 ** i)); } }
const DATA = []; // je Seite: Netz, Knochen, Material
async function load(side) {
  const waits = [], tex = (n, s) => { const [t, p] = image(n, s); waits.push(p); return t; }, o = { roughness: 1, metalness: 0, envMapIntensity: 1 };
  if (LOW) { o.map = tex(side + 'k_c', true); o.roughness = .82; } else { o.map = tex(side + '_c', true); o.normalMap = tex(side + '_n'); o.normalScale = new THREE.Vector2(1.25, 1.25); o.roughnessMap = tex(side + '_r'); }
  const b = await fetchBin(side), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let at = 4 + n;
  const take = (T, len) => { const a = new T(b, at, len); at += a.byteLength + 3 & ~3; return a; }, A = (a, s, nm) => new THREE.BufferAttribute(a, s, nm), N = h.n;
  const P = take(Int16Array, N * 3), pos = new Float32Array(N * 3); for (let i = 0; i < pos.length; i++) pos[i] = P[i] / 32767 * 2; const nor = take(Int8Array, N * 3), nn = new Float32Array(nor.length); for (let i = 0; i < nn.length; i++) nn[i] = nor[i] / 127;
  const at4 = { position: A(pos, 3), normal: A(nn, 3), uv: A(take(Uint16Array, N * 2), 2, true), skinIndex: A(take(Uint8Array, N * 4), 4), skinWeight: A(take(Uint8Array, N * 4), 4, true) }, idx = take(Uint16Array, h.i);
  const geo = (a, z) => { const g = new THREE.BufferGeometry(); for (const k in at4) g.setAttribute(k, at4[k]); g.setIndex(A(idx.slice(a, z), 1)); g.boundingSphere = new THREE.Sphere(V(0, .9, 0), 1.7); return g; };
  const bones = h.bones.map(p => V(...p)), mat = dress(new THREE.MeshStandardMaterial(o), { vary: .001 }); if (side) mat.color.setScalar(1.15);
  // Ruhelage je Glied: Richtung und Ebene, daraus später die Drehung
  const limb = (a, k, e) => { const u = bones[k].clone().sub(bones[a]), f = bones[e].clone().sub(bones[k]), n2 = u.clone().cross(f).normalize(); return { l1: u.length(), l2: f.length(), q1: frame(u, n2).invert(), q2: frame(f, n2).invert(), ax: f.clone().normalize() }; };
  const palm = (s, w) => { const F = h.fing[s].map(p => V(...p)), f = F[2].clone().sub(bones[w]).normalize(), pl = f.clone().cross(F[1].clone().sub(F[4])).normalize(); if (pl.x * (s === 'L' ? 1 : -1) < 0) pl.negate(); return frame(f, pl).invert(); };
  DATA[side] = { body: geo(0, h.helm), helm: geo(h.helm, h.i), bones, mat, armL: limb(LU, LF, LH), armR: limb(RU, RF, RH), legL: limb(LT, LK, LA), legR: limb(RT, RK, RA), hL: palm('L', LH), hR: palm('R', RH) };
  await Promise.race([Promise.all(waits), new Promise(r => setTimeout(r, 12000))]);
}
export const people = Promise.all([load(0), load(1)]);

const _m = new THREE.Matrix4(), _x = V(), _y = V(), _z = V();
// Drehung, deren x-Achse entlang d liegt und deren y-Achse möglichst nahe an n
function frame(d, n) { _x.copy(d).normalize(); _y.copy(n).addScaledVector(_x, -n.dot(_x)).normalize(); _z.crossVectors(_x, _y); return Q().setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); }
const XA = V(1), YA = V(0, 1), ZA = V(0, 0, 1), rx = a => Q().setFromAxisAngle(XA, a), ry = a => Q().setFromAxisAngle(YA, a), rz = a => Q().setFromAxisAngle(ZA, a);

// Lage der Waffe zur Schulter und der linken Hand zur Waffe: [Ort, linke Hand oder null]
const LONG = [.092, .045, -.26], GRIP = { 0: [[.15, -.06, -.40]], 1: [[.045, .10, -.50], [-.002, -.045, .02]], 2: [LONG, [0, -.02, -.235]], 3: [LONG, [0, -.005, -.285]], 4: [[.092, .035, -.25], [0, -.02, -.235]], 5: [LONG, [0, -.03, -.33]], 9: [[0, -.12, -.36], [-.13, -.02, 0]] }, REST = [[.13, -.05, -.38]];

export function soldier(side) {
  const D = DATA[side], root = new THREE.Group(), body = new THREE.Group(), hold = new THREE.Group(), B = D.bones.map(p => { const b = new THREE.Bone(); b.position.copy(p); return b; });
  root.add(body); body.add(...B, hold); const skel = root.skel = new THREE.Skeleton(B, D.bones.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)));
  const mk = g => { const m = new THREE.SkinnedMesh(g, D.mat); m.bind(skel, new THREE.Matrix4()); m.boundingSphere = g.boundingSphere; m.castShadow = m.receiveShadow = true; body.add(m); return m; }, main = mk(D.body), helmet = mk(D.helm);
  const m = { root, body, hold, helmet, main, skel, D, B, ph: Math.random(), up: 1, sp: 0, dx: 0, dz: 0 }; pose(m, { dt: 0, w: 3 }); return m;
}
// Knochen b hängt an a, a ist schon gestellt
const hang = (m, b, a, q) => { const { B, D } = m; B[b].position.copy(D.bones[b]).sub(D.bones[a]).applyQuaternion(B[a].quaternion).add(B[a].position); B[b].quaternion.copy(q); };
const T = V(), K = V(), U1 = V(), F1 = V(), NN = V();
// Zwei Glieder (Oberarm/Unterarm oder Oberschenkel/Unterschenkel) bis zum Ziel, Gelenk zeigt nach pole
function reach(m, a, k, e, L, goal, pole) {
  const S = m.B[a].position; T.copy(goal).sub(S); let d = T.length(); const max = (L.l1 + L.l2) * .998; T.multiplyScalar(1 / d); if (d > max) d = max; d = Math.max(d, Math.abs(L.l1 - L.l2) + .05);
  const c = clamp((L.l1 ** 2 + d * d - L.l2 ** 2) / (2 * L.l1 * d), -1, 1), s = Math.sqrt(1 - c * c); K.copy(pole).addScaledVector(T, -pole.dot(T)).normalize();
  U1.copy(T).multiplyScalar(c).addScaledVector(K, s); F1.copy(S).addScaledVector(T, d); m.B[k].position.copy(S).addScaledVector(U1, L.l1); m.B[e].position.copy(F1); F1.sub(m.B[k].position).normalize(); NN.crossVectors(U1, F1).normalize();
  if (NN.lengthSq() < .5) NN.crossVectors(U1, K).negate().normalize(); m.B[a].quaternion.copy(frame(U1, NN).multiply(L.q1)); m.B[k].quaternion.copy(frame(F1, NN).multiply(L.q2));
}
// Hand drehen und die Drehung zur Hälfte auf den Unterarm verteilen
function wrist(m, k, e, L, q) { const F = m.B[k].quaternion, r = F.clone().invert().multiply(q); let t = 2 * Math.atan2(r.x * L.ax.x + r.y * L.ax.y + r.z * L.ax.z, r.w); if (t > Math.PI) t -= 2 * Math.PI; else if (t < -Math.PI) t += 2 * Math.PI; F.multiply(Q().setFromAxisAngle(L.ax, t * .55)); m.B[e].quaternion.copy(q); }
const dirs = (f, p) => [V(...f).normalize(), V(...p).normalize()], RG = dirs([-.12, -.22, -1], [-1, 0, .12]), LG = dirs([.8, .12, -.55], [-.1, 1, .1]), LP = dirs([.25, -.1, -1], [1, .2, .2]);

const REST4 = [0, 0, 0, 0];
// limbs: kleine Unterschiede in der Lage von Beinen und Armen am Boden, clutch: Hände an die Wunde
// p: dt, w, speed, fw, sd (Weg nach vorn und zur Seite), duck, air, pitch, since (Zeit seit dem Schuss), load (0..1), busy, fl, fh, fs (Treffer), dead, rel
export function pose(m, p) {
  const { B, D } = m, dt = p.dt || 0, kk = Math.min(1, dt * 9 + (dt ? 0 : 1)), sp = m.sp = lerp(m.sp, p.speed || 0, kk), duck = p.duck || 0, air = p.air || 0, dead = p.dead || 0, pitch = (p.pitch || 0) * (1 - dead), fl = (p.fl || 0) ** 2, fs = p.fs || 0;
  m.dx = lerp(m.dx, p.sd || 0, kk); m.dz = lerp(m.dz, p.fw || 0, kk); const mv = clamp(sp / 1.2, 0, 1) * (1 - air), run = clamp((sp - 2.6) / 2.4, 0, 1), per = lerp(.95, .64, run) * (1 - duck * .1), duty = lerp(.6, .36, run);
  m.ph = (m.ph + dt / per) % 1; m.t = (m.t || 0) + dt; const ph = m.ph * 6.2832, l = Math.hypot(m.dx, m.dz) || 1, wx = m.dx / l, wz = -m.dz / l;
  m.up = lerp(m.up, run > .5 && !(p.since < 1.4) && !(p.load > 0) ? 0 : 1, Math.min(1, dt * 7)); const low = 1 - m.up, breath = Math.sin(m.t * 1.7) * .006 * (1 - mv);
  // Rumpf
  const lean = -(.1 + run * .13 * (m.dz > -.5 ? 1 : -.4) + duck * .26 + air * .1) * (1 - dead), yP = (-.42 * (1 - mv * .75) + mv * clamp(-Math.atan2(wx, Math.abs(wz) + .35) * .55 * (m.dz < -.3 ? -1 : 1), -.7, .7)) * (1 - dead), yC = -.44 * (1 - dead) * (GRIP[p.w]?.[1] && p.w !== 1 && p.w !== 9 ? 1 : .35) + Math.sin(ph) * .1 * mv * (.4 + low) + fl * .35 * fs;
  const bob = -Math.cos(ph * 2) * mv * lerp(.018, .034, run), hy = D.bones[PEL].y - .035 - mv * .03 - run * .035 - duck * .44 - air * .02 + bob;
  const qP = rx(lean * .45).multiply(ry(yP)).multiply(rz(Math.sin(ph) * .05 * mv)), qC = rx(lean + pitch * .32 + fl * (p.fh ? .12 : .26) + breath).multiply(ry(yC)).multiply(rz(-Math.sin(ph) * .03 * mv)), qH = rx(pitch * .75 + (p.w === 4 ? -.06 : -.03) - duck * .02 + fl * (p.fh ? .7 : .2) - dead * .3).multiply(ry(dead * .5 * (p.rel > 0 ? 1 : -1))).multiply(rz(-.1 * m.up * (1 - dead) + fl * .3 * fs));
  B[PEL].position.set(0, hy, -lean * .30 + duck * .07); B[PEL].quaternion.copy(qP); const mix = t => qP.clone().slerp(qC, t);
  hang(m, SP, PEL, mix(.3)); hang(m, SP1, SP, mix(.7)); hang(m, SP2, SP1, qC); hang(m, NECK, SP2, qC.clone().slerp(qH, .5)); hang(m, HEAD, NECK, qH); hang(m, LC, SP2, qC); hang(m, RC, SP2, qC); hang(m, LU, LC, qC); hang(m, RU, RC, qC); hang(m, LT, PEL, qP); hang(m, RT, PEL, qP);
  // Beine: Fuß steht am Boden und wandert unter dem Körper nach hinten, dann schwingt er vor
  const span = Math.min(sp * per * duty, lerp(.8, 1.02, run)) * (1 - duck * .25), mir = Math.cos(p.rel || 0) < 0 ? -1 : 1, qb = ry(p.rel || 0);
  for (const [s, a, k, e, toe, L, o] of [[-1, LT, LK, LA, LO, D.legL, 0], [1, RT, RK, RA, RO, D.legR, .5]]) {
    const u = (m.ph + o) % 1; let f, h = 0, tip = 0; if (u < duty) { f = .5 - u / duty; tip = -(Math.max(0, (u / duty - .6) / .4) ** 2) * .65; } else { const t = (u - duty) / (1 - duty); f = -.5 + ease(t); h = Math.sin(Math.PI * Math.min(1, t * 1.12)) * lerp(.11, .27, run) * (1 - t * .35); tip = -.65 * (1 - t) - Math.sin(t * Math.PI) * run * .5 + t * .25; }
    if (m.dz < -.3) tip *= -.4; const st = s < 0 ? -1 : 1; // linker Fuß steht vorn
    const rx0 = s * (.12 + duck * .05), rz0 = st * (.14 + duck * .16), G = V(lerp(rx0, s * lerp(.1, .06, run) + wx * f * span, mv), .102 + h * mv + Math.max(0, -tip) * .09 * mv, lerp(rz0, wz * f * span - .02, mv)); if (duck > .2 && s > 0) G.y += duck * (1 - mv) * .07;
    if (air) G.lerp(V(s * .12, hy - .62 - (s > 0 ? .1 : 0), s > 0 ? .22 : -.08), air); let yaw = lerp(s < 0 ? .12 : -.42, yP * .5 - s * .06, mv), tp = tip * mv + (duck > .2 && s > 0 ? -duck * (1 - mv) * .6 : 0) - air * .5;
    const pole = V(s * (.18 + duck * .28), 0, -1).applyAxisAngle(YA, yaw * .5); if (dead) { const li = p.limbs || REST4, w = s * mir * (.2 + li[o ? 1 : 0] * .1); G.lerp(V(w, (s > 0 ? .1 : .34) + (li[o ? 1 : 0] + .5) * .1, -.03).applyQuaternion(qb), dead * dead); pole.lerp(V(s * 1, 0, -.35), dead); tp = -dead * .9; yaw = -s * .5 * dead; }
    reach(m, a, k, e, L, G, pole.normalize()); const q = ry(yaw).multiply(rx(tp)); if (dead) q.slerp(B[k].quaternion, dead * .6); B[e].quaternion.copy(q); hang(m, toe, e, tp < 0 && !dead ? ry(yaw).multiply(rx(tp * .35)) : q);
  }
  // Waffe
  const g = GRIP[p.w] || REST, ld = p.load > 0 ? ease(p.load / .14) * (1 - ease((p.load - .86) / .14)) : 0, kick = p.since < .09 ? (1 - p.since / .09) * .035 : 0, long = p.w > 1 && p.w < 6, H = m.hold;
  const gq = rx(pitch - low * (long ? .5 : .75) + ld * .3 - (p.busy ? .9 : 0) + kick * .6).multiply(ry(low * (long ? .75 : .15) + ld * .25)).multiply(rz(-ld * .35 + low * .12)), A = V(0, D.bones[LU].y, 0).sub(D.bones[SP2]).applyQuaternion(qC).add(B[SP2].position);
  const O = V(g[0][0] + low * .02, g[0][1] - low * .13 - ld * .06 - (p.busy ? .16 : 0) - duck * .01 + breath * .7, g[0][2] + kick + low * .05 + ld * .02).applyQuaternion(rx(pitch * .9)); H.position.copy(A).add(O); H.quaternion.copy(gq);
  // Hände
  const put = (a, k, e, L, inv, at, [f, n], pole, hang0) => { const q = gq, F = f.clone().applyQuaternion(q), N = n.clone().applyQuaternion(q), W = V(...at).applyQuaternion(q).add(H.position).addScaledVector(F, -.085).addScaledVector(N, -.032); let hq = frame(F, N).multiply(inv);
    if (hang0 > 0) { W.lerp(HP, hang0); } if (p.clutch > 0) W.lerp(V((a === LU ? -.05 : .08), 1.24, -.25).applyQuaternion(qC).add(V(0, hy - D.bones[PEL].y, -.02)), p.clutch * (a === LU ? 1 : .6)); if (dead) { const s = a === LU ? -1 : 1, li = (p.limbs || REST4)[s > 0 ? 2 : 3], low0 = (p.duck || 0) * .44, t = V(s * mir * (.5 - Math.abs(li) * .12), (s > 0 ? 1.05 : 1.55) + li * .3 - low0, -.02).applyQuaternion(qb); W.lerp(t, ease(dead * 1.15) * dead); pole.lerp(V(s, -.4, 0), dead); }
    reach(m, a, k, e, L, W, pole.normalize()); if (dead) hq = hq.slerp(B[k].quaternion, ease(dead * 1.6)); wrist(m, k, e, L, hq); };
  put(RU, RF, RH, D.armR, D.hR, [.004, -.045, .018], RG, V(.75, -1, .35));
  let at = g[1], grip = p.w === 1 ? LP : LG; HP.set(-.27, hy + .03, -.24).applyQuaternion(ry(yP * .5)); let away = at ? 0 : 1 - .25 * run;
  if (!at) at = [-.2, -.12, 0]; else if (ld) { const t = p.load, mag = [0, p.w === 1 ? -.1 : -.12, p.w === 1 ? .02 : -.09], c = p.w === 5 ? ease(t / .1) : ease(t / .13) * (1 - ease((t - .7) / .12)); at = at.map((v, i) => lerp(v, mag[i], c)); away = p.w === 5 ? (.5 - .5 * Math.cos(clamp((t - .12) / .72, 0, 1) * 25.13)) * .7 : ease((t - .18) / .14) * (1 - ease((t - .44) / .16)); }
  put(LU, LF, LH, D.armL, D.hL, at, grip, V(-.55, -1, .1), away);
}
const HP = V();

// ---- Eigene Arme im Bild: dieselben Ärmel und Hände, feiner unterteilt, rechte Hand am Griff, linke am Vorderschaft (wandert je nach Waffe) ----
function arm(D, [a, k, e], L, inv, at, [f, n], shoulder, pole, fine) {
  const G = D.body, P = G.attributes.position, N = G.attributes.normal, U = G.attributes.uv, J = G.attributes.skinIndex, W = G.attributes.skinWeight, ix = G.index.array, own = new Set([a, k, e]), B = []; for (const b of [a, k, e]) B[b] = { position: V(), quaternion: Q() }; B[a].position.set(...shoulder);
  const m = { B, D }; reach(m, a, k, e, L, V(...at).addScaledVector(f, -.085).addScaledVector(n, -.032), V(...pole).normalize()); wrist(m, k, e, L, frame(f, n).multiply(inv));
  const map = new Map(), vs = [], tri = [], sum = i => { let s = 0; for (let c = 0; c < 4; c++) if (own.has(J.getComponent(i, c))) s += W.getComponent(i, c); return s; };
  const vert = i => { let q = map.get(i); if (q !== undefined) return q; const p = V(), r = V(), t = V(); let s = sum(i); for (let c = 0; c < 4; c++) { const b = J.getComponent(i, c), w = W.getComponent(i, c) / s; if (!w || !own.has(b)) continue; t.fromBufferAttribute(P, i).sub(D.bones[b]).applyQuaternion(B[b].quaternion).add(B[b].position); p.addScaledVector(t, w); t.fromBufferAttribute(N, i).applyQuaternion(B[b].quaternion); r.addScaledVector(t, w); } q = vs.length; vs.push({ p, n: r.normalize(), u: [U.getX(i), U.getY(i)] }); map.set(i, q); return q; };
  for (let i = 0; i < ix.length; i += 3) if ([0, 1, 2].every(c => sum(ix[i + c]) > .55)) tri.push([vert(ix[i]), vert(ix[i + 1]), vert(ix[i + 2])]);
  // Unterteilen: neue Punkte wölben sich entlang der Flächenrichtungen, so werden Finger und Ärmel rund
  let T = tri; for (let r = 0; r < fine; r++) { const mid = new Map(), half = (i, j) => { const key = i < j ? i * 1e6 + j : j * 1e6 + i; let q = mid.get(key); if (q !== undefined) return q; const A = vs[i], C = vs[j], p = A.p.clone().add(C.p).multiplyScalar(.5), x = p.clone().addScaledVector(A.n, -A.n.dot(p.clone().sub(A.p))), y = p.clone().addScaledVector(C.n, -C.n.dot(p.clone().sub(C.p))); p.lerp(x.add(y).multiplyScalar(.5), .7); q = vs.length; vs.push({ p, n: A.n.clone().add(C.n).normalize(), u: [(A.u[0] + C.u[0]) / 2, (A.u[1] + C.u[1]) / 2] }); mid.set(key, q); return q; }; const O = []; for (const [x, y, z] of T) { const i = half(x, y), j = half(y, z), l = half(z, x); O.push([x, i, l], [i, y, j], [l, j, z], [i, j, l]); } T = O; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(vs.flatMap(v => v.p.toArray()), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(vs.flatMap(v => v.n.toArray()), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(vs.flatMap(v => v.u), 2)); g.setIndex(T.flat()); return g;
}
export function hands(side) {
  const D = DATA[side], n = LOW ? 1 : 2, g = new THREE.Group(), mk = q => { const m = new THREE.Mesh(q, D.mat); m.frustumCulled = false; return m; };
  g.right = mk(arm(D, [RU, RF, RH], D.armR, D.hR, [.004, -.045, .018], RG, [.2, -.3, .55], [.5, -1, 0], n)); g.left = mk(arm(D, [LU, LF, LH], D.armL, D.hL, [.01, -.004, -.285], LG, [-.33, -.34, .2], [-.6, -1, 0], n)); g.add(g.right, g.left); return g;
}
