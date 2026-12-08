/* Heads-up display: camcorder read-outs, the launch commit board and radar,
   ascent instruments, comm captions and every control. */
(function () {
  const J = window.J11;
  const $ = (id) => document.getElementById(id);
  const pad2 = (n) => (n < 10 ? '0' + n : '' + n);

  const ui = (J.ui = {
    stick: { x: 0, y: 0 }, // steering, -1..1
    keys: {},
    touchStick: { x: 0, y: 0, on: false },
    handlers: {},
    trail: [],
    caps: [],
  });

  ui.on = (name, fn) => { ui.handlers[name] = fn; };
  const fire = (name, arg) => { if (ui.handlers[name]) ui.handlers[name](arg); };

  ui.init = function () {
    const tb = $('lcc').querySelector('tbody');
    ui.rows = {};
    for (const id of ['ltg', 'cu', 'pcp', 'sfc', 'upr', 'ceil']) {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td class="l"></td><td class="v"></td><td class="s"></td>';
      tb.appendChild(tr);
      ui.rows[id] = tr;
    }
    $('btn-count').addEventListener('click', () => fire('count'));
    $('btn-ff').addEventListener('click', () => fire('ff'));
    $('btn-warp').addEventListener('click', () => fire('warp'));
    $('cam-auto').addEventListener('click', () => fire('cam', 'auto'));
    $('cam-you').addEventListener('click', () => fire('cam', 'you'));
    for (let i = 1; i <= 5; i++) $('cam-' + i).addEventListener('click', () => fire('cam', i - 1));
    $('btn-skip').addEventListener('click', () => fire('skip'));
    $('btn-use').addEventListener('click', () => fire('use'));
    $('btn-up').addEventListener('click', () => fire('climb', 1));
    $('btn-down').addEventListener('click', () => fire('climb', -1));
    $('btn-prev').addEventListener('click', () => fire('shipcam', -1));
    $('btn-next').addEventListener('click', () => fire('shipcam', 1));
    $('next-tape').addEventListener('click', () => fire('nexttape', ui.nextTapeN || 2));
    $('tape').addEventListener('change', (e) => fire('tape', +e.target.value));
    // crew picker
    const cw = $('crew');
    for (const c of J.CREW) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn'; b.setAttribute('role', 'radio'); b.dataset.id = c.id;
      b.innerHTML = '<b>' + c.code + '</b><span>' + c.pick + '</span>';
      b.addEventListener('click', () => { if (cw.classList.contains('solo')) return; ui.pickCrew(c.id); fire('who', c.id); });
      cw.appendChild(b);
    }
    $('btn-sound').addEventListener('click', () => fire('sound'));
    $('btn-wx').addEventListener('click', () => { const on = !$('board').classList.contains('open'); $('board').classList.toggle('open', on); $('scope').classList.toggle('open', on); });
    $('play').addEventListener('click', () => fire('play'));
    $('again').addEventListener('click', () => fire('again'));
    $('sce').addEventListener('click', () => fire('sce'));
    $('quality').addEventListener('change', (e) => fire('quality', e.target.value));

    window.addEventListener('keydown', (e) => {
      if (e.target && /SELECT|INPUT|TEXTAREA/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      ui.keys[k] = true;
      if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
      if (e.repeat) return;
      if (k === ' ') { if (e.target && e.target.tagName === 'BUTTON') e.target.blur(); fire('space'); }
      else if (k === 'f') fire('ff');
      else if (k === 't') fire('warp');
      else if (k === 'x') fire('sce');
      else if (k === 'm') fire('sound');
      else if (k === 'c' || k === '0') fire('cam', 'toggle');
      else if (k === 'q') fire('cam', 'auto');
      else if (k === 'e') fire('use');
      else if (k === 'r') fire('climb', 1);
      else if (k === '[') fire('shipcam', -1);
      else if (k === ']') fire('shipcam', 1);
      else if (k >= '1' && k <= '5') fire('cam', +k - 1);
      else if (k === 'enter') fire('enter');
    });
    window.addEventListener('keyup', (e) => { ui.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('blur', () => { ui.keys = {}; });

    // touch stick
    // A thumb anywhere on the left side works it. The ring jumps to the thumb, a short pull is
    // full deflection, and the ring trails a thumb that pulls past it, so the pull never runs out.
    const zone = $('stickzone'), st = $('stick'), knob = $('knob');
    const REACH = 40, DEAD = 0.08;
    let sid = null, bx = 0, by = 0;
    const put = () => { st.style.transform = 'translate(' + bx.toFixed(1) + 'px,' + by.toFixed(1) + 'px)'; };
    const setKnob = (x, y) => { knob.style.transform = 'translate(' + (x * REACH).toFixed(1) + 'px,' + (-y * REACH).toFixed(1) + 'px)'; };
    const home = () => {
      if (sid !== null) return;
      const r = zone.getBoundingClientRect();
      bx = J.clamp(r.width * 0.36, 82, 150); by = r.height - J.clamp(r.height * 0.34, 104, 190);
      put();
    };
    ui.stickHome = home;
    const move = (e) => {
      const r = zone.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;
      let dx = px - bx, dy = py - by;
      const d = Math.hypot(dx, dy);
      if (d > REACH) { const k = (d - REACH) / d; bx += dx * k; by += dy * k; put(); dx = px - bx; dy = py - by; }
      const m = Math.min(1, Math.hypot(dx, dy) / REACH), a = Math.atan2(-dy, dx);
      const g = m <= DEAD ? 0 : (m - DEAD) / (1 - DEAD);
      ui.touchStick.x = Math.cos(a) * g; ui.touchStick.y = Math.sin(a) * g; ui.touchStick.on = true;
      setKnob(dx / REACH, -dy / REACH);
    };
    const up = (e) => {
      if (e && e.pointerId !== sid) return;
      sid = null; ui.touchStick.on = false; ui.touchStick.x = ui.touchStick.y = 0;
      st.classList.remove('held'); setKnob(0, 0); home();
    };
    zone.addEventListener('pointerdown', (e) => {
      if (sid !== null) return;
      sid = e.pointerId;
      try { zone.setPointerCapture(sid); } catch (err) { /* not capturable */ }
      const r = zone.getBoundingClientRect();
      bx = e.clientX - r.left; by = e.clientY - r.top; put();
      st.classList.add('held');
      move(e); e.preventDefault();
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === sid) { move(e); e.preventDefault(); } });
    zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up);
    zone.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('resize', home);
    window.addEventListener('blur', () => { if (sid !== null) up(); });

    // look and zoom on the picture
    const view = $('view');
    const pts = new Map();
    let pinch = 0;
    view.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { view.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ } });
    view.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      if (pts.size === 1) fire('look', { dx: e.clientX - p.x, dy: e.clientY - p.y });
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) {
        const a = [...pts.values()];
        const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        if (pinch > 0) fire('zoom', pinch / d);
        pinch = d;
      }
    });
    const end = (e) => { pts.delete(e.pointerId); pinch = 0; };
    view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);
    view.addEventListener('wheel', (e) => { fire('zoom', Math.exp(e.deltaY * 0.0012)); e.preventDefault(); }, { passive: false });
    view.addEventListener('dblclick', () => fire('lookReset'));

    const mq = (q) => !!(window.matchMedia && window.matchMedia(q).matches);
    ui.setTouch(mq('(pointer: coarse)') || mq('(hover: none)'));
    // a touch on a device that reported a mouse still gets the touch controls
    window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !ui.coarse) ui.setTouch(true); }, true);
    ui.radar = $('radar').getContext('2d');
    ui.ball = $('ball').getContext('2d');
  };

  /* Steering input: keys ease toward full deflection so taps give small nudges. */
  ui.updateStick = function (dt) {
    const k = ui.keys;
    let tx = (k['d'] || k['arrowright'] ? 1 : 0) - (k['a'] || k['arrowleft'] ? 1 : 0);
    let ty = (k['w'] || k['arrowup'] ? 1 : 0) - (k['s'] || k['arrowdown'] ? 1 : 0);
    if (ui.touchStick.on) { tx = ui.touchStick.x; ty = ui.touchStick.y; ui.stick.x = tx; ui.stick.y = ty; return; }
    const rate = (cur, t) => (t !== 0 ? 2.2 : 3.2);
    ui.stick.x += J.clamp(tx - ui.stick.x, -rate(ui.stick.x, tx) * dt, rate(ui.stick.x, tx) * dt);
    ui.stick.y += J.clamp(ty - ui.stick.y, -rate(ui.stick.y, ty) * dt, rate(ui.stick.y, ty) * dt);
  };

  /* Walking input, unsmoothed: x right, y forward, each -1..1. */
  ui.move = function () {
    if (ui.touchStick.on) {
      // walking is at full pace from a little over half pull
      const x = ui.touchStick.x, y = ui.touchStick.y, m = Math.hypot(x, y), k = m > 1e-3 ? Math.min(1, m * 1.7) / m : 0;
      return { x: x * k, y: y * k, turn: 0 };
    }
    const k = ui.keys;
    return { x: (k['d'] ? 1 : 0) - (k['a'] ? 1 : 0), y: (k['w'] || k['arrowup'] ? 1 : 0) - (k['s'] || k['arrowdown'] ? 1 : 0), turn: (k['arrowleft'] ? 1 : 0) - (k['arrowright'] ? 1 : 0) };
  };

  ui.setMode = function (mode) {
    ui.mode = mode;
    $('title').hidden = mode !== 'title';
    $('end').hidden = mode !== 'end';
    const playing = mode === 'board' || mode === 'count' || mode === 'ascent' || mode === 'ship';
    $('stage').classList.toggle('carded', !playing);
    $('controls').hidden = !playing;
    $('btn-skip').hidden = mode !== 'board';
    $('padcams').hidden = mode === 'ship';
    $('shipcams').hidden = true;
    $('btn-use').hidden = true; ui.useTxt = '';
    $('btn-up').hidden = true; $('btn-down').hidden = true; ui.ladUp = ui.ladDown = '';
    $('next-tape').hidden = true;
    if (!playing) { ui.way(false); ui.setEyes(false); }
    if (mode !== 'ship') { ui.align(false); ui.port(false); }
    $('board').hidden = mode !== 'count';
    $('scope').hidden = mode !== 'count';
    $('flight').hidden = mode !== 'ascent';
    $('btn-count').hidden = mode !== 'count';
    $('btn-ff').hidden = mode !== 'count';
    $('btn-warp').hidden = mode !== 'ascent';
    $('btn-wx').hidden = mode !== 'count';
    ui.showStick(mode === 'ascent');
    $('captions').hidden = !playing;
    if (!playing) ui.hint('', '');
    if (mode !== 'ascent') $('sce').hidden = true;
    if (mode === 'ascent') ui.trail.length = 0;
  };

  ui.loading = function (f) {
    const b = $('play');
    if (f >= 1) { b.disabled = false; b.textContent = 'Play tape'; }
    else b.textContent = 'Loading tape… ' + Math.round(f * 100) + '%';
  };

  ui.fatal = function (msg) { const f = $('fatal'); f.textContent = msg; f.hidden = false; };

  /* s: {tapeT, counter, T, state, stateClass, cam, ff, warp, flying} */
  ui.osd = function (s) {
    const c = J.clock(s.tapeT);
    $('osd-time').textContent = c.hms;
    const a = Math.abs(s.T), sign = s.T < 0 ? '-' : '+';
    const hh = Math.floor(a / 3600), mm = Math.floor(a / 60) % 60, ss = Math.floor(a) % 60;
    $('osd-count').textContent = 'T' + sign + pad2(hh) + ':' + pad2(mm) + ':' + pad2(ss);
    const st = $('osd-state');
    st.textContent = s.state; st.className = s.stateClass || '';
    $('osd-cam').textContent = s.cam;
    $('osd-mode').innerHTML = s.ff ? '▶▶ FF ×' + s.ff : s.title ? 'STBY' : '<i class="dot"></i>REC';
    const t = Math.floor(s.counter);
    $('osd-counter').textContent = Math.floor(t / 3600) + ':' + pad2(Math.floor(t / 60) % 60) + ':' + pad2(t % 60);
    $('osd-speed').textContent = s.warp > 1 ? 'PLAY ×' + s.warp : 'SP';
    $('osd-window').textContent = s.flying ? '' : s.windowLeft > 0 ? 'WINDOW CLOSES ' + J.clock(J.WINDOW).hm : 'WINDOW CLOSED';
  };

  ui.board = function (wx, holding, canHold) {
    for (const l of wx.lcc) {
      const tr = ui.rows[l.id];
      tr.className = l.go ? 'go' : 'nogo';
      tr.children[0].textContent = l.label;
      tr.title = l.rule;
      tr.children[1].textContent = l.value;
      tr.children[2].textContent = l.go ? 'GO' : 'NO GO';
    }
    const r = $('range');
    r.textContent = wx.go ? 'RANGE GREEN' : 'RANGE RED';
    r.className = 'chip ' + (wx.go ? 'go' : 'nogo');
    const b = $('btn-count');
    b.firstChild.textContent = holding ? 'Start countdown ' : canHold ? 'Stop countdown ' : 'Committed ';
    b.classList.toggle('hold', !holding);
    b.disabled = !holding && !canHold;
  };

  ui.forecast = function (txt) { $('forecast').textContent = txt; };

  /* One line above the controls saying what to do next. cls: go | nogo | '' */
  ui.hint = function (txt, cls) {
    const h = $('hint');
    if (ui.hintTxt === txt && ui.hintCls === cls) return;
    ui.hintTxt = txt; ui.hintCls = cls;
    h.hidden = !txt;
    h.textContent = txt || '';
    h.className = cls || '';
  };
  ui.setTouch = function (on) {
    ui.coarse = on;
    document.documentElement.classList.toggle('touch', on);
    ui.showStick(ui.stickWanted);
  };

  ui.drawRadar = function (wx, sweep) {
    const g = ui.radar, W = 220, c = W / 2, R = c - 6;
    const range = 20 * J.NMI, k = R / range;
    g.fillStyle = '#040806'; g.fillRect(0, 0, W, W);
    g.save();
    g.beginPath(); g.arc(c, c, R, 0, 7); g.clip();
    // precipitation cells, drawn as stepped reflectivity
    const steps = [[1.25, '#0d3b1f'], [1.0, '#1c7a34'], [0.78, '#3fae3a'], [0.58, '#d7c62f'], [0.4, '#e0832a'], [0.22, '#d23a2a']];
    for (const cell of wx.cellsNow) {
      if (cell.I < 0.05) continue;
      const x = c + cell.x * k, y = c + cell.z * k;
      steps.forEach(([f, col], i) => {
        if (i > 1 + cell.I * 4.4) return;
        g.fillStyle = col;
        g.beginPath();
        for (let a = 0; a <= 24; a++) {
          const th = (a / 24) * Math.PI * 2;
          const rr = cell.r * f * (i === 0 ? 1 : cell.I * 0.35 + 0.65) * (1 + 0.1 * Math.sin(th * 3 + cell.r) + 0.07 * Math.sin(th * 7 + i)) * k;
          g.lineTo(x + Math.cos(th) * rr, y + Math.sin(th) * rr);
        }
        g.fill();
      });
    }
    // lightning in the last few minutes
    for (const s of wx.strikes) {
      const age = wx.t - s.t;
      if (age > 300) continue;
      const x = c + s.x * k, y = c + s.z * k;
      g.strokeStyle = 'rgba(255,246,190,' + (1 - age / 300) + ')';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.moveTo(x, y - 3); g.lineTo(x, y + 3); g.stroke();
    }
    g.strokeStyle = 'rgba(160,220,170,0.35)'; g.lineWidth = 1;
    for (const nmi of [5, 10, 20]) { g.beginPath(); g.arc(c, c, nmi * J.NMI * k, 0, 7); g.stroke(); }
    g.beginPath(); g.moveTo(c, c - R); g.lineTo(c, c + R); g.moveTo(c - R, c); g.lineTo(c + R, c); g.strokeStyle = 'rgba(160,220,170,0.14)'; g.stroke();
    // sweep
    const grad = g.createLinearGradient(c, c, c + Math.cos(sweep) * R, c + Math.sin(sweep) * R);
    grad.addColorStop(0, 'rgba(160,255,180,0.0)'); grad.addColorStop(1, 'rgba(160,255,180,0.55)');
    g.strokeStyle = grad; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(sweep) * R, c + Math.sin(sweep) * R); g.stroke();
    g.restore();
    // pad and surface wind
    g.fillStyle = '#f3f0e2'; g.fillRect(c - 2, c - 2, 4, 4);
    const w = wx.now.wind, ws = Math.hypot(w.x, w.z) || 1;
    g.strokeStyle = '#ffb84a'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(c, c); g.lineTo(c + (w.x / ws) * 16, c + (w.z / ws) * 16); g.stroke();
    g.fillStyle = 'rgba(243,240,226,0.7)'; g.font = '9px "B612 Mono", monospace';
    g.fillText('N', c - 3, 12); g.fillText('10', c + 10 * J.NMI * k * 0.71 + 2, c - 10 * J.NMI * k * 0.71);
  };

  /* f: J.Flight */
  ui.flight = function (f, nextName) {
    const V = J.Vehicle;
    $('t-alt').textContent = (f.y / 1000).toFixed(f.y < 100000 ? 1 : 0) + ' km';
    $('t-vel').textContent = Math.round(Math.hypot(f.vx, f.vy, f.vz)) + ' m/s';
    $('t-rng').textContent = (f.x / 1000).toFixed(f.x < 100000 ? 1 : 0) + ' km';
    $('t-mach').textContent = f.y > 80000 ? '--' : f.mach.toFixed(2);
    $('t-q').textContent = (f.q / 1000).toFixed(1) + ' kPa';
    $('t-g').textContent = f.g.toFixed(1) + ' g';
    const L = $('t-load');
    L.textContent = 'LOAD ' + Math.round(f.load * 100) + '%';
    L.className = f.load > 0.95 ? 'bad' : f.load > 0.7 ? 'warn' : '';
    $('b-srb').style.transform = 'scaleX(' + (f.srbAttached ? f.srbProp / V.srb.prop : 0) + ')';
    $('b-core').style.transform = 'scaleX(' + (f.coreAttached ? f.coreProp / V.core.prop : 0) + ')';
    $('b-s2').style.transform = 'scaleX(' + J.sat(f.s2Prop / V.s2.prop) + ')';
    $('stage-chip').textContent = f.phase === 'pre' ? 'ON THE PAD' : f.phase === 'boost' ? 'BOOSTERS + CORE' : f.phase === 'core' ? 'CORE STAGE' : f.phase === 'coast' ? 'STAGING' : f.phase === 's2' ? 'STAGE 2' : f.phase === 'orbit' ? 'ORBIT' : 'LOST';
    $('next-event').textContent = nextName ? 'NEXT · ' + nextName : '';
    $('sce').hidden = !f.upset;
  };

  ui.drawBall = function (f) {
    const g = ui.ball, W = 180, c = W / 2, R = 66;
    const V = J.Vehicle;
    const lx = (f.q * f.alphaY) / V.Lmax, ly = (f.q * f.alphaP) / V.Lmax;
    ui.trail.push([lx, ly]);
    if (ui.trail.length > 40) ui.trail.shift();
    g.clearRect(0, 0, W, W);
    g.fillStyle = 'rgba(4,6,8,0.55)'; g.beginPath(); g.arc(c, c, R * 1.3, 0, 7); g.fill();
    g.lineWidth = 1; g.strokeStyle = 'rgba(243,240,226,0.25)';
    g.beginPath(); g.arc(c, c, R * 0.5, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(c - R * 1.25, c); g.lineTo(c + R * 1.25, c); g.moveTo(c, c - R * 1.25); g.lineTo(c, c + R * 1.25); g.stroke();
    const L = Math.hypot(lx, ly);
    g.lineWidth = 2.5; g.strokeStyle = L > 0.95 ? '#ff705c' : L > 0.7 ? '#ffb84a' : '#86e2a5';
    g.beginPath(); g.arc(c, c, R, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(243,240,226,0.35)'; g.lineWidth = 1.5;
    g.beginPath();
    ui.trail.forEach((p, i) => { const x = c + J.clamp(p[0], -1.3, 1.3) * R, y = c - J.clamp(p[1], -1.3, 1.3) * R; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke();
    const x = c + J.clamp(lx, -1.3, 1.3) * R, y = c - J.clamp(ly, -1.3, 1.3) * R;
    g.fillStyle = L > 0.95 ? '#ff705c' : '#f3f0e2';
    g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill();
    // the pull of the stick, drawn to the same scale as the dot it moves
    const px = J.clamp((f.q * f.trimY) / V.Lmax, -1.3, 1.3), py = J.clamp((f.q * f.trimP) / V.Lmax, -1.3, 1.3);
    const sx = c + px * R, sy = c - py * R;
    g.strokeStyle = 'rgba(255,184,74,0.45)'; g.lineWidth = 1.5;
    if (Math.hypot(px, py) > 0.04) { g.beginPath(); g.moveTo(c, c); g.lineTo(sx, sy); g.stroke(); }
    g.strokeStyle = '#ffb84a';
    g.beginPath(); g.moveTo(sx - 5, sy); g.lineTo(sx + 5, sy); g.moveTo(sx, sy - 5); g.lineTo(sx, sy + 5); g.stroke();
  };

  /* Burn alignment aboard the ship. o: { title, dot: [x, y], pull: [x, y], dv, frac, on } */
  ui.align = function (on, o) {
    const el = $('align');
    if (!el) return;
    if (!on) { if (!el.hidden) el.hidden = true; return; }
    if (el.hidden) { el.hidden = false; ui.alignTrail = []; }
    if (!ui.alignCtx) ui.alignCtx = $('align-ball').getContext('2d');
    const g = ui.alignCtx, W = 180, c = W / 2, R = 66;
    const lx = o.dot[0], ly = o.dot[1], L = Math.hypot(lx, ly);
    const tr = ui.alignTrail; tr.push([lx, ly]); if (tr.length > 40) tr.shift();
    g.clearRect(0, 0, W, W);
    g.fillStyle = 'rgba(4,6,8,0.55)'; g.beginPath(); g.arc(c, c, R * 1.3, 0, 7); g.fill();
    if (o.dial) {
      // a latch dial: shut in the middle, open at either end; the needle is where the latch is now
      const A = (x) => -Math.PI / 2 + J.clamp(x, -1.3, 1.3) * 1.75, band = o.band || 0.4, x = o.dot[0], ok = Math.abs(x) <= band;
      g.lineCap = 'butt';
      g.lineWidth = 9; g.strokeStyle = 'rgba(255,112,92,0.55)'; g.beginPath(); g.arc(c, c, R, A(-1.3), A(1.3)); g.stroke();
      g.strokeStyle = ok ? '#86e2a5' : 'rgba(134,226,165,0.55)'; g.beginPath(); g.arc(c, c, R, A(-band), A(band)); g.stroke();
      g.lineWidth = 1; g.strokeStyle = 'rgba(243,240,226,0.3)';
      for (let i = -6; i <= 6; i++) { const a = A((i / 6) * 1.3); g.beginPath(); g.moveTo(c + Math.cos(a) * (R - 12), c + Math.sin(a) * (R - 12)); g.lineTo(c + Math.cos(a) * (R - 7), c + Math.sin(a) * (R - 7)); g.stroke(); }
      const a = A(x);
      g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = ok ? '#f3f0e2' : '#ff705c';
      g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(a) * (R - 4), c + Math.sin(a) * (R - 4)); g.stroke();
      g.lineCap = 'butt';
      g.fillStyle = '#f3f0e2'; g.beginPath(); g.arc(c, c, 6, 0, 7); g.fill();
      // which way your hand is pushing
      const p = J.clamp(o.pull[0], -1, 1);
      if (Math.abs(p) > 0.05) { g.strokeStyle = '#ffb84a'; g.lineWidth = 3; g.beginPath(); g.moveTo(c, c + R * 0.62); g.lineTo(c + p * R * 0.7, c + R * 0.62); g.stroke(); }
      g.fillStyle = 'rgba(243,240,226,0.7)'; g.font = '700 10px "B612 Mono", monospace'; g.textAlign = 'center';
      g.fillText('SHUT', c, c - R + 26);
      ui.alignText(o, ok);
      return;
    }
    g.lineWidth = 1; g.strokeStyle = 'rgba(243,240,226,0.25)';
    g.beginPath(); g.arc(c, c, R * 0.5, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(c - R * 1.25, c); g.lineTo(c + R * 1.25, c); g.moveTo(c, c - R * 1.25); g.lineTo(c, c + R * 1.25); g.stroke();
    g.lineWidth = 2.5; g.strokeStyle = L > 1 ? '#ff705c' : L > 0.7 ? '#ffb84a' : '#86e2a5';
    g.beginPath(); g.arc(c, c, R, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(243,240,226,0.35)'; g.lineWidth = 1.5;
    g.beginPath();
    tr.forEach((p, i) => { const x = c + J.clamp(p[0], -1.3, 1.3) * R, y = c - J.clamp(p[1], -1.3, 1.3) * R; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke();
    g.fillStyle = L > 1 ? '#ff705c' : '#f3f0e2';
    g.beginPath(); g.arc(c + J.clamp(lx, -1.3, 1.3) * R, c - J.clamp(ly, -1.3, 1.3) * R, 6, 0, 7); g.fill();
    const sx = c + J.clamp(o.pull[0], -1.3, 1.3) * R * 0.6, sy = c - J.clamp(o.pull[1], -1.3, 1.3) * R * 0.6;
    g.strokeStyle = '#ffb84a'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(sx - 5, sy); g.lineTo(sx + 5, sy); g.moveTo(sx, sy - 5); g.lineTo(sx, sy + 5); g.stroke();
    ui.alignText(o, o.on);
  };
  const ALIGN_NOTE = 'Keep the dot inside the ring. The stick pulls the dot the way you push it.';
  ui.alignText = function (o, on) {
    $('align-title').textContent = o.title;
    const chip = $('align-chip'); chip.textContent = on ? o.good || 'ON THE MARK' : o.bad || 'OFF THE MARK'; chip.className = 'chip ' + (on ? 'go' : 'nogo');
    $('align-dv').textContent = o.dv;
    const note = o.note || ALIGN_NOTE, bar = o.bar || 'BURN';
    if (ui.alignNote !== note) { ui.alignNote = note; $('align-note').textContent = note; }
    if (ui.alignBar !== bar) { ui.alignBar = bar; $('align-barname').textContent = bar; }
    $('align-bar').style.width = (J.sat(o.frac) * 100).toFixed(1) + '%';
  };
  /* The round port in the hatch. */
  ui.port = function (on) { const m = $('mask'); if (m && m.hidden === !!on) m.hidden = !on; };

  /* Comm captions. who: speaker label; you: true for the pilot's own lines. */
  ui.say = function (who, text, dur, you) {
    const box = $('captions');
    const p = document.createElement('p');
    if (you) p.className = 'you';
    const b = document.createElement('b'); b.textContent = who;
    p.appendChild(b); p.appendChild(document.createTextNode(text));
    box.appendChild(p);
    ui.caps.push({ el: p, left: dur || 5 });
    while (ui.caps.length > 2) box.removeChild(ui.caps.shift().el);
  };
  ui.tickCaptions = function (dt) {
    for (let i = ui.caps.length - 1; i >= 0; i--) {
      ui.caps[i].left -= dt;
      if (ui.caps[i].left <= 0) { ui.caps[i].el.remove(); ui.caps.splice(i, 1); }
    }
  };
  ui.clearCaptions = function () { ui.caps.forEach((c) => c.el.remove()); ui.caps.length = 0; };

  ui.cams = function (auto, idx, eyes) {
    $('cam-you').classList.toggle('on', !!eyes);
    $('cam-auto').classList.toggle('on', !eyes && auto);
    for (let i = 0; i < 5; i++) $('cam-' + (i + 1)).classList.toggle('on', !eyes && !auto && i === idx);
  };
  ui.pickCrew = function (id, only) {
    const c = J.crewById(id);
    if (!only) ui.whoId = c.id;
    for (const b of $('crew').children) { const on = b.dataset.id === c.id; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }
    $('crew-bio').textContent = c.role + ' ' + c.name + '. ' + c.bio;
  };
  ui.showStick = function (want) {
    ui.stickWanted = !!want;
    const z = $('stickzone');
    if (!z) return;
    const show = !!(want && ui.coarse);
    if (z.hidden === show) { z.hidden = !show; if (show && ui.stickHome) ui.stickHome(); }
  };
  /* Seeing with your own eyes: the camcorder read-outs go away. */
  ui.setEyes = function (on) {
    if (ui.eyes === on) return;
    ui.eyes = on;
    $('stage').classList.toggle('eyes', on);
  };
  ui.who = function (txt) { if (ui.whoTxt !== txt) { ui.whoTxt = txt; $('who').textContent = txt; } };
  /* Marker over the place to walk to. x, y in 0..1 of the picture. */
  ui.way = function (on, x, y, txt, edge) {
    const w = $('way');
    if (!on) { if (!w.hidden) w.hidden = true; return; }
    w.hidden = false;
    w.style.left = (x * 100).toFixed(2) + '%'; w.style.top = (y * 100).toFixed(2) + '%';
    w.classList.toggle('edge', !!edge);
    if (ui.wayTxt !== txt) { ui.wayTxt = txt; w.lastChild.textContent = txt; }
  };
  /* The context button: txt empty hides it. */
  ui.use = function (txt) {
    const b = $('btn-use');
    if (ui.useTxt === txt) return;
    ui.useTxt = txt;
    b.hidden = !txt;
    if (txt) b.firstChild.textContent = txt + ' ';
  };
  /* Ladder buttons: empty text hides one. */
  ui.ladder = function (up, down) {
    if (ui.ladUp !== up) { ui.ladUp = up; const b = $('btn-up'); b.hidden = !up; if (up) b.firstChild.textContent = up + ' '; }
    if (ui.ladDown !== down) { ui.ladDown = down; const b = $('btn-down'); b.hidden = !down; if (down) b.firstChild.textContent = down + ' '; }
  };
  ui.shipCams = function (on) { $('shipcams').hidden = !on; };
  const WALK_K = 'Walk with <b>W A S D</b> and drag the picture to look. <b>E</b> uses the station in front of you.';
  const WALK_T = 'Thumb anywhere on the <b>left side</b> walks. Drag the <b>right side</b> to look.';
  const TAPES = {
    1: {
      sub: 'Tape 1 of 5 · Launch day', date: '5 Aug 2011', site: 'Launch Complex 9', feeds: 'Cameras 1 to 5',
      brief: 'Pick who you are. Walk out to Odyssey 9, wait out the storm, then fly her to orbit.',
      keys: [
        'Walk with <b>W A S D</b> and drag the picture to look. <b>C</b> switches between your own eyes and the cameras.',
        '<b>Space</b> starts or stops the countdown, <b>F</b> fast-forwards. In flight the same keys steer.',
      ],
      touch: [
        WALK_T,
        '<b>You</b> is your own eyes. <b>Auto</b> and <b>1 to 5</b> are cameras: your character walks on alone.',
        'Tap <b>Start countdown</b> once to launch. In flight the same thumb steers.',
      ],
    },
    2: {
      sub: 'Tape 2 of 5 · The cruise', date: 'Aug to Dec 2011', site: 'Odyssey 9, outbound', feeds: 'Ship cameras A to F',
      brief: 'Pick who you are. Odyssey 9 is in orbit: light the engine for Jupiter, then live aboard for the long way out.',
      keys: [WALK_K, '<b>R</b> and <b>F</b> climb the ladder between decks. The ship’s cameras are on the mid deck: you have to walk to them.'],
      touch: [WALK_T, 'Buttons appear when you reach a station or the ladder. The ship’s cameras are on the mid deck: you have to walk to them.'],
    },
    3: {
      sub: 'Tape 3 of 5 · Jupiter arrival', date: '24 to 25 Dec 2011', site: 'Odyssey 9, at Jupiter', feeds: 'Ship cameras A to F',
      brief: 'Pick who you are. Jupiter is outside the window, nineteen months early. Brake into orbit, then find out what is calling.',
      keys: [WALK_K, '<b>R</b> and <b>F</b> climb the ladder. During the burn, <b>W A S D</b> pull the dot back into the ring.'],
      touch: [WALK_T, 'Buttons appear at stations and the ladder. During the burn, the left thumb pulls the dot back into the ring.'],
    },
    4: {
      sub: 'Tape 4 of 5 · The Keys', date: '25 Dec 2011', site: 'Odyssey 9, Jupiter orbit', feeds: 'Ship cameras A to F',
      brief: 'Pick who you are. Something has the ship’s keys and it is turning the hatch lock. Hold the ship for as long as you can.',
      keys: [WALK_K, '<b>R</b> and <b>F</b> climb the ladder. At the hatch and the helm, <b>W A S D</b> push back.'],
      touch: [WALK_T, 'Buttons appear at stations and the ladder. At the hatch and the helm, the left thumb pushes back.'],
    },
    5: {
      sub: 'Tape 5 of 5 · The pod', date: '25 Dec 2011', site: 'Odyssey 9, Jupiter orbit', feeds: 'Helmet and pod cameras',
      brief: 'Pick who you are. The Keys have the flight deck. There is one pod, and it has one couch. Get the tapes into it.',
      keys: [WALK_K, '<b>R</b> and <b>F</b> climb the ladder. When the pod flies, <b>W A S D</b> keep it in the lane.'],
      touch: [WALK_T, 'Buttons appear at stations and the ladder. When the pod flies, the left thumb keeps it in the lane.'],
    },
    6: {
      sub: 'Tape 6 · Splashdown', date: '26 Dec 2011', site: 'South Pacific, at dusk', feeds: 'Pod and ship cameras',
      brief: 'One couch, so this tape is CaseOh’s. Bring the pod through the fire, open the parachutes into the storm, and get found before dark.',
      solo: 'cdr', soloBio: 'Commander CaseOh, alone in the return pod with five tapes.',
      keys: ['<b>W A S D</b> keep the dot in the ring, in the fire and under the parachutes.', '<b>E</b> opens the parachutes and fires the flares. Drag the picture to look around.'],
      touch: ['The <b>left thumb</b> keeps the dot in the ring, in the fire and under the parachutes.', 'Buttons open the parachutes and fire the flares. Drag the picture to look around.'],
    },
  };
  ui.tapeCard = function (n) {
    const c = TAPES[n] || TAPES[1];
    $('tape').value = String(n);
    $('tape-sub').textContent = c.sub;
    $('tape-date').textContent = c.date;
    $('tape-site').textContent = c.site;
    $('tape-feeds').textContent = c.feeds;
    $('brief-text').textContent = c.brief;
    const li = (a) => a.map((t) => '<li>' + t + '</li>').join('');
    $('help-keys').innerHTML = li(c.keys);
    $('help-touch').innerHTML = li(c.touch);
    // a tape that belongs to one of the crew: the others cannot be picked for it
    const cw = $('crew');
    cw.classList.toggle('solo', !!c.solo);
    for (const b of cw.children) b.disabled = !!c.solo && b.dataset.id !== c.solo;
    if (c.solo) { ui.pickCrew(c.solo, true); $('crew-bio').textContent = c.soloBio; }
    else if (ui.whoId) ui.pickCrew(ui.whoId);
  };
  ui.ffBtn = function (on) { $('btn-ff').setAttribute('aria-pressed', on ? 'true' : 'false'); };
  ui.paceBtn = function (on) { const b = $('btn-warp'); b.firstChild.textContent = on ? 'Tape cuts on ' : 'Real time '; b.setAttribute('aria-pressed', on ? 'true' : 'false'); };
  ui.soundBtn = function (on) { const b = $('btn-sound'); b.textContent = on ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); };

  /* e: {title, sub, stats: [[k, v]], text, stamp, button, next} */
  ui.end = function (e) {
    $('end-title').textContent = e.title;
    // one long word cannot wrap, so it is set smaller to stay on the label
    $('end-title').classList.toggle('long', Math.max.apply(null, String(e.title).split(/\s+/).map((w) => w.length)) > 7);
    $('end-sub').textContent = e.sub;
    const dl = $('end-stats');
    dl.innerHTML = '';
    for (const [k, v] of e.stats) {
      const d = document.createElement('div');
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      d.appendChild(dt); d.appendChild(dd); dl.appendChild(d);
    }
    $('end-text').textContent = e.text;
    $('end-stamp').textContent = e.stamp;
    $('again').textContent = e.button;
    $('end-next').textContent = e.next || '';
    ui.setMode('end');
    ui.nextTapeN = e.nextTape === true ? 2 : e.nextTape || 0;
    $('next-tape').textContent = 'Play tape ' + (ui.nextTapeN || 2);
    $('next-tape').hidden = !e.nextTape;
    $('next-tape').classList.toggle('primary', !!e.nextTape);
    $('again').classList.toggle('primary', !e.nextTape);
  };
})();
