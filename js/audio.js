// Alle Geräusche werden live erzeugt, es gibt keine Tondateien.
let ctx, out, rev, noise; const last = {};
export function start() {
  if (ctx) { ctx.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ctx = new C(); out = ctx.createGain(); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 8; out.connect(lim).connect(ctx.destination); setVolume(vol);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const ir = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 4 * (i < 900 ? .2 : 1); }
  rev = ctx.createConvolver(); rev.buffer = ir; const rg = ctx.createGain(); rg.gain.value = .32; rev.connect(rg).connect(out);
  const w = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); w.buffer = noise; w.loop = true; f.type = 'bandpass'; f.frequency.value = 380; f.Q.value = .7; g.gain.value = .022; l.frequency.value = .11; lg.gain.value = 170; l.connect(lg).connect(f.frequency); w.connect(f).connect(g).connect(out); w.start(); l.start();
}
let vol = .7; export function setVolume(v) { vol = v; if (out) out.gain.value = v * v * 1.3; }
export function pause(p) { if (ctx) p ? ctx.suspend() : ctx.resume(); }
// at: {gain, pan, far} aus Sicht des Hörers
function bus(at) { const g = ctx.createGain(), p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(); g.gain.value = at.gain; p.pan.value = at.pan; f.type = 'lowpass'; f.frequency.value = 18000 * Math.exp(-at.far / 22) + 500; f.connect(g).connect(p); p.connect(out); p.connect(rev); return f; }
function nz(b, t, len, type, f0, f1, g, q = .8) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), e = ctx.createGain(); s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(f).connect(e).connect(b); s.start(t, Math.random() * 1.4); s.stop(t + len); }
function tone(b, t, len, type, f0, f1, g) { const o = ctx.createOscillator(), e = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(e).connect(b); o.start(t); o.stop(t + len); }
const near = { gain: 1, pan: 0, far: 0 };
const GUNS = { 1: [.16, 2600, 210, .75], 2: [.12, 3000, 190, .6], 3: [.2, 2100, 150, .9], 4: [.5, 1500, 95, 1.25], 5: [.38, 1100, 85, 1.2] };
export function play(name, at = near, x) {
  if (!ctx || ctx.state !== 'running' || at.gain < .012) return; const t = ctx.currentTime;
  if (last[name] && t - last[name] < .012) return; last[name] = t; const b = bus(at);
  if (name === 'shot') { const [l, f, th, g] = GUNS[x]; nz(b, t, .02, 'highpass', 3500, 2500, g * .7); nz(b, t, l, 'lowpass', f * 2, 200, g); tone(b, t, l * .8, 'triangle', th, 42, g * .95); nz(b, t + .03, .05, 'bandpass', 2300, 1700, .1, 4); }
  if (name === 'step') { const r = Math.random() * 500; nz(b, t, .07, 'bandpass', 1500 + r, 700, .4, .9); nz(b, t + .035, .09, 'bandpass', 2600 + r, 1300, .2, 1.4); tone(b, t, .06, 'sine', 95, 50, .2); }
  if (name === 'land') { nz(b, t, .16, 'lowpass', 1500, 200, .5); tone(b, t, .1, 'sine', 90, 40, .5); }
  if (name === 'reload') for (const [d, f] of [[.12, 1900], [.5, 1300], [x * .62, 1600], [x * .84, 2400]]) { nz(b, t + d, .045, 'bandpass', f, f * .7, .5, 5); tone(b, t + d, .03, 'square', f / 5, f / 9, .06); }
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
