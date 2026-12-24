// Table tennis physics, SI units. x right, y up, z toward the player. Works in the page and in Node.
(function (root) {
  const T = { y: .76, hw: .7625, hl: 1.37, net: .1525, r: .02 };
  const KA = .2793;   // rho*A/2m for a 40 mm, 2.7 g ball in air at 20 C
  const G = 9.81;
  const V = (x = 0, y = 0, z = 0) => ({ x, y, z });
  const add = (a, b, k = 1) => V(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k);
  const mul = (a, k) => V(a.x * k, a.y * k, a.z * k);
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  const len = a => Math.hypot(a.x, a.y, a.z);
  const norm = a => mul(a, 1 / (len(a) || 1));
  const lerp = (a, b, k) => V(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

  // Air on the ball. Lift follows the measured curve Cl = 1/(2 + v/(r*spin)), so spin bends a slow ball a lot and a
  // fast ball less than its spin alone suggests. Drag rises a little with spin. Writes acceleration into A.
  const A = { x: 0, y: 0, z: 0 };
  function air(v, w) {
    const sp = Math.hypot(v.x, v.y, v.z), mx = w.y * v.z - w.z * v.y, my = w.z * v.x - w.x * v.z, mz = w.x * v.y - w.y * v.x, m = Math.hypot(mx, my, mz), ws = sp > 1e-6 ? m / sp : 0;   // spin across the flight
    const S = sp > 1e-6 ? T.r * ws / sp : 0, kd = KA * (.4 + .12 * Math.min(1, S)) * sp, kl = m > 1e-6 ? KA * sp * sp / (2 + sp / (T.r * ws)) / m : 0;
    A.x = -kd * v.x + kl * mx; A.y = -kd * v.y + kl * my - G; A.z = -kd * v.z + kl * mz; return A;
  }

  // Impulse between the hollow ball and a surface moving at S with outward normal n.
  // e: bounce, mu: friction, et: how much sideways stretch the surface gives back (rubber > 0)
  function contact(v, w, n, S, e, mu, et) {
    const u = add(v, S, -1), un = dot(u, n);
    if (un >= 0) return { v, w };
    const jn = -(1 + e) * un;
    const rc = mul(n, -T.r);
    const uc = add(add(u, n, -un), cross(w, rc));       // sliding speed at the contact point
    const s = len(uc);
    let dv = mul(n, jn), dw = V();
    if (s > 1e-6) {
      const jt = Math.min(mu * jn, .4 * (1 + et) * s);  // slides, or grips and rolls
      const f = mul(uc, -jt / s);
      dv = add(dv, f);
      dw = mul(cross(rc, f), 1.5 / (T.r * T.r));
    }
    return { v: add(v, dv), w: add(w, dw) };
  }

  // Moves the ball by dt. Returns null or an event: table, net, cord, floor.
  function step(b, dt) {
    const a = air(b.v, b.w), v0 = b.v; b.v = V(v0.x + a.x * dt, v0.y + a.y * dt, v0.z + a.z * dt);
    b.w = mul(b.w, 1 - .12 * dt);
    const o = b.p; b.p = V(o.x + (v0.x + b.v.x) * dt / 2, o.y + (v0.y + b.v.y) * dt / 2, o.z + (v0.z + b.v.z) * dt / 2);
    const p = b.p;
    if (o.z * p.z <= 0 && o.z !== p.z && Math.abs(p.x) < T.hw + .15 && p.y > T.y - .02) {
      const over = p.y - T.r - (T.y + T.net);
      if (over < 0) {
        const dir = Math.sign(b.v.z);
        if (over > -.03) {                               // clips the tape and climbs over
          b.v = V(b.v.x * .7, Math.max(.75, Math.abs(b.v.y) * .35), b.v.z * .42);
          b.w = mul(b.w, .4); p.y = T.y + T.net + T.r + .001; p.z = dir * .002;
          return 'cord';
        }
        p.z = -dir * (T.r + .004);
        b.v = V(b.v.x * .25, b.v.y * .3, -b.v.z * .07); b.w = mul(b.w, .2);
        return 'net';
      }
    }
    if (b.v.y < 0 && p.y - T.r <= T.y && o.y - T.r >= T.y - .03 && Math.abs(p.x) <= T.hw && Math.abs(p.z) <= T.hl) {
      // back up to the instant it touched, bounce there, and spend the rest of the step on the way up
      const top = T.y + T.r, f = o.y > top ? clamp((o.y - top) / (o.y - p.y), 0, 1) : 0, left = (1 - f) * dt, vi = lerp(v0, b.v, f);
      const c = contact(vi, b.w, V(0, 1, 0), V(), .943 - .0115 * Math.min(12, -vi.y), .25, 0);
      b.v = c.v; b.w = c.w; p.x = o.x + (p.x - o.x) * f + c.v.x * left; p.z = o.z + (p.z - o.z) * f + c.v.z * left; p.y = top + Math.max(0, c.v.y * left - G * left * left / 2); b.v.y -= G * left;
      return 'table';
    }
    // edges: the ball meets a line, not a plane, so it kicks out sideways. Clipping the top edge is a good ball; the side is not
    if (p.y < T.y + T.r && p.y > T.y - .045 && Math.abs(p.x) < T.hw + T.r && Math.abs(p.z) < T.hl + T.r) {
      const q = V(clamp(p.x, -T.hw, T.hw), clamp(p.y, T.y - .025, T.y), clamp(p.z, -T.hl, T.hl)), d = add(p, q, -1), l = len(d);
      if (l > 1e-5 && l < T.r && d.y > -.2 * l && dot(d, b.v) < 0 && (Math.abs(p.x) > T.hw || b.v.z * p.z > 0)) {   // a stroke lifted from behind your own end line gets a free path over it
        const n = mul(d, 1 / l), c = contact(b.v, b.w, n, V(), .8, .25, 0), good = p.y > T.y && b.v.y < 0; b.v = c.v; b.w = c.w; b.p = add(q, n, T.r + 1e-4); return good ? 'table' : 'side'; }
    }
    // net posts
    if (Math.abs(p.z) < T.r + .01 && p.y < T.y + T.net + T.r && p.y > T.y - .06) for (const s of [-1, 1]) { const d = V(p.x - s * .915, 0, p.z), l = len(d); if (l < T.r + .009 && dot(d, b.v) < 0 && l > 1e-5) { const n = mul(d, 1 / l), c = contact(b.v, b.w, n, V(), .6, .2, 0); b.v = c.v; b.w = c.w; b.p = add(V(s * .915, p.y, 0), n, T.r + .0095); return 'side'; } }
    if (p.y < T.r && b.v.y < 0) {
      p.y = T.r;
      const c = contact(b.v, b.w, V(0, 1, 0), V(), -b.v.y < .25 ? 0 : .72, .4, 0);
      b.v = c.v; b.w = c.w;
      return 'floor';
    }
    // boards round the court
    if (p.y < .74) { if (p.z < -5.65 && b.v.z < 0) { p.z = -5.65; const c = contact(b.v, b.w, V(0, 0, 1), V(), .45, .3, 0); b.v = c.v; b.w = c.w; return 'board'; } if (Math.abs(p.x) > 4.45 && Math.abs(p.x) < 4.6 && b.v.x * p.x > 0) { const s = Math.sign(p.x); p.x = s * 4.45; const c = contact(b.v, b.w, V(-s, 0, 0), V(), .45, .3, 0); b.v = c.v; b.w = c.w; return 'board'; } }
    return null;
  }

  const copy = b => ({ p: { ...b.p }, v: { ...b.v }, w: { ...b.w } });

  // Launch velocity that brings a ball with this spin from p to (tx,tz) on the table at about `speed`,
  // slowing down until the arc clears the net.
  function solve(p, w, tx, tz, speed, clear = .035, crossNet = true) {
    const goal = V(tx, T.y + T.r, tz), D = Math.hypot(tx - p.x, tz - p.z), dt = 1 / 200;
    let time = D / speed, v, best;
    for (let k = 0; k < 16; k++, time *= 1.07) {
      v = V((tx - p.x) / time, (goal.y - p.y) / time + G * time / 2, (tz - p.z) / time);
      let ny = 9;
      for (let i = 0; i < 6; i++) {
        let q = { ...p }, u = { ...v }, t = 0; ny = 9;
        while (t < time - 1e-6) {
          const h = Math.min(dt, time - t), a = air(u, w), z0 = q.z, ux = u.x, uy = u.y, uz = u.z;
          u.x += a.x * h; u.y += a.y * h; u.z += a.z * h; q.x += (ux + u.x) * h / 2; q.y += (uy + u.y) * h / 2; q.z += (uz + u.z) * h / 2; t += h;
          if (z0 * q.z <= 0) ny = q.y;
        }
        v = add(v, add(goal, q, -1), 1 / time);
      }
      best = v;
      if (!crossNet || ny > T.y + T.net + T.r + clear) break;
    }
    return best;
  }

  // Serve: first bounce on the server's half, second near (tx,tz).
  function solveServe(p, w, tx, tz, fast) {
    const side = Math.sign(p.z); let best = null, bc = 1e9;
    for (const zb of [1.12, .95, .78, .6, .42]) for (const s of [2.2, 2.6, 3, 3.5, 4, 4.7, 5.5, 6.4]) {
      const f = (p.z - zb * side) / (p.z - tz), v = solve(p, w, p.x + (tx - p.x) * f, zb * side, s, 0, false);
      const b = { p: { ...p }, v, w: { ...w } }; let n = 0, ok = false, ny = 0;
      for (let i = 0; i < 800; i++) {
        const z0 = b.p.z, e = step(b, 1 / 400);
        if (z0 * b.p.z <= 0) ny = b.p.y - T.y - T.net - T.r;
        if (e === 'net' || e === 'cord' || e === 'floor') break;
        if (e === 'table' && ++n === 2) { ok = b.p.z * side < 0; break; }
      }
      if (!ok || ny < .015) continue;
      const c = Math.hypot(b.p.z - tz, (b.p.x - tx) * .7) + ny * .8 + Math.abs(s - fast) * .22;
      if (c < bc) { bc = c; best = v; }
    }
    return best || solve(p, w, p.x * .6, .9 * side, 3.4, 0, false);
  }

  // Where and when the receiver on `side` (+1 player, -1 opponent) should meet the ball.
  function predict(ball, side, already = 0) {
    const b = copy(ball), dt = 1 / 240, path = []; let n = already, t = 0;
    while (t < 2.6) {
      const e = step(b, dt); t += dt;
      if (e === 'net' || e === 'floor') break;
      if (e === 'table' && b.p.z * side > 0 && ++n >= 2) break;
      if (n === 1 && b.p.z * side > 0) {
        path.push({ t, p: { ...b.p }, v: { ...b.v } });
        if (b.p.z * side > 1.62 && (b.p.y < 1.25 || b.v.y < 0)) break;
        if (b.p.z * side > 2.3) break;
      }
    }
    if (!path.length) return null;
    const last = path[path.length - 1];
    return Math.abs(last.p.z) > 1.55 ? last : path[Math.floor(path.length * .72)];
  }

  // Ball off a rubber moving at S, face normal n. The racket's own speed sets the ball's speed.
  // o.strict 0..1: how much a wrong stroke is punished. o.close: wrist, + over the ball, - under it. o.their: their spin.
  // o.wrist: extra spin from the wrist. o.off 0..1: how far from the middle of the blade. o.roll: how much topspin is added for you.
  function strike(ball, n, S, dir, o) {
    const pw = Math.max(0, S.z * dir), hit = Math.max(0, -dot(add(ball.v, S, -1), n));
    // sponge: soft hits spring back, hard hits sink in and lose more; grip gives back part of the sideways stretch
    const c = contact(ball.v, ball.w, n, S, clamp(.86 - .009 * hit, .66, .86), 1.15, .42);
    let w = add(c.w, o.wrist || V()); const cap = m => { const l = len(w); if (l > m) w = mul(w, m / l); }; cap(640);
    const raw = c.v, fwd = Math.max(1.5, raw.z * dir), D = Math.abs(ball.p.z) + 1, close = o.close || 0, chop = w.x * dir < -70;
    const speed = clamp(Math.hypot(raw.x, raw.z) * .95 * (close < 0 ? 1 + .5 * close : 1), 2.9, 26);
    // direction is where the blade faced and the arm went; depth follows speed; a stroke that goes mostly up goes up
    const lift = clamp((S.y - pw * .8 - 1.2) / 5, 0, 1) * (chop ? 0 : 1), high = clamp((ball.p.y - 1.06) / .35, 0, 1);
    const tx = clamp(ball.p.x + clamp(raw.x / fwd, -.8, .8) * D * .82, -.72 + .1 * (1 - o.strict), .72 - .1 * (1 - o.strict)), tz = dir * clamp(.33 + speed * .062 + lift * .25 - high * .15, .42, 1.2);
    let good, got; const want = speed * (1 - .5 * lift), clear = lift > .05 ? .05 + lift * .75 : speed > 13 ? .012 : clamp(.075 - speed * .005, .015, .06);
    for (let k = 0; ; k++) { good = solve(ball.p, w, tx, tz, want, clear); got = Math.hypot(good.x, good.z); if (chop || lift > .05 || got > want * .86 || k >= o.roll) break; w = V(w.x + dir * 85, w.y, w.z); cap(640); }
    let v = good, why = '';
    // too hard for the spin on it: it carries past the end
    const over = lift > .05 ? 0 : want / got - 1.18; if (over > 0 && o.strict) { v = add(v, V(good.x, 0, good.z), Math.min(.4, over * .42 * o.strict)); v.y += Math.min(.4, over * .4) * o.strict; if (over * o.strict > .22) why = chop ? 'Too hard for a chop' : 'Too flat: add topspin'; }
    // their spin: topspin climbs off the blade, backspin drops off it, until you answer it
    const t = clamp((o.their == null ? -ball.w.x * dir : o.their) / 210, -1.4, 1.4); let e = 0;
    if (t > 0) e = .16 * t * (close > 0 ? Math.max(0, 1 - 1.6 * close) : 1 - 1.2 * close) / (1 + pw / 4.5); else e = .19 * t * (close < 0 ? Math.max(0, 1 + 1.6 * close) : 1 + 1.4 * close) * (1 - .95 * clamp((S.y - 2.6 * Math.max(0, close)) / 3.3, 0, 1));
    e = Math.sign(e) * Math.max(0, Math.abs(e) - .035) * o.strict; if (Math.abs(e) > .02) { v = add(v, V(0, 1, 0), e * Math.max(6, got)); if (!why) why = e > 0 ? 'Their topspin popped it up: close the blade' : 'Their backspin pulled it down: lift it'; }
    // sidespin on the ball kicks off your rubber too
    if (o.side && o.strict) v = add(v, V(1, 0, 0), clamp(o.side / 300, -1, 1) * -.55 * o.strict / (1 + pw / 5));
    if (o.off > 0 && o.strict) { const g = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.2, k = o.off * o.strict; v = V(v.x * (1 - .25 * k) + g() * k * 1.5, v.y + g() * k * .8, v.z * (1 - .25 * k)); if (k > .45 && !why) why = 'Off the edge of the paddle'; }
    return { v, w, raw, why, lob: lift > .3 };
  }

  // No help at all: the ball leaves the rubber exactly as the blade's angle, speed and brush send it. o.off 0..1: distance from the middle.
  function rebound(ball, n, S, off = 0) {
    const hit = Math.max(0, -dot(add(ball.v, S, -1), n)), dead = 1 - .35 * off * off, c = contact(ball.v, ball.w, n, S, clamp(.86 - .009 * hit, .66, .86) * dead, 1.15, .42);
    let w = c.w; const l = len(w); if (l > 640) w = mul(w, 640 / l);
    const b = copy({ p: ball.p, v: c.v, w }), dir = -Math.sign(ball.p.z); let end = 'long';
    for (let i = 0; i < 1400; i++) { const e = step(b, 1 / 480); if (e === 'table') { end = b.p.z * dir > 0 ? '' : 'own'; break; } if (e === 'net') { end = 'net'; break; } if (e === 'floor' || e === 'side') break; }
    const why = off > .8 ? 'Off the edge of the paddle' : end === 'long' ? (Math.abs(b.p.x) > T.hw && Math.abs(b.p.z) < T.hl ? 'Wide: face the blade at the table' : 'Long: tilt the blade down or swing softer') : end === 'net' ? 'Into the net: open the blade or lift more' : end === 'own' ? 'Blade tilted down too far' : '';
    return { v: c.v, w, raw: c.v, why, lob: false };
  }

  const api = { T, V, add, mul, dot, cross, len, norm, lerp, clamp, air, contact, step, copy, solve, solveServe, predict, strike, rebound };
  if (typeof module !== 'undefined') module.exports = api; else root.P = api;
})(this);
