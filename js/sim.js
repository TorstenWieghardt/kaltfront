// Spielregeln: Bewegung, Waffen, Granaten, Bombe, Geld, Bots, Runden. Ohne DOM und ohne Grafik.
// Spieler und Bots steuern über dieselben Befehle (cmd). Das ist die Grundlage für den Online-Teil.
import { W, D, footHeight, heightAt, ceilAt, headRoom, reachable, rayMap, sees, findPath, siteAt, zoneOf, SITES, SPAWN, ROUTES, HOLD, ROAM } from './map.js';

export const TICK = 1 / 64;
const R = .34, STAND = 1.8, DUCK = 1.3, GRAV = 20, JUMP = 6.7, STEP = .45, TUCK = .5; // TUCK: so weit zieht Ducken im Sprung die Füße hoch (Duckjump)
export const TO_WIN = 7, HALF = 6, ROUND_TIME = 105, FREEZE = 15, BUY_TIME = 30, FUSE = 35, PLANT = 3, DEFUSE = 6, DM_KILLS = 40, FFA_KILLS = 25, MAX_MONEY = 10000;
export const SIDES = ['Terroristen', 'Antiterror'];

// spread/move/air in Radiant, kick in Grad pro Schuss (hoch, seitlich)
const spray = [[.5, 0], [.62, .05], [.75, -.1], [.8, .12], [.8, .2], [.7, .32], [.55, .4], [.4, .42], [.3, .3], [.25, -.2], [.22, -.5], [.2, -.6], [.2, -.55], [.2, -.4], [.2, .1], [.2, .45], [.2, .55], [.2, .4]];
const none = { mag: 0, res: 0, spread: 0, move: 0, air: 0, bloom: 0, kick: [[0, 0]], n: 0, reload: 1, rate: .5, fall: 1 };
export const KNIFE = 0, PISTOL = 1, SMG = 2, RIFLE = 3, SNIPER = 4, SHOTGUN = 5, HE = 6, SMOKE = 7, FLASH = 8, C4 = 9;
export const WEAPONS = [
  { ...none, name: 'Bordmesser', type: 'Messer', dmg: 45, rate: .5, auto: 1, speed: 6.4, slot: 2 },
  { name: 'Spatz', type: 'Pistole', dmg: 30, head: 3.4, rate: .16, mag: 12, res: 48, auto: 0, reload: 1.5, spread: .004, move: .018, air: .07, bloom: .005, fall: .97, speed: 6.1, kick: [[.9, .1], [.9, -.12]], n: 1, slot: 1 },
  { name: 'Wespe', type: 'Maschinenpistole', dmg: 23, head: 3, rate: .075, mag: 30, res: 120, auto: 1, reload: 2, spread: .008, move: .016, air: .05, bloom: .0014, fall: .965, speed: 6, kick: [[.35, 0], [.4, .1], [.42, -.15], [.4, .2], [.35, .25], [.3, -.3], [.25, -.3], [.22, .3]], n: 1, slot: 0, price: 1200, reward: 500 },
  { name: 'Falke', type: 'Sturmgewehr', dmg: 32, head: 3.6, rate: .1, mag: 30, res: 90, auto: 1, reload: 2.2, spread: .0022, move: .05, air: .1, bloom: .0011, fall: .985, speed: 5.6, kick: spray, n: 1, slot: 0, price: 2700 },
  { name: 'Kranich', type: 'Scharfschütze', dmg: 108, head: 2, rate: 1.35, mag: 5, res: 15, auto: 0, reload: 3, spread: .06, move: .12, air: .2, bloom: 0, fall: .998, speed: 5, kick: [[4, .4], [4, -.4]], n: 1, scope: 1, slot: 0, price: 4200, reward: 150 },
  { name: 'Keiler', type: 'Schrotflinte', dmg: 14, head: 1.8, rate: .8, mag: 6, res: 24, auto: 0, reload: 2.6, spread: .05, move: .012, air: .03, bloom: 0, fall: .9, speed: 5.7, kick: [[3.2, .5], [3.2, -.5]], n: 9, slot: 0, price: 1300, reward: 600 },
  { ...none, name: 'Splitter', type: 'Splittergranate', nade: 'he', speed: 6.1, slot: 3, price: 300 },
  { ...none, name: 'Rauch', type: 'Rauchgranate', nade: 'smoke', speed: 6.1, slot: 3, price: 300 },
  { ...none, name: 'Blende', type: 'Blendgranate', nade: 'flash', speed: 6.1, slot: 3, price: 200 },
  { ...none, name: 'Bombe', type: 'Sprengsatz', speed: 6.1, slot: 4 },
];
export const SHOP = [SMG, SHOTGUN, RIFLE, SNIPER, 'armor', 'helmet', HE, SMOKE, FLASH];
export const HELMET = .5; // so viel vom Kopfschaden kommt mit Helm noch an
export const priceOf = id => id === 'armor' ? 650 : id === 'helmet' ? 350 : WEAPONS[id].price;
export const LEVELS = {
  leicht: { react: .8, e0: .17, e1: .05, turn: 4, dmg: .45, head: 0 },
  mittel: { react: .5, e0: .11, e1: .03, turn: 6.5, dmg: .7, head: .12 },
  schwer: { react: .28, e0: .07, e1: .016, turn: 10, dmg: 1, head: .35 },
};
export const BOTNAMES = ['Wolf', 'Luchs', 'Falk', 'Berg', 'Nord', 'Rabe', 'Dorn', 'Viper', 'Zorn', 'Krähe'];
const newCmd = () => ({ f: 0, s: 0, jump: 0, duck: 0, walk: 0, fire: 0, alt: 0, reload: 0, use: 0, slot: -1, pick: -1, yaw: 0, pitch: 0 });
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b), pick = l => l[(Math.random() * l.length) | 0];
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const dirOf = (yaw, pitch) => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
export const HOLE = 1.3, GAP = 2.4; // so lange bleibt Rauch nach Schuss oder Explosion offen
// Abstand eines Punkts von einer Schussbahn
export const offLine = (h, p) => { const x = p.x - h.o.x, y = p.y - h.o.y, z = p.z - h.o.z, k = Math.max(0, Math.min(h.l, x * h.d.x + y * h.d.y + z * h.d.z)); return Math.hypot(x - h.d.x * k, y - h.d.y * k, z - h.d.z * k); };
export const eyeOf = a => ({ x: a.x, y: a.y + a.eye, z: a.z });

export class Game {
  // mode: 'bombe', 'gefecht' (Teams mit Wiedereinstieg) oder 'ffa' (jeder gegen jeden)
  // roster: Plätze fürs Online-Spiel, siehe net.js. guest: Mitspieler, bei dem der Gastgeber die Regeln rechnet.
  constructor({ level = 'mittel', mode = 'bombe', autopilot = false, start = 0, roster = null, me = 0, guest = false } = {}) {
    Object.assign(this, { level, mode, autopilot, events: [], score: [0, 0], round: 0, time: 0, over: -1, atk: start, loss: [0, 0], nades: [], smokes: [], items: [], bomb: null, history: [] });
    this.free = mode !== 'bombe'; this.ffa = mode === 'ffa'; this.limit = this.ffa ? FFA_KILLS : DM_KILLS; this.guest = guest;
    if (this.ffa) this.score = Array(10).fill(0); // je Spieler, team ist dann die Platznummer
    roster ||= Array.from({ length: 10 }, (_, i) => ({ bot: autopilot || i > 0, gone: this.ffa && i > 7, name: !i && !autopilot ? 'Du' : BOTNAMES[i] }));
    this.actors = roster.map((r, i) => ({ id: i, team: this.ffa ? i : i < 5 ? 0 : 1, idx: i % 5, name: r.name, bot: !!r.bot, gone: !!r.gone, off: !!r.gone || guest, net: null, spawnN: 0, cmd: newCmd(), kills: 0, deaths: 0, heads: 0, assists: 0, dealt: {}, rk: 0, ra: 0, shots: 0, hits: 0, money: 800, hp: 0 }));
    this.player = this.actors[me];
    if (guest) { this.phase = 'freeze'; this.clock = 0; this.liveT = 1e9; this.score = this.score.map(() => 0); for (const a of this.actors) { this.strip(a); this.reset(a, 2, 2, 0); a.hp = 0; a.off = true; } }
    else if (this.free) { this.phase = 'live'; this.clock = this.ffa ? 480 : 300; this.round = 1; for (const a of this.actors) { this.strip(a); if (!a.gone) this.spawn(a); } this.emit('round', { n: 1 }); }
    else this.startRound();
  }
  emit(type, d) { const e = { type, ...d }; this.pierce(e); this.events.push(e); this.tap?.(e); }
  // Schüsse reißen für kurze Zeit Kanäle in den Rauch, Splittergranaten ein großes Loch
  pierce(e) {
    if (!this.smokes.length || e.type !== 'shot' && e.type !== 'boom') return; const T = this.time;
    for (const s of this.smokes) {
      if (e.type === 'boom') { if (Math.hypot(e.x - s.x, e.y - s.y, e.z - s.z) < s.r + 2.5) s.gap = { x: e.x, y: e.y + .4, z: e.z, t: T }; continue; }
      s.holes = (s.holes || []).filter(h => T - h.t < HOLE); for (const q of e.ends) { const l = Math.hypot(q.x - e.o.x, q.y - e.o.y, q.z - e.o.z) || 1, d = { x: (q.x - e.o.x) / l, y: (q.y - e.o.y) / l, z: (q.z - e.o.z) / l }, h = { o: e.o, d, l, t: T }; if (offLine(h, s) < s.r) s.holes.push(h); } s.holes = s.holes.slice(-8);
    }
  }
  alive(t) { return this.actors.filter(a => a.team === t && a.hp > 0).length; }
  side(a) { if (this.ffa) return a.id & 1; return a.team === this.atk ? 0 : 1; }
  strip(a) { a.prim = 0; a.nades = []; a.armor = 0; a.helmet = false; }

  spawn(a) {
    let x, z, yaw;
    if (this.free) {
      // Einstieg möglichst weit weg von Gegnern
      const foe = this.actors.filter(b => b.team !== a.team && b.hp > 0);
      const best = ROAM.map(p => ({ p, d: Math.min(60, ...foe.map(b => Math.hypot(b.x - p[0], b.z - p[1]))) + rnd(18) })).sort((u, v) => v.d - u.d)[0].p;
      [x, z] = best; yaw = Math.atan2(x - W / 2, z - D / 2);
      a.prim = a.bot ? pick([SMG, RIFLE, RIFLE, RIFLE, SHOTGUN, SNIPER]) : a.want || RIFLE; a.armor = 100; a.helmet = a.bot ? Math.random() < .5 : !!a.wantHelmet; a.nades = [HE];
    } else { const s = SPAWN[this.side(a)]; [x, z] = s.p[a.idx]; yaw = s.yaw; }
    a.spawnN++; this.reset(a, x, z, yaw);
  }
  reset(a, x, z, yaw) {
    Object.assign(a, {
      off: false, x, z, y: footHeight(x, z, R), vx: 0, vy: 0, vz: 0, px: x, pz: z, hp: 100, ground: true, eye: 1.62, tall: STAND, stepOff: 0, speed: 0, tuck: false,
      yaw, pitch: 0, punchP: 0, punchY: 0, shotN: 0, lastShot: -9, trigger: 1, next: 0, reloading: 0, equip: 0, zoom: 0, foot: 0, seenBy: -9, blind: 0, blindMax: 1,
      bomb: false, prog: 0, busy: false, throwing: 0, w: a.prim || PISTOL, spawnT: this.time,
      ammo: WEAPONS.map(w => ({ mag: w.mag, res: w.res })),
    });
    a.py = a.y; a.cmd.yaw = yaw; a.cmd.pitch = 0; a.cmd.fire = 0; a.cmd.slot = a.cmd.pick = -1;
    a.ai = { leg: 0, scan: rnd(.1), target: null, vis: false, seen: 0, react: .5, last: null, lastT: -9, path: [], goal: null, repath: 0, strafe: 0, strafeT: 0, ey: 0, ep: 0, errT: 0, sty: 0, stp: 0, stuck: 0, sx: x, sz: z, side: 0, wait: rnd(1.2), head: 0, pause: 0, nadeT: rnd(6, 2), holdT: 0 };
  }
  startRound() {
    this.round++;
    if (this.round === HALF + 1) { this.atk = 1 - this.atk; this.loss = [0, 0]; for (const a of this.actors) { a.money = 800; a.hp = 0; } this.emit('swap', {}); }
    this.phase = 'freeze'; this.clock = FREEZE; this.winner = -1; this.nades = []; this.smokes = []; this.items = [];
    this.site = (Math.random() * 2) | 0; this.info = null; this.liveT = 1e9;
    for (const a of this.actors) { a.dealt = {}; a.bought = {}; a.rk = a.ra = 0; if (a.hp <= 0) this.strip(a); }
    for (const a of this.actors) if (!a.gone) this.spawn(a);
    const A = this.actors.filter(a => a.team === this.atk && !a.gone); if (A.length) pick(A).bomb = true; this.bomb = { state: 'carried', x: 0, y: 0, z: 0, t: 0 };
    for (const a of this.actors) {
      if (a.gone) continue;
      if (this.side(a)) { a.ai.post = a.idx < 2 ? 0 : a.idx < 4 ? 1 : 2; if (a.idx === 0) a.ai.post = (Math.random() * 3) | 0; }
      else { const r = ROUTES[this.site]; a.ai.route = a.bomb ? r[0] : r[[0, 0, 1, 1, 2][(a.idx + this.round) % 5]]; }
      if (a.bot) this.autoBuy(a);
    }
    this.emit('round', { n: this.round });
  }

  // ---- Geld und Kauf ----
  buyLeft() { return this.free ? 0 : Math.max(0, Math.ceil(this.phase === 'freeze' ? this.clock + BUY_TIME : this.phase === 'live' ? BUY_TIME - this.time + this.liveT : 0)); }
  canBuy(a) { return this.free || a.hp > 0 && (this.phase === 'freeze' || this.phase === 'live' && this.time - this.liveT < BUY_TIME && Math.abs(a.x - SPAWN[this.side(a)].p[0][0]) < 9); }
  buy(a, id) {
    const free = this.free, p = free ? 0 : priceOf(id), old = a.armor;
    if (!this.canBuy(a) || a.money < p) return false;
    if (id === 'armor') { if (a.armor >= 100) return false; a.armor = 100; }
    else if (id === 'helmet') { if (a.helmet) return false; a.helmet = a.wantHelmet = true; }
    else if (WEAPONS[id].nade) { if (a.nades.includes(id)) return false; a.nades.push(id); a.nades.sort(); }
    else {
      if (a.prim === id) return false;
      if (a.prim && !free) this.drop(a);
      a.prim = id; a.want = id; a.ammo[id] = { mag: WEAPONS[id].mag, res: WEAPONS[id].res };
      if (a.hp > 0) { a.w = id; a.equip = .5; a.reloading = 0; a.zoom = 0; }
    }
    a.money -= p; if (!free) (a.bought ||= {})[id] = { old }; this.emit('buy', { a, id }); return true;
  }
  // Zurückgeben: nur in der Kaufzeit, nur was in dieser Runde gekauft und noch nicht benutzt wurde
  canSell(a, id) { const m = a.ammo?.[id], w = WEAPONS[id]; return !this.free && !!a.bought?.[id] && this.canBuy(a) && (id === 'armor' ? a.armor >= 100 : id === 'helmet' ? a.helmet : w.nade ? a.nades.includes(id) : a.prim === id && m.mag === w.mag && m.res === w.res); }
  sell(a, id) {
    if (!this.canSell(a, id)) return false;
    if (id === 'armor') a.armor = a.bought.armor.old; else if (id === 'helmet') a.helmet = a.wantHelmet = false; else if (WEAPONS[id].nade) a.nades.splice(a.nades.indexOf(id), 1); else a.prim = 0;
    if (a.w === id) { a.w = a.prim || PISTOL; a.equip = .3; a.throwing = 0; } delete a.bought[id]; a.money = Math.min(MAX_MONEY, a.money + priceOf(id)); this.emit('buy', { a, id }); return true;
  }
  autoBuy(a) {
    if (!a.prim) {
      if (a.money >= 4850 && Math.random() < .3) this.buy(a, SNIPER);
      else if (a.money >= 2700) this.buy(a, RIFLE);
      else if (a.money >= 1850) this.buy(a, Math.random() < .65 ? SMG : SHOTGUN);
    }
    if (a.money >= 650 && a.armor < 60) this.buy(a, 'armor');
    if (a.money >= 350 && a.prim && !a.helmet) this.buy(a, 'helmet');
    for (const n of [HE, FLASH, SMOKE]) if (a.money >= 300 + (a.prim ? 0 : 600) && (!a.bot || Math.random() < .6)) this.buy(a, n);
  }
  // Weggeworfenes fliegt in Blickrichtung, bei Toten fällt es einfach zu Boden
  fling(a) { const alive = a.hp > 0, d = dirOf(a.yaw, alive ? a.pitch : 0), v = alive ? 6.5 : 1; return { x: a.x, y: a.y + (alive ? Math.max(.6, a.tall - .5) : .6), z: a.z, vx: d.x * v + (a.vx || 0) * .6, vy: alive ? d.y * v + 2.2 : 1, vz: d.z * v + (a.vz || 0) * .6, by: a, at: this.time }; }
  drop(a) { this.items.push({ w: a.prim, ...this.fling(a), ammo: a.ammo[a.prim], id: Math.random() }); if (this.free && this.items.length > 10) this.items.shift(); if (a.bought) delete a.bought[a.prim]; a.prim = 0; }
  dropBomb(a) { if (!a.bomb) return; a.bomb = false; a.prog = 0; if (a.w === C4) { a.w = a.prim || PISTOL; a.equip = .4; } this.bomb = { state: 'dropped', t: 0, ...this.fling(a), home: { x: a.x, y: a.y, z: a.z } }; this.emit('bombdrop', { a }); }
  // Hauptwaffe wegwerfen. Pistole und Messer behält jeder.
  dropGun(a) { if (!a.prim) return; const w = a.prim; this.drop(a); if (a.w === w) { a.w = PISTOL; a.equip = .45; a.shotN = 0; } a.reloading = 0; a.zoom = 0; this.emit('gundrop', { a, w }); }
  discardGun(a) { if (a.hp > 0 && !a.busy && !a.throwing && this.phase !== 'over') this.dropGun(a); }
  // Taste G wirft, was man in der Hand hält. Mit Pistole, Messer oder Granate in der Hand geht die Bombe weg, falls man sie trägt.
  held(a) { const k = WEAPONS[a.w].slot; return k === 4 ? 'bomb' : k === 0 ? 'gun' : a.bomb ? 'bomb' : ''; }
  discard(a, what = this.held(a)) {
    if (a.hp <= 0 || a.busy || a.throwing || this.phase === 'over') return '';
    if (what === 'bomb' && a.bomb) { this.dropBomb(a); return 'bomb'; }
    if (what === 'gun' && a.prim) { this.dropGun(a); return 'gun'; } return '';
  }

  step() {
    const dt = TICK; this.time += dt; this.clock -= dt;
    if (this.phase === 'freeze' && this.clock <= 0) { this.phase = 'live'; this.clock = ROUND_TIME; this.liveT = this.time; this.emit('go', {}); }
    else if (this.phase === 'live') this.judge(dt);
    else if (this.phase === 'end' && this.clock <= 0) {
      if (Math.max(...this.score) >= TO_WIN) { this.phase = 'over'; this.over = this.lead(); this.emit('over', { team: this.over }); }
      else this.startRound();
    }
    if (this.phase === 'over') return;
    for (const a of this.actors) {
      if (a.gone) continue;
      a.px = a.x; a.py = a.y; a.pz = a.z;
      if (a.hp <= 0) { if (this.free && this.time - a.diedAt > 2.5) { this.spawn(a); this.emit('respawn', { a }); } continue; }
      a.blind = Math.max(0, a.blind - dt);
      if (a.bot) this.think(a, dt);
      if (a.net) a.net.follow(this, a, dt); // Mitspieler im Netz: Haltung und Ort kommen von dessen Gerät
      else { this.weapon(a, dt); this.move(a, dt); }
      this.use(a, dt);
    }
    this.separate(); this.flying(dt);
  }
  // Wer vorn liegt, -1 bei Gleichstand
  lead() { const m = Math.max(...this.score); return this.score.filter(x => x === m).length > 1 ? -1 : this.score.indexOf(m); }
  judge(dt) {
    if (this.free) {
      if (this.clock <= 0 || Math.max(...this.score) >= this.limit) { this.phase = 'over'; this.over = this.lead(); this.emit('over', { team: this.over }); }
      return;
    }
    const b = this.bomb, A = this.atk, V = 1 - A;
    for (const t of [0, 1]) if (!this.actors.some(a => a.team === t && !a.gone)) { this.phase = 'over'; this.over = 1 - t; this.emit('over', { team: 1 - t }); return; }
    if (b.state === 'planted') {
      const p = b.t; b.t -= dt; const gap = b.t > 10 ? 1 : b.t > 5 ? .5 : .25;
      if (Math.floor(p / gap) !== Math.floor(b.t / gap)) this.emit('beep', { x: b.x, y: b.y, z: b.z });
      this.clock = b.t;
      if (b.t <= 0) {
        b.state = 'exploded'; this.emit('explode', { x: b.x, y: b.y + .5, z: b.z });
        for (const a of this.actors) if (a.hp > 0) { const d = dist(a, b); if (d < 16) this.hurt(a, null, 260 * (1 - d / 16), { part: 'body', x: a.x, y: a.y + 1, z: a.z }); }
        return this.endRound(A, 'Bombe explodiert');
      }
      if (!this.alive(V)) return this.endRound(A, 'Antiterroreinheit ausgeschaltet');
    } else {
      if (!this.alive(A)) return this.endRound(V, 'Terroristen ausgeschaltet');
      if (!this.alive(V)) return this.endRound(A, 'Antiterroreinheit ausgeschaltet');
      if (this.clock <= 0) return this.endRound(V, 'Zeit abgelaufen');
    }
  }
  endRound(w, why) {
    if (this.phase !== 'live') return;
    this.phase = 'end'; this.clock = 7; this.winner = w; this.why = why; this.score[w]++; this.history.push(w);
    this.loss[w] = 0; const l = 1 - w, pay = 1500 + 500 * Math.min(3, this.loss[l]++);
    for (const a of this.actors) this.pay(a, a.team === w ? 3200 : pay);
    this.emit('end', { team: w, why });
  }
  pay(a, n) { a.money = Math.min(MAX_MONEY, a.money + n); }

  // ---- E-Taste: legen, entschärfen, Waffe aufheben ----
  use(a, dt) {
    const b = this.bomb, s = this.side(a); a.busy = false;
    if (!this.free && b.state === 'dropped' && !s && dist(a, b) < 1.3 && Math.abs(a.y - b.y) < 1.7 && !(b.by === a && this.time - b.at < 1.5)) { a.bomb = true; b.state = 'carried'; this.emit('bombget', { a }); }
    const near = this.items.find(i => dist(a, i) < 1.2 && Math.abs(a.y - i.y) < 1.4 && !(i.by === a && this.time - i.at < 1.5));
    if (near && (!a.prim || !a.bot && a.cmd.use && !a.used)) {
      if (a.prim) this.drop(a); this.items.splice(this.items.indexOf(near), 1);
      a.prim = near.w; a.ammo[near.w] = near.ammo; a.w = near.w; a.equip = .5; a.reloading = 0; a.zoom = 0; a.used = true; this.emit('pickup', { a, w: near.w, mag: near.ammo.mag, res: near.ammo.res }); return;
    }
    if (this.free) { a.used = !!a.cmd.use; return; }
    if (!a.cmd.use && !(a.w === C4 && a.cmd.fire)) { a.used = false; a.prog = 0; return; }
    if (this.phase !== 'live' || a.used) return;
    if (!s && a.bomb && siteAt(a.x, a.z) >= 0 && a.ground) {
      if (!a.prog) this.emit('planting', { a });
      a.busy = true; a.prog += dt / PLANT;
      if (a.prog >= 1) { a.prog = 0; a.used = true; a.bomb = false; Object.assign(b, { state: 'planted', x: a.x, y: a.y, z: a.z, t: FUSE, site: siteAt(a.x, a.z) }); this.pay(a, 300); this.emit('planted', { a, site: b.site }); for (const q of this.actors) if (q.ai) q.ai.goal = null; }
    } else if (s && b.state === 'planted' && dist(a, b) < 1.5 && Math.abs(a.y - b.y) < 1) {
      if (!a.prog) this.emit('defusing', { a });
      a.busy = true; a.prog += dt / DEFUSE;
      if (a.prog >= 1) { a.prog = 0; b.state = 'defused'; this.pay(a, 300); this.emit('defused', { a }); this.endRound(a.team, 'Bombe entschärft'); }
    } else a.prog = 0;
  }

  // ---- Granaten ----
  toss(a, id, v) {
    const o = eyeOf(a); a.nades.splice(a.nades.indexOf(id), 1);
    this.nades.push({ id: Math.random(), k: id, x: o.x, y: o.y - .1, z: o.z, px: o.x, py: o.y, pz: o.z, ...v, t: id === HE ? 1.7 : id === FLASH ? 1.5 : 1.9, by: a });
    this.emit('throw', { a, id });
  }
  // Ein geworfenes Ding einen Schritt weiter bewegen: prallt an Wänden und Decken ab, bleibt am Boden liegen
  fly(n, dt, r = .06) {
    n.px = n.x; n.py = n.y; n.pz = n.z; n.vy -= 13 * dt; const fast = Math.hypot(n.vx, n.vy, n.vz) > 2, hit = () => this.emit('bounce', { x: n.x, y: n.y, z: n.z });
    for (const k of ['x', 'z']) {
      const q = n[k] + n['v' + k] * dt, h = k === 'x' ? heightAt(q, n.z, n.y) : heightAt(n.x, q, n.y);
      if (h > n.y + .02) { n['v' + k] *= -.45; if (fast) hit(); } else n[k] = q;
    }
    const top = ceilAt(n.x, n.z, n.py - .01) - r, h = heightAt(n.x, n.z, n.py) + r; n.y += n.vy * dt;
    if (n.y > top) { n.y = top; if (n.vy > 0) { n.vy *= -.4; if (fast) hit(); } }
    if (n.y < h) { n.y = h; if (n.vy < -1.2 && fast) hit(); n.vy = Math.abs(n.vy) > 1.2 ? -n.vy * .42 : 0; n.vx *= .72; n.vz *= .72; }
    return n.vy === 0 && Math.hypot(n.vx, n.vz) < .15;
  }
  flying(dt) {
    for (const n of this.nades) { n.t -= dt; this.fly(n, dt); if (n.t <= 0) this.burst(n); }
    for (const i of this.items) if (i.vx != null && this.fly(i, dt, .02)) i.vx = null;
    const b = this.bomb;
    if (b?.state === 'dropped' && b.vx != null && this.fly(b, dt, .02)) { b.vx = null; if (!reachable(b.x, b.z, b.y)) Object.assign(b, b.home); } // unerreichbar gelandet: zurück zum Werfer
    this.nades = this.nades.filter(n => n.t > 0); this.smokes = this.smokes.filter(s => (s.t -= dt) > 0);
  }
  burst(n) {
    const o = { x: n.x, y: n.y + .25, z: n.z };
    if (n.k === SMOKE) { this.smokes.push({ x: n.x, y: n.y + 1.2, z: n.z, r: 3.5, t: 14, id: n.id }); this.emit('smoke', o); return; }
    this.emit(n.k === HE ? 'boom' : 'flash', o);
    for (const a of this.actors) {
      if (a.hp <= 0) continue;
      const c = { x: a.x, y: a.y + a.tall * .6, z: a.z }, e = eyeOf(a), d = Math.hypot(c.x - o.x, c.y - o.y, c.z - o.z);
      if (n.k === HE) { if (d < 7 && (a.team !== n.by.team || a === n.by) && (sees(o, c) || sees(o, e))) this.hurt(a, n.by, 105 * (1 - d / 7) ** 1.1, { part: 'body', ...c }, HE); }
      else if (d < 26 && this.canSee(e, o)) {
        const f = dirOf(a.yaw, a.pitch), cos = ((o.x - e.x) * f.x + (o.y - e.y) * f.y + (o.z - e.z) * f.z) / (d || 1);
        const t = (cos > .5 ? 3.4 : cos > -.1 ? 1.8 : .5) * (1 - d / 32) * (a.team === n.by.team && a !== n.by ? .4 : 1);
        if (t > a.blind) { a.blind = t; a.blindMax = Math.max(t, 1); }
      }
    }
    if (n.k === HE) this.noise(n.by, 0);
  }
  canSee(a, b) {
    for (const s of this.smokes) {
      if (s.t > 13.4) continue;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = dx * dx + dy * dy + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((s.x - a.x) * dx + (s.y - a.y) * dy + (s.z - a.z) * dz) / l));
      if (Math.hypot(a.x + dx * t - s.x, a.y + dy * t - s.y, a.z + dz * t - s.z) < s.r * .85) {
        const T = this.time, P = [-1.6, 0, 1.6].map(k => { const q = Math.max(0, Math.min(1, t + k / Math.sqrt(l))); return { x: a.x + dx * q, y: a.y + dy * q, z: a.z + dz * q }; });
        if (s.gap && T - s.gap.t < GAP * .8 && Math.hypot(P[1].x - s.gap.x, P[1].y - s.gap.y, P[1].z - s.gap.z) < 2.6 || s.holes?.some(h => T - h.t < HOLE * .6 && P.every(p => offLine(h, p) < .3))) continue; return false;
      }
    }
    return sees(a, b);
  }

  // ---- Bewegung: Bodenreibung, Beschleunigung und Luftkontrolle getrennt ----
  move(a, dt) {
    const c = a.cmd, frozen = this.phase === 'freeze' || a.busy;
    a.yaw = c.yaw; a.pitch = c.pitch;
    const wantDuck = c.duck && !frozen || a.tall < 1.75 && headRoom(a.x, a.z, R, a.y + .1) < a.y + STAND; // unter niedrigen Kanten bleibt man geduckt
    this.tuck(a, wantDuck); const eye = wantDuck || a.tuck ? 1.12 : 1.62; a.eye += (eye - a.eye) * Math.min(1, dt * 14); a.tall = a.eye + .18;
    a.stepOff *= Math.exp(-14 * dt);
    let f = frozen ? 0 : c.f, s = frozen ? 0 : c.s; const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
    let max = WEAPONS[a.w].speed; if (a.zoom) max *= .5; if (wantDuck) max *= .4; else if (c.walk) max *= .5;
    const sn = Math.sin(a.yaw), cs = Math.cos(a.yaw);
    let wx = -sn * f + cs * s, wz = -cs * f - sn * s; const wl = Math.hypot(wx, wz); if (wl) { wx /= wl; wz /= wl; }
    const wish = max * Math.min(1, wl);
    if (a.ground) {
      const v = Math.hypot(a.vx, a.vz);
      if (v > 0) { const k = Math.max(0, v - Math.max(v, 2) * 5.6 * dt) / v; a.vx *= k; a.vz *= k; }
      const add = wish - (a.vx * wx + a.vz * wz); if (add > 0) { const q = Math.min(add, 7.5 * Math.max(wish, 3) * dt); a.vx += wx * q; a.vz += wz * q; }
      if (c.jump && !frozen) { a.vy = JUMP; a.ground = false; this.emit('jump', { a }); }
    } else {
      const add = Math.min(wish, .9) - (a.vx * wx + a.vz * wz); if (add > 0) { const q = Math.min(add, 12 * wish * dt); a.vx += wx * q; a.vz += wz * q; }
    }
    this.slide(a, 'x', a.vx * dt); this.slide(a, 'z', a.vz * dt);
    const h = footHeight(a.x, a.z, R, a.y, .6);
    if (a.ground) {
      if (a.y - h > STEP + .01) a.ground = false; else if (h < a.y) { a.stepOff += a.y - h; a.y = h; }
    }
    if (!a.ground) {
      a.vy -= GRAV * dt; a.y += a.vy * dt; const top = headRoom(a.x, a.z, R, a.y + .6) - a.tall; if (a.y > top) { a.y = top; a.vy = Math.min(0, a.vy); }
      if (a.vy <= 0 && a.y <= h) { if (a.vy < -4) { this.emit('land', { a, v: -a.vy }); this.noise(a, 14); } a.y = h; a.vy = 0; a.ground = true; a.tuck = false; }
    }
    const v = Math.hypot(a.vx, a.vz); a.speed = v;
    if (a.ground && v > 3.3) { a.foot += v * dt; if (a.foot > 2.1) { a.foot = 0; this.emit('step', { a }); this.noise(a, 13); } }
  }
  // Duckjump: wer in der Luft duckt, zieht die Füße an und kommt so auf höhere Kisten. Der Blick bleibt dabei ruhig.
  tuck(a, duck) {
    if (a.ground) return;
    if (duck && !a.tuck) { const low = a.eye - 1.12; a.tuck = true; a.y += TUCK; a.py += TUCK; a.eye = 1.12; a.stepOff -= TUCK - low; }
    else if (!duck && a.tuck && a.y - TUCK > footHeight(a.x, a.z, R, a.y - TUCK, STAND)) { a.tuck = false; a.y -= TUCK; a.py -= TUCK; a.eye += TUCK; }
  }
  slide(a, ax, d) {
    if (!d) return;
    const x = a.x + (ax === 'x' ? d : 0), z = a.z + (ax === 'z' ? d : 0), h = footHeight(x, z, R, a.y, a.tall), up = h - a.y;
    if (up > 1e-4) {
      if (up <= STEP && a.ground) { a.stepOff -= up; a.y = h; }
      else { a['v' + ax] = 0; return; }
    }
    a.x = x; a.z = z;
  }
  separate() {
    const L = this.actors.filter(a => a.hp > 0);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d < .7 && d > .001 && Math.abs(a.y - b.y) < 1.5) { const p = (.7 - d) * .25 / d; if (!a.net) { this.slide(a, 'x', -dx * p); this.slide(a, 'z', -dz * p); } if (!b.net) { this.slide(b, 'x', dx * p); this.slide(b, 'z', dz * p); } }
    }
  }
  noise(a, range) {
    a.loud = this.time;
    for (const b of this.actors) if (b.ai && b.team !== a.team && b.hp > 0 && !b.ai.vis && Math.hypot(a.x - b.x, a.z - b.z) < range && (!b.ai.last || this.time - b.ai.lastT > .8)) {
      b.ai.last = { x: a.x + rnd(1.5, -1.5), z: a.z + rnd(1.5, -1.5), y: a.y }; b.ai.lastT = this.time;
    }
  }

  // ---- Waffen ----
  spreadOf(a) {
    const w = WEAPONS[a.w]; let s = w.spread;
    if (w.scope && a.zoom > .8) s = .0004;
    const run = Math.max(0, (a.speed || 0) / w.speed - .3) / .7; s += w.move * Math.min(1, run);
    if (!a.ground) s += w.air; else if (a.cmd.duck) s *= .7;
    return s + w.bloom * Math.min(a.shotN, 10);
  }
  // slot: 0 Hauptwaffe, 1 Pistole, 2 Messer, 3 Granaten (mehrfach drücken wechselt)
  weapon(a, dt) {
    const c = a.cmd, t = this.time, lay = a.bomb && c.use && a.ground && this.phase === 'live' && siteAt(a.x, a.z) >= 0; // beim Legen kommt die Bombe von selbst in die Hand
    if (a.w === C4 && !a.bomb) { a.w = a.prim || PISTOL; a.equip = .45; this.emit('switch', { a }); }
    if (lay && a.w !== C4) { a.prevW = a.w; a.w = C4; a.equip = .3; a.reloading = 0; a.zoom = 0; a.throwing = 0; this.emit('switch', { a }); }
    const has = c.pick >= 0 && (c.pick === PISTOL || c.pick === KNIFE || c.pick === a.prim || a.nades.includes(c.pick) || c.pick === C4 && a.bomb); if (has) c.slot = WEAPONS[c.pick].slot;
    if (c.slot >= 0 && !a.throwing && !lay) {
      let w = [a.prim, PISTOL, KNIFE, 0, a.bomb ? C4 : a.w][c.slot];
      if (c.slot === 3) w = a.nades.length ? a.nades[(a.nades.indexOf(a.w) + 1) % a.nades.length] : a.w;
      if (c.slot === 0 && !a.prim) w = a.w; if (has) w = c.pick;
      if (w !== a.w) { a.prevW = a.w; a.w = w; a.equip = WEAPONS[w].nade || !w ? .3 : .45; a.reloading = 0; a.zoom = 0; a.shotN = 0; this.emit('switch', { a }); }
    }
    c.slot = c.pick = -1;
    if (WEAPONS[a.w].nade || a.w === KNIFE || a.w === C4) return this.hand(a, dt);
    const w = WEAPONS[a.w], m = a.ammo[a.w];
    if (a.equip > 0) a.equip -= dt;
    a.zoom = w.scope && c.alt && !a.reloading && a.equip <= 0 && t - a.lastShot > .35 ? Math.min(1, a.zoom + dt * 7) : 0;
    if (a.reloading > 0) { a.reloading -= dt; if (a.reloading <= 0) { a.reloading = 0; const n = Math.min(w.mag - m.mag, m.res); m.mag += n; m.res -= n; } }
    else if ((c.reload || (!m.mag && t - a.lastShot > .3)) && m.mag < w.mag && m.res > 0 && a.equip <= 0) { a.reloading = w.reload; this.emit('reload', { a }); }
    c.reload = 0;
    if (t - a.lastShot > w.rate + .16) a.shotN = Math.max(0, a.shotN - dt * 22);
    const rec = Math.exp(-dt * (t - a.lastShot > w.rate + .03 ? 9 : 1.2)); a.punchP *= rec; a.punchY *= rec;
    const pull = c.fire && (w.auto || !a.trigger); a.trigger = c.fire;
    if (!pull || this.phase !== 'live' || a.busy || a.reloading || a.equip > 0 || t < a.next) { if (pull && !w.auto && t < a.next && a.next - t < .1) a.trigger = 0; return; }
    if (!m.mag) { a.next = t + .3; this.emit('dry', { a }); return; }
    m.mag--; a.next = t + w.rate; a.shots++;
    const o = eyeOf(a), sp = this.spreadOf(a), ends = []; let hitAny = false;
    for (let i = 0; i < w.n; i++) {
      const r = sp * Math.sqrt(Math.random()), q = Math.random() * 6.283;
      const d = dirOf(a.yaw + a.punchY + Math.cos(q) * r, a.pitch + a.punchP + Math.sin(q) * r);
      const h = this.trace(a, o, d);
      ends.push(h);
      if (h.who) { hitAny = true; this.hurt(h.who, a, w.dmg * (h.part === 'head' ? w.head : h.part === 'legs' ? .75 : 1) * w.fall ** h.t, h); }
    }
    if (hitAny) a.hits++;
    const k = w.kick[Math.min(Math.floor(a.shotN), w.kick.length - 1)], rad = Math.PI / 180, dk = a.cmd.duck ? .75 : 1;
    a.punchP += k[0] * rad * dk; a.punchY += (k[1] + rnd(.08, -.08)) * rad * dk;
    a.shotN++; a.lastShot = t; a.seenBy = t;
    this.emit('shot', { a, w: a.w, o, ends }); this.noise(a, 40);
  }
  hand(a, dt) {
    const c = a.cmd, w = WEAPONS[a.w], t = this.time; if (a.equip > 0) a.equip -= dt; a.zoom = 0; a.reloading = 0; c.reload = 0;
    a.punchP *= Math.exp(-9 * dt); a.punchY *= Math.exp(-9 * dt);
    if (a.w === C4) { a.trigger = c.fire; return; }
    const ok = this.phase === 'live' && !a.busy && a.equip <= 0 && t >= a.next;
    if (w.nade) {
      if (a.throwing) {
        if ((a.throwing -= dt) > 0) return; a.throwing = 0;
        const d = dirOf(a.yaw, a.pitch), v = a.lob ? 7 : 16; this.toss(a, a.w, { vx: d.x * v + a.vx * .6, vy: d.y * v + 2.4, vz: d.z * v + a.vz * .6 });
        a.w = a.prim || PISTOL; a.equip = .5; a.trigger = 1; this.emit('switch', { a });
      } else if (ok && (c.fire || c.alt) && !a.trigger) { a.throwing = .22; a.lob = !c.fire; }
      a.trigger = c.fire || c.alt; return;
    }
    if (!ok || !(c.fire || c.alt)) return;
    a.next = t + (c.fire ? .5 : 1); a.lastShot = t; const h = this.trace(a, eyeOf(a), dirOf(a.yaw, a.pitch)), hit = h.t < 1.9;
    if (hit && h.who) { const b = h.who, f = dirOf(b.yaw, 0), back = (f.x * (b.x - a.x) + f.z * (b.z - a.z)) / (dist(a, b) || 1) > .4; this.hurt(b, a, back ? 150 : c.fire ? 40 : 65, h); }
    this.emit('slash', { a, hit, who: h.who, x: h.x, y: h.y, z: h.z, n: h.n });
  }
  trace(a, o, d) {
    const m = rayMap(o, d, 90); let t = m ? m.t : 90, r = { t, n: m?.n, who: null };
    for (const b of this.actors) {
      if (b.hp <= 0 || b.team === a.team) continue;
      const top = b.y + b.tall, k = b.tall / STAND;
      const h = raySphere(o, d, b.x, top - .15, b.z, .15), body = rayCyl(o, d, b.x, b.z, .29, b.y + .8 * k, top - .3), legs = rayCyl(o, d, b.x, b.z, .22, b.y, b.y + .8 * k);
      for (const [q, part] of [[h, 'head'], [body, 'body'], [legs, 'legs']]) if (q < t) { t = q; r = { t, who: b, part }; }
    }
    r.x = o.x + d.x * t; r.y = o.y + d.y * t; r.z = o.z + d.z * t; return r;
  }
  hurt(b, by, dmg, h, w = by ? by.w : -1) {
    if (b.hp <= 0) return;
    if (!b.bot && by?.bot) dmg *= LEVELS[this.level].dmg;
    if (b.helmet && h.part === 'head') dmg *= HELMET;
    if (b.armor > 0 && h.part === 'body') { const s = Math.min(b.armor, dmg * .35); b.armor = Math.round(b.armor - s); dmg -= s; }
    const lost = Math.min(b.hp, Math.max(1, Math.round(dmg))); b.hp -= lost; if (by && by !== b) { const d = by.dealt[b.id] ||= { hp: 0, n: 0 }; d.hp += lost; d.n++; } const kill = b.hp <= 0; if (kill) b.hp = 0;
    if (!kill) { b.vx *= .7; b.vz *= .7; }
    this.emit('hit', { b, by, part: h.part, kill, lost, w, x: h.x, y: h.y, z: h.z });
    if (by && by !== b && !b.ai.vis) { b.ai.last = { x: by.x, y: by.y, z: by.z }; b.ai.lastT = this.time; }
    if (!kill) return;
    b.deaths++; b.diedAt = this.time; b.zoom = 0; b.prog = 0; b.busy = false; b.throwing = 0; b.fallDir = by ? Math.atan2(b.x - by.x, b.z - by.z) : 0;
    // Assist: mindestens 40 Schaden an einem Gegner, den jemand anderes ausschaltet
    const helpers = this.actors.filter(a => a !== by && a.team !== b.team && a.dealt[b.id]?.hp >= 40); for (const a of helpers) { a.assists++; a.ra++; }
    if (this.free) for (const a of this.actors) delete a.dealt[b.id];
    if (by && by !== b) { by.kills++; by.rk++; if (h.part === 'head') by.heads++; b.killer = by; if (this.free) this.score[by.team]++; else this.pay(by, WEAPONS[w].reward ?? 300); } else b.killer = null;
    if (!this.free) { if (b.bomb) this.dropBomb(b); if (b.prim) this.drop(b); }
    this.emit('kill', { b, by, w, head: h.part === 'head', helpers, left: by ? by.hp : 0 });
  }

  // ---- Bots ----
  // Wohin will der Bot, wenn er niemanden sieht? Liefert Ziel, Blickpunkt und ob er E halten soll.
  objective(a, s) {
    const b = this.bomb, T = this.time;
    if (this.free) { if (!s.roam || at(a, s.roam, 2.2)) { const p = pick(ROAM); s.roam = { x: p[0], z: p[1], y: p[2] }; } return s.roam; }
    const mates = this.actors.filter(q => q.team === a.team && q.hp > 0), closest = p => mates.filter(q => q.bot).sort((u, v) => dist(u, p) - dist(v, p))[0] === a;
    if (this.side(a) === 0) {
      if (b.state === 'dropped' && closest(b)) return { x: b.x, z: b.z, y: b.y };
      if (b.state === 'planted') { const q = a.idx * 1.26 + 2, st = SITES[b.site]; return { x: b.x + Math.cos(q) * 5, z: Math.max(2, Math.min(D - 3, b.z + Math.sin(q) * 5)), look: { x: st.def[0], z: st.def[1] }, r: 2 }; }
      if (a.bomb && siteAt(a.x, a.z) >= 0 && (s.plantX == null || dist(a, { x: s.plantX, z: s.plantZ }) < 1.2)) return { x: a.x, z: a.z, use: 1 };
      const p = s.route?.[s.leg];
      if (p) { if (at(a, { x: p[0], z: p[1], y: p[2] }, 2.4)) { s.leg++; if (s.leg === 2 || a.bomb) s.wait = rnd(a.bomb ? 2 : 3); } return { x: p[0], z: p[1], y: p[2] }; }
      if (s.plantX == null) { const q = SITES[this.site]; s.plantX = q.x + rnd(q.w - 1.2, 1.2); s.plantZ = q.z + rnd(q.d - 1.2, 1.2); }
      return { x: s.plantX, z: s.plantZ, look: { x: SITES[this.site].def[0], z: SITES[this.site].def[1] }, r: a.bomb ? .8 : 1.5 };
    }
    if (b.state === 'planted') { const near = closest(b); return { x: b.x, z: b.z, use: near && dist(a, b) < 1.3, r: near ? .9 : 3.5, look: near ? null : { x: 45, z: a.z } }; }
    // Verteidiger: Posten halten, bei Feindkontakt verlegen
    let post = s.post ?? 2; const I = this.info;
    if (I && T - I.t < 14 && post !== I.site && (post === 2 || a.idx % 2)) post = I.site;
    if (!s.spot || s.spotPost !== post || T > s.holdT) { s.spotPost = post; s.spot = pick(HOLD[post]); s.holdT = T + rnd(24, 11); s.low = Math.random() < .35; }
    const [x, z, lx, lz, y] = s.spot; return { x, z, y, look: { x: lx, z: lz }, r: .7, low: s.low };
  }
  lob(a, id, g) {
    const o = eyeOf(a), dx = g.x - o.x, dz = g.z - o.z, d = Math.hypot(dx, dz) * .86, G = 13;
    for (const th of [.35, .6, .85, 1.05]) {
      const c = Math.cos(th), q = d * Math.tan(th) + 1.5, v = Math.sqrt(G * d * d / (2 * c * c * q)); if (v > 18) continue;
      const vh = v * c, vy = v * Math.sin(th); let free = true, last = o.y;
      for (let k = .5; k < d - 1; k += .5) { const t = k / vh; const u = o.x + dx / Math.hypot(dx, dz) * k, w = o.z + dz / Math.hypot(dx, dz) * k, y = o.y + vy * t - G * t * t / 2; if (heightAt(u, w, y) > y - .1 || ceilAt(u, w, Math.min(last, y)) < Math.max(last, y) + .1) { free = false; break; } last = y; }
      if (free) { this.toss(a, id, { vx: dx / Math.hypot(dx, dz) * vh, vy, vz: dz / Math.hypot(dx, dz) * vh }); a.equip = Math.max(a.equip, .8); return true; }
    }
    return false;
  }
  think(a, dt) {
    const L = LEVELS[this.level], c = a.cmd, T = this.time, s = a.ai;
    c.f = c.s = c.jump = c.duck = c.walk = c.fire = c.alt = c.use = 0;
    if (this.phase === 'freeze') return;
    const eye = eyeOf(a);
    if (a.blind > .4) { s.vis = false; }
    else if ((s.scan -= dt) <= 0) {
      s.scan = .1; let best = null, bd = 1e9; const f = dirOf(a.yaw, 0);
      for (const b of this.actors) {
        if (b.team === a.team || b.hp <= 0) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || .1, cos = (f.x * dx + f.z * dz) / d;
        if (cos < .45 && d > 2.5) continue;
        if (!this.canSee(eye, { x: b.x, y: b.y + b.tall - .15, z: b.z }) && !this.canSee(eye, { x: b.x, y: b.y + 1, z: b.z })) continue;
        const q = d * (b === s.target ? .6 : 1); if (q < bd) { bd = q; best = b; }
      }
      if (best) {
        if (best !== s.target || !s.vis && T - s.lastT > 1) { s.target = best; s.seen = 0; s.react = L.react * rnd(1.25, .8) * (s.holding ? .4 : 1); s.head = Math.random() < L.head; }
        s.vis = true; best.seenBy = T;
        const zone = zoneOf(best.x, best.z); if (this.side(a) && this.mode === 'bombe' && zone >= 0) this.info = { site: zone, t: T };
      } else s.vis = false;
    }
    if (s.target && s.target.hp <= 0) { s.target = null; s.vis = false; s.last = null; }
    let wx = 0, wz = 0, ty = a.yaw, tp = 0;
    if (WEAPONS[a.w].slot > 1 || a.prim && a.w === PISTOL && a.ammo[a.prim].mag + a.ammo[a.prim].res > 0 && !s.vis) c.slot = a.prim ? 0 : 1;
    const m = a.ammo[a.w], w = WEAPONS[a.w];
    if (s.vis && s.target) {
      const b = s.target, d = Math.hypot(b.x - a.x, b.z - a.z) || .1; s.seen += dt; s.last = { x: b.x, y: b.y, z: b.z }; s.lastT = T;
      if ((s.errT -= dt) <= 0) { s.errT = rnd(.35, .15); const e = L.e1 + (L.e0 - L.e1) * Math.exp(-s.seen / .7), q = rnd(6.283), r = e * Math.sqrt(Math.random()); s.ey = Math.cos(q) * r; s.ep = Math.sin(q) * r * .6; }
      s.sty += (s.ey - s.sty) * dt * 8; s.stp += (s.ep - s.stp) * dt * 8;
      const ay = b.y + (s.head ? b.tall - .15 : b.tall * .68);
      ty = Math.atan2(-(b.x - a.x), -(b.z - a.z)) + s.sty - a.punchY * .7; tp = Math.atan2(ay - eye.y, d) + s.stp - a.punchP * .7;
      if (s.seen > s.react * .5 && (s.strafeT -= dt) <= 0) { s.strafeT = rnd(1, .4); s.strafe = pick([-1, 0, 0, 1]); if (!m.mag || a.reloading) s.strafe = Math.random() < .5 ? -1 : 1; }
      const px = (b.z - a.z) / d, pz = -(b.x - a.x) / d; wx = px * s.strafe; wz = pz * s.strafe;
      if (a.w === SHOTGUN && d > 6) { wx += (b.x - a.x) / d; wz += (b.z - a.z) / d; }
      if (w.scope) { c.alt = 1; wx = wz = 0; }
      // Feuerstöße: weit weg kurz, nah lang
      const aimed = Math.abs(wrap(ty - a.yaw)) < .06 + .25 / d && s.seen > s.react;
      const burst = d > 22 ? 3 : d > 12 ? 6 : 14; s.pause -= dt;
      if (aimed && s.pause <= 0 && !a.reloading && (m.mag || a.w === KNIFE)) { c.fire = w.auto || !a.trigger ? 1 : 0; if (w.scope && a.zoom < 1) c.fire = 0; if (a.shotN >= burst) s.pause = rnd(.6, .3); }
      s.path = []; s.goal = null;
    } else {
      s.seen = 0; let g = this.objective(a, s);
      const urgent = this.mode === 'bombe' && (this.bomb.state === 'planted' || a.bomb || g.use);
      const known = s.last && T - s.lastT < (this.side(a) ? 3 : 6);
      if (known && a.nades.length && this.phase === 'live' && (s.nadeT -= dt) < 0) {
        const d = dist(a, s.last); s.nadeT = rnd(7, 3);
        const id = a.nades.find(n => n !== SMOKE); if (id && d > 8 && d < 26) this.lob(a, id, s.last);
      }
      if (this.mode === 'bombe' && !this.side(a) && s.route && s.leg >= s.route.length - 1 && a.nades.includes(SMOKE) && this.bomb.state === 'carried' && Math.random() < .02) this.lob(a, SMOKE, { x: SITES[this.site].def[0] - 6, z: SITES[this.site].def[1] }) || a.nades.splice(a.nades.indexOf(SMOKE), 1);
      if (known && !urgent) { if (at(a, s.last, 1.5)) s.last = null; else g = { x: s.last.x, z: s.last.z, y: s.last.y, look: this.side(a) && dist(s.last, a) > 9 ? s.last : null, r: this.side(a) && this.mode === 'bombe' ? 60 : 1 }; }
      const there = at(a, g, g.r ?? .5); s.holding = there && !!g.look;
      s.repath -= dt; s.wait -= dt;
      if (there) { s.path = []; if (g.look && g.y > 1) tp = -Math.atan2(g.y, Math.max(4, dist(a, g.look))); if (g.look) ty = Math.atan2(-(g.look.x - a.x), -(g.look.z - a.z)) + Math.sin(T * .8 + a.id) * .3; if (g.low) c.duck = 1; }
      else if (s.repath <= 0 && (!s.goal || !s.path.length || !at(g, s.goal, 1.5))) { s.goal = { x: g.x, z: g.z, y: g.y }; s.path = findPath(a.x, a.z, g.x, g.z, a.y, g.y); s.repath = .6; }
      if (g.use) { c.use = 1; s.path = []; if (this.side(a)) { ty = Math.atan2(-(this.bomb.x - a.x), -(this.bomb.z - a.z)); tp = -.9; } else tp = -.7; }
      while (s.path.length && dist(s.path[0], a) < (s.path[0].h ? .25 : .35) && Math.abs(s.path[0].h - a.y) < .5) s.path.shift();
      const p = s.path[0];
      if (p && (s.wait <= 0 || urgent && !a.bomb)) { const d = dist(p, a); wx = (p.x - a.x) / d; wz = (p.z - a.z) / d; ty = Math.atan2(-wx, -wz) + Math.sin(T * 1.3 + a.id * 2) * .3; }
      if (known && s.last && T - s.lastT < 2.5 && !g.use) ty = Math.atan2(-(s.last.x - a.x), -(s.last.z - a.z));
      if (m.mag < w.mag * .5 && T - s.lastT > 1.5) c.reload = 1;
      if ((s.stuck += dt) > .8) { if ((wx || wz) && Math.hypot(a.x - s.sx, a.z - s.sz) < .4) { s.side = .45; s.path = []; s.sdir = rnd(6.283); } s.stuck = 0; s.sx = a.x; s.sz = a.z; }
      if (s.side > 0 && !g.use) { s.side -= dt; wx = Math.cos(s.sdir); wz = Math.sin(s.sdir); }
    }
    if (w.slot < 2 && !m.mag && !m.res) c.slot = a.w === PISTOL ? (a.prim ? 0 : 2) : 1;
    if (s.vis && w.slot === 0 && !m.mag && m.res && s.target && dist(a, s.target) < 12 && a.ammo[PISTOL].mag) c.slot = 1;
    const k = L.turn * dt, dy = wrap(ty - a.yaw); c.yaw = a.yaw + Math.max(-k, Math.min(k, dy * Math.min(1, dt * 14)));
    c.pitch = a.pitch + (tp - a.pitch) * Math.min(1, dt * 12);
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); c.f = -sn * wx - cs * wz; c.s = cs * wx - sn * wz;
  }
}
// Nah genug dran, und zwar im selben Stockwerk?
const at = (a, b, r) => dist(a, b) < r && (a.y == null || b.y == null || Math.abs(a.y - b.y) < 1.7);
function raySphere(o, d, x, y, z, r) {
  const a = o.x - x, b = o.y - y, c = o.z - z, k = a * d.x + b * d.y + c * d.z, q = k * k - (a * a + b * b + c * c - r * r);
  if (q < 0) return Infinity; const t = -k - Math.sqrt(q); return t > 0 ? t : Infinity;
}
function rayCyl(o, d, x, z, r, y0, y1) {
  const a = d.x * d.x + d.z * d.z, ox = o.x - x, oz = o.z - z; if (a < 1e-9) return Infinity;
  const b = ox * d.x + oz * d.z, q = b * b - a * (ox * ox + oz * oz - r * r); if (q < 0) return Infinity;
  const s = Math.sqrt(q); let t0 = (-b - s) / a, t1 = (-b + s) / a;
  if (Math.abs(d.y) > 1e-9) { let u = (y0 - o.y) / d.y, v = (y1 - o.y) / d.y; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); }
  else if (o.y < y0 || o.y > y1) return Infinity;
  return t0 <= t1 && t0 > 0 ? t0 : Infinity;
}
