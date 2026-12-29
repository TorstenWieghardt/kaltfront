// Hohe Grafikstufe: Bild erst in einen Zwischenspeicher mit vollem Helligkeitsumfang, dann Schatten in Ecken, Leuchten und Schärfe.
import * as THREE from './three.js';

const VS = 'varying vec2 uv0; void main(){ uv0 = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const Z = 'uniform sampler2D dep; uniform vec2 nf; float zed(vec2 u){ return nf.x * nf.y / (nf.y - textureLod(dep, u, 0.).r * (nf.y - nf.x)); }\n';
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qs.matrixWorldAutoUpdate = false;
    const U = o => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }])), mat = (fragmentShader, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms: U(u), depthTest: false, depthWrite: false, toneMapped: false, ...o }), v2 = () => new THREE.Vector2();
    // Verdeckung: 14 Punkte auf einer Spirale um jeden Bildpunkt, in Metern gerechnet
    this.ao = mat(`${Z}varying vec2 uv0; uniform sampler2D col; uniform vec2 px, tn; const float R = .65;
vec3 at(vec2 u){ return vec3((u * 2. - 1.) * tn, -1.) * zed(u); }
void main(){ vec3 p = at(uv0); float z = -p.z; if (z > 90.) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
 vec3 a = at(uv0 + vec2(px.x, 0.)) - p, b = p - at(uv0 - vec2(px.x, 0.)), c = at(uv0 + vec2(0., px.y)) - p, d = p - at(uv0 - vec2(0., px.y)); vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
 float rad = min(R / (z * 2. * tn.y), .22), rot = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), sum = 0.; vec3 light = vec3(0.);
 for (int i = 0; i < 14; i++) { float k = (float(i) + .5) / 14., g = rot + float(i) * 2.39996; vec2 u = uv0 + vec2(cos(g) * tn.y / tn.x, sin(g)) * rad * k; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) continue; vec3 v = at(u) - p; float vv = dot(v, v), f = max(R * R - vv, 0.); float cs = max((dot(v, n) - .015 - z * .0015), 0.); sum += f * f * f * cs / (vv + .01); vec3 q = textureLod(col, u, 0.).rgb; light += min(q, 2.) * cs / sqrt(vv + .01) * f / (R * R); }
 float o = max(0., 1. - sum * 2.1 / (pow(R, 6.) * 14.)); float far = 1. - smoothstep(45., 90., z); gl_FragColor = vec4(light / 14. * far, mix(1., o, far)); }`, { dep: null, col: null, nf: v2(), px: v2(), tn: v2() });
    this.blur = mat(`${Z}varying vec2 uv0; uniform sampler2D map; uniform vec2 dir; void main(){ float z = zed(uv0), w = 0.; vec4 s = vec4(0.); for (int i = -3; i <= 3; i++) { vec2 u = uv0 + dir * float(i); float k = exp(-float(i * i) * .13) * max(0., 1. - abs(zed(u) - z) / (.03 + z * .025)); s += texture2D(map, u) * k; w += k; } gl_FragColor = s / max(w, .001); }`, { dep: null, nf: v2(), map: null, dir: v2() });
    this.mul = mat('varying vec2 uv0; uniform sampler2D map; void main(){ vec4 a = texture2D(map, uv0); gl_FragColor = vec4(vec3(a.a) + a.rgb * 1.6, 1.); }', { map: null }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor });
    // Dunst im Sonnenlicht: vom Auge bis zur Wand laufen und in der Schattenkarte nachsehen, wo Sonne hinkommt
    this.sun = mat(`#include <packing>
${Z}varying vec2 uv0; uniform vec2 tn; uniform sampler2D shade; uniform mat4 cw, sm; uniform vec3 dir; void main(){ vec3 v = vec3((uv0 * 2. - 1.) * tn, -1.); float z = min(zed(uv0), 55.); vec3 o = cw[3].xyz, d = mat3(cw) * v; float st = z / 26., t = st * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), s = 0., len = length(v);
 for (int i = 0; i < 26; i++, t += st) { vec3 p = o + d * t; vec3 q = (sm * vec4(p, 1.)).xyz; float lit = q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1. || q.z > 1. ? .6 : step(q.z - .002, unpackRGBAToDepth(textureLod(shade, q.xy, 0.))); s += lit * exp(-max(p.y, 0.) * .16); }
 float c = dot(normalize(d), dir), g = .72, ph = (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5); gl_FragColor = vec4(vec3(1., .80, .58) * s * st * len * .0042 * (.55 + ph * .55), 1.); }`, { dep: null, nf: v2(), tn: v2(), shade: null, cw: new THREE.Matrix4(), sm: new THREE.Matrix4(), dir: new THREE.Vector3() });
    this.add = mat('varying vec2 uv0; uniform sampler2D map; void main(){ gl_FragColor = vec4(texture2D(map, uv0).rgb, 1.); }', { map: null }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.down = mat(`varying vec2 uv0; uniform sampler2D map; uniform vec2 px; uniform float first; vec4 t(float x, float y){ vec3 c = min(texture2D(map, uv0 + vec2(x, y) * px).rgb, 40.); if (first < .5) return vec4(c, 1.); float l = max(c.r, max(c.g, c.b)); c *= max(0., l - 1.7) / max(l, .001); return vec4(c, 1.) / (1. + l * .25); }
void main(){ vec4 s = t(0., 0.) * .25 + (t(-1., -1.) + t(1., -1.) + t(-1., 1.) + t(1., 1.)) * .125 + (t(-2., 0.) + t(2., 0.) + t(0., -2.) + t(0., 2.)) * .0625; gl_FragColor = vec4(s.rgb / s.a, 1.); }`, { map: null, px: v2(), first: 0 });
    this.up = mat('varying vec2 uv0; uniform sampler2D map; uniform vec2 px; void main(){ vec3 s = texture2D(map, uv0).rgb * 4.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) if (x != 0 || y != 0) s += texture2D(map, uv0 + vec2(x, y) * px).rgb * (x == 0 || y == 0 ? 2. : 1.); gl_FragColor = vec4(s / 16., 1.); }', { map: null, px: v2() }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.out = mat(`varying vec2 uv0; uniform sampler2D map, glow; uniform vec2 px; vec3 m(vec2 o){ vec3 c = texture2D(map, uv0 + o * px).rgb; return c / (1. + max(c.r, max(c.g, c.b))); }
void main(){ vec3 c = m(vec2(0.)), a = m(vec2(1., 0.)), b = m(vec2(-1., 0.)), d = m(vec2(0., 1.)), e = m(vec2(0., -1.)); vec3 lo = min(c, min(min(a, b), min(d, e))), hi = max(c, max(max(a, b), max(d, e))); c = clamp(c + (c - (a + b + d + e) * .25) * .45, lo, hi); c /= max(.02, 1. - max(c.r, max(c.g, c.b)));
 gl_FragColor = vec4(c + texture2D(glow, uv0).rgb * .16, 1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor.rgb += (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; }`, { map: null, glow: null, px: v2() }, { toneMapped: true });
  }
  size(w, h) {
    if (this.w === w && this.h === h) return; this.free(); this.w = w; this.h = h; const T = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    const depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.main = T(w, h, { depthBuffer: true, samples: 4, depthTexture }); const k = h > 1200 ? .5 : .75; this.a = T(w * k, h * k); this.b = T(w * k, h * k); this.c = T(w / 2, h / 2); this.d = T(w / 2, h / 2); this.mips = [2, 4, 8, 16, 32, 64].map(d => T(w / d, h / d));
  }
  free() { if (!this.main) return; for (const t of [this.main, this.a, this.b, this.c, this.d, ...this.mips]) { t.depthTexture?.dispose(); t.dispose(); } this.main = null; this.w = 0; }
  pass(m, to, u) { for (const k in u) { const v = m.uniforms[k]; if (Array.isArray(u[k])) v.value.set(...u[k]); else v.value = u[k]; } this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.qs, this.cam); }
  // solid = Ebene 0 (alles Feste), air = Ebene 1 (Rauch, Schnee, Funken, Namen)
  draw(s, c, gun, gc, sun, dir) {
    const r = this.r, M = this.main, L = c.layers.mask, dep = M.depthTexture, nf = [c.near, c.far], t = Math.tan(c.fov * Math.PI / 360);
    r.setRenderTarget(M); r.clear(); c.layers.set(0); r.render(s, c);
    this.pass(this.ao, this.a, { dep, nf, col: M.texture, px: [1 / this.a.width, 1 / this.a.height], tn: [t * c.aspect, t] }); this.pass(this.blur, this.b, { dep, nf, map: this.a.texture, dir: [1 / this.a.width, 0] }); this.pass(this.blur, this.a, { dep, nf, map: this.b.texture, dir: [0, 1 / this.a.height] });
    this.pass(this.mul, M, { map: this.a.texture });
    if (sun.shadow.map) { this.pass(this.sun, this.c, { dep, nf, tn: [t * c.aspect, t], shade: sun.shadow.map.texture, cw: c.matrixWorld, sm: sun.shadow.matrix, dir }); this.pass(this.blur, this.d, { dep, nf, map: this.c.texture, dir: [1 / this.c.width, 0] }); this.pass(this.blur, this.c, { dep, nf, map: this.d.texture, dir: [0, 1 / this.c.height] }); this.pass(this.add, M, { map: this.c.texture }); }
    c.layers.set(1); const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.render(s, c); r.shadowMap.autoUpdate = auto; c.layers.mask = L;
    if (gun) { r.clearDepth(); r.render(gun, gc); }
    let src = M; this.mips.forEach((m, i) => { this.pass(this.down, m, { map: src.texture, px: [1 / src.width, 1 / src.height], first: i ? 0 : 1 }); src = m; }); for (let i = this.mips.length - 1; i > 0; i--) this.pass(this.up, this.mips[i - 1], { map: this.mips[i].texture, px: [1 / this.mips[i].width, 1 / this.mips[i].height] });
    this.pass(this.out, null, { map: M.texture, glow: this.mips[0].texture, px: [1 / this.w, 1 / this.h] });
  }
}
