/* The 2011 Jupiter Incident — shared helpers and constants.
   Everything hangs off one global, J11, so the files can load as plain scripts. */
(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const J = (root.J11 = root.J11 || {});

  J.clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  J.sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  J.lerp = (a, b, t) => a + (b - a) * t;
  J.smooth = (a, b, x) => {
    const t = J.sat((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  J.damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

  // Small seeded generator (mulberry32) so a tape's weather can be replayed.
  J.rng = function (seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const hash1 = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  // Smooth 1-D noise in [-1, 1], used for gusts, camera shake and flicker.
  J.noise1 = (x, seed) => {
    const o = (seed || 0) * 57.31;
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    return (hash1(i + o) * (1 - u) + hash1(i + 1 + o) * u) * 2 - 1;
  };

  J.R = 6371000; // Earth radius, m
  J.G0 = 9.80665;
  J.MU = 3.986004418e14;
  J.KT = 1.943844; // m/s -> knots
  J.NMI = 1852; // m
  J.FT = 3.28084;

  // Tape clock. The tape starts as the launch window opens.
  J.TAPE_START = 10 * 3600 + 50 * 60; // 10:50:00 local, seconds after midnight
  J.WINDOW = 100 * 60; // launch window length, tape seconds

  J.clock = function (tapeT) {
    const s = Math.floor(J.TAPE_START + tapeT);
    let h = Math.floor(s / 3600) % 24;
    const m = Math.floor(s / 60) % 60;
    const sec = s % 60;
    const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    const p = (n) => (n < 10 ? '0' + n : '' + n);
    return { h, m, sec, ap, hm: h + ':' + p(m) + ' ' + ap, hms: h + ':' + p(m) + ':' + p(sec) + ' ' + ap };
  };

  // Sun position at the launch site (28.5 N) on 5 August, from local clock time.
  // Returns a unit vector in sim axes: +x east, +y up, +z south.
  J.sunDir = function (tapeT) {
    const local = (J.TAPE_START + tapeT) / 3600; // daylight time, hours
    const solar = local - 1.47; // daylight saving, longitude and equation of time
    const H = ((solar - 12) * 15 * Math.PI) / 180;
    const lat = (28.5 * Math.PI) / 180;
    const dec = (17.0 * Math.PI) / 180;
    const sinEl = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
    const el = Math.asin(sinEl);
    // Azimuth from north, clockwise.
    const az = Math.atan2(-Math.sin(H) * Math.cos(dec), Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(H));
    const ce = Math.cos(el);
    return { x: Math.sin(az) * ce, y: Math.sin(el), z: -Math.cos(az) * ce, el, az };
  };
})();
