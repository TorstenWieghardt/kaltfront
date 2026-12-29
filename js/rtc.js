// Direkte Verbindung zwischen Browsern (WebRTC über PeerJS), für eine eigene Webseite ohne Konten.
// Stellt dieselben Aufrufe bereit wie der Raum in Claude, damit net.js beides gleich behandelt.
// Aufbau als Stern: Alle hängen am Gastgeber, er reicht die Meldungen der anderen weiter.
const PREFIX = 'kaltfront-';
let lib = null;
const load = () => lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/peerjs.min.js'; s.onload = ok; s.onerror = () => { lib = null; no(new Error('PeerJS fehlt')); }; document.head.append(s); });
const small = o => o && typeof o === 'object' && !Array.isArray(o);

async function open(code, host) {
  await load(); const cfg = window.KF_PEER || {}, id = host ? PREFIX + code : undefined, peer = id ? new window.Peer(id, cfg) : new window.Peer(cfg);
  const mine = {}, others = new Map(), links = new Map(); let me = '', closed = false, seq = 0, timer = 0;
  const pack = (p, n, o) => ({ p, n, o }), send = (c, m) => { if (c.open && (c.dataChannel?.bufferedAmount || 0) < 60000) try { c.send(m); } catch { } };
  const put = (p, n, o) => { const w = others.get(p); if (w && n <= w.n) return false; others.set(p, { n, v: { peer: p, sameTab: false, isMe: false, kind: 'viewer', presence: o } }); return true; };
  const drop = p => { if (!others.delete(p)) return; if (host) for (const c of links.values()) send(c, { p, gone: 1 }); };
  const flush = () => { timer = 0; if (closed) return; const m = pack(me, ++seq, mine); for (const c of links.values()) send(c, m); };
  const wire = c => {
    links.set(c.peer, c);
    c.on('data', m => {
      if (!small(m) || JSON.stringify(m).length > 6000) return;
      if (host) { if (!small(m.o) || !(m.n > 0)) return; delete m.o.h; if (put(c.peer, m.n, m.o)) for (const [p, d] of links) if (p !== c.peer) send(d, pack(c.peer, m.n, m.o)); }
      else if (m.gone) drop(String(m.p)); else if (small(m.o) && m.n > 0 && m.p !== me) put(String(m.p), m.n, m.o);
    });
    const end = () => { if (links.get(c.peer) !== c) return; links.delete(c.peer); if (host) drop(c.peer); else others.clear(); };
    c.on('close', end); c.on('error', end); c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') end(); });
  };
  const fail = (code, message) => Object.assign(new Error(message), { code });
  try {
    await new Promise((ok, no) => {
      const t = setTimeout(() => no(fail('timeout', 'Keine Antwort')), 20000), done = f => x => { clearTimeout(t); f(x); };
      peer.on('error', e => done(no)(fail(e.type, e.message))); // nach dem Verbinden ohne Wirkung
      peer.on('open', i => {
        me = i; if (host) return done(ok)();
        const c = peer.connect(PREFIX + code, { serialization: 'json', reliable: false }); c.on('open', () => { wire(c); done(ok)(); }); c.on('iceStateChanged', s => s === 'failed' && done(no)(fail('blocked', 'Direkte Verbindung nicht möglich')));
      });
      if (host) { peer.on('connection', c => c.on('open', () => { if (links.size >= 9) { c.close(); return; } wire(c); if (seq) send(c, pack(me, ++seq, mine)); for (const [p, w] of others) if (p !== c.peer) send(c, pack(p, w.n, w.v.presence)); })); }
    });
  } catch (e) { peer.destroy(); throw e; }
  addEventListener('pagehide', () => peer.destroy()); // Seite zu: sofort abmelden
  peer.on('disconnected', () => { if (!closed) setTimeout(() => { if (!closed && !peer.destroyed) peer.reconnect(); }, 2000); }); // Vermittlung weg: Spiel läuft weiter, nur Neue kommen erst danach rein
  return {
    presence: async p => { for (const k in p) if (p[k] === null) delete mine[k]; else mine[k] = p[k]; timer ||= setTimeout(flush, 0); },
    peers: () => [...[...others.values()].map(w => w.v), { peer: me, sameTab: true, isMe: true, kind: 'viewer', presence: mine }],
    onPeers: () => () => { },
    leave: async () => { closed = true; clearTimeout(timer); peer.destroy(); },
  };
}
export const direct = () => window.RTCPeerConnection ? { rtc: true, join: open, peers: () => [], presence: async () => { }, onPeers: () => () => { } } : null;
