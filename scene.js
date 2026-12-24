// Everything you see: arena, table, ball, paddles and the opponent's body.
(function () {
  const { T } = P, W = window, TH = THREE;
  const v3 = (x, y, z) => new TH.Vector3(x, y, z);
  const S = W.Scene3D = {};
  const canvasTex = (w, h, draw, srgb = true) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new TH.CanvasTexture(c); if (srgb) t.colorSpace = TH.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  const grain = (g, w, h, n, a, size = 1.5) => {
    for (let i = 0; i < n; i++) { g.fillStyle = (Math.random() < .5 ? 'rgba(255,255,255,' : 'rgba(0,0,0,') + Math.random() * a + ')'; g.fillRect(Math.random() * w, Math.random() * h, size, size); }
  };
  const mat = (color, rough = .6, o = {}) => new TH.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...o });
  const mesh = (g, m, parent, cast = true, recv = true) => { const o = new TH.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; parent.add(o); return o; };

  S.init = function (canvas) {
    const r = S.renderer = new TH.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.outputColorSpace = TH.SRGBColorSpace; r.toneMapping = TH.ACESFilmicToneMapping; r.toneMappingExposure = 1.12;
    r.shadowMap.enabled = true; r.shadowMap.type = TH.PCFSoftShadowMap;
    const sc = S.scene = new TH.Scene(); sc.background = new TH.Color(0x070b14); sc.fog = new TH.Fog(0x070b14, 9, 26);
    S.camera = new TH.PerspectiveCamera(60, 1, .05, 60);

    // reflections: a dark hall with rows of ceiling panels
    const env = new TH.Scene(); env.background = new TH.Color(0x11151f);
    const panel = new TH.MeshBasicMaterial({ color: new TH.Color(9, 9.3, 10) });
    for (const x of [-3, 0, 3]) for (const z of [-5, -1.5, 2]) { const p = new TH.Mesh(new TH.BoxGeometry(1.7, .05, .5), panel); p.position.set(x, 5.5, z); env.add(p); }
    const wall = new TH.Mesh(new TH.BoxGeometry(20, 2, .1), new TH.MeshBasicMaterial({ color: 0x27406b })); wall.position.set(0, .6, -9); env.add(wall);
    const flo = new TH.Mesh(new TH.BoxGeometry(20, .1, 20), new TH.MeshBasicMaterial({ color: 0x5c1a1c })); flo.position.y = -1.5; env.add(flo);
    const pm = new TH.PMREMGenerator(r); sc.environment = pm.fromScene(env, .03).texture;

    sc.add(new TH.HemisphereLight(0xcfe0ff, 0x6b2020, .55));
    const key = new TH.SpotLight(0xfff4e2, 150, 16, .62, .55, 2); key.position.set(-1.2, 6.6, 1.0); key.target.position.set(0, .4, -.4);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 3; key.shadow.camera.far = 9; key.shadow.bias = -.0006; key.shadow.normalBias = .012; key.shadow.radius = 3;
    sc.add(key, key.target);
    const rim = new TH.DirectionalLight(0x9fc4ff, .9); rim.position.set(3, 5, -6); sc.add(rim);
    const fill = new TH.DirectionalLight(0xffffff, 1.25); fill.position.set(1, 2.6, 6); sc.add(fill);

    arena(sc); table(sc); ball(sc);
    S.me = paddle(1.06); S.arm = People.player(People.TONES[1]); sc.add(S.me.g, S.arm.group);
    { const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push(new TH.Vector2(.074 + .05 * u + .012 * Math.sin(u * 3.1), u)); } S.upper = mesh(new TH.LatheGeometry(pts, 26), S.arm.cloth, sc, false); S.upper.scale.z = .85; }
    S.foe = makeFoe(sc);
    S.resize();
  };

  function arena(sc) {
    const ft = canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = '#7d1519'; g.fillRect(0, 0, w, h); grain(g, w, h, 26000, .07); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2; for (let x = 0; x <= w; x += 256) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } });
    ft.wrapS = ft.wrapT = TH.RepeatWrapping; ft.repeat.set(3, 3);
    const f = mesh(new TH.PlaneGeometry(24, 24), new TH.MeshStandardMaterial({ map: ft, roughness: .62, envMapIntensity: .16 }), sc, false); f.rotation.x = -Math.PI / 2;
    const lineM = mat(0xf3f3ee, .5);
    for (const [w, d, x, z] of [[.05, 11, -3.5, 0], [.05, 11, 3.5, 0], [7, .05, 0, -5.2]]) { const l = mesh(new TH.PlaneGeometry(w, d), lineM, sc, false); l.rotation.x = -Math.PI / 2; l.position.set(x, .003, z); }
    // surrounds
    const bt = canvasTex(1024, 256, (g, w, h) => {
      const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#14438f'); k.addColorStop(1, '#0c2c63'); g.fillStyle = k; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff'; g.font = '800 120px "Saira Condensed","Arial Narrow",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('LOOP DRIVE', w / 2, h / 2 + 6);
      g.fillStyle = '#e8372c'; g.fillRect(0, h - 16, w, 16);
    });
    const bm = new TH.MeshStandardMaterial({ map: bt, roughness: .7 });
    const bg = new TH.BoxGeometry(2.3, .72, .05);
    for (let i = -2; i <= 2; i++) mesh(bg, bm, sc).position.set(i * 2.34, .36, -5.7);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const b = mesh(bg, bm, sc); b.rotation.y = -s * Math.PI / 2; b.position.set(s * 4.5, .36, -4.5 + i * 2.34); }
    // stands and crowd
    const step = mat(0x101a30, .9), N = 330;
    for (let r = 0; r < 7; r++) { mesh(new TH.BoxGeometry(22, .5, .95), step, sc, false).position.set(0, .3 + r * .42, -7.6 - r * .95); for (const s of [-1, 1]) mesh(new TH.BoxGeometry(.95, .5, 14), step, sc, false).position.set(s * (6.4 + r * .95), .3 + r * .42, -1.5); }
    S.crowd = makeCrowd(sc); S.cheer = 0;
    // hanging screen
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 420; S.board = { cv, t: new TH.CanvasTexture(cv) }; S.board.t.colorSpace = TH.SRGBColorSpace;
    const scr = new TH.Mesh(new TH.PlaneGeometry(4.4, 1.8), new TH.MeshBasicMaterial({ map: S.board.t, fog: false })); scr.position.set(0, 4.5, -9.2); scr.rotation.x = .12; sc.add(scr);
    const fr = mesh(new TH.BoxGeometry(4.6, 2, .12), mat(0x0b0e15, .4), sc, false); fr.position.set(0, 4.5, -9.29); fr.rotation.x = .12;
    // lamps
    const lm = new TH.MeshBasicMaterial({ color: new TH.Color(3, 3, 3.2), fog: false });
    for (const x of [-4.6, -2.3, 2.3, 4.6]) for (const z of [-10, -6]) { const l = new TH.Mesh(new TH.BoxGeometry(1.2, .08, .34), lm); l.position.set(x, 6.4, z); sc.add(l); }
    const sh = canvasTex(64, 256, (g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = Math.abs(x / w * 2 - 1) / (.25 + .75 * y / h), a = Math.max(0, 1 - u) ** 1.6 * (1 - y / h) ** 1.5; const i = (y * w + x) * 4; im.data[i] = 190; im.data[i + 1] = 212; im.data[i + 2] = 255; im.data[i + 3] = a * 90; } g.putImageData(im, 0, 0); });
    for (const x of [-4.6, -2.3, 2.3, 4.6]) { const p = new TH.Mesh(new TH.PlaneGeometry(3.4, 6.2), new TH.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false, blending: TH.AdditiveBlending, fog: false, side: TH.DoubleSide })); p.position.set(x * .82, 3.4, -6.1); p.rotation.z = -x * .06; sc.add(p); }
  }
  // Spectators: the same human model at low detail, frozen in a few poses and stamped out with different clothes and skin
  function makeCrowd(sc) {
    const id = People.id, qx = (x, y, z) => new TH.Quaternion().setFromEuler(new TH.Euler(x, y, z)), M = 3, per = 105, sets = [], c = new TH.Color();
    const shirts = [0x2d5fb8, 0xb5342c, 0xc9c9c4, 0x24344f, 0xc08a24, 0x3c3f49, 0x7a2f55, 0x5f8fc9, 0x2f6b4f, 0x9a9da6], skins = [0xe3b08c, 0xb97a55, 0x7d4c33, 0xcf9670, 0x5b3725];
    for (let m = 0; m < M; m++) {
      const r = new People.Rig([]); const sit = m !== 1;
      for (const [s, k] of [['.L', 1], ['.R', -1]]) { r.L[id('upperarm01' + s)] = m === 1 ? qx(-2.1, 0, k * -.35) : qx(m ? -.95 : -.55, 0, k * -.55); r.L[id('lowerarm01' + s)] = m === 1 ? qx(-.7, 0, k * .3) : qx(m ? -1.35 : -.9, k * -.7, 0); if (sit) { r.L[id('upperleg01' + s)] = qx(-1.45, 0, k * -.05); r.L[id('lowerleg01' + s)] = qx(1.5, 0, 0); } }
      r.solve(); r.commit(); r.skel.update(); const src = People.geo.fan, g = src.clone(), p = src.attributes.position, si = src.attributes.skinIndex, sw = src.attributes.skinWeight, out = new Float32Array(p.count * 3), a = v3(), b = v3(), mt = new TH.Matrix4();
      for (let i = 0; i < p.count; i++) { b.set(0, 0, 0); for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (!w) continue; mt.fromArray(r.skel.boneMatrices, si.getComponent(i, k) * 16); a.fromBufferAttribute(p, i).applyMatrix4(mt); b.addScaledVector(a, w); } out.set([b.x, b.y - (sit ? People.rest('root').y - .46 : 0), b.z], i * 3); }
      g.setAttribute('position', new TH.BufferAttribute(out, 3)); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); g.computeVertexNormals();
      const code = new Float32Array(p.count); for (let i = 0; i < p.count; i++) code[i] = Math.round(src.attributes.uv.getX(i) * 3); g.setAttribute('aCode', new TH.BufferAttribute(code, 1)); const tone = new Float32Array(per * 3);
      const mm = new TH.MeshLambertMaterial({ color: 0xffffff }); mm.onBeforeCompile = s => { s.vertexShader = 'attribute float aCode; attribute vec3 aTone;\n' + s.vertexShader.replace('#include <color_vertex>', 'vColor = aCode < .5 ? instanceColor : aCode < 1.5 ? aTone : aCode < 2.5 ? vec3(.012,.016,.028) : vec3(.008,.006,.005);'); };
      const im = new TH.InstancedMesh(g, mm, per); im.at = [];
      for (let i = 0; i < per; i++) { c.setHex(shirts[Math.random() * shirts.length | 0]).multiplyScalar(.34); im.setColorAt(i, c); c.setHex(skins[Math.random() * 5 | 0]).multiplyScalar(.4); tone.set([c.r, c.g, c.b], i * 3); }
      g.setAttribute('aTone', new TH.InstancedBufferAttribute(tone, 3)); im.frustumCulled = false; sc.add(im); sets.push(im);
    }
    // seats
    const seats = []; for (let r = 0; r < 7; r++) { for (let i = 0; i < 27; i++) seats.push({ x: -8.4 + i * .645 + Math.random() * .1, r, back: 1 }); for (const s of [-1, 1]) for (let i = 0; i < 11; i++) seats.push({ z: -6.6 + i * .66, r, s }); }
    seats.sort(() => Math.random() - .5); const chair = new TH.InstancedMesh(new TH.BoxGeometry(.46, .42, .06), mat(0x16264a, .7), seats.length), o = new TH.Object3D();
    seats.forEach((q, i) => { const x = q.back ? q.x : q.s * (6.3 + q.r * .95), z = q.back ? -7.5 - q.r * .95 : q.z, y = .55 + q.r * .42, ry = q.back ? 0 : -q.s * Math.PI / 2; o.position.set(x - Math.sin(ry) * .28, y + .5, z - Math.cos(ry) * .28); o.rotation.set(0, ry, 0); o.updateMatrix(); chair.setMatrixAt(i, o.matrix); const m = i % 9 === 0 ? 1 : i % 2 ? 0 : 2, im = sets[m]; if (im.at.length < per) im.at.push({ x, y, z, ry: ry + (Math.random() - .5) * .3, k: Math.random() * 7, s: .94 + Math.random() * .1 }); });
    sets.forEach(im => im.count = im.at.length); sc.add(chair); S.crowd = sets; crowdPose(0); return sets;
  }
  const co = new TH.Object3D();
  function crowdPose(t) { S.crowd.forEach((im, m) => { im.at.forEach((p, i) => { const j = Math.max(0, Math.sin(t * 9 + p.k)) * S.cheer; co.position.set(p.x + Math.sin(t * .7 + p.k) * .01, p.y + j * (m === 1 ? .16 : .05), p.z); co.rotation.set(Math.sin(t * .5 + p.k) * .03 - j * .08, p.ry, 0); co.scale.setScalar(p.s); co.updateMatrix(); im.setMatrixAt(i, co.matrix); }); im.instanceMatrix.needsUpdate = true; }); }
  S.drawBoard = function (a, b, line) {
    const { cv, t } = S.board, g = cv.getContext('2d'), F = '"Saira Condensed","Arial Narrow",sans-serif';
    g.fillStyle = '#08142c'; g.fillRect(0, 0, 1024, 420); g.fillStyle = '#e8372c'; g.fillRect(0, 0, 512, 78); g.fillStyle = '#1d5fc4'; g.fillRect(512, 0, 512, 78);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 54px ' + F; g.fillText((S.names || ['You', 'Kai'])[0].toUpperCase(), 256, 42); g.fillText((S.names || ['You', 'Kai'])[1].toUpperCase(), 768, 42);
    g.font = '800 250px ' + F; g.fillText(a, 256, 218); g.fillText(b, 768, 218); g.font = '600 46px ' + F; g.fillStyle = '#ffd9a0'; g.fillText(line || '', 512, 380); t.needsUpdate = true;
  };

  function table(sc) {
    const g = S.table = new TH.Group(); sc.add(g);
    const px = 1000 / 1.525, h = Math.round(2.74 * px);
    const tex = canvasTex(1000, h, (c, w) => { c.fillStyle = '#12499c'; c.fillRect(0, 0, w, h); grain(c, w, h, 24000, .05); c.fillStyle = '#f5f7fa'; const l = 20 / 1000 * px; c.fillRect(0, 0, w, l); c.fillRect(0, h - l, w, l); c.fillRect(0, 0, l, h); c.fillRect(w - l, 0, l, h); c.fillRect(w / 2 - 1.5 * px / 1000, 0, 3 * px / 1000, h); });
    const top = new TH.MeshPhysicalMaterial({ map: tex, roughness: .55, clearcoat: .12, clearcoatRoughness: .45, envMapIntensity: .4 }), side = mat(0x0d2f68, .5);
    mesh(new TH.BoxGeometry(1.525, .025, 2.74), [side, side, top, side, side, side], g).position.y = T.y - .0125;
    const al = mat(0x1a1d24, .35, { metalness: .7 });
    for (const s of [-1, 1]) { mesh(new TH.BoxGeometry(.02, .05, 2.66), al, g).position.set(s * .735, T.y - .05, 0); mesh(new TH.BoxGeometry(1.47, .05, .02), al, g).position.set(0, T.y - .05, s * 1.32);
      for (const x of [-.6, .6]) { mesh(new TH.BoxGeometry(.05, .7, .05), al, g).position.set(x, .36, s * .95); mesh(new TH.CylinderGeometry(.045, .045, .03, 14), mat(0x111111, .6), g).position.set(x, .02, s * .95); }
      mesh(new TH.BoxGeometry(1.25, .04, .04), al, g).position.set(0, .2, s * .95); }
    // net
    const nt = canvasTex(1024, 96, (c, w, hh) => { c.clearRect(0, 0, w, hh); c.strokeStyle = 'rgba(12,16,24,.95)'; c.lineWidth = 1.7; for (let x = 0; x <= w; x += 7) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, hh); c.stroke(); } for (let y = 0; y <= hh; y += 7) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } });
    S.netGeo = new TH.PlaneGeometry(1.83, .14, 36, 4); const net = mesh(S.netGeo, new TH.MeshStandardMaterial({ map: nt, transparent: true, side: TH.DoubleSide, roughness: .9, depthWrite: false }), g, false); net.position.set(0, T.y + .07, 0);
    S.tapeGeo = new TH.BoxGeometry(1.83, .015, .006, 36, 1, 1); S.tape = mesh(S.tapeGeo, mat(0xffffff, .7), g); S.tape.position.set(0, T.y + .145, 0);
    S.netRest = S.netGeo.attributes.position.array.slice(); S.tapeRest = S.tapeGeo.attributes.position.array.slice(); S.netHit = { x: 0, a: 0, t: 9 };
    for (const s of [-1, 1]) { mesh(new TH.CylinderGeometry(.009, .009, .19, 10), al, g).position.set(s * .915, T.y + .06, 0); mesh(new TH.BoxGeometry(.17, .03, .05), al, g).position.set(s * .84, T.y - .035, 0); }
  }
  S.netKick = (x, a) => { S.netHit = { x, a: P.clamp(a, -.09, .09), t: 0 }; };
  function netPose(dt) {
    const n = S.netHit; if (n.t > 1.2) return; n.t += dt;
    const k = n.a * Math.exp(-n.t * 4.5) * Math.cos(n.t * 26);
    for (const [geo, rest, y0] of [[S.netGeo, S.netRest, .07], [S.tapeGeo, S.tapeRest, .145]]) { const a = geo.attributes.position; for (let i = 0; i < a.count; i++) { const x = rest[i * 3], y = rest[i * 3 + 1] + y0; a.array[i * 3 + 2] = rest[i * 3 + 2] + k * Math.exp(-((x - n.x) ** 2) * 9) * Math.sin(P.clamp(y / .15, 0, 1) * 2) * Math.max(0, 1 - (x / .915) ** 2); } a.needsUpdate = true; }
  }

  function ball(sc) {
    const tx = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#fbfaf4'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,120,110,.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); g.fillStyle = '#d3281f'; g.font = '800 46px sans-serif'; g.textAlign = 'center'; for (const x of [128, 384]) { g.fillText('★★★', x, 108); g.fillStyle = '#17386e'; g.fillRect(x - 58, 146, 116, 22); g.fillStyle = '#d3281f'; } });
    S.ball = mesh(new TH.SphereGeometry(T.r * 1.12, 28, 20), new TH.MeshStandardMaterial({ map: tx, roughness: .5, emissive: 0xffffff, emissiveIntensity: .13, emissiveMap: tx }), sc);
    const bl = canvasTex(64, 64, g => { const k = g.createRadialGradient(32, 32, 2, 32, 32, 31); k.addColorStop(0, 'rgba(0,0,0,.75)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); });
    S.blob = new TH.Mesh(new TH.PlaneGeometry(1, 1), new TH.MeshBasicMaterial({ map: bl, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); S.blob.rotation.x = -Math.PI / 2; sc.add(S.blob);
    S.ring = new TH.Mesh(new TH.RingGeometry(.8, 1, 40), new TH.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); S.ring.rotation.x = -Math.PI / 2; S.ring.t = 9; sc.add(S.ring);
    const N = S.TN = 26, g = new TH.BufferGeometry(); g.setAttribute('position', new TH.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('color', new TH.BufferAttribute(new Float32Array(N * 8), 4));
    const ix = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix);
    S.trail = new TH.Mesh(g, new TH.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: TH.DoubleSide })); S.trail.frustumCulled = false; sc.add(S.trail); S.hist = VW[0].hist;
    const fl = canvasTex(128, 128, g => { const k = g.createRadialGradient(64, 64, 20, 64, 64, 62); k.addColorStop(0, 'rgba(255,255,255,0)'); k.addColorStop(.62, 'rgba(255,244,214,.9)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); });
    S.flash = new TH.Mesh(new TH.PlaneGeometry(1, 1), new TH.MeshBasicMaterial({ map: fl, transparent: true, depthWrite: false, blending: TH.AdditiveBlending })); S.flash.t = 9; sc.add(S.flash);
    S.streak = new TH.Mesh(new TH.SphereGeometry(T.r * 1.05, 18, 14), new TH.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); sc.add(S.streak);
  }
  // air the paddle has just cut through: a ribbon from handle to tip that shows only on real swings
  const SN = 9; function swoosh(st, dt) {
    if (!S.sw) { const g = new TH.BufferGeometry(); g.setAttribute('position', new TH.BufferAttribute(new Float32Array(SN * 6), 3)); g.setAttribute('color', new TH.BufferAttribute(new Float32Array(SN * 8), 4)); const ix = []; for (let i = 0; i < SN - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix); S.sw = new TH.Mesh(g, new TH.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: TH.DoubleSide, blending: TH.AdditiveBlending })); S.sw.frustumCulled = false; S.scene.add(S.sw); }
    const L = S.swl(), q = st.padQ, p = v3(st.pad.x, st.pad.y, st.pad.z), a = v3(0, .08, 0).applyQuaternion(q).add(p), b = v3(0, -.05, 0).applyQuaternion(q).add(p); if (dt > 0) { const j = L.length ? L[0].a.distanceTo(a) : 0, s = j > .34 ? 0 : j / dt; if (j > .34) L.length = 0; L.unshift({ a, b, s: Math.min(s, 14) }); if (L.length > SN) L.pop(); }
    S.sw.visible = !st.menu && L.length > 2; if (!S.sw.visible) return; const pa = S.sw.geometry.attributes.position, ca = S.sw.geometry.attributes.color;
    for (let i = 0; i < SN; i++) { const o = L[Math.min(i, L.length - 1)], al = P.clamp((o.s - 3) / 8, 0, 1) * .17 * (1 - i / SN) * (i < L.length - 1 ? 1 : 0); pa.setXYZ(i * 2, o.a.x, o.a.y, o.a.z); pa.setXYZ(i * 2 + 1, o.b.x, o.b.y, o.b.z); ca.setXYZW(i * 2, .85, .93, 1, al); ca.setXYZW(i * 2 + 1, .85, .93, 1, al * .25); } pa.needsUpdate = ca.needsUpdate = true;
  }
  S.swl = () => cur.sw;
  S.bounceRing = p => { S.ring.position.set(p.x, T.y + .002, p.z); S.ring.t = 0; };
  const heat = new TH.Color();
  function trailPose(b) {
    S.hist.unshift(v3(b.p.x, b.p.y, b.p.z)); if (S.hist.length > S.TN) S.hist.pop();
    const pa = S.trail.geometry.attributes.position, ca = S.trail.geometry.attributes.color, cam = S.camera.position, n = S.hist.length;
    const sp = P.clamp(P.len(b.w) / 300, 0, 1), vis = P.clamp((P.len(b.v) - 2.5) / 6, 0, 1) * .75; { const t = b.w.x * Math.sign(b.v.z || 1), y = Math.abs(b.w.y); if (y > Math.abs(t)) heat.setRGB(1 - .75 * sp, 1, 1 - .65 * sp); else if (t > 0) heat.setRGB(1, 1 - .62 * sp, 1 - .95 * sp); else heat.setRGB(1 - .15 * sp, 1 - .75 * sp, 1); }
    for (let i = 0; i < S.TN; i++) {
      const p = S.hist[Math.min(i, n - 1)], q = S.hist[Math.min(i + 1, n - 1)], d = v3().subVectors(p, q), s = v3().crossVectors(d, v3().subVectors(cam, p)).normalize().multiplyScalar(T.r * .7 * (1 - i / S.TN));
      pa.setXYZ(i * 2, p.x + s.x, p.y + s.y, p.z + s.z); pa.setXYZ(i * 2 + 1, p.x - s.x, p.y - s.y, p.z - s.z);
      const a = i < n - 1 ? vis * (1 - i / S.TN) ** 1.6 : 0; ca.setXYZW(i * 2, heat.r, heat.g, heat.b, a); ca.setXYZW(i * 2 + 1, heat.r, heat.g, heat.b, a);
    }
    pa.needsUpdate = ca.needsUpdate = true;
  }

  // paddle: origin at the middle of the blade, face normal along z
  function paddle(scale) {
    const g = new TH.Group(), sh = (rx, ry, cut) => { const s = new TH.Shape(); const a = Math.asin(cut); s.absellipse(0, 0, rx, ry, -Math.PI / 2 + a, Math.PI * 1.5 - a, false); s.lineTo(-.016, -ry * 1.05); s.lineTo(.016, -ry * 1.05); return s; };
    const wood = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#cf9f66'; c.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { c.strokeStyle = `rgba(110,65,25,${Math.random() * .3})`; c.lineWidth = Math.random() * 3; const x = Math.random() * w; c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + 8, h * .3, x - 8, h * .6, x + 4, h); c.stroke(); } }); wood.wrapS = wood.wrapT = TH.RepeatWrapping; wood.repeat.set(7, 7);
    const wm = new TH.MeshStandardMaterial({ map: wood, roughness: .5 });
    const ex = (s, d, b) => new TH.ExtrudeGeometry(s, { depth: d, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 40 });
    mesh(ex(sh(.0745, .0785, .22), .006, 0), wm, g).position.z = -.003;
    const rub = c => new TH.MeshPhysicalMaterial({ color: c, roughness: .58, clearcoat: .12, clearcoatRoughness: .5, envMapIntensity: .22, specularIntensity: .5 }), rs = () => { const s = new TH.Shape(); s.absellipse(0, 0, .0735, .0775, -Math.PI / 2 + .42, Math.PI * 1.5 - .42, false); return s; };
    const sp = mat(0xe9b44a, .9);
    for (const s of [1, -1]) { const a = mesh(ex(rs(), .002, 0), sp, g), b = mesh(ex(rs(), .0014, .0004), rub(s > 0 ? 0xd81a20 : 0x101114), g); a.position.z = s > 0 ? .003 : -.005; b.position.z = s > 0 ? .0054 : -.0068; }
    const hs = new TH.Shape(); hs.moveTo(-.0125, -.066); hs.quadraticCurveTo(-.0125, -.12, -.0165, -.178); hs.lineTo(.0165, -.178); hs.quadraticCurveTo(.0125, -.12, .0125, -.066);
    const hm = mat(0x1a2f63, .55); mesh(ex(hs, .017, .003), hm, g).position.z = -.0085; const st = mesh(new TH.BoxGeometry(.006, .1, .0262), mat(0xe8372c, .5), g); st.position.y = -.12;
    g.scale.setScalar(scale); return { g };
  }

  /* ---------- people ---------- */
  const qe = (x, y, z, o = 'YXZ') => new TH.Quaternion().setFromEuler(new TH.Euler(x, y, z, o)), X = v3(1, 0, 0), Y = v3(0, 1, 0);
  function makeFoe(sc) { const r = People.opponent(People.TONES[1]), pad = paddle(1); sc.add(r.group, pad.g); return { r, pad, x: 0, z: -2.1, vx: 0, yaw: 0, look: new TH.Quaternion(), feet: [{ x: .2, z: -2.1, t: 1 }, { x: -.2, z: -2.2, t: 1 }] }; }
  // Kai: the game says where his paddle is; the rest of the body follows.
  S.poseFoe = function (hand, quat, bodyX, bodyZ, fore, look, dt, time) {
    const F = S.foe, r = F.r, id = People.id, k = 1 - Math.exp(-dt * 9), vx = (bodyX - F.x) * 9; F.vx += (vx - F.vx) * k; F.x += (bodyX - F.x) * k; F.z += (bodyZ - F.z) * k;
    const wantYaw = P.clamp(fore * -.55 + (hand.z - F.z - .42) * 1.5 * (fore > .5 ? 1 : -.6), -.95, .5); F.yaw += (wantYaw - F.yaw) * k;
    const hip = People.rest('root'), bob = Math.sin(time * 5.4) * .011, crouch = .15 + Math.min(.05, Math.abs(F.vx) * .03);
    r.root.set(F.x - hip.x, bob - crouch, F.z - hip.z - .12);
    const lean = .30, side = P.clamp(-F.vx * .06, -.14, .14); r.W[id('root')] = qe(lean * .45, F.yaw * .45, side);
    for (const b of ['spine05', 'spine04', 'spine03', 'spine02', 'spine01']) r.L[id(b)] = qe(.07, F.yaw * .11, -side * .1);
    for (const b of ['neck01', 'neck02', 'neck03']) r.L[id(b)] = qe(-.13, -F.yaw * .2, 0);
    r.solve(); const hp = r.P[id('head')], d = v3(look.x - hp.x, look.y - hp.y, look.z - hp.z); F.look.slerp(qe(P.clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)) - .06, -.3, .5), P.clamp(Math.atan2(d.x, d.z), -.8, .8), side * .4), k); r.W[id('head')] = F.look.clone();
    const h = People.handFor(v3(hand.x, hand.y, hand.z), quat), a = People.armTo(r, '.R', h, v3(-.55 + fore * .1, -1, -.35)); const miss = a.end.clone().sub(h.p);
    F.pad.g.position.set(hand.x + miss.x, hand.y + miss.y, hand.z + miss.z); F.pad.g.quaternion.copy(quat);
    // the free hand balances the stroke
    const c = r.P[id('spine01')], fy = new TH.Quaternion().setFromAxisAngle(Y, F.yaw * .8), fp = v3(.30 + .08 * fore, -.20 + bob + .05 * fore, .34).applyQuaternion(fy).add(c); People.armTo(r, '.L', { p: fp, Q: fy.clone().multiply(qe(-1.15, .5, -.35)) }, v3(.7, -1, -.3));
    F.feet.forEach((f, i) => { const s = i ? -1 : 1, tx = F.x + s * .27, tz = F.z - .1 + (i ? -.12 : .05); if (f.t >= 1 && Math.hypot(tx - f.x, tz - f.z) > .11 && F.feet[1 - i].t >= .75) { f.t = 0; f.a = { x: f.x, z: f.z }; } let y = 0; if (f.t < 1) { f.t = Math.min(1, f.t + dt * 6.5); const e = f.t * f.t * (3 - 2 * f.t); f.x = f.a.x + (tx - f.a.x) * e; f.z = f.a.z + (tz - f.a.z) * e; y = Math.sin(f.t * Math.PI) * .06; }
      People.legTo(r, i ? '.R' : '.L', v3(f.x, People.rest('foot.L').y + y, f.z), v3(s * .35, 0, 1), qe(y * 3, s * .28 + F.yaw * .2, 0)); });
    r.solve(); r.commit();
  };
  // You: shoulder just below the camera, elbow and wrist follow the paddle
  S.poseMe = function (st) {
    const r = S.arm, id = People.id, sh = v3(st.body + .27, 1.0 + (st.pad.y - .95) * .35, st.pad.z + .66), pp = v3(st.pad.x, st.pad.y, st.pad.z); r.root.set(0, 0, 0); r.fix = r.fix || {};
    const h = People.handFor(pp, st.padQ, 1.06), a = id('upperarm01.R'), rest = People.rest('upperarm01.R').distanceTo(People.rest('lowerarm01.R')) + People.rest('lowerarm01.R').distanceTo(People.rest('wrist.R'));
    const d = h.p.clone().sub(sh), D = d.length(); if (D > rest * .97) sh.addScaledVector(d, (D - rest * .97) / D);     // step in when it is out of reach
    r.fix[a] = sh; r.fix[id('wrist.R')] = h.p; r.P[a].copy(sh); People.armTo(r, '.R', h, v3(.9, -.75, .1));
    // the sleeve is cut from the shirt, so every bone above the arm rides along with the shoulder
    const lift = new TH.Quaternion().slerp(r.W[a], .75), a0 = People.rest('upperarm01.R'); if (!S.above) { const kids = new Set([a]); People.info.bones.forEach((b, i) => { if (kids.has(b.p)) kids.add(i); }); S.above = People.info.bones.map((b, i) => i).filter(i => !kids.has(i)); }
    for (const i of S.above) { r.W[i] = lift; r.fix[i] = People.rest(People.info.bones[i].n).clone().sub(a0).applyQuaternion(lift).add(sh); }
    r.solve(); r.commit();
    { const el = r.P[id('lowerarm01.R')], a = sh.clone().lerp(el, .12), b = v3(S.camera.position.x + .16, S.camera.position.y - .72, S.camera.position.z + .12), d = b.clone().sub(a), l = d.length(); S.upper.position.copy(a); S.upper.scale.set(1, l, 1); S.upper.quaternion.setFromUnitVectors(Y, d.divideScalar(l)); }
    S.me.g.position.copy(pp); S.me.g.quaternion.copy(st.padQ);
  };
  S.tone = i => { S.arm.skin.color.set(People.TONES[i]); };

  // the page can lay itself out sideways, so sizes come from here and not from the window
  S.rot = false; S.W = () => S.rot ? innerHeight : innerWidth; S.H = () => S.rot ? innerWidth : innerHeight; S.two = false;
  // one set of moving parts per point of view
  const newView = () => ({ cam: v3(0, 1.42, -.1), hist: [], F: null, sw: [] }), VW = [newView(), newView()]; let cur = VW[0], camP = cur.cam;
  const lens = () => { const c = S.camera; S.wide = c.aspect > 1.1; S.fov = S.wide ? (c.aspect > 1.9 ? 53 : 57) : P.clamp(2 * Math.atan(.49 / c.aspect) * 57.3, 46, 82); S.menuF = null; c.fov = S.fov; c.updateProjectionMatrix(); };
  S.resize = function () { const w = S.W(), h = S.H(); S.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, S.pr || 2)); S.renderer.setSize(w, h, false); S.camera.aspect = (S.two ? w / 2 : w) / h; lens(); S.renderer.setViewport(0, 0, w, h); S.renderer.setScissorTest(false); };
  // Two points of view side by side. a and b: { st, foe: { hand, q, x, z, f } }, each seen from its own end
  S.pair = function (a, b, dt, time, own) {
    const w = S.W(), h = S.H(), r = S.renderer, half = Math.floor(w / 2) - 2; r.setScissorTest(true); let keep = null;
    [a, b].forEach((o, i) => { S.use(i); const v3_ = o.foe.hand; S.poseFoe(v3(v3_.x, v3_.y, v3_.z), o.foe.q, o.foe.x, o.foe.z, o.foe.f, o.st.ball.p, dt, time); const x = i ? w - half : 0; r.setViewport(x, 0, half, h); r.setScissor(x, 0, half, h); S.frame(o.st, dt, time, i === 1); if (i === own) keep = [S.camera.position.clone(), S.camera.quaternion.clone()]; });
    if (keep) { S.camera.position.copy(keep[0]); S.camera.quaternion.copy(keep[1]); S.camera.updateMatrixWorld(); } S.use(0);
  };
  S.use = i => { cur.F = S.foe; cur = VW[i]; camP = cur.cam; S.hist = cur.hist; if (!cur.F) { const F = S.foe; cur.F = { ...F, look: F.look.clone(), feet: F.feet.map(f => ({ ...f })) }; } S.foe = cur.F; };
  S.frame = function (st, dt, time, second) {
    const k = 1 - Math.exp(-dt * 5); camP.lerp(st.menu ? v3(Math.sin(time * .16) * .5 - .1, 1.42, -.1) : v3(st.body * .42 + .02, 1.70 + .06 * (st.pad.y - 1), 2.7 - P.clamp(1.7 - st.pad.z, 0, .8) * .55), S.snap ? 1 : k * (st.menu ? .5 : 1));
    const c = S.camera, sh = st.shake || 0; c.position.set(camP.x + (Math.random() - .5) * sh, camP.y + (Math.random() - .5) * sh, camP.z); if (st.menu) c.lookAt(S.foe.x + .02, .86, -2.1); else c.lookAt(camP.x * .45 + P.clamp(st.ball.p.x, -1, 1) * .05, S.wide ? .55 : .62, S.wide ? -.1 : -.45); const kick = (st.kick || 0) * 2.2; if (Math.abs((S.kf || 0) - kick) > .01 || S.menuF !== st.menu) { S.kf = kick; S.menuF = st.menu; c.fov = (st.menu ? Math.min(S.fov, 48) : S.fov) - kick; c.updateProjectionMatrix(); }
    S.me.g.visible = S.arm.group.visible = S.upper.visible = !st.menu; if (!st.menu) S.poseMe(st);
    const b = st.ball; S.ball.visible = b.show; S.ball.position.set(b.p.x, b.p.y, b.p.z); const w = P.len(b.w) * Math.min(1, st.ts); if (w > .1) S.ball.quaternion.premultiply(new TH.Quaternion().setFromAxisAngle(v3(b.w.x, b.w.y, b.w.z).normalize(), w * dt * .35));
    const on = Math.abs(b.p.x) < T.hw && Math.abs(b.p.z) < T.hl && b.p.y > T.y, gy = on ? T.y : 0, hgt = b.p.y - gy; S.blob.visible = b.show; S.blob.position.set(b.p.x, gy + .0025, b.p.z); S.blob.scale.setScalar(.055 + hgt * .09); S.blob.material.opacity = P.clamp(.85 - hgt * .8, .15, .85);
    trailPose(b); swoosh(st, dt); if (second) S.ring.position.set(-S.ring.position.x, S.ring.position.y, -S.ring.position.z); else { S.ring.t += dt * 3.2; S.flash.t += dt * 6; }
    S.flash.visible = S.flash.t < 1 && (!S.two || !!st.near); if (S.flash.visible) { S.flash.position.set(st.hitP.x, st.hitP.y, st.hitP.z - .02); S.flash.quaternion.copy(c.quaternion); S.flash.scale.setScalar(.05 + S.flash.t * (.1 + .22 * st.hitK)); S.flash.material.opacity = (1 - S.flash.t) * (.35 + .6 * st.hitK); }
    { const sp = P.len(b.v), k = P.clamp((sp - 9) / 14, 0, 1) * .9; S.streak.visible = b.show && k > .02; if (S.streak.visible) { S.streak.position.copy(S.ball.position); S.streak.quaternion.setFromUnitVectors(Y, v3(b.v.x, b.v.y, b.v.z).normalize()); S.streak.scale.set(1, 1 + k * 3.2, 1); S.streak.material.opacity = .28 + .22 * k; } } S.ring.scale.setScalar(.02 + S.ring.t * .07); S.ring.material.opacity = Math.max(0, .55 * (1 - S.ring.t));
    if (second) { S.renderer.render(S.scene, c); S.ring.position.set(-S.ring.position.x, S.ring.position.y, -S.ring.position.z); return; }
    S.cheer *= Math.exp(-dt * .9); if (S.cheer > .03 || (S.cf = (S.cf | 0) + 1) % 4 === 0) crowdPose(time); netPose(dt);
    S.renderer.render(S.scene, c);
  };
})();
