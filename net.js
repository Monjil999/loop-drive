// Rooms without a server of our own, reached two ways at once so that one blocked road never leaves anyone waiting:
//  1. straight between devices (WebRTC): fastest. The first device in is the hub, PeerJS's free service introduces the rest.
//  2. through a public message relay (MQTT over a secure web socket): works on any internet connection.
// Everyone says hello on both. While somebody can't be reached the direct way, moves go by relay. Every value carries
// a count, so whichever copy is newer wins and doubles do no harm. Only game moves are ever sent.
window.LDNET = { join(code) {
  const HUB = 'loopdrive-7q-' + code, id = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, '0')).join('');
  const OPT = { debug: 0, ...(window.LD_PEER || {}) }, P = new Map(), subs = new Set(), links = new Map();   // links: hub's open connections
  let peer = null, up = null, role = '', gen = 0, mine = {}, timer = 0, last = 0, heard = 0, fails = 0, count = 0, said = false, direct = new Set();
  const now = () => performance.now(), str = JSON.stringify;
  const me = () => ({ peer: id, isMe: true, sameTab: true, kind: 'viewer', presence: mine }), ready = () => role === 'hub' || !!up || relays.some(r => r.on);
  const peers = () => [...(ready() ? [me()] : []), ...P.values()];
  const fire = (joined, updated, left) => { const list = peers(); for (const f of [...subs]) f({ peers: list, joined, updated, left }); };
  const hello = () => { if (!said && ready()) { said = true; fire([me()], [], []); } };
  const okId = x => typeof x === 'string' && /^[a-f0-9]{12}$/.test(x), parse = s => { if (typeof s !== 'string' || s.length > 12000) return null; try { return JSON.parse(s); } catch (e) { return null; } };
  // someone's update, by whichever road. n: the sender's count when it was sent; full: this is everything they have
  function take(from, m) {
    const d = m.d, n = +m.n || 0; if (from === id || !d || typeof d !== 'object' || Array.isArray(d)) return; const o = P.get(from), at = o ? o.at_ : {}, pr = o ? { ...o.presence } : {}; let ch = !o;
    if (o) { o.at = now(); if (n < o.top - 400) return; } for (const k of Object.keys(d).slice(0, 40)) if (!(at[k] >= n)) { at[k] = n; ch = true; if (d[k] === null) delete pr[k]; else pr[k] = d[k]; }
    if (m.full) for (const k of Object.keys(pr)) if (!(k in d) && at[k] < n) { delete pr[k]; at[k] = n; ch = true; }
    if (!ch) return; const e = { peer: from, isMe: true, sameTab: false, kind: 'viewer', presence: pr, at: now(), at_: at, top: Math.max(n, o ? o.top : 0) }; P.set(from, e); fire(o ? [] : [e], o ? [e] : [], []);
  }
  const drop = from => { direct.delete(from); const o = P.get(from); if (o) { P.delete(from); fire([], [], [o]); } };
  const send = (c, m) => { try { if (c.open) c.send(m); } catch (e) {} };
  const wide = m => { const s = typeof m === 'string' ? m : str(m); if (role === 'hub') for (const c of links.values()) send(c, s); else if (up) send(up, s); };
  // two roads, each with its own list of what it still has to carry
  const dirty = { d: null, r: null }; let rT = 0, rLast = 0;
  const pack = q => { const d = {}; for (const k in q) d[k] = k in mine ? mine[k] : null; return { t: 'p', id, n: count, d }; };
  const flush = () => { timer = 0; if (!dirty.d || !(role === 'hub' || up)) return; last = now(); wide(pack(dirty.d)); dirty.d = null; };
  const far = () => { for (const k of P.keys()) if (!direct.has(k)) return true; return false; };       // someone only the relay can reach
  const flushR = () => { rT = 0; if (!dirty.r || !far()) return; rLast = now(); const s = str(pack(dirty.r)); dirty.r = null; best().forEach(r => r.pub(s)); };
  const whole = () => str({ t: 'p', id, n: count, full: 1, d: mine });

  /* ----- the relay: just enough MQTT 3.1.1 ----- */
  const U8 = new TextEncoder(), TX = new TextDecoder(), topic = 'loopdrive/7q/' + code;
  const lenBytes = n => { const o = []; do { let b = n % 128; n = n >> 7; o.push(n ? b | 128 : b); } while (n); return o; }, S16 = s => { const b = U8.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const pkt = (h, body) => new Uint8Array([h, ...lenBytes(body.length), ...body]);
  function relay(url) {
    const r = { on: false, heard: new Map(), rtt: 0, ask: 0, pub(s) { if (r.on && ws.readyState === 1 && ws.bufferedAmount < 60000) { const t = r.head || (r.head = S16(topic + '/' + id)), b = U8.encode(s), l = lenBytes(t.length + b.length), o = new Uint8Array(1 + l.length + t.length + b.length); o[0] = 0x30; o.set(l, 1); o.set(t, 1 + l.length); o.set(b, 1 + l.length + t.length); ws.send(o); } } };
    let ws = null, buf = new Uint8Array(0), wait = 800, ping = 0, alive = 0;
    const open = () => {
      try { ws = new WebSocket(url, 'mqtt'); } catch (e) { return; } const w = ws; w.binaryType = 'arraybuffer'; buf = new Uint8Array(0); alive = now();
      w.onopen = () => w.send(pkt(0x10, [...S16('MQTT'), 4, 2, 0, 30, ...S16('ld' + id + Math.random().toString(36).slice(2, 6))]));
      w.onmessage = e => { alive = now(); const a = new Uint8Array(e.data); if (buf.length) { const j = new Uint8Array(buf.length + a.length); j.set(buf); j.set(a, buf.length); buf = j; } else buf = a;
        for (;;) { let i = 1, n = 0, m = 1, b; if (buf.length < 2) return; do { if (i >= buf.length) return; b = buf[i++]; n += (b & 127) * m; m *= 128; } while (b & 128); if (buf.length < i + n) return; const h = buf[0] >> 4, body = buf.subarray(i, i + n); buf = buf.slice(i + n);
          if (h === 2) { if (body[1]) { w.close(); return; } w.send(pkt(0x82, [0, 1, ...S16(topic + '/+'), 0])); } else if (h === 9) { r.on = true; wait = 800; r.pub(whole()); hello(); }
          else if (h === 3) { const tl = body[0] << 8 | body[1], from = TX.decode(body.subarray(2, 2 + tl)).split('/').pop(); if (from === id) { if (r.ask) { const t = now() - r.ask; r.ask = 0; r.rtt = r.rtt ? r.rtt * .7 + t * .3 : t; } continue; } if (!okId(from)) continue; const o = parse(TX.decode(body.subarray(2 + tl))); if (!o) continue; if (o.t === 'b') { drop(from); continue; } if (o.t === 'f') { r.heard.set(from, now()); if (o.id === from) gotFast(o, ''); continue; } if (o.t !== 'p') continue; const fresh = !P.has(from); r.heard.set(from, now()); take(from, o); if (fresh) r.pub(whole()); } } };
      w.onclose = w.onerror = () => { if (ws !== w) return; ws = null; r.on = false; setTimeout(open, wait); wait = Math.min(15000, wait * 1.8); };
    };
    r.beat = () => { if (!ws) return; if (now() - alive > 45000 || (!r.on && now() - alive > 12000)) { const w = ws; w.onclose(); try { w.close(); } catch (e) {} return; } if (r.on && now() - ping > 12000) { ping = now(); ws.send(new Uint8Array([0xc0, 0])); } }; open(); return r;
  }
  const relays = (window.LD_RELAY || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt']).map(relay);
  // quick moves use one relay when everybody far away is on it; otherwise all of them
  const best = () => { const need = [...P.keys()].filter(k => !direct.has(k)), t = now(), one = relays.filter(r => r.on && need.every(k => t - (r.heard.get(k) || -1e9) < 5000)).sort((a, b) => (a.rtt || 999) - (b.rtt || 999))[0]; return one ? [one] : relays.filter(r => r.on); };

  /* ----- the fast lane: paddle readings. A lost one is never waited for, the next is already better ----- */
  const quick = new Map(), fastSubs = new Set(); let fT = 0;
  const lane = (c, k) => { try { const pc = c.peerConnection, ch = pc.createDataChannel('fast', { negotiated: true, id: 901, ordered: false, maxRetransmits: 0 }); quick.set(k, ch); ch.onmessage = e => gotFast(e.data, k); ch.onclose = () => { if (quick.get(k) === ch) quick.delete(k); }; } catch (e) {} };
  const viaFast = (k, c, s) => { const ch = quick.get(k); if (ch && ch.readyState === 'open') { if (ch.bufferedAmount < 4000) try { ch.send(s); } catch (e) {} } else send(c, s); };
  function gotFast(s, k) { const m = typeof s === 'string' ? parse(s) : s; if (!m || m.t !== 'f' || !okId(m.id) || m.id === id) return; const o = P.get(m.id); if (o) o.at = now(); if (role === 'hub' && k) for (const [j, c] of links) if (j !== m.id) viaFast(j, c, typeof s === 'string' ? s : str(s)); for (const f of [...fastSubs]) f(m.id, m.d); }
  function fast(d) { const s = str({ t: 'f', id, d }); if (role === 'hub') for (const [k, c] of links) viaFast(k, c, s); else if (up) viaFast('up', up, s); if (far() && now() - fT > 24) { fT = now(); best().forEach(r => r.pub(s)); } }

  /* ----- straight between devices ----- */
  function restart(ms) { const g = ++gen; role = ''; up = null; direct = new Set(); for (const c of links.values()) try { c.close(); } catch (e) {} links.clear(); const p = peer; peer = null; if (p) try { p.destroy(); } catch (e) {} fails++; setTimeout(() => { if (g === gen) claim(); }, fails > 5 ? Math.max(ms, 12000) : ms); }
  const later = (c, g, f) => c.on('close', () => { if (g === gen) f(); });
  function claim() {                 // try to be the hub
    if (!window.Peer) return; const g = ++gen, p = peer = new Peer(HUB, OPT), slow = setTimeout(() => { if (g === gen && !role) restart(500); }, 9000);
    p.on('open', () => { if (g !== gen) return; clearTimeout(slow); role = 'hub'; fails = 0; hello(); });
    p.on('connection', c => { if (g !== gen) return; let who = null; c.on('data', s => { const m = parse(s); if (!m) return; c.seen = now(); if (who && P.has(who)) P.get(who).at = now();
        if (m.t === 'hi' && okId(m.id)) { if (links.size >= 6 && !links.has(m.id)) { c.close(); return; } who = m.id; const old = links.get(who); links.set(who, c); if (old && old !== c) old.close(); direct.add(who); lane(c, who); send(c, whole()); for (const [k, o] of P) if (k !== who && links.has(k)) send(c, str({ t: 'p', id: k, n: o.top, full: 1, d: o.presence })); take(who, { ...m, full: 1 }); pass(who, { t: 'p', id: who, n: m.n, full: 1, d: m.d }); roll(); }
        else if (m.t === 'f' && who) gotFast(m, who); else if (m.t === 'p' && who) { take(who, m); pass(who, { t: 'p', id: who, n: m.n, d: m.d }); } else if (m.t === 'b' && who) { pass(who, { t: 'b', id: who }); drop(who); } });
      later(c, g, () => { if (who && links.get(who) === c) { links.delete(who); direct.delete(who); roll(); } }); c.on('error', () => {}); });
    p.on('disconnected', () => { if (g === gen && !p.destroyed) setTimeout(() => { if (g === gen && p.disconnected && !p.destroyed) try { p.reconnect(); } catch (e) {} }, 800); });
    p.on('error', e => { if (g !== gen) return; clearTimeout(slow); if (e.type === 'unavailable-id') { gen++; try { p.destroy(); } catch (x) {} role = ''; follow(); } else if (e.type !== 'peer-unavailable' && e.type !== 'webrtc') { if (!role) restart(700 * Math.min(8, fails + 1)); } });
  }
  const pass = (from, m) => { const s = str(m); for (const [k, c] of links) if (k !== from) send(c, s); }, roll = () => { const s = str({ t: 'k', l: [...links.keys()], h: id }); for (const c of links.values()) send(c, s); };
  function follow() {                // someone already is: connect to them
    const g = ++gen, p = peer = new Peer(OPT), slow = setTimeout(() => { if (g === gen && !up) restart(300 + Math.random() * 900); }, 9000);
    p.on('open', () => { if (g !== gen) return; const c = p.connect(HUB, { reliable: true, serialization: 'raw' });
      c.on('open', () => { if (g !== gen) return; clearTimeout(slow); up = c; heard = now(); fails = 0; lane(c, 'up'); send(c, str({ t: 'hi', id, n: count, d: mine })); dirty.d = null; hello(); });
      c.on('data', s => { if (g !== gen) return; heard = now(); const m = parse(s); if (!m) return; if (m.t === 'f') gotFast(m, ''); else if (m.t === 'p' && okId(m.id)) take(m.id, m); else if (m.t === 'b' && okId(m.id)) drop(m.id); else if (m.t === 'k' && Array.isArray(m.l)) { direct = new Set([m.h, ...m.l].filter(k => okId(k) && k !== id)); for (const k of direct) if (P.has(k)) P.get(k).at = now(); } });
      later(c, g, () => restart(200 + Math.random() * 500)); c.on('error', () => {}); });
    p.on('error', () => { if (g === gen && !up) { clearTimeout(slow); restart(500 + Math.random() * 1200); } });
  }
  // keep-alive on both roads; someone counts as gone only when both have been quiet
  let beat = 0; setInterval(() => { const t = now(); if (role === 'hub') { for (const [k, c] of links) if (t - (c.seen || t) > 8000) { links.delete(k); direct.delete(k); try { c.close(); } catch (e) {} } roll(); if (peer && peer.disconnected && !peer.destroyed) try { peer.reconnect(); } catch (e) {} } else if (up) { send(up, '{"t":"k"}'); if (t - heard > 7000) restart(100); }
    for (const r of relays) { r.beat(); if (r.on && (far() || !P.size || beat % 2 === 0)) { r.ask = now(); r.pub(whole()); } } beat++; for (const [k, o] of P) if (t - o.at > 9000) drop(k); }, 1500);
  const bye = () => { const s = str({ t: 'b', id }); wide(s); for (const r of relays) r.pub(s); }; addEventListener('pagehide', bye);
  claim();
  return { peers, connected: ready, onPeers(f) { subs.add(f); setTimeout(() => subs.has(f) && f({ peers: peers(), joined: peers(), updated: [], left: [] }), 0); return () => subs.delete(f); },
    presence(p) { count++; mine = { ...mine, ...p }; for (const k in mine) if (mine[k] === null) delete mine[k]; dirty.d = { ...(dirty.d || {}), ...p }; dirty.r = { ...(dirty.r || {}), ...p }; if (!timer) timer = setTimeout(flush, Math.max(0, 16 - (now() - last))); if (!rT) rT = setTimeout(flushR, Math.max(0, 30 - (now() - rLast))); return Promise.resolve(); },
    fast, onFast(f) { fastSubs.add(f); return () => fastSubs.delete(f); }, isDirect: k => direct.has(k),
    _role: () => role || (up ? 'guest' : '-'), _road: () => ({ role: role || (up ? 'guest' : '-'), direct: [...direct].length, relays: relays.map(r => r.on), others: P.size, far: far() }) };
} };
