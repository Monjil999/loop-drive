// The camera: renders in high dynamic range, then adds focus, glow, a film response and a little grain, like a broadcast lens.
(function () {
  const TH = THREE, L = window.Lens = {};
  const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const pass = (fs, un, o = {}) => new TH.ShaderMaterial({ vertexShader: VS, fragmentShader: 'precision highp sampler2D;\nvarying vec2 u;\n' + fs, uniforms: Object.fromEntries(Object.entries(un).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, toneMapped: false, ...o });
  const V2 = (x = 0, y = 0) => new TH.Vector2(x, y);
  L.init = function (r) {
    L.r = r; const gl = r.getContext(); L.ok = r.capabilities.isWebGL2 && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); if (!L.ok) return;
    L.cam = new TH.OrthographicCamera(-1, 1, 1, -1, 0, 1); L.quad = new TH.Mesh(new TH.PlaneGeometry(2, 2)); L.quad.frustumCulled = false; L.sc = new TH.Scene(); L.sc.add(L.quad);
    const depth = 'uniform sampler2D tD; uniform vec2 nf, foc; float dist(vec2 p){ float z = texture2D(tD, p).x; return nf.x * nf.y / (nf.y - z * (nf.y - nf.x)); } float coc(vec2 p){ return smoothstep(foc.x, foc.y, dist(p)); }\n';
    L.down = pass(depth + 'uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.); float w = 0.; for (int i = 0; i < 4; i++) { vec2 p = u + px * vec2(i < 2 ? -.5 : .5, i % 2 == 0 ? -.5 : .5); float k = coc(p) + .004; vec3 q = min(texture2D(t, p).rgb, vec3(6.)); c += q * k; w += k; } gl_FragColor = vec4(c / w, clamp(w / 4. - .004, 0., 1.)); }', { t: null, tD: null, px: V2(), nf: V2(), foc: V2(6, 11) });
    // sharp things do not smear into the blurred stand behind them: each sample counts only as much as it is out of focus
    L.blur = pass('uniform sampler2D t; uniform vec2 px; uniform float rad; void main(){ vec4 m = texture2D(t, u); vec3 c = m.rgb * (m.a + .002); float w = m.a + .002, a = 0.; for (int i = 1; i < 22; i++) { a += 2.39996; float r = sqrt(float(i) / 21.) * rad; vec4 q = texture2D(t, u + vec2(cos(a), sin(a)) * r * px); float k = q.a * (1. + .35 * max(q.r, max(q.g, q.b))); c += q.rgb * k; w += k; } gl_FragColor = vec4(c / w, m.a); }', { t: null, px: V2(), rad: 5 });
    L.bright = pass('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec3 q = min(texture2D(t, u + px * vec2(i < 2 ? -1. : 1., i % 2 == 0 ? -1. : 1.)).rgb, vec3(8.)); float l = max(q.r, max(q.g, q.b)); c += q * smoothstep(1.3, 3.5, l); } gl_FragColor = vec4(c / 4., 1.); }', { t: null, px: V2() });
    L.box = pass('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D(t, u).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i < 2 ? -1. : 1., i % 2 == 0 ? -1. : 1.); c += texture2D(t, u + d * px).rgb * 2. + texture2D(t, u + (i < 2 ? vec2(d.y, 0.) : vec2(0., d.y)) * px * 2.).rgb; } gl_FragColor = vec4(c / 16., 1.); }', { t: null, px: V2() });
    L.up = pass('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += texture2D(t, u + px * vec2(i < 2 ? -1. : 1., i % 2 == 0 ? -1. : 1.)).rgb; gl_FragColor = vec4(c / 4. * .85, 1.); }', { t: null, px: V2() }, { blending: TH.AdditiveBlending, transparent: true });
    L.out = pass(depth + `uniform sampler2D t, tB, tG; uniform float expo, dof, glow, time, hurt; uniform vec2 split;
      vec3 agx(vec3 v) {
        const mat3 A = mat3(.856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859);
        const mat3 B = mat3(1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405);
        const mat3 S = mat3(.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956), R = mat3(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187);
        v = A * (S * v); v = clamp((log2(max(v, 1e-10)) + 12.47393) / 16.5, 0., 1.);
        vec3 x2 = v * v, x4 = x2 * x2; v = 15.5 * x4 * x2 - 40.14 * x4 * v + 31.96 * x4 - 6.868 * x2 * v + .4298 * x2 + .1191 * v - .00232;
        float l = dot(v, vec3(.2126, .7152, .0722)); v = pow(max(v, 0.), vec3(1.30)); l = dot(v, vec3(.2126, .7152, .0722)); v = l + (v - l) * 1.34;
        return clamp(R * pow(max(B * v, 0.), vec3(2.2)), 0., 1.);
      }
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec3 c = texture2D(t, u).rgb; if (dof > 0.) { vec4 b = texture2D(tB, u); c = mix(c, b.rgb, smoothstep(.08, .7, coc(u)) * dof); }
        c += texture2D(tG, u).rgb * glow; c = agx(c * expo);
        vec2 q = u; if (split.x > .5) q.x = fract(u.x * 2.); q -= .5; c *= 1. - dot(q, q) * .5;
        c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        c += (h(gl_FragCoord.xy + fract(time) * 91.7) - .5) * .022 * (1. - .6 * c.g);
        gl_FragColor = vec4(c, 1.);
      }`, { t: null, tB: null, tG: null, tD: null, nf: V2(), foc: V2(6, 11), expo: 1.75, dof: 1, glow: .055, time: 0, hurt: 0, split: V2() });
  };
  L.level = 2;      // 2 everything, 1 no focus blur, 0 straight to the screen
  L.size = function (w, h) {
    if (!L.ok) return; for (const k of ['rt', 'half', 'bl']) if (L[k]) { if (L[k].depthTexture) L[k].depthTexture.dispose(); L[k].dispose(); } (L.mip || []).forEach(m => m.dispose());
    const o = { type: TH.HalfFloatType, minFilter: TH.LinearFilter, magFilter: TH.LinearFilter, depthBuffer: false, generateMipmaps: false };
    L.w = w; L.h = h; L.rt = new TH.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: L.samples || 4, depthTexture: new TH.DepthTexture(w, h, TH.UnsignedIntType) });
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1); L.half = new TH.WebGLRenderTarget(hw, hh, o); L.bl = new TH.WebGLRenderTarget(hw, hh, o); L.mip = []; for (let i = 2; i < 6; i++) L.mip.push(new TH.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), o));
  };
  const run = (m, to) => { L.quad.material = m; L.r.setRenderTarget(to); L.r.render(L.sc, L.cam); };
  L.on = () => L.ok && L.level > 0;
  // draw() paints the scene; everything after it happens on the finished picture
  L.shoot = function (draw, cam, o) {
    const r = L.r, U = (m, k, v) => { const u = m.uniforms[k].value; if (u && u.isVector2) u.set(v[0], v[1]); else m.uniforms[k].value = v; }, au = r.autoClear;
    r.setRenderTarget(L.rt); draw(L.rt); r.setRenderTarget(null);
    for (const m of [L.down, L.out]) { U(m, 'tD', L.rt.depthTexture); U(m, 'nf', [cam.near, cam.far]); U(m, 'foc', o.focus); }
    if (L.level > 1) { U(L.down, 't', L.rt.texture); U(L.down, 'px', [1 / L.w, 1 / L.h]); run(L.down, L.half); U(L.blur, 't', L.half.texture); U(L.blur, 'px', [1 / L.half.width, 1 / L.half.height]); U(L.blur, 'rad', L.half.height * .0052); run(L.blur, L.bl); }
    U(L.bright, 't', L.rt.texture); U(L.bright, 'px', [1 / L.w, 1 / L.h]); run(L.bright, L.mip[0]);
    for (let i = 1; i < L.mip.length; i++) { U(L.box, 't', L.mip[i - 1].texture); U(L.box, 'px', [1 / L.mip[i - 1].width, 1 / L.mip[i - 1].height]); run(L.box, L.mip[i]); }
    r.autoClear = false; for (let i = L.mip.length - 1; i > 0; i--) { U(L.up, 't', L.mip[i].texture); U(L.up, 'px', [.6 / L.mip[i].width, .6 / L.mip[i].height]); run(L.up, L.mip[i - 1]); } r.autoClear = au;
    U(L.out, 't', L.rt.texture); U(L.out, 'tB', L.bl.texture); U(L.out, 'tG', L.mip[0].texture); U(L.out, 'dof', L.level > 1 ? 1 : 0); U(L.out, 'time', o.time); U(L.out, 'split', [o.split ? 1 : 0, 0]); run(L.out, null);
    // once, early on: if this phone's graphics chip hands back an empty picture, go straight to the plain renderer
    if (L.seen === undefined) L.seen = 0; if (++L.seen === 2) { const gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4); let lit = 0; for (let i = 1; i < 8; i++) for (let j = 1; j < 4; j++) { gl.readPixels(w * j / 4 | 0, h * i / 8 | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (px[0] + px[1] + px[2] > 24) lit++; } L.lit = lit; if (lit < 3) L.level = 0; }
  };
})();
