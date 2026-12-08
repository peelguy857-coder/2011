/* Tape 4, the Keys. Minutes after tape 3 ends. One key is in the hatch lock
   and turning: you hold the latch while the deadbolt goes in. Then they go
   for the cameras, one lens at a time, and the next place you find them is
   inside, coming up through the propulsion bay. They hurt nobody. They do what
   keys do: they open things, and they start things. The tape ends with the
   engine running and every seat on the flight deck taken. Runs on the ship
   engine in tape2.js as a plug-in story. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;

  J.shipStories = J.shipStories || {};
  J.shipStories[4] = function (E) {
    const { T, P, CH, GOAL, V, UP, scene, intScene, ship, camLook, sound, ui, S, say, later, screen, setChapter, goStep, stand, placeCrew, seenBy, camIdx, ME, OT, MSV, deckBy } = E;
    const V3 = THREE.Vector3, D = J.RocketDim;
    const y0 = deckBy.lower.y, y2 = deckBy.flight.y;
    const rnd = J.rng(4011);

    // ------------------------------------------------------------ who is who
    // the lead voice, the one on the cameras, and the one who built the ship: none of them is you
    const idA = () => (S.who === 'cdr' ? 'plt' : 'cdr');
    const idB = () => (S.who === 'ms' ? 'fe' : 'ms');
    const idC = () => J.CREW.find((c) => c.id !== S.who && c.id !== idA() && c.id !== idB()).id;
    const CV = () => J.crewById(idC()).tag;

    // ------------------------------------------------------------ where things are
    const SUN = V(0.86, -0.38, 0.34);
    const JUP = seenBy('array', 0.0, -0.85);
    const AX = V(0.12, 1, 0.12);
    const K = {};                                  // this tape's own state

    CH.siege = {
      day: 142, date: 'DEC. 25 2011', clock: 46 * 60, state: 'CONTACT · HULL', cls: 'bad',
      sunLum: 0.17, sunDir: SUN, amb: 0.02,
      bodies: [{ kind: 'europa', dir: seenBy('fwd', 0.3, -0.2), ang: 0.005, spin: 0 }, { kind: 'jupiter', dir: JUP, ang: 0.5, spin: 0.4, axis: AX }, { kind: 'io', dir: seenBy('array', 0.22, 0.42), ang: 0.011, spin: 1 }],
      ring: { r1: 1.5, r2: 2.3, lum: 1.5, spark: 1 },
      crew() {
        if (K.gone) { stand(idA(), 'lower', 0.8, -0.1, -1, 0.4); stand(idB(), 'lower', -0.85, -0.4, 1, 0.6); stand(idC(), 'lower', 0.2, 0.95, -0.2, -1); return; }
        stand(idA(), 'flight', 1.25, -0.05, -1, 0.05);      // across the deck, watching the hatch
        stand(idB(), 'mid', 0.68, -0.48, 1, 0.3);           // at comms
        if (K.below) stand(idC(), 'lower', 0.2, 0.95, -0.2, -1);
        else stand(idC(), 'flight', -1.45, -1.0, -0.5, 0.9); // beside the hatch, a hand on the deadbolt
      },
      screens() {
        screen('helm', ['ENGINE START', 'KEY NOT FOUND', 'INSERT KEY'], '#ff705c');
        screen('comms', ['COMMS', 'CONTACT · ALGO', 'RANGE  0000 M'], '#ff705c');
      },
    };

    GOAL.a_hatch = { st: 'hatch', txt: 'It is turning the lock · go to the HATCH and hold the latch' };
    GOAL.b_cams = { st: 'cams', txt: 'They moved · find them on the CAMERAS' };
    GOAL.c_plate = { st: 'plate', txt: 'Go down to the LOWER DECK · shut the propulsion bay plate' };
    GOAL.d_helm = { st: 'helm', txt: 'They went up · get to the HELM' };

    // ------------------------------------------------------------ the keys
    let xk = null;                 // the ones outside
    const vis = [];                // four that come inside
    let ign = null;                // the one in the start lock
    const tmp = new V3(), tmp2 = new V3(), ctr = new V3(), ax = new V3(), fc = new V3(), nn = new V3();
    const cd = new V3(), cr = new V3(), cu = new V3();
    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qFlip = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), Math.PI), qSpin = new THREE.Quaternion();
    const mb = new THREE.Matrix4(), bx = new V3(), by = new V3(), bz = new V3();
    // a key with its length along `axis` and its flat side turned to `face`
    function orient(out, axis, face) {
      by.copy(axis).normalize();
      bz.copy(face).addScaledVector(by, -face.dot(by));
      if (bz.lengthSq() < 1e-6) bz.set(by.y, by.z, by.x).addScaledVector(by, -(by.x * by.y + by.y * by.z + by.z * by.x));
      bz.normalize();
      bx.crossVectors(by, bz);
      return out.setFromRotationMatrix(mb.makeBasis(bx, by, bz));
    }
    function camBasis(c) {
      cd.subVectors(c.look, c.pos).normalize();
      cr.crossVectors(cd, c.up || UP).normalize();
      cu.crossVectors(cr, cd);
    }
    const hullR = (y) => (y >= D.smY1 ? 0.55 + (D.smR - 0.55) * Math.pow(Math.max(0, Math.cos((J.clamp((y - D.smY1) / (D.cmY1 - D.smY1), 0, 1) * Math.PI) / 2)), 0.8) : y >= D.adY1 ? D.smR : y >= D.s2Y1 ? D.s2R + ((D.smR - D.s2R) * (y - D.s2Y1)) / (D.adY1 - D.s2Y1) : D.s2R);

    const VLEN = 0.55;                                               // the ones inside are as long as a forearm
    const HOVER = [new V3(0.15, y0 + 1.5, 0.78), new V3(0.88, y0 + 1.32, 0.22), new V3(-0.7, y0 + 1.72, 0.95), new V3(0.98, y0 + 1.82, -0.3)];
    const HELM = [new V3(-0.44, y2 + 1.52, 1.5), new V3(0.44, y2 + 1.6, 1.5), new V3(-0.6, y2 + 1.78, 0.28), new V3(0.6, y2 + 1.84, 0.3)];
    const SEAT = ['cdr', 'plt', 'fe', 'ms'].map((id) => { const p = ship.seats[id].pos; return new V3(p.x, p.y + 0.09, p.z + 0.84 - VLEN / 2); });
    const LOCK = new V3(-0.24, y2 + 0.98, 1.74);                     // the guarded start switch on the helm console
    const ILEN = 0.26;

    function build() {
      if (xk) return;
      xk = J.buildKeys({ count: 150 });
      xk.scatter((it, i, r) => {
        if (i < 46) {
          // lying on the hull like something that landed there
          const y = i < 30 ? 48 + 13.6 * r() : 62.5 + 4 * r();
          const a = (r() - 0.5) * 2.7, R = hullR(y) + 0.05, b = r() * 6.283;
          nn.set(Math.cos(a), 0, Math.sin(a));
          ax.set(-Math.sin(a) * Math.sin(b), Math.cos(b), Math.cos(a) * Math.sin(b));
          it.len = 0.7 + 0.7 * r();
          it.home.set(nn.x * R, y, nn.z * R).addScaledVector(ax, -it.len / 2);
          orient(it.q0, ax, nn); it.rate = 0; it.ph = 0;
        } else if (i < 60) {
          // standing on the solar arrays, teeth to the cells
          const s = i < 53 ? 1 : -1;
          it.len = 0.5 + 0.5 * r();
          ax.set(-1, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3).normalize();
          it.home.set(0.03, 60.1 + (r() - 0.5) * 1.7, s * (1.3 + 5.6 * r())).addScaledVector(ax, -it.len);
          orient(it.q0, ax, nn.set(0, r() - 0.5, r() - 0.49)); it.rate = 0; it.ph = 0;
        } else {
          it.len = 0.8 + 0.9 * r();
          it.home.set(3.2 + 26 * r() * r(), 44 + 30 * r(), (r() - 0.5) * 30);
          it.rate *= 0.6;
        }
      });
      scene.add(xk.group);
      const mat = new THREE.MeshStandardMaterial({ color: 0xf0b838, metalness: 0.6, roughness: 0.34, emissive: 0x8a5a08, emissiveIntensity: 0.5 });
      const geo = J.keyGeometry(true);
      for (let i = 0; i < 4; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.scale.setScalar(VLEN); m.visible = false; m.userData.c = new V3(); m.userData.fresh = true;
        intScene.add(m); vis.push(m);
      }
      ign = new THREE.Mesh(geo, mat);
      ign.scale.setScalar(ILEN); ign.visible = false;
      ign.position.set(LOCK.x, LOCK.y + ILEN * 0.86, LOCK.z);
      intScene.add(ign);
    }

    function reset() {
      Object.assign(K, { dead: {}, watch: {}, lost: 0, insideAt: 0, inside: false, inE: 0, phase: 'none', kT: 0, engine: false, below: false, gone: false, snow: 0, snowCam: '', knockAt: 0, jingleAt: 0, ignA: 0, ignTo: 0, burnTo: 0, slips: 0, held: 0, fin: -1 });
      if (!xk) return;
      xk.group.visible = false; xk.hero.visible = false;
      for (const m of vis) { m.visible = false; m.userData.fresh = true; }
      ign.visible = false;
    }
    function knock(v) {
      for (let k = 0; k < 3; k++) { sound.tone(88, 0.13, 0.5 * v, k * 0.44, 'sine'); sound.burst(k * 0.44, 0.05, 0.22 * v, 260); }
    }

    // ------------------------------------------------------------ start
    function start() {
      build();
      P.deck = 'flight'; P.x = 0.05; P.z = 0.95; P.yaw = Math.PI / 2; P.pitch = -0.05;
      ship.keys.visible = false;
      ship.lights.setLevel(0.85); ship.lights.setAlarm(true);
      setChapter(CH.siege);
      goStep('a_hatch');
      K.knockAt = S.wall + 4;
      const me = ME();
      later(0.8, OT(), 'It is in the lock and it is turning. ' + me.short + ', get on that hatch and hold the latch.');
      later(6.6, CV(), 'I am putting the deadbolt in. I need that latch held still.');
    }

    // ------------------------------------------------------------ stations
    function use(s, me) {
      if (s.id === 'hatch') {
        if (T.step === 'a_hatch') startLatch();
        else say(me.tag, 'Deadbolt is holding. The lock is still turning behind it.', 4.5, true);
        return true;
      }
      if (s.id === 'plate') {
        if (T.step === 'c_plate') startPlate();
        else say(me.tag, ship.plate.visible ? 'It is open. It was never open.' : 'Propulsion bay. Shut, for what that is worth.', 4, true);
        return true;
      }
      if (s.id === 'helm') {
        if (T.step === 'd_helm') startHelm();
        else say(me.tag, 'The engine wants its key. We do not have it.', 4, true);
        return true;
      }
      if (s.id === 'comms') { say('COMMS', K.inside ? 'Carrier source is inside the hull.' : 'Carrier tone on every band. Range zero.', 4.5); return true; }
      if (s.id === 'window') { say(me.tag, 'Gold. The window is full of them.', 4, true); return true; }
      if (s.id === 'bunk') { say(me.tag, 'Not now.', 3, true); return true; }
      if (s.id === 'galley') { say(me.tag, 'Not now.', 3, true); return true; }
      return false;
    }
    function useTxt(s) {
      if (s.id === 'hatch') return T.step === 'a_hatch' ? 'Hold the latch' : 'Check the hatch';
      if (s.id === 'plate') return T.step === 'c_plate' ? 'Shut the plate' : 'Propulsion bay plate';
      if (s.id === 'helm') return T.step === 'd_helm' ? 'Take the helm' : 'Helm';
      return '';
    }

    function startLatch() {
      E.queue.length = 0;
      T.busy = 'latch'; T.seq = { t: 0, mark: {}, x: 0, u: 0, hold: 0, out: false, warn: -9, next: 0.8, el: 9, len: 0, dir: 1, force: 0, done: 0 };
      T.stick = true;
      say(ME().tag, 'I have the latch.', 2.5, true);
    }
    function startPlate() {
      E.queue.length = 0;
      T.busy = 'plate'; T.seq = { t: 0, mark: {} };
      say(ME().tag, 'Shutting it.', 2, true);
    }
    function engineStart() {
      if (K.engine) return;
      K.engine = true; K.ignTo = Math.PI / 2; K.burnTo = 0.42;
      ign.visible = true;
      screen('helm', ['ENGINE START', 'KEY ACCEPTED', 'BURN ARMED'], '#ffb84a');
      sound.tone(150, 0.6, 0.28, 0, 'sawtooth'); sound.burst(0, 0.7, 0.3, 480);
      T.glitch = Math.max(T.glitch, 0.6);
      ship.lights.setAlarm(true);
      T.stateTxt = 'ENGINE START'; T.stateCls = 'bad';
      say(OT(), 'They are at the helm. One of them is in the start lock.', 4.5);
      later(4.8, CV(), 'Engine is starting. Nobody touched it.');
    }
    function startHelm() {
      engineStart();
      E.queue.length = 0;
      K.phase = 'helm'; K.kT = 99;
      K.below = true; placeCrew();
      T.busy = 'helm4'; T.seq = { t: 0, mark: {}, ex: 0, ey: 0, px: 0, py: 0, pod: 0, on: 0, off: 0, warn: -9, alt: 20, done: 0 };
      T.stick = true;
      say(ME().tag, 'There is a key in the start lock and it is not ours. I am on the stick.', 5, true);
    }
    function startFinale() {
      E.queue.length = 0;
      T.busy = 'fin4'; T.seq = { t: 0, mark: {} };
      T.fadeTo = 0;
    }

    function seq(dt, q, once) {
      const me = ME();
      if (T.busy === 'latch') {
        if (!q.done) {
          // the key outside works the lock in jerks: a second of torque one way, a rest, now and then the other way
          q.el += dt;
          if (q.el > q.len + q.rest || q.el > 8) {
            q.el = 0; q.dir = rnd() < 0.7 ? 1 : -1; q.force = 0.8 + 0.5 * rnd(); q.len = 0.7 + 0.8 * rnd(); q.rest = 0.2 + 0.5 * rnd();
            if (q.t > 1) { sound.burst(0, 0.06, 0.1, 340); sound.tone(120, 0.1, 0.12, 0, 'sine'); }
          }
          const k = q.el < q.len ? q.dir * q.force * J.smooth(0.5, 3, q.t) : 0;
          const mv = ui.move();
          q.u = J.damp(q.u, J.clamp(mv.x - (mv.turn || 0), -1, 1), 9, dt);
          q.x = J.clamp(q.x + (k * 0.85 + q.u * 1.5) * dt, -1.3, 1.3);
          const ok = Math.abs(q.x) <= 0.45;
          q.hold += (dt * (ok ? 1 : 0.3)) / 13;
          if (!ok && !q.out) {
            q.out = true; K.slips++;
            T.glitch = Math.max(T.glitch, 0.25); sound.burst(0, 0.12, 0.25, 700);
            if (q.t - q.warn > 5) { q.warn = q.t; say(CV(), 'It is slipping. Bring it back to the middle.', 3.2); }
          }
          if (ok) q.out = false;
          ship.latch.rotation.x = q.x * 1.5;
          ui.align(true, {
            dial: true, band: 0.45, title: 'Hatch latch', dot: [q.x, 0], pull: [q.u, 0], dv: ok ? 'Holding' : 'Slipping', frac: q.hold,
            good: 'HOLDING', bad: 'SLIPPING', bar: 'DEADBOLT', note: 'Push left and right to keep the needle in the green while the deadbolt goes in.',
          });
          if (q.hold >= 1) {
            q.done = q.t;
            sound.burst(0, 0.25, 0.5, 220); sound.tone(70, 0.3, 0.5, 0, 'sine');
            T.glitch = Math.max(T.glitch, 0.4);
            T.stick = false;
            say(CV(), 'Deadbolt is in. It can turn all it likes.', 3.6);
          }
        } else {
          const c = q.t - q.done;
          ship.latch.rotation.x = J.damp(ship.latch.rotation.x, 0, 4, dt);
          if (c > 1.2) ui.align(false);
          if (once('stop', q.done + 3.9)) say(OT(), 'It stopped.', 2);
          if (once('moved', q.done + 6)) say(MSV(), 'It did not stop. They moved. I have them on the hull cameras.', 5);
          if (c > 7.2) {
            T.busy = null; T.seq = null;
            ship.lights.setAlarm(false); ship.lights.setLevel(0.5);
            goStep('b_cams');
            K.knockAt = S.wall + 5;
          }
        }
      } else if (T.busy === 'plate') {
        if (once('clang', 1.1)) { ship.plate.visible = false; sound.burst(0, 0.3, 0.55, 300); sound.tone(64, 0.35, 0.5, 0, 'sine'); T.glitch = Math.max(T.glitch, 0.3); }
        if (once('nolock', 1.7)) say(me.tag, 'Plate is shut. There is no lock on this side.', 4, true);
        if (once('up', 4.2)) { K.phase = 'climb'; K.kT = 0; say(me.tag, 'They are leaving. Up the ladder.', 3.5, true); }
        if (q.t > 5.6) { T.busy = null; T.seq = null; goStep('d_helm'); }
      } else if (T.busy === 'helm4') {
        K.burnTo = 0.7;
        if (!q.done) {
          const mv = ui.move();
          q.px = J.damp(q.px, J.clamp(mv.x - (mv.turn || 0), -1, 1) * 1.25, 7, dt);
          q.py = J.damp(q.py, J.clamp(mv.y, -1, 1) * 1.25, 7, dt);
          // they push her nose down at the ring, harder the longer it runs
          const g = q.t, push = (0.45 + 0.08 * g) * J.smooth(0, 2, g);
          q.ex = J.smooth(0, 2, g) * (0.5 * Math.sin(g * 0.7 + 1) + 0.28 * Math.sin(g * 1.6)) + q.px;
          q.ey = -push + 0.22 * Math.sin(g * 1.1) + q.py;
          const on = Math.hypot(q.ex, q.ey) <= 1;
          q.pod += (dt * (on ? 1 : 0.4)) / 15;
          if (on) q.on += dt;
          q.off = on ? 0 : q.off + dt;
          q.alt = Math.max(1, q.alt - dt * (on ? 0.3 : 1.1));
          if (q.off > 1.4 && q.t - q.warn > 6) { q.warn = q.t; say(OT(), 'Nose up. Pull her off the ring.', 3); }
          if (once('down', 4.5)) say(OT(), 'They are taking us down into the ring. Hold her off it.', 4);
          if (once('pod', 9.5)) say(CV(), 'I am waking the pod. Keep them busy up there.', 4);
          if (Math.floor(q.t * 4) !== Math.floor((q.t - dt) * 4)) screen('helm', ['ENGINE RUN', 'KEY ACCEPTED', 'ALT ABOVE RING  ' + ('0' + Math.round(q.alt)).slice(-2) + ' KM'], on ? '#ffb84a' : '#ff705c');
          ui.align(true, {
            title: 'Helm', dot: [q.ex, q.ey], pull: [q.px, q.py], dv: 'ALT ' + Math.round(q.alt) + ' km', frac: q.pod, on,
            good: 'HOLDING', bad: 'LOSING HER', bar: 'POD POWER', note: 'Hold the dot in the ring. They push harder the longer it runs.',
          });
          if (q.pod >= 1) {
            q.done = q.t; K.held = q.on;
            T.stick = false;
            say(CV(), 'Pod is awake. Let go of the helm. Everybody down, now.', 4);
          }
        } else {
          const c = q.t - q.done;
          if (c > 1.2) ui.align(false);
          if (once('letgo', q.done + 3.6)) say(me.tag, 'Letting go.', 2, true);
          if (c > 5) startFinale();
        }
      } else if (T.busy === 'fin4') {
        // the tape cuts to the one camera still working
        if (once('cut', 0.9)) {
          K.gone = true; placeCrew();
          P.deck = 'lower'; P.x = -0.25; P.z = -0.15; P.climb = null;
          K.phase = 'seats'; K.fin = 0;
          T.view = 'cams'; T.cam = camIdx('flight'); camLook.yaw = camLook.pitch = 0; camLook.zoom = 1;
          ui.setEyes(false);
          ship.lights.setAlarm(false); ship.lights.setLevel(0.2);
          T.stateTxt = 'HELM · NO CREW'; T.stateCls = 'bad';
          T.fadeTo = 1; T.glitch = 1; sound.glitch();
        }
        if (q.t > 0.9) K.fin = q.t - 0.9;
        if (once('up', 3.4)) say(MSV(), 'Flight deck camera is still up.', 3);
        if (once('seats', 7.2)) say(MSV(), 'They are in our seats.', 3.2);
        if (once('go', 10.4)) say(OT(), 'Do not watch. Get in the pod.', 3.2);
        if (once('burn', 11.6)) {
          K.ignTo = Math.PI; K.burnTo = 1;
          screen('helm', ['BURN', 'RING PLANE', 'NO CREW INPUT'], '#ff705c');
          sound.tone(120, 0.8, 0.3, 0, 'sawtooth'); sound.burst(0, 0.9, 0.35, 420); T.glitch = Math.max(T.glitch, 0.5);
        }
        if (once('dead', 15.1)) { K.dead.flight = true; K.lost++; T.glitch = 1; sound.glitch(); }
        if (once('fade', 16.3)) T.fadeTo = 0;
        if (q.t > 18 && !T.ended) {
          T.ended = true; T.busy = 'ended';
          E.end({
            title: 'The Keys', sub: 'Tape 4 of 5 · Ends 25 Dec 2011',
            stats: [['Hatch', 'Held · ' + K.slips + (K.slips === 1 ? ' slip' : ' slips')], ['Cameras lost', K.lost + ' of 6'], ['Engine', 'Started by key'], ['Helm', 'Held ' + Math.round(K.held) + ' s']],
            text: 'The last picture on this tape is the flight deck of Odyssey 9. All four seats are taken. None of the crew is in them.',
            stamp: 'Do not duplicate', button: 'Rewind the tape',
            next: J.shipStories[5] ? 'Tape 5 of 5, the pod, is ready to play.' : 'Tape 5 of 5, the pod, is still being restored.', nextTape: J.shipStories[5] ? 5 : 0,
          });
        }
      }
    }

    // ------------------------------------------------------------ the cameras, one lens at a time
    const DIE = 3.75;
    function hullCam(dt, c) {
      const h = xk.hero;
      const w = (K.watch[c.id] = (K.watch[c.id] || 0) + dt);
      camBasis(c);
      const side = c.id === 'aft' ? -1 : 1, LEN = 0.9;
      const drift = J.smooth(0.3, 3.0, w), turn = J.smooth(1.7, 3.05, w), rush = J.smooth(3.15, 3.7, w);
      ctr.copy(c.pos).addScaledVector(cd, 6.5 - 4.6 * drift).addScaledVector(cr, side * (2.2 - 2.0 * drift)).addScaledVector(cu, 0.9 - 0.75 * drift);
      const a = 0.7 + 0.5 * w;
      ax.set(0, 0, 0).addScaledVector(cu, Math.cos(a)).addScaledVector(cr, Math.sin(a));
      orient(qa, ax, fc.copy(cd).multiplyScalar(-1));
      tmp.copy(c.pos).sub(ctr).normalize();
      orient(qb, tmp, cu);
      h.quaternion.copy(qa).slerp(qb, turn);
      ctr.lerp(tmp2.copy(c.pos).addScaledVector(cd, 0.3), rush);
      h.scale.setScalar(LEN);
      h.position.copy(ctr).addScaledVector(tmp2.set(0, 1, 0).applyQuaternion(h.quaternion), -0.5 * LEN);
      h.visible = true;
      K.snow = J.smooth(3.55, DIE, w); K.snowCam = c.id;
      if (w < DIE) return;
      K.dead[c.id] = true; K.lost++;
      h.visible = false;
      T.glitch = 1; sound.glitch();
      const name = c.name.split(' · ')[0], n = ['fwd', 'aft', 'array'].filter((id) => K.dead[id]).length;
      if (n === 1) say(MSV(), 'Lost ' + name + '. It went straight for the lens.', 4);
      else if (n === 2) {
        say(MSV(), name + ' is gone too. They do not want us watching.', 4);
        later(4.2, OT(), 'Then they are doing something. Check the cabin cameras. Lower deck first.');
        K.insideAt = S.wall + 4.2;
      } else say(MSV(), 'That is every hull camera.', 3);
    }
    function lowerCam(dt) {
      const me = ME(), said = T.said;
      K.inE += dt;
      const e = K.inE;
      if (e > 1 && !said.open) { said.open = true; say(me.tag, 'Lower deck. The propulsion bay plate is standing open.', 4, true); }
      if (e > 4.2 && !said.one) { said.one = true; say(me.tag, 'One of them is inside.', 3, true); }
      if (e > 6.4 && !said.how) { said.how = true; say(CV(), 'They came up through the engine. There is no lock on that plate.', 4.5); }
      if (e > 9.4 && !said.src) { said.src = true; screen('comms', ['COMMS', 'CONTACT · ALGO', 'SOURCE · INSIDE HULL'], '#ff705c'); say('COMMS', 'Carrier source is inside the hull.', 3.5); }
      K.snow = J.smooth(11.5, 11.7, e); K.snowCam = 'lower';
      if (e < 11.7) return;
      K.dead.lower = true; K.lost++;
      K.phase = 'hover';
      T.glitch = 1; sound.glitch();
      say(OT(), 'Somebody shut that plate. ' + me.short + ', you are nearest the ladder. Go.', 4.5);
      goStep('c_plate');
    }

    // ------------------------------------------------------------ the four inside
    function visitors(dt) {
      const t = S.wall, lower = ship.cams[camIdx('lower')], flight = ship.cams[camIdx('flight')];
      const eyeOn = T.view === 'eyes' ? P.deck : '';
      for (let i = 0; i < 4; i++) {
        const m = vis[i], c = m.userData.c;
        if (K.phase === 'none') { m.visible = false; continue; }
        let show = true, rate = 2.5, spin = 3, snap = false;
        const bob = 0.03 * Math.sin(t * 0.9 + i * 1.7);
        // a slow idle tumble, used whenever nothing has its attention
        ax.set(Math.sin(t * 0.31 + i * 2.1), 0.75, Math.cos(t * 0.27 + i * 1.3)).normalize();
        fc.set(Math.cos(t * 0.2 + i), 0.2, Math.sin(t * 0.2 + i));
        if (K.phase === 'rise') {
          const t0 = i === 0 ? 2.0 : 6.4 + (i - 1) * 0.75, k = J.smooth(t0, t0 + 2.2, K.inE);
          show = K.inE > t0;
          ctr.set(HOVER[i].x * k, J.lerp(y0 - 0.4, HOVER[i].y, k), 0.45 + (HOVER[i].z - 0.45) * k);
          if (k < 1) { ax.set(0, 1, 0); snap = k < 0.05; rate = 12; }
          if (i === 0 && K.inE > 10.3) {
            // the first one in notices the camera
            tmp.copy(lower.pos).sub(ctr).normalize(); ax.copy(tmp); spin = 6;
            const r = J.smooth(11.0, 11.65, K.inE);
            if (r > 0) { ctr.lerp(tmp2.copy(lower.pos).addScaledVector(tmp, -0.25), r); rate = 14; }
          }
        } else if (K.phase === 'hover') {
          ctr.copy(HOVER[i]); ctr.y += bob;
          if (eyeOn === 'lower') { ax.set(P.x, P.eyeY || y0 + 1.62, P.z).sub(ctr).normalize(); spin = 2.2; }   // they turn to look at you
        } else if (K.phase === 'climb') {
          const u = J.sat((K.kT - i * 0.55) / 6.2);
          if (u < 0.2) { ctr.lerpVectors(HOVER[i], tmp.set(0, y0 + 1.7, -0.8), u / 0.2); ax.subVectors(tmp, HOVER[i]).normalize(); }
          else if (u < 0.78) { ctr.set(0, J.lerp(y0 + 1.7, y2 + 1.5, (u - 0.2) / 0.58), -0.8); ax.set(0, 1, 0); }
          else { ctr.lerpVectors(tmp.set(0, y2 + 1.5, -0.8), HELM[i], (u - 0.78) / 0.22); ax.subVectors(HELM[i], tmp).normalize(); }
          rate = 9; spin = 5;
        } else if (K.phase === 'helm') {
          ctr.copy(HELM[i]); ctr.y += bob;
          if (i < 2) ax.copy(LOCK).sub(ctr).normalize();                                                       // two watch the lock
          else if (eyeOn === 'flight') ax.set(P.x, P.eyeY || y2 + 1.62, P.z).sub(ctr).normalize();             // two watch you
        } else if (K.phase === 'seats') {
          const s = J.smooth(0.3 + i * 0.45, 4.2 + i * 0.45, K.fin);
          ctr.lerpVectors(HELM[i], SEAT[i], s);
          if (s > 0.25) { ax.set(0, 0, -1); fc.set(0, 1, 0); }
          rate = 6; spin = 1.8;
          if (i === 3 && K.fin > 12.2) {
            // the nearest one sits up and comes for the last lens
            tmp.copy(flight.pos).sub(ctr).normalize(); ax.copy(tmp); fc.set(0, 1, 0.2); spin = 5;
            ctr.y += 0.35 * J.smooth(12.2, 13.2, K.fin);
            const r = J.smooth(13.4, 14.15, K.fin);
            if (r > 0) { ctr.lerp(tmp2.copy(flight.pos).addScaledVector(tmp, -0.25), r); rate = 14; }
          }
        }
        if (!show) { m.visible = false; m.userData.fresh = true; continue; }
        orient(qa, ax, fc);
        if (m.userData.fresh || snap) { c.copy(ctr); m.quaternion.copy(qa); m.userData.fresh = false; }
        else { c.lerp(ctr, 1 - Math.exp(-rate * dt)); m.quaternion.slerp(qa, 1 - Math.exp(-spin * dt)); }
        m.position.copy(c).addScaledVector(tmp2.set(0, 1, 0).applyQuaternion(m.quaternion), -0.5 * VLEN);
        m.visible = true;
      }
      // a faint ring of metal when they are in the room with you
      if (eyeOn && S.wall > K.jingleAt && ((K.phase === 'hover' && eyeOn === 'lower') || (K.phase === 'helm' && eyeOn === 'flight') || (K.phase === 'climb' && K.kT < 7))) {
        K.jingleAt = S.wall + 0.3 + 0.7 * rnd();
        sound.tone(2300 + 2400 * rnd(), 0.07, 0.014 + 0.012 * rnd(), 0, 'sine');
      }
    }

    function world(dt, o) {
      o.ring = T.ch.ring || null;
      if (!xk || T.ch !== CH.siege) return;
      const me = ME();
      xk.group.visible = true;
      xk.update(S.wall);
      // the hull cameras die while you watch them; the lower deck camera shows where they went
      K.snow = 0; K.snowCam = '';
      const c = T.view === 'cams' ? ship.cams[T.cam] : null;
      if (c && T.step === 'b_cams' && !c.inside && !K.dead[c.id]) hullCam(dt, c);
      else xk.hero.visible = false;
      if (K.insideAt && S.wall > K.insideAt && !K.inside) { K.inside = true; K.phase = 'rise'; K.inE = 0; ship.plate.visible = true; }
      if (c && T.step === 'b_cams' && K.inside && c.id === 'lower' && !K.dead.lower) lowerCam(dt);
      // went down to look for yourself instead
      if (T.step === 'b_cams' && K.inside && T.view === 'eyes' && P.deck === 'lower' && !P.climb) {
        K.inE = 12; K.phase = 'hover';
        say(me.tag, 'The propulsion bay plate is open. They are inside.', 4, true);
        goStep('c_plate');
      }
      if (T.step === 'c_plate' && !T.busy && T.view === 'eyes' && P.deck === 'lower' && !P.climb && !T.said.four) {
        T.said.four = true;
        say(me.tag, 'Four of them. They are just hanging there. Looking at me.', 4.5, true);
        later(4.8, MSV(), 'Four keys. Four of us.');
        later(8.2, OT(), 'Shut the plate.');
      }
      if (K.phase === 'climb') { K.kT += dt; if (K.kT > 6.6) { K.phase = 'helm'; engineStart(); } }
      visitors(dt);
      // the one in the start lock
      K.ignA = J.damp(K.ignA, K.ignTo, 5, dt);
      if (ign.visible) ign.quaternion.copy(qFlip).multiply(qSpin.setFromAxisAngle(UP, K.ignA + 0.03 * Math.sin(S.wall * 9)));
      if (T.busy !== 'ended') T.burn = J.damp(T.burn, K.burnTo, 1.4, dt);
      // something working at the outside of the hull
      if (!T.busy && (T.step === 'a_hatch' || T.step === 'b_cams') && S.wall > K.knockAt) {
        K.knockAt = S.wall + 4.5 + 4 * rnd();
        if (T.step === 'a_hatch') knock(0.7); else { sound.burst(0, 0.5, 0.12, 1400 + 800 * rnd()); sound.tone(96, 0.12, 0.2, 0.1, 'sine'); }
        T.glitch = Math.max(T.glitch, 0.12);
      }
      if (K.fin > 0 && T.view === 'cams') { o.expMax = 2.6; }
    }

    function feed(c) {
      if (T.ch !== CH.siege) return 0;
      if (K.dead[c.id]) return 1;
      if (T.busy === 'fin4' && c.id === 'flight') return J.smooth(14.05, 14.2, K.fin);
      return K.snowCam === c.id ? K.snow : 0;
    }

    function hint(cams) {
      const key = !ui.coarse;
      if (T.busy === 'latch') return T.seq.done ? '' : key ? 'A and D · hold the needle in the green' : 'Left thumb left and right · hold the needle in the green';
      if (T.busy === 'plate') return '';
      if (T.busy === 'helm4') return T.seq.done ? '' : key ? 'W A S D hold the dot in the ring · buy the pod time' : 'Left thumb holds the dot in the ring · buy the pod time';
      if (T.busy === 'fin4') return '';
      if (cams && T.step === 'c_plate') return 'Leave the cameras · shut the plate on the lower deck';
      if (cams && T.step === 'd_helm') return 'Leave the cameras · get to the helm';
      if (cams && T.step === 'b_cams') {
        const id = ship.cams[T.cam].id, sw = key ? 'keys [ and ]' : 'tap ◀ ▶';
        if (K.inside) return id === 'lower' ? 'CAM E · LOWER DECK' : 'Find CAM E · LOWER DECK · ' + sw;
        if (K.insideAt) return 'Stand by';
        if (K.dead[id]) return 'No signal · try another camera · ' + sw;
        return K.lost ? 'They are taking the cameras · ' + sw : 'Hull cameras · watch them';
      }
      return null;
    }

    return { start, reset, use, useTxt, seq, world, feed, hint, firstCam: () => (T.step === 'b_cams' && !K.dead.fwd ? 'fwd' : T.step === 'b_cams' ? 'aft' : 'mid'), leaveView() {}, K, get keys() { return xk; }, vis };
  };
})();
