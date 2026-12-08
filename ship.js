/* Odyssey 9 as a ship: the upper stack with its cruise kit deployed (solar
   wings, dish, radiators, hull cameras) and the crew spaces inside it: a
   flight deck in the capsule and two decks in the service module. The
   interior uses the rocket's own coordinates (origin at the rocket's base,
   +Y to the nose) so the same cabin serves on the pad and in deep space.
   The outer hull is single-sided, so the interior carries its own walls with
   real openings where the windows are. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;
  const DEG = Math.PI / 180;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  const FL = { lower: 57.0, mid: 59.7, flight: 62.5 }; // deck floors
  const CEIL = { lower: 59.5, mid: 62.15 };
  const R_LOW = 2.0, R_MID = 2.05;
  const HOLE = { x0: -0.42, x1: 0.42, z0: -1.86, z1: -0.98 }; // ladder well

  function canvasTex(w, h, draw, srgb) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    if (srgb !== false) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }
  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }
  const SANS = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';
  const MONO = '"DejaVu Sans Mono", Menlo, Consolas, monospace';

  /* Shelf-packed texture atlas: put() draws one item and remembers its UV rect. */
  class Atlas {
    constructor(w, h, bg) {
      this.c = document.createElement('canvas'); this.c.width = w; this.c.height = h;
      this.g = this.c.getContext('2d');
      this.g.fillStyle = bg; this.g.fillRect(0, 0, w, h);
      this.x = 2; this.y = 2; this.rowH = 0; this.r = {};
    }
    put(name, w, h, draw) {
      const W = this.c.width, H = this.c.height, g = this.g;
      if (this.x + w + 2 > W) { this.x = 2; this.y += this.rowH + 4; this.rowH = 0; }
      const x = this.x, y = this.y;
      if (y + h > H) console.warn('atlas overflow: ' + name);
      g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
      draw(g, w, h);
      g.restore();
      this.r[name] = [(x + 0.5) / W, 1 - (y + h - 0.5) / H, (x + w - 0.5) / W, 1 - (y + 0.5) / H];
      this.x += w + 4; this.rowH = Math.max(this.rowH, h);
    }
    tex() { const t = new THREE.CanvasTexture(this.c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; }
  }

  /* Accumulates transformed geometry so each material ends up as one mesh. */
  class Batch {
    constructor() { this.pos = []; this.nor = []; this.uv = []; }
    add(geo, m) {
      let g = geo.index ? geo.toNonIndexed() : geo.clone();
      if (m) g.applyMatrix4(m);
      const p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.uv ? g.attributes.uv.array : null;
      for (let i = 0; i < p.length; i++) { this.pos.push(p[i]); this.nor.push(n[i]); }
      const cnt = p.length / 3;
      for (let i = 0; i < cnt; i++) this.uv.push(u ? u[i * 2] : 0, u ? u[i * 2 + 1] : 0);
      g.dispose();
      return this;
    }
    // four corners in order around the quad; want: a direction the front face should look toward
    quad(p, n, uv, want) {
      const ax = p[1][0] - p[0][0], ay = p[1][1] - p[0][1], az = p[1][2] - p[0][2];
      const bx = p[3][0] - p[0][0], by = p[3][1] - p[0][1], bz = p[3][2] - p[0][2];
      const gx = ay * bz - az * by, gy = az * bx - ax * bz, gz = ax * by - ay * bx;
      const w = want || n[0];
      const ord = gx * w[0] + gy * w[1] + gz * w[2] >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 3, 2, 0, 2, 1];
      for (const k of ord) {
        this.pos.push(p[k][0], p[k][1], p[k][2]);
        const nn = n.length === 4 ? n[k] : n[0];
        this.nor.push(nn[0], nn[1], nn[2]);
        this.uv.push(uv ? uv[k][0] : 0, uv ? uv[k][1] : 0);
      }
    }
    get empty() { return !this.pos.length; }
    mesh(mat) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
      const m = new THREE.Mesh(g, mat);
      m.frustumCulled = false;
      return m;
    }
  }

  const _e = new THREE.Euler(), _q = new THREE.Quaternion();
  function M(x, y, z, rx, ry, rz, sx, sy, sz) {
    _e.set(rx || 0, ry || 0, rz || 0, 'YXZ');
    return new THREE.Matrix4().compose(V(x, y, z), _q.setFromEuler(_e), V(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz));
  }
  // against the wall at azimuth a (degrees from +z toward +x), local +z facing the ship's axis
  function WM(a, r, y, tilt, roll) { return M(Math.sin(a * DEG) * r, y, Math.cos(a * DEG) * r, tilt || 0, a * DEG + Math.PI, roll || 0); }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (r0, r1, h, n) => new THREE.CylinderGeometry(r0, r1, h, n || 12);
  // plane w by h showing one atlas rect
  function card(rect, w, h) {
    const g = new THREE.PlaneGeometry(w, h);
    const u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, rect[0] + u.getX(i) * (rect[2] - rect[0]), rect[1] + u.getY(i) * (rect[3] - rect[1]));
    return g;
  }
  // box whose +z face shows an atlas rect and whose other faces sample a plain patch
  function faced(w, h, d, front, plain) {
    const g = box(w, h, d);
    const u = g.attributes.uv;
    for (let f = 0; f < 6; f++) {
      const r = f === 4 ? front : plain;
      for (let k = 0; k < 4; k++) { const i = f * 4 + k; u.setXY(i, r[0] + u.getX(i) * (r[2] - r[0]), r[1] + u.getY(i) * (r[3] - r[1])); }
    }
    return g;
  }

  // ------------------------------------------------------------------ paint
  function wallTex() {
    return canvasTex(1024, 512, (g, W, H) => {
      const rnd = J.rng(771);
      g.fillStyle = '#cfcbbf'; g.fillRect(0, 0, W, H);
      const cols = 8, rows = 3, kick = 54, pw = W / cols, ph = (H - kick) / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x = c * pw, y = r * ph;
        const gr = g.createLinearGradient(0, y, 0, y + ph);
        gr.addColorStop(0, '#e6e2d7'); gr.addColorStop(0.45, '#deDAce'.toLowerCase()); gr.addColorStop(1, '#c6c2b5');
        g.fillStyle = gr; rr(g, x + 5, y + 5, pw - 10, ph - 10, 12); g.fill();
        g.strokeStyle = 'rgba(96,90,78,0.22)'; g.lineWidth = 1.2;
        for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x + 12, y + (ph * k) / 4); g.lineTo(x + pw - 12, y + (ph * k) / 4); g.stroke(); }
        g.fillStyle = '#8a877f';
        for (const [sx, sy] of [[14, 14], [pw - 14, 14], [14, ph - 14], [pw - 14, ph - 14]]) { g.beginPath(); g.arc(x + sx, y + sy, 3.2, 0, 7); g.fill(); }
        const k = rnd();
        if (k < 0.3) { g.fillStyle = k < 0.15 ? '#2c4a78' : '#b9ad8c'; g.fillRect(x + 22 + rnd() * 40, y + 26 + rnd() * 60, 26, 26); }
        else if (k < 0.6) {
          g.fillStyle = 'rgba(40,40,44,0.72)'; g.font = '700 15px ' + SANS;
          g.fillText(['A', 'ML', 'MF', 'P', 'S'][Math.floor(rnd() * 5)] + (10 + Math.floor(rnd() * 80)), x + 20, y + ph - 24);
        }
        if (rnd() < 0.5) { g.fillStyle = 'rgba(70,60,45,' + (0.03 + rnd() * 0.05) + ')'; g.beginPath(); g.ellipse(x + rnd() * pw, y + rnd() * ph, 20 + rnd() * 40, 10 + rnd() * 30, rnd() * 3, 0, 7); g.fill(); }
      }
      g.fillStyle = '#6e7376'; g.fillRect(0, H - kick, W, kick);
      g.fillStyle = '#585c5f'; g.fillRect(0, H - kick, W, 4);
      for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(30,30,30,' + rnd() * 0.25 + ')'; g.fillRect(rnd() * W, H - kick + 6 + rnd() * (kick - 8), 6 + rnd() * 30, 1.5); }
    });
  }
  function deckTex() {
    const t = canvasTex(512, 512, (g, W, H) => {
      const rnd = J.rng(31);
      g.fillStyle = '#84888c'; g.fillRect(0, 0, W, H);
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
        g.fillStyle = (x + y) % 2 ? '#8e9296' : '#868a8e'; g.fillRect(x * 256 + 3, y * 256 + 3, 250, 250);
        g.fillStyle = 'rgba(255,255,255,0.07)';
        for (let i = 0; i < 12; i++) for (let k = 0; k < 12; k++) { g.beginPath(); g.ellipse(x * 256 + 16 + i * 20.4 + (k % 2) * 10, y * 256 + 16 + k * 20.4, 6, 2.2, (i + k) % 2 ? 0.78 : -0.78, 0, 7); g.fill(); }
        g.fillStyle = '#3d4043';
        for (const [sx, sy] of [[12, 12], [244, 12], [12, 244], [244, 244]]) { g.beginPath(); g.arc(x * 256 + sx, y * 256 + sy, 3.5, 0, 7); g.fill(); }
      }
      for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(20,20,22,' + rnd() * 0.16 + ')'; g.fillRect(rnd() * W, rnd() * H, 4 + rnd() * 40, 1.2); }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.5, 0.5);
    return t;
  }
  function ceilTex() {
    const t = canvasTex(256, 256, (g, W, H) => {
      g.fillStyle = '#c9c8c2'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#d6d5cf'; g.fillRect(4, 4, W - 8, H - 8);
      g.fillStyle = '#9b9a95';
      for (let i = 0; i < 9; i++) g.fillRect(40, 176 + i * 7, 176, 3);
      g.fillStyle = '#85847f'; for (const [x, y] of [[12, 12], [244, 12], [12, 244], [244, 244]]) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1);
    return t;
  }
  function fabricTex(a, b) {
    const t = canvasTex(128, 128, (g, W, H) => {
      g.fillStyle = a; g.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 16) {
        const gr = g.createLinearGradient(x, 0, x + 16, 0);
        gr.addColorStop(0, 'rgba(0,0,0,0.28)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0.28)');
        g.fillStyle = gr; g.fillRect(x, 0, 16, H);
      }
      g.fillStyle = b; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  function solarTex() {
    return canvasTex(256, 256, (g, W, H) => {
      g.fillStyle = '#0c1430'; g.fillRect(0, 0, W, H);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const gr = g.createLinearGradient(x * 32, y * 32, x * 32 + 32, y * 32 + 32);
        gr.addColorStop(0, '#16234f'); gr.addColorStop(1, '#0b1535');
        g.fillStyle = gr; g.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 29);
        g.fillStyle = 'rgba(180,190,220,0.25)'; g.fillRect(x * 32 + 15.5, y * 32 + 1.5, 1, 29);
      }
      g.strokeStyle = '#8a8f9c'; g.lineWidth = 1; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(0, i * 32); g.lineTo(W, i * 32); g.stroke(); }
    });
  }

  function plac(g, w, h, text, o) {
    o = o || {};
    g.fillStyle = o.bg || '#e9e5d6'; g.fillRect(0, 0, w, h);
    if (o.stripe) { g.fillStyle = '#1b1b1b'; for (let x = -h; x < w + h; x += 22) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 11, h); g.lineTo(x + 11 + h * 0.5, 0); g.lineTo(x + h * 0.5, 0); g.fill(); } g.fillStyle = o.bg || '#e3b21c'; g.fillRect(8, 8, w - 16, h - 16); }
    g.strokeStyle = o.fg || '#1c1c1e'; g.lineWidth = 3; if (!o.stripe) g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = o.fg || '#1c1c1e'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = text.split('\n');
    let size = o.size || Math.min(h * 0.62 / lines.length, 60);
    g.font = '700 ' + size + 'px ' + SANS;
    let wmax = 0; for (const l of lines) wmax = Math.max(wmax, g.measureText(l).width);
    if (wmax > w - 26) { size *= (w - 26) / wmax; g.font = '700 ' + size + 'px ' + SANS; }
    lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.08 + 1));
  }

  function decalAtlas() {
    const A = new Atlas(1024, 1024, '#8f9092');
    const S = (name, w, h, text, o) => A.put(name, w, h, (g) => plac(g, w, h, text, o));
    A.put('plain', 24, 24, (g) => { g.fillStyle = '#c4c3bc'; g.fillRect(0, 0, 24, 24); });
    A.put('dark', 24, 24, (g) => { g.fillStyle = '#2a2c2f'; g.fillRect(0, 0, 24, 24); });
    S('mid', 300, 76, 'MID DECK');
    S('lower', 300, 76, 'LOWER DECK');
    S('flight', 300, 76, 'FLIGHT DECK');
    S('cams', 240, 64, 'CAMERAS', { bg: '#1c2a44', fg: '#e9e5d6' });
    S('comms', 240, 64, 'COMMS', { bg: '#1c2a44', fg: '#e9e5d6' });
    S('galley', 240, 64, 'GALLEY', { bg: '#1c2a44', fg: '#e9e5d6' });
    S('helm', 240, 64, 'HELM', { bg: '#1c2a44', fg: '#e9e5d6' });
    S('nostow', 250, 84, 'DO NOT STOW', { bg: '#e3b21c', stripe: true });
    S('keys', 250, 84, 'KEYS\nDO NOT LOSE', { bg: '#e9e5d6' });
    S('up', 250, 64, '↑ FLIGHT DECK');
    S('down', 250, 64, '↓ LOWER DECK');
    S('upmid', 250, 64, '↑ MID DECK');
    for (let i = 1; i <= 4; i++) S('sleep' + i, 200, 52, 'SLEEP STN ' + i);
    S('wcs', 150, 64, 'WCS');
    S('hatch', 300, 64, 'HATCH · KEEP CLEAR', { bg: '#e3b21c', stripe: true });
    S('prop', 300, 110, 'PROPULSION BAY\nNO ENTRY', { bg: '#b3261c', fg: '#f3efe2' });
    S('window', 300, 64, 'WINDOW 3 · SHADE BEFORE BURN');
    S('fire', 120, 64, 'FIRE', { bg: '#b3261c', fg: '#f3efe2' });
    S('o2', 120, 64, 'O₂', { bg: '#2b6a3c', fg: '#f3efe2' });
    S('ody', 300, 76, 'ODYSSEY 9', { bg: '#0d1a2b', fg: '#d9d4c5' });
    S('osa', 150, 76, 'OSA', { bg: '#0d1a2b', fg: '#d9d4c5' });
    S('dock', 250, 64, 'DOCKING HATCH');
    S('water', 200, 52, 'POTABLE WATER', { bg: '#2c5e8a', fg: '#f3efe2' });
    A.put('patch', 160, 160, (g) => { g.fillStyle = '#c4c3bc'; g.fillRect(0, 0, 160, 160); if (J.drawPatch) J.drawPatch(g, 80, 80, 72); });
    A.put('hazard', 256, 24, (g) => { g.fillStyle = '#e3b21c'; g.fillRect(0, 0, 256, 24); g.fillStyle = '#1b1b1b'; for (let x = -24; x < 280; x += 24) { g.beginPath(); g.moveTo(x, 24); g.lineTo(x + 12, 24); g.lineTo(x + 24, 0); g.lineTo(x + 12, 0); g.fill(); } });
    return A;
  }

  function panelAtlas() {
    const P = new Atlas(1024, 1024, '#8f9092');
    P.put('plain', 24, 24, (g) => { g.fillStyle = '#c4c3bc'; g.fillRect(0, 0, 24, 24); });
    P.put('dark', 24, 24, (g) => { g.fillStyle = '#2a2c2f'; g.fillRect(0, 0, 24, 24); });
    const names = ['FOOD 1', 'FOOD 2', 'EVA TOOLS', 'MEDICAL', 'LiOH CANS', 'SPARES', 'CLOTHING', 'WASTE', 'CAMERA KIT', 'SCIENCE'];
    names.forEach((nm, i) => P.put('lock' + i, 180, 180, (g) => {
      g.scale(0.9, 0.9);
      const gr = g.createLinearGradient(0, 0, 0, 200); gr.addColorStop(0, '#d2d0c8'); gr.addColorStop(1, '#bcbab2');
      g.fillStyle = '#7d7f80'; g.fillRect(0, 0, 200, 200);
      g.fillStyle = gr; rr(g, 5, 5, 190, 190, 8); g.fill();
      g.strokeStyle = 'rgba(60,60,60,0.5)'; g.lineWidth = 2; rr(g, 5, 5, 190, 190, 8); g.stroke();
      g.fillStyle = '#44474a'; rr(g, 70, 150, 60, 20, 6); g.fill();
      g.fillStyle = '#9a9c9e'; g.fillRect(78, 157, 44, 6);
      g.fillStyle = '#f1eedf'; g.fillRect(24, 26, 152, 40); g.strokeStyle = '#222'; g.lineWidth = 1.5; g.strokeRect(24, 26, 152, 40);
      g.fillStyle = '#18181a'; g.font = '700 25px ' + SANS; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nm, 100, 47);
      g.fillStyle = '#2c4a78'; g.fillRect(24, 84, 22, 22); g.fillRect(154, 84, 22, 22);
    }));
    P.put('grille', 200, 120, (g) => { g.fillStyle = '#9c9d9b'; g.fillRect(0, 0, 200, 120); g.fillStyle = '#2f3133'; for (let y = 10; y < 112; y += 9) g.fillRect(10, y, 180, 4.5); });
    P.put('switches', 400, 150, (g) => {
      g.fillStyle = '#6f7478'; g.fillRect(0, 0, 400, 150);
      g.font = '700 9px ' + SANS; g.textAlign = 'center';
      const rnd = J.rng(5);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 14; c++) {
        const x = 18 + c * 28, y = 28 + r * 46;
        g.fillStyle = '#d9d6c8'; g.fillText(['BUS A', 'BUS B', 'FC 1', 'FC 2', 'RCS', 'OMS', 'H2', 'O2', 'CAB', 'FAN', 'LTG', 'COMM', 'TLM', 'REC'][c], x, y - 12);
        g.fillStyle = '#26282a'; g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fill();
        g.strokeStyle = '#c9cbcd'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + (rnd() < 0.7 ? -11 : 10)); g.stroke();
      }
    });
    P.put('cab', 300, 220, (g) => {
      g.fillStyle = '#b9b8b1'; g.fillRect(0, 0, 300, 220);
      for (let i = 0; i < 2; i++) {
        const x = 6 + i * 147;
        const gr = g.createLinearGradient(0, 0, 0, 220); gr.addColorStop(0, '#dddbd2'); gr.addColorStop(1, '#c9c7be');
        g.fillStyle = gr; rr(g, x, 6, 141, 160, 6); g.fill();
        g.strokeStyle = 'rgba(70,70,70,0.55)'; g.lineWidth = 1.5; rr(g, x, 6, 141, 160, 6); g.stroke();
        g.fillStyle = '#4a4d50'; rr(g, x + 50, 20, 41, 12, 4); g.fill();
        g.fillStyle = '#f1eedf'; g.fillRect(x + 14, 46, 60, 18); g.strokeStyle = '#333'; g.lineWidth = 1; g.strokeRect(x + 14, 46, 60, 18);
        g.fillStyle = '#222'; g.font = '700 11px ' + SANS; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(i ? 'AV BAY 2' : 'AV BAY 1', x + 19, 55.5);
        g.fillStyle = '#2c4a78'; g.fillRect(x + 110, 46, 16, 16);
      }
      g.fillStyle = '#d2d0c8'; g.fillRect(6, 172, 288, 42);
      g.fillStyle = '#3a3d40'; for (let x = 16; x < 284; x += 9) g.fillRect(x, 180, 4.5, 26);
    });
    P.put('door', 200, 400, (g) => {
      const gr = g.createLinearGradient(0, 0, 200, 0); gr.addColorStop(0, '#d6d4cb'); gr.addColorStop(1, '#c6c4bb');
      g.fillStyle = '#8b8c8a'; g.fillRect(0, 0, 200, 400);
      g.fillStyle = gr; rr(g, 6, 6, 188, 388, 10); g.fill();
      g.strokeStyle = 'rgba(80,80,80,0.6)'; g.lineWidth = 2;
      for (let x = 53; x < 190; x += 47) { g.beginPath(); g.moveTo(x, 10); g.lineTo(x, 390); g.stroke(); }
      g.fillStyle = '#4a4d50'; rr(g, 150, 196, 34, 16, 5); g.fill();
      g.fillStyle = '#3a3d40'; for (let y = 330; y < 380; y += 9) g.fillRect(30, y, 140, 4.5);
    });
    P.put('hatch', 320, 420, (g) => {
      g.scale(320 / 340, 420 / 440);
      g.fillStyle = '#8b8c8a'; g.fillRect(0, 0, 340, 440);
      g.fillStyle = '#e3b21c'; rr(g, 4, 4, 332, 432, 46); g.fill();
      g.save(); rr(g, 4, 4, 332, 432, 46); g.clip(); g.fillStyle = '#1b1b1b';
      for (let x = -440; x < 400; x += 44) { g.beginPath(); g.moveTo(x, 440); g.lineTo(x + 22, 440); g.lineTo(x + 462, 0); g.lineTo(x + 440, 0); g.fill(); }
      g.restore();
      const gr = g.createLinearGradient(0, 0, 0, 440); gr.addColorStop(0, '#d9d7ce'); gr.addColorStop(1, '#c2c0b7');
      g.fillStyle = gr; rr(g, 20, 20, 300, 400, 34); g.fill();
      g.strokeStyle = 'rgba(60,60,60,0.7)'; g.lineWidth = 3; rr(g, 20, 20, 300, 400, 34); g.stroke();
      g.fillStyle = '#7a7c7e'; for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; g.beginPath(); g.arc(170 + Math.cos(a) * 62, 150 + Math.sin(a) * 62, 4, 0, 7); g.fill(); }
      g.fillStyle = '#5a5d60'; g.beginPath(); g.arc(170, 150, 50, 0, 7); g.fill();
      const gg = g.createRadialGradient(160, 140, 4, 170, 150, 44); gg.addColorStop(0, '#1b2738'); gg.addColorStop(1, '#05070b');
      g.fillStyle = gg; g.beginPath(); g.arc(170, 150, 42, 0, 7); g.fill();
      g.fillStyle = '#b3261c'; rr(g, 60, 262, 220, 34, 8); g.fill();
      g.fillStyle = '#f3efe2'; g.font = '700 20px ' + SANS; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CREW HATCH', 170, 280);
      g.fillStyle = '#1c1c1e'; g.font = '700 13px ' + SANS; g.fillText('OPENS OUTWARD \u00b7 CHECK \u0394P', 170, 316);
      g.fillStyle = '#44474a'; rr(g, 120, 340, 100, 26, 10); g.fill();
      g.fillStyle = '#c9cbcd'; rr(g, 130, 348, 80, 10, 5); g.fill();
      g.fillStyle = '#6a6d70'; for (const y of [60, 380]) for (const x of [44, 296]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
    });
    return P;
  }

  function dispAtlas() {
    const A = new Atlas(1024, 512, '#05080a');
    const frame = (g, w, h, title) => {
      g.fillStyle = '#04100a'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#1f6a3c'; g.lineWidth = 2; g.strokeRect(3, 3, w - 6, h - 6);
      g.fillStyle = '#7dffb0'; g.font = '700 15px ' + MONO; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(title, 10, 9);
    };
    A.put('adi', 240, 240, (g, w, h) => {
      frame(g, w, h, 'ATT');
      g.save(); g.beginPath(); g.arc(120, 132, 82, 0, 7); g.clip();
      g.fillStyle = '#2a5f9a'; g.fillRect(0, 0, w, 132); g.fillStyle = '#5a3a1e'; g.fillRect(0, 132, w, h);
      g.strokeStyle = '#fff'; g.lineWidth = 1.5; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(120 - (i % 2 ? 14 : 30), 132 + i * 20); g.lineTo(120 + (i % 2 ? 14 : 30), 132 + i * 20); g.stroke(); }
      g.restore();
      g.strokeStyle = '#ffd24a'; g.lineWidth = 3; g.beginPath(); g.moveTo(70, 132); g.lineTo(105, 132); g.lineTo(120, 144); g.lineTo(135, 132); g.lineTo(170, 132); g.stroke();
      g.strokeStyle = '#9fb7a8'; g.lineWidth = 2; g.beginPath(); g.arc(120, 132, 82, 0, 7); g.stroke();
    });
    A.put('map', 240, 240, (g, w, h) => {
      frame(g, w, h, 'TRAJ');
      g.strokeStyle = '#2f8f58'; g.lineWidth = 1; for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(10, 30 + i * 34); g.lineTo(230, 30 + i * 34); g.moveTo(i * 40, 34); g.lineTo(i * 40, 230); g.stroke(); }
      g.strokeStyle = '#ffd24a'; g.lineWidth = 2; g.beginPath(); g.arc(60, 190, 24, 0, 7); g.stroke();
      g.strokeStyle = '#7dffb0'; g.beginPath(); g.moveTo(84, 190); g.bezierCurveTo(140, 190, 190, 150, 222, 52); g.stroke();
      g.fillStyle = '#ff8a5c'; g.beginPath(); g.arc(204, 96, 4, 0, 7); g.fill();
      g.fillStyle = '#7dffb0'; g.font = '12px ' + MONO; g.fillText('TJI +00:00', 120, 214);
    });
    A.put('sys', 240, 240, (g, w, h) => {
      frame(g, w, h, 'ECLSS');
      const L = ['CABIN P', 'PPO2', 'PPCO2', 'TEMP', 'HUMID', 'H2O', 'N2'];
      const v = [0.82, 0.74, 0.22, 0.56, 0.44, 0.9, 0.7];
      g.font = '12px ' + MONO;
      L.forEach((l, i) => { g.fillStyle = '#7dffb0'; g.fillText(l, 12, 40 + i * 27); g.fillStyle = '#123c24'; g.fillRect(92, 40 + i * 27, 132, 12); g.fillStyle = i === 2 ? '#ffd24a' : '#3fe08a'; g.fillRect(92, 40 + i * 27, 132 * v[i], 12); });
    });
    A.put('prop', 240, 240, (g, w, h) => {
      frame(g, w, h, 'PROP');
      [['LOX', 0.62], ['LH2', 0.6], ['RCS A', 0.93], ['RCS B', 0.9]].forEach(([l, v], i) => {
        g.fillStyle = '#123c24'; g.fillRect(24 + i * 54, 44, 30, 150); g.fillStyle = '#3fe08a'; g.fillRect(24 + i * 54, 44 + 150 * (1 - v), 30, 150 * v);
        g.fillStyle = '#7dffb0'; g.font = '11px ' + MONO; g.fillText(l, 20 + i * 54, 202); g.fillText(Math.round(v * 100) + '%', 22 + i * 54, 218);
      });
    });
    A.put('cw', 240, 240, (g, w, h) => {
      g.fillStyle = '#0b0c0d'; g.fillRect(0, 0, w, h);
      const L = ['CABIN P', 'O2 FLOW', 'FC 1', 'FC 2', 'BUS A', 'BUS B', 'RCS', 'GNC', 'SMOKE', 'H2O', 'COMM', 'CRYO', 'FAN', 'TEMP', 'SM', 'CMPTR'];
      g.font = '700 11px ' + SANS; g.textAlign = 'center'; g.textBaseline = 'middle';
      L.forEach((l, i) => { const x = 8 + (i % 4) * 57, y = 12 + Math.floor(i / 4) * 55; g.fillStyle = '#2a2415'; g.fillRect(x, y, 52, 48); g.fillStyle = '#6b5a2a'; g.fillText(l, x + 26, y + 24); });
    });
    A.put('log', 240, 240, (g, w, h) => {
      g.fillStyle = '#e8e6da'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1b2a44'; g.fillRect(0, 0, w, 26); g.fillStyle = '#fff'; g.font = '700 13px ' + SANS; g.textBaseline = 'middle'; g.fillText('PROCEDURE VIEWER', 10, 14);
      g.fillStyle = '#222'; g.font = '11px ' + MONO;
      ['1. CABIN LEAK CHECK ...... OK', '2. ARRAYS DEPLOYED ....... OK', '3. HGA TRACK ............. OK', '4. STAR TRACKER ALIGN .... OK', '5. TJI BURN CONFIG ....... --', '6. SHADE WINDOW 3 ........ --', '7. STOW LOOSE ITEMS ...... --', '8. KEYS .................. ??'].forEach((l, i) => g.fillText(l, 10, 46 + i * 22));
    });
    A.put('clock', 240, 110, (g, w, h) => {
      g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ff5a3a'; g.font = '700 46px ' + MONO; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('000:00:08', w / 2, h / 2 + 8);
      g.font = '700 12px ' + SANS; g.fillStyle = '#b9b5a5'; g.fillText('MISSION ELAPSED TIME', w / 2, 16);
    });
    A.put('radio', 240, 110, (g, w, h) => {
      g.fillStyle = '#1d1f21'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#0c2a14'; g.fillRect(12, 14, 130, 40); g.fillStyle = '#6dff9a'; g.font = '700 26px ' + MONO; g.textBaseline = 'middle'; g.fillText('2287.5', 20, 35);
      g.fillStyle = '#c9c7bd'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(30 + i * 44, 82, 13, 0, 7); g.fill(); }
      g.fillStyle = '#ff5a3a'; g.beginPath(); g.arc(200, 34, 8, 0, 7); g.fill();
    });
    return A;
  }

  function screen(w, h, draw) {
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(canvas); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    return { canvas, ctx, tex };
  }

  // ------------------------------------------------------------------ shells
  /* A surface of revolution seen from inside, with rectangular openings.
     o: { rIn(y), rOut(y), y0, y1, rows, nA, holes:[{a0,a1,y0,y1}] (degrees), uRep, vRep } */
  function shell(B, Trim, Glass, o) {
    const { rIn, rOut, y0, y1, rows, nA } = o;
    const holes = o.holes || [];
    const hole = (i, j) => {
      if (j < 0 || j >= rows) return false;
      const a = ((((i % nA) + nA) % nA) + 0.5) / nA * 360, y = y0 + ((j + 0.5) / rows) * (y1 - y0);
      for (const h of holes) {
        const span = (((h.a1 - h.a0) % 360) + 360) % 360, d = (((a - h.a0) % 360) + 360) % 360;
        if (d < span && y > h.y0 && y < h.y1) return true;
      }
      return false;
    };
    const P = (i, j, f) => { const a = (i / nA) * 2 * Math.PI, y = y0 + (j / rows) * (y1 - y0), r = f(y); return [Math.sin(a) * r, y, Math.cos(a) * r]; };
    const N = (i, j) => {
      const a = (i / nA) * 2 * Math.PI, y = y0 + (j / rows) * (y1 - y0);
      const dr = (rIn(y + 0.02) - rIn(y - 0.02)) / 0.04;
      const l = Math.hypot(1, dr);
      return [-Math.sin(a) / l, dr / l, -Math.cos(a) / l];
    };
    const UV = (i, j) => [(1 - i / nA) * (o.uRep || 1), (j / rows) * (o.vRep || 1)];
    const near = (i, j) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (hole(i + a, j + b)) return true; return false; };
    const fr = (y) => rIn(y) - 0.014;
    for (let j = 0; j < rows; j++) for (let i = 0; i < nA; i++) {
      if (!hole(i, j)) {
        B.quad([P(i, j, rIn), P(i + 1, j, rIn), P(i + 1, j + 1, rIn), P(i, j + 1, rIn)], [N(i, j), N(i + 1, j), N(i + 1, j + 1), N(i, j + 1)], [UV(i, j), UV(i + 1, j), UV(i + 1, j + 1), UV(i, j + 1)]);
        // a raised frame on the cells that ring an opening
        if (o.frame && holes.length && near(i, j)) o.frame.quad([P(i, j, fr), P(i + 1, j, fr), P(i + 1, j + 1, fr), P(i, j + 1, fr)], [N(i, j), N(i + 1, j), N(i + 1, j + 1), N(i, j + 1)], null);
        continue;
      }
      // the reveal between the inner wall and the hull, on each side that borders solid wall
      const edges = [[i - 1, j, [i, j], [i, j + 1]], [i + 1, j, [i + 1, j], [i + 1, j + 1]], [i, j - 1, [i, j], [i + 1, j]], [i, j + 1, [i, j + 1], [i + 1, j + 1]]];
      const cm = P(i + 0.5, j + 0.5, rIn);
      for (const e of edges) {
        if (hole(e[0], e[1])) continue;
        const a = P(e[2][0], e[2][1], rIn), b = P(e[3][0], e[3][1], rIn), c = P(e[3][0], e[3][1], rOut), d = P(e[2][0], e[2][1], rOut);
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
        const want = [cm[0] - mid[0], cm[1] - mid[1], cm[2] - mid[2]];
        const l = Math.hypot(want[0], want[1], want[2]) || 1;
        const n = [want[0] / l, want[1] / l, want[2] / l];
        Trim.quad([a, b, c, d], [n], null, n);
      }
      // a dark pane on the outside, facing outward, so the hull shows a window to outside cameras only
      if (Glass) {
        const g = (y) => rOut(y) + 0.012;
        const nn = N(i + 0.5, j + 0.5); const out = [-nn[0], -nn[1], -nn[2]];
        Glass.quad([P(i, j, g), P(i + 1, j, g), P(i + 1, j + 1, g), P(i, j + 1, g)], [out], null, out);
      }
    }
  }

  // ------------------------------------------------------------------ build
  J.buildShip = function (opt) {
    opt = opt || {};
    const D = J.RocketDim;
    const capR = (y) => 0.55 + (D.smR - 0.55) * Math.pow(Math.max(0, Math.cos((J.clamp((y - D.smY1) / (D.cmY1 - D.smY1), 0, 1) * Math.PI) / 2)), 0.8);
    const hullR = (y) => (y >= D.smY1 ? capR(y) : y >= D.adY1 ? D.smR : y >= D.s2Y1 ? D.s2R + ((D.smR - D.s2R) * (y - D.s2Y1)) / (D.adY1 - D.s2Y1) : D.s2R);

    const root = new THREE.Group();
    const ext = new THREE.Group();
    const kit = new THREE.Group();
    const int = new THREE.Group();
    root.add(ext); ext.add(kit);

    const rocket = opt.rocket || (opt.adopt === false ? null : J.buildRocket(opt.aniso || 4));
    if (rocket && opt.adopt !== false) {
      if (rocket.les && rocket.les.parent) rocket.les.parent.remove(rocket.les);
      ext.add(rocket.upper);
    }

    const std = (o) => new THREE.MeshStandardMaterial(o);
    const A = decalAtlas(), PA = panelAtlas(), DA = dispAtlas();
    const R = A.r, PR = PA.r, DR = DA.r;
    const wt = wallTex(); wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
    const mat = {
      wall: std({ map: wt, roughness: 0.88, metalness: 0 }),
      deck: std({ map: deckTex(), roughness: 0.72, metalness: 0.15 }),
      ceil: std({ map: ceilTex(), roughness: 0.85, metalness: 0 }),
      trim: std({ color: 0x3a3d40, roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide }),
      metal: std({ color: 0x9a9da0, roughness: 0.45, metalness: 0.35 }),
      dark: std({ color: 0x232527, roughness: 0.6, metalness: 0.1 }),
      white: std({ color: 0xdcdad2, roughness: 0.6, metalness: 0.02 }),
      yellow: std({ color: 0xd9a514, roughness: 0.5, metalness: 0.1 }),
      blue: std({ color: 0x2a5aa0, roughness: 0.5, metalness: 0.1 }),
      red: std({ color: 0xb3261c, roughness: 0.5, metalness: 0.1 }),
      couch: std({ map: fabricTex('#3b4658', 'rgba(0,0,0,0.12)'), roughness: 0.95, metalness: 0 }),
      cloth: std({ map: fabricTex('#b9b29c', 'rgba(0,0,0,0.06)'), roughness: 0.95, metalness: 0, side: THREE.DoubleSide }),
      bagA: std({ color: 0x2f5d8c, roughness: 0.95 }), bagB: std({ color: 0xc86a1e, roughness: 0.95 }), bagC: std({ color: 0x4c6b3a, roughness: 0.95 }),
      decal: std({ map: A.tex(), roughness: 0.75, metalness: 0.02 }),
      panel: std({ map: PA.tex(), roughness: 0.7, metalness: 0.03 }),
      disp: new THREE.MeshBasicMaterial({ map: DA.tex(), toneMapped: false }),
      strip: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
      led: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
      gold: std({ color: 0xd6a62a, roughness: 0.3, metalness: 0.35, emissive: 0x3a2a05 }),
      glass: std({ color: 0x0a0e14, roughness: 0.12, metalness: 0.4 }),
    };
    mat.disp.color.setScalar(1.25);
    const B = {};
    for (const k of Object.keys(mat)) B[k] = new Batch();
    const put = (k, geo, m) => B[k].add(geo, m);

    const screens = {
      cams: screen(512, 320, (g, w, h) => {
        g.fillStyle = '#060a0d'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#9fe8b8'; g.font = '700 22px ' + MONO; g.textBaseline = 'top'; g.fillText('CAMERA MONITOR', 16, 12);
        g.font = '14px ' + MONO; g.fillStyle = '#6aa883'; g.fillText('SELECT FEED', 16, 42);
        'ABCDEF'.split('').forEach((c, i) => { const x = 16 + (i % 3) * 164, y = 72 + Math.floor(i / 3) * 118; g.strokeStyle = '#2f8f58'; g.lineWidth = 2; g.strokeRect(x, y, 152, 104); g.fillStyle = '#0d1a14'; g.fillRect(x + 2, y + 2, 148, 100); g.fillStyle = '#9fe8b8'; g.font = '700 18px ' + MONO; g.fillText('CAM ' + c, x + 10, y + 10); g.fillStyle = '#4b7a5e'; g.font = '12px ' + MONO; g.fillText('STANDBY', x + 10, y + 78); });
      }),
      comms: screen(512, 320, (g, w, h) => {
        g.fillStyle = '#07090d'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffcf7a'; g.font = '700 22px ' + MONO; g.textBaseline = 'top'; g.fillText('DEEP SPACE LINK', 16, 12);
        g.font = '16px ' + MONO; g.fillStyle = '#c9a25c';
        ['CARRIER ........ LOCK', 'ONE-WAY DELAY .. 00:00:01', 'DOWNLINK ....... 2.0 Mb/s', 'INBOX .......... 0 NEW'].forEach((l, i) => g.fillText(l, 16, 62 + i * 30));
        g.strokeStyle = '#6a5225'; g.strokeRect(16, 200, 480, 100);
        g.beginPath(); for (let x = 0; x < 480; x += 4) g.lineTo(16 + x, 250 + Math.sin(x * 0.09) * 14 * Math.sin(x * 0.011)); g.strokeStyle = '#ffcf7a'; g.stroke();
      }),
      helm: screen(512, 320, (g, w, h) => {
        g.fillStyle = '#05090c'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#8fd6ff'; g.font = '700 22px ' + MONO; g.textBaseline = 'top'; g.fillText('GUIDANCE · TJI', 16, 12);
        g.font = '16px ' + MONO; g.fillStyle = '#5f9fc4';
        ['BURN ATT ....... HOLD', 'DELTA-V ........ 6 310 m/s', 'TIG ............ --:--', 'ENGINE ......... SAFE'].forEach((l, i) => g.fillText(l, 16, 62 + i * 30));
        g.fillStyle = '#10222c'; g.fillRect(16, 206, 480, 94); g.strokeStyle = '#8fd6ff'; g.lineWidth = 2; g.strokeRect(16, 206, 480, 94);
        g.fillStyle = '#8fd6ff'; g.font = '700 34px ' + MONO; g.textAlign = 'center'; g.fillText('ARM ENGINE', 256, 234);
      }),
    };
    const scrMat = {};
    for (const k of Object.keys(screens)) { scrMat[k] = new THREE.MeshBasicMaterial({ map: screens[k].tex, toneMapped: false }); scrMat[k].color.setScalar(1.35); }
    const scrMesh = (k, w, h, m) => { const me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), scrMat[k]); me.applyMatrix4(m); int.add(me); return me; };

    // ============================================================ walls, floors, ceilings
    const WINS = {
      mid: [{ a0: 255, a1: 285, y0: 60.75, y1: 61.65 }],
      flight: [
        { a0: 11.25, a1: 41.25, y0: 64.9, y1: 66.4 }, { a0: 318.75, a1: 348.75, y0: 64.9, y1: 66.4 },
        { a0: 78.75, a1: 101.25, y0: 64.4, y1: 65.1 }, { a0: 258.75, a1: 281.25, y0: 64.4, y1: 65.1 },
      ],
    };
    const GlassB = new Batch();
    const on = (m, x, y, z, rx, ry, rz) => m.clone().multiply(M(x, y, z, rx, ry, rz));
    shell(B.wall, B.trim, null, { rIn: () => R_LOW, rOut: hullR, y0: FL.lower, y1: CEIL.lower, rows: 10, nA: 96, uRep: 2, vRep: 1 });
    shell(B.wall, B.trim, GlassB, { rIn: () => R_MID, rOut: (y) => hullR(y) - 0.004, y0: FL.mid, y1: CEIL.mid, rows: 49, nA: 96, holes: WINS.mid, uRep: 2, vRep: 1 });
    const capIn = (y) => capR(y) - 0.1;
    shell(B.wall, B.trim, GlassB, { rIn: capIn, rOut: (y) => capR(y) - 0.004, y0: FL.flight, y1: 67.3, rows: 48, nA: 96, holes: WINS.flight, uRep: 2, vRep: 2, frame: B.metal });

    function disc(k, y, r, up, well) {
      const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2, false);
      if (well) {
        const h = new THREE.Path();
        const zs = up ? -1 : 1; // shape y maps to -z for floors (+z for ceilings)
        h.moveTo(HOLE.x0, zs * HOLE.z0); h.lineTo(HOLE.x1, zs * HOLE.z0); h.lineTo(HOLE.x1, zs * HOLE.z1); h.lineTo(HOLE.x0, zs * HOLE.z1); h.closePath();
        s.holes.push(h);
      }
      const g = new THREE.ShapeGeometry(s, 40);
      g.rotateX(up ? -Math.PI / 2 : Math.PI / 2);
      put(k, g, M(0, y, 0));
    }
    disc('deck', FL.lower, R_LOW + 0.02, true, false);
    disc('ceil', CEIL.lower, R_LOW + 0.02, false, true);
    disc('deck', FL.mid, R_MID + 0.02, true, true);
    disc('ceil', CEIL.mid, R_MID + 0.02, false, true);
    disc('deck', FL.flight, capIn(FL.flight) + 0.02, true, true);
    { const g = new THREE.CircleGeometry(capIn(67.3) + 0.02, 24); g.rotateX(Math.PI / 2); put('dark', g, M(0, 67.3, 0)); }
    put('yellow', new THREE.TorusGeometry(0.3, 0.025, 8, 24), M(0, 67.27, 0, Math.PI / 2));
    put('metal', cyl(0.26, 0.26, 0.03, 20), M(0, 67.28, 0));
    put('decal', card(R.dock, 0.5, 0.13), WM(180, capIn(66.6) - 0.02, 66.6, 0.75));
    // ladder well trunks, with a hazard coaming round each opening
    const hx = (HOLE.x0 + HOLE.x1) / 2, hz = (HOLE.z0 + HOLE.z1) / 2, hw = HOLE.x1 - HOLE.x0, hd = HOLE.z1 - HOLE.z0;
    for (const [ya, yb] of [[CEIL.lower, FL.mid], [CEIL.mid, FL.flight]]) {
      const hh = yb - ya, yc = (ya + yb) / 2;
      put('trim', box(0.02, hh, hd), M(HOLE.x0, yc, hz)); put('trim', box(0.02, hh, hd), M(HOLE.x1, yc, hz));
      put('trim', box(hw, hh, 0.02), M(hx, yc, HOLE.z0)); put('trim', box(hw, hh, 0.02), M(hx, yc, HOLE.z1));
      put('decal', faced(hw + 0.12, 0.05, 0.06, R.hazard, R.hazard), M(hx, yb + 0.025, HOLE.z1 + 0.03));
      put('decal', faced(hd, 0.05, 0.06, R.hazard, R.hazard), M(HOLE.x0 - 0.03, yb + 0.025, hz, 0, Math.PI / 2));
      put('decal', faced(hd, 0.05, 0.06, R.hazard, R.hazard), M(HOLE.x1 + 0.03, yb + 0.025, hz, 0, -Math.PI / 2));
    }
    // the ladder: one run from the lower deck to the flight deck
    const ladTop = FL.flight + 1.1, ladLen = ladTop - FL.lower;
    for (const sx of [-0.22, 0.22]) put('yellow', cyl(0.022, 0.022, ladLen, 8), M(sx, FL.lower + ladLen / 2, -1.8));
    for (let y = FL.lower + 0.3; y < ladTop - 0.1; y += 0.3) put('metal', cyl(0.016, 0.016, 0.44, 6), M(0, y, -1.8, 0, 0, Math.PI / 2));
    // cable runs under each ceiling and conduits down the walls
    for (const [yy, rad, k] of [[CEIL.mid - 0.1, R_MID - 0.035, 'dark'], [CEIL.mid - 0.17, R_MID - 0.03, 'yellow'], [CEIL.lower - 0.1, R_LOW - 0.035, 'dark'], [CEIL.lower - 0.17, R_LOW - 0.03, 'blue']]) put(k, new THREE.TorusGeometry(rad, 0.013, 5, 72), M(0, yy, 0, Math.PI / 2));
    for (const a of [68, 112, 195, 250, 290, 345]) put('metal', box(0.05, CEIL.mid - FL.mid, 0.03), WM(a, R_MID - 0.02, (CEIL.mid + FL.mid) / 2));
    for (const a of [22, 112, 180, 248, 338]) put('metal', box(0.05, CEIL.lower - FL.lower, 0.03), WM(a, R_LOW - 0.02, (CEIL.lower + FL.lower) / 2));

    // ============================================================ lights and fixtures
    const lights = [];
    const pl = (x, y, z, i, dist, col) => { const l = new THREE.PointLight(col || 0xfff1dc, i, dist, 2); l.position.set(x, y, z); l.userData.base = i; int.add(l); lights.push(l); return l; };
    pl(0.1, CEIL.lower - 0.25, 0.25, 8.5, 5.2);
    pl(0.75, CEIL.mid - 0.25, 0.55, 4.4, 4.8);
    pl(-0.75, CEIL.mid - 0.25, -0.45, 4.4, 4.8);
    pl(0, FL.flight + 1.9, 0.35, 3.4, 4.6);
    pl(0, 65.75, -0.1, 2.0, 4.0);
    const beacon = pl(0, FL.mid + 1.2, 0, 0, 7, 0xff2a14);
    const hemi = new THREE.HemisphereLight(0xfff4e6, 0x9a9da2, 0.11); hemi.userData.base = 0.11; int.add(hemi);
    const stripAt = (x, y, z, w, d, ry) => { put('strip', box(w, 0.03, d), M(x, y - 0.02, z, 0, ry || 0)); put('white', box(w + 0.06, 0.05, d + 0.06), M(x, y + 0.02, z, 0, ry || 0)); };
    stripAt(0.1, CEIL.lower, 0.25, 1.1, 0.14); stripAt(-0.2, CEIL.lower, -0.5, 0.14, 0.9);
    stripAt(0.75, CEIL.mid, 0.55, 1.0, 0.14, 0.6); stripAt(-0.75, CEIL.mid, -0.45, 1.0, 0.14, 0.6);
    stripAt(0, FL.flight + 2.19, 0.35, 1.2, 0.1);       // under the overhead panel
    for (const a of [130, 230]) put('strip', box(0.5, 0.09, 0.03), WM(a, capIn(65.5) - 0.03, 65.5, 0.39));

    // ============================================================ flight deck
    const y2 = FL.flight;
    const seats = {};
    function couch(id, x, zb) {
      const yb = y2 + 0.46;
      put('couch', box(0.56, 0.09, 0.86), M(x, yb, zb + 0.43));
      put('couch', box(0.3, 0.1, 0.26), M(x, yb + 0.06, zb + 0.99));
      put('couch', box(0.56, 0.42, 0.09), M(x, yb + 0.2, zb - 0.045));
      put('couch', box(0.5, 0.07, 0.4), M(x, yb + 0.43, zb - 0.26));
      for (const sx of [-0.3, 0.3]) put('couch', box(0.06, 0.16, 0.5), M(x + sx, yb + 0.06, zb + 0.5));
      put('dark', box(0.05, 0.012, 0.8), M(x - 0.13, yb + 0.05, zb + 0.44)); put('dark', box(0.05, 0.012, 0.8), M(x + 0.13, yb + 0.05, zb + 0.44));
      put('metal', box(0.07, 0.025, 0.05), M(x, yb + 0.055, zb + 0.3));
      for (const sx of [-0.27, 0.27]) {
        put('metal', box(0.035, 0.035, 1.5), M(x + sx, yb - 0.07, zb + 0.34));
        for (const sz of [-0.36, 0.3, 1.02]) put('metal', box(0.035, 0.4, 0.035), M(x + sx, y2 + 0.2, zb + sz));
        put('metal', box(0.035, 0.44, 0.035), M(x + sx, yb + 0.2, zb - 0.1));
      }
      put('metal', cyl(0.018, 0.018, 0.5, 6), M(x, yb + 0.5, zb - 0.47, 0, 0, Math.PI / 2));
      const eye = V(x, yb + 0.045 + 0.19, zb + 0.98);
      seats[id] = {
        eye, fwd: V(0, 1, 0), up: V(0, 0, 1), pos: V(x, yb + 0.09, zb + 0.06),
        quat: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 1).normalize(), Math.PI),
      };
    }
    couch('cdr', -0.78, 0.45); couch('plt', 0.78, 0.45); couch('fe', -0.78, -1.35); couch('ms', 0.78, -1.35);

    // overhead main panel: a slab hung over the couches, displays on its underside
    const py = y2 + 2.28;
    put('white', box(2.0, 0.14, 1.3), M(0, py, 0.35));
    put('dark', box(2.04, 0.05, 1.34), M(0, py + 0.09, 0.35));
    for (const [sx, sz] of [[-0.95, -0.25], [0.95, -0.25], [-0.95, 0.95], [0.95, 0.95]]) {
      const r = capIn(py + 0.45) - 0.02, l = Math.hypot(sx, sz), ex = (sx / l) * r, ez = (sz / l) * r;
      const a = V(sx, py, sz), b = V(ex, py + 0.45, ez), d = new THREE.Vector3().subVectors(b, a);
      const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()), V(1, 1, 1));
      put('metal', cyl(0.025, 0.025, d.length(), 6), m);
    }
    const under = (rect, w, h, x, z, k) => put(k || 'disp', card(rect, w, h), M(x, py - 0.073, z, Math.PI / 2, 0, 0));
    under(DR.adi, 0.3, 0.3, -0.44, 0.74); under(DR.map, 0.3, 0.3, 0.44, 0.74);
    under(DR.sys, 0.26, 0.26, -0.8, 0.74); under(DR.prop, 0.26, 0.26, 0.8, 0.74);
    under(DR.cw, 0.3, 0.3, -0.44, 0.0); under(DR.clock, 0.4, 0.18, 0.5, 0.06);
    under(PR.switches, 0.9, 0.3, -0.5, 0.38, 'panel'); under(PR.switches, 0.9, 0.3, 0.5, 0.38, 'panel'); under(PR.switches, 0.7, 0.24, 0.55, -0.14, 'panel');
    scrMesh('helm', 0.5, 0.3125, M(0, py - 0.074, 0.74, Math.PI / 2, 0, 0));
    put('yellow', cyl(0.016, 0.016, 1.9, 6), M(0, py - 0.1, 1.02, 0, 0, Math.PI / 2));

    // helm console at the head of the aisle
    put('panel', faced(0.66, 0.95, 0.3, PR.cab, PR.plain), M(0, y2 + 0.475, 1.84, 0, Math.PI, 0));
    put('dark', box(0.7, 0.03, 0.34), M(0, y2 + 0.96, 1.83));
    const hm = M(0, y2 + 1.22, 1.88, -0.5, Math.PI, 0);
    put('dark', box(0.7, 0.44, 0.05), hm);
    scrMesh('helm', 0.6, 0.375, on(hm, 0, 0, 0.027));
    put('panel', card(PR.switches, 0.6, 0.2), M(0, y2 + 0.977, 1.8, -Math.PI / 2, 0, Math.PI));
    put('dark', cyl(0.02, 0.025, 0.16, 8), M(0.24, y2 + 1.05, 1.74)); put('red', new THREE.SphereGeometry(0.03, 10, 8), M(0.24, y2 + 1.14, 1.74));
    put('red', box(0.09, 0.05, 0.07), M(-0.24, y2 + 1.0, 1.74)); put('yellow', box(0.13, 0.012, 0.11), M(-0.24, y2 + 0.978, 1.74));
    put('decal', card(R.helm, 0.3, 0.08), M(0, y2 + 1.62, capIn(y2 + 1.62) - 0.03, 0.2, Math.PI, 0));
    put('decal', card(R.flight, 0.5, 0.127), WM(180, capIn(y2 + 1.75) - 0.02, y2 + 1.75, 0.3));
    put('decal', card(R.down, 0.42, 0.107), WM(180, capIn(y2 + 1.45) - 0.02, y2 + 1.45, 0.25));
    // the keys
    const kz = capIn(y2 + 1.4) * Math.cos(Math.asin(0.5 / capIn(y2 + 1.4)));
    const keys = new THREE.Group();
    keys.position.set(0.5, y2 + 1.42, kz - 0.07);
    {
      const kb = new Batch();
      kb.add(new THREE.TorusGeometry(0.04, 0.0045, 6, 20), M(0, -0.04, 0));
      for (let i = 0; i < 3; i++) {
        const rz = (i - 1) * 0.42;
        kb.add(new THREE.CylinderGeometry(0.02, 0.02, 0.005, 14), M(Math.sin(rz) * 0.05, -0.1, i * 0.005, Math.PI / 2, 0, 0));
        kb.add(box(0.013, 0.075, 0.004), M(Math.sin(rz) * 0.075, -0.15, i * 0.005, 0, 0, rz * 0.6));
        kb.add(box(0.012, 0.014, 0.004), M(Math.sin(rz) * 0.085 + 0.01, -0.172, i * 0.005, 0, 0, rz * 0.6));
      }
      keys.add(kb.mesh(mat.gold));
    }
    int.add(keys);
    put('metal', cyl(0.007, 0.007, 0.08, 6), M(0.5, y2 + 1.42, kz - 0.035, Math.PI / 2));
    put('white', box(0.26, 0.11, 0.02), M(0.5, y2 + 1.14, kz - 0.06, 0.1, Math.PI, 0));
    put('decal', card(R.keys, 0.22, 0.074), M(0.5, y2 + 1.14, kz - 0.072, 0.1, Math.PI, 0));

    // crew hatch on the -x side, facing the pad's crew arm
    const hatch = { x: -capR(y2 + 0.75), y: y2 + 0.75, z: 0, sill: y2 + 0.2, w: 0.84, h: 1.09 };
    put('panel', card(PR.hatch, 0.84, 1.087), WM(270, capIn(y2 + 0.75) - 0.05, y2 + 0.75, 0.13));
    put('yellow', cyl(0.018, 0.018, 0.5, 8), WM(270, capIn(y2 + 1.48) - 0.08, y2 + 1.48, 0, Math.PI / 2));
    put('decal', card(R.hatch, 0.56, 0.12), WM(270, capIn(y2 + 1.62) - 0.02, y2 + 1.62, 0.22));
    // the latch wheel: turn it and the dogs let go
    const latch = new THREE.Group();
    latch.position.set(-(capIn(y2 + 0.4) - 0.1), y2 + 0.4, 0);
    {
      const lb = new Batch();
      lb.add(new THREE.TorusGeometry(0.105, 0.013, 8, 28), M(0, 0, 0, 0, Math.PI / 2, 0));
      for (let i = 0; i < 3; i++) lb.add(cyl(0.008, 0.008, 0.2, 6), M(0, 0, 0, (i * Math.PI) / 3, 0, 0));
      lb.add(cyl(0.03, 0.03, 0.05, 10), M(-0.01, 0, 0, 0, 0, Math.PI / 2));
      latch.add(lb.mesh(mat.metal));
      const grip = new THREE.Mesh(cyl(0.016, 0.016, 0.07, 8), mat.yellow);
      grip.rotation.z = Math.PI / 2; grip.position.set(0.04, 0.105, 0);
      latch.add(grip);
    }
    int.add(latch);
    // odds and ends
    put('red', cyl(0.06, 0.06, 0.34, 10), WM(140, capIn(y2 + 0.5) - 0.1, y2 + 0.5)); put('dark', cyl(0.02, 0.03, 0.08, 8), WM(140, capIn(y2 + 0.5) - 0.1, y2 + 0.71));
    put('decal', card(R.fire, 0.16, 0.085), WM(140, capIn(y2 + 0.85) - 0.02, y2 + 0.85, 0.1));
    put('decal', card(R.patch, 0.3, 0.3), WM(215, capIn(y2 + 1.3) - 0.02, y2 + 1.3, 0.14));
    put('decal', card(R.ody, 0.5, 0.127), WM(60, capIn(y2 + 1.2) - 0.02, y2 + 1.2, 0.12));
    put('decal', card(R.nostow, 0.36, 0.12), WM(300, capIn(y2 + 1.2) - 0.02, y2 + 1.2, 0.12));
    for (const a of [55, 125, 235, 305]) put('yellow', cyl(0.016, 0.016, 0.5, 6), WM(a, capIn(y2 + 1.75) - 0.07, y2 + 1.75, 0, Math.PI / 2));
    for (const a of [150, 210]) put('panel', faced(0.5, 0.5, 0.3, PR['lock' + (a === 150 ? 3 : 8)], PR.plain), WM(a, capIn(y2 + 0.3) - 0.2, y2 + 0.25));

    // ============================================================ mid deck
    const y1 = FL.mid;
    // camera station at +z
    put('panel', faced(1.5, 0.75, 0.42, PR.cab, PR.plain), M(0, y1 + 0.375, 1.74, 0, Math.PI, 0));
    put('dark', box(1.54, 0.04, 0.46), M(0, y1 + 0.77, 1.72));
    put('dark', box(0.92, 0.62, 0.08), M(0, y1 + 1.48, 1.93));
    scrMesh('cams', 0.84, 0.525, M(0, y1 + 1.48, 1.885, 0, Math.PI, 0));
    for (const sx of [-1, 1]) {
      const m = M(sx * 0.74, y1 + 1.44, 1.78, 0, Math.PI + sx * 0.45, 0);
      put('dark', box(0.46, 0.36, 0.06), m);
      put('disp', card(sx < 0 ? DR.sys : DR.map, 0.4, 0.3), on(m, 0, 0, 0.032));
      const m2 = M(sx * 0.72, y1 + 1.04, 1.8, 0, Math.PI + sx * 0.4, 0);
      put('dark', box(0.3, 0.3, 0.05), m2);
      put('disp', card(sx < 0 ? DR.cw : DR.log, 0.26, 0.26), on(m2, 0, 0, 0.027));
    }
    put('dark', box(0.5, 0.025, 0.18), M(0, y1 + 0.8, 1.62));
    put('panel', card(PR.switches, 0.44, 0.15), M(0, y1 + 0.814, 1.62, -Math.PI / 2, 0, Math.PI));
    for (let i = 0; i < 6; i++) put('led', box(0.035, 0.012, 0.035), M(-0.56 + (i % 3) * 0.06, y1 + 0.796, 1.58 + Math.floor(i / 3) * 0.06));
    put('decal', card(R.cams, 0.42, 0.112), M(0, y1 + 1.93, 2.02, 0, Math.PI, 0));
    // comms at +x
    put('panel', faced(1.2, 0.75, 0.42, PR.cab, PR.plain), M(1.74, y1 + 0.375, 0, 0, -Math.PI / 2, 0));
    put('dark', box(0.46, 0.04, 1.24), M(1.72, y1 + 0.77, 0));
    put('dark', box(0.08, 0.44, 0.66), M(1.95, y1 + 1.42, 0));
    scrMesh('comms', 0.6, 0.375, M(1.905, y1 + 1.42, 0, 0, -Math.PI / 2, 0));
    put('dark', box(0.3, 0.3, 0.44), M(1.76, y1 + 0.94, -0.36));
    put('disp', card(DR.radio, 0.4, 0.18), M(1.605, y1 + 0.94, -0.36, 0, -Math.PI / 2, 0));
    put('dark', box(0.26, 0.02, 0.36), M(1.62, y1 + 0.8, 0.3)); put('dark', box(0.02, 0.24, 0.36), M(1.76, y1 + 0.92, 0.3, 0, 0, -0.25));
    put('disp', card(DR.log, 0.34, 0.22), M(1.745, y1 + 0.92, 0.3, 0, -Math.PI / 2, 0));
    put('dark', cyl(0.008, 0.008, 0.3, 6), M(1.62, y1 + 0.95, 0.0, 0, 0, 0.5)); put('dark', new THREE.SphereGeometry(0.025, 8, 6), M(1.55, y1 + 1.08, 0));
    put('decal', card(R.comms, 0.42, 0.112), M(2.02, y1 + 1.8, 0, 0, -Math.PI / 2, 0));
    // equipment rack between cameras and comms
    put('white', box(0.6, 2.1, 0.34), WM(45, R_MID - 0.19, y1 + 1.05));
    put('disp', card(DR.sys, 0.36, 0.36), WM(45, R_MID - 0.365, y1 + 1.55));
    put('disp', card(DR.prop, 0.36, 0.36), WM(45, R_MID - 0.365, y1 + 1.12));
    put('panel', card(PR.grille, 0.44, 0.26), WM(45, R_MID - 0.365, y1 + 0.6));
    put('decal', card(R.nostow, 0.36, 0.12), WM(45, R_MID - 0.366, y1 + 0.34));
    put('decal', card(R.o2, 0.14, 0.075), WM(45, R_MID - 0.366, y1 + 1.86));
    // galley at 135 degrees
    put('panel', faced(1.0, 0.86, 0.42, PR.cab, PR.plain), WM(135, R_MID - 0.25, y1 + 0.43));
    put('metal', box(1.04, 0.03, 0.46), WM(135, R_MID - 0.26, y1 + 0.875));
    put('white', box(0.44, 0.62, 0.3), WM(123, R_MID - 0.2, y1 + 1.2));
    put('dark', box(0.3, 0.36, 0.02), WM(123, R_MID - 0.36, y1 + 1.2));
    put('metal', box(0.34, 0.5, 0.26), WM(147, R_MID - 0.19, y1 + 1.15));
    for (const dx of [-0.07, 0.07]) put('blue', cyl(0.012, 0.012, 0.09, 6), WM(147 + dx * 40, R_MID - 0.34, y1 + 1.0, Math.PI / 2));
    put('decal', card(R.water, 0.26, 0.068), WM(147, R_MID - 0.325, y1 + 1.3));
    const tray = [['bagB', 0.0], ['bagC', 0.13], ['bagA', -0.13], ['red', 0.26]];
    tray.forEach(([k, dx]) => put(k, box(0.1, 0.03, 0.14), WM(135 + dx * 45, R_MID - 0.33, y1 + 0.905)));
    put('decal', card(R.galley, 0.42, 0.112), WM(135, R_MID - 0.02, y1 + 1.95));
    // stowage either side of the window, patch and signs
    for (const [a, i0] of [[210, 0], [236, 4]]) for (let k = 0; k < 4; k++) put('panel', faced(0.5, 0.5, 0.34, PR['lock' + ((i0 + k) % 10)], PR.plain), WM(a, R_MID - 0.19, y1 + 0.27 + k * 0.52));
    for (const [a, i0] of [[305, 6], [331, 9]]) for (let k = 0; k < 3; k++) put('panel', faced(0.5, 0.5, 0.34, PR['lock' + ((i0 + k) % 10)], PR.plain), WM(a, R_MID - 0.19, y1 + 0.27 + k * 0.52));
    put('decal', card(R.patch, 0.34, 0.34), WM(318, R_MID - 0.02, y1 + 1.98));
    put('decal', card(R.mid, 0.6, 0.152), WM(90, R_MID - 0.02, y1 + 2.2));
    put('decal', card(R.up, 0.4, 0.102), WM(180, R_MID - 0.02, y1 + 2.05)); put('decal', card(R.down, 0.4, 0.102), WM(180, R_MID - 0.02, y1 + 1.9));
    put('red', cyl(0.06, 0.06, 0.34, 10), WM(292, R_MID - 0.1, y1 + 0.45)); put('decal', card(R.fire, 0.16, 0.085), WM(292, R_MID - 0.02, y1 + 0.8));
    // the window: frame, sill rail and its placard
    for (const da of [-16, 16]) put('metal', box(0.07, 1.04, 0.07), WM(270 + da, R_MID - 0.035, 61.2));
    for (const yy of [60.71, 61.69]) put('metal', box(1.2, 0.07, 0.07), WM(270, R_MID - 0.045, yy));
    put('blue', cyl(0.018, 0.018, 0.9, 8), WM(270, R_MID - 0.14, 60.55, 0, Math.PI / 2));
    put('decal', card(R.window, 0.5, 0.107), WM(270, R_MID - 0.02, 61.84));
    for (const sx of [-1, 1]) put('blue', cyl(0.018, 0.018, 1.2, 8), M(sx * 0.5, y1 + 1.2, -1.95));
    // ceiling fan housing
    put('dark', cyl(0.24, 0.24, 0.05, 20), M(0, CEIL.mid - 0.03, 0));
    const fan = new THREE.Mesh(box(0.42, 0.012, 0.06), mat.metal); fan.position.set(0, CEIL.mid - 0.07, 0); int.add(fan);

    // ============================================================ lower deck
    const y0 = FL.lower;
    const bagK = ['bagA', 'bagB', 'bagC', 'bagA'];
    [45, 90, 270, 315].forEach((a, i) => {
      put(bagK[i], box(0.58, 1.7, 0.16), WM(a, R_LOW - 0.12, y0 + 1.1));
      put('white', box(0.3, 0.22, 0.1), WM(a, R_LOW - 0.2, y0 + 1.83));
      for (const da of [-11.5, 11.5]) put('metal', box(0.04, 2.3, 0.3), WM(a + da, R_LOW - 0.16, y0 + 1.17));
      put('metal', box(0.84, 0.04, 0.3), WM(a, R_LOW - 0.16, y0 + 2.3));
      put('cloth', new THREE.PlaneGeometry(0.34, 2.1, 1, 1), WM(a - 7.5, R_LOW - 0.33, y0 + 1.2));
      put('decal', card(R['sleep' + (i + 1)], 0.3, 0.078), WM(a, R_LOW - 0.32, y0 + 2.36));
      put('led', box(0.03, 0.03, 0.02), WM(a + 8, R_LOW - 0.1, y0 + 1.9));
    });
    put('panel', faced(0.8, 2.1, 0.06, PR.door, PR.plain), WM(0, R_LOW - 0.1, y0 + 1.05));
    put('decal', card(R.wcs, 0.24, 0.102), WM(0, R_LOW - 0.065, y0 + 2.25));
    for (const [a, i0] of [[135, 2], [225, 5]]) for (let k = 0; k < 4; k++) put('panel', faced(0.5, 0.5, 0.34, PR['lock' + ((i0 + k) % 10)], PR.plain), WM(a, R_LOW - 0.19, y0 + 0.27 + k * 0.52));
    for (const a of [158, 202]) { put('blue', cyl(0.2, 0.2, 1.1, 16), WM(a, R_LOW - 0.27, y0 + 0.57)); put('decal', card(R.water, 0.3, 0.078), WM(a, R_LOW - 0.475, y0 + 0.75)); }
    put('decal', card(R.lower, 0.6, 0.152), WM(180, R_LOW - 0.02, y0 + 2.2));
    put('decal', card(R.upmid, 0.4, 0.102), WM(180, R_LOW - 0.02, y0 + 2.02));
    put('decal', card(R.patch, 0.3, 0.3), WM(112, R_LOW - 0.02, y0 + 1.9));
    put('metal', box(0.8, 0.02, 0.8), M(0, y0 + 0.012, 0.45));
    put('decal', card(R.prop, 0.5, 0.183), M(0, y0 + 0.025, 0.45, -Math.PI / 2, 0, Math.PI));
    for (const [sx, sz, w, d] of [[0, 0.87, 0.8, 0.04], [0, 0.03, 0.8, 0.04], [0.42, 0.45, 0.04, 0.88], [-0.42, 0.45, 0.04, 0.88]]) put('yellow', box(w, 0.025, d), M(sx, y0 + 0.014, 0.0 + sz));
    for (const sx of [-1, 1]) put('blue', cyl(0.018, 0.018, 1.2, 8), M(sx * 0.5, y0 + 1.2, -1.9));
    // the same plate, standing open: a black hole and the lid swung back on its hinge
    const plate = new THREE.Group();
    {
      const hole = new THREE.Mesh(box(0.74, 0.012, 0.74), new THREE.MeshBasicMaterial({ color: 0x010101 }));
      hole.position.set(0, y0 + 0.032, 0.45);
      const lid = new THREE.Mesh(box(0.78, 0.025, 0.78), mat.metal);
      lid.position.set(0, y0 + 0.4, 0.93); lid.rotation.x = -1.35;
      plate.add(hole, lid);
    }
    plate.visible = false;
    int.add(plate);

    // ============================================================ exterior kit
    const KB = { white: new Batch(), dark: new Batch(), metal: new Batch(), foil: new Batch() };
    const km = {
      white: std({ color: 0xe6e4dd, roughness: 0.5, metalness: 0.02 }), dark: std({ color: 0x1b1c1e, roughness: 0.55, metalness: 0.2 }),
      metal: std({ color: 0x9a9da0, roughness: 0.4, metalness: 0.4 }), foil: std({ color: 0xb98a2c, roughness: 0.42, metalness: 0.35 }),
      cells: std({ map: solarTex(), roughness: 0.28, metalness: 0.3 }), back: std({ color: 0x8c8474, roughness: 0.7, metalness: 0.1 }),
    };
    const cast = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
    const wingY = 60.1;
    const wings = [];
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(0, wingY, s * D.smR);
      KB.metal.add(cyl(0.05, 0.05, 0.95, 8), M(0, wingY, s * (D.smR + 0.45), Math.PI / 2));
      const wc = new Batch(), wb = new Batch();
      for (let k = 0; k < 3; k++) {
        const z = s * (1.95 + k * 2.08);
        wb.add(box(0.035, 1.9, 2.0), M(0, 0, z));
        wc.add(new THREE.PlaneGeometry(2.0, 1.9), M(0.019, 0, z, 0, Math.PI / 2, 0));
      }
      for (const dy of [-0.97, 0.97]) wb.add(box(0.05, 0.05, 6.3), M(-0.03, dy, s * 4.05));
      g.add(cast(wb.mesh(km.back))); g.add(cast(wc.mesh(km.cells)));
      kit.add(g); wings.push(g);
    }
    // radiators standing just off the hull
    for (const a of [45, 135, 225, 315]) {
      const m = WM(a, D.smR + 0.1, 60.0); KB.white.add(box(1.25, 1.7, 0.03), m);
      for (let k = -2; k <= 2; k++) KB.metal.add(box(0.02, 1.64, 0.02), WM(a + k * 5.6, D.smR + 0.125, 60.0));
    }
    // thruster quads
    for (const a of [67.5, 157.5, 247.5, 337.5]) {
      KB.foil.add(box(0.34, 0.34, 0.12), WM(a, D.smR + 0.06, 61.55));
      for (const [dx, dy, rz] of [[0.2, 0, -Math.PI / 2], [-0.2, 0, Math.PI / 2], [0, 0.2, 0], [0, -0.2, Math.PI]]) {
        const m = WM(a, D.smR + 0.14, 61.55).multiply(M(dx, dy, 0, 0, 0, rz));
        KB.dark.add(new THREE.CylinderGeometry(0.06, 0.03, 0.12, 10, 1, true), m);
      }
    }
    // high-gain dish on a boom at +x
    KB.metal.add(cyl(0.045, 0.045, 1.1, 8), M(D.smR + 0.5, 58.9, 0, 0, 0, Math.PI / 2));
    const dish = new THREE.Group(); dish.position.set(D.smR + 1.1, 58.9, 0);
    {
      const pts = []; for (let i = 0; i <= 10; i++) { const r = (i / 10) * 0.85; pts.push(new THREE.Vector2(r, r * r * 0.34)); }
      const dm = std({ color: 0xe9e7e0, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide });
      const d = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), dm); d.castShadow = true; d.receiveShadow = true;
      const head = new THREE.Group(); head.add(d);
      const horn = new THREE.Mesh(cyl(0.04, 0.07, 0.14, 10), km.dark); horn.position.y = 0.52; head.add(horn);
      for (let i = 0; i < 3; i++) { const a = (i * 2 * Math.PI) / 3; const st = new THREE.Mesh(cyl(0.008, 0.008, 0.72, 5), km.metal); st.position.set(Math.sin(a) * 0.3, 0.3, Math.cos(a) * 0.3); st.rotation.set(Math.cos(a) * 0.72, 0, -Math.sin(a) * 0.72); head.add(st); }
      head.rotation.set(0.25, 0, -1.05);
      dish.add(head); dish.userData.head = head;
      const gim = new THREE.Mesh(box(0.16, 0.16, 0.16), km.metal); dish.add(gim);
    }
    kit.add(dish);

    // ============================================================ cameras
    const cams = [
      { id: 'fwd', name: 'CAM A \u00b7 FORWARD HULL', pos: V(2.72, 59.7, 1.27), look: V(0.35, 72, 0.16), up: V(0.906, 0, 0.423), fov: 78, inside: false, mount: V(2.085, 59.6, 0.972) },
      { id: 'aft', name: 'CAM B \u00b7 AFT HULL', pos: V(2.72, 61.8, -1.27), look: V(1.45, 40, -0.68), up: V(0.906, 0, -0.423), fov: 74, inside: false, mount: V(2.085, 61.9, -0.972) },
      { id: 'array', name: 'CAM C \u00b7 SOLAR ARRAY', pos: V(1.35, 61.25, 9.55), look: V(0.1, 61.6, 0), up: V(0, 1, 0), fov: 58, inside: false, mount: V(0, 60.9, 9.3) },
      { id: 'mid', name: 'CAM D \u00b7 MID DECK', pos: V(1.0, CEIL.mid - 0.16, -1.35), look: V(-0.75, y1 + 1.0, 0.85), up: V(0, 1, 0), fov: 92, inside: true },
      { id: 'lower', name: 'CAM E \u00b7 LOWER DECK', pos: V(-0.85, CEIL.lower - 0.16, -1.3), look: V(0.7, y0 + 0.95, 0.8), up: V(0, 1, 0), fov: 92, inside: true },
      { id: 'flight', name: 'CAM F \u00b7 FLIGHT DECK', pos: V(0, y2 + 1.86, -1.72), look: V(0, y2 + 0.75, 0.75), up: V(0, 1, 0), fov: 96, inside: true },
    ];
    for (const c of cams) {
      if (c.inside) { put('dark', box(0.09, 0.07, 0.12), new THREE.Matrix4().lookAt(c.pos, c.look, c.up).setPosition(c.pos.x, c.pos.y + 0.07, c.pos.z)); continue; }
      const d = new THREE.Vector3().subVectors(c.look, c.pos).normalize();
      const base = c.pos.clone().addScaledVector(d, -0.2);
      KB.dark.add(box(0.16, 0.12, 0.2), new THREE.Matrix4().lookAt(base, c.look, c.up).setPosition(base.x, base.y, base.z));
      const arm = new THREE.Vector3().subVectors(base, c.mount);
      KB.metal.add(cyl(0.025, 0.025, arm.length(), 6), new THREE.Matrix4().compose(c.mount.clone().addScaledVector(arm, 0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), arm.clone().normalize()), V(1, 1, 1)));
    }

    // ============================================================ assemble
    for (const k of Object.keys(KB)) if (!KB[k].empty) kit.add(cast(KB[k].mesh(km[k])));
    if (!GlassB.empty) kit.add(GlassB.mesh(mat.glass));
    const meshes = {};
    for (const k of Object.keys(B)) if (!B[k].empty) { meshes[k] = B[k].mesh(mat[k]); int.add(meshes[k]); }

    const decks = [
      {
        id: 'lower', name: 'Lower deck', y: FL.lower, r: 1.35,
        blockers: [{ x: 0, z: -1.78, r: 0.5 }, { x: 0.65, z: -1.6, r: 0.52 }, { x: -0.65, z: -1.6, r: 0.52 }],
      },
      {
        id: 'mid', name: 'Mid deck', y: FL.mid, r: 1.38,
        blockers: [
          { x: 0, z: -1.5, r: 0.62 },
          { x: -0.5, z: 1.76, r: 0.55 }, { x: 0, z: 1.8, r: 0.55 }, { x: 0.5, z: 1.76, r: 0.55 },
          { x: 1.76, z: -0.35, r: 0.55 }, { x: 1.76, z: 0.35, r: 0.55 },
          { x: 1.31, z: 1.31, r: 0.48 }, { x: 1.27, z: -1.27, r: 0.6 },
        ],
      },
      {
        id: 'flight', name: 'Flight deck', y: FL.flight, r: 1.6,
        blockers: [
          { x: 0, z: -1.5, r: 0.62 }, { x: 0, z: 1.86, r: 0.52 },
          { x: -0.8, z: 0.67, r: 0.48 }, { x: -0.8, z: 1.2, r: 0.48 }, { x: 0.8, z: 0.67, r: 0.48 }, { x: 0.8, z: 1.2, r: 0.48 },
          { x: -0.8, z: -1.13, r: 0.48 }, { x: -0.8, z: -0.6, r: 0.48 }, { x: 0.8, z: -1.13, r: 0.48 }, { x: 0.8, z: -0.6, r: 0.48 },
        ],
      },
    ];
    const links = [
      { a: 'lower', b: 'mid', x: 0, z: -0.8, label: 'Ladder' },
      { a: 'mid', b: 'flight', x: 0, z: -0.8, label: 'Ladder' },
    ];
    const stations = [
      { id: 'helm', deck: 'flight', x: 0, z: 1.2, face: [0, y2 + 1.22, 1.86], r: 0.7, label: 'Helm' },
      { id: 'cams', deck: 'mid', x: 0, z: 1.0, face: [0, y1 + 1.48, 1.9], r: 0.75, label: 'Camera monitors' },
      { id: 'comms', deck: 'mid', x: 1.0, z: 0, face: [1.9, y1 + 1.42, 0], r: 0.7, label: 'Comms' },
      { id: 'galley', deck: 'mid', x: 0.75, z: -0.75, face: [1.3, y1 + 1.05, -1.3], r: 0.65, label: 'Galley' },
      { id: 'window', deck: 'mid', x: -1.2, z: 0, face: [-2.2, 61.25, 0], r: 0.7, label: 'Window' },
      { id: 'bunk', deck: 'lower', x: 0.7, z: 0, face: [1.9, y0 + 1.25, 0], r: 0.75, label: 'Sleep station' },
      { id: 'hatch', deck: 'flight', x: -1.18, z: 0.03, face: [-1.95, y2 + 0.92, 0], r: 0.62, label: 'Hatch' },
      { id: 'plate', deck: 'lower', x: -0.5, z: 0.12, face: [0, y0 + 0.1, 0.45], r: 0.52, label: 'Propulsion bay plate' },
    ];

    const deckBy = {}; decks.forEach((d) => { deckBy[d.id] = d; });
    function clamp(deckId, x, z) {
      const d = deckBy[deckId];
      for (let it = 0; it < 3; it++) {
        const l = Math.hypot(x, z);
        if (l > d.r) { x *= d.r / l; z *= d.r / l; }
        for (const b of d.blockers) {
          const dx = x - b.x, dz = z - b.z, dl = Math.hypot(dx, dz);
          if (dl < b.r) { if (dl < 1e-4) { x = b.x; z = b.z - b.r; } else { x = b.x + (dx / dl) * b.r; z = b.z + (dz / dl) * b.r; } }
        }
      }
      return { x, z };
    }

    const state = { level: 1, alarm: false, t: 0 };
    function applyLights() {
      const k = state.level, al = state.alarm;
      const pulse = al ? 0.5 + 0.5 * Math.sin(state.t * 6.5) : 0;
      for (const l of lights) {
        if (l === beacon) { l.intensity = al ? 6 * pulse : 0; continue; }
        l.intensity = l.userData.base * k * (al ? 0.2 + 0.5 * pulse : 1);
        l.color.setHex(al ? 0xff4a30 : 0xfff1dc);
      }
      hemi.intensity = hemi.userData.base * k * (al ? 0.3 : 1);
      hemi.color.setHex(al ? 0xff8a70 : 0xfff4e6);
      const s = 2.4 * k * (al ? 0.12 + 0.5 * pulse : 1) + 0.03;
      mat.strip.color.setRGB(s, s * (al ? 0.3 : 0.97), s * (al ? 0.22 : 0.9));
    }
    applyLights();

    const ship = {
      root, ext, kit, int, rocket, decks, links, stations, seats, hatch, cams, screens, clamp,
      mats: mat, meshes, wings, dish, keys, fan, latch, plate, pointLights: lights,
      lights: {
        setLevel(k) { state.level = J.clamp(k, 0, 1.5); applyLights(); },
        setAlarm(on) { state.alarm = !!on; applyLights(); },
      },
      update(dt, t) {
        state.t = t;
        if (state.alarm) applyLights();
        fan.rotation.y += dt * 9;
        keys.rotation.z = Math.sin(t * 1.3) * 0.05; keys.rotation.x = Math.sin(t * 0.9 + 1) * 0.03;
        dish.userData.head.rotation.y = Math.sin(t * 0.05) * 0.2;
        const b = Math.sin(t * 3.1) > 0.2 ? 1 : 0.15;
        mat.led.color.setRGB(0.3 + 2.4 * b, 2.6 * (1 - 0.6 * b), 0.3);
      },
    };
    return ship;
  };
})();
