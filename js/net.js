// Online-Teil: Ein Gerät ist Gastgeber und rechnet Regeln, Bots, Leben und Geld (Game aus sim.js).
// Jeder Mitspieler bewegt sich und zielt auf dem eigenen Gerät sofort und meldet Ort, Schüsse und Treffer.
// Leitung ist die Anwesenheit im Raum (claude "room"): Jeder hält dort ein kleines Objekt aktuell, neueste Fassung gewinnt.
// Sie geht für alle, auch für Gäste mit reinem Leserecht. Einmalige Dinge (Schuss, Abschuss) stehen darin als
// nummerierte Liste, bis die Gegenseite die Nummer bestätigt. Wer die Leitung tauschen will, ersetzt nur connect().
// Alles, was hereinkommt, ist ungeprüft: Zahlen gehen durch num(), Namen durch clean().
import { Game, WEAPONS, SHOP, BOTNAMES, PISTOL, HE, C4, priceOf, eyeOf } from './sim.js';
import { W, D } from './map.js';
import { direct } from './rtc.js';

const now = () => performance.now() / 1000;
const num = (v, lo, hi) => { v = +v; return v > lo ? Math.min(v, hi) : lo; }; // NaN wird lo
const int = (v, lo, hi) => Math.round(num(v, lo, hi));
const arr = v => Array.isArray(v) ? v : [];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const cm = v => Math.round(v * 100);
export const clean = n => String(n ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 12);
const NORM = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]];
const PARTS = ['body', 'head', 'legs'], PHASES = ['freeze', 'live', 'end', 'over'], BOMB = ['carried', 'dropped', 'planted', 'defused', 'exploded'];
const WHY = ['', 'Bombe explodiert', 'Antiterroreinheit ausgeschaltet', 'Terroristen ausgeschaltet', 'Zeit abgelaufen', 'Bombe entschärft'];
export const MODES = ['ffa', 'gefecht', 'bombe'], LEVEL = ['keine', 'leicht', 'mittel', 'schwer'];
const MAX = 10, SEND = .04, LIMIT = 3800; // Plätze, Sekunden zwischen zwei Meldungen, Bytes je Meldung (erlaubt sind 4096)

export async function connect() {
  if (!window.claude?.use) return direct(); // eigene Webseite: Browser verbinden sich direkt
  const room = await Promise.race([window.claude.use('room'), new Promise(r => setTimeout(r, 25000, null))]).catch(() => null);
  return room || null;
}

// ---- Bewegung der anderen: leicht verzögert abspielen, damit es trotz Schwankungen flüssig bleibt ----
class Track {
  constructor() { this.clear(); }
  clear() { this.buf = []; this.off = null; this.late = .03; this.wait = .09; }
  push(t, s) {
    const l = this.buf.at(-1), o = now() - t;
    if (l && t <= l.t) { if (l.t - t < 5) return; this.clear(); }
    this.off = this.off === null ? o : Math.min(this.off + (l ? t - l.t : 0) * .02, o);
    this.late = Math.max(this.late * .985, Math.min(.25, o - this.off));
    this.buf.push({ t, s }); if (this.buf.length > 40) this.buf.shift();
  }
  at(dt) {
    const B = this.buf; if (!B.length) return null;
    this.wait += (Math.min(.3, SEND * 1.3 + this.late) - this.wait) * Math.min(1, dt * 1.5);
    const t = now() - this.off - this.wait; let i = B.length - 1; while (i > 0 && B[i].t > t) i--;
    const a = B[i], b = B[i + 1]; if (i > 1) B.splice(0, i - 1);
    if (t <= a.t || !b) { const k = Math.max(0, Math.min(.12, t - a.t)), s = a.s.slice(); s[0] += s[5] * k; s[2] += s[6] * k; return s; }
    if (Math.hypot(b.s[0] - a.s[0], b.s[2] - a.s[2]) > 3) return b.s;
    const k = (t - a.t) / (b.t - a.t), s = a.s.slice();
    for (const j of [0, 1, 2, 4, 5, 6, 7]) s[j] += (b.s[j] - a.s[j]) * k;
    s[3] += wrap(b.s[3] - a.s[3]) * k; return s;
  }
  follow(g, a, dt) {
    const s = this.at(dt); if (!s) return; const c = a.cmd, f = s[9];
    [a.x, a.y, a.z, a.yaw, a.pitch, a.vx, a.vz, a.eye, a.w] = s;
    c.yaw = a.yaw; c.pitch = a.pitch; c.duck = f & 2 ? 1 : 0; c.use = f & 16 ? 1 : 0; a.ground = !!(f & 1); a.zoom = f & 8 ? 1 : 0; a.tall = a.eye + .18; a.stepOff = 0;
    if (f & 4 && !a.reloading) g.emit('reload', { a }); a.reloading = f & 4 ? 1 : 0;
    a.speed = Math.hypot(a.vx, a.vz); if (a.ground && a.speed > 3.3) { a.foot += a.speed * dt; if (a.foot > 2.1) { a.foot = 0; g.emit('step', { a }); g.noise(a, 13); } }
  }
}
const packState = a => [cm(a.x), cm(a.y), cm(a.z), Math.round(wrap(a.yaw) * 1000), Math.round(a.pitch * 1000), Math.round(a.vx * 20), Math.round(a.vz * 20), cm(a.eye), a.w, (a.ground ? 1 : 0) | (a.cmd.duck ? 2 : 0) | (a.reloading > 0 ? 4 : 0) | (a.zoom > .6 ? 8 : 0) | (a.cmd.use || a.w === C4 && a.cmd.fire ? 16 : 0)];
const readState = q => { q = arr(q); return [num(q[0], 0, W * 100) / 100, num(q[1], 0, 3000) / 100, num(q[2], 0, D * 100) / 100, num(q[3], -3200, 3200) / 1000, num(q[4], -1600, 1600) / 1000, num(q[5], -400, 400) / 20, num(q[6], -400, 400) / 20, num(q[7], 90, 170) / 100, int(q[8], 0, WEAPONS.length - 1), int(q[9], 0, 31)]; };

// ---- Ereignisse packen ----
const normOf = n => n ? Math.max(0, NORM.findIndex(m => m[0] === Math.sign(n[0]) && m[1] === Math.sign(n[1]) && m[2] === Math.sign(n[2]))) : 0;
const packEnds = L => L.flatMap(h => [cm(h.x), cm(h.y), cm(h.z), h.who ? 9 : h.n ? normOf(h.n) : 8]);
const readEnds = q => { const o = []; q = arr(q); for (let i = 0; i + 3 < q.length && o.length < 9; i += 4) o.push({ x: num(q[i], -9000, 18000) / 100, y: num(q[i + 1], -9000, 18000) / 100, z: num(q[i + 2], -9000, 18000) / 100, who: q[i + 3] === 9, n: NORM[q[i + 3]] }); return o; };
// Felder je Ereignis des Gastgebers. a, b, by sind Figuren, * steht für eine Liste.
const EV = {
  hit: 'b by part kill lost w x y z', kill: 'b by w head left helpers*', boom: 'x y z', flash: 'x y z', smoke: 'x y z', explode: 'x y z', beep: 'x y z', shot: 'a w ends*', slash: 'a hit x y z ends*',
  pickup: 'a w mag res', buy: 'a', planting: 'a', defusing: 'a', planted: 'a site', defused: 'a', bombdrop: 'a', gundrop: 'a w', bombget: 'a', round: 'n', swap: '', go: '', end: 'team why', over: 'team', respawn: 'a',
};
const TYPES = Object.keys(EV), FIELDS = TYPES.map(t => EV[t].split(' ').filter(Boolean)), COSMETIC = new Set(['shot', 'slash', 'beep', 'respawn', 'buy', 'hit']);
const packField = (k, v, e) => k === 'a' || k === 'b' || k === 'by' ? v ? v.id : -1 : k === 'helpers*' ? e.helpers.map(a => a.id) : k === 'ends*' ? packEnds(e.ends || [{ x: e.x, y: e.y, z: e.z, n: e.n, who: e.who }]) : k === 'part' ? PARTS.indexOf(v) : k === 'why' ? Math.max(0, WHY.indexOf(v)) : 'xyz'.includes(k) ? cm(v || 0) : +v || 0;
const packEvent = e => { const i = TYPES.indexOf(e.type); return i < 0 ? null : [i, ...FIELDS[i].map(k => packField(k, e[k], e))]; };
function readEvent(g, q) {
  const i = int(q[0], 0, TYPES.length - 1), e = { type: TYPES[i] };
  FIELDS[i].forEach((k, j) => {
    const v = q[j + 1];
    if (k === 'a' || k === 'b' || k === 'by') e[k] = g.actors[int(v, -1, MAX - 1)] || null; else if (k === 'helpers*') e.helpers = arr(v).slice(0, 9).map(x => g.actors[int(x, 0, 9)]); else if (k === 'ends*') e.ends = readEnds(v);
    else if (k === 'part') e.part = PARTS[int(v, 0, 2)]; else if (k === 'why') e.why = WHY[int(v, 0, WHY.length - 1)]; else if ('xyz'.includes(k)) e[k] = num(v, -9000, 18000) / 100; else if (k === 'w') e.w = int(v, -1, WEAPONS.length - 1); else e[k] = int(v, -1, 999);
  });
  if (FIELDS[i].some(k => (k === 'a' || k === 'b') && !e[k])) return null; return e;
}
// Schuss oder Hieb eines Mitspielers sichtbar machen
function showAct(g, a, q) {
  a.lastShot = g.time;
  if (q[1] === 's') { a.seenBy = g.time; g.emit('shot', { a, w: int(q[2], 1, 5), o: eyeOf(a), ends: readEnds(q[3]) }); g.noise(a, 40); }
  else { const h = readEnds(q[3])[0] || eyeOf(a); g.emit('slash', { a, hit: !!q[2], who: h.who, x: h.x, y: h.y, z: h.z, n: h.n }); }
}

// ---- Spiel auf dem Gerät eines Mitspielers ----
class Guest extends Game {
  constructor(o, send) { super({ ...o, guest: true }); this.send = send; this.pend = []; this.inv = 0; this.invT = 0; this.seen = 0; this.fresh = true; }
  ask(...q) { const n = this.send(q); if (n) { this.inv = n; this.invT = this.time; } return true; } // Wunsch an den Gastgeber
  step() {
    const dt = 1 / 64, me = this.player; this.time += dt; if (this.phase === 'over') return; this.clock -= dt;
    for (const a of this.actors) {
      if (a.gone) continue; a.px = a.x; a.py = a.y; a.pz = a.z; if (a.hp <= 0) continue; a.blind = Math.max(0, a.blind - dt);
      if (a === me) { this.weapon(a, dt); this.move(a, dt); } else a.net?.follow(this, a, dt);
    }
    this.separate(); this.flying(dt);
  }
  burst() { } spawn() { } noise() { }
  hurt(b, by, dmg, h, w = by.w) { if (b.hp <= 0) return; this.pend.push(b.id, PARTS.indexOf(h.part), Math.round(h.t * 10), Math.round(dmg), cm(h.x), cm(h.y), cm(h.z)); this.emit('hit', { b, by, part: h.part, kill: false, lost: 0, w, x: h.x, y: h.y, z: h.z }); }
  emit(type, d) {
    super.emit(type, d); if (d.a !== this.player) return;
    if (type === 'shot') { this.send(['s', d.w, packEnds(d.ends), this.pend]); this.pend = []; }
    if (type === 'slash') { this.send(['x', d.hit ? 1 : 0, packEnds([d]), this.pend]); this.pend = []; }
  }
  toss(a, id, v) { a.nades.splice(a.nades.indexOf(id), 1); this.ask('t', id, Math.round(v.vx * 20), Math.round(v.vy * 20), Math.round(v.vz * 20)); this.emit('throw', { a, id }); }
  buy(a, id) {
    const p = this.free ? 0 : priceOf(id), has = id === 'armor' ? a.armor >= 100 : id === 'helmet' ? a.helmet : a.prim === id || a.nades.includes(id);
    if (!this.canBuy(a) || a.money < p || has) return false; if (!this.free) (a.bought ||= {})[id] = {}; return this.ask('b', SHOP.indexOf(id));
  }
  autoBuy() { this.ask('a'); }
  discardGun(a) { if (a.hp > 0 && !a.busy && a.prim) this.ask('d', 1); }
  sell(a, id) { if (!this.canSell(a, id)) return false; delete a.bought[id]; return this.ask('v', SHOP.indexOf(id)); }
  discard(a, what = this.held(a)) { if (a.hp <= 0 || a.busy || a.throwing) return ''; const k = what === 'bomb' && a.bomb || what === 'gun' && a.prim ? what : ''; if (k) this.ask('d', k === 'gun' ? 1 : 0); return k; }

  // Meldung des Gastgebers übernehmen
  apply(S, mine) {
    const P = arr(S.P), old = this.phase, me = this.player;
    this.phase = PHASES[int(P[0], 0, 3)]; const c = num(P[1], 0, 9999) / 10; if (Math.abs(c - this.clock) > .2) this.clock = c;
    this.round = int(P[2], 0, 99); this.atk = int(P[3], 0, 1); this.site = int(P[4], 0, 1); this.winner = int(P[5], -1, 1); this.over = int(P[6], -1, 9); this.limit = int(P[7], 1, 99);
    if (this.phase === 'live' && old !== 'live') this.liveT = this.time; this.score = this.score.map((_, i) => int(arr(S.sc)[i], 0, 999));
    this.actors.forEach((a, i) => {
      const q = arr(S.A)[i], r = arr(S.R)[i];
      if (!q || !r) { a.gone = a.off = true; a.hp = 0; a.net = null; a.peer = ''; return; }
      const sn = int(q[17], 0, 1e6), hp = int(q[10], 0, 100), own = a === me, st = readState(q), prim = int(q[13], 0, 5), nades = WEAPONS.map((_, n) => n).filter(n => n >= HE && int(q[14], 0, 511) >> n & 1);
      a.gone = false; a.bot = r[0] === 1; a.host = r[0] === 2; a.name = clean(r[2]) || 'Gast'; a.peer = String(r[1]); [a.kills, a.deaths, a.assists, a.heads, a.shots, a.hits, a.ping] = [3, 4, 5, 6, 7, 8, 9].map(n => int(r[n], 0, 99999));
      if (!own) a.net ||= new Track();
      if (sn !== a.spawnN) {
        const first = !a.spawnN; a.spawnN = sn; a.prim = prim; this.reset(a, st[0], st[2], st[3]); a.y = a.py = st[1]; a.net?.clear(); a.nades = nades; if (own) this.inv = 0;
        if (hp <= 0) { a.hp = 0; a.off = first; a.diedAt = -99; }
      }
      if (a.hp > 0 && hp <= 0) { a.diedAt = this.time; a.zoom = 0; a.throwing = 0; } a.hp = hp;
      a.armor = int(q[11], 0, 100); const fl = int(q[12], 0, 7); a.helmet = !!(fl & 1); a.busy = !!(fl & 2); a.bomb = !!(fl & 4); a.money = int(q[15], 0, 99999); a.prog = num(q[16], 0, 100) / 100;
      const bl = num(q[18], 0, 40) / 10; if (!own) a.blind = bl; else if (bl > a.blind + .3) { a.blind = bl; a.blindMax = Math.max(bl, 1); }
      if (!own) { a.prim = prim; a.nades = nades; if (r[0] !== 3) a.net.push(S.t / 1000, st); }
      else if (int(q[19], 0, 1e9) >= this.inv || this.time - this.invT > 3) {
        a.nades = nades;
        if (prim !== a.prim) { const was = a.prim; a.prim = prim; if (prim) { a.ammo[prim] = { mag: WEAPONS[prim].mag, res: WEAPONS[prim].res }; a.w = prim; a.equip = .5; } else if (a.w === was) a.w = PISTOL; a.reloading = 0; a.zoom = 0; }
      }
    });
    const B = S.B && arr(S.B); this.bomb = this.free || !B ? null : { state: BOMB[int(B[0], 0, 4)], x: num(B[1], 0, 9000) / 100, y: num(B[2], 0, 3000) / 100, z: num(B[3], 0, 9000) / 100, t: num(B[4], 0, 400) / 10 };
    const list = (was, L, n, f) => arr(L).slice(0, n).map(q => { q = arr(q); const id = int(q[0], 0, 1e6), o = f(q), w = was.find(x => x.id === id); return w ? Object.assign(w, o) : { id, px: o.x, py: o.y, pz: o.z, ...o }; });
    const xyz = q => ({ x: num(q[2], 0, 9000) / 100, y: num(q[3], -100, 9000) / 100, z: num(q[4], 0, 9000) / 100 });
    this.nades = list(this.nades, S.N, 20, q => ({ k: int(q[1], 6, 8), ...xyz(q), vx: num(q[5], -900, 900) / 20, vy: num(q[6], -900, 900) / 20, vz: num(q[7], -900, 900) / 20, t: 9 }));
    this.smokes = list(this.smokes, S.M, 20, q => ({ t: num(q[1], 0, 140) / 10, ...xyz(q), r: 3.5 }));
    this.items = list(this.items, S.I, 12, q => ({ w: int(q[1], 1, 5), ...xyz(q) }));
    for (const q of arr(S.E)) { const n = int(arr(q)[0], 0, 1e9); if (n <= mine.seen) continue; mine.seen = n; const e = readEvent(this, q.slice(1)); if (e) this.happen(e); }
  }
  happen(e) {
    const me = this.player, { b, by, a } = e; if (e.type === 'shot') e.o = eyeOf(a); this.pierce(e);
    if (e.type === 'round') for (const q of this.actors) { q.dealt = {}; q.bought = {}; q.rk = q.ra = 0; }
    if (e.type === 'hit') { if (by && by !== b) { const d = by.dealt[b.id] ||= { hp: 0, n: 0 }; d.hp += e.lost; d.n++; } if (b === me) { b.vx *= .7; b.vz *= .7; } if (by === me && b !== me && e.w !== HE && !e.kill) return; }
    if (e.type === 'kill') { b.fallDir = by ? Math.atan2(b.x - by.x, b.z - by.z) : 0; b.killer = by; if (by && by !== b) by.rk++; for (const q of e.helpers) q.ra++; if (this.free) for (const q of this.actors) delete q.dealt[b.id]; }
    if (e.type === 'pickup' && a === me) { a.ammo[e.w] = { mag: Math.max(0, e.mag), res: Math.max(0, e.res) }; }
    if (e.type === 'shot') { a.lastShot = a.seenBy = this.time; e.o = eyeOf(a); }
    if (e.type === 'slash') { a.lastShot = this.time; e.n = e.ends[0]?.n; e.who = e.ends[0]?.who; }
    this.events.push(e);
  }
}

// ---- Raum: Warteraum, Gastgeber, Mitspieler ----
export class Net {
  // on: start(game), lobby(), end(Text)
  constructor(room, on) { this.room = room; this.on = on; this.ch = null; this.dead = ''; room.onPeers(() => { }, e => { this.dead = e.code; }); }
  // Offene Spiele aller, die die Seite gerade offen haben
  list() { return this.room.peers().filter(p => !p.sameTab && p.presence.o && typeof p.presence.o === 'object').map(p => { const o = p.presence.o; return { code: String(o.c), name: clean(o.n) || 'Gast', mode: MODES[int(o.m, 0, 2)], count: int(o.k, 1, MAX), run: !!o.r }; }).filter(o => /^kf-[a-z0-9]{6}$/.test(o.code)); }
  get inside() { return !!this.ch; }
  get mePeer() { return this.ch?.peers().find(p => p.sameTab)?.peer || ''; }
  members() { return this.ch.peers().filter(p => p.kind === 'viewer' && p.presence.g === this.code); }
  async create(name, cfg) { this.cfg = cfg; await this.enter('kf-' + Array.from({ length: 6 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.random() * 31 | 0]).join(''), name, true); }
  async join(code, name) { await this.enter(code, name, false); }
  async enter(code, name, host) {
    let ch; try { ch = this.room.rtc ? await this.room.join(code.slice(3), host) : await this.room.join(code); } catch (e) { if (this.room.rtc || e?.code !== 'not_permitted' && e?.code !== 'limit_reached') throw e; ch = this.room; } // Ohne eigene Räume läuft alles im gemeinsamen
    Object.assign(this, { ch, code, name: clean(name) || 'Gast', host, want: -1, run: 0, game: null, folk: new Map(), asleep: new Map(), slot: -1, lastNews: now(), lobby: [], ev: [], seq: 0, out: [], outSeq: 0, seen: 0, peerSeen: new Map(), lastSend: 0, lastHost: now(), rtt: 0, nid: 0, sentLobby: '', hostName: '' });
    this.unsub = ch === this.room ? null : ch.onPeers(() => { }); this.publish();
  }
  leave() {
    if (!this.ch) return; const ch = this.ch; this.ch = null; this.game = null; this.unsub?.();
    this.say(this.room, { o: null }); if (ch === this.room) this.say(ch, { g: null, h: null, L: null, S: null, st: null, ev: null, nm: null, run: null }); else ch.leave().catch(() => { });
  }
  say(ch, o) { ch.presence(o).catch(e => { this.err = e?.code + ' ' + e?.message; }); }
  setTeam(t) { this.want = t; if (this.host) this.hostTeam = t; }
  setCfg(c) { this.cfg = c; }

  tick() {
    if (!this.ch) return; const t = now();
    if (t - (this.lastTick || t) > 2) { this.lastNews = this.lastHost = t; for (const f of this.folk.values()) f.at = t; } this.lastTick = t; // selbst geschlafen: erst wieder zuhören
    if (this.dead) return this.drop('Die Online-Verbindung wurde getrennt.');
    if (this.host) this.serve(t); else this.listen(t);
    if (this.ch && t - this.lastSend >= (this.game ? SEND : .4)) { this.lastSend = t; this.publish(); }
  }
  drop(text) { this.leave(); this.on.end(text); }

  // -- Gastgeber --
  serve(t) {
    const here = this.members(), mine = this.mePeer;
    for (const p of here) {
      if (p.sameTab || p.presence.h) continue; let f = this.folk.get(p.peer); if (!f && this.asleep.get(p.peer) === p.presence) continue;
      if (!f) { if (this.folk.size >= MAX - 1) continue; const n = [0, 1].map(k => (this.myTeam() === k ? 1 : 0) + [...this.folk.values()].filter(x => x.team === k).length); f = { peer: p.peer, team: n[1] < n[0] ? 1 : 0, slot: -1, seq: 0, ack: 0 }; this.folk.set(p.peer, f); }
      const q = p.presence; if (!this.game) f.at = t; if (q === f.last) continue; f.at = t; f.last = q; f.name = clean(q.nm) || 'Gast'; f.rtt = int(q.rt, 0, 9999);
      const w = q.tw; if ((w === 0 || w === 1) && w !== f.wish) { f.wish = w; if (w !== f.team && this.count(w) < 5) f.team = w; }
      if (this.game && f.slot < 0) this.admit(f); if (this.game && q.run === this.run) this.hear(f, q);
    }
    for (const f of this.folk.values()) if (t - f.at > (here.some(p => p.peer === f.peer) ? 9 : 4)) { this.asleep.set(f.peer, f.last); this.folk.delete(f.peer); // weg oder eingeschlafen (Handy gesperrt), kommt bei neuer Meldung zurück
      if (this.game && f.slot >= 0) this.vacate(this.game.actors[f.slot]); }
    this.lobby = [{ peer: mine, name: this.name, team: this.myTeam(), host: true }, ...[...this.folk.values()].map(f => ({ peer: f.peer, name: f.name, team: f.team }))];
  }
  myTeam() { return this.hostTeam ?? 0; }
  count(k) { return (this.myTeam() === k ? 1 : 0) + [...this.folk.values()].filter(f => f.team === k).length; }
  ready() { return this.cfg.mode === 'bombe' && this.cfg.level === 'keine' && !(this.count(0) && this.count(1)) ? 'Ohne Bots braucht die Bombe mindestens einen Spieler auf jeder Seite.' : ''; }
  start() {
    const { mode, level } = this.cfg, bots = level !== 'keine', ffa = mode === 'ffa', R = Array.from({ length: MAX }, (_, i) => ({ gone: true, name: BOTNAMES[i] }));
    const free = team => { for (let k = 0; k < 2; k++) for (let i = 0; i < MAX; i++) if (!R[i].taken && (ffa || k || (i < 5 ? 0 : 1) === team)) return i; return -1; };
    const sit = (i, name) => { R[i] = { name, bot: false, taken: true }; return i; }, me = sit(free(this.myTeam()), this.name);
    for (const f of this.folk.values()) { f.slot = sit(free(f.team), f.name); }
    if (bots) R.forEach((r, i) => { if (!r.taken && (!ffa || i < 8)) Object.assign(r, { gone: false, bot: true }); });
    this.bots = bots; this.run = this.run + 1; this.out = [];
    const g = this.game = new Game({ mode, level: bots ? level : 'mittel', roster: R, me }); g.actors[me].host = true;
    for (const f of this.folk.values()) this.seat(f, g.actors[f.slot]);
    g.tap = e => { if (e.a?.net && (e.type === 'shot' || e.type === 'slash')) return; const q = packEvent(e); if (q) this.out.push({ n: ++this.outSeq, q, t: now(), soft: COSMETIC.has(e.type) && !e.kill }); };
    for (const e of g.events) g.tap(e); this.on.start(g); this.publish();
  }
  seat(f, a) { f.ack = f.seq; a.net = new Track(); a.bot = false; a.gone = false; a.peer = f.peer; a.name = f.name; }
  // Nachzügler: übernimmt einen Bot oder einen freien Platz
  admit(f) {
    const g = this.game, open = g.actors.filter(a => !a.host && !a.net && (a.gone || a.bot)); if (!open.length || g.phase === 'over') return;
    const n = t => g.actors.filter(a => a.team === t && !a.gone && !a.bot).length, side = !g.ffa && (n(1) !== n(0) ? n(1) < n(0) ? 1 : 0 : f.team);
    const a = open.find(a => a.team === side) || open.find(a => a.bot) || open[0], fresh = a.gone, now = !fresh && a.hp > 0; f.slot = a.id; this.seat(f, a);
    Object.assign(a, { kills: 0, deaths: 0, heads: 0, assists: 0, shots: 0, hits: 0 }); if (g.ffa) g.score[a.team] = 0; if (fresh) { g.strip(a); a.money = 800; a.dealt = {}; }
    if (now) a.spawnN++; else if (g.free || g.phase === 'freeze') g.spawn(a); else { if (!a.spawnN) { g.spawn(a); } a.hp = 0; a.off = true; a.diedAt = g.time; }
  }
  vacate(a) {
    const g = this.game; a.net = null; a.peer = ''; a.busy = false; Object.assign(a.cmd, { use: 0, fire: 0, duck: 0 });
    if (this.bots && a.spawnN) { a.bot = true; a.name = BOTNAMES[a.id]; return; }
    if (a.hp > 0 && !g.free) { if (a.bomb) g.dropBomb(a); if (a.prim) g.drop(a); } a.hp = 0; a.gone = a.off = true; a.bomb = false;
  }
  hear(f, q) {
    const g = this.game, a = g.actors[f.slot]; if (!a?.net) return; f.echo = int(q.t, 0, 1e12); f.seen = int(q.ak, 0, 1e9);
    if (q.sn === a.spawnN) { a.net.push(f.echo / 1000, readState(q.st)); const m = arr(q.am), p = a.prim; if (p && a.ammo?.[p]) a.ammo[p] = { mag: int(m[0], 0, WEAPONS[p].mag), res: int(m[1], 0, WEAPONS[p].res) }; }
    for (const e of arr(q.ev)) { const n = int(arr(e)[0], 0, 1e9); if (n <= f.seq) continue; f.seq = n; try { this.act(g, a, e); } catch (x) { console.warn('Meldung verworfen', x); } } f.ack = f.seq;
  }
  act(g, a, e) {
    const k = e[1]; if (!a.ammo) return;
    if (k === 'b') { const id = SHOP[int(e[2], 0, SHOP.length - 1)]; g.buy(a, id); return; } if (k === 'a') return g.autoBuy(a); if (k === 'd') return void (e[2] === 1 ? g.discardGun(a) : a.bomb && g.discard(a, 'bomb')); if (k === 'v') return void g.sell(a, SHOP[int(e[2], 0, SHOP.length - 1)]);
    if (g.phase !== 'live' || a.hp <= 0 && g.time - a.diedAt > .4) return; // kurz nach dem Tod zählt ein Schuss noch, der schon unterwegs war
    if (k === 't') { const id = int(e[2], 6, 8); if (a.hp > 0 && a.nades.includes(id)) g.toss(a, id, { vx: num(e[3], -500, 500) / 20, vy: num(e[4], -500, 500) / 20, vz: num(e[5], -500, 500) / 20 }); return; }
    if (k !== 's' && k !== 'x') return; showAct(g, a, e); const w = k === 's' ? int(e[2], 1, 5) : 0, H = arr(e[4]); a.shots += w ? 1 : 0; if (w && H.length) a.hits++;
    for (let i = 0; i + 6 < H.length && i < 63; i += 7) {
      const b = g.actors[int(H[i], 0, 9)], h = { part: PARTS[int(H[i + 1], 0, 2)], x: num(H[i + 4], 0, 9000) / 100, y: num(H[i + 5], 0, 3000) / 100, z: num(H[i + 6], 0, 9000) / 100 }; if (b.gone || b.team === a.team) continue; const W0 = WEAPONS[w];
      g.hurt(b, a, w ? W0.dmg * (h.part === 'head' ? W0.head : h.part === 'legs' ? .75 : 1) * W0.fall ** (num(H[i + 2], 0, 900) / 10) : num(H[i + 3], 0, 150), h, w);
    }
  }
  stop() { this.run++; this.game = null; for (const f of this.folk.values()) f.slot = -1; this.publish(); }

  // -- Mitspieler --
  listen(t) {
    const here = this.members(), h = here.filter(p => p.presence.h && p.presence.L).sort((a, b) => a.peer < b.peer ? -1 : 1)[0];
    if (!h) { if (t - this.lastHost > 6) this.drop('Der Gastgeber hat das Spiel verlassen.'); return; } this.lastHost = t;
    if (this.game && t - this.lastNews > 9) return this.drop('Der Gastgeber antwortet nicht mehr.');
    const q = h.presence; if (q !== this.lastQ) {
      this.lastQ = q; this.lastNews = t; const L = q.L; this.cfg = { mode: MODES[int(L.m, 0, 2)], level: LEVEL[int(L.b, 0, 3)] }; this.lobby = arr(L.p).slice(0, MAX).map((r, i) => ({ peer: String(arr(r)[0]), name: clean(r[1]) || 'Gast', team: int(r[2], 0, 1), host: !i }));
      const S = q.S && typeof q.S === 'object' ? q.S : null, slot = S ? arr(S.R).findIndex(r => r && r[0] === 3 && r[1] === this.mePeer) : -1;
      if (this.game && (!S || q.run !== this.run)) { this.game = null; this.run = 0; this.on.lobby(); }
      if (this.game && slot >= 0 && slot !== this.slot) this.game = null; // nach einer Pause auf einem anderen Platz
      if (S && slot >= 0) {
        if (!this.game) { this.run = q.run; this.slot = slot; this.ev = []; this.peerSeen.clear(); this.game = new Guest({ mode: this.cfg.mode, me: slot, roster: Array.from({ length: MAX }, () => ({ gone: true, name: '' })) }, e => this.post(e)); this.game.apply(S, this); this.on.start(this.game); }
        else this.game.apply(S, this);
        const me = arr(arr(S.A)[slot]), a = int(me[19], 0, 1e9); this.ev = this.ev.filter(e => e.q[0] > a); const e = int(me[20], 0, 1e12); if (e && e !== this.echo) { this.echo = e; const r = Math.max(0, Math.round(performance.now()) - e); this.rtt = this.rtt ? Math.round(this.rtt * .9 + r * .1) : r; }
      }
    }
    // Die anderen Mitspieler direkt hören, das spart den Umweg über den Gastgeber
    const g = this.game; if (!g) return;
    for (const p of here) {
      if (p.sameTab || p === h) continue; const a = g.actors.find(x => !x.gone && x.net && x.peer === p.peer), s = p.presence; if (!a || s.run !== this.run) continue; const k = this.peerSeen.get(p.peer) || { seq: -1 }; if (k.last === s && k.sn === a.spawnN) continue;
      k.last = s; k.sn = a.spawnN; this.peerSeen.set(p.peer, k); if (s.sn === a.spawnN) a.net.push(int(s.t, 0, 1e12) / 1000, readState(s.st));
      const E = arr(s.ev), top = Math.max(k.seq, 0, ...E.map(e => int(arr(e)[0], 0, 1e9))); if (k.seq >= 0) for (const e of E) if (int(arr(e)[0], 0, 1e9) > k.seq && (e[1] === 's' || e[1] === 'x') && a.hp > 0) showAct(g, a, e); k.seq = top;
    }
  }
  post(q) { const n = ++this.seq; this.ev.push({ q: [n, ...q], t: now() }); return n; }

  // -- Senden --
  publish() {
    const o = { g: this.code, nm: this.name }, t = now(), ms = Math.round(performance.now());
    if (this.host) {
      Object.assign(o, { h: 1, run: this.run, L: { m: MODES.indexOf(this.cfg.mode), b: LEVEL.indexOf(this.cfg.level), p: this.lobby.map(p => [p.peer, p.name, p.team]) }, S: this.game ? this.snapshot(t, ms) : null });
      const l = JSON.stringify([this.lobby.length, this.cfg.mode, !!this.game]); if (l !== this.sentLobby) { this.sentLobby = l; this.say(this.room, { o: { c: this.code, n: this.name, m: MODES.indexOf(this.cfg.mode), k: Math.max(1, this.lobby.length), r: this.game ? 1 : 0 } }); }
    } else {
      const g = this.game, a = g?.player; this.ev = this.ev.filter(e => t - e.t < 5); const p = a?.ammo?.[a.prim];
      Object.assign(o, { tw: this.want, run: this.run, rt: this.rtt, t: ms, ak: this.seen, sn: a ? a.spawnN : 0, st: a ? packState(a) : null, am: p ? [p.mag, p.res] : null, ev: this.ev.map(e => e.q) });
    }
    this.trim(o); this.say(this.ch, o);
  }
  // Unter der Größengrenze bleiben: zuerst fallen alte Schüsse weg, dann der Rest
  trim(o) {
    const enc = Net.enc ||= new TextEncoder(), size = () => enc.encode(JSON.stringify(o)).length, L = o.S ? o.S.E : o.ev; let n = this.size = size();
    while (n > LIMIT && L?.length) { const i = L.findIndex(e => o.S ? COSMETIC.has(TYPES[e[1]]) : e[1] === 's' || e[1] === 'x'); L.splice(Math.max(0, i), 1); n = size(); }
    if (n > LIMIT && o.S) { o.S.I = []; o.S.N = o.S.N.slice(0, 6); }
  }
  snapshot(t, ms) {
    const g = this.game, by = new Map([...this.folk.values()].map(f => [f.slot, f])), F = [...by.values()].filter(f => f.slot >= 0), done = F.length ? Math.min(...F.map(f => f.seen || 0)) : Infinity;
    this.out = this.out.filter(e => e.n > done && t - e.t < (e.soft ? .7 : 6)); const id = o => o.nid ||= ++this.nid, b = g.bomb;
    return {
      t: ms, P: [PHASES.indexOf(g.phase), Math.max(0, Math.round(g.clock * 10)), g.round, g.atk, g.site || 0, g.winner ?? -1, g.over, g.limit], sc: g.score,
      A: g.actors.map(a => { if (a.gone || !a.ammo) return 0; const f = by.get(a.id); return [...packState(a), a.hp, Math.round(a.armor), (a.helmet ? 1 : 0) | (a.busy ? 2 : 0) | (a.bomb ? 4 : 0), a.prim, a.nades.reduce((n, k) => n | 1 << k, 0), a.money, Math.round(a.prog * 100), a.spawnN, Math.round(a.blind * 10), ...(f ? [f.ack, f.echo || 0] : [])]; }),
      R: g.actors.map(a => a.gone || !a.ammo ? 0 : [a.net ? 3 : a.host ? 2 : 1, a.peer || '', a.name, a.kills, a.deaths, a.assists, a.heads, a.shots, a.hits, ...(a.net ? [a.ping = by.get(a.id)?.rtt || 0] : [])]),
      B: b ? [BOMB.indexOf(b.state), cm(b.x), cm(b.y), cm(b.z), Math.max(0, Math.round((b.t || 0) * 10))] : 0,
      N: g.nades.map(n => [id(n), n.k, cm(n.x), cm(n.y), cm(n.z), Math.round(n.vx * 20), Math.round(n.vy * 20), Math.round(n.vz * 20)]), M: g.smokes.map(s => [id(s), Math.round(s.t * 10), cm(s.x), cm(s.y), cm(s.z)]), I: g.items.slice(-10).map(i => [id(i), i.w, cm(i.x), cm(i.y), cm(i.z)]),
      E: this.out.map(e => [e.n, ...e.q]),
    };
  }
}
