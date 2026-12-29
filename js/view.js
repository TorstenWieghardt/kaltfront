// Darstellung: zeigt das Dorf (world.js), Figuren, Waffe in der Hand und Effekte.
import * as THREE from './three.js';
import { W, D, HOUSES, heightAt, houseAt, indoorWood, rayMap, sees, kindAt } from './map.js';
import { cloud, stir, clearCloud } from './rauch.js';
import { WEAPONS, C4, KNIFE, PISTOL, SNIPER, SHOTGUN, dirOf } from './sim.js';
import * as A from './art.js';
import { Post } from './post.js';
import { LOW, canvas, tex, photo, loaded } from './mat.js';
import { buildWorld } from './world.js';
const BLOOD = 0xb80d10;
import { soldier, hands, pose, people } from './soldat.js';
import { gun, casing } from './guns.js';
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Haltung je Waffe: Ort im Bild, Versatz der linken Hand am Vorderschaft
const HOLD = { 0: [[.17, -.17, -.36]], 1: [[.105, -.155, -.5], [.024, -.012, .232]], 2: [[.12, -.185, -.46], [0, .022, .06]], 3: [[.12, -.195, -.45], [0, .038, .0]], 4: [[.13, -.21, -.44], [0, .02, .06]], 5: [[.13, -.18, -.44], [0, .012, -.05]], 9: [[.115, -.17, -.4], [-.17, .03, .27]] };
const step = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, up = (a, b, c, d, t) => step(a, b, t) * (1 - step(c, d, t)), rnd = (a = 1, b = -a) => b + Math.random() * (a - b);
const WOODY = new Set(['stack', 'big', 'crate', 'logs']), METAL = new Set(['car', 'van']);
// Woraus besteht die getroffene Stelle?
export const matAt = h => { const io = indoorWood(h.x - h.n[0] * .06, h.y, h.z - h.n[2] * .06, Math.abs(h.n[1]) > .5); if (io !== null) return io ? 'wood' : 'stone'; const k = kindAt(h.x - h.n[0] * .06, h.z - h.n[2] * .06); return h.n[1] > .5 && h.y < .15 ? 'snow' : WOODY.has(k) || k === 'tree' || k === 'deck' ? 'wood' : METAL.has(k) ? 'metal' : k === 'snow' || k === 'sacks' ? 'snow' : 'stone'; };

const air = o => { o.layers.set(1); return o; }; // Ebene 1: Rauch, Funken, Schnee und Namen, kommt nach den Eckenschatten
export class View {
  constructor(cv) {
    const r = this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = LOW ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.27; r.autoClear = false;
    const s = this.scene = new THREE.Scene(), HAZE = new THREE.Color(0xa9b9cf); s.fog = new THREE.FogExp2(HAZE, .0038);
    this.cam = new THREE.PerspectiveCamera(74, 1, .06, 700); this.cam.rotation.order = 'YXZ'; this.cam.layers.enable(1);
    this.sunDir = new THREE.Vector3(-.66, .5, .56).normalize();
    const sun = this.sun = new THREE.DirectionalLight(0xffdcb4, 3.7); sun.castShadow = true; sun.shadow.mapSize.setScalar(LOW ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 150 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .04; sun.shadow.radius = 2.2; s.add(sun, sun.target);
    // Himmel: Foto eines Wintertags, so gedreht, dass seine Sonne zu den Schatten passt. Unter dem Horizont liegt Schnee
    const off = .6 - .5 - Math.atan2(this.sunDir.z, this.sunDir.x) / (Math.PI * 2), sky = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { map: { value: photo('himmel') }, off: { value: off }, haze: { value: HAZE }, gain: { value: 1.5 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform sampler2D map; uniform float off, gain; uniform vec3 haze; varying vec3 d; void main(){ vec3 n = normalize(d); float u = atan(n.z, n.x) / 6.2831853 + .5 + off, e = degrees(asin(clamp(n.y,-1.,1.)));
        vec3 c = textureLod(map, vec2(fract(u), clamp((e + 1.8) / 91.8, .012, .998)), 0.).rgb * gain; c = mix(c, haze, smoothstep(7., -.5, e) * .85); gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    this.sky = sky; s.add(sky); this.level = LOW ? 0 : 1; this.post = null; s.environmentIntensity = 1;
    this.world = buildWorld(s);
    this.ready = Promise.all([loaded(), people]).then(() => { const g = new THREE.Scene(), q = sky.clone(), snow = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12, 0, 6.3, 1.62, 1.6), new THREE.MeshBasicMaterial({ color: 0x8d9bb2, side: THREE.BackSide })); q.position.set(0, 0, 0); g.add(q, snow); const pm = new THREE.PMREMGenerator(r); s.environment = this.vs.environment = pm.fromScene(g, 0, .1, 1000).texture; pm.dispose(); this.warmUp(); });
    // Waffe in der Hand bekommt eine eigene Szene, damit sie nie in Wänden steckt
    const v = this.vs = new THREE.Scene(); this.vc = new THREE.PerspectiveCamera(56, 1, .01, 10);
    this.vsun = new THREE.DirectionalLight(0xffd2a0, 3); v.add(this.vsun, this.vsun.target); { const S = this.vsun.shadow; S.mapSize.setScalar(2048); Object.assign(S.camera, { left: -.75, right: .75, top: .75, bottom: -.75, near: .1, far: 6 }); S.bias = -.0006; S.normalBias = .004; this.vsun.target.position.set(.1, -.2, -.6); } v.environmentIntensity = 1.5; this.vflash = new THREE.PointLight(0xffb050, 0, 4); this.vflash.position.set(.1, 0, -1); v.add(this.vflash);
    this.arm = new THREE.Group(); v.add(this.arm);
    this.models = WEAPONS.map((_, i) => gun(i, true)); this.sleeves = []; this.arm.rotation.order = 'YXZ';
    this.bursts = [0, 1, 2].map(() => tex(A.burstTex())); const flash = () => new THREE.SpriteMaterial({ map: this.bursts[0], blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
    this.vmFlash = new THREE.Sprite(flash()); this.vmFlash.visible = false; v.add(this.vmFlash); this.newFlash = flash;
    this.light = new THREE.PointLight(0xffa040, 0, 14); s.add(this.light);
    this.puff = tex(A.puffTex()); this.initFx(); this.actors = []; this.rec = { z: 0, x: 0, y: 0, r: 0, vz: 0, vx: 0, vy: 0, vr: 0 }; this.jolt = 0; this.warm = 0; this.bob = 0; this.sway = [0, 0]; this.fov = 74; this.shake = 0; this.t = 0; this.q = 1;
    this.size();
  }
  // Alles einmal zeichnen, solange der Ladebildschirm steht. Sonst stockt das Bild beim ersten Schuss, bei der ersten Explosion und bei jeder neuen Waffe.
  warmUp() {
    const s = this.scene, r = this.r, was = [], arm = [...this.arm.children], g = new THREE.Group(), h = new THREE.Group(); s.add(g); this.vs.add(h);
    WEAPONS.forEach((_, i) => g.add(gun(i))); for (const side of [0, 1]) { const m = soldier(side); g.add(m.root, this.tag('Test', side)); m.helmet.visible = true; h.add(this.sleeves[side] ||= hands(side)); } h.add(...this.models);
    const c0 = air(cloud({ x: 38, y: 1.2, z: 26, r: 3.5 }, this.sunDir, this.fine())); g.add(c0); this.bombMark(null, null, true);
    for (const t of this.bursts) r.initTexture(t);
    for (const q of [s, this.vs]) q.traverse(o => { was.push([o, o.visible, o.frustumCulled, o.count]); o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !o.count) o.count = 1; });
    this.cam.position.set(W / 2, 12, D / 2); this.paint(true);
    for (const [o, v, f, c] of was) { o.visible = v; o.frustumCulled = f; if (o.isInstancedMesh) o.count = c; } s.remove(g); this.keep = c0; /* hält das fertige Rauchprogramm im Speicher, sonst ruckelt der erste Rauch */ this.vs.remove(h); this.icons = this.shots(); h.clear(); if (arm.length) this.arm.add(...arm); r.setRenderTarget(null); r.clear();
  }
  // Bilder der Waffen für Kaufmenü, Waffenliste und Abschussliste, direkt aus den eigenen Modellen
  shots() {
    const r = this.r, w = 384, h = 144, t = new THREE.WebGLRenderTarget(w, h, { samples: 4 }), s = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 4), px = new Uint8Array(w * h * 4), l = new THREE.DirectionalLight(0xfff0dd, 3.2), old = r.getClearColor(new THREE.Color()), oa = r.getClearAlpha();
    s.environment = this.scene.environment; s.environmentIntensity = 2.6; l.position.set(2, 3, 1); s.add(l); const out = WEAPONS.map((_, i) => {
      const m = gun(i, true); s.add(m); const b = new THREE.Box3().setFromObject(m), q = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()), side = i !== C4, hw = Math.max((side ? z.z : z.x) / 2 * 1.04, z.y / 2 * 1.06 * w / h, i === 1 ? .15 : .06), hh = hw * h / w; Object.assign(c, { left: -hw, right: hw, top: hh, bottom: -hh }); c.updateProjectionMatrix(); c.position.copy(q); if (side) c.position.x += 2; else c.position.z += 2; c.lookAt(q);
      r.setRenderTarget(t); r.setClearColor(0, 0); r.clear(); r.render(s, c); r.readRenderTargetPixels(t, 0, 0, w, h, px); s.remove(m);
      return canvas(w, h, g => { const I = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 4, A = px[a + 3]; for (let k = 0; k < 3; k++) I.data[o + k] = A ? 255 * Math.min(1, px[a + k] / A) ** (1 / 2.2) : 0; I.data[o + 3] = A; } g.putImageData(I, 0, 0); }).toDataURL();
    }); r.setRenderTarget(null); r.setClearColor(old, oa); t.dispose(); return out;
  }
  fine() { return [14, 30, 60][this.level]; }
  // Grafikstufe: 0 leicht, 1 mittel, 2 hoch
  quality(n) {
    if (n === this.level) return; this.level = n; const hi = n === 2, S = this.sun.shadow; if (hi) this.post ||= new Post(this.r); else this.post?.free();
    S.mapSize.setScalar([1024, 2048, 4096][n]); S.map?.dispose(); S.map = null; this.snow.geometry.setDrawRange(0, hi ? 3200 : n ? 1500 : 900); this.q = 1; this.size();
    this.vsun.castShadow = hi; this.vs.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = hi; }); for (const m of this.clouds.values()) this.scene.remove(m); this.clouds.clear(); if (this.icons) this.warmUp();
  }
  paint(gun) {
    const r = this.r; if (this.level === 2) return this.post.draw(this.scene, this.cam, gun && this.vs, this.vc, this.sun, this.sunDir);
    r.clear(); r.render(this.scene, this.cam); if (gun) { r.clearDepth(); r.render(this.vs, this.vc); }
  }
  size() {
    const w = this.r.domElement.clientWidth || innerWidth, h = this.r.domElement.clientHeight || innerHeight; this.r.setPixelRatio(Math.min(devicePixelRatio, this.level || LOW ? 2 : 1) * this.q); this.r.setSize(w, h, false); if (this.level === 2) this.post.size(this.r.domElement.width, this.r.domElement.height);
    this.cam.aspect = this.vc.aspect = w / h; this.vc.updateProjectionMatrix(); this.snow.material.uniforms.px.value = this.r.domElement.height;
  }

  // ---- Effekte ----
  initFx() {
    const s = this.scene, N = this.N = 900, g = new THREE.BufferGeometry();
    this.P = { p: new Float32Array(N * 3), c: new Float32Array(N * 4), s: new Float32Array(N), v: new Float32Array(N * 3), l: new Float32Array(N), m: new Float32Array(N).fill(1), g: new Float32Array(N), gr: new Float32Array(N), a: new Float32Array(N), i: 0 };
    g.setAttribute('position', new THREE.BufferAttribute(this.P.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.P.c, 4)); g.setAttribute('sz', new THREE.BufferAttribute(this.P.s, 1));
    const vs = 'attribute vec4 col; attribute float sz; varying vec4 c; varying float so; varying float ro; uniform float px; void main(){ c = col; ro = float(gl_VertexID) * 2.4; so = step(.14, sz); vec4 m = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * m; gl_PointSize = sz * px / max(.1,-m.z); }';
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 700 }, map: { value: this.puff } }, vertexShader: vs, fragmentShader: `uniform sampler2D map; varying vec4 c; varying float so; varying float ro; void main(){ vec2 q = gl_PointCoord - .5; float d = length(q); if (d > .5) discard; q = mat2(cos(ro), sin(ro), -sin(ro), cos(ro)) * q; vec4 t = texture2D(map, q + .5); gl_FragColor = vec4(c.rgb * mix(1., t.r * .5 + .5, so), c.a * mix(smoothstep(.5, .3, d), t.a, so));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); this.pts.frustumCulled = false; this.pts.renderOrder = 3; s.add(air(this.pts));
    // Schneefall: Würfel um die Kamera, läuft endlos um
    const n = 3200, f = new Float32Array(n * 3).map(() => Math.random() * 40), sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(f, 3));
    this.snow = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 700 }, t: { value: 0 }, cam: { value: new THREE.Vector3() } }, vertexShader: `uniform float px,t; uniform vec3 cam; varying float a; void main(){ vec3 q = position + vec3(t*.7+sin(t*.6+position.y)*.5, -t*1.5, t*.35); q = mod(q - cam, 40.) - 20.; vec3 w = q + cam; a = smoothstep(20.,12.,length(q))*smoothstep(.5,1.6,length(q)); if (w.y < 5.3 && (${HOUSES.map(h => `w.x > ${h.x}. && w.x < ${h.x + h.w}. && w.z > ${h.z}. && w.z < ${h.z + h.d}.`).join(' || ')})) a = 0.; vec4 m = viewMatrix * vec4(q + cam,1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(.03*px/max(.1,-m.z),1.5,14.); }`, fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(1.,1.,1.,a*.85*smoothstep(.5,.2,length(gl_PointCoord-.5))); }' })); this.snow.frustumCulled = false; this.snow.geometry.setDrawRange(0, 1500); s.add(air(this.snow));
    const decal = (t, color, count, o, wet) => { const q = { map: tex(t), color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, opacity: o }, m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), wet ? new THREE.MeshStandardMaterial({ ...q, roughness: wet, metalness: 0 }) : new THREE.MeshBasicMaterial(q), count); m.receiveShadow = !!wet; m.count = 0; m.k = 0; m.max = count; m.frustumCulled = false; s.add(m); return m; };
    this.holes = decal(A.holeTex(), 0xffffff, 160, 1); this.blood = decal(A.splatTex(), BLOOD, 120, 1, .4); this.spray = decal(A.sprayTex(), BLOOD, 80, 1, .45); this.drip = decal(A.dripTex(), BLOOD, 50, 1, .3); this.pools = decal(A.poolTex(), BLOOD, 24, 1, .16); this.grow = []; this.scorch = decal(A.scorchTex(), 0xffffff, 24, .9);
    this.tracers = Array.from({ length: 30 }, () => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; s.add(air(m)); return m; }); this.ti = 0;
    this.flashes = Array.from({ length: 10 }, () => { const m = new THREE.Sprite(this.newFlash()); m.visible = false; s.add(air(m)); return m; }); this.fi = 0;
    // Patronenhülsen fliegen, springen und bleiben eine Weile liegen
    const cm = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .9, roughness: .3 }); this.cases = Array.from({ length: LOW ? 14 : 36 }, () => { const m = new THREE.Mesh(casing(), cm); m.visible = false; m.v = [0, 0, 0]; s.add(m); return m; }); this.ci = 0; this.onCase = null; this.late = [];
    this.clouds = new Map(); this.nadeM = new Map(); this.itemM = new Map();
    this.bomb = new THREE.Group(); s.add(this.bomb); const c4 = gun(10, true); c4.scale.setScalar(1.75); c4.traverse(m => { m.receiveShadow = true; }); this.bomb.add(c4);
    this.lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(A.flakeTex()), color: 0xff2a1a, blending: THREE.AdditiveBlending, depthWrite: false })); this.lamp.position.set(.048, .11, .014); this.bomb.add(air(this.lamp));
  }
  part(x, y, z, vx, vy, vz, col, size, life, grav = 0, grow = 0, alpha = 1) {
    const P = this.P, i = P.i = (P.i + 1) % this.N; P.p.set([x, y, z], i * 3); P.v.set([vx, vy, vz], i * 3); P.c.set([col[0], col[1], col[2], alpha], i * 4); P.s[i] = size; P.l[i] = P.m[i] = life; P.g[i] = grav; P.gr[i] = grow; P.a[i] = alpha;
  }
  // up: wohin die Oberkante des Bildes zeigt, sonst zufällig gedreht. len: Länge in dieser Richtung
  stamp(m, p, n, size, up, len = size) {
    const o = new THREE.Object3D(), Z = new THREE.Vector3(...n), g = .012 + (m.k % 9) * .0007; o.position.set(p.x + n[0] * g, p.y + n[1] * g, p.z + n[2] * g);
    if (up) { const X = new THREE.Vector3(...up).cross(Z).normalize(), Y = Z.clone().cross(X); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); } else { o.lookAt(o.position.x + n[0], o.position.y + n[1], o.position.z + n[2]); o.rotateZ(Math.random() * 6.28); } o.scale.set(size, len, 1); o.updateMatrix();
    m.setMatrixAt(m.k, o.matrix); m.k = (m.k + 1) % m.max; m.count = Math.min(m.max, m.count + 1); m.instanceMatrix.needsUpdate = true;
  }
  clearRound() { for (const m of [this.holes, this.blood, this.scorch, this.spray, this.drip, this.pools]) { m.count = 0; m.k = 0; } this.grow.length = 0; for (const a of this.actors) a.pool = 0; }
  flashAt(x, y, z, s) { const f = this.flashes[this.fi = (this.fi + 1) % this.flashes.length]; f.position.set(x, y, z); f.scale.setScalar(s); f.material.map = this.bursts[(Math.random() * 3) | 0]; f.material.rotation = Math.random() * 6; f.visible = true; f.life = s > 2 ? .11 : .04; }
  // Rückstoß als Feder: jeder Schuss stößt an, die Waffe schwingt von selbst zurück
  push(z, x, y, r) { const q = this.rec; q.vz += z; q.vx += x; q.vy += y; q.vr += r; }
  spring(dt) { const q = this.rec, n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; for (let i = 0; i < n; i++) for (const [p, v, k, c] of [['z', 'vz', 420, 27], ['x', 'vx', 300, 20], ['y', 'vy', 260, 19], ['r', 'vr', 240, 17]]) { q[v] += (-k * q[p] - c * q[v]) * h; q[p] += q[v] * h; } }
  eject(own, a, w) {
    const m = this.cases[this.ci = (this.ci + 1) % this.cases.length], rx = Math.cos(a.yaw), rz = -Math.sin(a.yaw), d = dirOf(a.yaw, a.pitch), f = own ? .62 : .5, s = own ? .19 : .14;
    const y = own ? a.y + a.eye - .1 : a.y + a.tall * .76; m.position.set(a.x + d.x * f + rx * s, y + d.y * f, a.z + d.z * f + rz * s); const o = rnd(2.6, 1.7); m.v = [rx * o + a.vx + rnd(.3), rnd(2.4, 1.5), rz * o + a.vz + rnd(.3)]; m.spin = [rnd(28), rnd(28)]; m.life = 9; m.rest = false; m.visible = true; m.scale.setScalar(w === 4 ? 1.5 : w === 1 || w === 2 ? .6 : w === 5 ? 1.7 : .95); m.rotation.set(rnd(3), rnd(3), 0);
  }
  shot(e, me) {
    const own = e.a === me, gm = this.models[e.w].userData.muzzle, d = dirOf(e.a.yaw, e.a.pitch), rx = Math.cos(e.a.yaw), rz = -Math.sin(e.a.yaw), big = e.w === 4 || e.w === 5;
    const mz = own ? { x: e.o.x + rx * .13 + d.x * .8, y: e.o.y - .1 + d.y * .8, z: e.o.z + rz * .13 + d.z * .8 } : { x: e.a.x + rx * .1 + d.x * (.4 - gm), y: e.a.y + e.a.tall * .79 + d.y * .8, z: e.a.z + rz * .1 + d.z * (.4 - gm) };
    if (own) {
      const k = big ? 2.6 : e.w === 3 ? 1.15 : e.w === 1 ? 1.25 : .8, z = 1 - .55 * (e.a.zoom || 0); this.push(1.25 * k * z, .95 * k * z, rnd(.55) * k * z, rnd(1.1) * k * z); this.jolt = Math.min(1.6, this.jolt + k * .32); this.warm = Math.min(1, this.warm + .12 * k);
      this.vmFlash.visible = true; this.vmFlash.life = .035; this.vmFlash.big = (big ? .62 : e.w === 3 ? .4 : .3) * rnd(1.2, .8); this.vmFlash.material.map = this.bursts[(Math.random() * 3) | 0]; this.vmFlash.material.rotation = Math.random() * 6; this.vflash.intensity = big ? 5 : 3;
    } else this.flashAt(mz.x, mz.y, mz.z, (big ? .95 : .6) * rnd(1.25, .85));
    for (let i = 0; i < (big ? 5 : 2); i++) this.part(mz.x + d.x * i * .12, mz.y + d.y * i * .12, mz.z + d.z * i * .12, d.x * rnd(1.6, .5) + rnd(.2), .25 + rnd(.2), d.z * rnd(1.6, .5) + rnd(.2), [.5, .53, .58], .16, rnd(.8, .4), -.25, big ? .9 : .5, big ? .26 : .15);
    this.light.position.set(mz.x, mz.y, mz.z); this.light.intensity = big ? 26 : 15;
    if (e.w < 4) this.eject(own, e.a, e.w); else this.late.push([e.w === 4 ? .72 : .42, own, e.a, e.w]);
    e.ends.forEach((h, i) => {
      if (i % 3 === 0 && (big || Math.random() < .6)) { const t = this.tracers[this.ti = (this.ti + 1) % 30], l = Math.hypot(h.x - mz.x, h.y - mz.y, h.z - mz.z); if (l > 3) { t.position.set((h.x + mz.x) / 2, (h.y + mz.y) / 2, (h.z + mz.z) / 2); t.lookAt(h.x, h.y, h.z); t.scale.set(.011, .011, l); t.visible = true; t.life = .045; } }
      if (h.n && !h.who) this.impact(h, e.ends.length > 1 ? .5 : 1);
    });
  }
  // Einschlag je nach Material: Schnee stäubt, Holz splittert, Blech sprüht Funken, Stein staubt
  impact(h, amt) {
    const m = matAt(h), n = h.n, go = (k, col, s0, s1, sp, life, g, grow = 0, al = 1) => { for (let i = 0; i < Math.ceil(k * amt); i++) this.part(h.x + n[0] * .03, h.y + n[1] * .03, h.z + n[2] * .03, n[0] * rnd(sp, .3) + rnd(sp * .55), n[1] * rnd(sp, .3) + rnd(sp * .6, -sp * .25), n[2] * rnd(sp, .3) + rnd(sp * .55), col.map(c => c * rnd(1.15, .8)), rnd(s1, s0), life * rnd(1.2, .6), g, grow, al); };
    if (m === 'snow') { go(12, [.75, .8, .88], .02, .05, 3.6, .7, 9); go(5, [.72, .77, .86], .16, .24, 1.6, .7, 1.2, .8, .55); return; }
    this.stamp(this.holes, h, n, m === 'wood' ? .1 : m === 'metal' ? .07 : .15);
    if (m === 'wood') { go(9, [.42, .29, .17], .012, .035, 4, .8, 10); go(3, [.4, .33, .26], .15, .2, 1.2, .8, .1, .5, .4); }
    else if (m === 'metal') { go(14, [4, 2.2, .7], .008, .018, 6.5, .28, 7); go(2, [.4, .4, .42], .15, .18, .8, .5, 0, .4, .3); }
    else { go(9, [.4, .37, .33], .012, .04, 3.6, .8, 10); go(5, [.52, .49, .45], .16, .24, 1.7, 1, .15, .75, .5); if (Math.random() < .35) go(4, [3.5, 2, .8], .008, .014, 5, .18, 6); }
  }
  hit(e) {
    const f = e.by && e.by !== e.b ? { x: e.b.x - e.by.x, z: e.b.z - e.by.z } : { x: Math.random() - .5, z: Math.random() - .5 }, l = Math.hypot(f.x, f.z) || 1, fx = f.x / l, fz = f.z / l, head = e.part === 'head', v = () => Math.random() - .5;
    for (let i = 0; i < (e.kill ? 26 : 12); i++) { const k = Math.random(); this.part(e.x, e.y, e.z, fx * k * 4.5 + v() * 1.6, v() * 1.8 + (head ? 1.7 : .8), fz * k * 4.5 + v() * 1.6, [.13 + k * .1, .004, .006], .012 + Math.random() * .035, .45 + k * .35, 9.5); }
    for (let i = 0; i < (e.kill || head ? 6 : 3); i++) this.part(e.x, e.y, e.z, fx * rnd(2.2, .4) + v() * .7, .3 + v() * .7, fz * rnd(2.2, .4) + v() * .7, [.2, .012, .014], .15, .3 + Math.random() * .25, 1.5, 1.1, .5);
    const A = this.actors.find(q => q && q.a === e.b), force = e.w === SNIPER ? 1 : e.w === SHOTGUN || e.w === 6 ? .9 : e.w === 3 ? .5 : e.w === KNIFE ? 0 : .3; if (A) { A.fl = 1; A.fs = v() > 0 ? 1 : -1; A.fh = head; if (e.kill) A.die = { part: e.part, force, x: fx, z: fz, by: !!e.by && e.by !== e.b }; }
    // Austritt: an der Wand dahinter läuft es herunter, im Schnee liegen Spritzer in Schussrichtung
    const o = { x: e.x, y: e.y, z: e.z }, dl = Math.hypot(1, .25), w = rayMap(o, { x: fx / dl, y: -.25 / dl, z: fz / dl }, 3.2), at = w && { x: o.x + fx / dl * w.t, y: o.y - .25 / dl * w.t, z: o.z + fz / dl * w.t };
    if (w && Math.abs(w.n[1]) < .5) { const s = .4 + Math.random() * .35 + (e.kill ? .25 : 0); this.stamp(this.drip, at, w.n, s, [0, 1, 0]); }
    const far = w && Math.abs(w.n[1]) < .5 ? w.t : 9, gy = heightAt(e.b.x, e.b.z, e.b.y + .3), L = (e.kill ? 1.3 : .7) + force * .9 + Math.random() * .4, m = .15 + L / 2, px = e.b.x + fx * m, pz = e.b.z + fz * m;
    if (far > L + .3 && Math.abs(heightAt(e.b.x + fx * L, e.b.z + fz * L, gy + .3) - gy) < .1 && Math.abs(heightAt(px, pz, gy + .3) - gy) < .1) { const a = v() * .3; this.stamp(this.spray, { x: px, y: gy, z: pz }, [0, 1, 0], L * (.55 + Math.random() * .3), [fx * Math.cos(a) - fz * Math.sin(a), 0, fx * Math.sin(a) + fz * Math.cos(a)], L); }
    if (e.kill || Math.random() < .5) this.stamp(this.blood, { x: e.b.x + v() * .5, y: gy, z: e.b.z + v() * .5 }, [0, 1, 0], .16 + Math.random() * .28);
  }
  boom(e, big = 1) {
    this.flashAt(e.x, e.y + .4 * big, e.z, 4.5 * big); this.light.position.set(e.x, e.y + 1, e.z); this.light.intensity = 160 * big; const r = Math.sqrt(big);
    for (let i = 0; i < 10 * big; i++) { const a = rnd(3.14), u = Math.random(); this.part(e.x + Math.cos(a) * .3, e.y + .3 + u * .5 * r, e.z + Math.sin(a) * .3, Math.cos(a) * 3.4 * r, 1 + u * 3 * r, Math.sin(a) * 3.4 * r, [5, 1.9 + u, .4], .5 * r, .12 + u * .16, 0, 5 * r, .85); }
    for (let i = 0; i < 60 * r; i++) { const a = rnd(3.14), u = Math.random(), s = rnd(11, 4) * r, spark = i % 4 === 0; this.part(e.x, e.y + .15, e.z, Math.cos(a) * s * (1 - u * .55), 1.5 + u * s, Math.sin(a) * s * (1 - u * .55), spark ? [5, 2.4, .7] : i % 2 ? [.75, .8, .88] : [.14, .12, .11], spark ? .02 : rnd(.09, .025) * r, spark ? .5 : rnd(1.5, .7), spark ? 5 : 10); }
    for (let i = 0; i < 40 * r; i++) { const a = rnd(3.14), u = Math.random(), low = i % 3 === 0; this.part(e.x + Math.cos(a) * u * .8 * r, e.y + .25 + u * r, e.z + Math.sin(a) * u * .8 * r, Math.cos(a) * (low ? 5 : 1.4) * r, low ? .3 : rnd(2.4, .8) * r, Math.sin(a) * (low ? 5 : 1.4) * r, low ? [.62, .66, .73] : [.035 + u * .06, .035 + u * .06, .04 + u * .065], .9 * r, rnd(3.4, 1.6) * r, low ? .3 : -.12, (low ? 1.3 : .9) * r, low ? .5 : .95); }
    const d = Math.hypot(e.x - this.cam.position.x, e.z - this.cam.position.z); this.shake = Math.max(this.shake, clamp(1.4 * big - d / (14 * big), 0, 1.4));
    const gy = heightAt(e.x, e.z, e.y); if (e.y - gy < 3) this.stamp(this.scorch, { x: e.x, y: gy, z: e.z }, [0, 1, 0], 3.2 * big);
  }

  // ---- Bild zeichnen. al = Anteil zwischen zwei Rechenschritten ----
  frame(game, o, dt, al) {
    this.t += dt; const s = this.scene, me = o.first ? o.target : null;
    if (this.game !== game) { this.game = game; for (const a of this.actors) s_remove(s, a.m.root); this.actors = []; for (const m of [this.nadeM, this.itemM, this.clouds]) { for (const x of m.values()) s.remove(x); m.clear(); } this.clearRound(); }
    game.actors.forEach((a, i) => this.actor(game, a, i, me, dt, al, o));
    const pos = a => ({ x: lerp(a.px, a.x, al), y: lerp(a.py, a.y, al), z: lerp(a.pz, a.z, al) }), c = this.cam;
    const wide = this.baseFov || 74; let fov = wide;
    if (o.first) {
      const a = o.target, p = pos(a); c.position.set(p.x, p.y + a.eye + a.stepOff, p.z); const pr = Math.min(1, (a.speed || 0) / 5) * (a.ground ? 1 : 0); c.rotation.set(a.cmd.pitch + a.punchP, a.cmd.yaw + a.punchY, this.rec.r * .06 + Math.sin(this.bob) * .0016 * pr); fov = lerp(wide, 20, a.zoom) - this.jolt * 1.1 * (1 - a.zoom); this.jolt *= Math.exp(-dt * 13);
    } else if (o.target) {
      const a = o.target, p = pos(a); this.sy = this.sy ?? a.yaw; let dy = (a.yaw - this.sy + Math.PI * 3) % (Math.PI * 2) - Math.PI; this.sy += dy * Math.min(1, dt * 5); this.sp = lerp(this.sp ?? 0, a.pitch, Math.min(1, dt * 5));
      const d = dirOf(this.sy, this.sp - .12), h = { x: p.x + Math.cos(this.sy) * .45, y: p.y + 1.75, z: p.z - Math.sin(this.sy) * .45 }, back = { x: -d.x, y: -d.y, z: -d.z }, w = rayMap(h, back, 2.7), t = w ? Math.max(.1, w.t - .2) : 2.5;
      c.position.set(h.x + back.x * t, h.y + back.y * t, h.z + back.z * t); c.rotation.set(this.sp - .12, this.sy, 0);
    } else { const q = this.t * .05; c.position.set(W / 2 + Math.cos(q) * 30, 13 + Math.sin(q * 1.7) * 2.5, D / 2 + Math.sin(q) * 21); c.lookAt(W / 2 + Math.cos(q + 2.4) * 11 + (o.shift || 0), 1, D / 2 + Math.sin(q + 2.4) * 8); fov = 58; }
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 2); const k = this.shake * this.shake * .05; c.rotation.x += (Math.random() - .5) * k; c.rotation.z += (Math.random() - .5) * k; }
    if (Math.abs(fov - c.fov) > .01 || c.aspect !== this.la) { c.fov = fov; this.la = c.aspect; c.updateProjectionMatrix(); }
    // Schatten folgen der Kamera
    const f = o.first || o.target ? dirOf(c.rotation.y, 0) : { x: 0, z: 0 }, base = o.first || o.target ? c.position : { x: W / 2, z: D / 2 }, ext = o.first || o.target ? this.level === 2 ? 38 : 30 : 46, g = v => Math.round(v * 4) / 4;
    this.sun.target.position.set(g(base.x + f.x * 16), 0, g(base.z + f.z * 16)); this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 75);
    const sc = this.sun.shadow.camera; if (sc.right !== ext) { sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.updateProjectionMatrix(); }
    this.sky.position.copy(c.position);
    this.fx(game, dt, al); this.bombMark(game, o);
    this.snow.material.uniforms.t.value = this.t; this.snow.material.uniforms.cam.value.copy(c.position); this.pts.material.uniforms.px.value = this.r.domElement.height / (2 * Math.tan(c.fov * Math.PI / 360));
    if (this.clouds.size) { c.updateMatrixWorld(); for (const n of game.smokes) { const m = this.clouds.get(n.id); if (m) stir(m, n, game.time, c, this.t); } }
    const gun = me && me.hp > 0 && !(WEAPONS[me.w].scope && me.zoom > .6); if (gun) this.hand(me, o, dt); this.paint(gun);
  }
  // Wie jemand fällt, hängt vom Treffer ab: Kopf sackt zusammen, Beine knicken nach vorn auf die Knie, schwere Treffer werfen um. Ist eine Wand im Weg, fällt er daneben.
  topple(a, d, x, z, y) {
    const v = () => Math.random() - .5, part = d?.part || 'body', f = d ? d.force : .3, head = part === 'head', legs = part === 'legs', front = a.yaw + Math.PI, base = legs ? front : d && d.by ? Math.atan2(d.x, d.z) : a.fallDir || 0;
    const heavy = f > .7 && !legs, want = base + v() * (heavy ? .4 : .9), len = 1.95, free = q => { const s = Math.sin(q), c = Math.cos(q); let r = len; for (const h of [.35, .95]) { const w = rayMap({ x, y: y + h, z }, { x: s, y: 0, z: c }, len); if (w) r = Math.min(r, w.t); } if (Math.abs(heightAt(x + s * 1.1, z + c * 1.1, y + .3) - y) > .2) r = Math.min(r, 1.1); return r; };
    let dir = want, best = -1; for (const o of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) { const r = free(want + o); if (r > best + .05) { best = r; dir = want + o; } if (best >= len) break; }
    const S = head ? { sag: .85, buckle: .34, wait: .2, dur: .42, rest: .3 } : legs ? { sag: 1, buckle: .32, wait: .42, dur: .46, rest: .22 } : heavy ? { sag: .22, buckle: .3, wait: .03, dur: .5, rest: .08 } : { sag: .7, buckle: .55, wait: .34, dur: .5, rest: .18 };
    return { ...S, dir, y, fx: Math.sin(dir), fz: Math.cos(dir), push: heavy && best >= len ? (f - .5) * .7 : 0, head, side: v() > 0 ? 1 : -1, clutch: head || heavy ? 0 : 1, limbs: [v() * 2, v() * 2, v() * 2, v() * 2], at: head ? 1.6 : legs ? .7 : 1.15, big: head ? .9 : legs ? .8 : 1.05 };
  }
  // Lache, die langsam größer wird
  pool(p, size) { this.stamp(this.pools, p, [0, 1, 0], .01); const k = (this.pools.k + this.pools.max - 1) % this.pools.max, m = new THREE.Matrix4(); this.pools.getMatrixAt(k, m); this.grow = this.grow.filter(g => g.k !== k); this.grow.push({ k, m, t: 0, size: size * (1 + Math.random() * .4) }); }
  bleeding(dt) { if (!this.grow.length) return; const m = new THREE.Matrix4(); for (const g of this.grow) { g.t += dt; const s = g.size * (.25 + .75 * (1 - Math.exp(-g.t / 3.2))) * 100; m.copy(g.m).scale(new THREE.Vector3(s, s, 1)); this.pools.setMatrixAt(g.k, m); } this.pools.instanceMatrix.needsUpdate = true; this.grow = this.grow.filter(g => g.t < 16); }
  actor(game, a, i, me, dt, al, o) {
    const side = game.side(a); let v = this.actors[i];
    if (!v || v.side !== side || v.name !== a.name) { if (v) s_remove(this.scene, v.m.root); v = this.actors[i] = { m: soldier(side), side, a, fl: 0, name: a.name, ph: 0, w: -1, fall: 0, pool: 0, guns: {} }; this.scene.add(v.m.root); v.tag = this.tag(a.name, side); this.scene.add(v.tag); v.m.root.tag = v.tag; }
    const m = v.m, r = m.root, x = lerp(a.px, a.x, al), y = lerp(a.py, a.y, al) + (a.stepOff || 0), z = lerp(a.pz, a.z, al);
    v.a = a; r.visible = a !== me && !a.off; v.tag.visible = false; if (!r.visible) { v.fall = v.t = v.pool = 0; v.fallen = v.die = null; return; }
    r.position.set(x, y, z); m.helmet.visible = !!a.helmet; const near = this.cam.position.distanceToSquared(r.position) < 900; if (v.near !== near) { v.near = near; r.traverse(q => { if (q.castShadow || q.userData.sh) { q.userData.sh = true; q.castShadow = near; } }); } // ferne Figuren ohne Schatten
    if (v.w !== a.w) { v.w = a.w; m.hold.clear(); m.hold.add(v.guns[a.w] ||= gun(a.w)); }
    const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), P = { dt, w: a.w, speed: a.speed || 0, fw: a.vx * fx + a.vz * fz, sd: a.vx * -fz + a.vz * fx, duck: clamp((1.62 - a.eye) / .5, 0, 1), air: v.air = lerp(v.air || 0, a.ground ? 0 : 1, Math.min(1, dt * 12)), pitch: a.pitch, since: game.time - a.lastShot, load: a.reloading > 0 ? 1 - a.reloading / WEAPONS[a.w].reload : 0, busy: a.busy };
    if (a.hp <= 0) {
      const q = v.fallen ||= this.topple(a, v.die, x, z, Math.max(heightAt(x, z, y + .3), y)); v.t = (v.t || 0) + dt; const t = v.t, k = clamp((t - q.wait) / q.dur, 0, 1) ** 2.1, land = q.wait + q.dur, after = t - land, bounce = after > 0 && after < .3 ? Math.sin(after / .3 * Math.PI) * .05 * (1 - after / .3) : 0;
      // Erst geben die Knie nach, dann kippt der Körper und bleibt liegen
      const e = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, sag = lerp(q.sag * e(t / q.buckle), q.rest, e((t - q.wait) / q.dur)), rel = q.dir - a.yaw, gy = q.y, dead = e((t - q.wait * .7) / (q.dur * .95)), sl = e(t / (land + .15)) * q.push; v.fall = clamp(t / land, 0, 1);
      r.rotation.set(0, 0, 0); r.rotation.order = 'YXZ'; r.rotation.y = q.dir; r.rotation.x = k * 1.53 - bounce; r.position.set(x + q.fx * sl, gy + k * .12, z + q.fz * sl); m.body.rotation.y = -rel; m.hold.visible = t < .12;
      pose(m, { ...P, speed: 0, air: 0, duck: sag, dead, rel, limbs: q.limbs, clutch: q.clutch * e(t / .2) * (1 - e((t - q.wait) / (q.dur * .7))), fl: Math.max(0, 1 - t * 3), fh: q.head, fs: q.side });
      if (after > 0 && !v.pool) { v.pool = 1; const d = q.at * (1 - sag * .3) + sl; this.pool({ x: x + q.fx * d, y: gy, z: z + q.fz * d }, q.big); }
      return;
    }
    v.die = v.t ? null : v.die; if (v.fallen) { v.fall = v.t = v.pool = 0; v.fallen = null; m.body.rotation.y = 0; m.hold.visible = true; }
    r.rotation.set(0, a.yaw, 0); v.fl = Math.max(0, v.fl - dt * 4.5); pose(m, { ...P, fl: v.fl, fh: v.fh, fs: v.fs });
    if (o.team === a.team) { const d = this.cam.position.distanceTo(r.position); v.tag.visible = d > 2.8; v.tag.position.set(x, y + a.tall + .45, z); const k = Math.max(.9, d * .055); v.tag.scale.set(k * 1.6, k * .4, 1); }
  }
  tag(name, side) { const c = canvas(256, 64, g => { g.font = '700 34px "Barlow Condensed", Arial Narrow, sans-serif'; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = 'rgba(14,22,40,.85)'; g.strokeText(name, 128, 34); g.fillStyle = side ? '#a9d6ff' : '#ffc490'; g.fillText(name, 128, 34); g.beginPath(); g.moveTo(118, 46); g.lineTo(138, 46); g.lineTo(128, 60); g.stroke(); g.fill(); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(c), depthTest: false, depthWrite: false, opacity: .85 })); s.renderOrder = 5; return air(s); }
  sync(map, list, make, upd) { const seen = new Set(); for (const o of list) { seen.add(o.id); let m = map.get(o.id); if (!m) { m = make(o); map.set(o.id, m); this.scene.add(m); } upd(m, o); } for (const [k, m] of map) if (!seen.has(k)) { this.scene.remove(m); if (map === this.clouds) clearCloud(m); map.delete(k); } }
  fx(game, dt, al) {
    const P = this.P;
    for (let i = 0; i < this.N; i++) if (P.l[i] > 0) {
      P.l[i] -= dt; const j = i * 3; if (P.l[i] <= 0) { P.c[i * 4 + 3] = 0; P.s[i] = 0; continue; }
      P.v[j + 1] -= P.g[i] * dt; for (let k = 0; k < 3; k++) P.p[j + k] += P.v[j + k] * dt; P.s[i] += P.gr[i] * dt; const fl = P.g[i] > 0 && houseAt(P.p[j], P.p[j + 2]) ? heightAt(P.p[j], P.p[j + 2], P.p[j + 1] + .2) + .02 : .02; if (P.p[j + 1] < fl && P.g[i] > 0) { P.p[j + 1] = fl; P.v[j] *= .5; P.v[j + 1] = 0; P.v[j + 2] *= .5; }
      P.c[i * 4 + 3] = P.a[i] * Math.min(1, P.l[i] / P.m[i] * 1.8);
    }
    for (const k of ['position', 'col', 'sz']) this.pts.geometry.attributes[k].needsUpdate = true;
    if (Math.random() < dt * 9 && this.world.chimneys.length) { const c = this.world.chimneys[(Math.random() * this.world.chimneys.length) | 0]; this.part(c[0], c[1], c[2], .5, .8, .2, [.42, .44, .48], .6, 6, -.04, .6, .3); }
    for (const l of [...this.tracers, ...this.flashes, this.vmFlash]) if (l.visible && (l.life -= dt) <= 0) l.visible = false;
    for (const m of this.cases) if (m.visible) { if ((m.life -= dt) <= 0) { m.visible = false; continue; } if (m.rest) continue; m.v[1] -= 9.8 * dt; const p = m.position; p.x += m.v[0] * dt; p.y += m.v[1] * dt; p.z += m.v[2] * dt; m.rotation.x += m.spin[0] * dt; m.rotation.z += m.spin[1] * dt; const h = heightAt(p.x, p.z, p.y + .1) + .008; if (p.y < h) { if (h - p.y > .5) { p.x -= m.v[0] * dt * 2; p.z -= m.v[2] * dt * 2; m.v[0] *= -.3; m.v[2] *= -.3; continue; } p.y = h; if (m.v[1] < -1) { if (m.v[1] < -2.4) this.onCase?.(p); m.v = [m.v[0] * .45, -m.v[1] * .32, m.v[2] * .45]; } else { m.rest = true; m.rotation.set(Math.PI / 2, 0, m.rotation.z); } } }
    this.late = this.late.filter(q => { if ((q[0] -= dt) > 0) return true; if (q[2].hp > 0) this.eject(q[1], q[2], q[3]); return false; });
    this.light.intensity *= Math.exp(-dt * 22); this.vflash.intensity *= Math.exp(-dt * 30);
    this.sync(this.nadeM, game.nades, n => gun(n.k), (m, n) => { m.position.set(lerp(n.px, n.x, al), lerp(n.py, n.y, al), lerp(n.pz, n.z, al)); m.rotation.x += n.vx * dt * 3; m.rotation.z += n.vz * dt * 3; });
    this.sync(this.itemM, game.items, n => { const g = gun(n.w); g.rotation.set(0, n.id * 6, Math.PI / 2); return g; }, (m, n) => { const q = m.position, k = q.lengthSq() ? Math.min(1, dt * 22) : 1; q.set(lerp(q.x, n.x, k), lerp(q.y, n.y + .05, k), lerp(q.z, n.z, k)); });
    this.sync(this.clouds, game.smokes, n => air(cloud(n, this.sunDir, this.fine())), (g, n) => { g.used = true; });
    this.bleeding(dt); const b = game.bomb; this.bomb.visible = !!b && ['dropped', 'planted', 'defused'].includes(b.state); if (this.bomb.visible) { const q = this.bomb.position, far = Math.hypot(q.x - b.x, q.z - b.z) > 4 || b.state !== 'dropped', k = far ? 1 : Math.min(1, dt * 22); q.set(lerp(q.x, b.x, k), lerp(q.y, b.y, k), lerp(q.z, b.z, k)); const on = b.state === 'planted' && (this.t * (b.t > 10 ? 1 : b.t > 5 ? 2 : 4)) % 1 < .3 || b.state === 'dropped'; this.lamp.scale.setScalar(on ? .9 : .001); }
  }
  // Zeichen für die Bombe: über dem Träger und über der liegenden Bombe. Terroristen sehen es durch Wände, Antiterror nur mit freier Sicht.
  bombMark(game, o, make) {
    const S = this.mark ||= (() => { const c = canvas(128, 128, () => { }), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(c), depthTest: false, depthWrite: false })); s.renderOrder = 6; air(s); s.ctx = c.getContext('2d'); this.scene.add(s); return s; })(); if (make) return;
    const b = game.bomb, t = o.target, c = this.cam.position; S.visible = false; if (!b || !t) return;
    const T = !game.side(t), who = b.state === 'carried' && game.actors.find(a => a.bomb && a.hp > 0), v = who && this.actors[who.id]; let p = null;
    if (who) { if ((T || o.team == null) && who !== t && v?.m.root.visible) { const r = v.m.root.position; p = { x: r.x, y: r.y + who.tall + .55, z: r.z }; } }
    else if (b.state === 'dropped') { const e = { x: b.x, y: b.y + .25, z: b.z }; if (T || o.team == null || Math.hypot(e.x - c.x, e.z - c.z) < 35 && t.hp > 0 && t.blind < .4 && game.canSee(c, e)) p = { x: b.x, y: b.y + .75, z: b.z }; }
    else if (b.state === 'planted' && T) p = { x: b.x, y: b.y + .8, z: b.z };
    if (!p) return; const d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); if (d < 1.2) return;
    const text = who ? '' : Math.round(d) + ' m', key = text + b.state; if (S.key !== key) {
      S.key = key; const g = S.ctx; g.clearRect(0, 0, 128, 128); g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = 'rgba(14,18,30,.9)'; g.fillStyle = '#e2392b';
      g.beginPath(); g.moveTo(64, 4); g.lineTo(100, 40); g.lineTo(64, 76); g.lineTo(28, 40); g.closePath(); g.stroke(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(62, 45, 13, 0, 7); g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(70, 35); g.quadraticCurveTo(76, 26, 82, 32); g.stroke();
      if (text) { g.font = '700 34px "Barlow Condensed", Arial Narrow, sans-serif'; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = 'rgba(14,18,30,.9)'; g.strokeText(text, 64, 112); g.fillStyle = '#fff'; g.fillText(text, 64, 112); } S.material.map.needsUpdate = true;
    }
    const k = Math.max(.5, d * (who ? .06 : .075)) * this.cam.fov / 74; S.visible = true; S.position.set(p.x, p.y + k * .3, p.z); S.scale.set(k, k, 1);
  }
  hand(a, o, dt) {
    const g = this.arm, side = this.game.side(a), S = this.sleeves[side] ||= hands(side), M = this.models[a.w], U = M.userData, L = S.left;
    if (this.cur !== a.w || this.cs !== side) { this.cur = a.w; this.cs = side; g.clear(); g.add(M, S); }
    const w = WEAPONS[a.w], H = HOLD[a.w] || [[.16, -.15, -.4]], sp = a.ground ? a.speed || 0 : 0, tm = this.game.time, since = tm - a.lastShot, zo = a.zoom || 0; this.bob += dt * sp * 1.5; const bm = Math.min(1, sp / 5) * (1 - zo), q = this.rec; this.spring(dt); this.warm *= Math.exp(-dt * .9);
    this.sway[0] = lerp(this.sway[0], clamp(-(o.dx || 0) * .0016, -.05, .05), Math.min(1, dt * 10)); this.sway[1] = lerp(this.sway[1], clamp((o.dy || 0) * .0016, -.05, .05), Math.min(1, dt * 10));
    // Nach einem Sprung sackt die Waffe durch
    if (a.ground && this.wasAir) this.push(0, -.9 * Math.min(1, this.wasAir / 6), 0, rnd(.4)); this.wasAir = a.ground ? 0 : Math.max(this.wasAir || 0, -(a.vy || 0));
    let [px, py, pz] = H[0], rx = 0, ry = .02, rz = 0; const run = clamp((sp - 5.2) / 1, 0, 1) * (a.reloading || since < .4 ? 0 : 1); this.runK = lerp(this.runK || 0, run, Math.min(1, dt * 7));
    px += Math.cos(this.bob) * .011 * bm + this.sway[0] * .8; py += -Math.abs(Math.sin(this.bob)) * .013 * bm + this.sway[1] * .8 + Math.sin(this.t * 1.4) * .0018 + clamp(-(a.vy || 0) * .004, -.03, .03); rx += Math.sin(this.bob * 2) * .006 * bm - this.runK * .05; ry += this.sway[0] * 1.6 + this.runK * .1; rz = this.sway[0] * 2.2 + Math.cos(this.bob) * .012 * bm;
    pz += q.z; py += q.x * .12; rx += q.x + this.sway[1]; ry += q.y * .5; rz += q.r * .6;
    const eq = clamp(a.equip / .45, 0, 1), ek = eq * eq * (3 - 2 * eq); py -= ek * .26; rx -= ek * .55; rz += ek * .25;
    const h = H[1]; L.visible = !!h; if (h) L.position.set(...h); L.rotation.set(0, 0, 0); const mag = U.parts.mag, sl = U.parts.slide; if (mag) { mag.position.set(0, 0, 0); mag.rotation.set(0, 0, 0); mag.visible = true; } if (sl) { sl.position.set(0, 0, 0); sl.rotation.set(0, 0, 0); }
    // Verschluss: springt beim Schuss zurück, beim leeren Magazin bleibt er hinten
    if (sl) {
      if (a.w === 1) sl.position.z = Math.max(up(0, .012, .03, .075, since), a.ammo?.[1]?.mag === 0 && !a.reloading ? 1 : 0) * .032;
      else if (a.w === 2 || a.w === 3) sl.position.z = up(0, .012, .03, .06, since) * .03;
      else if (a.w === 4 && since < 1.25) { const k = up(.32, .44, .92, 1.04, since), p = up(.46, .62, .74, .9, since); sl.rotation.z = 0; sl.position.set(0, k * .012, p * .085); rx -= k * .05; rz += k * .16; py -= k * .015; px += k * .01; ry += k * .06; S.right.position.set(k * .012, k * .07, k * .02 + p * .085); }
      else if (a.w === 5 && since < .75) { const p = up(.2, .34, .42, .58, since); sl.position.z = p * .085; if (h) L.position.z += p * .085; rx += p * .05; rz -= p * .06; }
    }
    if (a.w !== 4 || since >= 1.25 || a.reloading > 0) S.right.position.set(0, 0, 0);
    if (a.reloading > 0 && h) {
      const t = 1 - a.reloading / w.reload, k = up(0, .16, .84, 1, t);
      if (a.w === 5) { // Schrot: eine Patrone nach der anderen
        rz -= k * .5; rx += k * .16; py += k * .02; const u = clamp((t - .12) / .72, 0, .9999) * 4 % 1, c = Math.sin(u * Math.PI); L.position.set(h[0] + k * (.01), h[1] - k * (.02 + c * .12), h[2] + k * (.17 + c * .05)); ry += Math.sin(u * 6.28) * .012 * k;
      } else {
        rx += k * .2; rz -= k * .42; ry += k * .1; py += k * .025; const out = step(.14, .3, t), back = step(.42, .62, t), away = out * (1 - back), grab = up(.04, .14, .66, .74, t), pull = up(.74, .79, .84, .92, t), tap = Math.exp(-(((t - .635) / .03) ** 2));
        const mx = a.w === 1 ? [.02, -.075, .24] : [-.005, -.07, .165]; L.position.set(lerp(h[0], mx[0], grab) - away * .1, lerp(h[1], mx[1], grab) - away * .28, lerp(h[2], mx[2], grab) + away * .1); if (mag) { mag.position.set(-away * .1, -away * .28, away * .1); mag.visible = away < .97; mag.rotation.x = away * .4; }
        py += tap * .014; rx += tap * .03; if (sl) sl.position.z += pull * (a.w === 4 ? .085 : .035); if (a.w !== 1) { L.position.x += pull * .02; L.position.y += pull * .07; L.position.z += pull * (.2 + .03); } rz += pull * .12;
      }
    }
    if (a.busy) { rx -= .7; py -= .12; }
    if (a.w === KNIFE) { rx += .25; ry += .5; rz += .35; const t = since / .34; if (t < 1 && t >= 0) { const k = Math.sin(t ** .7 * Math.PI), j = step(0, .5, t); px += .1 * (1 - j) * k - k * .24 * j; py += k * .08; pz -= k * .2; ry += k * (1.5 * j - .6); rz += k * .7; rx -= k * .3; } }
    if (a.throwing) { const k = 1 - a.throwing / .22; pz += .16 * k; py += .1 * k; rx += k * .7; }
    if (w.scope && zo > 0) { px = lerp(px, 0, zo); py = lerp(py, -.127, zo); pz += zo * .08; } g.position.set(px, py, pz); g.rotation.set(rx, ry * (1 - zo), rz);
    if (this.vmFlash.visible) { this.vmFlash.position.set(0, a.w === 1 ? .052 : .055, U.muzzle - .03).applyEuler(g.rotation).add(g.position); this.vmFlash.scale.setScalar(this.vmFlash.big); }
    // Heißer Lauf raucht nach
    if (this.warm > .35 && since > .12 && since < 1.6 && Math.random() < dt * 14) { const d = dirOf(a.yaw, a.pitch), c = this.cam.position; this.part(c.x + d.x * .85 + Math.cos(a.yaw) * .13, c.y + d.y * .85 - .09, c.z + d.z * .85 - Math.sin(a.yaw) * .13, 0, .35, 0, [.6, .62, .66], .03, 1, -.1, .12, .16); }
    this.vsun.position.copy(this.sunDir).applyQuaternion(this.cam.quaternion.clone().invert()).multiplyScalar(3).add(this.vsun.target.position);
  }
}
function s_remove(scene, root) { scene.remove(root); root.skel?.dispose(); if (root.tag) scene.remove(root.tag); }
