// Soldaten und Hände: aus weich verschmolzenen Körpern modelliert (Abstandsfelder), daraus ein glattes Netz.
import * as THREE from './three.js';
import { LOW, noise, dress, local } from './mat.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lin = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };

// ---- Grundkörper: Abstand eines Punkts zur Oberfläche ----
const cap = (a, b, r0, r1 = r0, sz = 1) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L = bx * bx + by * by + bz * bz || 1e-9, r = Math.max(r0, r1); return { f: (x, y, z) => { const px = x - a[0], py = y - a[1], pz = (z - a[2]) / sz, t = clamp((px * bx + py * by + pz * bz) / L, 0, 1); return (Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (r0 + (r1 - r0) * t)) * (sz < 1 ? sz : 1); }, b: [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r * Math.max(1, sz), Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r * Math.max(1, sz)] }; };
const box = (c, h, r = .012, ry = 0, rx = 0) => { const cs = Math.cos(ry), sn = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), m = Math.hypot(...h); return { f: (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; let X = x * cs - z * sn, Z = x * sn + z * cs; const Y = y * cx + Z * sx; Z = -y * sx + Z * cx; const a = Math.abs(X) - h[0] + r, b = Math.abs(Y) - h[1] + r, d = Math.abs(Z) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; }, b: [c[0] - m, c[1] - m, c[2] - m, c[0] + m, c[1] + m, c[2] + m] }; };
const ell = (c, r) => ({ f: (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = Math.hypot(a, b, d), q = Math.hypot(a / r[0], b / r[1], d / r[2]) || 1e-6; return k * (k - 1) / q; }, b: [c[0] - r[0], c[1] - r[1], c[2] - r[2], c[0] + r[0], c[1] + r[1], c[2] + r[2]] });
const cut = (s, t) => ({ f: (x, y, z) => Math.max(s.f(x, y, z), -t.f(x, y, z)), b: s.b });

// Teile: {s: Körper, c: Farbe oder Funktion, k: Verschmelzung mit dem Vorherigen, w: Faltenwurf}
function sculpt(parts, cell) {
  const B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const p of parts) for (let i = 0; i < 3; i++) { B[i] = Math.min(B[i], p.s.b[i]); B[i + 3] = Math.max(B[i + 3], p.s.b[i + 3]); }
  const pad = cell * 2.5, o = B.slice(0, 3).map(v => v - pad), n = [0, 1, 2].map(i => Math.ceil((B[i + 3] - B[i] + 2 * pad) / cell) + 1); let hit = 0;
  const field = (x, y, z) => { let d = 1e9; hit = 0; for (let i = 0; i < parts.length; i++) { const p = parts[i], b = p.s.b, far = Math.max(b[0] - x, x - b[3], b[1] - y, y - b[4], b[2] - z, z - b[5]); if (far > d + .05 && far > .05) continue; let e = p.s.f(x, y, z); if (p.w && e < .05) e += p.w * (noise(x * 13 + y * 5, y * 21 + 40, z * 13 + 9) - .5) + p.w * .5 * (noise(x * 34, y * 40 + 9, z * 34 + 5) - .5); const k = p.k || 0; if (e < d) hit = i; if (k && Math.abs(d - e) < k) { const h = (k - Math.abs(d - e)) / k; d = Math.min(d, e) - h * h * k * .25; } else d = Math.min(d, e); } return d; };
  const [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[id(i, j, k)] = field(o[0] + i * cell, o[1] + j * cell, o[2] + k * cell);
  // Netz nach dem Verfahren "surface nets": ein Punkt je Zelle, die von der Oberfläche geschnitten wird
  const idx = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], C = [], T = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) if (F[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))] < 0) m |= 1 << q; if (!m || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, c = 0; for (let a = 0; a < 8; a++) for (const e of [1, 2, 4]) { if (a & e) continue; const b = a | e; if ((m >> a & 1) === (m >> b & 1)) continue; const fa = F[id(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2))], fb = F[id(i + (b & 1), j + (b >> 1 & 1), k + (b >> 2))], t = fa / (fa - fb); sx += (a & 1) + (e === 1 ? t : 0); sy += (a >> 1 & 1) + (e === 2 ? t : 0); sz += (a >> 2) + (e === 4 ? t : 0); c++; }
    const x = o[0] + (i + sx / c) * cell, y = o[1] + (j + sy / c) * cell, z = o[2] + (k + sz / c) * cell, e = cell * .6, a = field(x + e, y, z) - field(x - e, y, z), b = field(x, y + e, z) - field(x, y - e, z), d = field(x, y, z + e) - field(x, y, z - e), l = Math.hypot(a, b, d) || 1;
    // Hohlkehlen dunkler: liegt knapp vor der Oberfläche schon wieder etwas, ist es dort schattig
    const nx0 = a / l, ny0 = b / l, nz0 = d / l; let ao = 0; for (const s of [.02, .05]) ao += clamp((s - field(x + nx0 * s, y + ny0 * s, z + nz0 * s)) / s, 0, 1); field(x, y, z); const q = parts[hit].c, col = typeof q === 'function' ? q(x, y, z) : q, sh = 1 - ao * .33;
    idx[id(i, j, k)] = P.length / 3; P.push(x, y, z); N.push(nx0, ny0, nz0); C.push(col[0] * sh, col[1] * sh, col[2] * sh);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const f = F[id(i, j, k)] < 0; for (let a = 0; a < 3; a++) { const g = F[id(i + (a === 0), j + (a === 1), k + (a === 2))] < 0; if (f === g) continue; const Q = a === 0 ? [id(i, j - 1, k - 1), id(i, j, k - 1), id(i, j, k), id(i, j - 1, k)] : a === 1 ? [id(i - 1, j, k - 1), id(i - 1, j, k), id(i, j, k), id(i, j, k - 1)] : [id(i - 1, j - 1, k), id(i, j - 1, k), id(i, j, k), id(i - 1, j, k)], [A, B2, C2, D] = Q.map(v => idx[v]); if (A < 0 || B2 < 0 || C2 < 0 || D < 0) continue; f ? T.push(A, B2, C2, A, C2, D) : T.push(A, C2, B2, A, D, C2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(T); return g;
}

// ---- Kleidung: Terroristen in Braun und Oliv, Antiterror in dunklem Blaugrau. Farbige Armbinde zum Erkennen ----
const camo = (a, b, c, s = 9) => { const L = [a, b, c].map(lin); return (x, y, z) => { const n = noise(x * s + 3, y * s + 7, z * s + 11), m = noise(x * s * 1.3 + 31, y * s * 1.3 + 17, z * s * 1.3 + 23); return n > .58 ? L[1] : m > .62 ? L[2] : L[0]; }; };
const LOOK = [
  { coat: camo('#6b5636', '#4a3d28', '#83704a'), pants: camo('#4c4a36', '#3a3a2a', '#5d583e'), vest: lin('#3b382a'), pouch: lin('#4a4632'), boots: lin('#2a221b'), glove: lin('#2b2926'), skin: lin('#b98563'), mask: lin('#23221f'), hat: lin('#3d3528'), band: lin('#b04e1c'), helm: camo('#6a6245', '#4e4a34', '#7d7452', 14) },
  { coat: camo('#33435a', '#27344a', '#42536b'), pants: camo('#2b3646', '#222b39', '#364355'), vest: lin('#15191f'), pouch: lin('#1d232b'), boots: lin('#141519'), glove: lin('#17191d'), skin: lin('#c4967a'), mask: lin('#14171c'), hat: lin('#1a1f28'), band: lin('#2b68ab'), helm: lin('#2a3341') },
];
// Gewebe, Nähte und feine Falten hängen am Körper, nicht an der Welt
let fabric; const cloth = () => fabric ||= local(dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), { vary: .001, head: 'varying vec3 vOb;', extra: `
 float fold = fb(vec2(vOb.x * 9. + vOb.y * 5., vOb.y * 30. + vOb.z * 14.)); vec3 tw = sin(vOb * vec3(2600., 2600., 2600.) + vOb.yzx * 1500.); float near = smoothstep(2.2, .5, length(vViewPosition));
 diffuseColor.rgb *= (.72 + fold * .56) * (1. + near * .10 * (tw.x + tw.y * tw.z) + near * .3 * (vn(vOb.xy * 420. + vOb.z * 300.) - .5));` }));
const cache = {};
function partsOf(side) {
  const c = LOOK[side], S = LOW ? 1.9 : 1.2, blk = lin('#0f1013'), P = {};
  const leg = s => [sculpt([{ s: cap([0, .03, 0], [0, -.42, .005], .098, .066, 1.12), c: c.pants, w: .012 }, { s: box([s * .085, -.17, 0], [.032, .085, .062], .015), c: c.pouch, k: .01 }, { s: cap([0, .02, 0], [0, .1, 0], .09, .1, 1.1), c: c.pants, k: .03 }], .0135 * S),
    sculpt([{ s: cap([0, 0, 0], [0, -.13, .012], .066, .063, 1.1), c: c.pants, w: .01 }, { s: cap([0, -.13, .012], [0, -.3, 0], .063, .05, 1.1), c: c.pants, k: .03, w: .012 }, { s: box([0, -.01, -.052], [.048, .062, .022], .02), c: c.vest, k: .008 }, { s: cap([0, -.27, 0], [0, -.37, 0], .056, .052, 1.1), c: c.boots, k: .008 }, { s: box([0, -.395, -.055], [.047, .042, .125], .034), c: c.boots, k: .035 }, { s: box([0, -.43, -.05], [.05, .014, .132], .01), c: blk }], .0125 * S)];
  P.legL = leg(-1); P.legR = leg(1);
  const chest = [{ s: cap([0, -.02, 0], [0, .22, 0], .15, .145, .8), c: c.pants, w: .01 }, { s: cap([0, .16, 0], [0, .38, -.005], .152, .172, .78), c: c.coat, k: .05, w: .014 }, { s: cap([-.15, .44, 0], [.15, .44, 0], .078, .078, 1.05), c: c.coat, k: .07, w: .01 }, { s: cap([0, .46, .005], [0, .56, 0], .066, .056), c: c.mask, k: .04 },
    { s: cap([0, .075, 0], [0, .105, 0], .166, .166, .84), c: blk }, { s: box([0, .32, -.115], [.135, .15, .034], .022), c: c.vest, k: .01 }, { s: box([0, .32, .118], [.14, .165, .03], .022), c: c.vest, k: .01 }, { s: box([0, .25, 0], [.176, .06, .11], .03), c: c.vest, k: .012 }, { s: box([.09, .455, 0], [.028, .03, .125], .016, 0, 0), c: c.vest, k: .01 }, { s: box([-.09, .455, 0], [.028, .03, .125], .016), c: c.vest, k: .01 },
    ...[-.088, 0, .088].map(x => ({ s: box([x, .225, -.165], [.037, .075, .024], .01), c: c.pouch, k: .004 })), ...[-.088, 0, .088].map(x => ({ s: box([x, .285, -.17], [.036, .016, .026], .008), c: c.vest })), { s: box([.105, .40, -.16], [.03, .045, .018], .008), c: blk }, { s: cap([.12, .43, -.155], [.125, .56, -.13], .005), c: blk }, { s: box([-.075, .395, -.153], [.045, .018, .008], .004), c: side ? lin('#c9d2dc') : c.pouch },
    { s: box([-.165, .06, 0], [.034, .06, .06], .016), c: c.pouch, k: .008 }, { s: box([.17, .03, .02], [.03, .08, .05], .014), c: blk, k: .008 }];
  chest.push(side ? { s: box([0, .33, .165], [.085, .1, .035], .02), c: c.pouch, k: .01 } : { s: box([0, .32, .19], [.125, .165, .07], .05), c: c.pouch, k: .015, w: .012 }); if (side) chest.push({ s: box([0, .4, .203], [.07, .022, .004], .003), c: lin('#c9d2dc') });
  P.chest = sculpt(chest, .0135 * S);
  const head = [{ s: ell([0, .135, .012], [.079, .105, .096]), c: (x, y, z) => z < -.05 && y > .125 && y < .162 && Math.abs(x) < .062 ? Math.hypot(Math.abs(x) - .031, (y - .143) * 1.5) < .0105 ? lin('#17120f') : c.skin : c.mask }, { s: ell([0, .085, -.03], [.055, .058, .065]), c: c.mask, k: .04 }, { s: cap([0, .125, -.083], [0, .105, -.099], .011, .014), c: c.mask, k: .02 }, { s: cap([0, 0, .01], [0, .06, .01], .056, .054), c: c.mask, k: .03 }];
  if (side) head.push({ s: box([0, .146, -.078], [.074, .03, .026], .02), c: lin('#0e1014') }, { s: box([0, .147, -.1], [.062, .021, .01], .009), c: lin('#28384c') }, { s: cut(ell([0, .16, .012], [.087, .098, .104]), box([0, .05, -.05], [.2, .125, .2], .001)), c: c.hat, k: .004 }, { s: ell([.083, .125, .012], [.02, .035, .03]), c: blk }, { s: ell([-.083, .125, .012], [.02, .035, .03]), c: blk });
  else head.push({ s: cut(ell([0, .165, .012], [.087, .092, .103]), box([0, .06, -.02], [.2, .115, .2], .001)), c: c.hat, k: .004, w: .008 }, { s: cap([-.02, .182, .012], [.02, .182, .012], .069, .069, 1.12), c: c.hat, k: .02 }, { s: cap([-.03, .02, 0], [.03, .02, 0], .068, .068, 1.1), c: c.hat, k: .02, w: .02 });
  P.head = sculpt(head, .0085 * S);
  const dome = cut(cut(ell([0, .158, .012], [.112, .122, .134]), ell([0, .15, .012], [.098, .108, .12])), box([0, .02, -.03], [.2, .115, .3], .001));
  P.helmet = sculpt([{ s: dome, c: c.helm }, { s: box([.104, .115, .02], [.01, .05, .035], .01), c: c.vest, k: .01 }, { s: box([-.104, .115, .02], [.01, .05, .035], .01), c: c.vest, k: .01 }, { s: box([0, .225, -.108], [.022, .022, .012], .005, 0, -.5), c: blk }, { s: box([.112, .17, .02], [.006, .01, .05], .004), c: blk }, { s: box([-.112, .17, .02], [.006, .01, .05], .004), c: blk }, { s: cap([-.1, .09, 0], [0, .03, -.062], .006), c: blk }, { s: cap([.1, .09, 0], [0, .03, -.062], .006), c: blk }], .0095 * S);
  const sl = (a, b, d) => [{ s: cap(a, b, .069, .054), c: c.coat, w: .013 }, { s: cap(b, d, .054, .041), c: c.coat, k: .03, w: .013 }], mid = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const hand = (w, h) => [{ s: cap(w, h, .036, .034), c: c.glove, k: .01 }, { s: ell(h, [.042, .046, .044]), c: c.glove, k: .02 }], A = [.2, -.01, 0], Bb = [.265, -.22, -.09], C = [.12, -.14, -.31], E = [-.2, -.01, 0], F = [-.215, -.2, -.22], G = [.01, -.115, -.545];
  P.arms = sculpt([...sl(A, Bb, C), ...hand(C, [.085, -.12, -.35]), ...sl(E, F, G), ...hand(G, [.045, -.1, -.6]), { s: cap(mid(E, F, .38), mid(E, F, .56), .071, .068), c: c.band }, { s: cap(mid(A, Bb, .38), mid(A, Bb, .56), .071, .068), c: c.band }, { s: box(mid(Bb, C, .02), [.04, .045, .035], .02), c: c.vest, k: .01 }], .0125 * S);
  return P;
}
export function soldier(side) {
  const P = cache[side] ||= partsOf(side), root = new THREE.Group(), hips = new THREE.Group(), chest = new THREE.Group(), aim = new THREE.Group(), head = new THREE.Group(), mk = g => { const m = new THREE.Mesh(g, cloth()); m.castShadow = m.receiveShadow = true; return m; }; root.add(hips);
  const leg = (s, q) => { const up = new THREE.Group(), low = new THREE.Group(); up.add(mk(q[0])); low.add(mk(q[1])); low.position.y = -.43; up.add(low); up.position.set(s * .095, 0, 0); hips.add(up); return { up, low }; }, L = leg(-1, P.legL), Rr = leg(1, P.legR);
  chest.add(mk(P.chest)); hips.add(chest); head.add(mk(P.head)); const helmet = mk(P.helmet); helmet.visible = false; head.add(helmet); head.position.y = .565; chest.add(head); aim.add(mk(P.arms)); aim.position.set(0, .46, 0); chest.add(aim); const hold = new THREE.Group(); hold.position.set(.08, -.07, -.36); aim.add(hold); hips.position.y = .92;
  return { root, hips, helmet, chest, head, aim, hold, L, R: Rr };
}

// ---- Eigene Arme im Bild: rechte Hand am Griff, linke am Vorderschaft (wandert je nach Waffe) ----
export function hands(side) {
  const c = LOOK[side], cell = LOW ? .0082 : .0056, seam = c.glove.map(v => v * 1.9 + .006), pad = c.glove.map(v => v * .55), w = .015;
  const finger = (P, r) => P.slice(1).map((p, i) => ({ s: cap(P[i], p, r - i * .0008, r - (i + 1) * .0008), c: i === 0 ? c.glove : pad, k: .006 }));
  const right = sculpt([{ s: cap([.19, -.33, .46], [.062, -.135, .135], .062, .047), c: c.coat, w }, { s: cap([.066, -.142, .147], [.056, -.127, .122], .049, .047), c: seam }, { s: cap([.058, -.13, .125], [.03, -.075, .062], .036, .034), c: c.glove, k: .012 }, { s: ell([.021, -.058, .042], [.029, .042, .036]), c: c.glove, k: .025 }, { s: box([.043, -.048, .03], [.006, .022, .024], .005), c: pad, k: .006 },
    ...finger([[.03, -.03, .03], [.031, -.014, -.022], [.025, -.012, -.062]], .0105), ...[-.041, -.063, -.084].flatMap((y, i) => finger([[.031, y - .004, .034 + i * .004], [.032, y, -.014 + i * .006], [.006, y, -.03 + i * .006], [-.02, y, -.014 + i * .006]], .0108 - i * .0005)), ...finger([[.012, -.02, .052], [-.021, -.012, .03], [-.027, -.012, -.006]], .0118)], cell);
  const left = sculpt([{ s: cap([-.29, -.36, .14], [-.075, -.115, -.2], .062, .047), c: c.coat, w }, { s: cap([-.083, -.124, -.188], [-.066, -.105, -.214], .049, .047), c: seam }, { s: cap([-.068, -.107, -.212], [-.025, -.058, -.262], .035, .034), c: c.glove, k: .012 }, { s: ell([-.008, -.036, -.276], [.037, .021, .046]), c: c.glove, k: .022 },
    ...[-.244, -.266, -.288, -.309].flatMap((z, i) => finger([[-.012, -.036, z + .002], [.026, -.028, z], [.04, -.002, z - .001], [.036, .022, z - .002]], .0106 - (i === 3 ? .0014 : 0))), ...finger([[-.028, -.032, -.258], [-.04, -.004, -.276], [-.036, .024, -.29]], .0118)], cell);
  const g = new THREE.Group(), mk = q => { const m = new THREE.Mesh(q, cloth()); m.frustumCulled = false; return m; }; g.right = mk(right); g.left = mk(left); g.add(g.right, g.left); return g;
}
