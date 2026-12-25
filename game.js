// Input, rules, opponent and match flow.
{
  const { T, V, add, mul, len, clamp, lerp } = P, S = Scene3D, TH = THREE, $ = id => document.getElementById(id), rnd = (a, b) => a + Math.random() * (b - a), gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.2;
  const LINK = 'https://claude.ai/artifact/MCVn8xZtKLetRT81L4aSFk';
  const LV = {
    easy: { ts: .8, strict: 0, roll: 6, foe: 2.3, err: .16, pace: 5.2, reach: .5, foot: 4.8, spin: 100, mag: .75 },
    club: { ts: .9, strict: .75, roll: 1, foe: 3, err: .11, pace: 7, reach: .34, foot: 4, spin: 190, mag: .5 },
    pro: { ts: 1, strict: 1, roll: 0, foe: 4.3, err: .075, pace: 9.2, reach: .26, foot: 3.6, spin: 290, mag: .28 }
  };
  // How much the game helps you. track: how far the paddle is taken to the ball. mag: the same for a finger.
  // None is the bare truth: the paddle is where your hand is, and the ball leaves it the way the blade sends it.
  const AS = { full: { track: 1 }, semi: { track: .4 }, none: { track: 0 } }; let assist = 'full'; try { assist = localStorage.ld_assist || 'full'; } catch (e) {} if (!AS[assist]) assist = 'full'; const bare = () => assist === 'none';
  let level = 'easy', best = 0; try { level = localStorage.ld_level || 'easy'; best = +localStorage.ld_best || 0; } catch (e) {} if (!LV[level]) level = 'easy';
  // Points to win. In a room everyone sees the same number: the latest change wins
  let pts = [5, 0]; try { pts[0] = clamp(Math.round(+localStorage.ld_pts) || 5, 1, 21); } catch (e) {}
  const okPts = p => num(p, 2) && p[0] >= 1 && p[0] <= 21 && p[0] % 1 === 0;
  function drawPts() { for (const d of document.querySelectorAll('.pts')) { d.querySelector('output').textContent = pts[0]; d.querySelector('input').value = pts[0]; } }
  function setPts(n) { pts = [clamp(Math.round(n), 1, 21), Math.max(Date.now(), pts[1] + 1)]; try { localStorage.ld_pts = pts[0]; } catch (e) {} drawPts(); if (room) sharePts(); }
  const sharePts = () => { try { const q = room.presence({ pts }); if (q && q.catch) q.catch(() => {}); } catch (e) {} };
  function syncPts() { if (!room) return; let ch = false; for (const p of room.peers()) { const q = !p.sameTab && p.presence && p.presence.pts; if (okPts(q) && q[1] > pts[1] && q[1] < Date.now() + 864e5) { pts = q.slice(); ch = true; } } if (ch) { drawPts(); sharePts(); } }
  const save = () => { try { localStorage.ld_level = level; localStorage.ld_assist = assist; localStorage.ld_best = best; } catch (e) {} };

  const G = window.LD = { mode: 'menu', control: 'touch', score: [0, 0], server: 0, first: 0, t: 0, ball: { p: V(0, .95, 1.6), v: V(), w: V(), show: false } };
  const st = { pad: V(.1, .95, 1.8), padQ: new TH.Quaternion(), ball: G.ball, menu: true, ts: 1, shake: 0, body: 0, kick: 0, hitP: V(), hitK: 0, near: true };
  G.st = st;

  /* ---------- sound ---------- */
  let ac, noise, crowdG;
  function audio() { if (ac) { ac.resume(); return; } try { ac = new (window.AudioContext || webkitAudioContext)(); } catch (e) { return; } sound(); }
  let mute = false; G.ac = () => ac;
  function sound() {
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = .5; crowdG = ac.createGain(); crowdG.gain.value = .012; s.connect(f).connect(crowdG).connect(ac.destination); s.start(); }
  function tock(freq, vol, dur, nz = .3, x = 0) { if (!ac || mute) return; const t = ac.currentTime, out = ac.createGain(), pan = ac.createStereoPanner ? ac.createStereoPanner() : null; if (pan) { pan.pan.value = clamp(x, -.8, .8); out.connect(pan).connect(ac.destination); } else out.connect(ac.destination); out.gain.setValueAtTime(vol, t); out.gain.exponentialRampToValueAtTime(.0004, t + dur);
    for (const [m, a] of [[1, .6], [2.37, .25]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(freq * m * 1.12, t); o.frequency.exponentialRampToValueAtTime(freq * m, t + .012); g.gain.value = a; o.connect(g).connect(out); o.start(t); o.stop(t + dur); }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq * 2.2; g.gain.setValueAtTime(nz, t); g.gain.exponentialRampToValueAtTime(.001, t + .018); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + .03); }
  function cheer(a) { S.cheer = Math.max(S.cheer, a); if (!ac || mute) return; const t = ac.currentTime; crowdG.gain.cancelScheduledValues(t); crowdG.gain.setTargetAtTime(.012 + .13 * a, t, .12); crowdG.gain.setTargetAtTime(.012, t + .7 + a, .6); }
  const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

  /* ---------- the phone as a paddle ---------- */
  // hand.q: how the phone is turned from its calibrated pose; hand.v: how fast the blade is moving (world axes)
  const hand = { q: new TH.Quaternion(), v: V(), off: V(), log: [], nq: new TH.Quaternion(), base: new TH.Quaternion() };
  const NET = { q: new TH.Quaternion(), base: new TH.Quaternion(), pos: V(), v: V(), t: 0, peak: null, kn: 0, buzz: 0 };
  const M = { seen: 0, acc: 0, raw: null, yaw: 0, N: new TH.Quaternion(), prev: null, pt: 0, lin: V(), rot: V(), pos: V(), st: 0, sign: 1, sv: 0 };
  const EX = new TH.Quaternion().setFromAxisAngle(new TH.Vector3(1, 0, 0), -Math.PI / 2), YA = new TH.Vector3(0, 1, 0), eu = new TH.Euler(), v3 = v => new TH.Vector3(v.x, v.y, v.z);
  function heading(q) { let d = new TH.Vector3(0, 0, -1).applyQuaternion(q); if (Math.hypot(d.x, d.z) < .45) { const u = new TH.Vector3(0, 1, 0).applyQuaternion(q); d = d.y < 0 ? u : u.negate(); } return Math.atan2(d.x, -d.z); }
  function calibrate() { if (!M.raw) return; M.yaw = heading(M.raw); const wq = world(M.raw), long = new TH.Vector3(0, 1, 0).applyQuaternion(wq); hand.base.setFromAxisAngle(new TH.Vector3(0, 0, 1), Math.abs(long.y) > .62 || Math.abs(long.x) < .5 ? 0 : 1.35); M.N.copy(wq).invert(); M.lin = V(); M.pos = V(); hand.off = V(); }
  const world = q => new TH.Quaternion().setFromAxisAngle(YA, M.yaw).multiply(q);
  function onOri(e) {
    if (e.beta == null || e.gamma == null) return; M.seen++;
    const D = Math.PI / 180; eu.set(e.beta * D, e.gamma * D, (e.alpha || 0) * D, 'ZXY'); const q = new TH.Quaternion().setFromEuler(eu).premultiply(EX), now = performance.now();
    if (M.prev) { const dt = clamp((now - M.pt) / 1000, .006, .08), d = q.clone().multiply(M.prev.clone().invert()); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const s = Math.hypot(d.x, d.y, d.z), a = 2 * Math.atan2(s, d.w) / dt / (s || 1), o = new TH.Vector3(d.x * a, d.y * a, d.z * a).applyAxisAngle(YA, M.yaw); M.rot = lerp(M.rot, V(o.x, o.y, o.z), .55); }
    M.prev = q.clone(); M.pt = now; M.raw = q; hand.q.copy(world(q)).multiply(M.N); if (G.asPad && G.sendNow) G.sendNow();
  }
  function onAcc(e) {
    if (!M.raw) return; const dt = clamp(e.interval > 1 ? e.interval / 1000 : e.interval || .016, .004, .05), wq = world(M.raw), g = e.accelerationIncludingGravity, a0 = e.acceleration;
    const up = new TH.Vector3(0, 1, 0).applyQuaternion(wq.clone().invert());
    if (g && g.x != null) { M.sv = M.sv * .97 + (g.x * up.x + g.y * up.y + g.z * up.z) * .03; if (Math.abs(M.sv) > 2) M.sign = Math.sign(M.sv); }   // iPhones report the opposite sign
    let a; if (a0 && a0.x != null) a = new TH.Vector3(a0.x, a0.y, a0.z).multiplyScalar(M.sign); else if (g && g.x != null) a = new TH.Vector3(g.x, g.y, g.z).multiplyScalar(M.sign).addScaledVector(up, -9.81); else return;
    M.acc++; a.applyQuaternion(wq);
    // Speed is added up from acceleration. While the hand moves almost nothing is thrown away; the moment it is
    // still (no acceleration, no turning) speed snaps to zero, so errors never pile up. Position is added up the same way.
    M.st = a.length() < 1.1 && len(M.rot) < .8 ? M.st + dt : 0; const k = Math.exp(-dt / (M.st > .06 ? .035 : 1.6)), hold = Math.exp(-dt / (M.st > .06 ? 2.5 : 1.8)), o = M.lin;
    M.lin = V((o.x + a.x * dt) * k, (o.y + a.y * dt) * k, (o.z + a.z * dt) * k); const m = M.pos;
    M.pos = V(clamp((m.x + (o.x + M.lin.x) / 2 * dt) * hold, -.6, .6), clamp((m.y + (o.y + M.lin.y) / 2 * dt) * hold, -.45, .5), clamp((m.z + (o.z + M.lin.z) / 2 * dt) * hold, -.6, .4));
  }
  let listening = false; function listen() { if (listening) return; listening = true; addEventListener('deviceorientation', onOri); addEventListener('devicemotion', onAcc); }

  // Finger or mouse. The paddle sits just above the finger, on a tilted plane over your end of the table:
  // sideways is sideways, up the screen is up and forward. The finger's real speed is the swing speed.
  const F = { on: false, dip: 0, bend: 0, low: 0, x: 0, y: 0, t: 0, at: null, prev: null, v: V() }, WR = { x: 0, y: 0, tx: 0, ty: 0, id: null };
  const cv = $('c'), DIR = new TH.Vector3(0, .5, -.866), ORG = new TH.Vector3(0, .95, 1.74), PN = new TH.Vector3(0, .866, .5), ray = new TH.Raycaster();
  function onPlane(x, y) {
    ray.setFromCamera(new TH.Vector2(x / S.W() * 2 - 1, 1 - (y - S.H() * (F.mouse ? 0 : .085)) / S.H() * 2), S.camera); const o = ray.ray.origin, d = ray.ray.direction, k = ORG.clone().sub(o).dot(PN) / d.dot(PN), p = o.clone().addScaledVector(d, k > 0 ? k : 3).sub(ORG);
    return { u: p.x, w: p.dot(DIR) };
  }
  function fmove(e, start) {
    if (G.control !== 'touch' || (G.mode !== 'play' && G.mode !== 'pad')) return; const now = performance.now(), q = S.rot ? onPlane(e.clientY, innerWidth - e.clientX) : onPlane(e.clientX, e.clientY); F.mouse = e.pointerType === 'mouse';
    if (!start && F.at) { const dt = (now - F.t) / 1000; if (dt < .004) return; if (dt < .15) { const k = 1 - Math.exp(-dt / .022); F.v.x += ((q.u - F.at.u) / dt - F.v.x) * k; F.v.y += ((q.w - F.at.w) / dt - F.v.y) * k;
        const vx = q.u - F.at.u, vy = q.w - F.at.w; F.low = vy < 0 ? Math.min(.3, F.low - vy) : F.low * Math.exp(-dt / .5); F.dip = clamp((F.low - .06) / .14, 0, 1);
        const l = Math.hypot(vx, vy), h = F.h || (F.h = { x: 0, y: 0 }), hl = Math.hypot(h.x, h.y); if (l / dt > 1.2 && hl > .2) F.bend = clamp(F.bend + (vx * h.y - vy * h.x) / (l * hl) * .55, -1, 1); F.bend *= Math.exp(-dt / .3); const m = 1 - Math.exp(-dt / .03); h.x += (vx / dt - h.x) * m; h.y += (vy / dt - h.y) * m; } }
    F.at = q; F.t = now; F.on = true;
  }
  cv.addEventListener('pointerdown', e => { F.pid = e.pointerId; F.v = V(); F.h = null; F.bend = 0; F.low = 0; fmove(e, true); try { cv.setPointerCapture(e.pointerId); } catch (x) {} if (G.mode === 'play') toss(); else if (G.mode === 'pad') tapN++; });
  cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.pointerId === F.pid) { for (const q of (e.getCoalescedEvents && e.getCoalescedEvents().slice(-1)) || []) { fmove(q); return; } fmove(e); } });
  const up = e => { if (e.pointerId === F.pid && e.pointerType !== 'mouse') { F.on = false; F.off = performance.now(); } }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  // wrist pad: the other thumb bends the wrist
  const wp = $('wrist'), wk = $('wk');
  function wmove(e) { const b = wp.getBoundingClientRect(), r = b.width / 2; let x = (e.clientX - b.left - r) / (r * .72), y = -(e.clientY - b.top - r) / (r * .72); if (S.rot) { const k = x; x = -y; y = k; } const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } WR.tx = x; WR.ty = y; }
  wp.addEventListener('pointerdown', e => { WR.id = e.pointerId; wp.setPointerCapture(e.pointerId); wmove(e); e.preventDefault(); }); wp.addEventListener('pointermove', e => { if (e.pointerId === WR.id) wmove(e); });
  for (const n of ['pointerup', 'pointercancel']) wp.addEventListener(n, e => { if (e.pointerId === WR.id) { WR.id = null; WR.tx = WR.ty = 0; } });
  const keys = {}; for (const n of ['keydown', 'keyup']) addEventListener(n, e => { if (/^Arrow/.test(e.key) && G.mode === 'play') { keys[e.key] = n === 'keydown'; WR.tx = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0); WR.ty = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0); e.preventDefault(); } });
  addEventListener('keydown', e => { if (e.key === ' ' && G.mode === 'play') { e.preventDefault(); toss(); } });

  function readHand(dt) {
    if (G.control === 'remote') { const k = 1 - Math.exp(-dt * (S.stub ? 55 : 40)); let nq = NET.q;
      if (NET.w && NET.lead) {     // carried forward to this instant, along the way the phone was turning when it was read
        const turn = (w, s) => { const l = len(w); return l > .05 ? new TH.Quaternion().setFromAxisAngle(new TH.Vector3(w.x / l, w.y / l, w.z / l), l * s) : new TH.Quaternion(); };
        const age = NET.lead + (performance.now() - (NET.at || NET.t)) / 1000, c = .080, s = c * (1 - Math.exp(-age / c));      // the older the news, the less it is trusted
        nq = turn(NET.w, s).multiply(NET.q); if (age < .12) hand.q.premultiply(turn(NET.w, dt * Math.exp(-age / c))); }
      hand.q.slerp(nq, k); hand.base.copy(NET.base); if (performance.now() - NET.t > 260) NET.v = V(); hand.v = lerp(hand.v, NET.v, k); if (NET.peak) { hand.log.push({ t: G.t, v: NET.peak }); if (power(NET.peak) > power(hand.v)) hand.v = NET.peak; NET.peak = null; } }
    else if (G.control !== 'touch') {
      const r = new TH.Vector3(0, .3, 0).applyQuaternion(hand.base).add(new TH.Vector3(0, 0, -.16)).applyQuaternion(hand.q), w = M.rot, c = P.cross(w, V(r.x, r.y, r.z));
      if (performance.now() - M.pt > 200) M.rot = V();
      const u = V(M.lin.x + c.x * .3, M.lin.y + c.y * .3, M.lin.z + c.z * .3), g = 1.3 + Math.min(.75, len(u) * .11); hand.v = mul(u, g);
    } else {
      if (performance.now() - F.t > 34) F.v = mul(F.v, Math.exp(-dt * 16));
      const k = 1 - Math.exp(-dt * 16); WR.x += (WR.tx - WR.x) * k; WR.y += (WR.ty - WR.y) * k;
      const a = F.v.x, b = F.v.y, sp = Math.hypot(a, b);           // up = lift and drive, down = chop, across = arc
      const br = Math.max(F.dip, WR.y); hand.v = V(a * 1.05, b > 0 ? b * (.3 + .4 * br) : b * .85, -(b > 0 ? b * (1.12 - .22 * br) : -b * .55) - Math.abs(a) * .42);
      // wrist: thumb pad, plus the natural roll of the stroke
      eu.set(clamp(-WR.y * .8 - hand.v.y * .035, -1, .95), clamp(-WR.x * .8 - hand.v.x * .035, -1, 1), 0, 'YXZ'); hand.q.slerp(new TH.Quaternion().setFromEuler(eu), 1 - Math.exp(-dt * 24));
    }
    const l = len(hand.v); if (l > 15) hand.v = mul(hand.v, 15 / l);
    hand.nq.slerp(hand.q, 1 - Math.exp(-dt * 20));
    if (G.control === 'motion') hand.off = { ...M.pos }; else if (G.control === 'remote') { const k = 1 - Math.exp(-dt * (S.stub ? 55 : 40)); hand.off = lerp(hand.off, NET.lin && NET.lead ? add(NET.pos, mul(NET.lin, Math.min(.06, NET.lead))) : NET.pos, k); }
    hand.log.push({ t: G.t, v: hand.v }); while (hand.log.length && G.t - hand.log[0].t > .17) hand.log.shift();
  }
  // how much of a stroke this is. With full help on a phone, drifting sideways during a rally hardly counts as one
  const calm = () => assist === 'full' && G.control !== 'touch' && R.phase === 'rally';
  const power = v => Math.max(0, -v.z) + .45 * Math.hypot(calm() ? v.x * .3 : v.x, v.y);
  function bestSwing() { let b = hand.v, m = -1; for (const s of hand.log) { const p = power(s.v); if (p > m) { m = p; b = s.v; } } return b.z > 0 ? V(b.x, b.y, b.z * .15) : b; }

  /* ---------- rally ---------- */
  const R = { phase: 'idle', last: 0, own: false, bounces: 0, pred: null, pt: 0, hits: 0, cord: false, wait: 0, done: false };
  const me = { base: V(.1, .95, 1.8), cool: 0, lastP: 0, fore: 1, f: 1, cx: 0 }, foe = { base: V(-.1, 1, -1.75), cool: 0, plan: null, t: 0, anim: 9, from: V(), kind: 1 };
  const B = G.ball;
  const OPP = () => VS.on ? VS.names[1] : 'Kai';
  function cue(txt) { G.cueT = txt || ''; $('cue').textContent = txt || ''; }
  function say(a, b = '') { says++; lastSay[0] = a; lastSay[1] = b; $('ma').textContent = a; $('mb').textContent = b; const m = $('msg'); m.classList.remove('go'); void m.offsetWidth; m.classList.add('go'); }
  function drawScore() { $('s0').textContent = G.score[0]; $('s1').textContent = G.score[1]; $('p0').classList.toggle('srv', G.server === 0); $('p1').classList.toggle('srv', G.server === 1); S.drawBoard(G.score[0], G.score[1], R.hits > 3 ? 'Rally ' + R.hits : (G.server ? OPP() + ' to serve' : 'Your serve')); }
  const serveCue = () => G.control === 'touch' ? 'Tap to toss, then swipe up through the ball' : 'Flick the phone up to toss, then swing';
  function newPoint() {
    if (G.practice) G.server = 1; R.reason = ''; me.late = null; R.phase = 'serve'; R.done = false; R.hits = 0; R.bounces = 0; R.pred = null; R.cord = false; R.wait = 0; B.show = true; B.v = V(); B.w = V(); S.hist.length = 0;
    if (G.server === 0) cue(serveCue()); else { cue(''); foe.side = rnd(-.35, .3); foe.pause = rnd(1.05, 1.95); foe.tv = rnd(2.8, 3.7); }
    drawScore();
  }
  function toss(lift, vy) { if (R.phase !== 'serve' || G.server !== 0 || G.t < G.hold) return; R.phase = 'toss'; B.v = V(0, vy ? clamp(2.7 + vy * .42, 3.1, 4) : G.control === 'touch' ? 3.05 : 3.7, 0); me.lock = lift ? G.t : 0; VS.send({ k: 'toss', v: B.v.y }); cue('Swing as it drops'); }
  function launched(who, v, w) { B.v = v; B.w = w; R.last = who; R.bounces = 0; R.hits++; R.cord = false; R.pred = null; R.fresh = true; VS.sm = 0; }
  function rpm(w) { return Math.round(len(w) * 9.549 / 10) * 10; }
  function readout(v, w, serve, sw) { $('sb2').style.width = clamp(sw / 14, .03, 1) * 100 + '%'; $('sv').textContent = `Swing ${sw.toFixed(1)} m/s`; G.last = { sw, kmh: len(v) * 3.6, rpm: rpm(w), top: -w.x * 9.55, side: w.y * 9.55 };
    const top = -w.x, side = w.y, a = Math.abs(top), s = Math.abs(side), k = Math.round(len(v) * 3.6), r = rpm(w); let n = 'Flat';
    if (r > 500) n = s > a * 1.1 ? 'Sidespin' : top > 0 ? 'Topspin' : 'Backspin'; if (r > 500 && s > 25 && s <= a * 1.1 && s > a * .55) n = 'Side-' + n.toLowerCase();
    $('kind').textContent = serve ? n + ' serve' : k > 58 && top > -60 ? (r > 2500 ? 'Power loop' : 'Smash') : k < 17 ? 'Soft touch' : v.y > 3.6 && k < 45 ? 'Lob' : n; $('nums').textContent = `${r.toLocaleString('en-US')} rpm · ${k} km/h`; $('shot').classList.add('on'); G.shotT = G.t;
  }
  // which way the blade really faces. A finger can't tilt, so the wrist pad does it, from a slightly closed start
  function trueN(touch) {
    const t = .15 + WR.y * .42 + hand.v.y * .022, y = clamp(-WR.x * .5 - hand.v.x * .03, -.6, .6), a = touch ? null : new TH.Vector3(0, 0, -1).applyQuaternion(hand.nq), q = touch ? V(-Math.sin(y) * Math.cos(t), -Math.sin(t), -Math.cos(y) * Math.cos(t)) : V(a.x, a.y, a.z); if (q.z > 0) { q.x = -q.x; q.y = -q.y; q.z = -q.z; } return P.norm(q);
  }
  function myHit(serve, late) {
    const L = LV[level], touch = G.control === 'touch', real = bare(), face = late ? late.face : (touch ? hand.q : hand.nq).clone(), n0 = new TH.Vector3(0, 0, -1).applyQuaternion(face); if (n0.z > 0) n0.negate();
    let sw = real && !serve ? hand.v : bestSwing();
    // the ball keeps the blade it met: a late swing adds drive and brush, and only a little aim. Sideways needs a real swing behind it
    if (late) { const f = Math.max(0, -hand.v.z), k = touch ? .8 : .2; sw = V(clamp(hand.v.x, -k * f, k * f), touch ? hand.v.y : clamp(hand.v.y, -.9 * f, .9 * f), hand.v.z); }
    else if (!serve && !touch && assist === 'full') { const m = .8 * Math.max(0, -sw.z) + 1; sw = V(m * Math.tanh(sw.x / m), sw.y, sw.z); }
    const close = late ? late.close : touch ? WR.y : clamp(-n0.y * 1.5, -1, 1), S1 = len(sw);
    n0.x *= touch ? .9 : .6; n0.y *= .3; n0.z = Math.min(n0.z, -.5); n0.normalize(); const n = V(n0.x, n0.y, n0.z);
    // wrist and brush turn into spin; the faster the swing the more of it
    const turn = late ? late.turn : touch ? WR.x : 0, wrist = V(-close * (close > 0 ? 110 + 20 * S1 : 170 + 22 * S1), -turn * (60 + 20 * S1) + (touch ? Math.sign(F.bend) * Math.max(0, Math.abs(F.bend) - .18) * (60 + 26 * S1) : 0), 0);
    let v, w, why = ''; const strict = assist === 'full' ? L.strict : Math.max(L.strict, real ? 1 : .75);
    if (serve) {
      const c = P.contact(V(0, -2.4, 0), V(), n, sw, .82, 1.1, .35); w = add(c.w, mul(wrist, .8)); if (len(w) > 400) w = mul(w, 400 / len(w));
      w.x = Math.max(w.x, -190); const f = clamp(-sw.z * .62 + 1.2, 2.2, 7.4); v = P.solveServe(B.p, w, clamp(B.p.x * -.2 + sw.x * .12, -.55, .55), -clamp(.45 + f * .11, .5, 1.12), f); const e = strict * .1 + (real ? Math.abs(B.p.y - 1) * .9 : 0); v = add(v, V(gauss() * e, gauss() * e, gauss() * e));
      R.own = true;
    } else if (real) {     // the true angle of the blade, nothing straightened
      const r = P.rebound(B, trueN(touch), sw, me.off); v = r.v; w = r.w; why = r.why;
    } else { const o = { strict, roll: assist === 'full' ? L.roll : 0, their: R.their || 0, close, wrist, off: clamp((me.off / L.reach - .4) / .6, 0, 1), side: R.theirS || 0 }; let r = P.strike(late || B, n, sw, -1, o); why = r.why;
      if (late && !why) r = P.strike({ p: B.p, v: late.v, w: late.w }, n, sw, -1, { ...o, strict: 0 }); v = r.v; w = r.w; if (assist === 'semi') { const x = trueN(touch); const t = P.rebound(late || B, x, sw, clamp(me.off / L.reach, 0, 1)); v = lerp(v, t.v, .22); w = lerp(w, t.w, .22); if (!why) why = t.why; } }     // a late swing is judged from where the ball really was
    if (late) { B.v = v; B.w = w; R.pred = null; R.fresh = true; R.bounces = 0; me.late = null; } else { me.late = serve || real ? null : { p: { ...B.p }, v: { ...B.v }, w: { ...B.w }, t: G.t, fw: Math.max(0, -sw.z) + (touch ? .45 * Math.abs(sw.y) : 0), lf: 0, face, close, turn }; launched(0, v, w); me.cool = .3; }
    VS.send({ k: 'hit', p: arr(B.p), v: arr(v), w: arr(w), s: serve ? 1 : 0, l: late ? 1 : 0 });
    R.reason = why; hand.log.length = 0; const pw = clamp((len(v) - 2.5) / 15, .08, 1);
    tock(620 + 240 * pw, .55 * pw + .15, .07, .6, B.p.x); buzz(12 + 22 * pw | 0); NET.buzz++; st.shake = pw > .5 ? .035 * pw : 0; st.kick = pw * pw; if (pw > .62) { G.freeze = .045; cheer(.18); } readout(v, w, serve, S1); cue(''); st.hitP = { ...B.p }; st.hitK = pw; st.near = true; S.flash.t = 0;
  }
  function award(who, why) {
    if (R.done || (VS.on && R.last === 0)) return; R.done = true; R.phase = 'dead'; R.wait = 1.7; if (who === 1 && R.last === 0 && R.reason) why = R.reason; if (who === 1 && R.last === 1 && me.miss) why = me.miss; me.miss = ''; S.mood = { w: who === 1 ? 1 : -1, t: 0, big: R.hits > 4 };
    if (G.practice) { const hit = R.last === 0; G.score[hit && who === 0 ? 0 : 1]++; R.wait = 1.1; say(!hit ? 'Missed it' : who === 0 ? 'On the table' : 'Off the table', !hit ? (bare() && /^Ball/.test(why) ? why : 'Swing as it reaches you') : who === 0 ? '' : why); drawScore(); return; }
    const n = G.score.slice(); n[who]++; const [a, b] = n, m = a + b, sv = (G.first + (m >> 1)) % 2;
    VS.send({ k: 'pt', w: who, s: n, sv, y: why }); scored(who, why, n, sv, R.hits);
  }
  function scored(who, why, sc, sv, long) {
    R.phase = 'dead'; R.wait = 1.7; G.score = sc; if (long > best) { best = long; save(); }
    const [a, b] = sc, over = Math.max(a, b) >= G.to; cheer(who === 0 ? clamp(.35 + long * .07, 0, 1) : .22); if (VS.on && why === 'Kai missed the table') why = 'Out';
    G.won = who; say(S.two ? 'Player ' + S.names[who].slice(-1) + '’s point' : who === 0 ? 'Your point' : OPP() + '’s point', why + (long > 5 ? ` · ${long}-shot rally` : ''));
    if (over) { R.over = true; R.wait = 2; } else G.server = sv;
    drawScore(); cue('');
  }
  function onBounce() {
    const side = B.p.z > 0 ? 0 : 1; G.bn = (G.bn || 0) + 1; tock(1050, clamp(Math.abs(B.v.y) * .13, .05, .5), .05, .25, B.p.x); S.bounceRing(B.p); if (R.done || R.phase !== 'rally') return;
    if (R.own) { if (side === R.last) { R.own = false; return; } return award(1 - R.last, 'Serve fault'); }
    if (side === R.last) return award(1 - R.last, R.netted ? 'Into the net' : 'Off your own side');
    if (++R.bounces === 1 && R.serve && R.cord) { if (VS.on && R.last === 0) return; VS.send({ k: 'let' }); R.done = true; R.phase = 'dead'; R.wait = 1.1; say('Let', 'Serve again'); return; }
    if (R.bounces >= 2) award(R.last, 'Double bounce');
  }
  function onOut() { if (R.done) return; if (R.bounces >= 1) award(R.last, R.last === 0 ? (R.serve ? 'Ace' : 'Winner') : 'Past you'); else award(1 - R.last, R.netted ? 'Into the net' : R.last === 0 ? 'Out' : 'Kai missed the table'); }

  /* ---------- opponent ---------- */
  const foeReady = V(-.18, .98, -1.72);
  function planFoe() {
    if (G.practice || VS.on) { foe.plan = null; VS.sm = 0; return; }
    const L = LV[level], p = R.pred; foe.t = 0; if (!p) { foe.plan = null; return; }
    const pace = len(B.v), sp = len(B.w), hard = .75 + (pace / 11.5) ** 2 + sp / 400; foe.plan = { p: p.p, t: p.t, err: L.err * hard, bh: p.p.x > foe.x - .12, wait: level === 'easy' ? .13 : level === 'club' ? .09 : .05 };
  }
  function foeHit() {
    const L = LV[level], q = foe.plan, y = B.p.y, high = y > 1.12, back = B.w.x > 90 || B.w.x < -260;   // heavy backspin gets lifted, heavy topspin blocked
    let kind = high ? 'smash' : Math.random() < .3 ? 'push' : Math.random() < .25 ? 'side' : 'drive', s = L.spin * rnd(.5, 1.15), pace = L.pace * rnd(.8, 1.15) * (len(B.v) < 4.2 ? 1.22 : 1), w;
    if (kind === 'smash') { pace *= 1.4; w = V(s * .4, rnd(-40, 40), 0); } else if (kind === 'push') { pace *= .68; w = V(-s * .8, rnd(-30, 30), 0); } else if (kind === 'side') w = V(s * .6, (Math.random() < .5 ? -1 : 1) * s * .8, 0); else w = V(s, rnd(-25, 25), 0);
    const e = q.err * (back ? 1.35 : 1), wide = level === 'easy' ? .34 : level === 'club' ? .5 : .62, tx = rnd(-wide, wide) + gauss() * e, tz = rnd(.72, 1.08) + gauss() * e * 1.7;
    const v = P.solve(B.p, w, tx, tz, pace, .03 + gauss() * e * .35); foe.kind = kind === 'push' ? -1 : 1; foe.big = clamp((len(v) - 4) / 8, 0, 1); launched(1, v, w); foe.cool = .5; foe.anim = 0; foe.from = { ...B.p }; tock(690, .32, .06, .45, B.p.x * .6);
    incoming(w);
  }
  function incoming(w) {
    R.their = Math.abs(w.x) > 45 ? w.x : 0; R.theirS = Math.abs(w.y) > 60 ? w.y : 0;
    $('shot').classList.remove('on'); const t = w.x, s = Math.abs(w.y), k = s > Math.abs(t) && s > 50 ? 'Sidespin' : t > 45 ? 'Topspin' : t < -45 ? 'Backspin' : 'Flat ball', tip = { Topspin: 'close the blade', Backspin: 'lift it', Sidespin: 'watch the curve', 'Flat ball': 'drive it' }[k];
    $('inc').textContent = level === 'pro' && !G.practice ? '' : `${OPP()}: ${(Math.hypot(t, s) > 190 ? 'heavy ' + k.toLowerCase() : k.toLowerCase())}, ${tip}`; $('inc').className = k[0];
  }
  function foeServe() {
    const L = LV[level], s = L.spin * rnd(.4, 1), k = G.practice ? [.1, .5, .9][(G.feed = (G.feed | 0) + 1) % 3] : Math.random(), w = k < .4 ? V(s * .7, rnd(-1, 1) * s * .6, 0) : k < .75 ? V(-s * .7, rnd(-1, 1) * s * .5, 0) : V(0, (Math.random() < .5 ? -1 : 1) * s, 0);
    const v = P.solveServe(B.p, w, rnd(-.45, .45), rnd(.5, 1), L.pace * rnd(.55, .8)); launched(1, v, w); R.own = true; R.serve = true; R.phase = 'rally'; incoming(w); foe.cool = .5; foe.anim = 0; foe.from = { ...B.p }; foe.kind = w.x < 0 ? -1 : 1; tock(690, .28, .06, .45, B.p.x * .6);
  }
  const Q = (x, y, z) => new TH.Quaternion().setFromEuler(new TH.Euler(x, y, z, 'YXZ')), fq = Q(0, 0, .9), smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  // forehand: palm side to the net, blade out to his right. backhand: turned over, blade across the body
  const face = (fore, pitch, yaw, roll = 1.05) => fore ? Q(pitch, yaw, 0).multiply(Q(0, 0, roll)) : Q(pitch, yaw, 0).multiply(Q(0, 0, -roll)).multiply(Q(0, Math.PI, 0));
  foe.x = .1; foe.z = -2.1; foe.big = .5; foe.fore = 1; foe.f = 1; foe.hand = { ...foeReady };
  function foeMove(dt) {
    if (VS.on) { const r = VS.r; if (!r) return; const k = 1 - Math.exp(-dt * 24), kb = 1 - Math.exp(-dt * 7); foe.hand = lerp(foe.hand, r.h, k); fq.slerp(r.q, k); foe.f += (r.f - foe.f) * k; foe.x += (clamp(r.h.x - .03 + .47 * r.f, -1.5, 1.6) - foe.x) * kb; foe.z += (Math.min(-1.78, r.h.z - .46) - foe.z) * kb; return; }
    const L = LV[level]; foe.cool -= dt; foe.anim += dt; let goal = foeReady, rate = 9, q, bx = .15, bz = -2.12, br = 5;
    if ((R.phase === 'serve' || R.phase === 'fserve') && G.server === 1) {
      const x = foe.side, z = -1.62; foe.fore = 1; foe.base = V(x, 1, z); bx = x + .42; const w = foe.pause - R.wait, dip = w < .34 ? Math.sin(clamp(1 - w / .34, 0, 1) * Math.PI * .85) : 0; if (R.phase === 'serve') { B.p = V(x, .98 + Math.sin(G.t * 2) * .003 - dip * .075, z + .05); B.v = V(); goal = V(x - .15, 1.03 - dip * .03, z - .2 - dip * .05); q = face(1, -.25, -.5, 1.25); }
      else {   // draw back while the ball is up, then whip through as it drops
        const left = (B.v.y + Math.sqrt(Math.max(0, B.v.y * B.v.y + 19.6 * (B.p.y - 1.02)))) / 9.81, back = smooth(1 - (left - .16) / .3), go = smooth(1 - left / .15); goal = V(x - .13 - .14 * back * (1 - go) + .12 * go, 1.05 + .13 * back * (1 - go) - .06 * go, z - .2 - .16 * back * (1 - go) + .2 * go); rate = go > 0 ? 26 : 12; q = face(1, -.25 - .35 * back * (1 - go) + .3 * go, -.5 - .5 * back * (1 - go) + .6 * go, 1.25);
      }
    } else if (foe.anim < .5) {
      const a = smooth(foe.anim / .17), f = foe.from, s = foe.fore ? 1 : -1; goal = V(f.x + s * (.12 + .14 * foe.big) * a, f.y + (.02 + foe.kind * (.16 + .2 * foe.big)) * a, f.z + (.18 + .24 * foe.big) * a); rate = foe.anim > .3 ? 10 : 28; q = face(foe.fore, foe.kind * .65 * a, s * .55 * a); bx = foe.x; br = 2;
    } else if (foe.plan && R.phase === 'rally' && R.last === 0) {
      const p = foe.plan.p, left = foe.plan.t - foe.t; foe.t += dt; if (foe.t > foe.plan.wait) { const dx = p.x - foe.base.x, m = L.foe * dt; foe.base.x += clamp(dx, -m, m); }
      foe.fore = foe.plan.bh ? 0 : 1; const s = foe.fore ? 1 : -1; bx = foe.base.x + (foe.fore ? .44 : -.03); bz = Math.min(-1.78, p.z - .46); br = 9;
      const back = smooth((.36 - left) / .17) * (1 - smooth((.12 - left) / .12)); goal = V(foe.base.x - s * .12 * back, 1 + (p.y - 1) * smooth(1 - left / .5) - .16 * back, Math.min(-1.2, p.z) - .05 - (foe.fore ? .34 : .16) * back); rate = 20; q = face(foe.fore, -.3 * back, -s * .6 * back);
      if (left <= .012 && foe.cool <= 0 && R.bounces === 1) { if (Math.abs(p.x - foe.base.x) < .2) { foe.hand = { ...B.p, z: B.p.z - .03 }; foeHit(); } else foe.plan = null; }
    } else { foe.base = lerp(foe.base, foeReady, 1 - Math.exp(-dt * 3)); foe.fore = 1; }
    if (!q) q = face(foe.fore, 0, 0, .62);
    foe.f += (foe.fore - foe.f) * (1 - Math.exp(-dt * 10)); foe.hand = lerp(foe.hand, goal, 1 - Math.exp(-dt * rate)); fq.slerp(q, 1 - Math.exp(-dt * 17)); const k = 1 - Math.exp(-dt * br); foe.x += (clamp(bx, -1.5, 1.6) - foe.x) * k; foe.z += (bz - foe.z) * k;
  }

  // how far behind the meeting point to wait: close in on short balls, or they bounce twice
  const stand = p => clamp((p.p.z - .5) * .19, .03, .2);
  /* ---------- simulation ---------- */
  function sim(dt) {
    G.t += dt; const L = LV[level]; readHand(dt / L.ts); me.cool -= dt;
    // footwork: the player's body goes to where the ball will be
    let goal = V(.12, .96, 1.85); const p = R.pred;
    if (R.phase === 'serve' && G.server === 0) { B.p = V(.02, .98, 1.56); B.v = V(); goal = V(.16, .93, 1.84); }
    if (R.phase === 'toss') goal = V(B.p.x + .02, .98, B.p.z + .26);
    if (R.phase === 'rally' && R.last === 1 && p) goal = V(p.p.x, clamp(p.p.y, .84, 1.6), p.p.z + stand(p));
    if (G.control !== 'touch') {
      const live = R.phase === 'rally' && R.last === 1 && p, k = AS[assist].track, c = live ? { easy: .95, club: .8, pro: .6 }[level] * k : .25 * k; if (bare() && R.phase === 'rally') {
        // your stance: the paddle hangs from where you stand, and leaning or reaching to a side carries you that way
        me.cx = clamp((me.cx || 0) + hand.off.x * 1.35 * dt / 1.8, -.7, .7); goal = V(.12 + me.cx, 1, 1.74);
      } else { me.cx = 0; if (live && k < 1) goal = V(.12 + (goal.x - .12) * .7, 1 + (goal.y - 1) * .75, goal.z); }
      goal = V(goal.x - hand.off.x * c, goal.y - hand.off.y * c, goal.z);
      const d = add(goal, me.base, -1), l = len(d), m = Math.min(l, L.foot * dt * clamp(l * 7, .25, 1.4)); if (l > 1e-4) me.base = add(me.base, d, m / l);
      if (bare()) { const f = new TH.Vector3(0, 0, -1).applyQuaternion(hand.nq); me.arm = lerp(me.arm || V(), V(hand.off.x * 1.35 + clamp(f.x, -.8, .8) * .22, hand.off.y * 1.1, hand.off.z * 1.15), 1 - Math.exp(-dt * 45)); st.pad = add(me.base, me.arm); } else st.pad = add(me.base, hand.off); st.padQ.copy(hand.q).multiply(hand.base);
    } else {
      const held = F.on || (F.at && performance.now() - (F.off || 0) < 260), live = R.phase === 'rally' && R.last === 1 && p; let t = goal;
      if (held) { const q = F.at; t = V(clamp(q.u, -1.25, 1.25), clamp(.95 + q.w * .5, .84, 1.4), clamp(1.74 - q.w * .7, 1.42, 2.05)); if (R.phase === 'serve' || R.phase === 'toss') t = lerp(t, goal, .6); if (live && !bare()) { const mg = L.mag * AS[assist].track; t.x += (p.p.x - t.x) * mg; t.y += (p.p.y - t.y) * mg * .7; t.z = Math.min(t.z, p.p.z + stand(p)); } }
      else if (bare()) t = R.phase === 'rally' ? me.base : goal; else if (level !== 'easy' && live) t = lerp(me.base, goal, .4);
      const k = 1 - Math.exp(-dt * (held ? 30 : 9)); me.base = lerp(me.base, t, k); st.pad = { ...me.base };
      // forehand on your right, backhand on your left; the wrist turns over in between
      const turn = me.base.x - me.cx; if (R.phase === 'serve' || R.phase === 'toss') me.fore = 1; else if (power(hand.v) > 2.5) ; else if (turn > .05) me.fore = 1; else if (turn < -.05) me.fore = 0; me.cx += clamp(me.base.x * .3 - me.cx, -.6 * dt, .6 * dt); me.f += (me.fore - me.f) * (1 - Math.exp(-dt * 13));
      st.padQ.copy(hand.q).multiply(Q(0, 0, 1.0 - 1.95 * me.f)).multiply(Q(0, Math.PI * me.f, 0));
    }
    st.pad.y = Math.max(st.pad.y, Math.abs(st.pad.x) < .85 && st.pad.z < 1.45 ? .87 : .3);
    { const f = G.control !== 'touch' ? 0 : me.f, b = st.pad.x - .04 - .36 * f; st.body += (b - st.body) * (1 - Math.exp(-dt * 7)); }
    foeMove(dt);

    if (VS.on && R.phase === 'serve' && G.server === 1) { B.p = V(-.02, .98, -1.56); B.v = V(); return; }
    if (R.phase === 'serve' && G.server === 1) { R.wait += dt; if (R.wait > (foe.pause || 1.15)) { R.phase = 'fserve'; B.v = V(0, foe.tv || 2.9, 0); } return; }
    if (R.phase === 'dead') { R.wait -= dt; if (R.wait <= 0) { if (R.over) return finish(); newPoint(); return; } }
    if (R.phase === 'serve' && G.control !== 'touch') {     // hold still a moment, then flick the phone up: the ball goes up
      const v = hand.v; if (!me.set) { me.setT = len(v) < .7 ? (me.setT || 0) + dt : 0; if (me.setT > .22) me.set = true; } else if (v.y > 1.15 && v.y > 1.15 * Math.abs(v.z) && v.y > 1.15 * Math.abs(v.x)) { me.set = false; me.setT = 0; toss(true, v.y); }
    } else if (R.phase !== 'toss') me.set = false;
    if (R.phase === 'serve' || R.phase === 'idle') return;

    if (VS.on && !S.stub && R.phase === 'rally' && R.last === 0) {     // stretch the outbound flight to cover the trip there and back
      const lag = 2 * VS.L * VS.ts - .045; if (p && !R.own) { dt *= VS.sm >= p.t ? .3 : p.t / Math.max(.2, p.t + lag); VS.sm += dt; } else dt *= .9;
    }
    const n = Math.max(1, Math.ceil(dt / (1 / 480)));
    for (let i = 0; i < n; i++) {
      const e = P.step(B, dt / n);
      if (e === 'table') onBounce();
      else if (e === 'net') { R.netted = true; S.netKick(B.p.x, (R.last === 0 ? -1 : 1) * (.03 + len(B.v) * .05)); tock(240, .2, .09, .8); R.pred = null; }
      else if (e === 'cord') { R.cord = true; S.netKick(B.p.x, -.025); tock(420, .22, .06, .7); R.fresh = true; }
      else if (e === 'side') { tock(760, .22, .05, .5, B.p.x); R.fresh = true; } else if (e === 'board') tock(180, .16, .08, .8, B.p.x);
      else if (e === 'floor') { tock(520, .12, .05, .2, B.p.x); if (R.phase === 'rally') onOut(); else if (R.phase === 'dead') B.v.y *= .9; }
      if (R.fresh && R.phase === 'rally') { R.fresh = false; R.netted = false; R.pred = null; const side = R.last === 1 ? 1 : -1; if (!R.own) { R.pred = P.predict(B, side, R.bounces); if (side < 0) planFoe(); } else R.need = true; }
      if (R.need && !R.own && R.phase === 'rally') { R.need = false; const side = R.last === 1 ? 1 : -1; R.pred = P.predict(B, side, 0); if (side < 0) planFoe(); }
    }
    if (R.phase === 'rally' && (Math.abs(B.p.z) > 3.5 || Math.abs(B.p.x) > 3.4)) onOut();

    if (R.phase === 'toss' && me.lock) { hand.log.length = 0; me.lastP = 0; if (G.t - me.lock > .16 && (len(hand.v) < 1 || hand.v.z < -1.2 || G.t - me.lock > .5)) me.lock = 0; if (B.p.y > .86) return; }
    if (R.phase === 'toss') { const pw = power(bestSwing()), now = power(hand.v), done = now < me.lastP * .97 || B.p.y < .95; me.lastP = now; if (B.v.y < 0 && B.p.y < 1.26 && pw > .55 && done) { R.serve = true; R.phase = 'rally'; myHit(true); } else if (B.p.y < .86) { R.phase = 'serve'; say('No swing', ''); cue(serveCue()); } return; }
    if (R.phase === 'ftoss') { if (B.p.y < .86) R.phase = 'serve'; return; }
    if (R.phase === 'fserve') { if (B.v.y < 0 && B.p.y < 1.02) foeServe(); return; }
    // player contact. With no assist the blade has to be in the ball's way at the moment their paths cross
    if (bare()) { const live = R.phase === 'rally' && R.last === 1 && R.bounces === 1; if (!live) me.g0 = null; else { const gap = st.pad.z - B.p.z, g0 = me.g0; me.g0 = gap; if (g0 != null && g0 > 0 && gap <= 0 && me.cool <= 0) {
      const t = G.control === 'touch', dx = B.p.x - st.pad.x, dy = B.p.y - st.pad.y, off = Math.hypot(dx / (t ? .115 : .15), dy / (t ? .24 : .19)); if (off < 1) { R.serve = false; me.off = off; me.miss = ''; B.p.z = st.pad.z - .02; myHit(false); drawScoreSoon(); } else { const c = Math.round(Math.max(Math.abs(dx), Math.abs(dy)) * 100); me.miss = `Ball was ${c} cm ${Math.abs(dx) > Math.abs(dy) * .8 ? (dx > 0 ? 'to your right' : 'to your left') : dy > 0 ? 'higher' : 'lower'}`; } } } }
    else if (R.phase === 'rally' && R.last === 1 && R.bounces === 1 && me.cool <= 0 && B.p.z > .2) {
      const pad = st.pad, gap = pad.z - B.p.z, pw = power(hand.v), peak = pw < me.lastP, give = G.control === 'touch' ? 0 : .6, side = Math.hypot(B.p.x - pad.x + hand.off.x * give, (B.p.y - pad.y + hand.off.y * give) * .4), reach = .16 + Math.min(.3, pw * .035), short = p && p.p.z < 1.45, must = short && B.p.z > p.p.z + .015, rising = pw > .6 && pw >= me.lastP && !must;
      if (side < L.reach * (assist === 'semi' ? .45 : 1) && ((must && gap < .3 && gap > -.8) || (gap < .035 && gap > (assist === 'semi' ? -.3 : power(bestSwing()) > 1.5 ? -.8 : -.45) && !(rising && gap > -.32)) || (gap < reach && gap > 0 && pw > 1.8 && peak))) { R.serve = false; me.off = side; st.pad = V(B.p.x, B.p.y, B.p.z + .03); me.base = add(me.base, V((B.p.x - pad.x) * .8, (B.p.y - pad.y) * .8, G.control !== 'touch' ? 0 : B.p.z + .03 - pad.z)); myHit(false); drawScoreSoon(); }
    }
    // a swing that arrives a moment after the ball has touched the blade still counts
    if (me.late && R.phase === 'rally' && R.last === 0 && R.bounces === 0) { const up = v => G.control === 'touch' ? .45 * Math.abs(v.y) : 0, fw = -hand.v.z + up(hand.v), lf = me.late.lf, win = S.stub ? (assist === 'semi' ? .08 : .2) + (G.extra || 0) : assist === 'semi' ? (G.onTV ? .13 : .07) : G.mir || G.onTV ? .26 : G.control === 'remote' ? .2 : .12;   // mirrored video runs late, so late swings are normal
      if (G.t - me.late.t > win) me.late = null; else { me.late.lf = fw; if (fw > 2.2 && fw > me.late.fw * 1.5 && fw > Math.abs(hand.v.x) * (G.control === 'touch' ? .4 : 1) && fw < lf) myHit(false, me.late); } }      // only a forward swing: moving the phone aside after the hit does nothing
    me.lastP = power(hand.v);
  }
  function drawScoreSoon() { if (R.hits > 3) S.drawBoard(G.score[0], G.score[1], 'Rally ' + R.hits); }

  /* ---------- screens ---------- */
  const show = id => { for (const s of document.querySelectorAll('.scr')) s.hidden = s.id !== id; $('hud').hidden = !!id; };
  function startMatch() { G.to = pts[0]; G.practice = !!G.want; $('again').hidden = false; layout(); G.score = [0, 0]; G.first = G.server = VS.on && !VS.host ? 1 : 0; R.over = false; G.mode = 'play'; st.menu = false; G.hold = G.t + .4; show(''); if (G.control === 'motion') try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {} $('re').hidden = G.control !== 'motion'; wp.hidden = G.control !== 'touch'; $('tvw').hidden = !!(SEAT || G.tv); $('lvl').textContent = { easy: 'Easy', club: 'Club', pro: 'Pro' }[level] + { full: '', semi: ' · Semi assist', none: ' · No assist' }[assist] + (G.practice ? '' : ' · First to ' + G.to); newPoint(); }
  function finish() { R.over = false; R.phase = 'idle'; G.mode = 'over'; const w = G.score[0] > G.score[1]; $('ot').textContent = w ? 'You win' : OPP() + (VS.on && !SEAT ? ' wins' : ' wins'); $('os').textContent = `${G.score[0]}–${G.score[1]}`; $('ob').textContent = `Longest rally so far: ${best} shots`; if (w) cheer(1); show('over'); }
  function menu() { if (G.asPad && SITE) document.body.classList.remove('blind'); if (SITE && room && G.guest) { G.guest = false; try { history.replaceState(null, '', location.pathname); } catch (e) {} } if (G.tvv) tvView(false); G.two = false; clearInterval(waitTimer); VS.stop(); if (G.friend && room) room.presence({ role: 'idle', with: null, g: null }).catch(() => {}); G.friend = false; G.asPad = false; G.mode = 'menu'; document.body.classList.remove('blind'); st.menu = true; R.phase = 'idle'; R.over = false; B.show = false; show('menu'); pickLevel(level); }
  function pickLevel(l) { level = l; save(); for (const b of document.querySelectorAll('button[data-l]')) b.setAttribute('aria-pressed', b.dataset.l === l); $('ld').textContent = { easy: 'Slow balls, light spin.', club: 'Faster, with real spin.', pro: 'Full speed and heavy spin.' }[l]; pickAssist(assist); }
  function pickAssist(a) { assist = a; save(); for (const b of document.querySelectorAll('button[data-a]')) b.setAttribute('aria-pressed', b.dataset.a === a); $('ad').textContent = { full: 'The paddle finds the ball. You time the swing.', semi: 'It gets you part of the way. Bad angles and timing miss.', none: 'You reach, aim and time everything. Very hard.' }[a]; }

  let perms = null, pstate = null, ready = Promise.resolve();
  if (window.claude && claude.use) ready = claude.use('permissions').then(async p => { perms = p; if (p) { try { pstate = await p.state('motion'); } catch (e) {} } }).catch(() => {});
  const granted = s => { const x = s && s.state || s; return x === 'granted' || x === 'allowed'; };
  async function startMotion(btn) {
    const label = btn.textContent; audio(); btn.disabled = true; btn.textContent = 'Connecting to your paddle…';
    let ok = true;
    try {
      const DM = window.DeviceMotionEvent, DO = window.DeviceOrientationEvent; let asked = false;
      const ask = async () => { asked = true; const a = []; if (DM && DM.requestPermission) a.push(DM.requestPermission()); if (DO && DO.requestPermission) a.push(DO.requestPermission()); const r = await Promise.all(a); if (r.some(x => x !== 'granted')) throw 0; };
      if (!perms || granted(pstate)) await ask();
      else if ((pstate && pstate.state || pstate) === 'unavailable') throw 0;
      else { await perms.request(['motion']); await ask(); }     // allowing reloads the page; the next tap starts straight away
      listen(); const t0 = performance.now(); while (!M.seen && performance.now() - t0 < 1600) await new Promise(r => setTimeout(r, 60));
      if (!M.seen) throw 0;
    } catch (e) { ok = false; }
    btn.disabled = false; btn.textContent = label;
    if (!ok) { show('nomo'); return; }
    G.control = 'motion'; const cal = () => { G.mode = 'calib'; G.cal = 0; show('calib'); }; if (G.tvv) whenWide(cal); else cal();
  }
  /* TV view: always wide. If the phone is upright the whole page is drawn turned a quarter, so a mirrored picture is horizontal */
  function layout() {
    const tall = innerHeight > innerWidth, rot = false, b = document.body; S.rot = rot; b.classList.toggle('rot', rot); b.style.width = rot ? innerHeight + 'px' : ''; b.style.height = rot ? innerWidth + 'px' : '';
    const w = S.W(), h = S.H(); b.classList.toggle('wide', w > h); b.classList.toggle('low', w > h && h <= 480); S.two = !!G.two && w > h && canTwo(); b.classList.toggle('two', S.two); $('tw2').textContent = G.two ? '1 view' : '2 views'; $('tw2').hidden = !(canTwo() && w > h); names(); S.resize();
  }
  const canTwo = () => VS.on || !!(G.view && G.view.vs);
  function tvView(on) { G.tvv = G.mir = on; document.body.classList.toggle('tvv', on); $('tvw').textContent = on ? 'Phone view' : 'TV view'; layout(); }
  // A mirrored TV shows the phone's own screen shape, so the phone's screen has to be sideways for the picture to fill the TV.
  // iOS can do that without the phone moving; this waits for it and carries on by itself.
  let wideNext = null, wideT = 0; const isWide = () => innerWidth > innerHeight;
  function whenWide(fn) { if (isWide()) { fn(); return; } wideNext = fn; wideT = 0; if (fn !== carryOn) { $('th').textContent = 'Turn the screen sideways'; $('tp').textContent = 'The game starts by itself once the picture is wide. Portrait Orientation Lock has to be off.'; } G.mode = 'turn'; show('turn'); }
  function wideTick(dt) { wideT = isWide() ? wideT + dt : 0; if (wideT > .3 && wideNext) { const f = wideNext; wideNext = null; f(); } }
  // iPhones can turn the picture back mid-rally. The point freezes at once and picks up when it is wide again; the paddle stays set.
  let flipT = 0; const carryOn = () => { VS.send({ k: 'rs' }); G.mode = 'play'; G.hold = G.t + .3; G.freeze = .8; show(''); };
  function flipGuard(dt) { if (!G.tvv || G.mode !== 'play' || G.view || isWide()) { flipT = 0; return; } flipT += dt; if (flipT > .12) { flipT = 0; VS.send({ k: 'pz' }); $('th').textContent = 'The screen turned'; $('tp').textContent = 'Point paused. Hold the phone sideways and it carries on by itself.'; whenWide(carryOn); } }
  // no sensor news while swinging: say so instead of leaving a dead paddle
  let deaf = false; function sensorGuard() { if (G.control !== 'motion' || !M.seen || document.hidden) return; const q = performance.now() - M.pt > 1500; if (q && !deaf && G.mode === 'play') { deaf = true; $('pause').click(); $('ph').textContent = 'No motion from your phone. If Guided Access is on, turn its Motion option back on.'; } else if (!q && deaf) { deaf = false; $('ph').textContent = PH; if (G.mode === 'pause') $('resume').click(); } }
  const PH = $('ph').textContent; G.flipGuard = flipGuard; G.sensorGuard = sensorGuard;
  const goOn = () => { if (G.control === 'motion') { G.mode = 'calib2'; G.cal = 0; show('calib'); } else { VS.send({ k: 'rs' }); G.mode = 'play'; G.hold = G.t + .3; show(''); } };
  $('tvw').onclick = () => { if (G.tvv) { tvView(false); return; } tvView(true); if (G.mode === 'play' && !isWide()) { VS.send({ k: 'pz' }); whenWide(goOn); } };
  $('tskip').onclick = () => { tvView(false); const f = wideNext; wideNext = null; if (f) f(); }; $('tw2').onclick = () => { G.two = !G.two; layout(); };
  function names() {
    const v = G.view, vs = canTwo(), host = v ? true : VS.host, sh = S.H() <= 480 ? 'P' : 'Player ', n = S.two || (v && vs) ? (host ? [sh + 1, sh + 2] : [sh + 2, sh + 1]) : v ? v.nm : G.practice ? ['In', 'Out'] : VS.on ? VS.names : ['You', 'Kai'];
    S.names = n; $('p0').firstChild.textContent = n[0]; $('p1').firstChild.textContent = n[1]; $('p0').style.order = S.two && !host ? 2 : 0;
  }

  /* ---------- two screens: this page on the TV, the phone as the paddle ---------- */
  const SITE = window.LDNET || null;
  let room = null, roomReady = window.claude && claude.use ? claude.use('room').then(r => room = r).catch(() => {}) : Promise.resolve();
  const r3 = x => Math.round(x * 1000) / 1000;
  let unsub = null, padT = 0, tapN = 0, tvT = 0;
  function hear(role, fn) { if (unsub) unsub(); unsub = room.onPeers(ch => { for (const p of ch.peers) if (p.isMe && !p.sameTab && p.presence && p.presence.role === role) fn(p.presence, p); if (ch.left.some(p => p.presence && p.presence.role === role)) fn(null); }, () => { $('tvs').textContent = 'The connection dropped. Reload both screens.'; }); }
  function hearTV(fn) { if (unsub) unsub(); let tv = null; unsub = room.onPeers(ch => { const id = myPeer(); for (const p of ch.peers) { const s = p.presence; if (p.sameTab || !s || s.role !== 'tv') continue; const mine = s.two && id && s.two[id]; if (mine) { tv = p.peer; fn(mine); } else if (p.isMe && !s.two) { tv = p.peer; fn(s); } } if (ch.left.some(p => p.peer === tv)) fn(null); }, () => { $('pcue').textContent = 'The connection dropped. Reload.'; }); }
  const num = (a, n) => Array.isArray(a) && a.length === n && a.every(x => typeof x === 'number' && isFinite(x));
  async function beTV() {
    audio(); await roomReady; if (!room) { $('tvs').textContent = 'This screen can’t connect. Open the game signed in to claude.ai in a web browser.'; return; }
    G.tv = true; document.body.classList.add('tv'); show('tvwait'); room.presence({ role: 'tv', cue: '', go: 0, two: null }); let tap = null;
    hear('pad', p => {
      if (!p) { if (G.mode === 'play') $('pause').click(); return; }
      if (num(p.q, 4) && num(p.v, 3) && num(p.b, 4)) { NET.q.set(...p.q).normalize(); NET.base.set(...p.b).normalize(); NET.v = V(...p.v); if (num(p.o, 3)) NET.pos = V(clamp(p.o[0], -.6, .6), clamp(p.o[1], -.45, .5), clamp(p.o[2], -.6, .4)); NET.t = performance.now(); if (num(p.k, 3) && p.kn !== NET.kn) { NET.kn = p.kn; const k = V(...p.k); if (power(k) > 1) NET.peak = k; } }
      if (p.ready && G.mode === 'menu') { G.control = 'remote'; startMatch(); }
      if (tap === null) tap = p.tap; else if (p.tap !== tap) { tap = p.tap; if (G.mode === 'pause') $('resume').click(); else if (G.mode === 'over') startMatch(); else toss(); }
    });
  }
  function tvSay() { if (!room || !G.tv) return; const now = performance.now(); if (now - tvT < 120) return; tvT = now; const c = G.mode === 'over' ? 'Tap to play again' : G.mode === 'pause' ? 'Tap to resume' : $('cue').textContent, k = c + G.score + NET.buzz; if (k !== NET.said) { NET.said = k; room.presence({ role: 'tv', cue: c, s: G.score.slice(), b: NET.buzz }); } }
  async function bePad() { await roomReady; if (!room) { $('tvs').textContent = 'This phone can’t connect. Open the game in Safari, signed in to claude.ai.'; return; } G.asPad = true; startMotion($('tvpad')); }
  // The phone as nothing but a paddle: every reading goes out the moment the sensor gives it
  const PO = { n: 0, pz: 0, tv: null, was: '', said: -1, sent: 0 };
  function padSend(now_) {      // a fresh reading always goes straight out; the screen's own beat only fills gaps
    if (G.mode !== 'pad' || !room || !room.fast) return; const now = performance.now(); if (now - PO.sent < (now_ ? 3 : G.control === 'touch' ? 7 : 24)) return; PO.sent = now; const m = { t: Math.round((G.control === 'touch' ? now : M.pt || now) * 10) / 10, n: ++PO.n, tap: tapN, pz: PO.pz };
    if (G.control === 'touch') m.f = { a: F.at ? [r3(F.at.u), r3(F.at.w)] : [0, 0], v: now - F.t > 34 ? [0, 0] : [r3(F.v.x), r3(F.v.y)], o: F.on ? 1 : 0, d: r3(F.dip), b: r3(F.bend), w: [r3(WR.tx), r3(WR.ty)] };
    else { const q = hand.q, b = hand.base, v = hand.v; Object.assign(m, { q: [q.x, q.y, q.z, q.w].map(x => Math.round(x * 1e4) / 1e4), b: [b.x, b.y, b.z, b.w].map(r3), v: [v.x, v.y, v.z].map(r3), o: [M.pos.x, M.pos.y, M.pos.z].map(r3), w: [M.rot.x, M.rot.y, M.rot.z].map(r3), l: [M.lin.x, M.lin.y, M.lin.z].map(r3), k: PK.k || [0, 0, 0], kn: PK.n }); }
    room.fast(m);
  }
  function sitePad() {
    G.mode = 'pad'; G.asPad = true; document.body.classList.add('blind'); st.menu = false; show(''); $('re').hidden = G.control !== 'motion'; wp.hidden = G.control !== 'touch'; $('pause').hidden = false; $('tvw').hidden = true; $('shot').classList.remove('on'); $('inc').textContent = ''; cue('Connected. Waiting for the other player'); $('lvl').textContent = ''; for (const [i, t] of [[0, 'You'], [1, 'Rival']]) $('p' + i).firstChild.textContent = t; awake(); PO.was = ''; PO.said = -1;
    room.presence({ role: 'pad', lv: level, as: assist, ctl: G.control, pts, s: null, g: null, with: null });
  }
  function padHear() {      // what the TV says about my half
    const id = myPeer(), tv = room && room.peers().find(p => !p.sameTab && p.presence && p.presence.role === 'screen'), d = tv && tv.presence.two && tv.presence.two[id]; if (!tv) { if (PO.was !== 'x') { PO.was = 'x'; show(''); cue('The TV isn’t answering. If its page was reloaded, scan the new code.'); } return; }
    if (!d) { if (PO.was !== 'w') { PO.was = 'w'; show(''); cue('Connected. Waiting for the other player: scan the code and tap Two players'); $('s0').textContent = $('s1').textContent = 0; } return; }
    if (d.md !== PO.was) { PO.was = d.md; $('again').hidden = false; show(d.md === 'over' ? 'over' : d.md === 'pause' ? 'paused' : ''); }
    if (num(d.s, 2)) { $('s0').textContent = d.s[0]; $('s1').textContent = d.s[1]; $('os').textContent = d.s.join('–'); $('p0').classList.toggle('srv', d.sv === 0); $('p1').classList.toggle('srv', d.sv === 1); } const T = (i, t, n) => { t = String(t || '').slice(0, n); if ($(i).textContent !== t) $(i).textContent = t; }; T('cue', d.cue, 60); T('ot', d.ot, 30); T('ob', d.ob, 60);
    if (Array.isArray(d.m) && d.m[0] !== PO.said) { const first = PO.said < 0; PO.said = d.m[0]; if (!first) say(String(d.m[1]).slice(0, 40), String(d.m[2]).slice(0, 80)); }
  }
  function padReady() { if (SITE) { sitePad(); return; } G.mode = 'pad'; show('pad'); try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {} let b = null; hearTV(p => { if (!p) { $('pcue').textContent = 'TV screen closed'; return; } $('pwho').textContent = p.i === 1 ? 'Player 1, left side' : p.i === 2 ? 'Player 2, right side' : ''; $('pcue').textContent = typeof p.cue === 'string' && p.cue ? p.cue.slice(0, 60) : 'Watch the TV'; if (num(p.s, 2)) $('pscore').textContent = p.s.join(' – '); if (b !== null && p.b !== b) buzz(25); b = p.b; }); }
  const PK = { v: V(), p: 0, last: 0, n: 0, was: 0 };
  const padSend_ = dt => { st.shake = st.kick = 0; S.look(st, dt, G.t); wk.style.transform = `translate(${WR.tx * 30}px,${-WR.ty * 30}px)`; padSend(); if (performance.now() - (PO.h || 0) > 60) { PO.h = performance.now(); padHear(); } };
  function padTick(dt) {
    G.t += dt; if (G.control === 'touch' && SITE) { padSend_(dt); return; } readHand(dt); const pw = power(hand.v); let k = null; if (pw > PK.p) { PK.p = pw; PK.v = { ...hand.v }; } else if (PK.p > 1 && pw < PK.p * .85 && !PK.was) { PK.was = 1; PK.n++; PK.k = [r3(PK.v.x), r3(PK.v.y), r3(PK.v.z)]; } if (pw < .7) { PK.p = 0; PK.was = 0; }
    if (SITE) { st.shake = st.kick = 0; S.look(st, dt, G.t); wk.style.transform = `translate(${WR.tx * 30}px,${-WR.ty * 30}px)`; padSend(); if (performance.now() - (PO.h || 0) > 60) { PO.h = performance.now(); padHear(); } if (G.shotT && G.t - G.shotT > 1.8) G.shotT = 0; return; }
    const q = hand.q, b = hand.base, v = hand.v; room.presence({ role: 'pad', ready: 1, tap: tapN, q: [q.x, q.y, q.z, q.w].map(r3), b: [b.x, b.y, b.z, b.w].map(r3), v: [v.x, v.y, v.z].map(r3), o: [M.pos.x, M.pos.y, M.pos.z].map(r3), k: PK.k || [0, 0, 0], kn: PK.n }).catch(() => {});
  }
  $('pad').addEventListener('pointerdown', e => { if (e.target.closest('button')) return; tapN++; });
  $('pre').onclick = () => { G.mode = 'calib'; G.cal = 0; show('calib'); };
  $('tvb').onclick = () => show('mir'); $('mgo').onclick = () => { G.want = false; tvView(true); startMotion($('mgo')); }; $('mb2').onclick = menu; $('mtv').onclick = () => { $('tvs').textContent = ''; show('tv'); }; $('tvscreen').onclick = beTV; $('tvpad').onclick = bePad; $('tvback').onclick = $('twback').onclick = () => { if (G.tv) { location.reload(); return; } menu(); };
  $('prac').onclick = () => { G.want = true; startTouch(); }; $('pracm').onclick = () => { G.want = true; startMotion($('pracm')); };
  function startTouch() { audio(); G.control = 'touch'; hand.q.identity(); F.at = null; F.on = false; begin(); }

  /* ---------- two players ---------- */
  // Each side runs its own copy of the match with itself at the near end. Whoever hits sends the shot; whoever
  // receives it decides the point. While your shot is on its way over, your copy runs slightly slow, so the
  // reply turns up as the ball gets there instead of late.
  const VS = { on: false, seen: 0, n: 0, ev: [], L: .05, sm: 0, r: null, mid: '', put: null, peer: null, ts: 1, heard: 0, began: 0, lastC: 0, lastAt: 0 };
  const flip = a => V(-a.x, a.y, -a.z), arr = a => [a.x, a.y, a.z].map(x => Math.round(x * 1e4) / 1e4), vec = a => V(...a), HALF = Q(0, Math.PI, 0);
  const TOLD = { 'Past you': 'Winner', 'Kai missed the table': 'Out', 'Into the net': 'Into the net', 'Serve fault': 'Serve fault', 'Double bounce': 'Double bounce', 'Off your own side': 'Into your own side' };
  VS.send = o => { if (!VS.on) return; VS.ev.push({ ...o, n: ++VS.n }); if (VS.ev.length > 5) VS.ev.shift(); VS.flush(); };
  VS.flush = () => { const q = st.padQ, now = performance.now(); VS.put({ m: VS.mid, ev: VS.ev, h: arr(st.pad), q: [q.x, q.y, q.z, q.w].map(r3), f: G.control === 'touch' ? r3(me.f) : 0, c: Math.round(now), ec: VS.lastC, eh: Math.round(now - VS.lastAt) }); };
  VS.got = o => {
    if (!VS.on || !o || o.m !== VS.mid) return; const now = performance.now(); VS.heard = now;
    if (num(o.h, 3) && num(o.q, 4)) VS.r = { h: flip(vec(o.h)), q: HALF.clone().multiply(new TH.Quaternion(...o.q).normalize()), f: clamp(+o.f || 0, 0, 1) };
    if (typeof o.c === 'number' && o.c !== VS.lastC) { VS.lastC = o.c; VS.lastAt = now; if (o.ec) { const l = clamp((now - o.ec - (+o.eh || 0)) / 2000, 0, .4); VS.L += (l - VS.L) * .08; } }
    if (Array.isArray(o.ev)) for (const e of o.ev) if (e && e.n > VS.seen) { VS.seen = e.n; VS.event(e); }
  };
  VS.event = e => {
    if (e.k === 'toss') { if (R.phase === 'dead') newPoint(); if (R.phase === 'serve' && G.server === 1) { R.phase = 'ftoss'; B.v = V(0, clamp(+e.v || 3.05, 2, 4), 0); } }
    else if (e.k === 'hit' && num(e.p, 3) && num(e.v, 3) && num(e.w, 3)) {
      if (R.phase === 'dead' || R.phase === 'idle') newPoint(); if (e.s) { R.own = true; R.serve = true; } else { R.own = false; R.serve = false; }
      const h = R.hits, was = B.p, now = flip(vec(e.p)); me.late = null; if (R.phase === 'rally') G.off = add(add(was, G.off || V()), now, -1); B.p = now; launched(1, flip(vec(e.v)), flip(vec(e.w))); if (e.l) R.hits = h; R.phase = 'rally'; R.done = false; R.netted = false; me.lastP = power(hand.v);
      const pw = clamp((len(B.v) - 2.5) / 15, .08, 1); tock(600 + 200 * pw, .15 + .35 * pw, .06, .45, B.p.x * .6); incoming(B.w); drawScoreSoon();
    } else if (e.k === 'pt' && num(e.s, 2)) { const who = e.w ? 0 : 1; R.done = true; scored(who, who === 1 && R.last === 0 && R.reason ? R.reason : TOLD[e.y] || '', e.s.map(x => x | 0).reverse(), e.sv ? 0 : 1, R.hits); }
    else if (e.k === 'let') { R.done = true; R.phase = 'dead'; R.wait = 1.1; say('Let', 'Serve again'); }
    else if (e.k === 'again') { if (performance.now() - VS.began > 2000) VS.round(okPts([e.to, 0]) ? e.to : 0); }
    else if (e.k === 'pz') { if (G.mode === 'play') { G.mode = 'pause'; show('paused'); } }
    else if (e.k === 'rs') { if (G.mode === 'pause') { G.mode = 'play'; G.hold = G.t + .3; show(''); } }
  };
  VS.names = ['You', 'Rival'];
  VS.round = to => { if (to) { pts = [to, pts[1]]; drawPts(); } VS.began = performance.now(); G.want = false; startMatch(); };
  VS.start = (host, mid, ts, put) => { Object.assign(VS, { on: true, host, mid, ts, put, seen: 0, n: 0, ev: [], r: null, L: .05, lastC: 0, lastAt: performance.now(), heard: performance.now() }); People.shirtName(VS.names[1].toUpperCase()); VS.round(); };
  VS.stop = () => { if (!VS.on) return; VS.on = false; People.shirtName('KAI'); S.names = null; };
  // finding each other: everyone waiting is listed in the room; the two who pick one another start
  const myPeer = () => { const p = room && room.peers().find(p => p.sameTab); return p && p.peer; };
  const NOTIN = 'This phone isn’t allowed to connect yet. If the game isn’t yours, its owner has to add your Claude email from the Share menu. The public link opens the game but can’t connect two players. Then sign in and reload.';
  let waitTimer = 0;
  async function vsWait() {
    clearInterval(waitTimer); G.mode = 'wait'; st.menu = true; show('fwait'); $('fws').hidden = !SITE || !!G.guest || !!G.onTV; const tell = t => { if (G.mode === 'wait') $('fw').textContent = t; }; tell('Connecting…');
    const late = setTimeout(() => { if (!room) tell(NOTIN); }, 9000); await roomReady; clearTimeout(late); if (G.mode !== 'wait') return; if (!room) { tell(NOTIN); return; }
    const want = Date.now(), began = performance.now(); let mate = null, dead = false; const put = o => room.presence(o).catch(() => {}); put({ role: 'vs', pts, want, with: null, lv: level, g: null, two: null });
    // looked at on every change and twice a second, so a missed update can't leave both sides waiting
    const look = () => {
      if (G.mode !== 'wait' || VS.on || dead) return; const mine = myPeer(), up = room.connected ? room.connected() : true;
      if (!mine || !up) { tell(performance.now() - began > 9000 ? (SITE ? 'Still connecting. Ask the other player to keep the game open on their screen, and check your internet.' : NOTIN) : 'Connecting…'); return; }
      const others = room.peers().filter(p => !p.sameTab && p.kind !== 'agent'), list = others.filter(p => p.presence && p.presence.role === 'vs' && typeof p.presence.want === 'number');
      tell(list.length ? 'Found them. Starting…' : SITE ? (G.onTV ? (others.some(p => p.presence && p.presence.role !== 'screen') ? 'The other phone is here. Waiting for them to tap Two players and pick how they swing.' : others.length ? 'Connected to the TV. Now scan the same code with the second phone and tap Two players.' : 'Connected, but the TV isn’t answering. Is its page still open? If it was reloaded, scan the new code.') : others.some(p => p.presence && p.presence.role !== 'screen') ? 'They’ve opened the link. Waiting for them to tap Join.' : 'Send the link. The match starts by itself when they join.') : others.length ? 'Connected. The other player has the game open but hasn’t tapped “Two players” yet.' : 'Connected. Nobody else is here yet. If they are also waiting, their phone hasn’t been let in: add their Claude email from the Share menu.');
      const p = list.filter(p => !p.presence.with || p.presence.with === mine).sort((a, b) => (b.presence.with === mine) - (a.presence.with === mine) || a.presence.want - b.presence.want || (a.peer < b.peer ? -1 : 1))[0];
      if ((p && p.peer) !== (mate || undefined)) { mate = p ? p.peer : null; put({ with: mate }); }
      if (p && p.presence.with === mine) { const ts = l => (LV[l] || LV.easy).ts; clearInterval(waitTimer); { const q = p.presence.pts; if (okPts(q) && (q[1] > pts[1] || (q[1] === pts[1] && p.peer < mine))) pts = q.slice(); drawPts(); } VS.start(mine < p.peer, [mine, p.peer].sort().join() + ':' + Math.max(want, p.presence.want) + Math.min(want, p.presence.want), Math.min(LV[level].ts, ts(p.presence.lv)), g => put({ g })); }
    };
    if (unsub) unsub(); unsub = room.onPeers(ch => {
      if (!VS.on) return look(); const p = ch.peers.find(p => p.peer === mate); if (p && p.presence) VS.got(p.presence.g);
      if (ch.left.some(p => p.peer === mate) || (p && p.presence.with !== myPeer() && performance.now() - VS.began > 1500)) VS.gone('The other player left.');
    }, e => { dead = true; if (VS.on) VS.gone('The connection dropped.'); else tell(e && e.code === 'not_granted' ? NOTIN : 'The connection dropped. Reload the page and try again.'); });
    waitTimer = setInterval(look, 500); look();
  }
  VS.gone = why => { VS.stop(); G.mode = 'over'; R.phase = 'idle'; $('ot').textContent = 'Match ended'; $('os').textContent = G.score.join('–'); $('ob').textContent = why; $('again').hidden = true; show('over'); if (room) room.presence({ with: null, role: 'idle', g: null }).catch(() => {}); };

  /* one TV, two paddles: the page holds two courts side by side and passes each phone to its own half */
  const SEAT = parent !== window && /^#p[12]$/.test(location.hash) ? +location.hash[2] : 0;
  function padIn(p) {
    if (p.f && num(p.f.a, 2) && num(p.f.v, 2)) { G.control = 'touch'; F.at = { u: clamp(p.f.a[0], -3, 3), w: clamp(p.f.a[1], -3, 3) }; F.v = V(clamp(p.f.v[0], -20, 20), clamp(p.f.v[1], -20, 20), 0); F.on = !!p.f.o; if (!F.on && F.was) F.off = performance.now(); F.was = F.on; F.dip = clamp(+p.f.d || 0, 0, 1); F.bend = clamp(+p.f.b || 0, -1, 1); F.t = performance.now(); if (num(p.f.w, 2)) { WR.tx = clamp(p.f.w[0], -1, 1); WR.ty = clamp(p.f.w[1], -1, 1); } }
    else if (num(p.q, 4)) G.control = 'remote'; if (typeof p.t === 'number' && isFinite(p.t)) { const n = performance.now(), o = n - p.t; if (NET.off == null || Math.abs(o - NET.off) > 3000) NET.off = o; else if (p.t < NET.st) return; NET.off = Math.min(NET.off + .02, o); NET.st = p.t; NET.at = p.t + NET.off; } else NET.at = performance.now();
    if (num(p.w, 3)) NET.w = V(...p.w); if (num(p.l, 3)) NET.lin = V(...p.l);
    if (NET.pz == null) NET.pz = p.pz || 0; else if ((p.pz || 0) !== NET.pz) { NET.pz = p.pz || 0; if (G.mode === 'play') $('pause').click(); }
    if (num(p.q, 4) && num(p.v, 3) && num(p.b, 4)) { NET.q.set(...p.q).normalize(); NET.base.set(...p.b).normalize(); NET.v = V(...p.v); if (num(p.o, 3)) NET.pos = V(clamp(p.o[0], -.6, .6), clamp(p.o[1], -.45, .5), clamp(p.o[2], -.6, .4)); NET.t = performance.now(); if (num(p.k, 3) && p.kn !== NET.kn) { NET.kn = p.kn; const k = V(...p.k); if (power(k) > 1) NET.peak = k; } }
    if (NET.tap == null) NET.tap = p.tap; else if (p.tap !== NET.tap) { NET.tap = p.tap; if (G.mode === 'pause') $('resume').click(); else if (G.mode === 'over') $('again').click(); else toss(); }
  }
  const SP = { fr: [], up: [], pads: [null, null], say: {}, live: false };
  async function beSplit() {
    audio(); await roomReady; if (!room) { $('tvs').textContent = 'This screen can’t connect. Open the game signed in to claude.ai in a web browser.'; return; }
    G.mode = 'split'; document.body.classList.add('split'); show('swait'); SP.fr = [1, 2].map(i => { const f = document.createElement('iframe'); f.title = 'Player ' + i; f.allow = 'autoplay'; f.src = 'court.html#p' + i; $('halves').appendChild(f); return f; }); $('halves').hidden = false;
    room.presence({ role: 'tv', cue: '', two: {} }); const post = (i, m) => SP.fr[i].contentWindow.postMessage({ ld: 1, ...m }, '*');
    const tell = () => { const two = {}; SP.pads.forEach((p, i) => { if (p) two[p] = { i: i + 1, ...(SP.say[i] || { cue: SP.pads.every(Boolean) ? 'Get ready' : 'Waiting for the other player' }) }; }); room.presence({ role: 'tv', two }); [0, 1].forEach(i => $('sp' + (i + 1)).textContent = `Player ${i + 1}: ${SP.pads[i] ? 'connected' : 'waiting for a phone'}`); };
    const go = () => { if (!SP.live && SP.pads.every(Boolean) && SP.up[0] && SP.up[1]) { SP.live = true; $('swait').hidden = true; [0, 1].forEach(i => post(i, { k: 'go', host: !i, lv: level, mid: 's' + Date.now() })); } };
    addEventListener('message', e => { const i = SP.fr.findIndex(f => f.contentWindow === e.source), d = e.data; if (i < 0 || !d || !d.ld) return; if (d.k === 'up') { SP.up[i] = true; go(); } else if (d.k === 'vs') post(1 - i, { k: 'vs', g: d.g }); else if (d.k === 'say') { SP.say[i] = { cue: d.cue, s: d.s, b: d.b }; tell(); } });
    if (unsub) unsub(); unsub = room.onPeers(ch => { let ch2 = false; for (const p of ch.left) { const i = SP.pads.indexOf(p.peer); if (i >= 0) { SP.pads[i] = null; ch2 = true; } }
      for (const p of ch.peers) if (!p.sameTab && p.presence && p.presence.role === 'pad' && p.presence.ready) { let i = SP.pads.indexOf(p.peer); if (i < 0) { i = SP.pads.indexOf(null); if (i < 0) continue; SP.pads[i] = p.peer; ch2 = true; } if (SP.live) post(i, { k: 'pad', p: p.presence }); }
      if (ch2) { tell(); go(); } }, () => { $('swait').hidden = false; $('sp1').textContent = 'The connection dropped. Reload this page.'; }); tell();
  }
  function seatUp() {
    if (S.stub) {
      G.stop = true; document.body.classList.add('tv', 'seat'); G.control = 'remote'; G.mode = 'wait'; show('none'); try { ac = parent.LD.ac(); if (ac && SEAT === 1) sound(); } catch (e) {} if (SEAT === 2) mute = true;
      VS.names = ['You', 'Rival']; G.padIn = padIn; G.go = (o, put) => { G.control = o.ctl === 'touch' ? 'touch' : 'remote'; level = LV[o.lv] ? o.lv : 'easy'; assist = AS[o.as] ? o.as : 'full'; pts = [o.to, 1]; VS.start(o.host, 'tv', o.ts, put); };
      G.foeQ = fq; G.meF = () => G.control === 'touch' ? me.f : 0; G.setTo = n => { pts = [n, 1]; }; G.look = () => ({ cue: G.mode === 'pause' ? 'Paused' : G.mode === 'over' ? '' : $('cue').textContent, m: [says, lastSay[0], lastSay[1], G.won || 0], ot: $('ot').textContent, ob: $('ob').textContent, i: $('inc').textContent, sh: $('shot').classList.contains('on') ? $('shot').innerText.slice(0, 90) : '' });
      parent.LD.seatReady(SEAT - 1, G); return;
    }
    document.body.classList.add('tv', 'seat'); G.control = 'remote'; G.mode = 'wait'; show('none'); try { if (parent.LD && parent.LD.ac) ac = parent.LD.ac(); if (ac) sound(); } catch (e) {} if (SEAT === 2) mute = true;
    VS.names = ['P' + SEAT, 'P' + (3 - SEAT)]; let lk = '';
    addEventListener('message', e => { const d = e.data; if (e.source !== parent || !d || !d.ld) return; if (d.k === 'go') { level = LV[d.lv] ? d.lv : 'easy'; VS.start(d.host, 'split', LV[level].ts, g => parent.postMessage({ ld: 1, k: 'vs', g }, '*')); } else if (d.k === 'vs') VS.got(d.g); else if (d.k === 'pad') padIn(d.p); });
    setInterval(() => { const c = G.mode === 'over' ? 'Tap to play again' : G.mode === 'pause' ? 'Tap to resume' : $('cue').textContent, k = c + G.score + NET.buzz; if (k !== lk) { lk = k; parent.postMessage({ ld: 1, k: 'say', cue: c, s: G.score.slice(), b: NET.buzz }, '*'); } }, 120); parent.postMessage({ ld: 1, k: 'up' }, '*');
  }
  G.myId = () => myPeer(); G.tap = () => { tapN++; };
  G.sendNow = () => { if (SITE) padSend(true); };
  const begin = () => { if (G.friend && G.onTV) sitePad(); else if (G.friend) vsWait(); else startMatch(); };
  /* ---------- links: one code per room, made when it is first needed ---------- */
  const url = (k) => `${location.origin}${location.pathname.replace(/index\.html$/, '')}?${k}=${G.code}`;
  function answer() { if (room && room.onFast) room.onFast((from, d) => { if (d && d.ping && G.mode === 'pad') room.fast({ pong: d.ping }); }); }
  function enter(code) { if (!SITE) return; if (G.code !== code || !room) { G.code = code; room = SITE.join(code); roomReady = Promise.resolve(); answer(); } }
  function needRoom() { if (!SITE) return; if (!G.code) { const a = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(6)); enter([...r].map(x => a[x % a.length]).join('')); } else enter(G.code); }
  function invite(box, k, text) {
    const u = url(k), q = $(box + 'q'); $(box + 'u').textContent = u.replace(/^https?:\/\//, ''); $(box + 'u').href = u; if (window.qrcode) { const c = qrcode(0, 'M'); c.addData(u); c.make(); q.innerHTML = c.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
    $(box + 's').onclick = async () => { try { if (navigator.share) { await navigator.share({ title: 'Loop Drive', text, url: u }); return; } } catch (e) { if (e && e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(u); $(box + 's').textContent = 'Link copied'; } catch (e) { $(box + 's').textContent = 'Press and hold the link'; } };
  }
  /* what another screen needs to draw this match: sent only while one is watching */
  let pingN = 0, pingT = 0, castOn = false, castT = 0, says = 0; const lastSay = ['', ''];
  const other = (s, f, hnd, hq, hf, ball) => { const pad = flip(hnd), h = flip(s.pad); return { st: { pad, padQ: HALF.clone().multiply(hq), body: pad.x - .04 - .36 * hf, ball: { p: flip(ball.p), v: flip(ball.v), w: flip(ball.w), show: ball.show }, menu: false, ts: s.ts, shake: 0, kick: 0, hitP: V(), hitK: 0, near: false, hold: s.fhold, fhold: s.hold }, foe: { hand: h, q: HALF.clone().multiply(s.padQ), x: clamp(h.x - .03 + .47 * f, -1.5, 1.6), z: Math.min(-1.78, h.z - .46), f } }; };
  const qa = q => [q.x, q.y, q.z, q.w].map(r3);
  function cast() {
    if (!SITE || !room || (VS.on && !VS.host)) return; const now = performance.now(); if (now - castT < 15) return; const tv = room.peers().find(p => p.presence && p.presence.role === 'screen'); if (!tv) return; castT = now; if (tv.presence.pg !== pingN) { pingN = tv.presence.pg; pingT = now; }
    if (!/^(play|pause|over|calib2|turn)$/.test(G.mode) || (G.mode === 'over' && $('again').hidden)) { if (castOn) { castOn = false; room.presence({ s: null }); } return; } castOn = true;   // until a match is on, the big screen keeps showing the code
    const c = G.mode === 'over' ? $('ot').textContent + '  ' + $('os').textContent : G.mode === 'pause' ? 'Paused' : G.mode === 'play' ? G.cueT : 'Get ready';
    room.presence({ s: { t: Math.round(now), pe: pingN || 0, ph: Math.round(now - pingT), ls: R.last, p: arr(st.pad), q: qa(st.padQ), f: G.control === 'touch' ? r3(me.f) : 0, b: r3(st.body), h: arr(foe.hand), hq: qa(fq), hf: r3(foe.f), x: r3(foe.x), z: r3(foe.z), bp: arr(B.p), bv: arr(B.v), bw: arr(B.w).map(Math.round), on: B.show && !st.menu ? 1 : 0, sc: G.score, sv: G.server, ph: R.phase, nm: S.names && !S.two ? S.names : ['You', OPP()], vs: VS.on ? 1 : 0, c, m: [says, lastSay[0], lastSay[1], G.won || 0], i: $('inc').textContent, ts: st.ts, bn: G.bn || 0 } });
  }
  /* this page as the big screen */
  function beScreen(code) {
    if (!code) { needRoom(); code = G.code; const u = url('on'), c = qrcode(0, 'M'); c.addData(u); c.make(); $('swq').innerHTML = c.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); $('swq').hidden = false; $('swu').textContent = u.replace(/^https?:\/\//, ''); $('swh').textContent = 'Scan to play'; $('swp').textContent = 'One player: scan with your phone. Two players: scan with both.'; }
    enter(code); G.view = { nm: ['You', 'Kai'], vs: false }; document.body.classList.remove('blind'); document.body.classList.add('screen'); G.mode = 'view'; show('swatch'); G.two = true; S.big(true); layout(); room.presence({ role: 'screen' }); fsButton(); awake(); addEventListener('pointerdown', () => audio(), { once: true });
  }
  // A laptop, tablet or TV that opens the plain link is asked straight away whether it is the big screen
  const isBig = () => /Tizen|Web0S|WebOS|SMART-?TV|SmartTV|HbbTV|BRAVIA|AFT[A-Z]|GoogleTV|Android TV|CrKey|NetCast|VIDAA|Roku/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) >= 700;
  const FS = document.documentElement, canFs = () => !!(FS.requestFullscreen || FS.webkitRequestFullscreen), inFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement), goFs = () => { try { const p = (FS.requestFullscreen || FS.webkitRequestFullscreen).call(FS); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
  function fsButton() { $('fs').hidden = !G.view || !canFs() || inFs(); }
  function awake() { try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {} }
  if (SITE) {
    $('bgo').onclick = () => { audio(); if (canFs()) goFs(); try { history.replaceState(null, '', '?tv=1'); } catch (e) {} beScreen(''); }; $('bhere').onclick = menu; $('fs').onclick = () => { audio(); goFs(); };
    for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { fsButton(); setTimeout(layout, 60); }); addEventListener('keydown', e => { if (G.view && /^f$/i.test(e.key) && canFs() && !inFs()) goFs(); });
    let still = 0; addEventListener('pointermove', () => { document.body.classList.remove('idle'); clearTimeout(still); still = setTimeout(() => document.body.classList.add('idle'), 2500); }); document.addEventListener('visibilitychange', () => { if (!document.hidden && G.view) awake(); });
  }
  if (SITE) { let l = 'wire'; try { l = localStorage.ld_link || l; } catch (e) {} const link = a => { G.tvDelay = a === 'air' ? .13 : .04; try { localStorage.ld_link = a; } catch (e) {} for (const b of document.querySelectorAll('button[data-k]')) b.setAttribute('aria-pressed', b.dataset.k === a); }; for (const b of document.querySelectorAll('button[data-k]')) b.onclick = () => link(b.dataset.k); link(l); }
  let vs_ = null, vAt = 0, vMsg = 0, vBn = 0;
    // ahead in time by t seconds; it waits at a paddle rather than guess whether the ball was hit
  function fly(b, t, src) { const lim = b.v.z > 0 ? (src.ls === 1 ? src.p[2] + .06 : 9) : (src.ls === 0 ? src.h[2] - .06 : -9); let n = Math.max(1, Math.ceil(t * 240)); const h = t / n; for (; n > 0; n--) { if (b.v.z > 0 ? b.p.z > lim && b.p.z < lim + .5 : b.p.z < lim && b.p.z > lim - .5) return; P.step(b, h); } }
  function track(v, key, p, q, t, fresh, lead, dt, cur, curQ) {
    const o = v[key] || (v[key] = { p, v: V(), t, at: 0 }); if (fresh) { const d = (t - o.t) / 1000; if (d > .004 && d < .25) { const u = mul(add(p, o.p, -1), 1 / d); o.v = P.len(u) > 14 ? V() : lerp(o.v, u, .55); } else if (d >= .25 || d < 0) o.v = V(); o.p = p; o.t = t; o.at = 0; } else o.at += dt;
    const go = Math.min(.075, lead + (key === 'far' ? o.at : 0)), k = 1 - Math.exp(-dt * 48); curQ.slerp(new TH.Quaternion(...q).normalize(), k); return lerp(cur, add(o.p, mul(o.v, go)), k);
  }
  function netLine(v, now, dt) { v.ft = (v.ft || .016) * .95 + dt * .05; if (now - (v.nl || 0) < 700) return; v.nl = now; const r = room._road ? room._road() : {}, ms = Math.round((v.T.ow + v.T.d / 1000) * 1000), t = `${Math.round(1 / v.ft)} fps · ${r.far ? 'relay' : 'direct'} ${ms} ms` + (r.far ? ' · For less delay, put both phones on this Wi‑Fi' : ''); if ($('net').textContent !== t) $('net').textContent = t; }
  /* Two phones on this screen: the whole match is played here. Two pictureless copies of the game, one per player, step
     together inside this page's own frame, so a hit crosses the table with no network in between. All that travels is the paddles. */
  const TW = { fr: [], g: [null, null], pads: [null, null], seen: [0, 0], n: [0, 0], live: false, L: .015, two: '', at: 0, pg: 0 };
  G.seatReady = (i, s) => { TW.g[i] = s; }; G.TW = TW;
  function seatsUp() { if (TW.fr.length) return; const v = (/\?v=\d+/.exec(document.querySelector('script[src*="game.js"]').src) || [''])[0]; TW.fr = [1, 2].map(i => { const f = document.createElement('iframe'); f.title = 'Player ' + i; f.style.display = 'none'; f.setAttribute('aria-hidden', 'true'); f.src = 'seat.html' + v + '#p' + i; document.body.appendChild(f); return f; }); }
  function seatsDown() { TW.fr.forEach(f => f.remove()); Object.assign(TW, { fr: [], g: [null, null], live: false, two: '' }); if (room) room.presence({ two: null }); G.view.vs = false; vs_ = null; S.names = null; st.menu = true; $('cue').textContent = ''; show('swatch'); }
  function fastIn(from, d) { if (!G.view || !d) return; if (d.pong) { const w = (performance.now() - d.pong) / 2000; if (w >= 0 && w < 1) { TW.rt = Math.min((TW.rt || 1) + .001, w); TW.L += (TW.rt - TW.L) * .3; } return; } const i = TW.pads.indexOf(from); if (i < 0 || !(d.n > TW.n[i] || d.n < TW.n[i] - 300)) return; TW.n[i] = d.n; TW.seen[i] = performance.now(); if (TW.live) TW.g[i].padIn(d); }
  function seatTick(dt) {      // true while a two-phone match is on
    if (!room || !room.fast) return false; const now = performance.now(), all = room.peers().filter(p => !p.sameTab && p.presence && p.presence.role === 'pad'), has = p => all.some(q => q.peer === p);
    for (let i = 0; i < 2; i++) if (TW.pads[i] && !has(TW.pads[i])) { TW.pads[i] = null; if (TW.live) { seatsDown(); return false; } } for (const p of all) if (!TW.pads.includes(p.peer)) { const i = TW.pads.indexOf(null); if (i >= 0) { TW.pads[i] = p.peer; TW.n[i] = 0; TW.seen[i] = now; } }
    if (all.length) seatsUp(); if (now - TW.pg > 400 && all.length) { TW.pg = now; room.fast({ ping: now }); }
    const [A, B_] = TW.g; if (!TW.live) { if (!A || !B_ || TW.pads.includes(null)) return false;
      const P_ = TW.pads.map(p => all.find(q => q.peer === p).presence), ts = Math.min(...P_.map(p => (LV[p.lv] || LV.easy).ts)); TW.live = true; TW.over = false; for (const p of P_) if (okPts(p.pts) && p.pts[1] > pts[1]) { pts = p.pts.slice(); drawPts(); }
      const o = i => ({ host: !i, lv: P_[i].lv, as: P_[i].as, ctl: P_[i].ctl, to: pts[0], ts }); A.go(o(0), m => B_.VS.got(m)); B_.go(o(1), m => A.VS.got(m)); G.view.vs = true; G.view.nm = ['Player 1', 'Player 2']; People.shirtName('RIVAL'); show(''); $('pause').hidden = $('re').hidden = $('tvw').hidden = wp.hidden = true; layout(); vMsg = 0; }
    // both halves in small equal steps, so neither ever gets ahead
    for (const s of TW.g) { s.NET.lead = TW.L + .006; s.extra = TW.L + Math.max(0, G.tvDelay - .04); if (s.pts()[0] !== pts[0]) s.setTo(pts[0]); s.VS.heard = 1e15; } const n = Math.max(1, Math.round(dt / .0084)); for (let i = 0; i < n; i++) { A.tick(dt / n); B_.tick(dt / n); }
    TW.pads.forEach((p, i) => { if (now - TW.seen[i] > 2500 && A.mode === 'play') TW.g[i].quiet = true, A.pauseIt(); });
    const a = A.st, b = B_.st, la = A.look(), md = A.mode; st.menu = false;
    if (A.score.join() !== G.score.join() || A.server !== G.server || !TW.at) { G.score = A.score.slice(); G.server = A.server; $('s0').textContent = G.score[0]; $('s1').textContent = G.score[1]; $('p0').classList.toggle('srv', !G.server); $('p1').classList.toggle('srv', !!G.server); S.names = ['Player 1', 'Player 2']; S.drawBoard(G.score[0], G.score[1], ''); }
    if (la.m[0] !== vMsg) { vMsg = la.m[0]; const t = la.m[1]; $('ma').textContent = /point$/.test(t) ? `Player ${la.m[3] ? 2 : 1}’s point` : t; $('mb').textContent = la.m[2]; const m = $('msg'); m.classList.remove('go'); void m.offsetWidth; m.classList.add('go'); }
    const c = md === 'over' ? `Player ${G.score[0] > G.score[1] ? 1 : 2} wins ${Math.max(...G.score)}–${Math.min(...G.score)}. Tap Play again on a phone` : md === 'pause' ? 'Paused. Resume on a phone' : ''; if ($('cue').textContent !== c) $('cue').textContent = c; document.body.classList.toggle('told', !!c);
    if (now - TW.at > 80) { TW.at = now; const two = {}; TW.pads.forEach((p, i) => { const s = TW.g[i], l = s.look(); two[p] = { i: i + 1, md: s.mode, s: s.score, sv: s.server, cue: l.cue, m: l.m, ot: l.ot, ob: l.ob }; }); const k = JSON.stringify(two); if (k !== TW.two) { TW.two = k; room.presence({ two }); } }
    // draw: each player's own view, with the other player's real paddle across the table
    R.phase = A.R.phase; T0 += dt; const Qc = q => new TH.Quaternion(q.x, q.y, q.z, q.w), own = s => ({ ...s, padQ: Qc(s.padQ), ts: 1 }), va = VWS[0] = Object.assign(VWS[0] || {}, own(a)), vb = VWS[1] = Object.assign(VWS[1] || {}, own(b)), opp = (s, o, me_) => ({ hand: flip(o.pad), q: HALF.clone().multiply(Qc(o.padQ)), x: s.foe.x, z: s.foe.z, f: me_ });
    seatLine(now, dt); if (S.two) { halves(); S.pair({ st: va, foe: opp(A, b, B_.meF()) }, { st: vb, foe: opp(B_, a, A.meF()) }, dt, T0, 0); } else { const f = opp(A, b, B_.meF()); S.foeBall = va.fhold ? va.ball.p : null; S.poseFoe(new TH.Vector3(f.hand.x, f.hand.y, f.hand.z), f.q, f.x, f.z, f.f, va.ball.p, dt, T0); S.frame(va, dt, T0); }
    return true;
  }
  const VWS = []; function seatLine(now, dt) { TW.ft = (TW.ft || .016) * .95 + dt * .05; if (now - (TW.nl || 0) < 700) return; TW.nl = now; const far = TW.pads.some(p => !room.isDirect(p)), t = `${Math.round(1 / TW.ft)} fps · ${far ? 'relay' : 'direct'} ${Math.round(TW.L * 1000)} ms` + (far ? ' · For less delay, put both phones on this Wi‑Fi' : ''); if ($('net').textContent !== t) $('net').textContent = t; }
  function viewTick(dt) {
    if (room && room.onFast && !TW.on) { TW.on = true; room.onFast(fastIn); } if (seatTick(dt)) return;
    const v = G.view, src = room.peers().map(p => !p.sameTab && p.presence && p.presence.role !== 'screen' && p.presence.s).filter(Boolean).sort((a, b) => b.vs - a.vs)[0], now = performance.now(); T0 += dt;
    { if (!$('swq').hidden && !$('swatch').hidden) { const L = room.peers().filter(p => !p.sameTab && p.presence && p.presence.role !== 'screen'), w = L.filter(p => p.presence.role === 'pad').length, t = !L.length ? (room.connected() ? 'Waiting for a phone to scan' : 'Connecting…') : L.length === 1 ? (w ? 'Phone 1 is ready. Scan with the second phone' : '1 phone connected. Choose on the phone') : w > 1 ? 'Starting…' : w ? 'Phone 1 is ready. On the other phone, tap Two players' : L.length + ' phones connected. Tap Two players on both'; if ($('sws').textContent !== t) $('sws').textContent = t; } }
    v.off = src ? 0 : (v.off || 0) + dt; if ($('swatch').hidden && v.off > (room.peers().some(p => !p.sameTab) ? 1.2 : .2)) { show('swatch'); v.drawn = 0; vs_ = null; }
    if (!src || !num(src.p, 3) || !num(src.q, 4) || !num(src.h, 3) || !num(src.hq, 4) || !num(src.bp, 3) || !num(src.bv, 3) || !num(src.bw, 3)) { st.menu = true; S.poseFoe(new TH.Vector3(foe.hand.x, foe.hand.y, foe.hand.z), fq, foe.x, foe.z, foe.f, V(.2, 1.4, 1), dt, T0); S.frame(st, dt, T0); return; }
    // How old is this news? The quickest message so far shows the clock difference, the ping shows the trip, and what's left is hold-up on the way.
    if (now - (v.pt || 0) > 300) { v.pt = now; room.presence({ pg: Math.round(now) }); }
    const T = v.T || (v.T = { off: 1e15, ow: .02, d: 0, f: 0 }), fresh = src !== vs_; if (fresh) { vs_ = src; if (typeof src.t === 'number') { const o = now - src.t; if (Math.abs(o - T.off) > 3000) T.off = o; T.off = Math.min(T.off + .05, o); T.d += (o - T.off - T.d) * .1; if (src.pe && src.pe !== v.pe) { v.pe = src.pe; const w = clamp((now - src.pe - (+src.ph || 0) - 14) / 2000, .002, .3); T.rt = Math.min((T.rt || 1) + .002, w); T.ow += (T.rt - T.ow) * .3; } } }
    const lead = clamp((now - (+src.t || now) - T.off) / 1000, 0, .15) + T.ow + G.tvDelay, n = Array.isArray(src.nm) ? src.nm.map(x => String(x).slice(0, 12)) : v.nm;
    if (!!src.vs !== v.vs || n.join() !== v.nm.join() || $('hud').hidden) { v.vs = !!src.vs; v.nm = n; show(''); $('pause').hidden = $('re').hidden = $('tvw').hidden = wp.hidden = true; layout(); }
    // paddles: each straight from its own phone, carried forward along its movement
    const near = track(v, 'near', V(...src.p), src.q, +src.t, fresh, lead, dt, st.pad, st.padQ); st.menu = !src.on; st.pad = near; st.body += ((+src.b || 0) - st.body) * (1 - Math.exp(-dt * 14)); st.ts = 1; const gst = src.vs && room.peers().find(p => !p.sameTab && p.presence && p.presence.role === 'vs' && !p.presence.s && p.presence.g), gg = gst && gst.presence.g;
    if (gg && num(gg.h, 3) && num(gg.q, 4)) { const nw = gg !== v.gg; v.gg = gg; const hq = HALF.clone().multiply(new TH.Quaternion(...gg.q).normalize()); foe.hand = track(v, 'far', flip(vec(gg.h)), [hq.x, hq.y, hq.z, hq.w], +gg.c, nw, T.ow + G.tvDelay, dt, foe.hand, fq); } else foe.hand = track(v, 'far', V(...src.h), src.hq, +src.t, fresh, lead, dt, foe.hand, fq);
    { const k = 1 - Math.exp(-dt * 18); foe.f += ((+src.hf || 0) - foe.f) * k; foe.x += ((+src.x || 0) - foe.x) * k; foe.z += ((+src.z || -2.1) - foe.z) * k; }
    // ball: this screen runs the real physics itself, so it moves on every frame and is drawn where it is now, not where it was
    B.show = !!src.on; const held = src.ph === 'serve', ts = clamp(+src.ts || 1, .3, 1); if (fresh || !v.b) {
      const b = { p: V(...src.bp), v: V(...src.bv), w: V(...src.bw) }; if (!held) fly(b, Math.min(lead, .2) * ts, src); if (v.b) { if (!v.held) fly(v.b, dt * ts, src); const e = add(add(v.b.p, v.er || V()), b.p, -1); v.er = held !== v.held || P.len(e) > .9 ? V() : e; } v.b = b; v.held = held;
    } else if (!held) fly(v.b, dt * ts, src); v.er = mul(v.er || V(), Math.exp(-dt * 16)); B.p = add(v.b.p, v.er); B.v = v.b.v; B.w = v.b.w; if (B.p.y < .02) B.p.y = .02;
    netLine(v, now, dt);
    if (num(src.sc, 2) && (src.sc.join() !== G.score.join() || src.sv !== G.server || !v.drawn)) { G.score = src.sc.slice(); G.server = src.sv ? 1 : 0; v.drawn = 1; $('s0').textContent = G.score[0]; $('s1').textContent = G.score[1]; $('p0').classList.toggle('srv', !G.server); $('p1').classList.toggle('srv', !!G.server); S.drawBoard(G.score[0], G.score[1], ''); }
    if (Array.isArray(src.m) && src.m[0] !== vMsg) { vMsg = src.m[0]; const t = String(src.m[1]).slice(0, 40); $('ma').textContent = v.vs && /point$/.test(t) ? `Player ${src.m[3] ? 2 : 1}’s point` : t; $('mb').textContent = String(src.m[2]).slice(0, 80); const m = $('msg'); m.classList.remove('go'); void m.offsetWidth; m.classList.add('go'); cheer(.4); }
    if (src.bn !== vBn) { vBn = src.bn; tock(900, .25, .05, .25, B.p.x); }
    R.phase = String(src.ph); st.hold = !G.server && (R.phase === 'serve' || (R.phase === 'toss' && B.v.y > 2.3)); st.fhold = !!G.server && (R.phase === 'serve' || (/^f/.test(R.phase) && B.v.y > 2.2)); S.foeBall = st.fhold ? B.p : null; $('cue').textContent = v.vs ? '' : String(src.c || '').slice(0, 60); $('inc').textContent = v.vs ? '' : String(src.i || '').slice(0, 60);
    if (S.two && !st.menu) { const a = { st, foe: { hand: foe.hand, q: fq, x: foe.x, z: foe.z, f: foe.f } }; halves(); S.pair(a, other(st, +src.f || 0, foe.hand, fq, foe.f, B), dt, T0, 0); return; }
    S.poseFoe(new TH.Vector3(foe.hand.x, foe.hand.y, foe.hand.z), fq, foe.x, foe.z, foe.f, B.p, dt, T0); S.frame(st, dt, T0);
  }
  function halves() { const host = G.view ? true : VS.host, s = R.phase === 'serve' ? (host ? G.server : 1 - G.server) : -1; $('h1').textContent = 'Player 1' + (s === 0 ? ': your serve' : ''); $('h2').textContent = 'Player 2' + (s === 1 ? ': your serve' : ''); }
  if (SITE) {
    $('fr').querySelector('p').textContent = 'Send this link to anyone. They open it, tap Join, and you’re playing. No account or app needed.'; $('mtv').textContent = 'Use another screen'; $('mtv').onclick = () => { needRoom(); invite('sc', 'screen', 'Open this on the TV screen'); if (room) room.presence({ role: 'solo' }); show('scr2'); };
    $('scb').onclick = menu; const pick = two => { $('onk').hidden = two;  G.friend = two; G.want = false; $('ont').hidden = $('onh').hidden = true; $('onc').hidden = false; }; $('on1').onclick = () => pick(false); $('on2').onclick = () => pick(true);
    $('onm').onclick = () => startMotion($('onm')); $('onf').onclick = startTouch; $('tvu').textContent = (location.host + location.pathname).replace(/index\.html$/, '').replace(/\/$/, ''); 
  }
  $('friend').onclick = () => { if (!SITE) { show('fr'); return; } needRoom(); $('inv').hidden = false; invite('in', 'play', 'Play table tennis with me'); room.presence({ role: 'host' }); show('fr'); }; $('frm').onclick = () => { G.friend = true; G.want = false; startMotion($('frm')); }; $('frt').onclick = () => { G.friend = true; startTouch(); }; $('frb').onclick = () => { if (room) room.presence({ role: 'idle', with: null, g: null }).catch(() => {}); menu(); }; $('fwb').onclick = () => { if (G.onTV) $('om').onclick(); else $('frb').onclick(); };
  $('fws').onclick = () => $('ins').onclick();
  $('tvtwo').onclick = beSplit; $('swb').onclick = () => location.reload();
  let lastRaw = null;
  function calibTick(dt) {
    if (!M.raw) return; const mv = lastRaw ? lastRaw.angleTo(M.raw) / Math.max(dt, .001) : 9; lastRaw = M.raw.clone();
    const up = Math.abs(new TH.Vector3(0, 0, 1).applyQuaternion(M.raw).y) < .88; $('ct').textContent = !up ? 'Stand the phone up' : mv > .7 ? 'Hold it still' : 'Hold it there'; G.cal = clamp(G.cal + (up && mv < .7 ? dt / 1.3 : -dt * 1.5), 0, 1); $('cb').style.width = G.cal * 100 + '%';
    if (G.cal >= 1) { calibrate(); buzz(30); if (G.mode === 'calib2' && G.asPad && SITE) { G.mode = 'pad'; document.body.classList.add('blind'); PO.was = ''; show(''); } else if (G.mode === 'calib2') { VS.send({ k: 'rs' }); G.mode = 'play'; G.hold = G.t + .3; show(''); } else if (G.asPad) padReady(); else begin(); }
  }

  $('go').onclick = () => { G.want = false; startMotion($('go')); }; $('touch').onclick = $('nt').onclick = () => { G.want = false; startTouch(); }; $('nb').onclick = menu; $('ctouch').onclick = () => { if (G.asPad) { menu(); return; } startTouch(); };
  $('again').onclick = () => { if (G.mode === 'pad') { tapN++; return; } if (!SEAT) audio(); if (VS.on) { if (G.mode === 'over') { VS.send({ k: 'again', to: pts[0] }); VS.round(); } } else startMatch(); }; $('om').onclick = $('pm').onclick = () => { menu(); if (G.onTV && SITE && room) { room.presence({ role: 'solo', with: null, g: null, s: null }); $('ont').hidden = $('onh').hidden = false; $('onc').hidden = true; show('on'); } };
  $('pause').onclick = () => { if (G.mode === 'pad') { PO.pz++; return; } if (G.mode === 'play') { G.mode = 'pause'; show('paused'); VS.send({ k: 'pz' }); } }; $('resume').onclick = () => { if (G.mode === 'pad') { tapN++; return; } if (!SEAT) audio(); VS.send({ k: 'rs' }); G.mode = 'play'; G.hold = G.t + .3; show(''); };
  $('re').onclick = $('pr').onclick = () => { if (G.control === 'motion') { if (G.mode === 'play') VS.send({ k: 'pz' }); G.mode = 'calib2'; G.cal = 0; show('calib'); } }; 
  for (const b of document.querySelectorAll('button[data-l]')) b.onclick = () => pickLevel(b.dataset.l); for (const b of document.querySelectorAll('button[data-a]')) b.onclick = () => pickAssist(b.dataset.a);
  $('link').textContent = LINK.replace('https://', ''); $('link').href = LINK;
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText(LINK); $('copy').textContent = 'Link copied'; } catch (e) { $('copy').textContent = 'Press and hold the link'; } };
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'play') $('pause').click(); });
  addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 250));
  let tone = 1; try { tone = localStorage.ld_tone == null ? 1 : +localStorage.ld_tone || 0; } catch (e) {}
  function pickTone(i) { tone = clamp(i, 0, 4); S.tone(tone); try { localStorage.ld_tone = tone; } catch (e) {} document.querySelectorAll('#tones button').forEach((b, k) => b.setAttribute('aria-pressed', k === tone)); }
  $('tones').innerHTML = People.TONES.map((c, i) => `<button style="background:${c}" aria-label="Skin tone ${i + 1}"></button>`).join(''); document.querySelectorAll('#tones button').forEach((b, i) => b.onclick = () => pickTone(i));

  // slow heading drift is taken out while nothing is happening
  function drift(dt) { if (G.control !== 'motion' || !M.raw || (R.phase !== 'serve' && R.phase !== 'dead') || len(hand.v) > .8) return; let e = heading(M.raw) - M.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); if (Math.abs(e) < .14) M.yaw += e * (1 - Math.exp(-dt * .08)); }
  G.drift = drift;

  let last = 0, T0 = 0, slow = 0, frames = 0;
  G.tick = function (dt, draw = true) {
    if (G.mode === 'pad') { padTick(dt); return; } if (G.tv) tvSay();
    if (G.mode === 'split') return; if (G.view) { viewTick(dt); return; } if (G.mode === 'turn') wideTick(dt); flipGuard(dt); sensorGuard(); cast(); if (VS.on) { VS.flush(); if (!SEAT && performance.now() - VS.heard > 7000) VS.gone('Lost touch with the other player.'); }
    if (S.stub) G.freeze = 0; T0 += dt; const L = LV[level], blind = !!G.onTV && !G.view && /^(play|pause|over|calib2)$/.test(G.mode); if (blind !== !!G.blind) { G.blind = blind; document.body.classList.toggle('blind', blind); } if (G.freeze > 0) { G.freeze -= dt; if (!draw || S.two || blind) return; S.frame(st, 0, T0); return; }
    if (G.mode === 'play') { let k = dt * (VS.on ? VS.ts : L.ts); while (k > 1e-6 && G.mode === 'play') { const h = Math.min(k, 1 / 120); sim(h); k -= h; } drift(dt); if (G.shotT && G.t - G.shotT > 1.8) { G.shotT = 0; $('shot').classList.remove('on'); } }
    else { if (G.mode === 'calib') calibTick(dt); else if (G.mode === 'calib2') calibTick(dt); if (G.mode !== 'pause' && G.mode !== 'turn' && G.mode !== 'calib2' && G.mode !== 'play') { foe.base = lerp(foe.base, foeReady, .05); foeMove(dt); } }
    wk.style.transform = `translate(${WR.x * 30}px,${-WR.y * 30}px)`;
    st.shake *= Math.exp(-dt * 12); st.kick *= Math.exp(-dt * 6); st.ts = VS.on ? VS.ts : L.ts; if (!draw) return;
    st.hold = B.show && !st.menu && G.server === 0 && (R.phase === 'serve' || (R.phase === 'toss' && B.v.y > 2.3)); st.fhold = B.show && !st.menu && G.server === 1 && (R.phase === 'serve' || ((R.phase === 'fserve' || R.phase === 'ftoss') && B.v.y > 2.2));
    // the rival's hit lands where they really struck it; the picture glides there instead of jumping
    if (G.off) { G.off = mul(G.off, Math.exp(-dt * 15)); if (len(G.off) < .004) G.off = null; } st.ball = G.off ? { ...B, p: add(B.p, G.off) } : B;
    if (S.stub) return; if (blind) { S.look(st, dt, T0); return; }      // everyone is watching the TV: spend the phone on sensing and sending
    if (S.two && VS.on && !st.menu) { const me_ = { st, foe: { hand: foe.hand, q: fq, x: foe.x, z: foe.z, f: foe.f } }, them = other(st, G.control === 'touch' ? me.f : 0, foe.hand, fq, foe.f, st.ball); halves(); if (VS.host) S.pair(me_, them, dt, T0, 0); else S.pair(them, me_, dt, T0, 1); return; }
    const h = foe.hand; S.foeBall = st.fhold ? B.p : null; S.poseFoe(new TH.Vector3(h.x, h.y, h.z), fq, foe.x, foe.z, foe.f, B.show ? B.p : V(.2, 1.4, 1), dt, T0); S.frame(st, dt, T0);
  };
  function loop(t) { if (G.stop) return; requestAnimationFrame(loop); const raw = (t - last) / 1000 || .016, dt = Math.min(.05, raw); last = t; pace(raw, dt); G.tick(dt); }
  // changing the picture size wipes it, so that happens before a frame is drawn, never after
  function pace(raw, dt) {
    if (S.isBig) { const real = Math.min(.1, raw); G.fa = (G.fa || .016) * .93 + real * .07; if (++frames > 45 && G.fa > .0195 && !document.hidden) { frames = 0; if (S.lighter()) G.fa = .016; } } else if (++frames > 40) { slow = slow * .97 + dt * .03; if (slow > .0225 && !G.capped) { if (S.slower()) { slow = .016; frames = -10; } else if (frames > 200) { G.capped = true; if (slow > .0315 && slow < .0355) S.best(); } } } }
  for (const i of document.querySelectorAll('.pts input')) i.addEventListener('input', () => setPts(+i.value)); drawPts(); setInterval(syncPts, 300);
  Object.assign(G, { layout, setPts, pts: () => pts, net: () => room && room._road && room._road(), tvView, enter, VS, SP, NET, F, WR, R, hand, foe, me, M, sim, startMatch, pauseIt: () => $('pause').click(), onOri, onAcc, calibrate, toss, LV, setLevel: l => level = l, setAssist: a => assist = a, isBare: bare });

  async function boot() { await People.load(); S.init(cv); pickTone(tone); $('load').remove(); if (SEAT) { drawScore(); seatUp(); requestAnimationFrame(loop); return; } const ask = new URLSearchParams(location.search), pc = ask.get('play'), sc = ask.get('screen'), ok = c => /^[a-z0-9]{4,12}$/.test(c || ''); drawScore(); menu(); layout(); requestAnimationFrame(loop); const on = ask.get('on'); if (SITE && ask.has('tv')) beScreen(''); else if (SITE && ok(on)) { enter(on); room.presence({ role: 'solo' }); G.onTV = true; show('on'); } else if (SITE && ok(sc)) beScreen(sc); else if (SITE && ok(pc)) { G.guest = true; $('fr').querySelector('.pts').hidden = true; enter(pc); room.presence({ role: 'guest' }); $('inv').hidden = true; $('frh').textContent = 'You’re invited'; $('fr').querySelector('p').textContent = 'Someone wants to play table tennis with you. Pick how you’ll swing and the match starts.'; show('fr'); } else if (SITE && isBig()) { show('bigs'); $('bgo').focus(); } }
  try { const f = document.fonts ? Promise.race([document.fonts.load('800 60px "Saira Condensed"'), new Promise(r => setTimeout(r, 1500))]) : Promise.resolve(); f.catch(() => {}).then(() => { boot().catch(e => { $('oops').hidden = false; console.error(e); }); }); } catch (e) { boot(); }
}
