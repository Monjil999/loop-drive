// Bodies: loads the character meshes, poses the skeleton, grips the paddle.
(function () {
  const TH = THREE, v = (x, y, z) => new TH.Vector3(x, y, z), q = () => new TH.Quaternion(), C = window.People = {};
  let info, bin, tex, bump; const geo = {}, ID = {};
  const tail = [], headP = [];
  C.load = async function () {
    const img = u => new Promise((ok, no) => new TH.TextureLoader().load(u, ok, undefined, no));
    const [j, b, t, m] = await Promise.all([fetch('body.json').then(r => r.json()), Uint8Array.from(atob(window.BODY_BIN), c => c.charCodeAt(0)).buffer, img('skin.jpg'), img('skinb.jpg')]);
    info = j; bin = b; window.BODY_BIN = null; tex = t; bump = m; tex.colorSpace = TH.SRGBColorSpace; tex.anisotropy = 8;
    info.bones.forEach((b, i) => { ID[b.n] = i; headP[i] = v(...b.h); tail[i] = v(...b.t); });
    for (const k in info.mesh) {
      const d = info.mesh[k], g = new TH.BufferGeometry(), src = new Uint16Array(bin, d.pos, d.n * 3), p = new Float32Array(d.n * 3);
      for (let i = 0; i < p.length; i++) p[i] = d.lo[i % 3] + src[i] / 65535 * d.sz[i % 3];
      g.setAttribute('position', new TH.BufferAttribute(p, 3)); g.setAttribute('normal', new TH.BufferAttribute(new Int8Array(bin, d.nor, d.n * 3), 3, true));
      g.setAttribute('skinIndex', new TH.BufferAttribute(new Uint8Array(bin, d.si, d.n * 4), 4)); g.setAttribute('skinWeight', new TH.BufferAttribute(new Uint8Array(bin, d.sw, d.n * 4), 4, true));
      if (d.uv != null) g.setAttribute('uv', new TH.BufferAttribute(new Float32Array(bin, d.uv, d.n * 2), 2));
      if (d.col != null) g.setAttribute('color', new TH.BufferAttribute(new Uint8Array(bin, d.col, d.n * 3), 3, true));
      g.setIndex(new TH.BufferAttribute(new Uint16Array(bin, d.ix, d.f * 3), 1)); geo[k] = g;
    }
    C.info = info; C.geo = geo; hands();
  };

  /* materials */
  const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new TH.CanvasTexture(c); t.wrapS = t.wrapT = TH.RepeatWrapping; t.anisotropy = 4; return t; };
  C.TONES = ['#f0c4a4', '#dca079', '#bd7d55', '#8e5637', '#5d3724'];
  // skin: light bleeds a little past the shadow line, redder in the dark side
  C.skin = tone => { const m = new TH.MeshPhysicalMaterial({ map: tex, color: tone, roughness: .56, bumpMap: bump, bumpScale: .6, sheen: .12, sheenRoughness: .5, sheenColor: new TH.Color(0xffb199), specularIntensity: .45, envMapIntensity: .5 }); soft(m, 'vec3(.34,.14,.09)'); return m; };
  function soft(m, tint) { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.directDiffuse += diffuseColor.rgb * ${tint} * .55 * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 1.5);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * ${tint} * .35;`); }; }
  const knit = canvas(64, 64, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { g.fillStyle = (x + y) % 2 ? '#9a9a9a' : '#5f5f5f'; g.beginPath(); g.ellipse(x * 4 + 2, y * 4 + 2, 1.7, 1.2, 0, 0, 7); g.fill(); } });
  const cloth = (o) => { const b = knit.clone(); b.repeat.set(26, 26); b.needsUpdate = true; return new TH.MeshPhysicalMaterial({ roughness: .82, sheen: .5, sheenRoughness: .6, sheenColor: new TH.Color(0x8fa8cc), bumpMap: b, bumpScale: .35, side: TH.DoubleSide, envMapIntensity: .6, ...o }); };
  function shirtMat(base, a, b, no) {     // colour bands painted from the rest-pose position
    const d = info.mesh.shirt, W = 1024, H = 1024, x = p => (p + .5) * W, y = p => (1.65 - p) / .75 * H;
    const t = canvas(W, H, g => { g.fillStyle = base; g.fillRect(0, 0, W, H); const band = (c, y0, y1, dip) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, y(y0)); g.lineTo(W / 2, y(y0 - dip)); g.lineTo(W, y(y0)); g.lineTo(W, y(y1)); g.lineTo(W / 2, y(y1 - dip)); g.lineTo(0, y(y1)); g.fill(); };
      band(a, 1.315, 0.7, .05); band(b, 1.33, 1.315, .05); for (let i = 0; i < 5; i++) { g.globalAlpha = .5 - i * .09; band(b, 1.29 - i * .022, 1.283 - i * .022, .05); } g.globalAlpha = 1;
      g.fillStyle = '#fff'; g.font = '800 62px "Saira Condensed","Arial Narrow",sans-serif'; g.textAlign = 'center'; g.fillText(no, x(0), y(1.2)); });
    C.shirtName = n => { const g = t.image.getContext('2d'); g.fillStyle = a; g.fillRect(x(0) - 150, y(1.2) - 50, 300, 58); g.fillStyle = '#fff'; g.font = '800 62px "Saira Condensed","Arial Narrow",sans-serif'; g.textAlign = 'center'; g.fillText(n, x(0), y(1.2)); t.needsUpdate = true; };
    t.colorSpace = TH.SRGBColorSpace; t.repeat.set(1, 1); t.wrapS = t.wrapT = TH.ClampToEdgeWrapping; const m = cloth({ map: t }), g = geo.shirt.clone(), u = geo.shirt.attributes.uv, n = new Float32Array(u.count * 2);
    for (let i = 0; i < u.count; i++) { n[i * 2] = u.getX(i) + .5; n[i * 2 + 1] = 1 - (1.65 - u.getY(i)) / .75; } g.setAttribute('uv', new TH.BufferAttribute(n, 2)); return { m, g };
  }
  const hairTex = () => canvas(256, 256, (g, w, h) => { g.fillStyle = '#777'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const k = Math.random() * 255 | 0; g.strokeStyle = `rgba(${k},${k},${k},.5)`; g.lineWidth = .6 + Math.random() * 1.6; const x = Math.random() * w; g.beginPath(); g.moveTo(x, -5); g.bezierCurveTo(x + 9, h * .3, x - 9, h * .7, x + (Math.random() - .5) * 14, h + 5); g.stroke(); } });
  const eyeTex = () => { const t = canvas(256, 256, (g) => { g.fillStyle = '#ddd6d0'; g.fillRect(0, 0, 256, 256); let k = g.createRadialGradient(128, 128, 4, 128, 128, 58); k.addColorStop(0, '#5a341a'); k.addColorStop(.55, '#6e4322'); k.addColorStop(.9, '#2c170b'); k.addColorStop(1, 'rgba(60,40,30,0)'); g.fillStyle = k; g.beginPath(); g.arc(128, 128, 58, 0, 7); g.fill(); g.fillStyle = '#050302'; g.beginPath(); g.arc(128, 128, 25, 0, 7); g.fill(); }); t.colorSpace = TH.SRGBColorSpace; return t; };

  /* a posed body */
  class Rig {
    constructor(parts) {
      this.Q = info.bones.map(() => q()); this.P = headP.map(h => h.clone()); this.bones = info.bones.map(() => { const b = new TH.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; });
      this.skel = new TH.Skeleton(this.bones, headP.map(h => new TH.Matrix4().makeTranslation(-h.x, -h.y, -h.z))); this.group = new TH.Group();
      for (const [g, m, recv = true] of parts) { const o = new TH.SkinnedMesh(g, m); o.bindMode = 'detached'; o.bind(this.skel, new TH.Matrix4()); o.castShadow = true; o.receiveShadow = recv; o.frustumCulled = false; this.group.add(o); }
      this.L = info.bones.map(() => null); this.W = info.bones.map(() => null); this.root = v(0, 0, 0);
    }
    // W: fixed world rotation, L: rotation relative to the parent
    solve() { const one = v(1, 1, 1); info.bones.forEach((b, i) => { const p = b.p; if (p < 0) { this.P[i].copy(headP[i]).add(this.root); if (this.fix && this.fix[i]) this.P[i].copy(this.fix[i]); this.Q[i].copy(this.W[i] || this.L[i] || q()); } else { this.P[i].copy(headP[i]).sub(headP[p]).applyQuaternion(this.Q[p]).add(this.P[p]); if (this.fix && this.fix[i]) this.P[i].copy(this.fix[i]); if (this.W[i]) this.Q[i].copy(this.W[i]); else { this.Q[i].copy(this.Q[p]); if (this.L[i]) this.Q[i].multiply(this.L[i]); } } }); }
    commit() { const one = v(1, 1, 1); this.bones.forEach((b, i) => b.matrixWorld.compose(this.P[i], this.Q[i], one)); }
  }
  const basis = (d, n) => { const x = d.clone().normalize(), z = n.clone().addScaledVector(x, -n.dot(x)).normalize(), y = v().crossVectors(z, x); return q().setFromRotationMatrix(new TH.Matrix4().makeBasis(x, y, z)); };
  // two-bone limb: rotations that take the rest limb onto a -> b with the joint pushed toward `hint`
  C.limb = function (rig, up, up2, lo, lo2, end, target, hint, axis0) {
    const i = ID[up], j = ID[lo], e = ID[end], a = rig.P[i], l1 = headP[i].distanceTo(headP[j]), l2 = headP[j].distanceTo(headP[e]); const d = target.clone().sub(a); let D = d.length(); const m = (l1 + l2) * .9985; const b = target.clone(); if (D > m) { b.copy(a).addScaledVector(d, m / D); D = m; } d.normalize();
    const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(1e-6, l1 * l1 - x * x)), n = hint.clone().addScaledVector(d, -hint.dot(d)).normalize(), k = a.clone().addScaledVector(d, x).addScaledVector(n, h);
    const u0 = headP[j].clone().sub(headP[i]), f0 = headP[e].clone().sub(headP[j]), u1 = k.clone().sub(a), f1 = b.clone().sub(k), ax = v().crossVectors(u1, f1).normalize();
    const Qu = basis(u1, ax).multiply(basis(u0, axis0).invert()), Qf = basis(f1, ax).multiply(basis(f0, axis0).invert()); rig.W[i] = Qu; rig.W[ID[up2]] = Qu; rig.W[j] = Qf; rig.W[ID[lo2]] = Qf; return { elbow: k, end: b, Qf, f0 };
  };
  function twist(rig, lo, lo2, Qf, f0, Qh) { const r = Qf.clone().invert().multiply(Qh), x = f0.clone().normalize(), s = r.x * x.x + r.y * x.y + r.z * x.z, t = new TH.Quaternion(x.x * s, x.y * s, x.z * s, r.w).normalize(); if (t.w < 0) t.set(-t.x, -t.y, -t.z, -t.w); rig.W[ID[lo]] = Qf.clone().multiply(q().slerp(t, .22)); rig.W[ID[lo2]] = Qf.clone().multiply(q().slerp(t, .66)); }

  /* hands */
  const H = {}; C.H = H;
  C.GRIP = { ang: .74, y: -.083, pn: .012, t: .006, f: .004, idx: [.12, .22, .1], mid: [1.05, 1.35, .7], ring: [1.15, 1.35, .7], pin: [1.2, 1.3, .7], th: [[.15, -.25, .25], [0, .15, .2], [0, .1, .3]] };
  function hands() {
    for (const s of ['.R', '.L']) { const w = headP[ID['wrist' + s]], f = headP[ID['finger3-1' + s]].clone().sub(w).normalize(), side = headP[ID['finger2-1' + s]].clone().sub(headP[ID['finger5-1' + s]]); side.addScaledVector(f, -side.dot(f)).normalize(); const pn = v().crossVectors(f, side).normalize(); if (tail[ID['finger1-3' + s]].clone().sub(w).dot(pn) < 0) pn.negate(); H[s] = { w, f, t: side, pn, web: headP[ID['finger2-1' + s]].clone().lerp(headP[ID['finger1-2' + s]], .45) }; }
  }
  function curl(rig, s, n, a, spread = 0) { const h = H[s]; for (let k = 1; k <= 3; k++) { const i = ID[`finger${n}-${k}${s}`], d = tail[i].clone().sub(headP[i]).normalize(), ax = v().crossVectors(d, h.pn).normalize(); rig.L[i] = q().setFromAxisAngle(ax, a[k - 1]); if (k === 1 && spread) rig.L[i].premultiply(q().setFromAxisAngle(h.pn, spread)); } }
  C.grip = function (rig, s = '.R') {
    const g = C.GRIP, h = H[s]; curl(rig, s, 2, g.idx, g.is || 0); curl(rig, s, 3, g.mid); curl(rig, s, 4, g.ring); curl(rig, s, 5, g.pin);
    g.th.forEach((e, k) => { const i = ID[`finger1-${k + 1}${s}`]; rig.L[i] = q().setFromAxisAngle(h.f, e[0]).multiply(q().setFromAxisAngle(h.t, e[1])).multiply(q().setFromAxisAngle(h.pn, e[2])); });
  };
  C.relax = function (rig, s, k = 1) { curl(rig, s, 2, [.25 * k, .35 * k, .2 * k]); curl(rig, s, 3, [.35 * k, .45 * k, .25 * k]); curl(rig, s, 4, [.42 * k, .5 * k, .3 * k]); curl(rig, s, 5, [.5 * k, .5 * k, .3 * k]); };
  // where the hand must be for the paddle to be at p, turned by Q (blade scale sc)
  C.handFor = function (p, Q, sc = 1, s = '.R') {
    const g = C.GRIP, h = H[s], Y = h.f.clone().multiplyScalar(Math.cos(g.ang)).addScaledVector(h.t, Math.sin(g.ang)).normalize(), Z = h.pn.clone(), X = v().crossVectors(Y, Z), G = q().setFromRotationMatrix(new TH.Matrix4().makeBasis(X, Y, Z));
    const neck = h.web.clone().addScaledVector(h.pn, g.pn).addScaledVector(h.t, g.t).addScaledVector(h.f, g.f), Qh = Q.clone().multiply(G.invert());
    const o = neck.addScaledVector(Y, -g.y * sc).sub(h.w); return { Q: Qh, p: p.clone().sub(o.applyQuaternion(Qh)) };
  };
  C.armTo = function (rig, s, hand, hint) {
    const u0 = headP[ID['lowerarm01' + s]].clone().sub(headP[ID['upperarm01' + s]]), f0 = headP[ID['wrist' + s]].clone().sub(headP[ID['lowerarm01' + s]]); const ax = v().crossVectors(u0, f0).normalize();
    const r = C.limb(rig, 'upperarm01' + s, 'upperarm02' + s, 'lowerarm01' + s, 'lowerarm02' + s, 'wrist' + s, hand.p, hint, ax); twist(rig, 'lowerarm01' + s, 'lowerarm02' + s, r.Qf, r.f0, hand.Q); rig.W[ID['wrist' + s]] = hand.Q; return r;
  };
  C.legTo = function (rig, s, ankle, hint, footQ) { C.limb(rig, 'upperleg01' + s, 'upperleg02' + s, 'lowerleg01' + s, 'lowerleg02' + s, 'foot' + s, ankle, hint, v(1, 0, 0)); rig.W[ID['foot' + s]] = footQ; };
  C.id = n => ID[n]; C.rest = n => headP[ID[n]]; C.Rig = Rig;

  C.player = function (tone) {       // the arm you see
    const skin = C.skin(tone), sl = cloth({ color: 0x142c58 }); const r = new Rig([[geo.arm, skin], [geo.sleeve, sl]]); r.skin = skin; r.cloth = sl; C.grip(r); return r;
  };
  C.opponent = function (tone) {
    const skin = C.skin(tone), hm = new TH.MeshPhysicalMaterial({ color: 0x1a120d, roughness: .5, map: hairTex(), bumpMap: hairTex(), bumpScale: 3, sheen: .6, sheenRoughness: .35, sheenColor: new TH.Color(0x5b4030), envMapIntensity: .7, side: TH.DoubleSide }); hm.map.colorSpace = TH.SRGBColorSpace;
    const S = shirtMat('#e9edf2', '#17458f', '#e23a2e', 'KAI'), eye = new TH.MeshPhysicalMaterial({ map: eyeTex(), roughness: .12, clearcoat: 1, clearcoatRoughness: .05, vertexColors: true });
    const r = new Rig([[geo.skin, skin], [S.g, S.m], [geo.shorts, cloth({ color: 0x131b30 })], [geo.sock, cloth({ color: 0xf2f2f0 })], [geo.shoe, new TH.MeshPhysicalMaterial({ vertexColors: true, roughness: .5, clearcoat: .15 })], [geo.hair, hm], [geo.eyel, eye, false], [geo.eyer, eye, false]]); C.grip(r); C.relax(r, '.L'); return r;
  };
})();
