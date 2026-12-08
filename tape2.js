/* Tape 2, the cruise. You live aboard as your crew member: walk the three
   decks in grip boots, climb the ladder, and use the stations. Your own eyes
   see a clean picture; the ship's cameras, which you have to walk to, keep the
   tape look. The tape cuts from parking orbit to the Jupiter burn, to the
   quiet days outbound, to a signal nobody sent, and ends when Jupiter turns up
   far too early. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;
  const DEG = Math.PI / 180;
  const $ = (id) => document.getElementById(id);
  const pad2 = (n) => (n < 10 ? '0' + n : '' + n);
  const pad3 = (n) => (n < 10 ? '00' + n : n < 100 ? '0' + n : '' + n);

  J.makeTape2 = function (C) {
    const { renderer, post, env, ship, intScene, seatFigs, camera, sound, ui, S, stage, fovFix, say, later, queue } = C;
    const V3 = THREE.Vector3;
    const V = (x, y, z) => new V3(x, y, z).normalize();
    const UP = new V3(0, 1, 0);
    const v1 = new V3(), v2 = new V3();

    const space = new J.SpaceEnv(renderer, post.type, { noise2: env.noise2, noise3: env.noise3 });
    const scene = new THREE.Scene();
    scene.add(ship.root);
    const sun = new THREE.DirectionalLight(0xffffff, 1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
    const sc = sun.shadow.camera;
    sc.left = -20; sc.right = 20; sc.top = 20; sc.bottom = -20; sc.near = 10; sc.far = 130;
    sun.target.position.set(0, 54, 0);
    const amb = new THREE.AmbientLight(0x9db4ff, 0);
    // a far glint of gold, seen once on the forward camera
    const glint = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, depthWrite: false }));
    glint.visible = false;
    scene.add(sun, sun.target, amb, glint);

    const deckBy = {}; ship.decks.forEach((d, i) => { deckBy[d.id] = d; d.i = i; });
    const stBy = {}; ship.stations.forEach((s) => { stBy[s.id] = s; });
    const linkUp = (deck) => ship.links.find((l) => l.a === deck);
    const linkDown = (deck) => ship.links.find((l) => l.b === deck);
    const camIdx = (id) => Math.max(0, ship.cams.findIndex((c) => c.id === id));

    // ------------------------------------------------------------ where the ship is
    /* A direction seen by one of the hull cameras: its view axis nudged up (away from the hull) and right. */
    function seenBy(id, up, right, out) {
      const c = ship.cams[camIdx(id)];
      const d = new V3().subVectors(c.look, c.pos).normalize();
      const r = new V3().crossVectors(d, c.up || UP).normalize(), u = new V3().crossVectors(r, d);
      if (out) out.copy(r).multiplyScalar(0.6).addScaledVector(u, 0.8);
      return d.addScaledVector(u, up).addScaledVector(r, right).normalize();
    }
    const GLINT_OFF = new V3();
    const JUP_AHEAD = seenBy('fwd', 0.2, 0.06, GLINT_OFF);
    const CH = {
      orbit: {
        day: 1, date: 'AUG. 5 2011', clock: 14 * 3600 + 40 * 60, state: 'PARKING ORBIT', cls: 'go',
        sunLum: 4.6, sunDir: V(0.6, 0.3, 0.74), amb: 0.9,
        bodies: [{ kind: 'earth', dir: V(-1, 0.02, 0.04), ang: 1.2, spin: 0 }],
      },
      day3: {
        day: 3, date: 'AUG. 7 2011', clock: 9 * 3600 + 15 * 60, state: 'OUTBOUND', cls: 'go',
        sunLum: 4.5, sunDir: V(0.62, 0.45, 0.64), amb: 0.02,
        bodies: [{ kind: 'moon', dir: seenBy('aft', 0.37, 0.07), ang: 0.0036, spin: 1 }, { kind: 'earth', dir: seenBy('aft', 0.3, -0.1), ang: 0.0125, spin: 2 }],
      },
      day58: {
        day: 58, date: 'OCT. 1 2011', clock: 3 * 3600 + 5 * 60, state: 'UNKNOWN SIGNAL', cls: 'hold',
        sunLum: 1.9, sunDir: V(0.5, -0.8, 0.33), amb: 0.012,
        bodies: [{ kind: 'jupiter', dir: JUP_AHEAD, ang: 0.0042, spin: 0.4 }],
      },
      day141: {
        day: 141, date: 'DEC. 24 2011', clock: 4 * 3600 + 51 * 60, state: 'JUPITER', cls: 'bad',
        sunLum: 0.17, sunDir: V(0.86, -0.38, 0.34), amb: 0.004,
        bodies: [
          { kind: 'europa', dir: V(-0.9, 0.36, 0.25), ang: 0.0035, spin: 0 },
          { kind: 'jupiter', dir: V(-1, 0.1, 0.05), ang: 0.27, spin: 0.4 },
          { kind: 'io', dir: V(-0.93, 0.02, -0.37), ang: 0.006, spin: 0 },
        ],
      },
    };

    const GOAL = {
      helm: { st: 'helm', txt: 'Go to the HELM and start the burn for Jupiter' },
      cams1: { st: 'cams', txt: 'Check the CAMERAS on the mid deck' },
      comms1: { st: 'comms', txt: 'Flight is calling · answer at COMMS' },
      sleep1: { st: 'bunk', txt: 'Get some rest · SLEEP STATION on the lower deck' },
      comms2: { st: 'comms', txt: 'Something is on the radio · go to COMMS' },
      cams2: { st: 'cams', txt: 'Find it on CAM A at the CAMERAS' },
      sleep2: { st: 'bunk', txt: 'Nothing more to do tonight · SLEEP STATION' },
      window: { st: 'window', txt: 'Look out the WINDOW on the mid deck' },
    };
    const USE = { helm: 'Helm', cams: 'Watch the cameras', comms: 'Use comms', galley: 'Galley', window: 'Look outside', bunk: 'Sleep', hatch: 'Look through the port', plate: 'Propulsion bay' };
    // Later tapes plug in here: a story answers the same questions this file answers for tape 2.
    const STORY = {};
    const X = () => STORY[S.tape] || null;

    const T = {
      active: false, t: 0, step: 'helm', ch: CH.orbit, view: 'eyes', cam: 0, busy: null, seq: null,
      glitch: 0, fade: 0, fadeTo: 1, near: null, uiA: 0, camT: 0, said: {}, burn: 0, earth: 1.2, alarm: 0, glintT: 0, ended: false,
    };
    const P = { deck: 'flight', x: 0, z: -0.55, yaw: Math.PI, pitch: 0, bob: 0, climb: null, turn: null, eyeY: 0 };
    const camLook = { yaw: 0, pitch: 0, zoom: 1, touched: -99 };
    const ME = () => J.crewById(S.who);
    const OT = () => J.crewById(S.who === 'cdr' ? 'plt' : 'cdr').tag;
    const MSV = () => J.crewById(S.who === 'ms' ? 'fe' : 'ms').tag; // the science voice that is not you

    // ------------------------------------------------------------ crew
    function stand(id, deck, x, z, fx, fz) {
      const fig = seatFigs[id];
      fig.g.quaternion.setFromAxisAngle(UP, Math.atan2(fx, fz));
      fig.g.position.set(x, deckBy[deck].y, z);
      fig.walk(0, false);
      fig.g.visible = true;
    }
    function sit(id) {
      const st = ship.seats[id];
      seatFigs[id].seat(ship.int, st.pos, st.fwd, st.up);
    }
    function placeCrew() {
      const ch = T.ch;
      for (const c of J.CREW) sit(c.id);
      if (ch.crew) ch.crew();
      else if (ch === CH.day3) { stand('fe', 'lower', -0.85, 0.45, -1, 0.2); stand('ms', 'mid', -0.95, -0.75, 1, 0.3); }
      else if (ch === CH.day58) { stand('cdr', 'mid', -0.9, 0.75, 1, -0.4); stand('fe', 'lower', -0.85, 0.45, -1, 0.2); stand('ms', 'mid', -0.95, -0.75, 1, 0.3); }
      else if (ch === CH.day141) { stand('fe', 'mid', -0.8, 0.85, -1, -0.55); stand('ms', 'mid', -0.8, -0.85, -1, 0.55); }
      seatFigs[S.who].g.visible = false;
    }
    /* Your own body, for the cabin cameras to see. */
    function showMe(on) {
      const fig = seatFigs[S.who];
      if (!on) { fig.g.visible = false; return; }
      fig.g.quaternion.setFromAxisAngle(UP, P.yaw + Math.PI);
      fig.g.position.set(P.x, deckBy[P.deck].y, P.z);
      fig.walk(0, false);
      fig.g.visible = true;
    }

    // ------------------------------------------------------------ screens
    function screen(k, lines, col) {
      const s = ship.screens && ship.screens[k];
      if (!s) return;
      const g = s.ctx, w = s.canvas.width, h = s.canvas.height;
      g.fillStyle = '#04080a'; g.fillRect(0, 0, w, h);
      g.strokeStyle = col; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20);
      g.fillStyle = col; g.textBaseline = 'top'; g.textAlign = 'left';
      lines.forEach((t, i) => { g.font = (i === 0 ? '700 ' : '400 ') + Math.round(h * (i === 0 ? 0.13 : 0.1)) + 'px "B612 Mono", monospace'; g.fillText(t, w * 0.07, h * (0.1 + i * 0.17)); });
      s.tex.needsUpdate = true;
    }

    function setChapter(ch) {
      T.ch = ch;
      T.earth = ch === CH.orbit ? 1.2 : 0;
      placeCrew();
      $('osd-date').textContent = ch.date;
      if (ch.screens) { ch.screens(); return; }
      screen('helm', ch === CH.orbit ? ['JUPITER BURN', 'ARMED · WAITING', 'DV  0000 / 6310 M/S'] : ch === CH.day141 ? ['NAV · JUPITER', 'RANGE  0.34 M KM', 'CLOCK FAULT'] : ['NAV · OUTBOUND', 'DAY ' + pad3(ch.day), 'ENGINE SAFE'], ch === CH.day141 ? '#ff705c' : '#7dffa0');
      screen('comms', ch === CH.day58 ? ['COMMS', 'UNKNOWN CARRIER', 'BEARING 000 · AHEAD'] : ['COMMS', ch === CH.day141 ? 'DELAY 43 MIN' : 'LINK GOOD', 'NO TRAFFIC'], ch === CH.day58 ? '#ffb84a' : '#7dffa0');
    }

    function goStep(name) { T.step = name; T.said = {}; T.camT = 0; T.camsT = 0; }

    // ------------------------------------------------------------ start and stop
    function start(n) {
      S.tape = STORY[n] ? n : 2;
      T.active = true; T.ended = false; T.t = 0; T.view = 'eyes'; T.busy = null; T.seq = null;
      T.glitch = 1; T.fade = 0; T.fadeTo = 1; T.burn = 0; T.alarm = 0; T.near = null;
      T.stateTxt = null; T.stateCls = null; T.stick = false; T.cut = false; T.viewName = ''; T.leaveTxt = ''; T.glintT = 0; T.countTxt = null; T.expBias = 1;
      ship.keys.visible = true; ship.plate.visible = false; ship.latch.rotation.x = 0;
      ui.align(false);
      P.deck = 'flight'; P.x = 0; P.z = -0.55; P.yaw = Math.PI; P.pitch = -0.05; P.climb = null; P.turn = null; P.bob = 0;
      queue.length = 0;
      ui.clearCaptions();
      S.mode = 'ship';
      ui.setMode('ship');
      ui.setEyes(true);
      ui.who(ME().code + ' · ' + ME().name);
      ship.int.matrix.identity();
      ship.int.matrixWorldNeedsUpdate = true;
      ship.lights.setAlarm(false); ship.lights.setLevel(1);
      glint.visible = false;
      $('osd-window').textContent = '';
      for (const k in STORY) if (STORY[k].reset) STORY[k].reset();
      if (X()) { X().start(); return; }
      setChapter(CH.orbit);
      goStep('helm');
      later(1.2, 'FLIGHT', 'Odyssey, Flight. You are go for the Jupiter burn. Start it from the helm when you are ready.');
      later(7, OT(), 'Flight deck is yours, ' + ME().short + '. Boots on the deck plates, one hand for the ship.');
    }
    function stop() {
      T.active = false;
      for (const k in STORY) if (STORY[k].reset) STORY[k].reset();
      ship.keys.visible = true; ship.plate.visible = false; ship.latch.rotation.x = 0;
      ui.align(false);
      ship.lights.setAlarm(false);
      $('osd-date').textContent = 'AUG. 5 2011';
      ui.use(''); ui.ladder('', ''); ui.shipCams(false); ui.way(false);
    }

    // ------------------------------------------------------------ moving about
    function faceTo(f) {
      const dx = f[0] - P.x, dz = f[2] - P.z, dy = f[1] - (deckBy[P.deck].y + 1.62);
      P.turn = { yaw: Math.atan2(-dx, -dz), pitch: J.clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1, 1), t: 0 };
    }
    function move(dt) {
      if (P.turn) {
        const k = 1 - Math.exp(-9 * dt);
        let d = P.turn.yaw - P.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        P.yaw += d * k; P.pitch += (P.turn.pitch - P.pitch) * k;
        P.turn.t += dt;
        if (P.turn.t > 0.7) P.turn = null;
      }
      if (P.climb) {
        const c = P.climb;
        c.t += dt / 1.15;
        if (c.t >= 1) { P.deck = c.to; P.climb = null; sound.click(); }
        return;
      }
      if (T.busy || T.view !== 'eyes') return;
      const mv = ui.move();
      if (mv.turn) { P.yaw += mv.turn * 1.9 * dt; P.turn = null; }
      let mx = -Math.sin(P.yaw) * mv.y + Math.cos(P.yaw) * mv.x, mz = -Math.cos(P.yaw) * mv.y - Math.sin(P.yaw) * mv.x;
      const m = Math.hypot(mx, mz);
      if (m < 0.05) return;
      if (m > 1) { mx /= m; mz /= m; }
      P.turn = null;
      const p = ship.clamp(P.deck, P.x + mx * 1.35 * dt, P.z + mz * 1.35 * dt);
      P.bob += Math.hypot(p.x - P.x, p.z - P.z) * 5.2;
      P.x = p.x; P.z = p.z;
    }
    function climb(dir) {
      if (!T.active || T.busy || T.view !== 'eyes' || P.climb) return;
      const l = dir > 0 ? linkUp(P.deck) : linkDown(P.deck);
      if (!l || Math.hypot(P.x - l.x, P.z - l.z) > 0.66) return;
      P.x = l.x; P.z = l.z;
      P.climb = { from: P.deck, to: dir > 0 ? l.b : l.a, t: 0 };
      sound.click();
    }
    function nearStation() {
      let best = null, bd = 1e9;
      for (const s of ship.stations) {
        if (s.deck !== P.deck) continue;
        const d = Math.hypot(P.x - s.x, P.z - s.z);
        if (d < s.r && d < bd) { bd = d; best = s; }
      }
      return best;
    }

    // ------------------------------------------------------------ stations
    function use() {
      if (!T.active || T.ended) return;
      if (T.view === 'cams') { if (!T.busy) leaveCams(); return; }
      const x = X();
      if (T.view !== 'eyes') { if (x && x.leaveView) x.leaveView(); return; }
      if (T.busy || P.climb) return;
      const s = T.near;
      if (!s) return;
      faceTo(s.face);
      sound.click();
      const me = ME();
      if (x && x.use && x.use(s, me)) return;
      if (s.id === 'hatch') say(me.tag, 'Hatch is sealed. Nothing out there but the dark.', 4.5, true);
      else if (s.id === 'plate') say(me.tag, 'Propulsion bay. No entry, it says.', 4, true);
      else if (s.id === 'helm') {
        if (T.step === 'helm') startBurn();
        else say(me.tag, T.ch === CH.day141 ? 'Helm says we are at Jupiter. The keys are still on their hook.' : 'Helm is quiet. Keys are on their hook.', 4.5, true);
      } else if (s.id === 'cams') enterCams();
      else if (s.id === 'comms') {
        if (T.step === 'comms1') {
          say('FLIGHT', 'Odyssey, Flight. All systems are nominal. Round trip delay is nine seconds and growing.', 6);
          later(6.5, 'FLIGHT', 'Nothing more from us today. Get some rest.');
          later(9, me.tag, 'Copy, Flight. Odyssey out.', true);
          goStep('sleep1');
        } else if (T.step === 'comms2') {
          T.busy = 'listen'; T.seq = { t: 0 };
          sound.tone(1180, 0.5, 0.05); sound.tone(1180, 0.5, 0.05, 1.1); sound.tone(1180, 0.5, 0.05, 2.2);
          say('COMMS', 'Carrier tone on the deep space band. Three pulses, then silence. It repeats every eleven seconds.', 6.5);
          later(6.5, MSV(), 'That is not Flight. It is coming from ahead of us.');
          later(11, 'COMMS', 'Voice under the carrier. Two words, repeating: “o algo”.');
          later(15.5, OT(), '“Or something.” Log the contact as Algo. Put the forward camera on it.');
        } else say('COMMS', T.ch === CH.day141 ? 'Signal delay to Earth is forty-three minutes. Nobody has answered yet.' : 'No traffic. The link is good.', 4.5);
      } else if (s.id === 'bunk') {
        if (T.step === 'sleep1') sleep(CH.day58, [9, 31, 58], 'comms2');
        else if (T.step === 'sleep2') sleep(CH.day141, [59, 60, 141], 'window');
        else say(me.tag, 'Not yet. There is work to do first.', 4, true);
      } else if (s.id === 'window') {
        if (T.step === 'window') finale();
        else say(me.tag, T.ch === CH.orbit ? 'Earth fills the whole window.' : T.ch === CH.day3 ? 'Only stars. Earth is behind us now.' : 'Stars. Nothing else out there.', 4.5, true);
      } else if (s.id === 'galley') say(me.tag, T.ch === CH.orbit ? 'Later. Burn first.' : 'Coffee in a bag. Day ' + T.ch.day + '.', 4, true);
    }

    function startBurn() {
      T.busy = 'burn'; T.seq = { t: 0, mark: {} };
      say(ME().tag, 'Burn is armed. Three. Two. One.', 3.2, true);
      for (let k = 0; k < 3; k++) sound.tone(660, 0.08, 0.05, 0.5 + k * 0.8);
    }
    function sleep(ch, days, next) {
      T.busy = 'sleep'; T.seq = { t: 0, ch, days, next, i: -1 };
      T.fadeTo = 0;
      say(ME().tag, 'Lights out.', 2.5, true);
    }
    function finale() {
      T.busy = 'finale'; T.seq = { t: 0 };
      ship.lights.setAlarm(false); T.alarm = 0;
      ship.lights.setLevel(0.3);
      const me = ME();
      say(OT(), 'Kill the cabin lights.', 3);
      later(2.6, me.tag, 'Flight, Odyssey. Jupiter is outside the window. It should not be there for two years.', true);
      later(8.5, OT(), 'Check the date.');
      later(11, MSV(), 'It says the twenty-fourth of December. Two thousand eleven.');
    }

    function sequences(dt) {
      const q = T.seq;
      if (!q) return;
      q.t += dt;
      const once = (k, t) => { if (q.t < t || q.mark[k]) return false; q.mark[k] = true; return true; };
      if (!T.busy) { if (q.fn && q.t >= q.after) { T.seq = null; q.fn(); } return; }
      if (T.busy === 'burn') {
        const on = q.t > 3 && q.t < 15;
        T.burn = J.damp(T.burn, on ? 1 : 0, on ? 4 : 2.5, dt);
        if (once('ign', 3)) { sound.tone(990, 0.2, 0.05); say(OT(), 'Ignition. Good light on the big engine.', 4); }
        if (on) {
          const f = (q.t - 3) / 12;
          T.earth = 1.2 - 0.42 * f * f;
          if (Math.floor(q.t * 5) !== Math.floor((q.t - dt) * 5)) screen('helm', ['JUPITER BURN', 'THRUST NOMINAL', 'DV  ' + ('000' + Math.round(6310 * f)).slice(-4) + ' / 6310 M/S'], '#ffb84a');
        }
        if (once('half', 8.5)) say('FLIGHT', 'Odyssey, Flight. Burn looks good. Escape velocity.', 4);
        if (once('cut', 15)) { screen('helm', ['JUPITER BURN', 'SHUTDOWN', 'DV  6310 / 6310 M/S'], '#7dffa0'); say(ME().tag, 'Shutdown. We are on our way.', 4, true); }
        if (once('fl', 18)) say('FLIGHT', 'Good burn, Odyssey. Next stop is Jupiter. See you in two years.', 5);
        if (once('fade', 22.5)) T.fadeTo = 0;
        if (q.t >= 24) {
          setChapter(CH.day3);
          T.busy = null; T.seq = null; T.burn = 0; T.fadeTo = 1; T.glitch = 1; sound.glitch();
          goStep('cams1');
          later(1.5, OT(), 'Day three. ' + ME().short + ', go and look at the cameras. Mid deck.');
        }
      } else if (T.busy === 'sleep') {
        // the tape skips the days asleep
        if (q.t > 1.4) {
          const i = Math.min(q.days.length - 1, Math.floor((q.t - 1.4) / 0.85));
          if (i !== q.i) { q.i = i; T.glitch = 0.8; sound.click(); $('osd-count').textContent = 'DAY ' + pad3(q.days[i]); ui.hint('Asleep · day ' + q.days[i], ''); }
        }
        if (q.t >= 1.4 + q.days.length * 0.85) {
          setChapter(q.ch);
          P.yaw += 2.6; P.pitch = 0;
          T.busy = null; T.seq = null; T.fadeTo = 1; T.glitch = 1; sound.glitch();
          goStep(q.next);
          if (q.ch === CH.day58) {
            sound.alarm();
            later(1.2, OT(), ME().short + ', wake up. There is something on the radio.');
          } else {
            T.alarm = 7; ship.lights.setAlarm(true); sound.alarm();
            later(1.0, OT(), 'All hands. The navigation clock has jumped. Somebody look outside.');
            later(7.5, 'FLIGHT', 'Odyssey, Flight. Tracking puts you at Jupiter. That cannot be right. You are nineteen months early.');
          }
        }
      } else if (T.busy === 'listen') {
        if (q.t > 17.5) { T.busy = null; T.seq = null; screen('comms', ['COMMS', 'CONTACT · ALGO', 'BEARING 000 · AHEAD'], '#ffb84a'); goStep('cams2'); }
      } else if (T.busy === 'finale') {
        if (q.t > 16 && !T.ended) {
          T.ended = true; T.busy = 'ended';
          C.end({
            title: 'Jupiter', sub: 'Tape 2 of 5 · Ends 24 Dec 2011',
            stats: [['Days since the burn', '141'], ['Flight plan', '2 years, 5 months'], ['Contact “Algo”', 'Logged day 58'], ['Aboard', '4 crew · 5 counted']],
            text: 'Odyssey 9 was built to reach Jupiter in the winter of 2013. The tape shows the planet outside the window on 24 December 2011. Nobody at OSA has explained the difference.',
            stamp: 'Do not duplicate', button: 'Rewind the tape',
            next: STORY[3] ? 'Tape 3 of 5, Jupiter arrival, is ready to play.' : 'Tape 3 of 5, Jupiter arrival, is still being restored.', nextTape: STORY[3] ? 3 : 0,
          });
        }
      } else if (X() && X().seq) X().seq(dt, q, once);
    }

    // ------------------------------------------------------------ the camera wall
    function enterCams() {
      T.view = 'cams';
      T.cam = camIdx(X() && X().firstCam ? X().firstCam() : T.step === 'cams1' ? 'aft' : T.step === 'cams2' ? 'mid' : 'fwd');
      T.camT = 0; camLook.yaw = camLook.pitch = 0; camLook.zoom = 1;
      T.glitch = 0.6;
      ui.setEyes(false);
      ui.shipCams(true);
    }
    function leaveCams() {
      T.view = 'eyes';
      T.glitch = 0.45; sound.click();
      ui.setEyes(true);
      ui.shipCams(false);
      showMe(false);
      glint.visible = false;
    }
    function shipCam(d) {
      if (!T.active || T.view !== 'cams' || T.busy) return;
      const n = ship.cams.length;
      T.cam = (T.cam + d + n) % n;
      T.camT = 0; camLook.yaw = camLook.pitch = 0; camLook.zoom = 1;
      T.glitch = 0.5; sound.click();
    }
    function camsLogic(dt) {
      const c = ship.cams[T.cam];
      T.camT += dt;
      if (T.step === 'cams1') {
        T.camsT = (T.camsT || 0) + dt;
        if (T.camsT > 3.5 && !T.said.aft) {
          T.said.aft = true;
          say(MSV(), 'Earth and the Moon in one frame. That is everyone there is, except us.', 6);
          later(7, 'FLIGHT', 'Odyssey, Flight, on the loop. Pick up at comms when you can.');
          T.seq = { t: 0, after: 7, fn() { goStep('comms1'); screen('comms', ['COMMS', 'FLIGHT CALLING', 'PICK UP'], '#ffb84a'); } };
        }
      } else if (T.step === 'cams2' && c.id === 'fwd') {
        if (T.camT > 2.2 && !T.said.glint) { T.said.glint = true; T.glintT = 0.01; }
      }
      // the glint: three short flashes of gold beside the bright dot that is Jupiter
      if (T.glintT > 0) {
        T.glintT += dt;
        const g = T.glintT, on = c.id === 'fwd' && ((g > 0.1 && g < 0.32) || (g > 1.3 && g < 1.45) || (g > 2.2 && g < 2.75));
        glint.visible = on;
        if (on) {
          glint.position.copy(JUP_AHEAD).multiplyScalar(2400).addScaledVector(GLINT_OFF, 70).add(c.pos);
          glint.quaternion.copy(camera.quaternion);
          const k = 0.6 + 0.4 * Math.sin(g * 60);
          glint.scale.setScalar(46);
          glint.material.color.setRGB(90 * k, 56 * k, 8 * k);
        }
        if (g > 2.75 && !T.said.cut) {
          T.said.cut = true; T.glitch = 1; sound.glitch();
          say(OT(), 'There. Gold, right beside Jupiter. Same bearing as Algo.', 5.5);
          later(6, MSV(), 'Nothing of ours is out here. Log it and get some sleep.');
        }
        if (g > 9.5) { T.glintT = 0; glint.visible = false; goStep('sleep2'); }
      }
      if (X() && X().cams) X().cams(dt, c);
    }

    // ------------------------------------------------------------ picture
    function setCamera(dt) {
      let fov, shake = 0.0006;
      if (T.view === 'cams') {
        const c = ship.cams[T.cam];
        camera.up.copy(c.up || UP);
        camera.position.copy(c.pos);
        camera.lookAt(c.look);
        camera.rotateY(camLook.yaw); camera.rotateX(camLook.pitch);
        fov = c.fov * camLook.zoom;
        shake = 0.0012 + 0.01 * T.burn;
      } else if (T.view !== 'eyes') {
        // a view the story owns, such as the port in the hatch
        fov = X().viewCam(camera, camLook);
        shake = 0.0009;
      } else {
        const d = deckBy[P.deck];
        let y = d.y;
        if (P.climb) { const k = P.climb.t; y = J.lerp(deckBy[P.climb.from].y, deckBy[P.climb.to].y, k * k * (3 - 2 * k)); }
        P.eyeY = y + 1.62 + Math.sin(P.bob) * 0.012;
        camera.up.copy(UP);
        camera.position.set(P.x, P.eyeY, P.z);
        camera.rotation.set(P.pitch, P.yaw, 0, 'YXZ');
        fov = 76;
        shake = 0.012 * T.burn + (T.alarm > 0 ? 0.002 : 0);
      }
      const w = S.wall, fr = S.reduce ? 0.2 : 1;
      camera.rotateX(J.noise1(w * 13.1, 1) * shake * fr);
      camera.rotateY(J.noise1(w * 11.7, 3) * shake * fr);
      S.fov = fov;
      // a story's own set can be far bigger than the ship
      const clip = T.view !== 'cams' && T.view !== 'eyes' && X().viewClip ? X().viewClip() : null;
      camera.fov = fovFix(fov); camera.near = clip ? clip[0] : 0.05; camera.far = clip ? clip[1] : 6000;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
    }

    function wayMark() {
      const g = GOAL[T.step];
      if (!g || T.view !== 'eyes' || T.busy || P.climb) { ui.way(false); return; }
      const s = stBy[g.st];
      let name;
      if (s.deck === P.deck) { v1.set(s.face[0], s.face[1], s.face[2]); name = s.label.toUpperCase(); }
      else {
        const up = deckBy[s.deck].i > deckBy[P.deck].i, l = up ? linkUp(P.deck) : linkDown(P.deck);
        v1.set(l.x, deckBy[P.deck].y + (up ? 2.05 : 0.3), l.z - 0.25);
        name = up ? 'LADDER ▲' : 'LADDER ▼';
      }
      v1.applyMatrix4(camera.matrixWorldInverse);
      let x, y, edge = false;
      if (v1.z > -0.05) { x = v1.x > 0 ? 0.94 : 0.06; y = 0.45; edge = true; }
      else {
        v1.applyMatrix4(camera.projectionMatrix);
        x = v1.x * 0.5 + 0.5; y = 0.5 - v1.y * 0.5;
        const cx = J.clamp(x, 0.06, 0.94), cy = J.clamp(y, 0.16, 0.76);
        edge = cx !== x || cy !== y; x = cx; y = cy;
      }
      ui.way(true, x, y, name, edge);
    }

    function world(dt) {
      const ch = T.ch;
      sun.intensity = ch.sunLum * Math.PI;
      sun.position.copy(ch.sunDir).multiplyScalar(70).add(sun.target.position);
      sun.target.updateMatrixWorld();
      amb.intensity = ch.amb * (ch === CH.orbit ? J.sat(T.earth / 1.2) : 1);
      for (const b of ch.bodies) {
        if (b.kind === 'earth' && ch === CH.orbit) { b.ang = T.earth; b.spin = T.t * 0.012; }
        else if (b.kind === 'jupiter') b.spin = 0.4 + T.t * 0.004;
      }
      space.setView(camera);
      // A hull camera exposes for the sunlit ship, so its gain stays low and the stars all but vanish;
      // the planets are lifted to match. Eyes and cabin cameras ride the normal auto-gain.
      const outside = T.view === 'cams' && !ship.cams[T.cam].inside;
      const o = { outside, ring: null, expMax: outside ? J.clamp(1.7 / ch.sunLum, 0.42, 2.6) : T.busy === 'finale' || T.busy === 'ended' ? 1.5 : 2.6 };
      o.gain = outside ? 2.6 / o.expMax : 1.4;
      if (X() && X().world) X().world(dt, o);
      T.expMax = o.expMax;
      space.set({ sunDir: ch.sunDir, sunLum: ch.sunLum, bodies: ch.bodies, stars: 1, time: S.wall, gain: o.gain, ring: o.ring });
    }

    function hud(dt) {
      T.uiA += dt;
      if (T.uiA < 0.1) return;
      T.uiA = 0;
      const ch = T.ch, cams = T.view === 'cams', x0 = X();
      if (T.busy !== 'sleep') $('osd-count').textContent = T.countTxt || 'DAY ' + pad3(ch.day);
      const st = $('osd-state');
      const burning = T.busy === 'burn' && T.burn > 0.3;
      st.textContent = burning ? 'JUPITER BURN' : T.busy === 'sleep' ? 'TAPE CUT' : T.stateTxt || ch.state;
      st.className = burning ? 'hold' : T.stateCls || ch.cls;
      const snow = cams && x0 && x0.feed ? x0.feed(ship.cams[T.cam]) : 0;
      $('osd-cam').textContent = cams ? (snow > 0.9 ? ship.cams[T.cam].name.split(' \u00b7 ')[0] + ' \u00b7 NO SIGNAL' : ship.cams[T.cam].name) : T.view === 'eyes' ? 'HELMET CAM' : T.viewName;
      $('osd-mode').innerHTML = '<i class="dot"></i>REC';
      const sec = Math.floor(ch.clock + T.t) % 86400, h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s2 = sec % 60;
      $('osd-time').textContent = (h % 12 === 0 ? 12 : h % 12) + ':' + pad2(m) + ':' + pad2(s2) + (h < 12 ? ' AM' : ' PM');
      const t = Math.floor(T.t);
      $('osd-counter').textContent = Math.floor(t / 3600) + ':' + pad2(Math.floor(t / 60) % 60) + ':' + pad2(t % 60);
      $('osd-speed').textContent = burning || T.cut ? 'PLAY ×40' : 'SP';

      // prompts
      const x = X(), eyesV = T.view === 'eyes';
      const idle = !T.busy && !P.climb && !T.ended;
      T.near = idle && eyesV ? nearStation() : null;
      let useTxt = '';
      if (cams) useTxt = T.busy ? '' : 'Leave the cameras';
      else if (!eyesV) useTxt = T.leaveTxt;
      else if (T.near) useTxt = (x && x.useTxt && x.useTxt(T.near)) || (T.near.id === 'helm' && T.step === 'helm' ? 'Start the burn' : T.near.id === 'comms' && (T.step === 'comms1' || T.step === 'comms2') ? 'Answer comms' : USE[T.near.id] || T.near.label);
      ui.use(T.ended ? '' : useTxt);
      const lu = linkUp(P.deck), ld = linkDown(P.deck), l = lu || ld;
      const at = idle && eyesV && l && Math.hypot(P.x - l.x, P.z - l.z) < 0.66;
      ui.ladder(at && lu ? 'Up to ' + deckBy[lu.b].name.toLowerCase() : '', at && ld ? 'Down to ' + deckBy[ld.a].name.toLowerCase() : '');
      ui.showStick((idle && eyesV) || !!T.stick);
      ui.shipCams(cams && !T.busy);

      // what to do next
      if (T.busy === 'sleep' || T.ended) return;
      const g = GOAL[T.step];
      let h2 = '';
      const hx = x && x.hint ? x.hint(cams) : null;
      if (hx !== null && hx !== undefined) h2 = hx;
      else if (T.busy === 'burn') h2 = burning ? 'Burning for Jupiter · tape cut ×40' : 'Stand by';
      else if (T.busy === 'listen') h2 = 'Listening';
      else if (T.busy === 'finale') h2 = '';
      else if (cams) h2 = T.step === 'cams2' && !T.said.glint ? 'Find CAM A · FORWARD HULL · ' + (ui.coarse ? 'tap ◀ ▶' : 'keys [ and ]') : (ui.coarse ? 'Tap ◀ ▶ to change camera · pinch to zoom' : 'Keys [ and ] change camera · scroll to zoom · E leaves');
      else if (g) h2 = g.txt;
      ui.hint(h2, '');
    }

    // ------------------------------------------------------------ one step
    function update(dt) {
      S.wall += dt; S.frame++;
      T.t += dt;
      while (queue.length && queue[0].t <= S.wall) { const m = queue.shift(); if (m.text) say(m.who, m.text, 5.5, m.you); }
      ui.tickCaptions(dt);
      if (T.alarm > 0) { T.alarm -= dt; if (T.alarm <= 0) ship.lights.setAlarm(false); else if (Math.floor(T.alarm) !== Math.floor(T.alarm + dt)) sound.alarm(); }
      sequences(dt);
      move(dt);
      if (T.view === 'cams') { camsLogic(dt); showMe(ship.cams[T.cam].inside); }
      setCamera(dt);
      wayMark();
      world(dt);
      ship.update(dt, S.wall);
      const snd = { wind: 0, rain: 0, power: 0.1 + 0.65 * T.burn, srb: 0, dist: 0, onboard: true, air: 1, ff: false };
      if (X() && X().audio) X().audio(snd);
      sound.update(snd);
      T.glitch = Math.max(0, T.glitch - dt * 2.4);
      T.fade = J.damp(T.fade, T.fadeTo, T.fadeTo > T.fade ? 2.2 : 3.2, dt);
      hud(dt);
    }

    function render(dt) {
      const x = X(), cams = T.view === 'cams', own = !cams && T.view !== 'eyes';
      // a view the story owns can be a camera too, and can be shot inside the hull, outside it, or on a set of its own
      const eyes = cams || (own && x && x.tapeView && x.tapeView()) ? 0 : 1;
      const vi = own && x && x.viewInside ? x.viewInside() : null;
      const solo = vi && vi.isScene ? vi : null;                    // a set of the story's own, drawn instead of the ship
      const inside = vi !== null ? !!vi : T.view === 'eyes' || (cams && ship.cams[T.cam].inside);
      // a story can kill a camera's feed: nothing but static comes down the wire
      const snow = cams ? (x && x.feed ? x.feed(ship.cams[T.cam]) : 0) : own && x && x.viewSnow ? x.viewSnow() : 0;
      // back on Earth a story brings its own sky and weather, and the rain and fire that draw over them
      const sky = own && x && x.viewEnv ? x.viewEnv() : null;
      const glow = own && x && x.viewFx ? x.viewFx() : null;
      post.render({ scene: solo || scene, scene2: inside && !solo ? intScene : null, fx: glow, camera, env: sky || space, time: S.wall, dt, glitch: T.glitch * (S.reduce ? 0.3 : 1), ff: 0, vhs: 1 - eyes, eye: eyes, fade: T.fade, exposureBias: T.expBias || 1, exposureMax: T.expMax, snow });
    }

    function look(d) {
      const k = (S.fov * DEG) / Math.max(200, stage.clientHeight);
      if (T.view !== 'eyes') {
        camLook.touched = S.wall;
        camLook.yaw = J.clamp(camLook.yaw + d.dx * k, -0.6, 0.6);
        camLook.pitch = J.clamp(camLook.pitch + d.dy * k, -0.45, 0.45);
        return;
      }
      P.turn = null;
      P.yaw += d.dx * k;
      P.pitch = J.clamp(P.pitch + d.dy * k, -1.3, 1.3);
    }

    const E = {
      T, P, CH, GOAL, USE, V, UP, renderer, post, env, scene, space, sun, amb, ship, intScene, seatFigs, camera, camLook, sound, ui, S, queue,
      say, later, screen, setChapter, goStep, faceTo, enterCams, leaveCams, shipCam, stand, sit, placeCrew, showMe, seenBy, camIdx, ME, OT, MSV, deckBy, stBy,
      end: C.end,
    };
    for (const k in J.shipStories || {}) STORY[k] = J.shipStories[k](E);

    const api = {
      get active() { return T.active; },
      has(n) { return n === 2 || !!STORY[n]; },
      get story() { return X(); },
      start, stop, update, render, use, climb, shipCam, look,
      cam(c) { if (c === 'toggle' && T.view === 'cams' && !T.busy) leaveCams(); },
      zoom(fac) { if (T.view === 'cams') { camLook.touched = S.wall; camLook.zoom = J.clamp(camLook.zoom * fac, 0.12, 1); } },
      setQuality(q) { space.setQuality(q); },
      // for automated checks
      T, P, CH, space,
      goto(id) { const s = stBy[id]; P.deck = s.deck; P.x = s.x; P.z = s.z; P.climb = null; faceTo(s.face); P.yaw = P.turn.yaw; P.pitch = P.turn.pitch; P.turn = null; T.near = s; },
      chapter(name, step) { setChapter(CH[name]); if (step) goStep(step); },
    };
    return api;
  };
})();
