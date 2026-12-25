// One player's half of a match, run on the TV without a picture. The TV draws both halves; this only does the playing.
(function () {
  const n = /^#p([12])$/.exec(location.hash), one = !!n && n[1] === '1', host = one && parent !== window ? parent.Scene3D : null, nop = () => {};
  const own = { stub: true, two: false, rot: false, isBig: false, names: null, hist: [], W: () => 1000, H: () => 1000, foeBall: null, camera: null };
  if (host) { own.netKick = (...a) => host.netKick(...a); own.bounceRing = p => host.bounceRing(p); }
  window.Scene3D = new Proxy(own, {
    get: (o, k) => k in o ? o[k] : k === 'flash' ? (host ? host.flash : { t: 9 }) : k === 'cheer' ? (host ? host.cheer : 0) : nop,
    set: (o, k, v) => { if (k === 'cheer') { if (host) host.cheer = v; } else o[k] = v; return true; }
  });
  window.People = { TONES: [], load: async () => {}, shirtName: nop };
})();
