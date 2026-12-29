import { Game, WEAPONS, SHOP, priceOf, TICK, SIDES, KNIFE, PISTOL, RIFLE, C4, FUSE, PLANT, DEFUSE, TO_WIN, HALF } from './sim.js';
import { W, D, H, rects, SITES, HOUSES, siteAt, placeOf, heightAt } from './map.js';
import { LOW } from './mat.js';
import { View, matAt } from './view.js';
import * as snd from './audio.js';
import { Net, connect, clean, MODES } from './net.js';

const TITLE = 'Kaltfront'; // Arbeitstitel, hier und in index.html ändern
const $ = i => document.getElementById(i), body = document.body, el = (p, t = 'div') => p.appendChild(document.createElement(t));
$('title').textContent = TITLE;
const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('kf-' + k)); localStorage.setItem('kf-' + k, JSON.stringify(v)); } catch { return null; } };
const view = new View($('view'));
let slow = 0, frames = 0; // gemessene Zeit je Bild
let game = new Game({ autopilot: true, level: 'mittel' }), state = 'menu', mode = 'demo', spec = null, net = null, acc = 0, lastT = 0, looked = [0, 0], shopOpen = false, boardOn = false;
// state: menu, play, pause  /  mode: demo (Menübild), watch, play
const conf = Object.assign({ sens: 1, vol: .7, level: 'mittel', mode: 'bombe', start: '0', aim: 'leicht', grafik: 'auto', name: '', omode: 'ffa', obots: 'keine', looksens: 1, zoomsens: 1 }, store('conf') || {});

// ---- Menü ----
$('front').innerHTML = '<path d="M0 4H400" stroke="#cfd8e0" stroke-width="5"/>' + Array.from({ length: 10 }, (_, i) => `<path d="M${8 + i * 40} 4h24l-12 20z" fill="#cfd8e0"/>`).join('');
$('keys').innerHTML = [['WASD', 'Laufen'], ['Maus', 'Zielen, schießen'], ['Leertaste', 'Springen'], ['Rechtsklick', 'Zoom an und aus, kurzer Wurf'], ['Strg oder C', 'Ducken, im Sprung: höher'], ['1 bis 5, Mausrad', 'Waffe wählen, 5 Bombe'], ['Umschalt', 'Leise gehen'], ['E', 'Legen, entschärfen, aufheben'], ['R', 'Nachladen'], ['B', 'Kaufen und zurückgeben'], ['Tab', 'Punktestand'], ['G', 'Wegwerfen, was du hältst'], ['Q', 'Letzte Waffe'], ['Esc', 'Pause']].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
for (const k of ['mode', 'start', 'level', 'aim']) for (const r of document.querySelectorAll(`[name=${k}]`)) { r.checked = r.value === String(conf[k]); r.onchange = () => { conf[k] = r.value; store('conf', conf); }; }
for (const k of ['sens', 'vol', 'looksens', 'zoomsens']) { $(k).value = conf[k]; $(k).oninput = () => { conf[k] = +$(k).value; store('conf', conf); if (k === 'vol') { snd.start(); snd.setVolume(conf.vol); snd.play('hit'); } }; }
snd.setVolume(conf.vol);
// Grafikstufe. Automatisch heißt: starke Karte bekommt Hoch, sonst Mittel. Der Name der Karte bleibt auf diesem Gerät
const card = (() => { const g = view.r.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'), s = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); return { soft: /swiftshader|llvmpipe|basic render|software/i.test(s), strong: /RTX|GTX 980.*or similar|RX ?[679]\d{3}|Radeon Pro W|Arc.{0,6}[AB]\d{3}|Apple M\d+ (Pro|Max|Ultra)/i.test(s), chip: /Intel(?!.*Arc)|Radeon\(TM\) Graphics|Vega \d/i.test(s), name: (s.startsWith('ANGLE (') ? s.split(', ')[1] || '' : s).replace(/ANGLE Metal Renderer: | Direct3D.*| \(0x.*|\/PCIe.*|\(R\)|\(TM\)|\)$/g, '') }; })();
let eased = false; // Automatik hat Hoch schon einmal zurückgenommen
const setGfx = () => { if (!LOW) view.quality(conf.grafik === 'auto' ? card.strong && !eased ? 2 : 1 : +conf.grafik); };
$('gpu').textContent = card.soft ? 'Dein Browser nutzt keine Grafikkarte. Schalte in den Browser-Einstellungen die Grafikbeschleunigung ein.' : card.chip ? card.name + ' ist der kleine Chip im Prozessor. Hat dein PC eine stärkere Karte, stell den Browser in Windows unter Anzeige, Grafik auf Hohe Leistung.' : card.name; $('gpu').className = card.soft || card.chip ? 'warn' : '';
for (const q of document.querySelectorAll('[name=grafik]')) { q.checked = q.value === String(conf.grafik); q.onchange = () => { conf.grafik = q.value; eased = false; store('conf', conf); setGfx(); frames = 0; }; }
function show(s) {
  state = s; body.classList.toggle('menu', s !== 'play'); body.classList.toggle('live', s === 'pause'); keys.clear(); mouse.l = mouse.r = false; latch = 0; release(false);
  $('play').textContent = s === 'pause' ? 'Weiter' : 'Spielen'; $('lead').textContent = s === 'pause' ? net ? 'Das Spiel läuft weiter, während du hier bist.' : 'Pause. Die Runde wartet auf dich.' : 'Fünf gegen fünf im verschneiten Eisbach. Leg die Bombe oder halte die Stellung.';
  $('quit').textContent = net ? 'Spiel verlassen' : 'Zum Menü'; body.classList.toggle('online', !!net); snd.pause(s === 'pause' && !net); if (s !== 'play') toggleShop(false);
}
function begin(auto) {
  snd.start(); snd.setVolume(conf.vol); enter(new Game({ level: conf.level, mode: conf.mode, start: +conf.start, autopilot: auto }), auto);
}
function enter(g, auto) {
  mode = auto ? 'watch' : 'play'; game = g; boardOn = false; clearTimeout(overT); spec = auto ? game.actors[0] : null; $('feed').textContent = ''; msgT = 0; acc = 0; dead = 0; zoomOn = false; $('report').hidden = true; body.classList.remove('report'); show('play'); if (auto) say('Bots spielen', 'Klicken oder tippen wechselt die Figur', 3);
}
$('play').onclick = () => { if (state === 'pause') { snd.start(); show('play'); } else begin(false); grab(); };
$('watch').onclick = () => { begin(true); };
let overT = 0; // Rückkehr ins Menü nach dem Schlussstand
function toMenu(note = '') { clearTimeout(overT); document.exitPointerLock?.(); boardOn = false; mode = 'demo'; game = new Game({ autopilot: true }); show('menu'); $('note').textContent = note; }
$('quit').onclick = () => { if (net) { net.leave(); net = null; toMenu(); panel(true); } else toMenu(); };

// ---- Mit Freunden: Warteraum ----
let room = null, seeking = false, lobbyView = '', busy = false;
const invite = () => (location.hash.match(/^#([a-z0-9]{6})$/) || [])[1] || ''; // Einladungslink auf eigener Webseite: …/#abc123
const isOpen = () => body.classList.contains('friends');
function panel(on) { body.classList.toggle('friends', on); lobbyView = ''; $('note').textContent = ''; if (on) { seek(); drawLobby(); } }
async function seek() {
  if (room || seeking) return; seeking = true; drawLobby(); room = await connect(); seeking = false; lobbyView = '';
  if (room) { const L = room; room.onPeers(() => { }, () => { if (room === L) room = null; }); } drawLobby();
}
const HOOKS = {
  start(g) { panelOff(); enter(g, false); grab(); },
  lobby() { if (mode === 'play') { toMenu(); } panelOn(); },
  end(text) { net = null; toMenu(); panel(true); $('note').textContent = text; },
};
function panelOff() { body.classList.remove('friends'); } function panelOn() { body.classList.add('friends'); lobbyView = ''; drawLobby(); }
$('friends').onclick = () => panel(true); $('back').onclick = () => { if (net) { net.leave(); net = null; panel(true); } else panel(false); };
$('name').value = conf.name; $('name').oninput = () => { conf.name = $('name').value; store('conf', conf); };
$('name').onkeydown = e => { if (e.key === 'Enter') $('name').blur(); };
for (const k of ['omode', 'obots']) for (const q of document.querySelectorAll(`[name=${k}]`)) { q.checked = q.value === conf[k]; q.onchange = () => { conf[k] = q.value; store('conf', conf); if (net?.host) net.setCfg({ mode: conf.omode, level: conf.obots }); drawLobby(); }; }
async function online(code) {
  if (net || !room || busy) return; const name = clean(conf.name); if (!name) { $('note').textContent = 'Trag zuerst deinen Namen ein.'; $('name').focus(); return; }
  snd.start(); $('note').textContent = ''; const n = new Net(room, HOOKS); busy = true; $('note').textContent = room.rtc ? 'Verbinde …' : '';
  try { if (code) await n.join(code, name); else await n.create(name, { mode: conf.omode, level: conf.obots }); } catch (e) { busy = false; $('note').textContent = e.code === 'peer-unavailable' ? 'Dieses Spiel gibt es nicht mehr. Lass dir einen neuen Link schicken.' : e.code === 'blocked' || e.code === 'timeout' ? 'Die direkte Verbindung klappt in diesem Netz nicht. Versuch es im WLAN.' : 'Das hat nicht geklappt. Versuch es gleich noch einmal.'; console.warn(e); return; } busy = false; $('note').textContent = ''; if (!isOpen()) return n.leave(); net = n; lobbyView = ''; drawLobby();
}
$('host').onclick = () => online(); $('begin').onclick = () => { if (net?.host && !net.ready()) net.start(); };
$('rooms').onclick = e => { const c = e.target.closest('button')?.dataset.c; if (c) online(c); };
$('crew').onclick = e => { const t = e.target.closest('button')?.dataset.t; if (t && net) { net.setTeam(+t); drawLobby(); } };
const MODENAME = { ffa: 'Jeder gegen jeden', gefecht: 'Teamgefecht', bombe: 'Bombe' };
function drawLobby() {
  if (!isOpen()) return; const inn = !!net?.inside, host = inn && net.host, list = room && !inn ? net ? [] : roomList() : [], crew = inn ? net.lobby : [], cfg = inn ? net.cfg : null, why = host ? net.ready() : '';
  const key = JSON.stringify([!!room, seeking, inn, host, list, crew, cfg, why, host && !crew.length, inn && net.run]); if (key === lobbyView) return; lobbyView = key;
  $('o-omode').hidden = $('o-obots').hidden = !host; $('begin').hidden = !host; $('begin').disabled = !!why; $('host').hidden = inn; $('host').disabled = !room; $('namebox').hidden = inn; $('back').textContent = inn ? 'Raum verlassen' : 'Zurück';
  const R = $('rooms'); R.hidden = inn; R.textContent = '';
  if (!inn && room?.rtc) { const c = invite(); el(R, 'p').textContent = c ? 'Du bist eingeladen. Trag deinen Namen ein und tippe auf „Mitspielen“.' : 'Öffne ein Spiel und schick deinen Freunden den Link. Oder öffne den Link, den du bekommen hast.'; if (c) { const b = el(R, 'button'); b.dataset.c = 'kf-' + c; el(b, 'span').textContent = 'Einladung ' + c; el(b, 'b').textContent = 'Mitspielen'; } }
  else if (!inn) { if (!room) el(R, 'p').textContent = seeking ? 'Verbindung wird aufgebaut …' : 'Hier gibt es gerade keine Online-Verbindung. Melde dich bei Claude an und öffne das Spiel über deine persönliche Einladung.'; else if (!list.length) el(R, 'p').textContent = 'Noch kein offenes Spiel. Sobald ein Freund eins öffnet, steht es hier.'; for (const o of list) { const b = el(R, 'button'); b.dataset.c = o.code; el(b, 'span').textContent = 'Spiel von ' + o.name; el(b, 'small').textContent = `${MODENAME[o.mode]}, ${o.count} Spieler${o.run ? ', läuft schon' : ''}`; el(b, 'b').textContent = 'Mitspielen'; } }
  const C = $('crew'); C.hidden = !inn; C.textContent = ''; if (!inn) return;
  const ffa = cfg?.mode === 'ffa', me = net.mePeer, group = (t, L) => { const d = el(C); if (t >= 0) { const h = el(d, 'h3'); h.className = 's' + t; h.textContent = SIDES[t]; } for (const p of L) { const q = el(d, 'p'); q.textContent = p.name + (p.host ? ' (Gastgeber)' : ''); q.className = p.peer === me ? 'me' : ''; } if (t >= 0 && !L.some(p => p.peer === me) && L.length < 5) { const b = el(d, 'button'); b.dataset.t = t; b.textContent = 'Hierher wechseln'; } };
  if (ffa || !cfg) group(-1, crew); else for (const t of [0, 1]) group(t, crew.filter(p => p.team === t));
  if (host && room?.rtc) { const d = el(C), u = location.origin + location.pathname + '#' + net.code.slice(3), i = el(d, 'input'), b = el(d, 'button'); d.className = 'link'; i.readOnly = true; i.value = u; i.setAttribute('aria-label', 'Einladungslink'); i.onclick = () => i.select(); b.textContent = navigator.share ? 'Link teilen' : 'Link kopieren'; b.onclick = async () => { try { if (navigator.share) await navigator.share({ title: TITLE, text: 'Spiel mit mir Kaltfront', url: u }); else { await navigator.clipboard.writeText(u); b.textContent = 'Kopiert'; } } catch { i.select(); } }; }
  const p = el(C, 'p'); p.className = 'info'; p.textContent = why || (host ? crew.length < 2 ? room?.rtc ? 'Warte auf Freunde. Schick ihnen den Link.' : 'Warte auf Freunde. Sie öffnen das Spiel und tippen auf „Mit Freunden“.' : 'Alle da? Dann starte das Spiel.' : crew.length ? `${MODENAME[cfg.mode]}, ${cfg.level === 'keine' ? 'ohne Bots' : 'Bots: ' + cfg.level}. Der Gastgeber startet das Spiel.` : 'Raum wird betreten …');
}
const roomList = () => Net.prototype.list.call({ room });
setInterval(drawLobby, 400);

// ---- Maus: gefangen, wenn der Browser es erlaubt, sonst frei ----
const cv = $('view'); let locked = false, free = false;
async function grab() {
  $('note').textContent = ''; if (body.classList.contains('touch')) { try { await document.documentElement.requestFullscreen?.(); await screen.orientation?.lock?.('landscape'); } catch { } return; }
  if (mode === 'watch' || !cv.requestPointerLock) return;
  try { await cv.requestPointerLock({ unadjustedMovement: true }); wholeScreen(); } catch (e) { try { await cv.requestPointerLock(); wholeScreen(); } catch { setTimeout(() => { if (!locked && state === 'play' && mode === 'play') { free = true; say('Maus ist frei', 'Dein Browser hält die Maus hier nicht fest. Klick ins Bild versucht es erneut.', 4); } }, 300); } }
}
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === cv; if (locked) free = false; else if (was && state === 'play') show('pause'); });
// Zielfernrohr: einmal drücken an, noch einmal aus
let zoomOn = false, zoomW = -1;
function zoomKey() { if (WEAPONS[game.player.w].scope) zoomOn = !zoomOn; }
// Strg duckt. Strg+W würde sonst den Tab schließen: Im Vollbild hält Chrome/Edge die Tasten fest (Keyboard Lock),
// überall sonst fragt der Browser vor dem Schließen nach, und C duckt ohne dieses Risiko.
let hinted = false; const LOCK = ['ControlLeft', 'ControlRight', 'ShiftLeft', 'Tab', 'Space', ...'WASDERTNQGBCFP'.split('').map(c => 'Key' + c), ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(n => 'Digit' + n)];
let still = 0; // beim Wechsel ins Vollbild meldet der Browser einen Mausruck, der die Sicht verreißen würde
addEventListener('fullscreenchange', () => still = performance.now() + 250); addEventListener('resize', () => { if (still > performance.now()) still = performance.now() + 250; });
async function wholeScreen() { try { if (!document.fullscreenElement) still = performance.now() + 700; if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await navigator.keyboard?.lock?.(LOCK); } catch { } }
const tabSafe = () => !!(document.fullscreenElement && navigator.keyboard?.lock);
function guardTab() { if (tabSafe() || hinted) return; hinted = true; say('', 'Tipp: Ohne Vollbild duckst du besser mit C. Strg + W schließt sonst den Tab.', 4); }
addEventListener('beforeunload', e => { if (state !== 'menu' && mode === 'play') { e.preventDefault(); e.returnValue = ''; } });
const keys = new Set(), mouse = { l: false, r: false }; let latch = 0;
document.addEventListener('mousemove', e => { if (performance.now() < still) return;
  if (state !== 'play' || mode !== 'play' || body.classList.contains('touch') || !(locked || free)) return;
  if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; look(e.movementX, e.movementY);
});
function look(dx, dy) { const a = game.player; if (a.hp <= 0) return; const s = .0021 * conf.sens * (a.zoom > .5 ? .3 : 1); a.cmd.yaw -= dx * s; a.cmd.pitch = Math.max(-1.5, Math.min(1.5, a.cmd.pitch - dy * s)); looked[0] += dx; looked[1] += dy; }
cv.addEventListener('mousedown', e => { if (state !== 'play' || body.classList.contains('touch')) return; e.preventDefault(); if (mode === 'watch') return nextSpec(); if (!locked) grab(); if (!locked && !free) return; if (e.button === 0) { mouse.l = true; latch = 1; } if (e.button === 2) { mouse.r = true; zoomKey(); } });
addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
addEventListener('contextmenu', e => e.preventDefault());
const bag = a => [a.prim, PISTOL, KNIFE, ...a.nades, a.bomb ? C4 : 0].filter((w, i) => w || i === 2); // alles, was man gerade in die Hand nehmen kann, in der Reihenfolge der Liste
let roll = 0, rollT = 0; addEventListener('wheel', e => {
  if (state !== 'play' || mode !== 'play' || shopOpen) return; const t = performance.now(), u = e.deltaMode ? 100 : 1; if (t - rollT > 220) roll = 0; rollT = t; roll += e.deltaY * u; if (Math.abs(roll) < 40) return; // feine Räder und Touchpads: erst ab einer Raste
  const a = game.player, L = bag(a), i = L.indexOf(a.cmd.pick >= 0 ? a.cmd.pick : a.w), d = roll > 0 ? 1 : -1; roll = 0; a.cmd.pick = L[(i + d + L.length) % L.length];
}, { passive: true });
addEventListener('keydown', e => {
  if (state !== 'play') { if (e.code === 'Escape' && state === 'pause') $('play').click(); return; }
  if (!e.metaKey) e.preventDefault(); if (e.repeat) return; keys.add(e.code); if (e.code.startsWith('Control')) guardTab(); const a = game.player, n = e.code.match(/^(?:Digit|Numpad)(\d)$/);
  if (e.code === 'Escape' || e.code === 'KeyP') { if (shopOpen) return toggleShop(false); document.exitPointerLock?.(); return show('pause'); }
  if (mode === 'watch') { if (e.code === 'Space') nextSpec(); return; }
  if (n) { const d = +n[1]; if (shopOpen) return buy(d - 1); if (d >= 1 && d <= 5) a.cmd.slot = d - 1; }
  if (e.code === 'KeyR') a.cmd.reload = 1; if (e.code === 'KeyB') toggleShop(!shopOpen); if (e.code === 'KeyG' && !e.repeat) toss();
  if (e.code === 'KeyQ') a.cmd.pick = bag(a).includes(a.prevW) && a.prevW !== a.w ? a.prevW : a.w === PISTOL ? a.prim || KNIFE : PISTOL;
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouse.l = mouse.r = false; if (state === 'play' && mode === 'play') show('pause'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') show('pause'); });
// Hochkant gehaltenes Handy: das Spielbild wird gedreht, damit es immer quer und groß ist
let rot = false;
function fit() {
  const t = body.classList.contains('touch'); rot = t && innerHeight > innerWidth; body.classList.toggle('rot', rot);
  const st = $('stage').style; st.width = (rot ? innerHeight : innerWidth) + 'px'; st.height = (rot ? innerWidth : innerHeight) + 'px'; body.classList.toggle('flat', t && Math.min(innerWidth, innerHeight) < 320); view.baseFov = t ? 58 : 74; view.size();
}
const at = e => rot ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY];
const wideW = () => rot ? innerHeight : innerWidth;
addEventListener('resize', fit);

// ---- Touch ----
// Aufbau wie bei Handy-Shootern üblich: Stick links, Umsehen rechts, zwei Feuerknöpfe, Zoom per Tipp an und aus.
const stick = { id: null, x: 0, y: 0, ox: 0, oy: 0, lock: false }, ptr = new Map(), held = {}; // ptr: Finger auf Knöpfen (k) oder beim Umsehen
const pad = $('touch');
const btn = k => pad.querySelector(`[data-k=${k}]`), label = (k, t) => { btn(k).querySelector('span').textContent = t; };
function centre() { stick.id = null; stick.x = stick.y = 0; stick.lock = false; $('stick').classList.remove('lock'); $('stick').firstElementChild.style.transform = ''; }
function release(all) { ptr.clear(); for (const k of ['fire', 'fire2', 'use', 'jump', 'alt', ...(all ? ['duck'] : [])]) { held[k] = false; btn(k).classList.remove('on'); } centre(); }
if (matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches) body.classList.add('touch');
addEventListener('pointerdown', e => { const was = body.classList.contains('touch'), now = e.pointerType === 'touch' ? true : e.pointerType === 'mouse' ? false : was; if (was !== now) { body.classList.toggle('touch', now); fit(); } }, true);
fit();
pad.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch' && !body.classList.contains('touch')) return; e.preventDefault(); const [px, py] = at(e); if (mode === 'watch' && e.target.dataset.k !== 'pause') return nextSpec();
  const k = e.target.dataset.k; if (!k && body.classList.contains('dead')) return nextSpec(); if (k) {
    if (k === 'pause') return show('pause'); if (k === 'shop') return toggleShop(!shopOpen); if (k === 'reload') { game.player.cmd.reload = 1; return; }
    if (k === 'alt' && WEAPONS[game.player.w].scope) return zoomKey();
    if (k === 'duck') { held[k] = !held[k]; e.target.classList.toggle('on', held[k]); return; }
    held[k] = true; e.target.classList.add('on'); if (k === 'fire' || k === 'fire2') latch = 1; ptr.set(e.pointerId, { k, x: px, y: py, look: k !== 'fire2' && k !== 'use' });
  } else if (px < wideW() * .42) { centre(); Object.assign(stick, { id: e.pointerId, ox: px, oy: py }); const r = $('stick').offsetWidth / 2; Object.assign($('stick').style, { left: px - r + 'px', top: py - r + 'px', bottom: 'auto' }); }
  else ptr.set(e.pointerId, { k: null, x: px, y: py, look: true });
  pad.setPointerCapture(e.pointerId);
});
pad.addEventListener('pointermove', e => {
  const [px, py] = at(e), q = ptr.get(e.pointerId);
  if (e.pointerId === stick.id) {
    let x = (px - stick.ox) / 48, y = (py - stick.oy) / 48; const l = Math.hypot(x, y); stick.lock = y < -1.55 && Math.abs(x) < .9; $('stick').classList.toggle('lock', stick.lock);
    if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; $('stick').firstElementChild.style.transform = `translate(${x * 40}px,${y * 40}px)`;
  } else if (q?.look) { const s = (onTarget() ? 1.3 : 2.6) * (game.player.zoom > .5 ? conf.zoomsens : conf.looksens); look((px - q.x) * s, (py - q.y) * s); q.x = px; q.y = py; }
});
const lift = e => {
  if (e.pointerId === stick.id) { if (stick.lock) { stick.id = null; stick.x = 0; stick.y = -1; } else centre(); }
  const q = ptr.get(e.pointerId); if (!q) return; ptr.delete(e.pointerId); if (q.k) { held[q.k] = false; btn(q.k).classList.remove('on'); }
};
pad.addEventListener('pointerup', lift); pad.addEventListener('pointercancel', lift);
// Mit dem Finger wird das Ziehen über einem Gegner langsamer
function onTarget() { const a = game.player; return game.actors.some(b => { if (b.team === a.team || b.hp <= 0) return false; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); let q = Math.atan2(-dx, -dz) - a.cmd.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); return Math.abs(q) < .03 + .5 / d && game.canSee({ x: a.x, y: a.y + a.eye, z: a.z }, { x: b.x, y: b.y + 1.3, z: b.z }); }); }

// Zielhilfe, nur bei Touch: zieht das Fadenkreuz sanft zum nächsten sichtbaren Gegner, solange man zielt, läuft oder feuert
const ASSIST = { leicht: [.105, 5, .55], stark: [.17, 9, 1.3] }; // Winkelbereich, Zugkraft, Höchsttempo in rad/s
function assist(dt) {
  const a = game.player, A = ASSIST[conf.aim]; if (!A || !body.classList.contains('touch') || a.hp <= 0 || !WEAPONS[a.w].mag || a.blind > .4 || game.phase !== 'live' || !(held.fire || held.fire2 || stick.id !== null || [...ptr.values()].some(q => q.look))) return;
  const y = a.y + a.eye, yaw = a.cmd.yaw + a.punchY, pit = a.cmd.pitch + a.punchP; let best = null, bd = 1e9;
  for (const b of game.actors) {
    if (b.team === a.team || b.hp <= 0) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || .1, ty = b.y + b.tall * .72;
    let q = Math.atan2(-dx, -dz) - yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); const p = Math.atan2(ty - y, d) - pit, e = Math.hypot(q, p);
    if (e > A[0] + .3 / d || e >= bd || !game.canSee({ x: a.x, y, z: a.z }, { x: b.x, y: ty, z: b.z })) continue; bd = e; best = [q, p, .12 / d];
  }
  if (!best || bd < best[2]) return; const step = Math.min(bd - best[2], bd * A[1] * dt, A[2] * dt * (held.fire || held.fire2 ? 1.4 : 1)) / bd;
  a.cmd.yaw += best[0] * step; a.cmd.pitch = Math.max(-1.5, Math.min(1.5, a.cmd.pitch + best[1] * step));
}
function nextSpec() { const L = game.actors.filter(a => a.hp > 0 && (mode === 'watch' || a.team === game.player.team)); if (!L.length) return; spec = L[(L.indexOf(spec) + 1) % L.length] || spec; }
function command() {
  if (state !== 'play') { Object.assign(game.player.cmd, { f: 0, s: 0, jump: 0, duck: 0, walk: 0, use: 0, fire: 0, alt: 0 }); return; } // Pause im Online-Spiel
  const c = game.player.cmd, k = q => keys.has(q) ? 1 : 0, t = body.classList.contains('touch');
  c.f = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'); c.s = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft'); if (stick.id !== null || stick.lock) { c.f = -stick.y; c.s = stick.x; }
  c.jump = k('Space') || +!!held.jump; c.duck = k('KeyC') || k('ControlLeft') || k('ControlRight') || +!!(t && held.duck); c.walk = k('ShiftLeft') || k('ShiftRight'); c.use = k('KeyE') || +!!held.use;
  c.fire = shopOpen && !t ? 0 : +(mouse.l || !!held.fire || !!held.fire2 || latch > 0); const p = game.player; if (p.w !== zoomW || p.hp <= 0) { zoomW = p.w; zoomOn = false; } c.alt = WEAPONS[p.w].scope ? +zoomOn : +(mouse.r || !!(t && held.alt)); latch = 0;
}

// ---- Kaufen ----
const INFO = { armor: ['Weste', 'Körperschutz'], helmet: ['Helm', 'Kopfschutz'] };
function toggleShop(on) { if (on && (mode !== 'play' || !game.canBuy(game.player))) { say('', !game.free ? 'Kaufen geht nur am Rundenbeginn im Startbereich' : '', 1.6); return; } shopOpen = on; body.classList.toggle('shopping', on); if (on) { release(false); msgT = Math.min(msgT, .01); } $('shop').hidden = !on; if (on) drawShop(); }
const GROUPS = [['Mittelklasse', [0, 1]], ['Gewehre', [2, 3]], ['Ausrüstung', [4, 5]], ['Granaten', [6, 7, 8]]];
const GEAR = { armor: '<svg viewBox="0 0 96 64"><path d="M30 6l9 5c4 5 14 5 18 0l9-5 10 7-3 13c2 9 2 20 0 31H23c-2-11-2-22 0-31l-3-13z" fill="#5c6672"/><path d="M33 26h30v10H33zM33 40h13v13H33zM50 40h13v13H50z" fill="#39414b"/><path d="M39 11c4 5 14 5 18 0l3 9H36z" fill="#39414b"/></svg>', helmet: '<svg viewBox="0 0 96 64"><path d="M18 42C16 18 30 6 49 6s32 13 31 33l-3 7-12 1-4-8H34l-6 9z" fill="#5c6672"/><path d="M34 39h27l4 8-4 11-6-1 1-11H34z" fill="#39414b"/><path d="M26 22h46v5H25z" fill="#39414b"/><rect x="42" y="12" width="13" height="8" fill="#2a3038"/></svg>' };
const pic = id => GEAR[id] || `<img src="${view.icons[id]}" alt="">`;
let info = null; // worüber der Zeiger gerade steht
const owned = (a, id) => id === 'armor' ? a.armor >= 100 : id === 'helmet' ? a.helmet : a.prim === id || a.nades.includes(id);
function drawShop() {
  const a = game.player, fr = game.free, tch = body.classList.contains('touch'), hint = tch ? fr ? 'Antippen zum Auswählen.' : 'Noch mal antippen gibt es zurück.' : fr ? 'Zahl drücken oder klicken, B schließt.' : 'Zahl drücken oder klicken. Noch mal gibt es zurück. B schließt.';
  const card = i => { const id = SHOP[i], [n, t] = INFO[id] || [WEAPONS[id].name, WEAPONS[id].type], has = owned(a, id), back = has && game.canSell(a, id), p = fr ? 0 : priceOf(id); return `<button data-i="${i}" class="${has ? back ? 'has back' : 'has' : a.money < p ? 'no' : ''}"><b>${tch ? '' : i + 1}</b><span class="pic">${pic(id)}</span><span class="n">${n}<small>${t}</small></span><span class="p">${back ? 'Zurückgeben' : has ? 'Dabei' : p ? p + ' $' : 'Frei'}</span></button>`; };
  $('shop').innerHTML = `<header><h2>${fr ? 'Ausrüstung' : a.money + ' $'}${fr ? '' : `<small id="left-buy">${game.buyLeft()} s</small>`}</h2><p id="shopnote">${hint}</p><button class="x" data-i="auto">${tch ? 'Automatisch' : '<b>0</b> Automatisch'}</button><button class="x">Fertig</button></header><div class="cols">${GROUPS.map(([g, L]) => `<section><h3>${g}</h3>${L.map(card).join('')}</section>`).join('')}</div>${tch ? '' : '<div id="stats"></div>'}`; stats();
}
// Werte der Waffe unter dem Mauszeiger, sonst der eigenen
function stats() {
  const q = $('stats'); if (!q) return; const a = game.player, id = info ?? (a.prim || RIFLE), w = WEAPONS[id], bar = (n, v, t) => `<div><span>${n}</span><i><u style="width:${Math.round(Math.max(.04, Math.min(1, v)) * 100)}%"></u></i><b>${t}</b></div>`;
  const text = { armor: 'Fängt gut ein Drittel des Schadens am Körper ab.', helmet: 'Halbiert den Schaden bei Kopftreffern.', 6: 'Explodiert nach kurzer Zeit und bläst Rauch weg.', 7: 'Verdeckt 14 Sekunden die Sicht. Schüsse öffnen kurz einen Kanal.', 8: 'Blendet alle, die hinsehen.' }[id];
  q.innerHTML = `<h3>${INFO[id]?.[0] || w.name}<small>${INFO[id]?.[1] || w.type}</small></h3>` + (text ? `<p>${text}</p>` : bar('Schaden', w.dmg * w.n / 126, w.n > 1 ? w.n + ' × ' + w.dmg : w.dmg) + bar('Schuss je Minute', 60 / w.rate / 820, Math.round(60 / w.rate)) + bar('Magazin', w.mag / 30, w.mag) + bar('Reichweite', (w.fall - .88) / .12, w.fall > .99 ? 'weit' : w.fall > .975 ? 'mittel' : 'nah') + bar('Tempo', (w.speed - 4.4) / 1.7, w.speed > 5.9 ? 'schnell' : w.speed > 5.3 ? 'mittel' : 'langsam') + bar('Geld je Abschuss', (w.reward ?? 300) / 600, (w.reward ?? 300) + ' $'));
}
$('shop').addEventListener('pointerover', e => { const i = e.target.closest('button[data-i]')?.dataset.i, id = SHOP[i]; if (id !== undefined && id !== info) { info = id; stats(); } });
$('shop').addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); const b = e.target.closest('button'); if (b?.dataset.i === 'auto') return buy(-1); if (b?.className === 'x') return toggleShop(false); if (b) buy(+b.dataset.i); });
function buy(i) {
  if (i === -1) { game.autoBuy(game.player); toggleShop(false); return; } if (SHOP[i] === undefined) return; const a = game.player, id = SHOP[i], fr = game.free; info = id;
  if (owned(a, id) && game.canSell(a, id)) { game.sell(a, id); if (shopOpen) drawShop(); return; }
  const ok = game.buy(a, id); if (!ok) snd.play('no'); if (shopOpen) drawShop(); if (!ok && $('shopnote')) { const n = $('shopnote'); n.className = 'warn'; n.textContent = !fr && a.money < priceOf(id) ? `Zu wenig Geld: ${priceOf(id)} $ nötig, du hast ${a.money} $.` : 'Das hast du schon.'; }
}

const buyHint = () => body.classList.contains('touch') ? 'Kaufen antippen für Ausrüstung' : 'B drücken zum Kaufen';

// Umriss einer Waffe als Element, eingefärbt über die Schriftfarbe
function sil(w, tag = 'em') { const q = document.createElement(tag); q.className = 'sil w' + w; return q; }
const BOMB = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 36"><path fill-rule="evenodd" d="M12 4h20v28H12zM64 4h20v28H64zM35 1h26v34H35zM39 5v7h18V5zM39 16v4h4v-4zM46 16v4h4v-4zM53 16v4h4v-4zM39 24v4h4v-4zM46 24v4h4v-4zM53 24v4h4v-4zM12 12.500v1.500h20v-1.500zM12 22v1.500h20V22zM64 12.500v1.500h20v-1.500zM64 22v1.500h20V22z"/></svg>')}`;
const silCss = () => { const s = el(document.head, 'style'); s.textContent = view.icons.map((u, i) => (u = i === C4 ? BOMB : u, `.w${i}{-webkit-mask-image:url("${u}");mask-image:url("${u}")}`)).join(''); };

// ---- Meldungen und Geräusche ----
const tint = a => game.ffa ? a === game.player && mode === 'play' ? 1 : 0 : game.side(a); // Farbe eines Namens
let msgT = 0, dead = 0, hurt = 0, markT = 0;
function say(h, p = '', t = 2.5, cls = '') { const m = $('msg'); m.firstElementChild.textContent = h; m.firstElementChild.className = cls; m.lastElementChild.textContent = p; msgT = t; body.classList.add('talk'); m.style.opacity = 1; }
view.onCase = p => { if (state === 'play') snd.play('case', hear(p, .5, 9)); };
// Einschläge in der Nähe klingen nach Material, knappe Fehlschüsse zischen am Ohr vorbei
function strike(e, own) {
  const h = e.ends.find(q => q.n && !q.who); if (h) snd.play('im', hear(h, .75, 16), matAt(h)); if (own) return;
  const c = view.cam.position, q = e.ends[0], dx = q.x - e.o.x, dy = q.y - e.o.y, dz = q.z - e.o.z, L = dx * dx + dy * dy + dz * dz || 1, k = ((c.x - e.o.x) * dx + (c.y - e.o.y) * dy + (c.z - e.o.z) * dz) / L; if (k < .1 || k > 1) return;
  const p = { x: e.o.x + dx * k, z: e.o.z + dz * k }, d = Math.hypot(p.x - c.x, e.o.y + dy * k - c.y, p.z - c.z); if (d < 1.9 && (!e.a || !game.player || e.a.team !== game.player.team || game.ffa)) snd.play('whiz', { ...hear(p, 1), gain: 1 - d / 2.4, far: 0 });
}
function hear(p, vol = 1, reach = 30) { const c = view.cam.position, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), y = view.cam.rotation.y; const right = (dx * Math.cos(y) - dz * Math.sin(y)) / (d || 1); return { gain: vol / (1 + (d / reach * 3.2) ** 2), pan: d < .6 ? 0 : Math.max(-.85, Math.min(.85, right)), far: d * (30 / reach) }; }
function events() {
  const me = mode === 'play' ? game.player : null, L = game.events; game.events = [];
  for (const e of L) {
    const quiet = mode === 'demo', a = e.a, own = me && a === me; let at = a ? own ? { gain: .8, pan: 0, far: 0 } : hear(a) : null;
    switch (e.type) {
      case 'shot': view.shot(e, me && me.hp > 0 ? me : null); if (!quiet) { snd.play('shot', own ? at : hear(a, 1.1, 48), e.w); strike(e, own); } break;
      case 'slash': if (!quiet) snd.play(e.hit ? 'hit' : 'slash', at); break;
      case 'hit':
        view.hit(e); if (quiet) break; if (me && game.phase === 'end') report();
        if (me && e.by === me && e.b !== me) { snd.play(e.part === 'head' ? 'head' : 'hit', { gain: .55, pan: 0, far: 0 }); markT = e.kill ? .4 : .16; $('mark').className = e.kill ? 'kill' : ''; } else { snd.play('flesh', hear(e.b, .7, 16)); } if (e.b !== me) snd.play(!e.kill ? 'ouch' : e.part === 'head' ? 'fall' : 'die', hear(e.b, .8, 20));
        if (e.b === me) { hurt = Math.min(1, hurt + .5); snd.play('hurt'); view.shake = Math.max(view.shake, .35); if (e.by && e.by !== me) { const i = el($('dirs'), 'i'); i.dataset.a = Math.atan2(-(e.by.x - me.x), -(e.by.z - me.z)); i.life = 1; } } break;
      case 'kill': {
        if (me && e.by === me && e.b !== me) snd.play('kill', { gain: .6, pan: 0, far: 0 });
        const f = el($('feed')), n = (q, s) => { const x = el(f, 'b'); x.className = 's' + tint(q); x.textContent = q.name; }; if (e.by && e.by !== e.b) n(e.by); const w = el(f, 'span'); w.append(sil(e.w >= 0 ? e.w : C4)); w.title = e.w >= 0 ? WEAPONS[e.w].name : 'Bombe'; if (e.head) w.insertAdjacentHTML('beforeend', '<svg class="hs" viewBox="0 0 24 24"><path d="M12 1v7M12 16v7M1 12h7M16 12h7"/><circle cx="12" cy="12" r="7"/><circle class="f" cx="12" cy="12" r="3"/></svg>'); n(e.b); if (e.helpers.length && e.by) { const q = el(f, 'i'); q.textContent = ' + ' + e.helpers[0].name; f.insertBefore(q, w); } if (me && e.helpers.includes(me)) { snd.play('kill', { gain: .4, pan: 0, far: 0 }); say('', 'Assist: ' + e.b.name, 1.6); } if (me && (e.by === me || e.b === me)) f.className = e.b === me ? 'me dead' : 'me'; setTimeout(() => f.remove(), 5500); while ($('feed').children.length > 5) $('feed').firstChild.remove();
        if (e.b === me) { dead = 0; toggleShop(false); release(true); say(e.by && e.by !== me ? e.by.name + ' hat dich erwischt' : 'Du bist ausgeschaltet', (e.by && e.by !== me ? `${e.by.name} hatte noch ${e.left} Leben.` : '') + (!game.free && !net ? '\n' + (body.classList.contains('touch') ? 'Vorspulen' : 'Leertaste') + ' halten geht schneller' : ''), 3); }
        break; }
      case 'boom': view.boom(e); if (!quiet) snd.play('boom', hear(e, 1.2, 60)); break;
      case 'explode': view.boom(e, 3); if (!quiet) snd.play('mega', hear(e, 1.4, 110)); break;
      case 'flash': view.flashAt(e.x, e.y, e.z, 3); view.light.position.set(e.x, e.y + .5, e.z); view.light.intensity = 160; if (!quiet) { snd.play('flash', hear(e, 1, 50)); if (me && me.blind > .8) snd.play('ring', undefined, me.blind); } break;
      case 'smoke': if (!quiet) snd.play('smoke', hear(e, .9, 26)); break;
      case 'bounce': if (!quiet) snd.play('bounce', hear(e, .6, 18)); break;
      case 'beep': if (!quiet) snd.play('beep', hear(e, .8, 34)); break;
      case 'step': if (!quiet) snd.play('step', own ? { gain: .22, pan: 0, far: 0 } : hear(a, a.team === (me || a).team ? .4 : .85, 15)); break;
      case 'land': if (!quiet) snd.play('land', own ? at : hear(a, .8, 15)); break;
      case 'reload': if (!quiet) snd.play('reload', own ? { gain: .5, pan: 0, far: 0 } : hear(a, .7, 12), { w: a.w, t: WEAPONS[a.w].reload }); break;
      case 'switch': case 'dry': case 'throw': case 'buy': if (own) snd.play(e.type, { gain: .5, pan: 0, far: 0 }, a.w); break;
      case 'pickup': if (own) { snd.play('switch'); say('', WEAPONS[e.w].name + ' aufgehoben', 1.5); } break;
      case 'planting': if (!quiet) snd.play('plant', hear(a, .8, 26)); break;
      case 'defusing': if (!quiet) snd.play('defuse', hear(a, .8, 26)); break;
      case 'planted': if (!quiet) { snd.play('alarm'); say('Bombe liegt auf Platz ' + SITES[e.site].name, me ? game.side(me) ? 'Entschärfen, bevor sie hochgeht!' : 'Beschützt sie, bis sie hochgeht.' : '', 3.5, 's0'); } break;
      case 'bombdrop': if (own) snd.play('throw', { gain: .5, pan: 0, far: 0 }); if (me && !game.side(me) && !quiet) say('', own && me.hp > 0 ? 'Du hast die Bombe weggeworfen' : a.name + (a.hp > 0 ? ' hat die Bombe abgelegt' : ' hat die Bombe verloren') + '. Heb sie auf!', 2.5); break;
      case 'gundrop': if (own) snd.play('throw', { gain: .5, pan: 0, far: 0 }); break;
      case 'bombget': if (own) say('', 'Du trägst jetzt die Bombe', 2); else if (me && !game.side(me) && !quiet) say('', a.name + ' hat jetzt die Bombe', 2); break;
      case 'round': view.clearRound(); if (quiet) break; $('report').hidden = true; body.classList.remove('report'); toggleShop(false);
        if (game.free) say(game.ffa ? 'Jeder gegen jeden' : 'Dauergefecht', `Wer zuerst ${game.limit} Abschüsse hat, gewinnt.\n${body.classList.contains('touch') ? 'Mit Kaufen' : 'Mit B'} wechselst du die Waffe.`, 4);
        else if (me) { const s = game.side(me); say((game.round === HALF + 1 ? 'Seitenwechsel: ' : '') + SIDES[s], s ? 'Haltet Platz A und B.\n' + buyHint() : (me.bomb ? 'Du trägst die Bombe. Leg sie auf Platz ' : (game.actors.find(q => q.bomb)?.name || 'Dein Team') + ' trägt die Bombe. Bringt sie zu Platz ') + SITES[game.site].name + '.\n' + buyHint(), 5.5, 's' + s); } break;
      case 'go': if (!quiet) { snd.play('go'); msgT = Math.min(msgT, .6); } break;
      case 'end': if (!quiet) { const won = me && e.team === me.team; snd.play(me && !won ? 'lose' : 'win'); say(me ? won ? 'Runde gewonnen' : 'Runde verloren' : SIDES[e.team === game.atk ? 0 : 1] + ' gewinnt', e.why, 6.5, 's' + (e.team === game.atk ? 0 : 1)); if (me) { toggleShop(false); report(); } } break;
case 'over': if (quiet) { game = new Game({ autopilot: true }); return; } {
        const me0 = game.player, won = mode === 'play' && e.team === me0.team, S = game.score, us = game.ffa ? '' : mode === 'play' ? `${S[me0.team]} zu ${S[1 - me0.team]}` : `${S[0]} zu ${S[1]}`; if (shopOpen) toggleShop(false); snd.play(won ? 'win' : 'lose');
        say(e.team < 0 ? 'Unentschieden' : mode === 'watch' ? 'Spiel vorbei' : game.ffa ? won ? 'Du hast gewonnen!' : (game.actors[e.team]?.name || '') + ' hat gewonnen' : won ? 'Ihr habt gewonnen!' : 'Ihr habt verloren', us, 1e9); $('report').hidden = true; body.classList.remove('report'); boardOn = true;
        const G = game; overT = setTimeout(() => { if (game !== G) return; if (net) { if (net.host) { net.stop(); HOOKS.lobby(); } return; } toMenu(`Letztes Spiel: ${us ? us + ', ' : ''}${me0.kills} Abschüsse.`); }, 9000); } break;
    }
  }
}

// Übersicht am Rundenende: wer hat wem wie viel Schaden gemacht
function report() {
  const me = game.player, foes = game.actors.filter(a => a.team !== me.team && !a.off), sum = foes.reduce((n, b) => n + (me.dealt[b.id]?.hp || 0), 0), f = d => d ? `${d.hp} <small>in ${d.n}</small>` : '0';
  $('report').innerHTML = `<p>Dein Schaden: <b>${sum}</b><span>Abschüsse: <b>${me.rk}</b></span><span>Assists: <b>${me.ra}</b></span></p><table><thead><tr><th>Gegner</th><th>Von dir</th><th>An dir</th><th>Leben übrig</th></tr></thead><tbody>${foes.map(b => `<tr class="${me.dealt[b.id] || b.dealt[me.id] ? '' : 'none'}"><td class="s${game.side(b)}">${b.name}</td><td>${f(me.dealt[b.id])}</td><td>${f(b.dealt[me.id])}</td><td>${b.hp > 0 ? `<i style="width:${b.hp * .5}px"></i>${b.hp}` : 'ausgeschaltet'}</td></tr>`).join('')}</tbody></table>`;
  $('report').hidden = false; body.classList.add('report');
}

// ---- Anzeigen ----
const cache = {}; function put(id, v, f) { if (cache[id] !== v) { cache[id] = v; f(v); } }
const rad = $('radar').getContext('2d'), RS = 320 / W, plan = document.createElement('canvas'); plan.width = 320; plan.height = 224;
{ const g = plan.getContext('2d'); g.fillStyle = 'rgba(190,197,205,.55)'; g.fillRect(0, 0, 320, 224); for (const [x, z, w, d, k] of rects) { g.fillStyle = ['house', 'church', 'tower', 'border', 'stone'].includes(k) ? '#1b1e22' : k[0] === 's' && k !== 'stack' && k !== 'sacks' && k !== 'snow' ? 'rgba(110,116,124,.6)' : '#5c636b'; g.fillRect(x * RS, z * RS, w * RS, d * RS); }
  g.fillStyle = 'rgba(150,157,166,.8)'; for (const h of HOUSES) h.g.forEach((r, j) => [...r].forEach((c, i) => { if (!'#W'.includes(c)) g.fillRect((h.x + i) * RS, (h.z + j) * RS, RS + .5, RS + .5); })); // offene Häuser heller
  for (const s of SITES) { g.fillStyle = 'rgba(217,42,42,.4)'; g.fillRect(s.x * RS, s.z * RS, s.w * RS, s.d * RS); g.fillStyle = '#fff'; g.font = '700 28px Arial'; g.textAlign = 'center'; g.fillText(s.name, (s.x + s.w / 2) * RS, (s.z + s.d / 2) * RS + 10); } }
function radar(who) {
  rad.clearRect(0, 0, 320, 224); rad.drawImage(plan, 0, 0); const T = game.time;
  for (const a of game.actors) {
    if (a.hp <= 0) continue; const mate = a.team === who.team; if (!mate && T - a.seenBy > 1.2 && mode !== 'watch') continue; const x = a.x * RS, y = a.z * RS; if (a.bomb && mate) { rad.fillStyle = '#ff2d20'; rad.fillRect(x - 12, y - 12, 24, 24); }
    rad.fillStyle = tint(a) ? '#6fb4f2' : '#f0c040'; rad.strokeStyle = a === who ? '#fff' : '#15181b'; rad.lineWidth = a === who ? 4 : 2; rad.beginPath(); if (mate) { rad.moveTo(x - Math.sin(a.yaw) * 13, y - Math.cos(a.yaw) * 13); rad.lineTo(x + Math.cos(a.yaw) * 7 + Math.sin(a.yaw) * 6, y - Math.sin(a.yaw) * 7 + Math.cos(a.yaw) * 6); rad.lineTo(x - Math.cos(a.yaw) * 7 + Math.sin(a.yaw) * 6, y + Math.sin(a.yaw) * 7 + Math.cos(a.yaw) * 6); rad.closePath(); } else rad.arc(x, y, 6, 0, 7); rad.stroke(); rad.fill();
  }
  const b = game.bomb; if (b && (b.state === 'planted' || b.state === 'dropped' && !game.side(who))) { rad.fillStyle = '#ff2d20'; rad.fillRect(b.x * RS - 6, b.z * RS - 6, 12, 12); }
}
function hud(dt, who) {
  const S = $('scope').style, a = who, live = a.hp > 0, w = WEAPONS[a.w], first = mode === 'play' && live && a === game.player;
  if (game.ffa) { const best = game.actors.filter(q => !q.gone && q !== a).sort((u, v) => v.kills - u.kills)[0]; [[a, 1, first || mode === 'play' ? 'Du' : a.name], [best, 0, best?.name || '']].forEach(([q, s, n], t) => { const v = q ? game.score[q.team] : 0; put('t' + t, n + v + 'ffa', () => { $('t' + t).className = 'team s' + s; $('t' + t).querySelector('em').textContent = n; $('t' + t).querySelector('b').textContent = v; }); }); }
  else for (let t = 0; t < 2; t++) { const s = t === game.atk ? 0 : 1, al = game.actors.filter(q => q.team === t && !q.gone).map(q => q.hp > 0 ? '<i></i>' : '<i class="x"></i>').join(''); put('t' + t, s + al + game.score[t], () => { $('t' + t).className = 'team s' + s; $('t' + t).querySelector('em').innerHTML = al; $('t' + t).querySelector('b').textContent = game.score[t]; }); }
  const planted = game.bomb?.state === 'planted' && game.phase === 'live', c = Math.max(0, Math.ceil(game.clock));
  put('clock', planted ? 'B' + c : c + game.phase, () => { $('clock').firstElementChild.textContent = planted ? 'Bombe' : game.phase === 'end' ? '0:00' : `${c / 60 | 0}:${String(c % 60).padStart(2, '0')}`; $('clock').lastElementChild.textContent = game.free ? 'bis ' + game.limit : game.phase === 'freeze' ? 'Kaufzeit' : game.phase === 'live' && mode === 'play' && live && game.canBuy(a) ? 'Kaufen ' + game.buyLeft() + ' s' : 'Runde ' + game.round; $('clock').className = planted || c < 11 ? 'hot' : ''; });
  put('hp', a.hp, v => { $('hp').textContent = v; $('hp').className = v < 30 ? 'low' : ''; $('hp').parentNode.querySelector('u').style.width = v + '%'; }); put('ar', a.armor, v => { $('ar').querySelector('b').textContent = v; $('ar').querySelector('u').style.width = v + '%'; }); put('helm', !!a.helmet, v => $('ar').querySelector('small').textContent = v ? 'Weste + Helm' : 'Weste');
  { const tch = body.classList.contains('touch'), b = game.bomb, T = b && !game.side(a) && b.state !== 'planted', c = T && game.actors.find(q => q.bomb && q.hp > 0), mine = first && a.bomb;
    put('bomb', mine && !tch, v => $('hasbomb').hidden = !v); put('bombinfo', !T || mine && !tch ? '' : mine ? 'Bombe werfen' : c ? 'Bombe: ' + (c === a ? a.name : c.name) : b.state === 'dropped' ? 'Bombe liegt am Boden' : '', v => { const q = $('bombinfo'); q.hidden = !v; q.textContent = v; q.className = mine ? 'mine' : b?.state === 'dropped' ? 'down' : ''; }); }
   put('cash', !game.free && mode === 'play' ? a.money : -1, v => $('cash').textContent = v < 0 ? '' : v + ' $'); put('place', placeOf(a.x, a.z), v => $('place').textContent = v);
  const m = a.ammo[a.w]; put('ammo', w.mag ? m.mag + '/' + m.res : 'x' + a.w, () => { $('ammo').innerHTML = w.mag ? `<b>${m.mag}</b><span> / ${m.res}</span>` : ''; }); put('gun', a.w + '' + !!a.reloading, () => $('gun').textContent = a.reloading ? 'lädt nach' : w.name);
  put('slots', [a.prim, a.w, a.nades, a.bomb, body.classList.contains('touch')].join(), () => {
    const tch = body.classList.contains('touch'), on = i => a.w === i ? ' on' : '', cell = (s, i, t = '') => `<div data-s="${s}" data-w="${i}" class="slot${on(i)}">${tch ? '' : `<b>${s + 1}</b>`}<em class="sil w${i}"></em><span>${t || WEAPONS[i].name}</span></div>`, n = a.nades.includes(a.w) ? a.w : a.nades[0];
    $('slots').innerHTML = (a.prim ? cell(0, a.prim) : '') + cell(1, PISTOL) + cell(2, KNIFE) + (!a.nades.length ? '' : tch ? cell(3, n, a.nades.length > 1 ? '×' + a.nades.length : '') : `<div class="nades">${a.nades.map(i => cell(3, i)).join('')}</div>`) + (a.bomb ? cell(4, C4) : '');
  });
  // Fadenkreuz zeigt die echte Streuung
  const sc = first && w.scope && a.zoom > .6; S.opacity = sc ? 1 : 0; const X = $('cross'); X.style.display = first && !w.scope ? '' : 'none';
  if (first) { const gap = w.mag ? 3 + game.spreadOf(a) * view.r.domElement.clientHeight / (2 * Math.tan((view.baseFov || 74) * Math.PI / 360)) : 5, q = X.children, g = Math.min(gap, view.r.domElement.clientHeight * .2); cache.gap = (cache.gap ?? g) + (g - (cache.gap ?? g)) * Math.min(1, dt * 20); const v = cache.gap; q[0].style.transform = `translateX(${-v - 9}px)`; q[1].style.transform = `translateX(${v}px)`; q[2].style.transform = `translateY(${-v - 9}px)`; q[3].style.transform = `translateY(${v}px)`; }
  markT -= dt; $('mark').style.opacity = markT > 0 ? 1 : 0; hurt = Math.max(0, hurt - dt * 1.3); $('hurt').style.opacity = Math.max(hurt, first && a.hp < 30 ? .35 : 0);
  $('white').style.opacity = first ? Math.min(1, a.blind / 1.1) : 0; const e = view.cam.position; $('fog').style.opacity = Math.max(0, ...game.smokes.map(s => Math.min(1, (3.6 - Math.hypot(e.x - s.x, e.y - s.y, e.z - s.z)) / 1.4) * Math.min(1, s.t) * .5));
  for (const i of [...$('dirs').children]) { i.life -= dt * .9; if (i.life <= 0) i.remove(); else { i.style.opacity = i.life; i.style.transform = `rotate(${view.cam.rotation.y - i.dataset.a}rad)`; } }
  if (msgT > 0 && (msgT -= dt) <= 0) { $('msg').style.opacity = 0; body.classList.remove('talk'); }
  { const tch = body.classList.contains('touch'), alt = w.scope ? zoomOn ? 'Zurück' : 'Zoom' : w.nade ? 'Kurz' : a.w === KNIFE ? 'Stich' : ''; put('alt', first && alt, v => { const q = btn('alt'); label('alt', v || ''); q.classList.toggle('plain', v === 'Kurz' || v === 'Stich'); q.classList.toggle('on', v === 'Zurück'); q.hidden = !v; }); put('tip', first && w.scope && game.phase !== 'end' ? (tch ? zoomOn ? 'Feuer schießt, Zurück beendet' : 'Zoom öffnet das Zielfernrohr' : zoomOn ? 'Linksklick schießt, Rechtsklick beendet den Zoom' : 'Rechtsklick öffnet das Zielfernrohr') : '', v => { const q = $('tip'); q.textContent = v; q.style.opacity = 1; clearTimeout(q.t); q.t = setTimeout(() => { q.style.opacity = 0; }, 4500); }); }
  // Hinweis zur E-Taste und Fortschritt
  let t = ''; const b = game.bomb, E = body.classList.contains('touch') ? 'Aktion halten' : 'E halten';
  if (first && b && game.phase === 'live') { if (a.bomb && siteAt(a.x, a.z) >= 0) t = (a.w === C4 && !body.classList.contains('touch') ? 'Linksklick oder ' : '') + E + ': Bombe legen'; else if (game.side(a) && b.state === 'planted' && Math.hypot(a.x - b.x, a.z - b.z) < 1.5) t = E + ': entschärfen'; else { const n = a.prim && game.items.find(i => Math.hypot(a.x - i.x, a.z - i.z) < 1.2 && Math.abs(a.y - i.y) < 1.4 && !(i.by === a && game.time - i.at < 1.5)); if (n) t = (body.classList.contains('touch') ? 'Aktion' : 'E') + ': ' + WEAPONS[n.w].name + ' aufheben'; } }
  if (!first) t = mode === 'watch' ? a.name + ', ' + w.name : dead > 1.2 && !game.free ? live ? 'Du siehst ' + a.name : game.phase === 'live' ? 'Dein Team ist ausgeschaltet' : '' : '';
  put('useable', !!(first && t || held.use), v => { btn('use').hidden = !v; }); put('act', t, v => $('act').firstElementChild.textContent = v); $('act').lastElementChild.style.visibility = a.prog > 0 ? 'visible' : 'hidden'; $('act').querySelector('i').style.width = a.prog * 100 + '%';
  const bo = boardOn || keys.has('Tab'); if (bo !== cache.bo || bo && Math.random() < .05) { cache.bo = bo; $('board').hidden = !bo; if (bo) board(); }
  put('dead', mode === 'play' && game.player.hp <= 0, v => { body.classList.toggle('dead', v); label('jump', v ? 'Vorspulen' : 'Sprung'); if (v) centre(); }); put('gone', !live, v => body.classList.toggle('gone', v)); put('watching', mode === 'watch', v => body.classList.toggle('watching', v)); put('canbuy', mode === 'play' && live && game.canBuy(game.player), v => body.classList.toggle('nobuy', !v)); if (shopOpen && !game.canBuy(game.player)) toggleShop(false); if (shopOpen) put('buyleft', game.buyLeft(), v => { const q = $('left-buy'); if (q) q.textContent = v + ' s'; }); if (shopOpen) put('stock', [game.player.money, game.player.prim, game.player.armor >= 100, game.player.helmet, game.player.nades].join(), drawShop); radar(a);
}
// Wegwerfen: Taste G, am Handy Tipp auf die Bombenanzeige oder langer Druck auf die Waffe
function toss(what) { const a = game.player; if (mode !== 'play' || state !== 'play' || a.hp <= 0) return; if (!game.discard(a, what) && !a.busy) say('', 'Pistole und Messer behältst du immer', 1.5); }
let hold = 0; $('slots').addEventListener('pointerdown', e => { e.stopPropagation(); const c = e.target.closest('.slot'), s = c?.dataset.s; if (s === undefined || mode !== 'play') return; if (s === '3' && body.classList.contains('touch')) game.player.cmd.slot = 3; else game.player.cmd.pick = +c.dataset.w; clearTimeout(hold); if (s === '0' && e.pointerType === 'touch') hold = setTimeout(() => { const a = game.player; if (a.prim) game.discardGun(a); }, 550); });
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => clearTimeout(hold));
$('bombinfo').addEventListener('pointerdown', e => { if (!game.player.bomb) return; e.stopPropagation(); toss('bomb'); });
function board() {
  const L = game.actors.filter(a => !a.gone).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths), row = a => `<tr class="${a === game.player && mode === 'play' ? 'me' : ''} ${a.hp > 0 ? '' : 'dead'}"><td class="s${tint(a)}">${a.name}</td><td>${a.kills}</td><td>${a.assists}</td><td>${a.heads}</td><td>${a.deaths}</td><td class="q">${a.shots ? Math.round(a.hits / a.shots * 100) : 0} %</td>${net ? `<td>${a.host || a.bot ? '' : (a === game.player && net.rtt || a.ping || 0) + ' ms'}</td>` : ''}</tr>`;
  $('board').innerHTML = `<h2>Punktestand</h2><table><thead><tr><th>Spieler</th><th>Abschüsse</th><th>Assists</th><th>Kopftreffer</th><th>Tode</th><th class="q">Quote</th>${net ? '<th>Ping</th>' : ''}</tr></thead>` + (game.ffa ? [L] : [0, 1].map(t => L.filter(a => a.team === t))).map(q => `<tbody>${q.map(row).join('')}</tbody>`).join('') + `</table><p>${Math.round(1 / Math.max(slow, .002))} Bilder pro Sekunde, Grafik ${['Leicht', 'Mittel', 'Hoch'][view.level]}</p>`;
}

// ---- Hauptschleife ----
// Rechnet das Spiel weiter. Als Gastgeber auch dann, wenn die Seite im Hintergrund liegt.
function advance(dt) {
  net?.tick(); const me = game.player, playing = mode === 'play'; let speed = state === 'pause' && !net ? 0 : 1;
  if (playing && me.hp <= 0) { dead += dt; if (!net && !game.free && game.phase === 'live' && dead > .8 && (keys.has('Space') || held.jump)) speed = 6; }
  if (playing && state === 'play') assist(dt); acc += dt * speed; let n = 0; while (acc >= TICK && n++ < 40) { acc -= TICK; if (playing) command(); game.step(); } if (n >= 40) acc = 0;
}
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),30)'], { type: 'text/javascript' }))); w.onmessage = () => { if (!net || !document.hidden) return; const t = performance.now(), dt = Math.min(.25, (t - lastT) / 1000); lastT = t; advance(dt); events(); }; } catch { }
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.max(0, Math.min(.1, (now - lastT) / 1000 || 0)); lastT = now; advance(dt);
  events();
  let who = game.player, first = false;
  if (mode === 'play') { if (game.player.hp > 0) first = true; else if (dead > 1.2 && !game.free) { const T = game.player.team; if (!spec || !game.actors.includes(spec) || spec.hp <= 0 || spec.team !== T) spec = game.actors.find(a => a.team === T && a.hp > 0) || spec; who = spec || who; } }
  else if (mode === 'watch') { if (!spec || !game.actors.includes(spec)) spec = game.actors[0]; if (spec.hp <= 0 && game.time - spec.diedAt > 1.5) nextSpec(); who = spec; }
  view.frame(game, mode === 'demo' ? { target: null, shift: innerWidth > 800 ? -6 : 0 } : { target: who, first, team: mode === 'watch' ? -1 : game.player.team, dx: looked[0], dy: looked[1] }, state === 'pause' && !net ? 0 : dt, Math.min(1, acc / TICK)); looked = [0, 0];
  if (state === 'play') hud(dt, who);
  // Bei schwacher Grafik sinkt die Auflösung, bis es flüssig läuft
  if (dt > 0 && dt < .1 && ++frames > 60) { slow = slow * .97 + dt * .03; if (frames > 200 && conf.grafik === 'auto' && view.level === 2 && slow > 1 / 55) { eased = true; setGfx(); frames = 0; } else if (frames > 200 && slow > 1 / 42 && view.q > .5) { view.q = Math.max(.5, view.q - .15); view.size(); frames = 61; slow = 1 / 60; } } else if (frames <= 60) slow = 1 / 60;
}
for (const i of ['shop', 'board', 'report']) $(i).hidden = true; $('hasbomb').hidden = true;
window.kf = { get game() { return game; }, get net() { return net; }, view, begin, show, look, get state() { return state; } }; // zum Testen in der Konsole
show("menu"); if (!window.claude?.use && invite()) panel(true); addEventListener('hashchange', () => { if (!net && state === 'menu' && !window.claude?.use && invite()) panel(true); }); view.ready.then(() => { setGfx(); window.started = true; silCss(); $('load').hidden = true; requestAnimationFrame(loop); });
