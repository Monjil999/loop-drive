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
    const r = S.renderer = new TH.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.outputColorSpace = TH.SRGBColorSpace; r.toneMapping = TH.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; Lens.init(r); if (!Lens.ok) Lens.level = 0;
    r.shadowMap.enabled = true; r.shadowMap.type = TH.PCFSoftShadowMap;
    const sc = S.scene = new TH.Scene(); sc.background = new TH.Color(0x05070c); sc.fog = new TH.Fog(0x0a0f1a, 9, 30);
    S.camera = new TH.PerspectiveCamera(60, 1, .05, 60);

    // reflections: a dark hall with rows of ceiling panels
    const env = new TH.Scene(); env.background = new TH.Color(0x11151f);
    const panel = new TH.MeshBasicMaterial({ color: new TH.Color(9, 9.3, 10) });
    for (const x of [-3, 0, 3]) for (const z of [-5, -1.5, 2]) { const p = new TH.Mesh(new TH.BoxGeometry(1.7, .05, .5), panel); p.position.set(x, 5.5, z); env.add(p); }
    const wall = new TH.Mesh(new TH.BoxGeometry(20, 2, .1), new TH.MeshBasicMaterial({ color: 0x27406b })); wall.position.set(0, .6, -9); env.add(wall);
    const flo = new TH.Mesh(new TH.BoxGeometry(20, .1, 20), new TH.MeshBasicMaterial({ color: 0x5c1a1c })); flo.position.y = -1.5; env.add(flo);
    const pm = new TH.PMREMGenerator(r); sc.environment = pm.fromScene(env, .03).texture;

    // hall lighting: a big soft bank straight above, a cooler one from behind Kai, very little from the camera's side
    sc.add(new TH.HemisphereLight(0xdfe9ff, 0x7a3a34, .62));
    const key = new TH.SpotLight(0xfff3e0, 215, 17, .60, .7, 2); key.position.set(-1.9, 7.2, .4); key.target.position.set(.1, .4, -.5);
    S.key = key; key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 4; key.shadow.camera.far = 9; key.shadow.bias = -.0005; key.shadow.normalBias = .012;
    sc.add(key, key.target);
    const rim = new TH.DirectionalLight(0xb4cfff, 1.7); rim.position.set(3.2, 5, -6.5); sc.add(rim); const rim2 = new TH.DirectionalLight(0xffe2c2, .7); rim2.position.set(-5, 4, -4); sc.add(rim2);
    const fill = new TH.DirectionalLight(0xf2f5ff, .62); fill.position.set(1.4, 3.4, 5); sc.add(fill);

    arena(sc); table(sc); ball(sc);
    S.me = paddle(1.06); S.left = People.leftArm(S.toneI = 1); S.left.group.scale.x = -1; sc.add(S.left.group); S.arm = People.player(People.TONES[1]); sc.add(S.me.g, S.arm.group);
    { const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push(new TH.Vector2(.074 + .05 * u + .012 * Math.sin(u * 3.1), u)); } S.upper = mesh(new TH.LatheGeometry(pts, 26), S.arm.cloth, sc, false); S.upper.scale.z = .85; S.upperL = S.upper.clone(); sc.add(S.upperL); }
    S.foe = makeFoe(sc); S.noMirror.push(...S.hideInMirror, S.blob, S.ring, S.trail, S.flash, S.upper, S.arm.group, S.upperL, S.left.group);
    S.feetSh = [0, 1].map(() => { const m = new TH.Mesh(new TH.PlaneGeometry(.30, .46), S.blob.material.clone()); m.rotation.x = -Math.PI / 2; m.material.opacity = .6; sc.add(m); return m; });
    S.resize();
  };

  // vinyl court: a fine pebbled skin that breaks up the light
  const pebble = () => { const t = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const k = 90 + Math.random() * 90 | 0; g.fillStyle = `rgb(${k},${k},${k})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1.5 + Math.random() * 3, 0, 7); g.fill(); } }, false); t.wrapS = t.wrapT = TH.RepeatWrapping; t.repeat.set(70, 70); return t; };
  function arena(sc) {
    const ft = canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = '#74201f'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { const x = Math.random() * w, y = Math.random() * h, q = 60 + Math.random() * 200, k = g.createRadialGradient(x, y, 0, x, y, q), a = Math.random() * .07; k.addColorStop(0, Math.random() < .5 ? `rgba(255,190,170,${a})` : `rgba(20,0,0,${a * 1.6})`); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(0, 0, w, h); } for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(20,5,5,${Math.random() * .12})`; g.lineWidth = 1 + Math.random() * 4; const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6.3; g.beginPath(); g.arc(x, y, 14 + Math.random() * 30, a, a + .6 + Math.random()); g.stroke(); } grain(g, w, h, 30000, .06); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2; for (let x = 0; x <= w; x += 256) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } });
    ft.wrapS = ft.wrapT = TH.RepeatWrapping; ft.repeat.set(3, 3);
    const f = mesh(new TH.PlaneGeometry(24, 24), new TH.MeshStandardMaterial({ map: ft, roughness: .5, envMapIntensity: .34, bumpMap: pebble(), bumpScale: .22 }), sc, false); f.rotation.x = -Math.PI / 2;
    { const sh = canvasTex(256, 256, (g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const f = q => { q = Math.abs(q * 2 - 1); return 1 - P.clamp((q - .42) / .5, 0, 1); }, a = f(x / w), b = f(y / h); im.data[(y * w + x) * 4 + 3] = 150 * (a * a * (3 - 2 * a)) * (b * b * (3 - 2 * b)); } g.putImageData(im, 0, 0); }); const p = new TH.Mesh(new TH.PlaneGeometry(3, 4.6), new TH.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })); p.rotation.x = -Math.PI / 2; p.position.y = .004; sc.add(p); }
    const lineM = mat(0xe4e2da, .55);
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
    S.hideInMirror = []; S.crowd = makeCrowd(sc); S.cheer = 0;
    // hanging screen
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 420; S.board = { cv, t: new TH.CanvasTexture(cv) }; S.board.t.colorSpace = TH.SRGBColorSpace;
    const scr = new TH.Mesh(new TH.PlaneGeometry(4.4, 1.8), new TH.MeshBasicMaterial({ map: S.board.t, fog: false })); scr.position.set(0, 4.5, -9.2); scr.rotation.x = .12; sc.add(scr);
    const fr = mesh(new TH.BoxGeometry(4.6, 2, .12), mat(0x0b0e15, .4), sc, false); fr.position.set(0, 4.5, -9.29); fr.rotation.x = .12;
    // lamps
    const lm = new TH.MeshBasicMaterial({ color: new TH.Color(7, 7.2, 7.8), fog: false });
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
      g.setAttribute('position', new TH.BufferAttribute(out, 3)); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); g.setAttribute('normal', new TH.BufferAttribute(new Float32Array(p.count * 3), 3)); g.computeVertexNormals();
      const code = new Float32Array(p.count); for (let i = 0; i < p.count; i++) { code[i] = Math.round(src.attributes.uv.getX(i) * 3); if (code[i] === 1) { const y = p.getY(i), x = Math.abs(p.getX(i)); if (y < .09) code[i] = 3; else if (y < .95 && x < .34 && m !== 2) code[i] = 2; else if (m === 0 && y > 1.0 && x > .2 && x < .62 && y < 1.5) code[i] = 0; } } g.setAttribute('aCode', new TH.BufferAttribute(code, 1)); const tone = new Float32Array(per * 3);
      const mm = new TH.MeshLambertMaterial({ color: 0xffffff }); mm.onBeforeCompile = s => { s.vertexShader = 'attribute float aCode; attribute vec3 aTone;\n' + s.vertexShader.replace('#include <color_vertex>', 'vColor = aCode < .5 ? instanceColor : aCode < 1.5 ? aTone : aCode < 2.5 ? mix(vec3(.012,.018,.035), instanceColor.bgr * .35, .4) : vec3(.012,.008,.006);'); };
      const im = new TH.InstancedMesh(g, mm, per); im.at = [];
      for (let i = 0; i < per; i++) { c.setHex(shirts[Math.random() * shirts.length | 0]).multiplyScalar(.34); im.setColorAt(i, c); c.setHex(skins[Math.random() * 5 | 0]).multiplyScalar(.4); tone.set([c.r, c.g, c.b], i * 3); }
      g.setAttribute('aTone', new TH.InstancedBufferAttribute(tone, 3)); im.frustumCulled = false; sc.add(im); sets.push(im); S.hideInMirror.push(im);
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

  // The playing surface mirrors what stands on it, softly. The mirror picture is drawn small and read blurred.
  function mirror(m) {
    const rt = S.mir = new TH.WebGLRenderTarget(512, 512, { type: TH.HalfFloatType, generateMipmaps: true, minFilter: TH.LinearMipmapLinearFilter }); S.mirU = { tMir: { value: rt.texture }, mMir: { value: new TH.Matrix4() }, kMir: { value: 1 } };
    m.onBeforeCompile = s => { Object.assign(s.uniforms, S.mirU); s.vertexShader = 'uniform mat4 mMir; varying vec4 vMir;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vMir = mMir * modelMatrix * vec4(transformed, 1.);');
      s.fragmentShader = 'uniform sampler2D tMir; uniform float kMir; varying vec4 vMir;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{ vec2 q = vMir.xy / vMir.w; float f = .02 + .42 * pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 4.); vec3 r = textureLod(tMir, q, 2.6).rgb * .5 + textureLod(tMir, q, 4.).rgb * .5; outgoingLight += min(r, vec3(3.)) * f * kMir; }\n#include <opaque_fragment>`); }; return m;
  }
  const mc = new TH.PerspectiveCamera(), mp = new TH.Plane(), v4 = new TH.Vector4(), q4 = new TH.Vector4();
  function reflect(c) {
    if (!S.mir || Lens.level < 1 || (S.isBig && (S.two || S.k < .6))) { if (S.mirU) S.mirU.kMir.value = 0; return; } S.mirU.kMir.value = 1; c.updateMatrixWorld();
    // the same camera seen from under the table top
    const p = c.position, d = v3(0, 0, -1).applyQuaternion(c.quaternion), u = v3(0, 1, 0).applyQuaternion(c.quaternion), y = T.y; mc.position.set(p.x, 2 * y - p.y, p.z); mc.up.set(u.x, -u.y, u.z); mc.lookAt(p.x + d.x, 2 * y - p.y - d.y, p.z + d.z); mc.updateMatrixWorld(); mc.projectionMatrix.copy(c.projectionMatrix);
    S.mirU.mMir.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse);
    mp.set(v3(0, 1, 0), -y - .002).applyMatrix4(mc.matrixWorldInverse); v4.set(mp.normal.x, mp.normal.y, mp.normal.z, mp.constant); const m = mc.projectionMatrix, e = m.elements; q4.set((Math.sign(v4.x) + e[8]) / e[0], (Math.sign(v4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); v4.multiplyScalar(2 / v4.dot(q4)); e[2] = v4.x; e[6] = v4.y; e[10] = v4.z + 1; e[14] = v4.w; mc.projectionMatrixInverse.copy(m).invert();
    const r = S.renderer, hid = S.noMirror.filter(o => o.visible); hid.forEach(o => o.visible = false); const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(S.mir); r.clear(); r.render(S.scene, mc); r.setRenderTarget(null); r.shadowMap.autoUpdate = sh; hid.forEach(o => o.visible = true);
  }
  function table(sc) {
    const g = S.table = new TH.Group(); sc.add(g);
    const px = 1000 / 1.525, h = Math.round(2.74 * px);
    const tex = canvasTex(1000, h, (c, w) => { c.fillStyle = '#143f86'; c.fillRect(0, 0, w, h); grain(c, w, h, 40000, .05); for (let i = 0; i < 90; i++) { c.strokeStyle = `rgba(255,255,255,${Math.random() * .035})`; c.lineWidth = 1; const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 60, y + Math.sin(a) * 60); c.stroke(); } for (let i = 0; i < 120; i++) { c.fillStyle = `rgba(230,236,255,${Math.random() * .05})`; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 5 + Math.random() * 5, 0, 7); c.fill(); } c.fillStyle = '#f5f7fa'; const l = 20 / 1000 * px; c.fillRect(0, 0, w, l); c.fillRect(0, h - l, w, l); c.fillRect(0, 0, l, h); c.fillRect(w - l, 0, l, h); c.fillRect(w / 2 - 1.5 * px / 1000, 0, 3 * px / 1000, h); });
    const top = S.topM = mirror(new TH.MeshStandardMaterial({ map: tex, roughness: .5, envMapIntensity: .3 })), side = mat(0x0d2f68, .5);
    mesh(new TH.BoxGeometry(1.525, .025, 2.74), [side, side, top, side, side, side], g).position.y = T.y - .0125; S.noMirror = [g.children[0]];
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
    S.ball = mesh(new TH.SphereGeometry(T.r * 1.12, 28, 20), new TH.MeshStandardMaterial({ map: tx, roughness: .38, emissive: 0xfff4e8, emissiveIntensity: .07, emissiveMap: tx }), sc);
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
    for (let i = 0; i < SN; i++) { const o = L[Math.min(i, L.length - 1)], al = P.clamp((o.s - 3) / 8, 0, 1) * (i < 2 ? 0 : .17) * (1 - i / SN) * (i < L.length - 1 ? 1 : 0); pa.setXYZ(i * 2, o.a.x, o.a.y, o.a.z); pa.setXYZ(i * 2 + 1, o.b.x, o.b.y, o.b.z); ca.setXYZW(i * 2, .85, .93, 1, al); ca.setXYZW(i * 2 + 1, .85, .93, 1, al * .25); } pa.needsUpdate = ca.needsUpdate = true;
  }
  S.swl = () => cur.sw;
  S.bounceRing = p => { S.ring.position.set(p.x, T.y + .002, p.z); S.ring.t = 0; };
  const heat = new TH.Color();
  function trailPose(b) {
    S.hist.unshift(v3(b.p.x, b.p.y, b.p.z)); if (S.hist.length > S.TN) S.hist.pop();
    const pa = S.trail.geometry.attributes.position, ca = S.trail.geometry.attributes.color, cam = S.camera.position, n = S.hist.length;
    const sp = P.clamp(P.len(b.w) / 300, 0, 1), vis = P.clamp((P.len(b.v) - 2.5) / 6, 0, 1) * .5; { const t = b.w.x * Math.sign(b.v.z || 1), y = Math.abs(b.w.y); if (y > Math.abs(t)) heat.setRGB(1 - .75 * sp, 1, 1 - .65 * sp); else if (t > 0) heat.setRGB(1, 1 - .62 * sp, 1 - .95 * sp); else heat.setRGB(1 - .15 * sp, 1 - .75 * sp, 1); }
    for (let i = 0; i < S.TN; i++) {
      const p = S.hist[Math.min(i, n - 1)], q = S.hist[Math.min(i + 1, n - 1)], d = v3().subVectors(p, q), s = v3().crossVectors(d, v3().subVectors(cam, p)).normalize().multiplyScalar(T.r * .7 * (1 - i / S.TN));
      pa.setXYZ(i * 2, p.x + s.x, p.y + s.y, p.z + s.z); pa.setXYZ(i * 2 + 1, p.x - s.x, p.y - s.y, p.z - s.z);
      const a = i < n - 1 ? vis * (1 - i / S.TN) ** 1.6 : 0; ca.setXYZW(i * 2, heat.r, heat.g, heat.b, a); ca.setXYZW(i * 2 + 1, heat.r, heat.g, heat.b, a);
    }
    pa.needsUpdate = ca.needsUpdate = true;
  }

  const worn = () => S.wornT || (S.wornT = (() => { const t = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#7c7c7c'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 7) for (let x = (y / 7 % 2) * 4; x < w; x += 8) { g.fillStyle = 'rgba(150,150,150,.35)'; g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); } for (let i = 0; i < 26; i++) { const x = w * (.5 + (Math.random() - .5) * .7), y = h * (.5 + (Math.random() - .5) * .7), q = 26 + Math.random() * 20, k = g.createRadialGradient(x, y, 2, x, y, q); k.addColorStop(0, 'rgba(205,205,205,.35)'); k.addColorStop(.8, 'rgba(185,185,185,.22)'); k.addColorStop(1, 'rgba(180,180,180,0)'); g.fillStyle = k; g.fillRect(x - q, y - q, q * 2, q * 2); } grain(g, w, h, 9000, .12); }, false); t.wrapS = t.wrapT = TH.RepeatWrapping; t.repeat.set(6, 6); t.offset.set(.5, .5); return t; })());
  // paddle: origin at the middle of the blade, face normal along z
  function paddle(scale) {
    const g = new TH.Group(), sh = (rx, ry, cut) => { const s = new TH.Shape(); const a = Math.asin(cut); s.absellipse(0, 0, rx, ry, -Math.PI / 2 + a, Math.PI * 1.5 - a, false); s.lineTo(-.016, -ry * 1.05); s.lineTo(.016, -ry * 1.05); return s; };
    const wood = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#cf9f66'; c.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { c.strokeStyle = `rgba(110,65,25,${Math.random() * .3})`; c.lineWidth = Math.random() * 3; const x = Math.random() * w; c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + 8, h * .3, x - 8, h * .6, x + 4, h); c.stroke(); } }); wood.wrapS = wood.wrapT = TH.RepeatWrapping; wood.repeat.set(7, 7);
    const wm = new TH.MeshStandardMaterial({ map: wood, roughness: .5 });
    const ex = (s, d, b) => new TH.ExtrudeGeometry(s, { depth: d, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 40 });
    mesh(ex(sh(.0745, .0785, .22), .006, 0), wm, g).position.z = -.003;
    const rub = c => new TH.MeshPhysicalMaterial({ color: c, roughness: 1, roughnessMap: worn(), bumpMap: S.wornT, bumpScale: .25, sheen: .25, sheenRoughness: .5, sheenColor: new TH.Color(c).lerp(new TH.Color(0xffffff), .3), envMapIntensity: .55, specularIntensity: .6 }), rs = () => { const s = new TH.Shape(); s.absellipse(0, 0, .0735, .0775, -Math.PI / 2 + .42, Math.PI * 1.5 - .42, false); return s; };
    const sp = mat(0xe9b44a, .9);
    for (const s of [1, -1]) { const a = mesh(ex(rs(), .002, 0), sp, g), b = mesh(ex(rs(), .0014, .0004), rub(s > 0 ? 0xd81a20 : 0x101114), g); a.position.z = s > 0 ? .003 : -.005; b.position.z = s > 0 ? .0054 : -.0068; }
    const hs = new TH.Shape(); hs.moveTo(-.0125, -.066); hs.quadraticCurveTo(-.0125, -.12, -.0165, -.178); hs.lineTo(.0165, -.178); hs.quadraticCurveTo(.0125, -.12, .0125, -.066);
    const hm = mat(0x1a2f63, .55); mesh(ex(hs, .017, .003), hm, g).position.z = -.0085; const st = mesh(new TH.BoxGeometry(.006, .1, .0262), mat(0xe8372c, .5), g); st.position.y = -.12;
    g.scale.setScalar(scale); return { g };
  }

  /* ---------- people ---------- */
  const qe = (x, y, z, o = 'YXZ') => new TH.Quaternion().setFromEuler(new TH.Euler(x, y, z, o)), X = v3(1, 0, 0), Y = v3(0, 1, 0);
  function makeFoe(sc) { const r = People.opponent(People.TONES[1]), pad = paddle(1); sc.add(r.group, pad.g); return { r, pad, x: 0, z: -2.1, vx: 0, yaw: 0, look: new TH.Quaternion(), feet: [{ x: .2, z: -2.1, t: 1 }, { x: -.2, z: -2.2, t: 1 }] }; }
  // Kai: the game says where his paddle is; the rest of the body follows, from the legs up. Springs carry the weight, so he loads,
  // drives through the ball, overshoots a little and settles, instead of sliding from pose to pose.
  const spring = (o, k, to, dt, f, z) => { const s = o[k] || (o[k] = { x: to, v: 0 }), n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; for (let i = 0; i < n; i++) { s.v += (f * f * (to - s.x) - 2 * z * f * s.v) * h; s.x += s.v * h; } return s.x; };
  const ease = t => t * t * (3 - 2 * t);
  S.poseFoe = function (hand, quat, bodyX, bodyZ, fore, look, dt, time) {
    const F = S.foe, r = F.r, id = People.id, k = 1 - Math.exp(-dt * 9), sp = F.sp || (F.sp = {}); dt = Math.min(dt, .05);
    const x0 = F.x; F.x = spring(sp, 'x', bodyX, dt, 10, .92); F.z = spring(sp, 'z', bodyZ, dt, 9, .95); const vx = dt > 0 ? (F.x - x0) / dt : F.vx; F.vx += (vx - F.vx) * k;
    // how the paddle hand is moving, for the hips to lead and the free arm to answer
    if (dt > 0) { if (F.ph) { const q = 1 - Math.exp(-dt * 22); F.hv = F.hv || v3(); F.hv.lerp(v3(hand.x - F.ph.x, hand.y - F.ph.y, hand.z - F.ph.z).divideScalar(dt).clampLength(0, 9), q); } F.ph = v3(hand.x, hand.y, hand.z); } const hv = F.hv || v3();
    // split step: a small hop as you strike, landing ready to push off
    if (F.lz !== undefined && dt > 0) { const dz = look.z - F.lz; if (Math.abs(dz) < .7) { const s = Math.sign(dz); if (s < 0 && F.ls > 0 && look.z > .3) F.hop = 0; if (s) F.ls = s; } } F.lz = look.z; F.hop = (F.hop === undefined ? 9 : F.hop) + dt * 3.1; const hop = F.hop < 1 ? Math.sin(F.hop * Math.PI) : 0, land = F.hop > .8 && F.hop < 2 ? Math.sin((F.hop - .8) / 1.2 * Math.PI) : 0;
    const reach = (hand.z - F.z - .42) * 1.5, want = P.clamp(fore * -.55 + reach * (fore > .5 ? 1 : -.6), -.95, .5);
    const hips = spring(sp, 'hip', want * .72 - hv.x * .03, dt, 15, .62), chest = spring(sp, 'yaw', want, dt, 11, .60); F.yaw = chest;
    const low = spring(sp, 'low', Math.max(0, 1.02 - hand.y) * .30 + land * .045 - hop * .018 + Math.min(.05, Math.abs(F.vx) * .03), dt, 13, .7);
    const br = Math.sin(time * 2.1), idle = Math.sin(time * 1.3) * .012 * (1 - Math.min(1, Math.abs(F.vx))), hip = People.rest('root'), bob = Math.sin(time * 4.6) * .005 * (1 - Math.min(1, hv.length() / 3)), crouch = .155 + low;
    r.root.set(F.x - hip.x + idle - Math.sin(hips) * .02, bob - crouch, F.z - hip.z - .12 + hv.z * .008);
    const lean = .32 + low * .5, side = spring(sp, 'side', P.clamp(-F.vx * .07 - (hand.x - F.x + .45) * .10, -.17, .17), dt, 10, .7); r.W[id('root')] = qe(lean * .42, hips * .62, side * .7);
    const turn = (chest - hips * .62); ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'].forEach((b, i) => { r.L[id(b)] = qe(.078 + (i > 1 ? br * .0045 : 0), turn * [.10, .15, .2, .22, .2][i], -side * .12 + idle * 1.5); });
    for (const [q, m] of [['.R', -1], ['.L', 1]]) r.L[id('clavicle' + q)] = qe(0, (m < 0 ? P.clamp(hv.z * -.035 + (hand.z - F.z - .4) * -.22, -.22, .22) : 0), m * (.02 + br * .008) + (m < 0 ? P.clamp((hand.y - 1.05) * -.35, -.22, .05) : 0));
    for (const b of ['neck01', 'neck02', 'neck03']) r.L[id(b)] = qe(-.13, -chest * .2, 0);
    r.solve(); const hp = r.P[id('head')], d = v3(look.x - hp.x, look.y - hp.y, look.z - hp.z), ly = Math.atan2(d.x, d.z), lp = -Math.atan2(d.y, Math.hypot(d.x, d.z)); F.look.slerp(qe(P.clamp(lp * .75 - .05, -.3, .42), P.clamp(ly, -.8, .8), side * .3), 1 - Math.exp(-dt * 11)); r.W[id('head')] = F.look.clone();
    // the eyes get to the ball before the head does; lids follow the eyes and blink
    { const e = v3(d.x, d.y, d.z).normalize().applyQuaternion(F.look.clone().invert()), ex = P.clamp(-Math.asin(P.clamp(e.y, -1, 1)), -.3, .38), ey = P.clamp(Math.atan2(e.x, e.z), -.42, .42); F.bl = (F.bl === undefined ? 2 : F.bl) - dt; if (F.bl < -.16) F.bl = 1.4 + Math.random() * 3.4; const shut = F.bl < 0 ? Math.sin(-F.bl / .16 * Math.PI) : 0;
      for (const q of ['.L', '.R']) { r.L[id('eye' + q)] = qe(ex, ey, 0); r.L[id('orbicularis03' + q)] = qe(-.02 + ex * .38 + shut * .52, 0, 0); r.L[id('orbicularis04' + q)] = qe(-shut * .10, 0, 0); } r.L[id('jaw')] = qe(.018 + br * .008 + P.clamp(hv.length() * .008, 0, .05), 0, 0); }
    const h = People.handFor(v3(hand.x, hand.y, hand.z), quat), a = People.armTo(r, '.R', h, v3(-.55 + fore * .1, -1, -.35)); const miss = a.end.clone().sub(h.p);
    F.pad.g.position.set(hand.x + miss.x, hand.y + miss.y, hand.z + miss.z); F.pad.g.quaternion.copy(quat);
    // the free arm balances the stroke: up and forward as he loads, tucked in as he swings through
    const c = r.P[id('spine01')], fy = new TH.Quaternion().setFromAxisAngle(Y, chest * .8), fs = spring(sp, 'fs', P.clamp(hv.z * .06, -.12, .2), dt, 12, .55), hq = fy.clone().multiply(qe(-1.15 + fs, .5, -.35)), fp = v3(.31 + .07 * fore - fs * .4, -.21 + .06 * fore + fs * .5 + br * .004, .33 - fs * .9).applyQuaternion(fy).add(c);
    // before his serve the ball rests on the open palm, and the same hand throws it
    const sv = S.foeBall ? 1 : 0, u = F.sv = (F.sv || 0) + (sv - (F.sv || 0)) * (1 - Math.exp(-dt * (sv ? 11 : 6))); if (u > .01) { const H = People.H['.L'], up = palmUp(H), off = H.w.clone().lerp(H.web, .95).addScaledVector(H.t, -.028).addScaledVector(H.pn, .034).sub(H.w).applyQuaternion(up); if (S.foeBall) F.sb = v3(S.foeBall.x, S.foeBall.y, S.foeBall.z); if (F.sb) { fp.lerp(F.sb.clone().sub(off), ease(u)); hq.slerp(up, ease(u)); } }
    if (F.op !== u && F.op !== -1) { F.op = u; People.relax(r, '.L', 1 - .75 * u); }
    // a point won or lost shows
    { const m = S.mood; if (m) { m.t += dt; const q = m.t < 1.6 ? Math.sin(Math.min(1, m.t / .28) * Math.PI / 2) * (1 - ease(P.clamp((m.t - 1) / .6, 0, 1))) : 0; if (q > .001) { if (m.w > 0) { const pump = Math.sin(Math.min(1, m.t / .7) * Math.PI * 2) * .05; fp.lerp(v3(.27, .02 + pump + (m.big ? .12 : 0), .30).applyQuaternion(fy).add(c), q); hq.slerp(fy.clone().multiply(qe(-2.2, .2, -.2)), q); } else { r.W[id('head')].multiply(qe(.34 * q, 0, .05 * q)); fp.add(v3(0, -.10 * q, -.06 * q)); } } } }
    if (S.mood && S.mood.w > 0 && S.mood.t < 1.6) { People.relax(r, '.L', 2.6); F.op = -1; } else if (F.op === -1) People.relax(r, '.L', 1); People.armTo(r, '.L', { p: fp, Q: hq }, v3(.7, -1, -.3)); r.solve();
    F.feet.forEach((f, i) => { const s = i ? -1 : 1, tx = F.x + s * (.29 + land * .03) + F.vx * .06, tz = F.z - .1 + (i ? -.14 : .06) + hips * s * -.10; if (f.t >= 1 && Math.hypot(tx - f.x, tz - f.z) > .10 && F.feet[1 - i].t >= .7) { f.t = 0; f.a = { x: f.x, z: f.z }; } let y = 0; if (f.t < 1) { f.t = Math.min(1, f.t + dt * (5.2 + Math.min(4, Math.abs(F.vx) * 3))); const e = ease(f.t); f.x = f.a.x + (tx - f.a.x) * e; f.z = f.a.z + (tz - f.a.z) * e; y = Math.sin(f.t * Math.PI) * .055; }
      y += hop * .022; const heel = P.clamp(.10 + (i ? hips * -.35 : hips * .2) + land * -.08 + y * 3.2, 0, .5); r.L[id(i ? 'toe2-1.R' : 'toe2-1.L')] = qe(-heel * .9, 0, 0);     // up on the balls of the feet
      People.legTo(r, i ? '.R' : '.L', v3(f.x, People.rest('foot.L').y + y + Math.sin(heel) * .085, f.z), v3(s * (.38 - land * .1), 0, 1), qe(heel, s * .30 + hips * .3, 0));
      if (S.feetSh) { const m = S.feetSh[i]; m.position.set(f.x + s * .02, .006, f.z + .07); m.material.opacity = .62 * Math.max(0, 1 - y * 9); } });
    // loose cloth lags behind the body
    { const cx = r.P[id('spine03')], sw = F.sw3 || (F.sw3 = { p: cx.clone(), o: v3(), v: v3() }); if (dt > 0) { const bv = cx.clone().sub(sw.p).divideScalar(dt).clampLength(0, 3); sw.p.copy(cx); const n = Math.max(1, Math.ceil(dt / .008)), q = dt / n; for (let i = 0; i < n; i++) { sw.v.addScaledVector(bv.clone().multiplyScalar(-.030).addScaledVector(hv, -.0035).sub(sw.o), 340 * q).multiplyScalar(Math.exp(-q * 9)); sw.o.addScaledVector(sw.v, q); } sw.o.clampLength(0, .032); } People.sway.value.copy(sw.o); People.flap.value = time; }
    r.solve(); r.commit();
  };
  const pu = {}; function palmUp(H) { return pu.q || (pu.q = (() => { const f = v3(-.45, .05, .9).normalize(), n = v3(0, 1, 0).addScaledVector(f, -f.y).normalize(), m = (a, b) => new TH.Matrix4().makeBasis(a, b, v3().crossVectors(a, b)); return new TH.Quaternion().setFromRotationMatrix(m(f, n).multiply(m(H.f.clone(), H.pn.clone()).invert())); })()); }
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
  // Your other hand: holds the ball on the open palm, throws it, and drops out of the picture
  S.poseLeft = function (st, dt) {
    const r = S.left, id = People.id, o = cur.L || (cur.L = { u: 0, b: null }), k = st.hold ? 9 : 4.5; if (st.hold) o.b = v3(st.ball.p.x, st.ball.p.y, st.ball.p.z); o.u += ((st.hold ? 1 : 0) - o.u) * (1 - Math.exp(-Math.max(dt, 0) * k)); const on = !st.menu && o.b && o.u > .02; r.group.visible = S.upperL.visible = !!on; if (!on) return;
    // worked out as a right arm in a mirror
    const H = People.H['.R'], Q = r.pq || (r.pq = (() => { const f = v3(-.35, .02, -.93).normalize(), n = v3(0, 1, 0).addScaledVector(f, -f.y).normalize(), m = (a, b) => new TH.Matrix4().makeBasis(a, b, v3().crossVectors(a, b)); return new TH.Quaternion().setFromRotationMatrix(m(f, n).multiply(m(H.f.clone(), H.pn.clone()).invert())); })());
    const off = H.w.clone().lerp(H.web, .95).addScaledVector(H.t, -.028).addScaledVector(H.pn, .034).sub(H.w).applyQuaternion(Q), e = ease(P.clamp(o.u, 0, 1)), b = o.b, away = 1 - e, p = v3(-b.x + away * .30, b.y - away * .62, b.z + away * .30).sub(off), sh = v3(-(st.body - .30), 1.02, b.z + .62), a = id('upperarm01.R');
    r.root.set(0, 0, 0); r.fix = r.fix || {}; const rest = People.rest('upperarm01.R').distanceTo(People.rest('lowerarm01.R')) + People.rest('lowerarm01.R').distanceTo(People.rest('wrist.R')), d = p.clone().sub(sh), D = d.length(); if (D > rest * .96) sh.addScaledVector(d, (D - rest * .96) / D);
    r.fix[a] = sh; r.fix[id('wrist.R')] = p; r.P[a].copy(sh); People.armTo(r, '.R', { p, Q }, v3(.8, -.8, .1)); const lift = new TH.Quaternion().slerp(r.W[a], .75), a0 = People.rest('upperarm01.R'); if (S.above) for (const i of S.above) { r.W[i] = lift; r.fix[i] = People.rest(People.info.bones[i].n).clone().sub(a0).applyQuaternion(lift).add(sh); } r.solve(); r.commit();
    const el = r.P[id('lowerarm01.R')], A = sh.clone().lerp(el, .12), c = S.camera.position, B = v3(-c.x + .16, c.y - .72, c.z + .12), dd = B.clone().sub(A), l = dd.length(); A.x *= -1; dd.x *= -1; S.upperL.position.copy(A); S.upperL.scale.set(1, l, .85); S.upperL.quaternion.setFromUnitVectors(Y, dd.divideScalar(l));
  };
  S.tone = i => { S.left.skin.color.set(People.TONES[i]); S.arm.skin.color.set(People.TONES[i]); };

  // the page can lay itself out sideways, so sizes come from here and not from the window
  S.rot = false; S.W = () => S.rot ? innerHeight : innerWidth; S.H = () => S.rot ? innerWidth : innerHeight; S.two = false;
  // one set of moving parts per point of view
  const newView = () => ({ cam: v3(0, 1.42, -.1), hist: [], F: null, sw: [] }), VW = [newView(), newView()]; let cur = VW[0], camP = cur.cam;
  const lens = () => { const c = S.camera; S.wide = c.aspect > 1.1; S.fov = S.wide ? (c.aspect > 1.9 ? 53 : 57) : P.clamp(2 * Math.atan(.49 / c.aspect) * 57.3, 46, 82); S.menuF = null; c.fov = S.fov; c.updateProjectionMatrix(); };
  S.resize = function () { const w = S.W(), h = S.H(); S.renderer.setPixelRatio(S.isBig ? Math.min(devicePixelRatio || 1, Math.sqrt(1.7e6 * S.k / (w * h))) : Math.min(devicePixelRatio || 1, S.pr || 2)); S.renderer.setSize(w, h, false); { const q = S.renderer.getPixelRatio(); Lens.size(Math.floor(w * q), Math.floor(h * q)); } S.camera.aspect = (S.two ? w / 2 : w) / h; lens(); S.renderer.setViewport(0, 0, w, h); S.renderer.setScissorTest(false); };
  // Two points of view side by side. a and b: { st, foe: { hand, q, x, z, f } }, each seen from its own end
  S.pair = function (a, b, dt, time, own) {
    const w = S.W(), h = S.H(), r = S.renderer, half = Math.floor(w / 2) - 2, q = r.getPixelRatio(); let keep = null;
    const both = rt => [a, b].forEach((o, i) => { S.use(i); const v3_ = o.foe.hand; S.poseFoe(v3(v3_.x, v3_.y, v3_.z), o.foe.q, o.foe.x, o.foe.z, o.foe.f, o.st.ball.p, dt, time); const x = i ? w - half : 0;
      S.frame(o.st, dt, time, i === 1, () => { reflect(S.camera); if (rt) { r.setRenderTarget(rt); rt.viewport.set(x * q, 0, half * q, h * q); rt.scissor.copy(rt.viewport); rt.scissorTest = true; r.setRenderTarget(rt); } else { r.setScissorTest(true); r.setViewport(x, 0, half, h); r.setScissor(x, 0, half, h); } r.render(S.scene, S.camera); if (rt) { rt.scissorTest = false; rt.viewport.set(0, 0, rt.width, rt.height); r.setRenderTarget(null); } });
      if (i === own) keep = [S.camera.position.clone(), S.camera.quaternion.clone()]; });
    if (Lens.on()) { r.setScissorTest(false); r.setViewport(0, 0, w, h); r.toneMapping = TH.NoToneMapping; Lens.shoot(both, S.camera, { focus: focus(S.camera), time, split: true }); } else { r.toneMapping = TH.ACESFilmicToneMapping; both(null); }
    if (keep) { S.camera.position.copy(keep[0]); S.camera.quaternion.copy(keep[1]); S.camera.updateMatrixWorld(); } S.use(0);
  };
  const focus = c => { const d = Math.hypot(S.foe.x - c.position.x, S.foe.z - c.position.z); return [d + .7, d + 6.5]; };
  S.draw = () => { const r = S.renderer, c = S.camera; reflect(c); if (!Lens.on()) { r.toneMapping = TH.ACESFilmicToneMapping; r.setRenderTarget(null); r.render(S.scene, c); return; } r.toneMapping = TH.NoToneMapping; Lens.shoot(rt => { r.setRenderTarget(rt); r.render(S.scene, c); }, c, { focus: focus(c), time: S.time || 0 }); };
  // a phone that can't keep up gives up the costly extras first, then sharpness
  // The TV: smooth comes first. A fixed pixel budget however sharp the screen is, no focus blur, lighter shadows and hair,
  // and the budget shrinks within a second if the computer still can't hold 60 a second.
  S.k = 1; S.big = on => { if (S.isBig === on) return; S.isBig = on; Lens.samples = on ? 2 : 4; Lens.level = Math.min(Lens.level, on ? 1 : 2); const m = S.key.shadow; m.mapSize.setScalar(on ? 1024 : 2048); if (m.map) { m.map.dispose(); m.map = null; } S.scene.traverse(o => { if (o.material && o.material.fuzz !== undefined) o.visible = !on || o.material.fuzz % 3 === 2; }); S.resize(); };
  S.lighter = () => { if (S.k > .3) { S.k *= .74; S.resize(); return true; } if (Lens.level > 0) { Lens.level = 0; return true; } return false; };
  S.best = () => { Lens.level = Lens.ok ? 2 : 0; S.pr = 2; S.resize(); };
  S.slower = () => { if (Lens.level > 1) { Lens.level = 1; return true; } if ((S.pr || 2) > 1.4) { S.pr = Math.max(1.35, (S.pr || 2) - .35); S.resize(); return true; } if (Lens.level > 0) { Lens.level = 0; return true; } if (S.pr > 1.05) { S.pr = 1; S.resize(); return true; } return false; };
  S.use = i => { cur.F = S.foe; cur = VW[i]; camP = cur.cam; S.hist = cur.hist; if (!cur.F) { const F = S.foe; cur.F = { ...F, look: F.look.clone(), feet: F.feet.map(f => ({ ...f })) }; } S.foe = cur.F; };
  // where you look from. Also used alone by a phone that is only the paddle
  S.look = function (st, dt, time) {
    const k = 1 - Math.exp(-dt * 5); camP.lerp(st.menu ? v3(Math.sin(time * .16) * .5 - .1, 1.42, -.1) : v3(st.body * .42 + .02, 1.70 + .06 * (st.pad.y - 1), 2.7 - P.clamp(1.7 - st.pad.z, 0, .8) * .55), S.snap ? 1 : k * (st.menu ? .5 : 1));
    const c = S.camera, sh = st.shake || 0; { const n = (a, b) => Math.sin(time * a) * .6 + Math.sin(time * a * 2.3 + b) * .4; c.position.set(camP.x + n(41, 1) * sh * .6 + n(.7, 2) * .006, camP.y + n(47, 3) * sh * .6 + n(.9, 4) * .005, camP.z); } if (st.menu) c.lookAt(S.foe.x + .02, .86, -2.1); else c.lookAt(camP.x * .45 + P.clamp(st.ball.p.x, -1, 1) * .05, S.wide ? .55 : .62, S.wide ? -.1 : -.45); const kick = (st.kick || 0) * 2.2; if (Math.abs((S.kf || 0) - kick) > .01 || S.menuF !== st.menu) { S.kf = kick; S.menuF = st.menu; c.fov = (st.menu ? Math.min(S.fov, 48) : S.fov) - kick; c.updateProjectionMatrix(); }
    c.updateMatrixWorld();
  };
  S.frame = function (st, dt, time, second, paint) {
    S.time = time; S.look(st, dt, time); const c = S.camera;
    S.me.g.visible = S.arm.group.visible = S.upper.visible = !st.menu; if (!st.menu) S.poseMe(st); S.poseLeft(st, dt);
    const b = st.ball; S.ball.visible = b.show; S.ball.position.set(b.p.x, b.p.y, b.p.z); const w = P.len(b.w) * Math.min(1, st.ts); if (w > .1) S.ball.quaternion.premultiply(new TH.Quaternion().setFromAxisAngle(v3(b.w.x, b.w.y, b.w.z).normalize(), w * dt * .35));
    const on = Math.abs(b.p.x) < T.hw && Math.abs(b.p.z) < T.hl && b.p.y > T.y, gy = on ? T.y : 0, hgt = b.p.y - gy; S.blob.visible = b.show; S.blob.position.set(b.p.x, gy + .0025, b.p.z); S.blob.scale.setScalar(.055 + hgt * .09); S.blob.material.opacity = P.clamp(.85 - hgt * .8, .15, .85);
    trailPose(b); swoosh(st, dt); if (second) S.ring.position.set(-S.ring.position.x, S.ring.position.y, -S.ring.position.z); else { S.ring.t += dt * 3.2; S.flash.t += dt * 6; }
    S.flash.visible = S.flash.t < 1 && (!S.two || !!st.near); if (S.flash.visible) { S.flash.position.set(st.hitP.x, st.hitP.y, st.hitP.z - .02); S.flash.quaternion.copy(c.quaternion); S.flash.scale.setScalar(.05 + S.flash.t * (.1 + .22 * st.hitK)); S.flash.material.opacity = (1 - S.flash.t) * (.35 + .6 * st.hitK); }
    { const sp = P.len(b.v), k = P.clamp((sp - 9) / 14, 0, 1) * .9; S.streak.visible = b.show && k > .02; if (S.streak.visible) { S.streak.position.copy(S.ball.position); S.streak.quaternion.setFromUnitVectors(Y, v3(b.v.x, b.v.y, b.v.z).normalize()); S.streak.scale.set(1, 1 + k * 3.2, 1); S.streak.material.opacity = .28 + .22 * k; } } S.ring.scale.setScalar(.02 + S.ring.t * .07); S.ring.material.opacity = Math.max(0, .55 * (1 - S.ring.t));
    if (second) { paint(); S.ring.position.set(-S.ring.position.x, S.ring.position.y, -S.ring.position.z); return; }
    S.cheer *= Math.exp(-dt * .9); if (S.cheer > .03 || (S.cf = (S.cf | 0) + 1) % 4 === 0) crowdPose(time); netPose(dt);
    if (paint) paint(); else S.draw();
  };
})();
