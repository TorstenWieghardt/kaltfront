// Aufnahmen aus dem Ordner snd/ (Herkunft in CREDITS.md). Solange eine Datei fehlt, springt ein erzeugtes Geräusch ein.
let ctx, out, rev, noise; const last = {};
export function start() {
  if (ctx) { ctx.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ctx = new C(); out = ctx.createGain(); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 8; out.connect(lim).connect(ctx.destination); setVolume(vol);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const ir = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 4 * (i < 900 ? .2 : 1); }
  rev = ctx.createConvolver(); rev.buffer = ir; const rg = ctx.createGain(); rg.gain.value = .32; rev.connect(rg).connect(out);
  const w = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); w.buffer = noise; w.loop = true; f.type = 'bandpass'; f.frequency.value = 380; f.Q.value = .7; g.gain.value = .022; l.frequency.value = .11; lg.gain.value = 170; l.connect(lg).connect(f.frequency); w.connect(f).connect(g).connect(out); w.start(); l.start(); load();
}
let vol = .7; export function setVolume(v) { vol = v; if (out) out.gain.value = v * v * 1.3; }
export function pause(p) { if (ctx) p ? ctx.suspend() : ctx.resume(); }
// ---- Aufnahmen: Name und Anzahl der Varianten ----
const SND = { p9: 4, p9f: 2, r5: 5, r5f: 3, sn: 3, snf: 2, sg: 4, sgf: 2, magout: 2, magin: 2, pull: 2, rel: 2, slide: 2, boltu: 2, boltd: 2, pumpb: 2, pumpf: 2, shell: 3, case: 3, pin: 1, gren: 3, big: 2, flash: 1, smoke: 1, step: 5, land: 2, imstone: 5, immetal: 5, imwood: 4, imsnow: 3, ric: 4, flesh: 3, thud: 4, fall: 3, hurt: 4, die: 4, cut: 2, draw: 1, stein: 2, wind: 1 }, buf = {};
async function load() {
  const L = Object.keys(SND).flatMap(k => Array.from({ length: SND[k] }, (_, i) => [k, i])); let n = 0;
  // Lautstärken angleichen und die Stille am Anfang merken, damit der Knall sofort kommt
  const one = async () => { while (n < L.length) { const [k, i] = L[n++]; try { const r = await fetch(new URL(`../snd/${k}${i}.mp3`, import.meta.url)); if (!r.ok) continue; const b = await ctx.decodeAudioData(await r.arrayBuffer()), d = b.getChannelData(0); let pk = 0; for (let q = 0; q < d.length; q++) pk = Math.max(pk, Math.abs(d[q])); let s = 0; while (s < d.length && Math.abs(d[s]) < pk * .06) s++; (buf[k] ||= []).push({ b, at: Math.max(0, s / b.sampleRate - .003), k: .9 / Math.max(.05, pk) }); if (k === 'wind') { const w = ctx.createBufferSource(), g = ctx.createGain(); w.buffer = b; w.loop = true; g.gain.value = .11 / pk * .6; w.connect(g).connect(out); w.start(); } } catch { } } };
  await Promise.all(Array.from({ length: 8 }, one));
}
// Aufnahme abspielen: g = Lautstärke, t = später, r = Tonhöhe. false, wenn sie noch nicht da ist
function rec(b, k, g = 1, t = 0, r = 1, wob = .04) { const L = buf[k]; if (!L) return false; let i = Math.random() * L.length | 0; if (L.length > 1 && i === last['#' + k]) i = (i + 1) % L.length; last['#' + k] = i; const q = L[i], s = ctx.createBufferSource(), e = ctx.createGain(); s.buffer = q.b; s.playbackRate.value = r * (1 + (Math.random() * 2 - 1) * wob); e.gain.value = g * q.k; s.connect(e).connect(b); s.start(ctx.currentTime + t, q.at); return true; }
export const have = k => !!buf[k];
// at: {gain, pan, far} aus Sicht des Hörers
function bus(at) { const g = ctx.createGain(), p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(); g.gain.value = at.gain; p.pan.value = at.pan; f.type = 'lowpass'; f.frequency.value = 18000 * Math.exp(-at.far / 22) + 500; f.connect(g).connect(p); p.connect(out); p.connect(rev); return f; }
function nz(b, t, len, type, f0, f1, g, q = .8) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), e = ctx.createGain(); s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(f).connect(e).connect(b); s.start(t, Math.random() * 1.4); s.stop(t + len); }
function tone(b, t, len, type, f0, f1, g) { const o = ctx.createOscillator(), e = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(e).connect(b); o.start(t); o.stop(t + len); }
const near = { gain: 1, pan: 0, far: 0 };
const GUNS = { 1: [.16, 2600, 210, .75], 2: [.12, 3000, 190, .6], 3: [.2, 2100, 150, .9], 4: [.5, 1500, 95, 1.25], 5: [.38, 1100, 85, 1.2] };
// Waffe: Aufnahme nah, Aufnahme fern, Tonhöhe, Lautstärke, Tiefdruck
const REAL = { 1: ['p9', 'p9f', 1, .75, .35], 2: ['p9', 'p9f', 1.12, .62, .25], 3: ['r5', 'r5f', 1, .85, .5], 4: ['sn', 'snf', .94, 1.05, .9], 5: ['sg', 'sgf', 1, 1, .85] };
// Nachladen als Ablauf, passend zur Handbewegung: Anteil der Ladezeit, Geräusch, Lautstärke
const LOAD = { 1: [[.14, 'magout', .6], [.62, 'magin', .8], [.86, 'slide', .8]], 2: [[.14, 'magout', .7], [.62, 'magin', .85], [.78, 'pull', .7], [.86, 'rel', .8]], 3: [[.14, 'magout', .8], [.62, 'magin', 1], [.78, 'pull', .8], [.86, 'rel', .9]], 4: [[.14, 'magout', .8], [.62, 'magin', 1], [.78, 'boltu', .8], [.88, 'boltd', .9]], 5: [[.2, 'shell', .8], [.38, 'shell', .8], [.56, 'shell', .8], [.74, 'shell', .8], [.88, 'pumpb', .8], [.95, 'pumpf', .9]] };
function real(name, b, at, x, t) {
  switch (name) {
    case 'shot': {
      const [k, f, r, g, lo] = REAL[x], d = at.far, n = Math.max(0, 1 - d / 38), m = Math.min(1, d / 16); if (!buf[k]) return false; const h = 1 / Math.sqrt(1 + d / 30);
      if (n > 0) rec(b, k, g * n * h, 0, r); if (m > .15) rec(b, f, g * m * .9, 0, r); if (d < 12) { tone(b, t, .16 + lo * .16, 'sine', 120, 38, lo * (1 - d / 14)); nz(b, t, .03, 'highpass', 3200, 2400, .22 * (1 - d / 14)); }
      if (d < 14) { if (x === 4) { rec(b, 'boltu', .5, .38); rec(b, 'boltd', .6, .86); } if (x === 5) { rec(b, 'pumpb', .55, .24); rec(b, 'pumpf', .65, .42); } } return true;
    }
    case 'reload': { if (!buf.magout) return false; const w = x.w, T = x.t; for (const [q, k, g] of LOAD[w]) rec(b, k, g, q * T); return true; }
    case 'step': return rec(b, 'step', .8, 0, .95, .09);
    case 'land': return rec(b, 'land', 1) && rec(b, 'step', .6, .03, .85);
    case 'hit': return rec(b, 'thud', .8, 0, 1.1) && rec(b, 'flesh', .7);
    case 'flesh': return rec(b, 'flesh', 1) && rec(b, 'thud', .5);
    case 'head': return rec(b, 'thud', .9, 0, 1.25) && (tone(b, t, .22, 'sine', 2350, 2150, .2), tone(b, t, .1, 'triangle', 3520, 3100, .12), rec(b, 'flesh', .9));
    case 'hurt': return rec(b, 'thud', 1, 0, .85) && (tone(b, t, .12, 'sine', 120, 50, .5), rec(b, 'hurt', .55, .03));
    case 'ouch': return rec(b, 'hurt', .8, .02); case 'die': return rec(b, 'die', .9, .02) && rec(b, 'fall', .8, .42); case 'fall': return rec(b, 'fall', .8, .4);
    case 'boom': return rec(b, 'gren', 1.5, 0, .95) && (tone(b, t, .8, 'sine', 80, 22, 1.4), true);
    case 'mega': return rec(b, 'big', 2, 0, .85) && (rec(b, 'gren', 1, .05, .6), tone(b, t, 2, 'sine', 70, 17, 2), true);
    case 'flash': return rec(b, 'flash', 1.4); case 'smoke': return rec(b, 'smoke', .8);
    case 'slash': return rec(b, 'cut', .5); case 'throw': return rec(b, 'pin', .7) && rec(b, 'cut', .25, .12, .8);
    case 'switch': return x === 0 ? rec(b, 'draw', .6) : rec(b, x === 1 ? 'slide' : x === 5 ? 'pumpf' : 'rel', .45, .12);
    case 'im': return x === 'stone' ? rec(b, 'imstone', .8) && (Math.random() < .3 && rec(b, 'ric', .4), true) : rec(b, 'im' + x, .8);
    case 'case': return rec(b, 'case', .5, 0, 1, .1);
    case 'whiz': nz(b, t, .11, 'bandpass', 5200, 1500, .7, 2.5); nz(b, t, .018, 'highpass', 5000, 4000, .9); return true;
  }
  return false;
}
export function play(name, at = near, x) {
  if (!ctx || ctx.state !== 'running' || at.gain < .012) return; const t = ctx.currentTime;
  if (last[name] && t - last[name] < .012) return; last[name] = t; const b = bus(at); if (real(name, b, at, x, t)) return;
  if (name === 'shot') { const [l, f, th, g] = GUNS[x]; nz(b, t, .02, 'highpass', 3500, 2500, g * .7); nz(b, t, l, 'lowpass', f * 2, 200, g); tone(b, t, l * .8, 'triangle', th, 42, g * .95); nz(b, t + .03, .05, 'bandpass', 2300, 1700, .1, 4); }
  if (name === 'step') { const r = Math.random() * 500; nz(b, t, .07, 'bandpass', 1500 + r, 700, .4, .9); nz(b, t + .035, .09, 'bandpass', 2600 + r, 1300, .2, 1.4); tone(b, t, .06, 'sine', 95, 50, .2); }
  if (name === 'land') { nz(b, t, .16, 'lowpass', 1500, 200, .5); tone(b, t, .1, 'sine', 90, 40, .5); }
  if (name === 'reload') for (const x0 = x.t, L = [[.12, 1900], [.5, 1300], [x0 * .62, 1600], [x0 * .84, 2400]]; L.length;) { const [d, f] = L.shift(); nz(b, t + d, .045, 'bandpass', f, f * .7, .5, 5); tone(b, t + d, .03, 'square', f / 5, f / 9, .06); }
  if (name === 'switch') { nz(b, t, .06, 'bandpass', 1700, 1100, .3, 4); nz(b, t + .13, .04, 'bandpass', 2700, 2100, .25, 6); }
  if (name === 'dry') nz(b, t, .025, 'bandpass', 3100, 2400, .5, 8);
  if (name === 'hit') { nz(b, t, .05, 'bandpass', 1900, 900, .5, 2); tone(b, t, .05, 'triangle', 320, 140, .3); }
  if (name === 'head') { tone(b, t, .2, 'sine', 2350, 2150, .3); tone(b, t, .12, 'triangle', 3520, 3100, .16); nz(b, t, .04, 'highpass', 5000, 3000, .3); }
  if (name === 'kill') { tone(b, t, .12, 'triangle', 620, 620, .22); tone(b, t + .07, .2, 'triangle', 930, 930, .22); }
  if (name === 'hurt') { nz(b, t, .1, 'lowpass', 900, 150, .7); tone(b, t, .12, 'sine', 140, 60, .6); }
  if (name === 'flesh') nz(b, t, .07, 'lowpass', 1300, 250, .5);
  if (name === 'boom') { nz(b, t, 1.1, 'lowpass', 2600, 60, 1.5); tone(b, t, .7, 'sine', 95, 24, 1.5); nz(b, t, .06, 'highpass', 2500, 1500, .9); nz(b, t + .15, 1.4, 'bandpass', 900, 200, .3); }
  if (name === 'mega') { nz(b, t, 2.6, 'lowpass', 3000, 40, 2); tone(b, t, 1.8, 'sine', 80, 18, 2); nz(b, t + .3, 2.4, 'bandpass', 700, 120, .6); }
  if (name === 'flash') { nz(b, t, .35, 'highpass', 3000, 900, 1.2); tone(b, t, .2, 'square', 240, 60, .5); }
  if (name === 'ring') tone(b, t, x, 'sine', 4300, 4200, .16);
  if (name === 'smoke') nz(b, t, 1.7, 'highpass', 4000, 1800, .45);
  if (name === 'bounce') { tone(b, t, .05, 'triangle', 900, 500, .3); nz(b, t, .04, 'bandpass', 2400, 1500, .3, 3); }
  if (name === 'throw' || name === 'slash') nz(b, t, .16, 'bandpass', 900, 2600, .35, 1.5);
  if (name === 'beep') { tone(b, t, .09, 'square', 1850, 1850, .3); }
  if (name === 'plant') for (let i = 0; i < 7; i++) tone(b, t + i * .37, .06, 'square', [1200, 1500, 1350, 1700][i % 4], [1200, 1500, 1350, 1700][i % 4], .12);
  if (name === 'defuse') for (let i = 0; i < 4; i++) nz(b, t + i * .5, .06, 'bandpass', 2200, 1200, .5, 5);
  if (name === 'buy') { tone(b, t, .05, 'triangle', 1400, 1400, .2); tone(b, t + .05, .09, 'triangle', 1900, 1900, .2); }
  if (name === 'no') tone(b, t, .14, 'square', 180, 130, .12);
  if (name === 'go') { tone(b, t, .3, 'sawtooth', 440, 440, .09); tone(b, t, .3, 'triangle', 660, 660, .16); }
  if (name === 'win' || name === 'lose') (name === 'win' ? [392, 523, 659, 784] : [392, 370, 311, 233]).forEach((f, i) => { tone(b, t + i * .13, .5, 'triangle', f, f, .22); tone(b, t + i * .13, .4, 'sawtooth', f / 2, f / 2, .06); });
  if (name === 'alarm') for (let i = 0; i < 3; i++) { tone(b, t + i * .28, .13, 'square', 880, 880, .12); tone(b, t + i * .28 + .14, .13, 'square', 660, 660, .12); }
}
