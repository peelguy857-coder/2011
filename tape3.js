/* Tape 3, Jupiter arrival. Nineteen months early, with Flight forty-three
   minutes away, the crew brakes into orbit on their own: you hold the burn on
   its mark with the stick. The orbit turns out to skim a ring that should be
   dust and is not. Then something knocks on the hatch, the ship's own keys are
   gone from their hook, and the ring starts to rise. Runs on the ship engine in
   tape2.js as a plug-in story. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;
  const pad4 = (n) => ('0000' + Math.round(n)).slice(-4);

  J.shipStories = J.shipStories || {};
  J.shipStories[3] = function (E) {
    const { T, P, CH, GOAL, V, UP, scene, ship, camera, camLook, sound, ui, S, say, later, screen, setChapter, goStep, stand, seenBy, camIdx, ME, OT, MSV } = E;
    const V3 = THREE.Vector3;
    const DV = 2860;

    // ------------------------------------------------------------ where things are
    const SUN = V(0.86, -0.38, 0.34);
    const JUP_IN = V(-1, 0.1, 0.05);              // inbound, where tape 2 left it
    const JUP = seenBy('array', 0.0, -0.85);      // in orbit: out past the hatch side
    const AX_IN = V(0.06, 1, 0.1);
    const AX = V(0.12, 1, 0.12);                  // the ring's pole: the ship rides just above the ring
    const AIM = { yaw: -0.1, pitch: 0.14 };       // where CAM B ends up when it pushes in
    const NEAR = seenBy('aft', Math.tan(AIM.pitch), -Math.tan(AIM.yaw));
    const jupIn = { kind: 'jupiter', dir: JUP_IN, ang: 0.27, spin: 0.4, axis: AX_IN };
    const PY = ship.hatch.y + 0.17;               // height of the round port in the hatch

    CH.arrive = {
      day: 141, date: 'DEC. 24 2011', clock: 5 * 3600 + 18 * 60, state: 'JUPITER · INBOUND', cls: 'bad',
      sunLum: 0.17, sunDir: SUN, amb: 0.004,
      bodies: [{ kind: 'europa', dir: V(-0.9, 0.36, 0.25), ang: 0.0035, spin: 0 }, jupIn, { kind: 'io', dir: V(-0.93, 0.02, -0.37), ang: 0.006, spin: 0 }],
      ring: { r1: 1.5, r2: 2.3, lum: 0.55, spark: 0.5 },
      crew() { stand('fe', 'mid', -0.8, 0.85, -1, -0.55); stand('ms', 'mid', -0.8, -0.85, -1, 0.55); },
      screens() {
        screen('helm', ['CAPTURE BURN', 'ARMED · WAITING', 'DV  0000 / ' + DV + ' M/S'], '#ffb84a');
        screen('comms', ['COMMS', 'DELAY 43 MIN', 'FLIGHT · 1 MESSAGE'], '#7dffa0');
      },
    };
    CH.jorbit = {
      day: 142, date: 'DEC. 25 2011', clock: 41 * 60, state: 'JUPITER ORBIT', cls: 'hold',
      sunLum: 0.17, sunDir: SUN, amb: 0.02,
      bodies: [{ kind: 'europa', dir: seenBy('fwd', 0.3, -0.2), ang: 0.005, spin: 0 }, { kind: 'jupiter', dir: JUP, ang: 0.5, spin: 0.4, axis: AX }, { kind: 'io', dir: seenBy('array', 0.22, 0.42), ang: 0.011, spin: 1 }],
      ring: { r1: 1.5, r2: 2.3, lum: 1, spark: 1 },
      crew() { stand('fe', 'mid', -0.55, 0.72, 0.4, 1); stand('ms', 'mid', 0.68, -0.48, 1, 0.3); },
      screens() {
        screen('helm', ['NAV · JUPITER ORBIT', 'ALT ABOVE RING  20 KM', 'ENGINE SAFE'], '#7dffa0');
        screen('comms', ['COMMS', 'DELAY 43 MIN', 'NO TRAFFIC'], '#7dffa0');
      },
    };

    GOAL.a_helm = { st: 'helm', txt: 'Go to the HELM and start the capture burn' };
    GOAL.b_cams = { st: 'cams', txt: 'In orbit · look at the gold line on the CAMERAS' };
    GOAL.c_comms = { st: 'comms', txt: 'The signal is back · go to COMMS' };
    GOAL.d_hatch = { st: 'hatch', txt: 'Something knocked · go to the HATCH on the flight deck' };
    GOAL.e_helm = { st: 'helm', txt: 'Get to the HELM · break orbit' };

    // ------------------------------------------------------------ the keys
    let keys = null, portLight = null;
    const tmp = new V3(), tmp2 = new V3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    function build() {
      if (keys) return;
      keys = J.buildKeys({ count: 220 });
      const cb = ship.cams[camIdx('aft')];
      const d = new V3().subVectors(cb.look, cb.pos).normalize();
      const r = new V3().crossVectors(d, cb.up).normalize(), u = new V3().crossVectors(r, d);
      keys.scatter((it, i, rnd) => {
        if (i < 16) {
          // the stragglers close under the ship, where the aft camera pushes in
          const dist = 24 + 44 * rnd();
          it.home.copy(NEAR).multiplyScalar(dist).addScaledVector(r, (rnd() - 0.5) * dist * 0.2).addScaledVector(u, (rnd() - 0.5) * dist * 0.16).add(cb.pos);
          it.len = 0.9 + 0.8 * rnd();
        } else {
          const dist = 70 + 620 * rnd() * rnd();
          tmp.copy(d).addScaledVector(u, -0.1 + 0.85 * rnd()).addScaledVector(r, (rnd() - 0.5) * 1.8).normalize();
          it.home.copy(tmp).multiplyScalar(dist).add(cb.pos);
          it.len = 0.9 + 1.5 * rnd();
        }
      });
      keys.target.copy(cb.pos).addScaledVector(d, 2.5);
      scene.add(keys.group);
      // what the cabin light throws out through the port
      portLight = new THREE.PointLight(0xffe2b8, 0, 7, 2);
      portLight.position.set(ship.hatch.x - 0.15, PY, 0);
      scene.add(portLight);
    }
    // the port's own frame: where its camera sits, and out / right / up from there
    const PC = new V3(ship.hatch.x - 0.12, PY, 0);
    const PF = new V3(ship.hatch.x - 10, PY - 1.2, -1.6).sub(PC).normalize();
    const PR = new V3().crossVectors(PF, UP).normalize(), PU = new V3().crossVectors(PR, PF);
    const mb = new THREE.Matrix4(), bx = new V3(), by = new V3(), bz = new V3(), ax = new V3(), fc = new V3(), ctr = new V3();
    const inPort = (out, r, u, f) => out.copy(PC).addScaledVector(PR, r).addScaledVector(PU, u).addScaledVector(PF, f);
    // a key with its length along `axis` and its flat side turned to `face`
    function orient(out, axis, face) {
      by.copy(axis).normalize();
      bz.copy(face).addScaledVector(by, -face.dot(by)).normalize();
      bx.crossVectors(by, bz);
      return out.setFromRotationMatrix(mb.makeBasis(bx, by, bz));
    }
    function reset() {
      T.push = 0; T.seen = 0; T.knockAt = 0;
      ui.port(false);
      jupIn.ang = 0.27;
      CH.jorbit.ring.lum = 1;
      if (!keys) return;
      keys.pull = 0; keys.group.visible = false; keys.hero.visible = false; portLight.intensity = 0;
    }
    function knock(v) {
      for (let k = 0; k < 3; k++) { sound.tone(88, 0.13, 0.5 * v, k * 0.44, 'sine'); sound.burst(k * 0.44, 0.05, 0.22 * v, 260); }
    }

    // ------------------------------------------------------------ start
    function start() {
      build();
      T.stat = { burn: 0, on: 1 };
      P.deck = 'mid'; P.x = -0.7; P.z = 0.12; P.yaw = Math.PI / 2; P.pitch = 0;
      ship.lights.setLevel(0.6);
      setChapter(CH.arrive);
      goStep('a_helm');
      later(1.2, 'FLIGHT', 'Odyssey, Flight. This was sent forty-three minutes ago. If tracking is right, you get one chance to brake into orbit. It is your call.');
      later(9.5, OT(), 'You heard Flight. ' + ME().short + ', take the helm. We brake here or we fall past.');
    }

    // ------------------------------------------------------------ stations
    function use(s, me) {
      if (s.id === 'helm') {
        if (T.step === 'a_helm') startCapture();
        else if (T.step === 'e_helm') startFinale();
        else say(me.tag, T.ch === CH.jorbit ? 'Engine is safe. Keys are on their hook.' : 'Helm is waiting on us.', 4.5, true);
        return true;
      }
      if (s.id === 'comms') {
        if (T.step === 'c_comms') startListen();
        else say('COMMS', 'Delay to Earth is forty-three minutes each way. Nothing new from Flight.', 4.5);
        return true;
      }
      if (s.id === 'hatch') {
        if (T.step === 'd_hatch') startPort();
        else say(me.tag, T.step === 'e_helm' ? 'The lock is turning. I am not looking again.' : 'Hatch is sealed and locked.', 4, true);
        return true;
      }
      if (s.id === 'window') { say(me.tag, T.ch === CH.jorbit ? 'It fills the window. The ring comes right up under us.' : 'Jupiter. Bigger every minute.', 4.5, true); return true; }
      if (s.id === 'bunk') { say(me.tag, 'Nobody is sleeping tonight.', 4, true); return true; }
      if (s.id === 'galley') { say(me.tag, 'Not hungry.', 3, true); return true; }
      return false;
    }
    function useTxt(s) {
      if (s.id === 'helm') return T.step === 'a_helm' ? 'Start the capture burn' : T.step === 'e_helm' ? 'Start the engine' : '';
      if (s.id === 'comms' && T.step === 'c_comms') return 'Listen at comms';
      if (s.id === 'hatch' && T.step !== 'd_hatch') return 'Check the hatch';
      return '';
    }

    function startCapture() {
      E.queue.length = 0;
      T.busy = 'capture'; T.seq = { t: 0, mark: {}, dv: 0, ex: 0, ey: 0, px: 0, py: 0, off: 0, warn: -9, on: 0, n: 0, burnT: 0, cut: 0 };
      T.stick = true; T.stateTxt = 'CAPTURE BURN'; T.stateCls = 'hold';
      say(ME().tag, 'Capture burn is armed. Three. Two. One.', 3.2, true);
      for (let k = 0; k < 3; k++) sound.tone(660, 0.08, 0.05, 0.5 + k * 0.8);
    }
    function startListen() {
      T.busy = 'listen3'; T.seq = { t: 0, mark: {} };
      for (let k = 0; k < 3; k++) sound.tone(1180, 0.5, 0.09, k * 1.1);
      say('COMMS', 'Same carrier as October. Three pulses, eleven seconds apart.', 5);
    }
    function startPort() {
      E.queue.length = 0;
      T.view = 'port'; T.busy = 'port'; T.seq = { t: 0, mark: {} };
      T.viewName = 'HATCH PORT'; T.leaveTxt = '';
      camLook.yaw = camLook.pitch = 0; camLook.zoom = 1;
      T.glitch = 0.4;
      ui.port(true);
      keys.hero.visible = true;
      say(ME().tag, 'There is one right outside the port. A key. As long as my arm.', 5, true);
    }
    function startFinale() {
      E.queue.length = 0;
      T.busy = 'fin3'; T.seq = { t: 0, mark: {} };
      screen('helm', ['ENGINE START', 'KEY NOT FOUND', 'INSERT KEY'], '#ff705c');
      sound.alarm();
      say(ME().tag, 'The engine wants its key. The hook is empty. Our keys are gone.', 5.5, true);
    }

    function seq(dt, q, once) {
      const me = ME();
      if (T.busy === 'capture') {
        const burning = q.t > 3 && q.dv < DV;
        T.burn = J.damp(T.burn, burning ? 1 : 0, burning ? 4 : 2.5, dt);
        if (once('ign', 3)) { sound.tone(990, 0.2, 0.05); say(OT(), 'Ignition. Keep her on the mark.', 4); }
        let on = true;
        if (burning) {
          q.burnT += dt;
          // the engine pushes the nose off the mark; the stick pulls it back
          const mv = ui.move();
          q.px = J.damp(q.px, J.clamp(mv.x - (mv.turn || 0), -1, 1) * 1.25, 7, dt);
          q.py = J.damp(q.py, J.clamp(mv.y, -1, 1) * 1.25, 7, dt);
          const a = J.smooth(0, 4, q.burnT) * 1.7, b = q.burnT;
          q.ex = a * (0.62 * Math.sin(b * 0.55 + 0.4) + 0.38 * Math.sin(b * 1.37 + 2.0)) + q.px;
          q.ey = a * (0.62 * Math.cos(b * 0.47 + 1.1) + 0.38 * Math.sin(b * 1.13 + 0.3)) + q.py;
          on = Math.hypot(q.ex, q.ey) <= 1;
          q.dv = Math.min(DV, q.dv + (DV / 20) * (on ? 1 : 0.42) * dt);
          q.n += dt; if (on) q.on += dt;
          q.off = on ? 0 : q.off + dt;
          if (q.off > 1.6 && q.t - q.warn > 7) { q.warn = q.t; say(OT(), 'You are off the mark. Pull it back in.', 3.5); }
          const f = q.dv / DV;
          jupIn.ang = 0.27 + 0.13 * f;
          if (Math.floor(q.t * 5) !== Math.floor((q.t - dt) * 5)) screen('helm', ['CAPTURE BURN', on ? 'ON THE MARK' : 'OFF THE MARK', 'DV  ' + pad4(q.dv) + ' / ' + DV + ' M/S'], on ? '#ffb84a' : '#ff705c');
          if (f > 0.5 && !q.mark.half) { q.mark.half = true; say(MSV(), 'Halfway. Radiation count is climbing.', 4); }
          if (q.dv >= DV) {
            q.cut = q.t;
            T.stat.burn = q.burnT; T.stat.on = q.n > 0 ? q.on / q.n : 1;
            T.stick = false;
            screen('helm', ['CAPTURE BURN', 'SHUTDOWN', 'DV  ' + DV + ' / ' + DV + ' M/S'], '#7dffa0');
            say(me.tag, 'Shutdown.', 2.5, true);
            later(2.6, OT(), 'That is capture. We are in orbit around Jupiter.');
          }
        }
        if (q.t > 2 && !q.cut) ui.align(true, { title: 'Capture burn', dot: [q.ex, q.ey], pull: [q.px, q.py], dv: 'DV ' + Math.round(q.dv) + ' m/s', frac: q.dv / DV, on });
        if (q.cut) {
          const c = q.t - q.cut;
          if (c > 1.4) ui.align(false);
          if (c > 6 && !q.mark.fade) { q.mark.fade = true; T.fadeTo = 0; T.cut = true; }
          if (c > 7.8) {
            setChapter(CH.jorbit);
            T.busy = null; T.seq = null; T.burn = 0; T.cut = false; T.fadeTo = 1; T.glitch = 1; sound.glitch();
            T.stateTxt = null; T.stateCls = null;
            ship.lights.setLevel(0.85);
            goStep('b_cams');
            later(1.4, OT(), 'Nineteen hours on and the orbit is holding. Somebody tell me what that gold line is. Cameras, mid deck.');
          }
        }
      } else if (T.busy === 'listen3') {
        if (once('rng', 5.5)) { screen('comms', ['COMMS', 'CONTACT · ALGO', 'RANGE  0000 M'], '#ff705c'); say(MSV(), 'Bearing is all around us. Range reads zero.', 4.5); }
        if (once('hull', 10.5)) say(OT(), 'Zero is the hull.', 3);
        if (once('k1', 13.5)) { knock(1); T.glitch = 0.3; ship.keys.visible = false; }
        if (once('who', 15.6)) say(me.tag, 'That came from the hatch.', 3.5, true);
        if (q.t > 18.5) { T.busy = null; T.seq = null; T.stateTxt = 'CONTACT · HULL'; T.stateCls = 'bad'; goStep('d_hatch'); T.knockAt = S.wall + 7; }
      } else if (T.busy === 'port') {
        // the key drifts in broadside, turns its teeth to the hull, and goes for the lock
        const h = keys.hero, t = q.t, LEN = 0.78;
        const drift = J.smooth(0, 5.5, t), turn = J.smooth(5.2, 9.6, t), lunge = J.smooth(10.9, 11.5, t);
        inPort(ctr, -1.35 + 1.35 * drift + 0.1 * turn + 0.05 * Math.sin(t * 0.53), 0.14 - 0.12 * drift + 0.04 * Math.sin(t * 0.7), 2.9 - 1.05 * drift - 0.45 * turn);
        const a = 0.9 + 0.2 * t;
        ax.set(0, 0, 0).addScaledVector(PU, Math.cos(a)).addScaledVector(PR, Math.sin(a)).addScaledVector(PF, -0.15);
        fc.copy(PF).multiplyScalar(-1).addScaledVector(PR, 0.45 * Math.sin(t * 0.8));
        orient(qa, ax, fc);
        inPort(tmp, 1.05, -0.5, -0.1).sub(ctr).normalize();     // from the key to the lock, beside the port
        orient(qb, tmp, fc.copy(PF).multiplyScalar(-1));
        h.quaternion.copy(qa).slerp(qb, turn);
        ctr.addScaledVector(tmp, 1.25 * lunge);
        h.scale.setScalar(LEN);
        h.position.copy(ctr).addScaledVector(tmp2.set(0, 1, 0).applyQuaternion(h.quaternion), -0.5 * LEN);
        portLight.intensity = 5;
        if (once('no', 5.5)) say(OT(), 'Do not open that hatch.', 3.2);
        if (once('lock', 8.4)) say(me.tag, 'It is not waiting for me to. It is turning to the lock.', 4.5, true);
        if (once('go', 11.25)) { sound.burst(0, 0.5, 0.4, 1900); sound.tone(140, 0.4, 0.3, 0, 'sawtooth'); T.glitch = 1; T.alarm = 7; ship.lights.setAlarm(true); }
        if (t > 11.95) {
          T.view = 'eyes'; T.busy = null; T.seq = null; T.viewName = '';
          ui.port(false);
          h.visible = false; portLight.intensity = 0;
          T.glitch = 1; sound.glitch();
          goStep('e_helm');
          screen('helm', ['NAV · JUPITER ORBIT', 'HULL CONTACT · HATCH', 'START ENGINE TO BREAK ORBIT'], '#ff705c');
          say(OT(), 'Helm. Now. Break orbit.', 3.5);
          later(4, MSV(), 'It is in the lock. I can hear it turning.');
        }
      } else if (T.busy === 'fin3') {
        if (once('who', 6)) say(OT(), 'Then who has them?', 3);
        if (once('cam', 9)) {
          T.view = 'cams'; T.cam = camIdx('aft'); camLook.yaw = camLook.pitch = 0; camLook.zoom = 1;
          ui.setEyes(false);
          T.glitch = 0.9; sound.glitch();
          T.stateTxt = 'CONTACT'; T.stateCls = 'bad';
          say(MSV(), 'CAM B. They are coming up off the ring. All of them.', 5);
        }
        if (q.t > 9) { keys.pull = J.sat((q.t - 9) / 8.2); CH.jorbit.ring.lum = 1 + 1.6 * keys.pull; }
        if (once('knock', 14)) knock(1.3);
        if (once('fade', 16.6)) { T.fadeTo = 0; T.glitch = 1; sound.glitch(); }
        if (q.t > 18.4 && !T.ended) {
          T.ended = true; T.busy = 'ended';
          const st = T.stat;
          E.end({
            title: 'Contact', sub: 'Tape 3 of 5 · Ends 25 Dec 2011',
            stats: [['Capture burn', Math.round(st.burn) + ' s · ' + (st.on > 0.85 ? 'clean' : st.on > 0.6 ? 'ragged' : 'barely')], ['Orbit', '20 km above the ring'], ['The ring', 'Keys'], ['Ship’s keys', 'Missing']],
            text: 'OSA has never said what Odyssey 9 found in orbit around Jupiter. The last frames of this tape show the ring leaving its orbit.',
            stamp: 'Do not duplicate', button: 'Rewind the tape',
            next: J.shipStories[4] ? 'Tape 4 of 5, the Keys, is ready to play.' : 'Tape 4 of 5, the Keys, is still being restored.', nextTape: J.shipStories[4] ? 4 : 0,
          });
        }
      }
    }

    // ------------------------------------------------------------ the camera wall
    function cams(dt, c) {
      if (T.step !== 'b_cams' || T.said.keys) return;
      const me = ME();
      if (!c.inside) T.camsT = (T.camsT || 0) + dt;
      if (T.camsT > 2.5 && !T.said.ring) { T.said.ring = true; say(MSV(), 'Jupiter has a ring. It is meant to be dust, too thin to see. This one shines.', 6); }
      if (T.camsT > 9 && !T.said.push) {
        T.said.push = true; T.push = 0.001;
        say(OT(), 'Put CAM B on it and push in.', 3.5);
        if (c.id !== 'aft') { T.cam = camIdx('aft'); camLook.yaw = camLook.pitch = 0; camLook.zoom = 1; T.glitch = 0.5; sound.click(); }
      }
      if (!T.push) return;
      T.push += dt;
      if (c.id !== 'aft') return;
      // the camera pushes in by itself unless you are working it
      if (S.wall - camLook.touched > 1.5) {
        camLook.zoom = J.damp(camLook.zoom, 0.2, 0.9, dt);
        camLook.yaw = J.damp(camLook.yaw, AIM.yaw, 1.3, dt);
        camLook.pitch = J.damp(camLook.pitch, AIM.pitch, 1.3, dt);
      }
      if (camLook.zoom < 0.36 && Math.abs(camLook.yaw - AIM.yaw) < 0.12 && Math.abs(camLook.pitch - AIM.pitch) < 0.1) T.seen += dt;
      if (T.seen > 1.8) {
        T.said.keys = true; T.glitch = 0.7; sound.glitch();
        say(me.tag, 'Those are keys.', 3, true);
        later(3.2, OT(), 'Say again.');
        later(5.2, me.tag, 'Keys. Door keys, gold ones. The whole ring is keys.', true);
        later(10.5, 'COMMS', 'Carrier tone on the deep space band. Three pulses. It is loud.');
        T.seq = { t: 0, after: 10.5, fn() { goStep('c_comms'); T.said.keys = true; screen('comms', ['COMMS', 'UNKNOWN CARRIER', 'SIGNAL  +41 DB'], '#ffb84a'); for (let k = 0; k < 3; k++) sound.tone(1180, 0.5, 0.07, k * 1.1); } };
      }
    }

    function viewCam(cam, look) {
      cam.up.copy(UP);
      cam.position.set(ship.hatch.x - 0.12, PY, 0);
      cam.lookAt(tmp2.set(ship.hatch.x - 10, PY - 1.2, -1.6));
      cam.rotateY(look.yaw * 0.5); cam.rotateX(look.pitch * 0.5);
      return 60;
    }

    function world(dt, o) {
      o.ring = T.ch.ring || null;
      if (T.view === 'port') { o.expMax = 1.5; o.gain = 2.2; }
      if (T.step === 'd_hatch' && !T.busy && T.knockAt && S.wall > T.knockAt) { knock(0.8); T.knockAt = S.wall + 11; T.glitch = Math.max(T.glitch, 0.15); }
      if (!keys) return;
      const vis = T.ch === CH.jorbit;
      keys.group.visible = vis;
      if (vis) keys.update(S.wall);
    }

    function hint(cams) {
      const q = T.seq;
      if (T.busy === 'capture') return q.cut ? '' : q.t < 3 ? 'Stand by' : ui.coarse ? 'Left thumb pulls the dot · keep it in the ring' : 'W A S D pull the dot · keep it in the ring';
      if (T.busy === 'listen3') return 'Listening';
      if (T.busy === 'port') return 'At the hatch port';
      if (T.busy === 'fin3') return '';
      if (cams && T.step === 'b_cams' && T.said.push && !T.said.keys) return ship.cams[T.cam].id === 'aft' ? 'CAM B · pushing in on the ring' : 'Find CAM B · AFT HULL · ' + (ui.coarse ? 'tap ◀ ▶' : 'keys [ and ]');
      return null;
    }

    return { start, reset, use, useTxt, seq, cams, firstCam: () => (T.step === 'b_cams' ? 'aft' : 'array'), viewCam, world, hint, leaveView() {}, get keys() { return keys; } };
  };
})();
