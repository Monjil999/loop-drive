// Rooms without a server of our own. The first phone to open a room's link becomes its hub; everyone else connects
// straight to it (WebRTC), and the hub passes small updates along. PeerJS's free public service only introduces them.
// Same shape as Claude's room API, so the game treats both alike.
window.LDNET = { join(code) {
  const HUB = 'loopdrive-7q-' + code, id = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, '0')).join('');
  const OPT = { debug: 0, ...(window.LD_PEER || {}) }, P = new Map(), subs = new Set(), links = new Map();   // links: hub's open connections
  let peer = null, up = null, role = '', gen = 0, mine = {}, dirty = null, timer = 0, last = 0, heard = 0, fails = 0;
  const now = () => performance.now(), ready = () => role === 'hub' || !!up;
  const me = () => ({ peer: id, isMe: true, sameTab: true, kind: 'viewer', presence: mine }), peers = () => [...(ready() ? [me()] : []), ...P.values()];
  const fire = (joined, updated, left) => { const list = peers(); for (const f of [...subs]) f({ peers: list, joined, updated, left }); };
  const send = (c, m) => { try { if (c.open) c.send(m); } catch (e) {} };
  const okId = x => typeof x === 'string' && /^[a-f0-9]{12}$/.test(x);
  function take(from, d, full) {     // someone's update
    if (!d || typeof d !== 'object' || Array.isArray(d)) return; const o = P.get(from), pr = full || !o ? {} : { ...o.presence }; for (const k of Object.keys(d).slice(0, 40)) if (d[k] === null) delete pr[k]; else pr[k] = d[k];
    const n = { peer: from, isMe: true, sameTab: false, kind: 'viewer', presence: pr, at: now() }; P.set(from, n); fire(o ? [] : [n], o ? [n] : [], []);
  }
  const drop = from => { const o = P.get(from); if (o) { P.delete(from); fire([], [], [o]); } };
  const flush = () => { timer = 0; if (!dirty || !ready()) return; last = now(); const m = JSON.stringify({ t: 'p', id, d: dirty }); dirty = null; if (role === 'hub') for (const c of links.values()) send(c, m); else send(up, m); };
  const parse = s => { if (typeof s !== 'string' || s.length > 9000) return null; try { return JSON.parse(s); } catch (e) { return null; } };
  function restart(ms) { const g = ++gen; role = ''; up = null; for (const c of links.values()) try { c.close(); } catch (e) {} links.clear(); const p = peer; peer = null; if (p) try { p.destroy(); } catch (e) {} setTimeout(() => { if (g === gen) claim(); }, ms); }
  function claim() {                 // try to be the hub
    const g = ++gen, p = peer = new Peer(HUB, OPT), slow = setTimeout(() => { if (g === gen && !role) restart(500); }, 9000);
    p.on('open', () => { if (g !== gen) return; clearTimeout(slow); role = 'hub'; fails = 0; dirty = { ...mine }; fire([me()], [], []); });
    p.on('connection', c => { if (g !== gen) return; let who = null; c.on('data', s => { const m = parse(s); if (!m) return; c.seen = now(); if (m.t === 'hi' && okId(m.id)) { if (links.size >= 5 && !links.has(m.id)) { c.close(); return; } who = m.id; const old = links.get(who); links.set(who, c); if (old && old !== c) old.close(); send(c, JSON.stringify({ t: 'p', id, full: 1, d: mine })); for (const [k, o] of P) if (k !== who) send(c, JSON.stringify({ t: 'p', id: k, full: 1, d: o.presence })); take(who, m.d, true); pass(who, { t: 'p', id: who, full: 1, d: m.d }); } else if (m.t === 'p' && who) { take(who, m.d); pass(who, { t: 'p', id: who, d: m.d }); } });
      c.on('close', () => { if (who && links.get(who) === c) { links.delete(who); drop(who); pass(who, { t: 'x', id: who }); } }); c.on('error', () => {}); });
    p.on('disconnected', () => { if (g === gen && !p.destroyed) setTimeout(() => { if (g === gen && p.disconnected && !p.destroyed) try { p.reconnect(); } catch (e) {} }, 800); });
    p.on('error', e => { if (g !== gen) return; clearTimeout(slow); if (e.type === 'unavailable-id') { gen++; try { p.destroy(); } catch (x) {} role = ''; follow(); } else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' || e.type === 'socket-closed') { if (!role) restart(Math.min(6000, 700 * ++fails)); } });
  }
  const pass = (from, m) => { const s = JSON.stringify(m); for (const [k, c] of links) if (k !== from) send(c, s); };
  function follow() {                // someone already is: connect to them
    const g = ++gen, p = peer = new Peer(OPT), slow = setTimeout(() => { if (g === gen && !up) restart(300 + Math.random() * 900); }, 9000);
    p.on('open', () => { if (g !== gen) return; const c = p.connect(HUB, { reliable: true, serialization: 'raw' });
      c.on('open', () => { if (g !== gen) return; clearTimeout(slow); up = c; heard = now(); fails = 0; dirty = null; send(c, JSON.stringify({ t: 'hi', id, d: mine })); fire([me()], [], []); });
      c.on('data', s => { if (g !== gen) return; heard = now(); const m = parse(s); if (!m) return; if (m.t === 'p' && okId(m.id)) take(m.id, m.d, m.full); else if (m.t === 'x' && okId(m.id)) drop(m.id); });
      c.on('close', () => { if (g === gen) restart(200 + Math.random() * 500); }); c.on('error', () => {}); });
    p.on('error', e => { if (g === gen && !up) { clearTimeout(slow); restart(500 + Math.random() * 1200); } });
  }
  // keep-alive: phones sleep, pages go to the background and links go quiet without saying so
  setInterval(() => { const t = now(); if (role === 'hub') { for (const [k, c] of links) { send(c, '{"t":"k"}'); if (t - (c.seen || t) > 9000) { links.delete(k); try { c.close(); } catch (e) {} drop(k); pass(k, { t: 'x', id: k }); } } if (peer && peer.disconnected && !peer.destroyed) try { peer.reconnect(); } catch (e) {} } else if (up) { send(up, '{"t":"k"}'); if (t - heard > 7000) restart(100); } else for (const [k, o] of P) if (t - o.at > 12000) drop(k); }, 1500);
  claim();
  return { peers, connected: ready, onPeers(f) { subs.add(f); setTimeout(() => subs.has(f) && f({ peers: peers(), joined: peers(), updated: [], left: [] }), 0); return () => subs.delete(f); },
    presence(p) { mine = { ...mine, ...p }; for (const k in mine) if (mine[k] === null) delete mine[k]; dirty = { ...(dirty || {}), ...p }; if (!timer) timer = setTimeout(flush, Math.max(0, 16 - (now() - last))); return Promise.resolve(); }, _role: () => role || (up ? 'guest' : '-') };
} };
