/* Launch day: ties the weather, the count, the ascent, the cameras and the
   picture together. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;
  const ui = J.ui;
  const $ = (id) => document.getElementById(id);
  const DEG = Math.PI / 180;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pad2 = (n) => (n < 10 ? '0' + n : '' + n);

  // Weather seeds checked to give a launch window between the two storm cells.
  const SEEDS = [1, 2, 3, 4, 5, 6];
  const TIERS = { low: { pix: 300e3, env: 'low' }, medium: { pix: 780e3, env: 'medium' }, high: { pix: 2074e3, env: 'high' } };
  const ORDER = ['low', 'medium', 'high'];

  const PLUME = {
    core: { r0: 0.82, wide: 2.4, len: 72, hot: [1, 0.86, 0.62], cool: [1, 0.42, 0.1], int: 19, fall: 2.6, edge: 1.9, speed: 7, diam: 0.9 },
    srb: { r0: 0.95, wide: 3.3, len: 108, hot: [1, 0.93, 0.8], cool: [1, 0.6, 0.28], int: 48, fall: 2.2, edge: 2.4, speed: 9 },
    s2: { r0: 1.2, wide: 1.6, len: 22, hot: [0.55, 0.7, 1], cool: [0.25, 0.4, 1], int: 3.5, fall: 2.5, edge: 2.0, speed: 5 },
  };

  const NEXT = ['TOWER CLEAR', 'MACH 1', 'MAX Q', 'BOOSTER SEP', 'TOWER JETT', 'MECO', 'STAGE SEP', 'SES-1', 'SECO'];
  const NEXT_LABEL = { 'BOOSTER SEP': 'BOOSTER SEPARATION', 'TOWER JETT': 'TOWER JETTISON', MECO: 'MAIN ENGINE CUTOFF', 'STAGE SEP': 'STAGING', 'SES-1': 'STAGE 2 IGNITION', SECO: 'ORBIT INSERTION' };

  const RULE_NAME = { ltg: 'lightning', cu: 'cumulus', pcp: 'precipitation', sfc: 'surface wind', upr: 'upper wind', ceil: 'ceiling' };
  const RULE_GO = {
    ltg: 'Thirty minutes since the last strike inside ten miles. Lightning rule is clear.',
    cu: 'The cell is outside five miles. Cumulus rule is clear.',
    pcp: 'Rain has stopped at the pad.',
    sfc: 'Surface winds are back inside limits.',
    upr: 'Balloon data is in. Upper level loads are inside limits.',
    ceil: 'Ceiling and visibility are go.',
  };
  const RULE_NO = {
    ltg: 'Strike inside ten miles. Lightning rule is no go and the thirty minute clock restarts.',
    cu: 'A cell is building inside five miles. Cumulus rule is no go.',
    pcp: 'Rain at the pad. Precipitation rule is no go.',
    sfc: 'Gusts are over thirty knots. Surface wind is no go.',
    upr: 'Upper level winds are building. The load forecast is over limits.',
    ceil: 'The ceiling is coming down. No go.',
  };

  function start(saved) {
    saved = saved || {};
    ui.init();
    if (!THREE || !J.Env || !J.Post || !J.FX) { ui.fatal('The 3D library did not load, so the tape cannot play. Check the connection and reload.'); return; }
    const stage = $('stage');
    const canvas = $('view');
    let renderer = null;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }); } catch (e) { renderer = null; }
    if (!renderer || !renderer.capabilities.isWebGL2) { ui.fatal('This tape needs WebGL 2, which this browser or device does not offer.'); return; }
    renderer.physicallyCorrectLights = true;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(1);

    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const S = {
      mode: 'boot', seed: saved.seed || SEEDS[Math.floor(Math.random() * SEEDS.length)],
      tapeT: 0, counter: 0, wall: 0, T: -60, holding: true, committed: false, ff: false, warp: 1, pace: true, evWall: -99,
      who: saved.who || 'plt', tape: saved.tape === 2 ? 2 : 1, view: 'cam',
      cam: 0, camAuto: true, camSnap: true, camDist: 1500, fov: 21,
      quality: 'auto', tier: coarse ? 'low' : 'medium', gov: 1, resize: true,
      glitch: 0, fade: 0, shade: 1, ignAge: null, deluge: false,
      arms: { core: false, upper: false, crew: false },
      muted: false, paused: false, lost: false,
      reduce: !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
      endAt: null, endKind: null, launch: null, triggered: false, wasGreen: false, lcc: null, lccSaid: {}, marks: {}, winSaid: {},
      uiA: 0, uiB: 0, uiC: 10, frame: 0, shHalf: 0,
    };
    const P = { core: 0, srb: 0, s2: 0, I: 0 };
    let wx = null, flight = null;
    let env, post, fx, rocket, pad, scene, sun, plumeLight, flashLight, flashAmb, camera, sound, floods;
    let corePl, srbPl, s2Pl, glow, parts;
    let board = null, ship = null, intScene = null, seatFigs = null, tape2 = null;
    let ME = J.crewById(S.who);
    const OT = () => J.crewById(ME.id === 'cdr' ? 'plt' : 'cdr').tag; // the crew voice that is not you
    const eye = { yaw: 0, pitch: 0 };
    const SEAT0 = { eye: new THREE.Vector3(0.45, 64.4, 0.3), fwd: new THREE.Vector3(0, 1, 0), up: new THREE.Vector3(0, 0, 1) };
    const FF = 90;
    const bodies = [];
    const queue = [];
    const em = { vent: 0, deluge: 0, trench: 0, wash: 0, les: 0, last: null, side: 1 };
    const gov = { acc: 0, n: 0, last: 0 };

    const V3 = THREE.Vector3;
    const UP = new V3(0, 1, 0);
    const O = new V3(0, J.PAD_H, 0); // floating origin: the rocket's base, in sim space
    const axis = new V3(0, 1, 0);
    const camSim = new V3(-916, 2.6, 1287);
    const aim = new V3(0, 0, -1);
    const look = { yaw: 0, pitch: 0, idle: 10 };
    const zoom = [1, 1, 1, 1, 1];
    const t1 = new V3(), t2 = new V3(), t3 = new V3(), t4 = new V3();
    const sunView = new V3(), sunColP = new V3(), ambP = new V3(), SKYAMB = new V3(0.5, 0.62, 0.85);
    const CAMS = [
      { name: 'CAM 1 · FIELD TRACKER', pos: new V3(-916, 2.6, 1287) },
      { name: 'CAM 2 · PAD PERIMETER', pos: new V3(215, 1.6, -20) },
      { name: 'CAM 3 · UMBILICAL TOWER', pos: new V3(-9.5, 86, 7.5) },
      { name: 'CAM 4 · ROCKETCAM' },
      { name: 'CAM 5 · PAD APRON', pos: new V3(-64, 1.5, 46) },
    ];

    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); S.lost = true; ui.fatal('The graphics context was lost. Reload to play the tape again.'); });

    const inside = () => S.view === 'eyes' && board && board.meAboard;      // looking out from your own seat
    const onboard = () => inside() || (S.view !== 'eyes' && S.cam === 3);    // picture and sound come from on the vehicle

    // ------------------------------------------------------------ comms
    function say(who, text, dur, you) { ui.say(who, text, dur || 5.5, you); if (sound) sound.comm(); }
    function later(delay, who, text, you) { queue.push({ t: S.wall + delay, who, text, you }); queue.sort((a, b) => a.t - b.t); }

    // ------------------------------------------------------------ build
    function build() {
      post = new J.Post(renderer);
      env = new J.Env(renderer, post.type);
      scene = new THREE.Scene();
      rocket = J.buildRocket(renderer.capabilities.getMaxAnisotropy());
      pad = J.buildPad();
      scene.add(rocket.root, pad.root);
      sun = new THREE.DirectionalLight(0xffffff, 12);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.32;
      sun.shadow.camera.near = 40; sun.shadow.camera.far = 1500;
      scene.add(sun, sun.target);
      plumeLight = new THREE.PointLight(0xffb070, 0, 0, 2);
      scene.add(plumeLight);
      // two of the pad floodlight towers light the south face, which the cameras see
      floods = [[-105, 34.5, 62], [96, 34.5, 40]].map((p) => { const l = new THREE.PointLight(0xfff0dc, 0, 0, 2); l.position.set(p[0], p[1], p[2]); pad.root.add(l); return l; });
      flashLight = new THREE.DirectionalLight(0xc4d2ff, 0);
      flashAmb = new THREE.AmbientLight(0xc4d2ff, 0);
      scene.add(flashLight, flashAmb);
      camera = new THREE.PerspectiveCamera(21, 16 / 9, 5, 900000);
      sound = new J.Sound();

      fx = new J.FX(env, { particles: 5200, rain: 7000 });
      corePl = rocket.anchors.core.map((p) => fx.addPlume(fx.rocketFrame, p, PLUME.core));
      srbPl = rocket.anchors.srb.map((p) => fx.addPlume(fx.rocketFrame, p, PLUME.srb));
      s2Pl = fx.addPlume(fx.rocketFrame, rocket.anchors.s2, PLUME.s2);
      glow = fx.addGlow(fx.rocketFrame, new V3(0, -9, 0));
      board = new J.Boarding(pad.root);
      // the cabin: drawn as its own layer, lit only by its own lamps
      if (J.buildShip) {
        ship = J.buildShip({ aniso: renderer.capabilities.getMaxAnisotropy() });
        ship.int.matrixAutoUpdate = false;
        intScene = new THREE.Scene();
        intScene.add(ship.int);
        seatFigs = {};
        for (const def of J.CREW) { const fig = J.buildFigure(def); const st = ship.seats[def.id]; fig.seat(ship.int, st.pos, st.fwd, st.up); fig.g.traverse((o) => { o.castShadow = false; o.receiveShadow = false; }); seatFigs[def.id] = fig; }
      }
      parts = [rocket.core, ...rocket.srbs, rocket.upper, rocket.les].map((o) => ({ o, parent: o.parent, p: o.position.clone(), q: o.quaternion.clone() }));
    }

    function restoreParts() {
      for (const s of parts) { s.parent.add(s.o); s.o.position.copy(s.p); s.o.quaternion.copy(s.q); s.o.scale.set(1, 1, 1); s.o.visible = true; }
      bodies.length = 0;
    }

    /* Cut a piece of the stack loose. dv: velocity change (m/s, world), w: tumble (rad/s, world). */
    function detach(o, dv, w) {
      const f = flight;
      o.updateMatrixWorld(true);
      scene.attach(o);
      bodies.push({ o, pos: o.position.clone().add(O), vel: new V3(f.vx, f.vy, f.vz).add(dv), w, age: 0 });
    }

    function stepBodies(dt) {
      for (const b of bodies) {
        if (!b.o.visible) continue;
        b.age += dt;
        const h = Math.max(0, b.pos.y), r = J.R + h;
        const rho = 1.225 * Math.exp(-h / 7600);
        const w = wx.windAt(h, undefined, true);
        t1.set(b.vel.x - w.x, b.vel.y, b.vel.z - w.z);
        const k = Math.min(0.5 * rho * 0.0016 * t1.length() * dt, 0.5);
        b.vel.addScaledVector(t1, -k);
        b.vel.x += (-(b.vel.x * b.vel.y) / r) * dt;
        b.vel.y += (-J.MU / (r * r) + (b.vel.x * b.vel.x) / r) * dt;
        b.pos.x += ((b.vel.x * J.R) / r) * dt; b.pos.y += b.vel.y * dt; b.pos.z += b.vel.z * dt;
        if (b.pos.y < 2) { b.pos.y = 2; b.vel.set(0, 0, 0); b.w.set(0, 0, 0); }
        const wl = b.w.length();
        if (wl > 1e-5) b.o.rotateOnWorldAxis(t1.copy(b.w).multiplyScalar(1 / wl), wl * dt);
        b.o.position.copy(b.pos).sub(O);
        if (b.o.position.lengthSq() > 9e10) b.o.visible = false;
      }
    }

    // ------------------------------------------------------------ size and quality
    function applySize() {
      S.resize = false;
      const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
      const tier = TIERS[S.tier];
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const k = Math.min(1, Math.sqrt(tier.pix / (w * h * dpr * dpr))) * dpr * S.gov;
      const rw = Math.max(160, Math.round(w * k)), rh = Math.max(120, Math.round(h * k));
      renderer.setSize(rw, rh, false);
      post.setSize(rw, rh);
      camera.aspect = w / h;
      env.setQuality(tier.env);
      if (tape2) tape2.setQuality(tier.env);
    }
    function governor(raw) {
      if (S.quality !== 'auto' || S.paused) return;
      gov.acc += raw; gov.n++;
      if (gov.n < 45) return;
      const avg = gov.acc / gov.n;
      gov.acc = 0; gov.n = 0;
      if (S.wall - gov.last < 2.5) return;
      if (avg > 0.037) {
        if (S.gov > 0.62) S.gov = Math.max(0.6, S.gov * 0.84);
        else if (S.tier !== 'low') { S.tier = ORDER[ORDER.indexOf(S.tier) - 1]; S.gov = 0.85; }
        else if (S.gov > 0.42) S.gov = Math.max(0.4, S.gov * 0.85);
        else return;
      } else if (avg < 0.0185 && S.gov < 1) S.gov = Math.min(1, S.gov * 1.1);
      else return;
      gov.last = S.wall;
      S.resize = true;
    }

    // ------------------------------------------------------------ tape control
    function newWorld(resumeT) {
      wx = new J.Weather(S.seed);
      flight = new J.Flight(wx);
      if (resumeT) while (wx.t < resumeT - 1e-6) wx.step(Math.min(5, resumeT - wx.t));
      S.tapeT = wx.t; S.counter = wx.t;
      S.T = -60; S.holding = true; S.committed = false; S.ff = false; S.warp = 1; S.evWall = -99; S.greenFor = 0;
      S.ignAge = null; S.deluge = false; S.endAt = null; S.endKind = null; S.launch = null; S.triggered = false;
      S.wasGreen = wx.go; S.lcc = null; S.lccSaid = {}; S.marks = {}; S.winSaid = {};
      S.arms.core = S.arms.upper = S.arms.crew = false;
      S.uiC = 10;
      restoreParts();
      fx.clearParticles();
      em.vent = em.deluge = em.trench = em.wash = em.les = 0; em.last = null;
      queue.length = 0;
      env.wet = wx.now.precip > 0.03 || wx.t < 600 ? 0.9 : 0.25;
      P.core = P.srb = P.s2 = P.I = 0;
      look.yaw = look.pitch = 0;
      zoom.fill(1);
      eye.yaw = eye.pitch = 0;
      ME = J.crewById(S.who);
      board.reset(S.who);
      if (ship) { for (const def of J.CREW) { const st = ship.seats[def.id]; seatFigs[def.id].seat(ship.int, st.pos, st.fwd, st.up); } ship.lights.setAlarm(false); ship.lights.setLevel(1); }
      $('osd-date').textContent = 'AUG. 5 2011';
      setCam(0, true);
      ui.clearCaptions();
      ui.ffBtn(false);
    }

    function startTape(resumeT) {
      S.tape = 1;
      newWorld(resumeT);
      S.fade = 0; S.glitch = 1;
      if (resumeT) { board.skip(); S.view = 'eyes'; enterCount(true); return; }
      S.mode = 'board';
      ui.setMode('board');
      S.view = 'eyes';
      eye.yaw = board.facing(); eye.pitch = 0;
      syncView();
      later(1.2, 'LAUNCH CONTROL', 'Crew is at the pad. The countdown is stopped at T minus sixty for weather.');
      later(6.5, OT(), ME.id === 'cdr' ? 'Right behind you, Commander. Lift is at the foot of the tower.' : 'Let’s go, ' + ME.short + '. Lift is at the foot of the tower.');
    }

    /* The player is through the hatch: the wait for weather begins. */
    function enterCount(quiet) {
      S.mode = 'count';
      ui.setMode('count');
      eye.yaw = eye.pitch = 0;
      S.camSnap = true;
      syncView();
      if (quiet) return;
      queue.length = 0;
      S.glitch = Math.max(S.glitch, 0.6);
      const kt = Math.round(wx.speed * J.KT);
      say(ME.tag, 'Hatch is closed. Strapped in.', 4.5, true);
      later(5, 'LAUNCH CONTROL', 'Odyssey, Launch Control. The countdown is stopped at T minus sixty for weather.');
      later(11.5, 'WEATHER', 'The cell is over the pad and moving out to sea at ' + kt + ' knots. Lightning inside ten miles. Range is red.');
      later(18.5, 'LAUNCH CONTROL', ME.short + ', you have the count. Start it once the board is green. The window closes at ' + J.clock(J.WINDOW).hm + '.');
    }

    /* Walking out, riding the lift and crossing the arm. */
    function boardStep(dt) {
      const walking = S.mode === 'board';
      const manual = walking && S.view === 'eyes';
      const mv = ui.move();
      if (manual) eye.yaw += mv.turn * 1.9 * dt;
      board.update(dt, { fwd: mv.y, right: mv.x, yaw: eye.yaw, manual });
      board.showMe(S.view !== 'eyes');
      if (!walking) return;
      if (board.event === 'lift') { sound.click(); say(OT(), 'Lift is moving. Sixty-eight metres up.', 4.5); }
      else if (board.event === 'top') { if (S.view === 'eyes') eye.yaw = board.facing(); say('LAUNCH CONTROL', 'Crew access level. Across the arm to the hatch.', 4.5); }
      if (board.meAboard) enterCount(false);
    }

    function setView(v) {
      if (S.view !== v) {
        S.view = v; S.camSnap = true;
        look.yaw = look.pitch = 0;
        if (v === 'eyes' && !board.meAboard) { eye.yaw = board.facing(); eye.pitch = 0; }
        if (S.mode !== 'boot' && S.mode !== 'title') { S.glitch = Math.max(S.glitch, 0.45); if (sound) sound.click(); }
      }
      syncView();
    }
    function syncView() {
      const eyes = S.view === 'eyes';
      ui.setEyes(eyes);
      ui.cams(S.camAuto, S.cam, eyes);
      ui.who(ME.code + ' · ' + ME.name);
      ui.showStick((S.mode === 'board' && eyes) || S.mode === 'ascent');
      if (!eyes || S.mode !== 'board') ui.way(false);
    }

    function setCam(i, auto) {
      S.camAuto = auto;
      if (i !== S.cam) {
        S.cam = i; S.camSnap = true;
        look.yaw = look.pitch = 0;
        if (S.mode !== 'boot' && S.view !== 'eyes') { S.glitch = Math.max(S.glitch, 0.45); if (sound) sound.click(); }
      }
      ui.cams(S.camAuto, S.cam, S.view === 'eyes');
    }

    function director() {
      if (!S.camAuto) return;
      const f = flight;
      let c = 0;
      if (S.mode === 'board') { const me = board.me; c = me.stage === 'ground' && Math.hypot(me.x + 16.5, me.z) > 9 ? 4 : 2; }
      else if (f.phase === 'pre') c = S.committed ? 1 : 0;
      else if (f.phase === 'fail' && f.fail === 'breakup') c = 0;
      else {
        const t = f.t;
        c = t < 7 ? 1 : t < 28 ? 0 : t < 50 ? 3 : t < 70 ? 0 : t < 92 ? 3 : t < 140 ? 0 : 3;
      }
      if (c !== S.cam) setCam(c, true);
    }

    function toggleCount() {
      if (S.mode !== 'count' || flight.phase !== 'pre') return;
      sound.start();
      if (S.holding) {
        S.holding = false; S.ff = false; ui.ffBtn(false);
        if (!board.allAboard) board.skip();
        S.arms.crew = true;
        S.marks = {};
        if (wx.go) say('LAUNCH CONTROL', 'Countdown started. T minus sixty and counting.');
        else say('LAUNCH CONTROL', 'Odyssey, the range is red. You are launching against the rules.');
      } else if (!S.committed) {
        S.holding = true; S.T = -60; S.arms.crew = false; S.deluge = false;
        say('LAUNCH CONTROL', 'Countdown stopped. Back to T minus sixty.');
      }
    }
    function toggleFF() {
      if (S.mode !== 'count' || !S.holding) return;
      sound.start();
      S.ff = !S.ff;
      ui.ffBtn(S.ff);
      sound.click();
      S.glitch = Math.max(S.glitch, 0.3);
    }
    function togglePace() {
      S.pace = !S.pace;
      ui.paceBtn(S.pace);
      sound.click();
    }
    /* Tape cuts: the recovered tape skips the quiet stretches of the climb. The
       picture runs at true speed around every event and whenever the crew has work to do. */
    function paceRate() {
      const f = flight, V = J.Vehicle;
      if (!S.pace || f.upset || f.load > 0.45 || f.t < 16 || S.wall - S.evWall < 4.5) return 1;
      if (f.phase === 'boost') return f.maxQPassed && f.srbProp / V.srb.prop > 0.07 ? 3 : 1;
      if (f.phase === 'core') return f.coreProp / V.core.prop > 0.045 ? 6 : 1;
      if (f.phase === 's2') return f.closed && f.tgo < 14 ? 1 : 16;
      return 1;
    }

    // ------------------------------------------------------------ countdown
    function countdown(dt) {
      if (S.holding) {
        if (S.tapeT > J.WINDOW) { S.ff = false; ui.ffBtn(false); endTape('scrub'); }
        return;
      }
      const prev = S.T;
      S.T += dt;
      const cross = (m, key) => {
        key = key === undefined ? m : key;
        if (prev >= m || S.T < m || S.marks[key]) return false;
        S.marks[key] = true;
        return true;
      };
      if (cross(-52)) say(OT(), 'Crew access arm is clear. Visors down.');
      if (cross(-38)) say('LAUNCH CONTROL', 'Vehicle is on internal power.');
      if (cross(-22)) say(ME.tag, 'Guidance is released. Stick is live.', 4.5, true);
      if (cross(-16)) { S.deluge = true; say('LAUNCH CONTROL', 'Sound suppression water is flowing.'); }
      if (cross(-10)) {
        S.committed = true;
        S.mode = 'ascent'; ui.setMode('ascent'); syncView(); ui.paceBtn(S.pace);
        say('LAUNCH CONTROL', 'T minus ten. Go for main engine start.');
      }
      for (let k = 9; k >= 1; k--) if (cross(-k, 'tone' + k)) sound.tone(k <= 3 ? 990 : 660, 0.07, 0.05);
      if (cross(-3)) { S.ignAge = 0; say('LAUNCH CONTROL', 'Main engine start.', 3); }
      if (cross(-0.6)) { S.arms.core = true; S.arms.upper = true; }
      if (S.T >= 0) {
        S.T = 0;
        S.launch = { clock: J.clock(S.tapeT).hms, bad: wx.lcc.filter((l) => !l.go).map((l) => RULE_NAME[l.id]) };
        flight.liftoff();
        sound.tone(1320, 0.25, 0.05);
        say('LAUNCH CONTROL', 'Booster ignition, and liftoff of Odyssey 9.');
      }
    }

    // ------------------------------------------------------------ ascent
    function fly(dtTape) {
      const f = flight;
      const inp = { sx: ui.stick.x, sy: ui.stick.y };
      let left = dtTape;
      while (left > 1e-7 && f.phase !== 'orbit' && f.phase !== 'fail') {
        const d = Math.min(1 / 120, left);
        f.step(d, inp);
        left -= d;
        for (const e of f.fresh) onEvent(e);
      }
      if (f.phase === 'orbit') f.x += ((f.vx * J.R) / (J.R + f.y)) * dtTape;
      else if (f.phase === 'fail') {
        if (!S.endAt) { S.endKind = f.fail; S.endAt = S.wall + (f.fail === 'impact' ? 2.5 : 7); if (f.fail === 'underspeed') later(1.5, 'FLIGHT', 'Odyssey, you are short of orbital speed. Stand by for abort.'); }
        const r = J.R + Math.max(0, f.y);
        f.vy += (-J.MU / (r * r) + (f.vx * f.vx) / r) * dtTape;
        f.x += f.vx * dtTape; f.y = Math.max(0, f.y + f.vy * dtTape); f.z += f.vz * dtTape;
        if (f.y <= 0) { f.vx = f.vy = f.vz = 0; }
      }

      // A rocket trailing an ionised plume through a charged cloud makes its own lightning.
      if (!S.triggered && (f.phase === 'boost' || f.phase === 'core') && f.y > 1200 && f.y < 10000) {
        const chance = 0.18 * J.sat((wx.now.eField - 0.9) / 2.5) * dtTape;
        if (Math.random() < chance) { S.triggered = true; triggerStrike(); }
      }
    }

    function triggerStrike() {
      const f = flight;
      while (fx.flashQ.length > 1) { const e = fx.flashQ.shift(); if (e.line) { fx.simGroup.remove(e.line); e.line.geometry.dispose(); e.line.material.dispose(); } }
      fx.strike({ x: f.x, z: f.z, cg: true, d: Math.hypot(f.x, f.z) }, O.y + 900, { x: O.x + axis.x * 40, y: O.y + axis.y * 40, z: O.z + axis.z * 40, gx: rnd(-60, 60), gz: rnd(-60, 60) });
      f.fresh.length = 0;
      f.strike();
      for (const e of f.fresh) onEvent(e);
      f.fresh.length = 0;
      S.glitch = 1;
      sound.glitch();
      sound.thunder(S.camDist, true, onboard() ? 0 : Math.min(S.camDist / 343, 30));
    }

    function onEvent(e) {
      const f = flight;
      S.evWall = S.wall;
      switch (e.name) {
        case 'TOWER CLEAR': say('FLIGHT', 'Tower clear. Odyssey, Flight has you.'); later(3, ME.tag, 'Roll and pitch program.', true); break;
        case 'MACH 1': say('FLIGHT', 'Mach one.', 3.5); break;
        case 'MAX Q': say('FLIGHT', 'Max Q. Peak load ' + Math.round(f.loadMax * 100) + ' percent of limit.'); break;
        case 'BOOSTER SEP': sepBoosters(); say(OT(), 'Booster separation.', 4); break;
        case 'TOWER JETT': jettTower(); say(OT(), 'Tower jettison.', 4); break;
        case 'MECO': say('FLIGHT', 'MECO.', 3.5); break;
        case 'STAGE SEP': sepCore(); say(OT(), 'Staging.', 3.5); break;
        case 'SES-1': say(OT(), 'Second stage ignition. Good light.'); break;
        case 'SECO': say('FLIGHT', 'SECO.', 3.5); break;
        case 'ORBIT':
          later(3, 'FLIGHT', 'Odyssey, Flight. You are in a ' + Math.round(f.orbit.perigee / 1000) + ' by ' + Math.round(f.orbit.apogee / 1000) + ' kilometre orbit. Nominal insertion.');
          later(9.5, 'LAUNCH CONTROL', 'She’s all yours, Odyssey. Don’t lose the keys.');
          S.endKind = 'orbit'; S.endAt = S.wall + 16;
          break;
        case 'LIGHTNING STRIKE':
          say(OT(), 'What was that? We just lost the platform.', 4);
          later(2.2, 'FLIGHT', 'Odyssey, Flight. Try SCE to AUX.');
          sound.alarm();
          break;
        case 'SCE TO AUX':
          say(ME.tag, 'SCE to AUX.', 4, true);
          later(2, 'FLIGHT', 'We have your data back, Odyssey. Keep her inside the ring.');
          break;
        case 'BREAKUP':
          breakup();
          later(1.6, 'FLIGHT', 'Odyssey, Flight. Comm check.');
          later(4.6, 'FLIGHT', 'Odyssey, Flight. Comm check.');
          break;
      }
    }

    function sepBoosters() {
      const q = rocket.root.quaternion;
      for (const g of rocket.srbs) {
        const a = g.userData.ang;
        const out = new V3(Math.sin(a), 0, Math.cos(a)).applyQuaternion(q);
        const tan = new V3(Math.cos(a), 0, -Math.sin(a)).applyQuaternion(q);
        detach(g, out.clone().multiplyScalar(7.5).addScaledVector(axis, -3), tan.multiplyScalar(0.22 + Math.random() * 0.1));
        // separation motors
        for (let k = 0; k < 5; k++) fx.emit({ x: O.x + axis.x * 22 + out.x * 4, y: O.y + axis.y * 22 + out.y * 4, z: O.z + axis.z * 22 + out.z * 4, vx: flight.vx + out.x * rnd(10, 30), vy: flight.vy + out.y * rnd(10, 30), vz: flight.vz + out.z * rnd(10, 30), life: rnd(1.5, 3), s0: 2, s1: rnd(14, 26), col: [0.9, 0.86, 0.8, 0.5], drag: 0.02, rise: 0, grow: 2 });
      }
    }
    function sepCore() {
      detach(rocket.core, axis.clone().multiplyScalar(-2.4), new V3(rnd(-0.03, 0.03), 0, rnd(-0.03, 0.03)));
      if (S.camAuto || S.cam === 3) S.camSnap = true;
    }
    function jettTower() {
      const side = new V3(-1, 0, 0.3).applyQuaternion(rocket.root.quaternion).normalize();
      detach(rocket.les, axis.clone().multiplyScalar(55).addScaledVector(side, 20), side.clone().cross(axis).multiplyScalar(0.9));
      em.les = 1.2;
    }
    function breakup() {
      const f = flight;
      const c = t1.copy(axis).multiplyScalar(30).add(O).clone();
      for (let i = 0; i < 90; i++) {
        const fire = i < 55;
        fx.emit({
          x: c.x + rnd(-10, 10) + axis.x * rnd(-28, 28), y: c.y + rnd(-10, 10) + axis.y * rnd(-28, 28), z: c.z + rnd(-10, 10) + axis.z * rnd(-28, 28),
          vx: f.vx * 0.9 + rnd(-70, 70), vy: f.vy * 0.9 + rnd(-70, 70), vz: f.vz * 0.9 + rnd(-70, 70),
          life: fire ? rnd(4, 8) : rnd(18, 30), s0: fire ? 9 : 14, s1: fire ? rnd(55, 100) : rnd(90, 160),
          col: fire ? [1, 1, 1, 0.95] : [0.8, 0.77, 0.72, 0.8], kind: fire ? 1 : 0, drag: fire ? 0.9 : 0.6, rise: 3, grow: 3,
        });
      }
      const kick = () => new V3(rnd(-28, 28), rnd(-28, 28), rnd(-28, 28));
      const spin = () => new V3(rnd(-1.4, 1.4), rnd(-1.4, 1.4), rnd(-1.4, 1.4));
      if (f.coreAttached && rocket.core.parent === rocket.root) detach(rocket.core, kick(), spin());
      for (const g of rocket.srbs) if (g.parent === rocket.root) detach(g, kick().multiplyScalar(1.5), spin());
      // the escape tower pulls the capsule clear
      const side = new V3(-0.5, 0, 0.5).applyQuaternion(rocket.root.quaternion);
      detach(rocket.upper, axis.clone().multiplyScalar(f.lesAttached ? 150 : 25).addScaledVector(side, 45), spin().multiplyScalar(0.12));
      if (f.lesAttached) em.les = 2.2;
      S.glitch = 1;
      sound.glitch();
      sound.thunder(Math.max(300, S.camDist), true, onboard() ? 0 : Math.min(S.camDist / 343, 30));
    }

    // ------------------------------------------------------------ end of tape
    function endTape(kind) {
      const f = flight, L = S.launch || { clock: '--', bad: [] };
      S.mode = 'end'; S.endAt = null; S.warp = 1; S.ff = false;
      const mmss = (t) => 'T+' + pad2(Math.floor(t / 60)) + ':' + pad2(Math.floor(t) % 60);
      const rules = L.bad.length ? 'Violated: ' + L.bad.join(', ') : 'All green';
      const base = [['Liftoff', L.clock], ['Commit criteria', rules], ['Peak wind load', Math.round(f.loadMax * 100) + '% of limit']];
      const off = 'This is not how the recovered tape ends.';
      let e;
      if (kind === 'orbit') {
        e = {
          title: 'In orbit', sub: 'Tape 1 of 5 · Ends ' + mmss(f.events[f.events.length - 1].t),
          stats: base.concat([['Orbit', Math.round(f.orbit.perigee / 1000) + ' × ' + Math.round(f.orbit.apogee / 1000) + ' km'], ['Stage 2 reserve', Math.round(f.orbit.propLeft) + ' kg']]),
          text: 'Odyssey 9 reached its parking orbit ' + Math.round(f.t / 60) + ' minutes after liftoff with its crew aboard. The burn for Jupiter is on the next tape.',
          stamp: 'Do not duplicate', button: 'Rewind the tape', next: 'Tape 2 of 5, the cruise, is ready to play.', nextTape: !!J.makeTape2,
        };
      } else if (kind === 'scrub') {
        e = {
          title: 'Scrub', sub: 'Tape 1 of 5 · Window closed ' + J.clock(J.WINDOW).hm,
          stats: [['Liftoff', 'None'], ['Countdown', 'Stopped at T-60'], ['Range at close', wx.go ? 'Green' : 'Red']],
          text: 'The launch window closed with the countdown still stopped, and Odyssey 9 stayed on the pad. ' + off,
          stamp: 'Discrepancy', button: 'Rewind the tape', next: 'Fast-forward through the storm, then start the countdown once while the board is green.',
        };
      } else if (kind === 'breakup') {
        const ev = f.events.find((x) => x.name === 'BREAKUP') || { t: f.t, alt: f.y };
        e = {
          title: 'Vehicle lost', sub: 'Tape 1 of 5 · Signal lost ' + mmss(ev.t),
          stats: base.concat([['Altitude', (ev.alt / 1000).toFixed(1) + ' km']]),
          text: 'Odyssey 9 broke up when the wind load passed the structural limit. ' + (f.lesAttached ? 'The escape tower pulled the capsule clear and the crew was recovered at sea. ' : '') + off,
          stamp: 'Discrepancy', button: 'Rewind the tape', next: 'Launch on a green board, and steer the dot back toward the centre of the ring through max Q.',
        };
      } else {
        const short = Math.max(0, Math.round(Math.sqrt(J.MU / (J.R + Math.max(0, f.y))) - Math.hypot(f.vx, f.vy)));
        e = {
          title: kind === 'impact' ? 'Vehicle lost' : 'No orbit', sub: 'Tape 1 of 5 · ' + mmss(f.t),
          stats: base.concat([['Short of orbit by', short + ' m/s']]),
          text: (kind === 'impact' ? 'Odyssey 9 came back down. ' : 'The second stage ran dry short of orbital speed and the capsule came down in the ocean. ') + 'Every degree of steering held against the wind costs performance. ' + off,
          stamp: 'Discrepancy', button: 'Rewind the tape', next: 'Steer only while the load is high, then let go.',
        };
      }
      ui.end(e);
      sound.click();
    }

    // ------------------------------------------------------------ weather calls
    function weatherCalls() {
      const now = {};
      for (const l of wx.lcc) now[l.id] = l.go;
      if (S.lcc && !flight.t && flight.phase === 'pre') {
        for (const l of wx.lcc) {
          if (S.lcc[l.id] === l.go) continue;
          if (S.lccSaid[l.id] !== undefined && S.tapeT - S.lccSaid[l.id] < 120) continue;
          S.lccSaid[l.id] = S.tapeT;
          say('WEATHER', (l.go ? RULE_GO : RULE_NO)[l.id]);
        }
        if (wx.go && !S.wasGreen) say('LAUNCH CONTROL', S.holding ? 'Board is green. Odyssey, start the countdown when ready.' : 'Board is green.');
        else if (!wx.go && S.wasGreen) say('LAUNCH CONTROL', S.holding ? 'Range is red. We keep waiting.' : 'Range is red. Recommend you stop the countdown.');
        const left = (J.WINDOW - S.tapeT) / 60;
        for (const m of [30, 10, 3]) if (left <= m && left > m - 1 && !S.winSaid[m]) { S.winSaid[m] = true; say('LAUNCH CONTROL', m + ' minutes left in the window.'); }
      }
      S.wasGreen = wx.go;
      S.lcc = now;
    }

    function forecastText() {
      const fc = wx.forecast();
      const L = {};
      for (const l of wx.lcc) L[l.id] = l.go;
      const out = [];
      if (!L.ltg) out.push(fc.ltgClear > wx.t ? 'Lightning rule clears about ' + J.clock(fc.ltgClear).hm : 'Lightning inside 10 nmi');
      if (!L.upr) out.push(fc.upperClear !== null && fc.upperClear > wx.t ? 'Upper winds ease about ' + J.clock(fc.upperClear).hm : 'Upper winds over limits');
      if (L.ltg && fc.nextLtg !== null) out.push('Next cell inside 10 nmi about ' + J.clock(fc.nextLtg).hm);
      if (!out.length) out.push(wx.go ? 'No change expected' : 'Watching the cell');
      return 'WX OFFICER · ' + out.join(' · ');
    }

    function handleStrikes(list) {
      for (const s of list) {
        const d = Math.hypot(s.x - camSim.x, s.z - camSim.z);
        if (d > 60000) continue;
        if (S.ff && Math.random() < 0.6) continue;
        fx.strike(s, wx.now.base);
        if (S.ff || S.mode === 'title' && !sound.ok) continue;
        if (d < 30000 && !onboard()) sound.thunder(d, s.cg, Math.min(d / 343, 45));
        if (s.cg && d < 4000) S.glitch = Math.max(S.glitch, 0.4 * (1 - d / 4000));
      }
    }

    function precipAt(x, z) {
      let p = 0;
      for (const c of wx.cellsNow) p = Math.max(p, c.I * J.smooth(c.r * 0.98, c.r * 0.3, Math.hypot(x - c.x, z - c.z)));
      return p;
    }

    // ------------------------------------------------------------ smoke, steam and vapour
    function emitters(dt) {
      const f = flight, w = wx.now.wind;
      const onPad = f.phase === 'pre' || (f.y < 40 && f.phase === 'boost');
      // boil-off drifting from the oxygen vents
      if (onPad && f.phase === 'pre') {
        em.vent += dt * 8;
        while (em.vent >= 1) {
          em.vent -= 1;
          for (const v of rocket.anchors.vents) {
            const out = t1.set(v.x, 0, v.z).normalize();
            fx.emit({ x: O.x + v.x, y: O.y + v.y, z: O.z + v.z, vx: out.x * 2 + w.x * 0.4, vy: -0.4, vz: out.z * 2 + w.z * 0.4, life: rnd(3, 5.5), s0: 0.3, s1: rnd(1.8, 3.2), col: [0.95, 0.97, 1, 0.28], drag: 0.9, rise: -0.6, grow: 1.5 });
          }
        }
      }
      // sound suppression water flashing to steam
      if (S.deluge && f.y < 250) {
        em.deluge += dt * 16;
        while (em.deluge >= 1) {
          em.deluge -= 1;
          const a = rnd(0, 6.283), r = rnd(4, 9);
          fx.emit({ x: Math.cos(a) * r, y: rnd(0.5, 5), z: Math.sin(a) * r, vx: Math.cos(a) * rnd(2, 6), vy: rnd(0.5, 2), vz: Math.sin(a) * rnd(2, 6), life: rnd(6, 10), s0: 2.5, s1: rnd(10, 18), col: [0.92, 0.93, 0.95, 0.4], drag: 0.6, rise: 1.2 });
        }
      }
      const power = P.core * 0.55 + P.srb;
      // exhaust driven out of the flame trench, north and south
      if (power > 0.02 && f.y < 70) {
        em.trench += dt * 75 * Math.min(1, power + 0.25) * (1 - f.y / 70);
        const smoky = P.srb > 0.1;
        while (em.trench >= 1) {
          em.trench -= 1;
          em.side = -em.side;
          fx.emit({
            x: rnd(-6, 6), y: rnd(1, 4), z: em.side * rnd(15, 24), vx: rnd(-7, 7), vy: rnd(3, 11), vz: em.side * rnd(40, 78),
            life: rnd(14, 22), s0: 5, s1: rnd(34, 56), col: smoky ? [0.82, 0.78, 0.71, 0.85] : [0.93, 0.93, 0.92, 0.7], drag: 0.45, rise: rnd(2, 4.5), grow: 2.2,
          });
        }
      }
      // the plume washing over the pad as the vehicle climbs away
      if (f.phase === 'boost' && f.y < 240) {
        em.wash += dt * 46 * (1 - f.y / 240);
        while (em.wash >= 1) {
          em.wash -= 1;
          const a = rnd(0, 6.283), r = rnd(8, 20), sp = rnd(20, 42);
          fx.emit({ x: Math.cos(a) * r, y: 1.5, z: Math.sin(a) * r, vx: Math.cos(a) * sp, vy: rnd(1, 6), vz: Math.sin(a) * sp, life: rnd(12, 20), s0: 6, s1: rnd(30, 48), col: [0.8, 0.76, 0.69, 0.85], drag: 0.5, rise: 3, grow: 2.2 });
        }
      }
      // booster smoke, laid down by distance travelled so the column stays continuous
      if (f.srbOn && f.phase === 'boost') {
        const base = t2.copy(axis).multiplyScalar(-34).add(O);
        if (base.y < 3) base.y = 3;
        if (!em.last) em.last = base.clone();
        const seg = base.distanceTo(em.last);
        const spacing = 6 + f.y / 300;
        const n = Math.min(14, Math.floor(seg / spacing));
        for (let k = 1; k <= n; k++) {
          t3.copy(em.last).lerp(base, k / n);
          fx.emit({
            x: t3.x + rnd(-2, 2), y: t3.y + rnd(-2, 2), z: t3.z + rnd(-2, 2),
            vx: f.vx * 0.03 - axis.x * rnd(8, 24) + rnd(-4, 4), vy: f.vy * 0.03 - axis.y * rnd(8, 24) + rnd(-3, 3), vz: f.vz * 0.03 - axis.z * rnd(8, 24) + rnd(-4, 4),
            life: rnd(52, 70), s0: 7 + f.y / 900, s1: (20 + f.y / 330) * rnd(0.85, 1.2), col: [0.86, 0.84, 0.8, 0.9], drag: 0.5, rise: rnd(0.4, 2), grow: 2.5,
          });
        }
        if (n > 0) em.last.copy(base);
      } else em.last = null;
      // escape motor
      if (em.les > 0) {
        em.les -= dt;
        const b = bodies.find((x) => x.o === rocket.les || x.o === rocket.upper);
        if (b) for (let k = 0; k < 3; k++) fx.emit({ x: b.pos.x + rnd(-1, 1), y: b.pos.y + rnd(-1, 1), z: b.pos.z + rnd(-1, 1), vx: b.vel.x - axis.x * 60 + rnd(-8, 8), vy: b.vel.y - axis.y * 60 + rnd(-8, 8), vz: b.vel.z - axis.z * 60 + rnd(-8, 8), life: rnd(2.5, 5), s0: 1.5, s1: rnd(9, 16), col: [0.92, 0.9, 0.86, 0.7], kind: k === 0 ? 1 : 0, drag: 0.3, rise: 0, grow: 2 });
      }
    }

    // ------------------------------------------------------------ engines
    function setPlume(p, power, pr, veil) {
      const c = p.cfg, u = p.u;
      u.uPower.value = power;
      u.uR1.value = c.r0 * (c.wide + 16 * (1 - pr) * (1 - pr));
      // on and near the pad the flame ends at the ground instead of passing through it
      u.uLen.value = Math.min(c.len * (1 + 1.6 * (1 - pr)), axis.y > 0.2 ? Math.max(3, (O.y - 1) / axis.y) : 1e9);
      u.uInt.value = c.int * (0.3 + 0.7 * pr);
      u.uVeil.value = veil;
    }
    function engines(dt) {
      const f = flight, h = Math.max(0, f.y), pr = Math.exp(-h / 7400);
      let core = 0, srb = 0, s2 = 0;
      if (f.phase === 'pre') { if (S.ignAge !== null) core = 0.9 * J.smooth(0, 1.6, S.ignAge) * (0.93 + 0.07 * J.noise1(S.wall * 19, 5)); }
      else if (f.phase === 'boost' || f.phase === 'core') { core = f.coreAttached ? f.coreThr : 0; srb = f.srbOn ? f.srbThr : 0; }
      else if (f.phase === 's2') s2 = f.s2Thr;
      if (S.ignAge !== null) S.ignAge += dt;
      P.core = core; P.srb = srb; P.s2 = s2;
      const T = env.cloudT(camSim.x, camSim.y, camSim.z, O.x, O.y, O.z);
      const veil = 0.05 + 0.95 * T;
      for (const p of corePl) setPlume(p, core, pr, veil);
      for (const p of srbPl) setPlume(p, srb, pr, veil);
      setPlume(s2Pl, s2, pr, veil);
      for (const m of rocket.glows.core) m.color.setRGB(42 * core, 30 * core, 17 * core);
      for (const m of rocket.glows.srb) m.color.setRGB(70 * srb, 58 * srb, 40 * srb);
      for (const m of rocket.glows.s2) m.color.setRGB(4 * s2, 6 * s2, 13 * s2);
      const flick = 0.9 + 0.1 * J.noise1(S.wall * 23, 8);
      P.I = (3.2e5 * (0.3 * core + 0.7 * srb) + 3500 * s2) * flick;
      plumeLight.position.copy(axis).multiplyScalar(-16);
      plumeLight.intensity = P.I;
      plumeLight.color.setRGB(1, srb > 0.05 ? 0.78 : 0.68, srb > 0.05 ? 0.5 : 0.4);
      const eu = env.u;
      eu.uPlumeScene.value.copy(plumeLight.position);
      eu.uPlumeCol.value.set(plumeLight.color.r, plumeLight.color.g, plumeLight.color.b);
      eu.uPlumeGround.value = O.y < 2500 ? (P.I / Math.PI) * J.smooth(2500, 1200, O.y) : 0;
      eu.uPlumeSim.value.set(O.x - axis.x * 20, O.y - axis.y * 20, O.z - axis.z * 20, 14 * (core * 0.35 + srb) * (0.12 + 0.88 * (1 - T)));
      const gI = (core * 1.6 + srb * 4.6) * (0.4 + 0.6 * pr) + s2 * 0.5;
      glow.u.uInt.value = gI * (0.25 + 0.75 * T) * (onboard() ? 0.4 : 1);
      glow.u.uSize.value = J.clamp(S.camDist * 0.0014, 28, 400) * (1 + 1.2 * (1 - pr)) * (srb > 0.05 || core > 0.05 ? 1 : 0.6);
      glow.u.uCol.value.set(1, srb > 0.05 ? 0.74 : s2 > 0 ? 0.8 : 0.6, srb > 0.05 ? 0.46 : s2 > 0 ? 1.4 : 0.32);
      glow.mesh.visible = gI > 0.01;
    }

    // ------------------------------------------------------------ cameras
    function fovFix(fov) {
      const a = camera.aspect;
      if (a >= 1.3) return fov;
      return (2 * Math.atan(Math.tan((fov * DEG) / 2) * Math.min(1.9, 1.3 / a))) / DEG;
    }
    /* Your own eyes: on foot at the pad, then from your couch in the cabin. */
    function eyeCamera(dt, power) {
      const f = flight;
      let near = 0.12, shake = 0;
      if (!board.meAboard) {
        board.eye(camSim);
        camera.up.copy(UP);
        camera.position.copy(camSim).sub(O);
        camera.rotation.set(eye.pitch, eye.yaw, 0, 'YXZ');
        S.camDist = Math.hypot(camSim.x, camSim.z);
        const arr = S.ignAge === null ? 0 : J.smooth(0, 1.2, S.ignAge);
        shake = 0.03 * power * arr;
      } else {
        const st = ship ? ship.seats[S.who] : SEAT0, m = rocket.upper.matrixWorld;
        rocket.upper.updateMatrixWorld(true);
        t2.copy(st.eye).applyMatrix4(m);
        camera.position.copy(t2);
        camSim.copy(t2).add(O);
        camera.up.copy(st.up).transformDirection(m);
        camera.lookAt(t3.copy(st.fwd).transformDirection(m).add(t2));
        camera.rotateY(eye.yaw);
        camera.rotateX(eye.pitch);
        S.camDist = 0; near = 0.05;
        shake = 0.0045 * power + 0.011 * J.sat(f.q / 32000) + 0.0016 * P.s2 + (f.phase === 'fail' ? 0.02 : 0);
      }
      S.fov = 68;
      const fr = S.reduce ? 0.2 : 1, w = S.wall;
      camera.rotateX(J.noise1(w * 13.1, 1) * shake * fr);
      camera.rotateY(J.noise1(w * 11.7, 3) * shake * fr);
      camera.rotateZ(J.noise1(w * 9.3, 5) * shake * fr * 0.6);
      camera.fov = fovFix(S.fov); camera.near = near; camera.far = 900000;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
    }

    /* Marker over the place the character has to walk to. */
    function wayMark() {
      const name = S.mode === 'board' && S.view === 'eyes' ? board.target(t4) : null;
      if (!name) { ui.way(false); return; }
      const d = Math.hypot(t4.x - board.me.x, t4.z - board.me.z);
      t4.sub(O).applyMatrix4(camera.matrixWorldInverse);
      let x, y, edge = false;
      if (t4.z > -0.2) { x = t4.x > 0 ? 0.94 : 0.06; y = 0.5; edge = true; }
      else {
        t4.applyMatrix4(camera.projectionMatrix);
        x = t4.x * 0.5 + 0.5; y = 0.5 - t4.y * 0.5;
        const cx = J.clamp(x, 0.06, 0.94), cy = J.clamp(y, 0.14, 0.78);
        edge = cx !== x || cy !== y; x = cx; y = cy;
      }
      ui.way(true, x, y, name + ' · ' + Math.max(1, Math.round(d)) + ' m', edge);
    }

    function updateCamera(dt) {
      const f = flight, idx = S.cam, flying = f.phase !== 'pre';
      const snap = S.camSnap; S.camSnap = false;
      const power = P.core * 0.5 + P.srb;
      if (S.view === 'eyes') { eyeCamera(dt, power); return; }
      let fov, near, far, shake = 0, slow = 0;
      const mid = t1.copy(axis).multiplyScalar(f.coreAttached ? 36 : 52).add(O);
      if (idx === 3) {
        const up = !f.coreAttached;
        const q = rocket.root.quaternion;
        t2.set(0, up ? 47.2 : 43.6, up ? 2.45 : 2.95).applyQuaternion(q);
        t3.set(0, up ? 30 : -10, up ? 3.3 : 4.6).applyQuaternion(q);
        camera.up.set(0, 0, 1).applyQuaternion(q);
        camera.position.copy(t2);
        camera.lookAt(t3);
        camSim.copy(t2).add(O);
        S.camDist = 0;
        fov = 92; near = 0.4; far = 90000;
        shake = 0.003 * power + 0.008 * J.sat(f.q / 32000) + 0.0012 * P.s2;
      } else {
        const c = CAMS[idx];
        camSim.copy(c.pos);
        let target = mid;
        const crewOut = !flying && !board.allAboard;
        if (idx === 2) { if (crewOut) target = t2.set(-6, 68.6, 1.6); else target = t2.set(0.5, 40, 0); }
        else if (idx === 4 && crewOut) { const me = board.me; target = t2.set(me.x, Math.min(me.y, 30) + 3, me.z); }
        else if (!flying) target = t2.set(0, J.PAD_H + (idx === 0 ? 40 : 33), 0);
        const dist = target.distanceTo(camSim);
        S.camDist = mid.distanceTo(camSim);
        t3.copy(target).sub(camSim).normalize();
        if (snap) aim.copy(t3);
        else aim.lerp(t3, 1 - Math.exp(-(idx === 1 ? 3.2 : 5.5) * dt)).normalize();
        camera.up.copy(UP);
        camera.position.copy(camSim).sub(O);
        camera.lookAt(t3.copy(camera.position).add(aim));
        const arr = S.ignAge === null ? 0 : J.smooth(0, 1.2, S.ignAge - S.camDist / 343);
        if (idx === 0) {
          fov = S.mode === 'title' ? 21 : flying ? J.clamp((2 * Math.atan(110 / dist)) / DEG, 0.8, 24) : 10;
          near = 5; far = 900000;
          shake = 0.006 * power * arr * J.sat(2500 / dist); slow = 0.004;
        } else if (idx === 1) {
          fov = J.clamp((2 * Math.atan(96 / dist)) / DEG, 1.4, 50);
          near = 1; far = 500000;
          shake = 0.022 * power * arr * J.sat(420 / S.camDist); slow = 0.0015;
        } else if (idx === 4) {
          fov = flying ? J.clamp((2 * Math.atan(96 / dist)) / DEG, 1.4, 50) : crewOut ? J.clamp((2 * Math.atan(8 / dist)) / DEG, 9, 40) : 52;
          near = 0.5; far = 500000;
          shake = 0.03 * power * arr * J.sat(300 / S.camDist); slow = 0.002;
        } else {
          fov = 62; near = 0.5; far = 300000;
          shake = 0.045 * power * arr * J.sat(160 / S.camDist);
        }
      }
      fov = J.clamp(fov * zoom[idx], 0.4, 110);
      S.fov = snap ? fov : J.damp(S.fov, fov, 3, dt);
      look.idle += dt;
      if (look.idle > 5) { look.yaw = J.damp(look.yaw, 0, 1.5, dt); look.pitch = J.damp(look.pitch, 0, 1.5, dt); }
      camera.rotateOnWorldAxis(t3.copy(camera.up).normalize(), -look.yaw);
      camera.rotateX(look.pitch);
      const fr = S.fov * DEG * (S.reduce ? 0.2 : 1), w = S.wall;
      camera.rotateX((J.noise1(w * 13.1, 1) * shake + J.noise1(w * 0.63, 2) * slow) * fr);
      camera.rotateY((J.noise1(w * 11.7, 3) * shake + J.noise1(w * 0.51, 4) * slow) * fr);
      camera.rotateZ(J.noise1(w * 9.3, 5) * shake * fr * 0.6);
      camera.fov = fovFix(S.fov); camera.near = near; camera.far = far;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
    }

    // ------------------------------------------------------------ one step of everything
    function update(dt) {
      S.wall += dt;
      S.frame++;
      const f = flight;
      // the tape also skips the quiet middle of the count
      S.warp = S.mode === 'ascent' && f.phase !== 'pre' && f.phase !== 'orbit' && f.phase !== 'fail' ? paceRate()
        : S.pace && S.mode === 'count' && !S.holding && S.T > -50 && S.T < -25 ? 3 : 1;
      const rate = S.ff ? FF : S.warp;
      const dtTape = dt * rate;
      const simDt = S.ff ? dt : dtTape;
      S.tapeT += dtTape; S.counter += dtTape;
      handleStrikes(wx.step(dtTape));
      ui.updateStick(dt);
      while (queue.length && queue[0].t <= S.wall) { const m = queue.shift(); say(m.who, m.text, 5.5, m.you); }
      if (S.mode === 'board' || (f.phase === 'pre' && !board.allAboard)) boardStep(dt);
      if ((S.mode === 'count' || S.mode === 'ascent') && f.phase === 'pre') countdown(dtTape);
      if (f.phase !== 'pre') fly(dtTape);
      if (S.mode === 'count') {
        weatherCalls();
        // fast-forward drops out once the board has stayed green for a while
        S.greenFor = wx.go ? (S.greenFor || 0) + dtTape : 0;
        if (S.ff && S.greenFor > 25) { S.ff = false; ui.ffBtn(false); S.glitch = Math.max(S.glitch, 0.3); if (sound) sound.click(); }
      }
      if (S.endAt && S.wall >= S.endAt && S.mode !== 'end') endTape(S.endKind);

      // place the world around the rocket
      O.set(f.x, J.PAD_H + f.y, f.z);
      axis.set(Math.sin(f.pitch) * Math.cos(f.yaw), Math.cos(f.pitch) * Math.cos(f.yaw), Math.sin(f.yaw)).normalize();
      rocket.root.quaternion.setFromUnitVectors(UP, axis);
      rocket.root.updateMatrixWorld(true);
      pad.root.position.set(-O.x, -O.y, -O.z);
      stepBodies(simDt);
      engines(simDt);
      emitters(simDt);
      director();
      updateCamera(dt);
      wayMark();
      S.inside = !!(ship && inside());
      if (S.inside) {
        ship.int.matrix.copy(rocket.upper.matrixWorld);
        ship.int.matrixWorldNeedsUpdate = true;
        ship.update(dt, S.wall);
        for (const w of board.w) seatFigs[w.id].g.visible = w.stage === 'aboard' && w.id !== S.who;
      }

      // light
      const mid = t1.copy(axis).multiplyScalar(36).add(O);
      env.update(wx, S.tapeT, S.wall, dtTape, mid, fx.flash);
      const sd = env.sun;
      let shade = env.sunShade;
      if (f.y > 150) shade = env.cloudT(mid.x, mid.y, mid.z, mid.x + sd.x * 9000, mid.y + sd.y * 9000, mid.z + sd.z * 9000);
      S.shade = J.damp(S.shade, shade, 3, dt);
      const sc = env.u.uSunCol.value;
      sun.color.setRGB(sc.x / 4.6, sc.y / 4.6, sc.z / 4.6);
      sun.intensity = 4.6 * Math.PI * S.shade;
      const low = f.y < 150, half = low ? 170 : 60;
      if (S.shHalf !== half) {
        const c = sun.shadow.camera;
        c.left = -half; c.right = half; c.top = half; c.bottom = -half;
        c.updateProjectionMatrix();
        S.shHalf = half;
      }
      if (low) sun.target.position.set(-f.x, 45 - O.y, -f.z); else sun.target.position.copy(axis).multiplyScalar(35);
      sun.position.set(sd.x, sd.y, sd.z).multiplyScalar(700).add(sun.target.position);
      sun.target.updateMatrixWorld();
      const fl = fx.flash;
      if (fl) {
        flashLight.position.set(fl.x - O.x, fl.y - O.y, fl.z - O.z).normalize().multiplyScalar(1000);
        flashLight.intensity = Math.PI * fl.amb * 0.8; flashAmb.intensity = Math.PI * fl.amb * 0.35;
      } else { flashLight.intensity = 0; flashAmb.intensity = 0; }
      if (sun.shadow.map) {
        const eu = env.u;
        eu.tShadow.value = sun.shadow.map.texture;
        eu.uShadowMat.value.copy(sun.shadow.matrix);
        eu.uShadowOn.value = S.shade > 0.02 ? 1 : 0;
        eu.uShadowTexel.value = 1 / sun.shadow.mapSize.x;
      }
      if (S.frame % 4 === 1) { const tex = env.renderSky(S.wall, S.frame === 1); if (tex) scene.environment = tex; }
      env.setView(camera, camSim, O);

      sunView.set(sd.x, sd.y, sd.z).transformDirection(camera.matrixWorldInverse);
      sunColP.copy(sc).multiplyScalar(S.shade);
      ambP.copy(env.u.uAmbGround.value).lerp(SKYAMB, J.smooth(1500, 9000, O.y));
      const cl = env.u.uCloud.value;
      const rain = camSim.y < cl.x + 150 ? precipAt(camSim.x, camSim.z) : 0;
      fx.update({ dt, simDt, wx, origin: O, camera, camSim, sunView, sunCol: sunColP, amb: ambP, plumePos: plumeLight.position, plumeI: P.I * 0.6, plumeCol: env.u.uPlumeCol.value, rain: S.inside ? 0 : rain, rocketMatrix: rocket.root.matrixWorld, post });
      pad.update({ dt, wind: wx.now.wind, windSpd: wx.now.windSpd, dark: wx.now.cellInf, armsOut: S.arms });
      const lampI = 42000 * J.smooth(0.45, 0.85, wx.now.cellInf);
      for (const l of floods) l.intensity = lampI;
      env.u.uFlood.value = O.y < 3000 ? lampI / Math.PI : 0;

      const ob = onboard();
      sound.update({ wind: wx.now.windSpd * (ob ? 0.4 : 1), rain: S.inside ? rain * 0.35 : rain, power: J.sat(P.core * 0.55 + P.srb * 0.9 + P.s2 * 0.2), srb: P.srb, dist: S.camDist, onboard: ob, air: Math.exp(-Math.max(0, f.y) / 7600), ff: S.ff });

      S.glitch = Math.max(0, S.glitch - dt * 2.4);
      S.fade = Math.min(1, S.fade + dt * 1.6);
      hud(dt);
    }

    function hud(dt) {
      const f = flight, flying = f.phase !== 'pre';
      ui.tickCaptions(dt);
      if (S.mode === 'ascent') ui.drawBall(f);
      S.uiA += dt; S.uiB += dt; S.uiC += dt;
      if (S.uiA >= 0.1) {
        S.uiA = 0;
        let state = 'STANDBY', cls = '';
        if (S.mode === 'board') { state = 'CREW BOARDING'; cls = 'hold'; }
        else if (S.mode === 'count') { state = S.holding ? 'COUNT STOPPED' : 'COUNTING'; cls = S.holding ? 'hold' : 'go'; }
        else if (S.mode === 'ascent' || S.mode === 'end') {
          if (!flying) { state = 'COMMITTED'; cls = 'go'; }
          else if (f.phase === 'fail') { state = 'SIGNAL LOST'; cls = 'bad'; }
          else if (f.upset) { state = 'PLATFORM FAIL'; cls = 'bad'; }
          else if (f.phase === 'orbit') { state = 'ORBIT'; cls = 'go'; }
          else { state = f.phase === 's2' ? 'STAGE 2' : f.phase === 'coast' ? 'STAGING' : 'ASCENT'; cls = f.load > 0.95 ? 'bad' : f.load > 0.7 ? 'hold' : 'go'; }
          if (S.mode === 'end' && !flying) { state = 'SCRUB'; cls = 'bad'; }
        }
        ui.osd({ tapeT: S.tapeT, counter: S.counter, T: flying ? f.t : -Math.ceil(-S.T - 1e-6), state, stateClass: cls, cam: CAMS[S.cam].name, ff: S.ff ? FF : 0, warp: S.warp, flying, title: S.mode === 'title' || S.mode === 'boot', windowLeft: J.WINDOW - S.tapeT });
        if (S.mode === 'ascent') {
          let next = '';
          if (flying && f.phase !== 'orbit' && f.phase !== 'fail') { const n = NEXT.find((k) => !f.events.some((e) => e.name === k)); if (n) next = NEXT_LABEL[n] || n; }
          ui.flight(f, next);
          let h = '', hc = '';
          if (!flying) h = 'Committed · hands off until liftoff';
          else if (f.upset) { h = ui.coarse ? 'Guidance lost · tap SCE TO AUX' : 'Guidance lost · press X'; hc = 'nogo'; }
          else if (f.phase === 'boost' || f.phase === 'core') {
            if (f.load > 0.6) { h = ui.coarse ? 'Load high · left thumb steers, dot back to centre' : 'Load high · steer W A S D, dot back to centre'; hc = 'nogo'; }
            else if (f.t < 26) h = f.q < 7000 ? 'Thin air · the stick pulls harder as you climb' : ui.coarse ? 'Left thumb pulls the dot · keep it in the ring' : 'W A S D pull the dot · keep it in the ring';
          }
          if (!h && S.warp > 1) h = 'Tape cut · ×' + S.warp;
          ui.hint(h, hc);
        }
      }
      if (S.uiB >= 0.25 && S.mode === 'board') {
        S.uiB = 0;
        const st = board.me.stage, c = board.count();
        let h;
        if (S.view !== 'eyes') h = 'Watching the cameras · ' + ME.short + ' walks on alone · ' + (ui.coarse ? 'tap YOU to take over' : 'press C to take over');
        else if (st === 'lift') h = 'Riding the lift to the crew access level';
        else if (st === 'top') h = ui.coarse ? 'Cross the arm to the hatch · left thumb walks' : 'Cross the arm to the hatch · W A S D to walk';
        else h = ui.coarse ? 'Walk to the tower lift · left thumb walks, right thumb looks' : 'Walk to the tower lift · W A S D to walk, drag to look';
        ui.hint(h + (c.aboard ? ' · ' + c.aboard + ' of 4 aboard' : ''), '');
      }
      if (S.uiB >= 0.25 && S.mode === 'count') {
        S.uiB = 0;
        ui.board(wx, S.holding, !S.committed);
        const tap = ui.coarse ? 'tap' : 'press';
        if (S.ff) ui.hint('Fast-forwarding · stops when the range is green', '');
        else if (S.holding) ui.hint(wx.go ? 'Range green · ' + tap + ' START COUNTDOWN once' : 'Range red · wait, or ' + tap + ' FAST-FORWARD', wx.go ? 'go' : 'nogo');
        else ui.hint(wx.go ? 'Counting · hands off until liftoff' : 'Range red · launching now risks the rocket', wx.go ? 'go' : 'nogo');
        ui.drawRadar(wx, S.wall * 1.3);
        $('btn-ff').disabled = !S.holding;
      }
      if (S.uiC >= 3 && S.mode === 'count') { S.uiC = 0; ui.forecast(forecastText()); }
    }

    function render(dt) {
      // A camcorder's auto-gain does not quite lift a storm to daylight: dim scenes stay dim.
      const bias = Math.pow(J.clamp(post.avgLum / 0.5, 0.04, 1.6), 0.36);
      const eyes = S.view === 'eyes' ? 1 : 0;
      post.render({ scene, scene2: S.inside ? intScene : null, fx: fx.scene, camera, env, time: S.wall, dt, glitch: S.glitch * (S.reduce ? 0.3 : 1), ff: S.ff ? 1 : 0, vhs: 1 - eyes, eye: eyes, fade: S.fade, exposureBias: eyes ? Math.max(bias, 0.75) : bias });
    }

    let last = performance.now();
    function loop(now) {
      requestAnimationFrame(loop);
      const raw = (now - last) / 1000;
      last = now;
      if (document.hidden || S.lost || S.paused) return;
      if (S.resize) applySize();
      const dt = Math.min(raw, 0.1);
      if (tape2 && tape2.active) { tape2.update(dt); tape2.render(dt); }
      else { update(dt); render(dt); }
      governor(raw);
    }

    // ------------------------------------------------------------ controls
    function playTape(n) {
      sound.start(); sound.setMuted(S.muted); sound.click();
      if (tape2 && tape2.active) tape2.stop();
      S.tape = n > 1 && tape2 && tape2.has(n) ? n : 1;
      ui.tapeCard(S.tape);
      if (S.tape > 1) { ME = J.crewById(S.who); S.view = 'eyes'; ui.setEyes(true); tape2.start(S.tape); }
      else startTape();
    }
    ui.on('play', () => { if (S.mode === 'title') playTape(S.tape); });
    ui.on('again', () => { if (S.mode === 'end') playTape(S.tape); });
    ui.on('nexttape', (n) => { if (S.mode === 'end') playTape(n || 2); });
    ui.on('tape', (n) => { if (S.mode !== 'title') return; S.tape = n > 1 && tape2 && tape2.has(n) ? n : 1; ui.tapeCard(S.tape); });
    ui.on('who', (id) => { if (S.mode !== 'title') return; S.who = id; ME = J.crewById(id); board.reset(id); });
    ui.on('skip', () => { if (S.mode !== 'board') return; sound.click(); board.skip(); enterCount(false); });
    ui.on('use', () => { if (tape2 && tape2.active) tape2.use(); });
    ui.on('shipcam', (d) => { if (tape2 && tape2.active) tape2.shipCam(d); });
    ui.on('enter', () => { if (S.mode === 'title' && !$('play').disabled) ui.handlers.play(); else if (S.mode === 'end') ui.handlers.again(); });
    ui.on('count', toggleCount);
    ui.on('space', () => { if (S.mode === 'count') toggleCount(); });
    ui.on('ff', () => { if (tape2 && tape2.active) tape2.climb(-1); else toggleFF(); });
    ui.on('climb', (d) => { if (tape2 && tape2.active) tape2.climb(d); });
    ui.on('warp', () => { if (S.mode === 'ascent') togglePace(); });
    ui.on('sce', () => {
      if (!flight || !flight.upset) return;
      flight.fresh.length = 0;
      flight.sceAux();
      for (const e of flight.fresh) onEvent(e);
      flight.fresh.length = 0;
      sound.click();
    });
    ui.on('cam', (c) => {
      if (tape2 && tape2.active) { tape2.cam(c); return; }
      if (S.mode !== 'board' && S.mode !== 'count' && S.mode !== 'ascent') return;
      if (c === 'toggle') c = S.view === 'eyes' ? 'auto' : 'you';
      if (c === 'you') setView('eyes');
      else if (c === 'auto') { S.camAuto = true; director(); setView('cam'); }
      else { setCam(c, false); setView('cam'); }
    });
    ui.on('sound', () => { S.muted = !S.muted; sound.start(); sound.setMuted(S.muted); ui.soundBtn(!S.muted); });
    ui.on('quality', (v) => {
      S.quality = v;
      if (v === 'auto') S.tier = coarse ? 'low' : 'medium'; else S.tier = v;
      S.gov = 1; S.resize = true;
    });
    ui.on('look', (d) => {
      if (tape2 && tape2.active) { tape2.look(d); return; }
      const k = (S.fov * DEG) / Math.max(200, stage.clientHeight);
      if (S.view === 'eyes') {
        const seated = board.meAboard;
        eye.yaw += d.dx * k;
        if (seated) eye.yaw = J.clamp(eye.yaw, -1.5, 1.5);
        eye.pitch = J.clamp(eye.pitch + d.dy * k, seated ? -1.0 : -1.2, 1.2);
        return;
      }
      look.yaw = J.clamp(look.yaw - d.dx * k, -1.3, 1.3);
      look.pitch = J.clamp(look.pitch + d.dy * k, -0.8, 0.8);
      look.idle = 0;
    });
    ui.on('zoom', (fac) => { if (tape2 && tape2.active) tape2.zoom(fac); else if (S.view !== 'eyes') zoom[S.cam] = J.clamp(zoom[S.cam] * fac, 0.25, 2.5); });
    ui.on('lookReset', () => { look.yaw = look.pitch = 0; zoom[S.cam] = 1; if (S.view === 'eyes' && board.meAboard) eye.yaw = eye.pitch = 0; });
    window.addEventListener('resize', () => { S.resize = true; });
    if (window.ResizeObserver) new ResizeObserver(() => { S.resize = true; }).observe(stage);
    document.addEventListener('visibilitychange', () => { if (sound && sound.ok) sound.setMuted(document.hidden || S.muted); last = performance.now(); });

    const hot = window.claude && window.claude.hot;
    if (hot && hot.snapshot) hot.snapshot(() => ({ seed: S.seed, who: S.who, tape: S.tape, tapeT: S.mode === 'count' ? S.tapeT : 0 }));

    // ------------------------------------------------------------ boot
    ui.setMode('title');
    ui.pickCrew(S.who);
    ui.osd({ tapeT: 0, counter: 0, T: -60, state: 'STANDBY', cam: CAMS[0].name, ff: 0, warp: 1, flying: false, title: true, windowLeft: 1 });
    J.buildNoise((p) => ui.loading(p * 0.85)).then(() => {
      build();
      if (J.makeTape2 && ship) {
        tape2 = J.makeTape2({
          renderer, post, env, ship, intScene, seatFigs, camera, sound, ui, S, stage, fovFix,
          say, later, queue,
          end(e) { S.mode = 'end'; ui.end(e); sound.click(); },
        });
      }
      ui.tapeCard(tape2 ? S.tape : 1);
      if (!tape2) { S.tape = 1; $('tape').disabled = true; }
      newWorld(0);
      S.mode = 'title';
      applySize();
      update(1 / 60);
      render(1 / 60);
      ui.loading(1);
      if (saved.tapeT > 0) startTape(saved.tapeT);
      window.ready = true;
      requestAnimationFrame((t) => { last = t; loop(t); });
    }).catch((e) => { console.error(e && e.stack ? e.stack : e); ui.fatal('The tape could not be loaded: ' + (e && e.message ? e.message : e)); });

    // Hooks for automated checks.
    window.__j11 = {
      S, P, O, ui,
      get scene() { return scene; }, get rocket() { return rocket; }, get sun() { return sun; }, get pad() { return pad; },
      get wx() { return wx; }, get flight() { return flight; }, get env() { return env; }, get post() { return post; }, get fx() { return fx; }, get camera() { return camera; },
      fix(tier, g) { S.quality = tier; S.tier = tier; S.gov = g || 1; applySize(); },
      play: startTape, playTape, setCam, setView, toggleCount, toggleFF, endTape,
      get board() { return board; }, get ship() { return ship; }, get tape2() { return tape2; }, eye,
      skip(sec, step) { step = step || 1 / 30; const t2a = tape2 && tape2.active; for (let t = 0; t < sec - 1e-9; t += step) (t2a ? tape2.update : update)(step); (t2a ? tape2.render : render)(step); },
      draw(n) { for (let i = 0; i < (n || 1); i++) { update(1 / 60); render(1 / 60); } },
      settle(n) { S.fade = 1; S.glitch = 0; const t2a = tape2 && tape2.active; for (let i = 0; i < (n || 3); i++) { (t2a ? tape2.update : update)(1 / 60); post.frame = 5; (t2a ? tape2.render : render)(3); } },
    };
  }

  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(start);
  else start((hot && hot.data) || {});
})();
