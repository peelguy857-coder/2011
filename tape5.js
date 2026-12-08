/* Tape 5, the pod. The Keys have the flight deck and the engine. Under the
   propulsion bay plate is the sample return pod: one couch. You pull the tapes,
   open the plate, and find the pod locked with the ship's own key, the one
   that has been missing. One of them brings it back. CaseOh goes home with the
   tapes, whoever you are; the pod leaves down a lane the Keys open for it and
   shut behind it. Nobody is hurt: the other three are still aboard a ship
   that still flies. Runs on the ship engine in tape2.js as a plug-in story. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;

  J.shipStories = J.shipStories || {};
  J.shipStories[5] = function (E) {
    const { T, P, CH, GOAL, V, UP, scene, intScene, ship, seatFigs, camera, sound, ui, S, say, screen, setChapter, goStep, stand, seenBy, ME, OT, MSV, deckBy } = E;
    const V3 = THREE.Vector3;
    const y0 = deckBy.lower.y, y1 = deckBy.mid.y, y2 = deckBy.flight.y;
    const rnd = J.rng(5011);

    // ------------------------------------------------------------ who is who
    const mine = () => S.who === 'cdr';                              // you are the one in the couch
    const idA = () => (S.who === 'cdr' ? 'plt' : 'cdr');
    const idB = () => (S.who === 'ms' ? 'fe' : 'ms');
    const idC = () => J.CREW.find((c) => c.id !== S.who && c.id !== idA() && c.id !== idB()).id;
    const CV = () => J.crewById(idC()).tag;
    const CAS = J.crewById('cdr');

    // ------------------------------------------------------------ where things are
    const SUN = V(0.86, -0.38, 0.34);
    const JUP = seenBy('array', 0.0, -0.85);
    const AX = V(0.12, 1, 0.12);
    const SHIPC = new V3(0, 55, 0);
    // the way out: away from Jupiter, toward the Sun
    const DP = new V3().copy(JUP).multiplyScalar(-0.6).addScaledVector(SUN, 0.4).normalize();
    const RP = new V3().crossVectors(DP, UP).normalize(), UPP = new V3().crossVectors(RP, DP);
    const O = new V3().copy(SHIPC).addScaledVector(DP, 16).addScaledVector(RP, 30);   // the lane starts off to one side of the ship
    const AIM = new V3().copy(SHIPC).addScaledVector(RP, 15);                          // what the pod's aft camera frames: the ship and the lane, side by side
    const SLEN = 240, NL = 760, NC = 120;
    const YF = y0 - 30, HD = 1.75;                                   // the bay set: its deck level, and how far down the pod hatch is
    const K = {};

    CH.last = {
      day: 142, date: 'DEC. 25 2011', clock: 52 * 60, state: 'ABANDON SHIP', cls: 'bad',
      sunLum: 0.17, sunDir: SUN, amb: 0.02,
      bodies: [{ kind: 'europa', dir: seenBy('fwd', 0.3, -0.2), ang: 0.005, spin: 0 }, { kind: 'jupiter', dir: JUP, ang: 0.5, spin: 0.4, axis: AX }, { kind: 'io', dir: seenBy('array', 0.22, 0.42), ang: 0.011, spin: 1 }],
      ring: { r1: 1.5, r2: 2.3, lum: 1.8, spark: 1 },
      crew() { stand(idA(), 'lower', 0.88, 0.45, -1, 0); stand(idB(), 'lower', -0.95, 0.72, 1, -0.3); stand(idC(), 'lower', 0.2, 1.0, -0.2, -1); },
      screens() {
        screen('helm', ['BURN', 'RING PLANE', 'NO CREW INPUT'], '#ff705c');
        screen('comms', ['COMMS', 'CONTACT · ALGO', 'SOURCE · INSIDE HULL'], '#ff705c');
      },
    };

    GOAL.a_tapes = { st: 'cams', txt: 'Go up to the MID DECK · pull the tapes at the CAMERAS' };
    GOAL.b_plate = { st: 'plate', txt: 'Take the tapes down · open the PROPULSION BAY plate' };

    // ------------------------------------------------------------ scratch
    const tmp = new V3(), tmp2 = new V3(), ctr = new V3(), ax = new V3(), fc = new V3(), nn = new V3(), rad = new V3(), pos = new V3(), pp = new V3();
    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qo = new THREE.Quaternion(), q = new THREE.Quaternion();
    const qFlip = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), Math.PI), qSpin = new THREE.Quaternion();
    const mb = new THREE.Matrix4(), m4 = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
    const bx = new V3(), by = new V3(), bz = new V3(), sc = new V3(), c2 = { x: 0, y: 0 };
    // a key with its length along `axis` and its flat side turned to `face`
    function orient(out, axis, face) {
      by.copy(axis).normalize();
      bz.copy(face).addScaledVector(by, -face.dot(by));
      if (bz.lengthSq() < 1e-6) bz.set(by.y, by.z, by.x).addScaledVector(by, -(by.x * by.y + by.y * by.z + by.z * by.x));
      bz.normalize();
      bx.crossVectors(by, bz);
      return out.setFromRotationMatrix(mb.makeBasis(bx, by, bz));
    }
    /* The lane bends: where its middle is, s metres along it. */
    function laneC(s, out) {
      const k = J.smooth(0, 38, s) * (1 - J.smooth(SLEN - 46, SLEN - 4, s));
      out.x = k * (1.7 * Math.sin(s / 17 + 0.6) + 0.7 * Math.sin(s / 7.6 + 2.1));
      out.y = k * (1.3 * Math.sin(s / 21 + 4.0) + 0.6 * Math.sin(s / 9.2 + 1.0));
      return out;
    }
    const podPos = (out) => out.copy(O).addScaledVector(DP, K.s).addScaledVector(RP, K.px).addScaledVector(UPP, K.py);

    // ------------------------------------------------------------ things built for this tape
    let xk = null;                 // the lane, and the cloud round the ship
    let bayScene = null, stage = null, lid = null, wheel = null, led = null, car = null, ringG = null;
    let nose = null, lamp = null, glow = null, plume = null;
    const L = {};                  // lights on the bay set
    const mids = [], seats = [];
    let ign = null;
    const VLEN = 0.55, ILEN = 0.26, RS = 1.4;
    const MID = [[-0.62, 1.5, -0.25], [0.52, 1.32, 0.2], [-0.8, 1.15, 0.7], [0.78, 1.66, 0.82], [-0.34, 1.8, 0.5], [0.42, 1.22, -0.42]].map((p) => new V3(p[0], y1 + p[1], p[2]));
    const SEAT = ['cdr', 'plt', 'fe', 'ms'].map((id) => { const p = ship.seats[id].pos; return new V3(p.x, p.y + 0.09, p.z + 0.84 - VLEN / 2); });
    const LOCK = new V3(-0.24, y2 + 0.98, 1.74);                     // the start switch on the helm console
    const PLOCK = new V3(0.3, -HD + 0.05, 0.3);                      // the pod's own lock, on the bay set
    const A0 = new V3(-0.24, -0.42, -0.14), A1 = new V3(0.0, -HD + 0.62, 0.0), A3 = new V3(0.5, 0.35, -0.1);

    function label(lines, w, h, bg, fg) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.strokeStyle = fg; g.lineWidth = Math.max(3, h * 0.05); g.strokeRect(g.lineWidth, g.lineWidth, w - 2 * g.lineWidth, h - 2 * g.lineWidth);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      const px = Math.floor((h * 0.72) / lines.length);
      g.font = '700 ' + px + 'px "Arial Narrow", Arial, sans-serif';
      lines.forEach((t, i) => g.fillText(t, w / 2, (h * (i + 0.5)) / lines.length + px * 0.04));
      const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
      return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0.05 });
    }
    function stripes() {
      const c = document.createElement('canvas'); c.width = 256; c.height = 32;
      const g = c.getContext('2d');
      g.fillStyle = '#d9a514'; g.fillRect(0, 0, 256, 32);
      g.fillStyle = '#17181a';
      for (let x = -32; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 32, 0); g.lineTo(x + 16, 0); g.fill(); }
      const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
      return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
    }

    /* The propulsion bay shaft and the top of the pod: a set of its own, with its own lights, so the cabin pays nothing for it. */
    function buildStage(keyGeo) {
      bayScene = new THREE.Scene();
      stage = new THREE.Group();
      stage.position.set(0, YF, 0);
      bayScene.add(stage);
      const keyMat = new THREE.MeshStandardMaterial({ color: 0xf0b838, metalness: 0.6, roughness: 0.34, emissive: 0x8a5a08, emissiveIntensity: 0.5 });
      const std = (o) => new THREE.MeshStandardMaterial(o);
      const mWall = std({ color: 0x4a4e52, roughness: 0.66, metalness: 0.3 });
      const mDark = std({ color: 0x1c1e21, roughness: 0.6, metalness: 0.3 });
      const mPod = std({ color: 0xd8d5c8, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide });
      const mPad = std({ color: 0xb9b4a2, roughness: 0.92, metalness: 0, side: THREE.BackSide });
      const mYel = std({ color: 0xd9a514, roughness: 0.5, metalness: 0.1 });
      const mBlue = std({ color: 0x2f5fa8, roughness: 0.5, metalness: 0.1 });
      const mMetal = std({ color: 0x9a9da0, roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide });
      const mOrange = std({ color: 0xd4621e, roughness: 0.8 });
      const mCouch = std({ color: 0x4d5458, roughness: 0.85 });
      const mBrass = std({ color: 0xc9a23a, roughness: 0.35, metalness: 0.6 });
      const mStripe = stripes();
      const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
      const add = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); (parent || stage).add(m); return m; };
      const W = 0.78, H = W / 2;
      // the shaft: four walls, ribs, rungs, pipes
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2, sx = Math.sin(a), cz = Math.cos(a);
        add(new THREE.PlaneGeometry(W, HD), mWall, sx * H, -HD / 2, cz * H).rotation.y = a + Math.PI;
        add(new THREE.PlaneGeometry(W, 0.1), mStripe, sx * (H - 0.003), -0.09, cz * (H - 0.003)).rotation.y = a + Math.PI;
        for (const y of [-0.5, -1.0, -1.45]) add(box(i % 2 ? 0.035 : W, 0.05, i % 2 ? W : 0.035), mDark, sx * (H - 0.018), y, cz * (H - 0.018));
        // the rim of the hole in the deck above
        add(box(i % 2 ? 0.07 : W + 0.14, 0.07, i % 2 ? W + 0.14 : 0.07), mYel, sx * (H + 0.035), 0.0, cz * (H + 0.035));
      }
      for (let k = 0; k < 5; k++) add(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), mMetal, 0.12, -0.28 - k * 0.29, H - 0.05).rotation.z = Math.PI / 2;
      add(new THREE.CylinderGeometry(0.016, 0.016, HD, 8), mYel, -H + 0.03, -HD / 2, -H + 0.03);
      add(new THREE.CylinderGeometry(0.012, 0.012, HD, 8), mBlue, -H + 0.03, -HD / 2, -H + 0.075);
      add(new THREE.PlaneGeometry(0.52, 0.15), label(['POD ACCESS'], 512, 148, '#d8d5c8', '#17181a'), 0, -0.78, -H + 0.004);
      // a ceiling over the hole, for when you look back up
      add(new THREE.PlaneGeometry(4, 4), mDark, 0, 2.35, 0).rotation.x = Math.PI / 2;
      L.strip = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      for (const sx of [-0.45, 0.45]) add(box(0.09, 0.02, 1.3), L.strip, sx, 2.33, 0);
      // the top of the pod
      const sh = new THREE.Shape();
      sh.moveTo(-H, -H); sh.lineTo(H, -H); sh.lineTo(H, H); sh.lineTo(-H, H); sh.lineTo(-H, -H);
      const hole = new THREE.Path(); hole.absarc(0, 0, 0.36, 0, Math.PI * 2, true); sh.holes.push(hole);
      add(new THREE.ShapeGeometry(sh, 40), mPod, 0, -HD, 0).rotation.x = -Math.PI / 2;
      add(new THREE.RingGeometry(0.375, 0.39, 44), mYel, 0, -HD + 0.003, 0).rotation.x = -Math.PI / 2;
      for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2; if (k !== 0) add(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 8), mMetal, Math.sin(a) * 0.47, -HD + 0.01, Math.cos(a) * 0.47); }
      add(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 40, 1, true), mMetal, 0, -HD - 0.035, 0);
      add(new THREE.RingGeometry(0.36, 0.77, 40), mPod, 0, -HD - 0.07, 0).rotation.x = -Math.PI / 2;
      add(new THREE.CylinderGeometry(0.76, 0.76, 1.5, 28, 1, true), mPad, 0, -HD - 0.75, 0);
      add(new THREE.CircleGeometry(0.77, 28), mDark, 0, -HD - 1.5, 0).rotation.x = -Math.PI / 2;
      // one couch, a rack for the tapes, a panel
      add(box(0.52, 0.1, 1.0), mCouch, 0, -HD - 1.42, 0.04);
      add(box(0.3, 0.09, 0.2), mDark, 0, -HD - 1.33, -0.42);
      for (const sx of [-0.13, 0.13]) add(box(0.05, 0.012, 0.86), mOrange, sx, -HD - 1.365, 0.06).rotation.y = sx * 0.9;
      add(box(0.5, 0.012, 0.06), mOrange, 0, -HD - 1.36, 0.2);
      add(box(0.18, 0.3, 0.52), mMetal, -0.5, -HD - 1.3, 0.05);
      for (let k = 0; k < 5; k++) add(box(0.12, 0.012, 0.035), mDark, -0.5, -HD - 1.145, -0.13 + k * 0.09);
      add(new THREE.PlaneGeometry(0.16, 0.05), label(['SAMPLES'], 256, 80, '#d9a514', '#17181a'), -0.5, -HD - 1.144, 0.37).rotation.x = -Math.PI / 2;
      add(box(0.18, 0.26, 0.4), mDark, 0.5, -HD - 1.32, 0.0);
      add(new THREE.PlaneGeometry(0.13, 0.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.85, 0.2), toneMapped: false }), 0.5, -HD - 1.188, -0.04).rotation.x = -Math.PI / 2;
      // the hatch: hinged on the far side, a wheel on top
      lid = new THREE.Group();
      lid.position.set(0, -HD + 0.03, -0.375);
      stage.add(lid);
      add(new THREE.CylinderGeometry(0.375, 0.375, 0.04, 40), mPod, 0, 0, 0.375, lid);
      add(new THREE.PlaneGeometry(0.4, 0.085), label(['RETURN POD'], 512, 110, '#d8d5c8', '#b3261c'), 0, 0.022, 0.6, lid).rotation.x = -Math.PI / 2;
      add(new THREE.PlaneGeometry(0.3, 0.07), label(['ONE COUCH'], 400, 94, '#17181a', '#d9a514'), 0, 0.022, 0.15, lid).rotation.x = -Math.PI / 2;
      add(box(0.3, 0.03, 0.03), mMetal, 0, -0.05, 0.375, lid);                      // the grab bar underneath
      wheel = new THREE.Group();
      wheel.position.set(0, 0.07, 0.375);
      lid.add(wheel);
      add(new THREE.TorusGeometry(0.115, 0.013, 8, 30), mMetal, 0, 0, 0, wheel).rotation.x = Math.PI / 2;
      for (let k = 0; k < 3; k++) add(new THREE.CylinderGeometry(0.008, 0.008, 0.23, 6), mMetal, 0, 0, 0, wheel).rotation.set(0, (k * Math.PI) / 3, Math.PI / 2, 'YXZ');
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.07, 10), mMetal, 0, -0.03, 0, wheel);
      add(new THREE.CylinderGeometry(0.016, 0.016, 0.06, 8), mYel, 0.115, 0.03, 0, wheel);
      // the lock
      add(box(0.11, 0.05, 0.11), mDark, PLOCK.x, -HD + 0.025, PLOCK.z);
      add(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 14), mBrass, PLOCK.x, -HD + 0.056, PLOCK.z);
      add(box(0.03, 0.004, 0.007), mDark, PLOCK.x, -HD + 0.063, PLOCK.z);
      led = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      add(new THREE.SphereGeometry(0.012, 8, 6), led, PLOCK.x - 0.03, -HD + 0.056, PLOCK.z - 0.07);
      // the one that brings the key back, and what it carries
      car = new THREE.Mesh(keyGeo, keyMat);
      car.scale.setScalar(VLEN); car.visible = false;
      stage.add(car);
      ringG = new THREE.Group();
      const rc = ship.keys.clone();
      rc.position.set(0, 0.1, 0); rc.rotation.set(0, 0, 0);
      rc.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); });
      ringG.add(rc); ringG.scale.setScalar(RS); ringG.visible = false;
      stage.add(ringG);
      const dl = (col, x, y, z, tx, ty, tz) => { const l = new THREE.DirectionalLight(col, 0); l.position.set(x, YF + y, z); l.target.position.set(tx, YF + ty, tz); bayScene.add(l, l.target); return l; };
      const pl = (col, dist, x, y, z) => { const l = new THREE.PointLight(col, 0, dist, 2); l.position.set(x, YF + y, z); bayScene.add(l); return l; };
      bayScene.add(new THREE.HemisphereLight(0xff9a80, 0x6a5048, 0.03));
      L.down = dl(0xffe9d6, 0.2, 3, 0.15, 0, -HD, 0);
      L.up = dl(0xffe0bd, 0, -HD - 4, 0.25, 0, 2, 0);
      L.wall = pl(0xdde6ff, 3.2, 0, -0.6, 0);
      L.pod = pl(0xffd6a0, 2.8, 0.05, -HD - 0.5, 0.1);
      L.alarm = pl(0xff3a20, 3.2, 0.2, -0.22, -0.2);
    }

    function build() {
      if (xk) return;
      xk = J.buildKeys({ count: NL + NC });
      xk.scatter((it, i, r) => {
        if (i < NL) {
          it.s = 3 + ((SLEN - 6) * (i + r())) / NL;
          it.a = r() * 6.283; it.r = 7 * Math.pow(r(), 1.5); it.rw = 2.4 + 1.3 * r() * r();
          it.len = 1.0 + 1.3 * r() * r(); it.lag = r();
          it.home.copy(O).addScaledVector(DP, it.s);
        } else {
          // the cloud round the ship, clear of the way out
          for (let n = 0; n < 8; n++) {
            const a = r() * 6.283, R = 3.6 + 38 * r() * r();
            it.home.set(Math.cos(a) * R, 40 + 30 * r(), Math.sin(a) * R);
            nn.copy(it.home).sub(O);
            const along = nn.dot(DP);
            if (along < -18 || nn.addScaledVector(DP, -along).length() > 10) break;
          }
          it.len = 0.8 + 0.9 * r(); it.rate *= 0.6;
        }
      });
      xk.heroMat.emissiveIntensity = 0.42;
      scene.add(xk.group);
      // the ones inside
      const mat = new THREE.MeshStandardMaterial({ color: 0xf0b838, metalness: 0.6, roughness: 0.34, emissive: 0x8a5a08, emissiveIntensity: 0.5 });
      const geo = J.keyGeometry(true);
      const one = (len) => { const m = new THREE.Mesh(geo, mat); m.scale.setScalar(len); m.visible = false; m.userData.c = new V3(); m.userData.fresh = true; intScene.add(m); return m; };
      for (let i = 0; i < MID.length; i++) mids.push(one(VLEN));
      for (let i = 0; i < 4; i++) {
        const m = one(VLEN);
        orient(m.quaternion, ax.set(0, 0, -1), fc.set(0, 1, 0));
        m.position.copy(SEAT[i]).addScaledVector(tmp.set(0, 1, 0).applyQuaternion(m.quaternion), -0.5 * VLEN);
        seats.push(m);
      }
      ign = one(ILEN);
      ign.position.set(LOCK.x, LOCK.y + ILEN * 0.86, LOCK.z);
      buildStage(geo);
      // the pod's own nose, for its camera to look past
      nose = new THREE.Group(); nose.visible = false;
      const mN = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.021, 0.024), toneMapped: false });
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.3, 6), mN); boom.rotation.x = Math.PI / 2; boom.position.set(0, -0.46, -1.05); nose.add(boom);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.25, 0.1), toneMapped: false })); tip.position.set(0, -0.46, -1.7); nose.add(tip);
      lamp = new THREE.PointLight(0xfff0d8, 0, 70, 2); lamp.position.set(0, -0.3, -0.7); nose.add(lamp);   // joins the scene only while the pod flies
      // the engine, seen from a long way off
      const gc = document.createElement('canvas'); gc.width = gc.height = 128;
      const gg = gc.getContext('2d'), gr = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      gg.fillStyle = gr; gg.fillRect(0, 0, 128, 128);
      glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), color: 0xffffff, toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.position.set(0, 41.4, 0); glow.visible = false;
      const pc = document.createElement('canvas'); pc.width = 4; pc.height = 64;
      const pg = pc.getContext('2d'), pr = pg.createLinearGradient(0, 0, 0, 64);
      pr.addColorStop(0, 'rgba(255,255,255,0.9)'); pr.addColorStop(0.3, 'rgba(255,255,255,0.3)'); pr.addColorStop(1, 'rgba(255,255,255,0)');
      pg.fillStyle = pr; pg.fillRect(0, 0, 4, 64);
      plume = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.9, 14, 20, 1, true), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc), color: new THREE.Color(1.3, 1.6, 2.3), toneMapped: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      plume.position.set(0, 41.9 - 7, 0); plume.visible = false;
      scene.add(glow, plume);
      // have every new surface ready before the tape rolls, so nothing stutters at a cut
      if (E.renderer && E.renderer.compile) { E.renderer.compile(bayScene, camera); E.renderer.compile(intScene, camera); E.renderer.compile(scene, camera); }
    }

    function reset() {
      Object.assign(K, {
        tapes: false, bay: '', canGo: false, casIn: false, up: false, uT: 0, lid: 0, lidTo: 0, lidRate: 2.2, wh: 0, whTo: 0, duck: 0, duckTo: 0, upZ: 0,
        fly: false, rear: false, s: 0, px: 0, py: 0, vx: 0, vy: 0, v: 0, roll: 0, lx: 0, ly: 0, shut: -999, scrapes: 0, snow: 0, hero: -1, zoom: 0,
        burnTo: 0.3, saidMid: false, saidUp: false, watch: 0, jingleAt: 0,
      });
      ui.port(false);
      if (!xk) return;
      xk.group.visible = false; xk.hero.visible = false;
      // anyone left on the bay set goes back into the cabin
      for (const id in seatFigs) if (seatFigs[id].g.parent === bayScene) ship.int.add(seatFigs[id].g);
      for (const m of mids) { m.visible = false; m.userData.fresh = true; }
      for (const m of seats) m.visible = false;
      ign.visible = false;
      car.visible = false; ringG.visible = false;
      lid.rotation.x = 0; wheel.rotation.y = 0;
      scene.remove(nose); nose.visible = false; lamp.intensity = 0; glow.visible = false; plume.visible = false;
    }

    // ------------------------------------------------------------ start
    function start() {
      build();
      P.deck = 'lower'; P.x = -0.08; P.z = -0.5; P.yaw = Math.PI; P.pitch = -0.1;
      ship.keys.visible = false;
      ship.lights.setLevel(0.8); ship.lights.setAlarm(true);
      setChapter(CH.last);
      goStep('a_tapes');
      T.burn = 0.3;
      for (const m of seats) m.visible = true;
      ign.visible = true;
      ign.quaternion.copy(qFlip).multiply(qSpin.setFromAxisAngle(UP, Math.PI));
      const me = ME();
      E.later(0.8, CV(), 'Pod is awake. It is the sample return pod. It was built to carry rocks home.');
      E.later(6.2, CV(), 'It has one couch.');
      E.later(9.0, OT(), 'Then the tapes go in it. Everything we shot. ' + me.short + ', the recorder is on the mid deck. Pull them.');
    }

    // ------------------------------------------------------------ stations
    function use(s, me) {
      if (s.id === 'cams') {
        if (T.step === 'a_tapes') startTapes();
        else say(me.tag, 'The recorder is empty. I have the tapes.', 3.5, true);
        return true;
      }
      if (s.id === 'plate') {
        if (T.step === 'b_plate') startBay();
        else say(me.tag, 'The pod is under this plate. Tapes first.', 3.5, true);
        return true;
      }
      if (s.id === 'helm') { say(me.tag, 'Four of them, in our seats. I am not touching that helm.', 4.5, true); return true; }
      if (s.id === 'hatch') { say(me.tag, 'The deadbolt is still in. They never needed the hatch.', 4.5, true); return true; }
      if (s.id === 'comms') { say('COMMS', 'Carrier source is inside the hull. Nothing from Flight.', 4.5); return true; }
      if (s.id === 'window') { say(me.tag, 'Gold, as far out as I can see.', 4, true); return true; }
      if (s.id === 'bunk' || s.id === 'galley') { say(me.tag, 'Not now.', 3, true); return true; }
      return false;
    }
    function useTxt(s) {
      if (s.id === 'cams') return T.step === 'a_tapes' ? 'Pull the tapes' : 'Tape recorder';
      if (s.id === 'plate') return T.step === 'b_plate' ? 'Open the plate' : 'Propulsion bay plate';
      return '';
    }

    function startTapes() {
      E.queue.length = 0;
      T.busy = 'tapes5'; T.seq = { t: 0, mark: {} };
      K.watch = 1;
      say(ME().tag, 'Pulling the tapes.', 2.4, true);
    }
    function startBay() {
      E.queue.length = 0;
      T.view = 'bay'; T.busy = 'bay5'; T.seq = { t: 0, mark: {} };
      T.viewName = 'PROPULSION BAY'; T.leaveTxt = '';
      E.camLook.yaw = E.camLook.pitch = 0; E.camLook.zoom = 1;
      K.bay = 'unlock'; K.uT = 0; K.up = false;
      ship.plate.visible = true;
      T.glitch = 0.5;
      sound.burst(0, 0.3, 0.5, 300); sound.tone(64, 0.35, 0.45, 0, 'sine');
    }
    /* CaseOh, head and shoulders out of the pod hatch, looking up at you. */
    function casIn() {
      K.casIn = true;
      const f = seatFigs.cdr;
      stand('cdr', 'lower', 0, 0.48, 0, 1);
      bayScene.add(f.g);
      f.g.rotateX(-0.3);
      f.g.position.y = YF - HD - 1.42;
    }
    function startSeal() {
      E.queue.length = 0;
      K.bay = 'seal'; T.seq = { t: 0, mark: {} }; T.leaveTxt = '';
      if (!K.casIn) { casIn(); T.fade = 0; T.fadeTo = 1; }
    }
    function startClimb() {
      E.queue.length = 0;
      K.bay = 'climb'; T.seq = { t: 0, mark: {} }; T.leaveTxt = '';
      T.fadeTo = 0;
      say(ME().tag, 'Going down.', 2, true);
    }
    function startShut() {
      E.queue.length = 0;
      K.bay = 'shut'; T.seq = { t: 0, mark: {} }; T.leaveTxt = '';
      K.lidTo = 0; K.lidRate = 1.5;
      say(ME().tag, 'Hatch.', 2, true);
    }
    function leaveView() {
      if (T.busy !== 'bay5') return;
      if (K.bay === 'unlock' && K.canGo) { sound.click(); if (mine()) startClimb(); else startSeal(); }
      else if (K.bay === 'up') { sound.click(); startShut(); }
    }
    function startPod() {
      E.queue.length = 0;
      const own = mine();
      T.view = 'pod'; T.busy = 'pod5'; T.seq = { t: 0, mark: {}, ix: 0, iy: 0, out: false, warn: -9, done: 0, sc: 0 };
      T.viewName = 'POD CAM · FORWARD'; T.leaveTxt = '';
      E.camLook.yaw = E.camLook.pitch = 0; E.camLook.zoom = 1;
      K.fly = true; K.rear = false; K.s = 0; K.px = K.py = K.vx = K.vy = 0; K.v = 2;
      K.burnTo = 0.04; T.burn = 0.04;
      for (const c of J.CREW) seatFigs[c.id].g.visible = false;
      scene.add(nose);
      ui.setEyes(own); ui.port(own);
      T.stick = true;
      T.stateTxt = 'POD FREE'; T.stateCls = 'hold';
      T.fade = 0; T.fadeTo = 1; T.glitch = 1;
      sound.burst(0, 0.35, 0.5, 240); sound.tone(58, 0.4, 0.5, 0, 'sine'); sound.burst(0.3, 0.9, 0.16, 2600);
    }
    function startFin() {
      E.queue.length = 0;
      T.busy = 'fin5'; T.seq = { t: 0, mark: {} };
      ui.align(false);
    }

    function seq(dt, q, once) {
      const me = ME(), own = mine();
      if (T.busy === 'tapes5') {
        for (let k = 0; k < 4; k++) if (once('c' + k, 0.7 + k * 0.62)) { sound.click(); sound.burst(0, 0.05, 0.14, 900); T.glitch = Math.max(T.glitch, 0.15); }
        if (once('four', 3.3)) say(me.tag, 'Four tapes. The fifth is still running.', 3.4, true);
        if (q.t > 5.4) {
          T.busy = null; T.seq = null; K.tapes = true;
          goStep('b_plate');
          say(CV(), 'Bring them down. The pod is under the propulsion bay plate.', 4.2);
        }
      } else if (T.busy === 'bay5') {
        if (K.bay === 'unlock') {
          K.uT = q.t;
          if (once('open', 0.4)) say(me.tag, 'Plate is open. There is the pod.', 2.6, true);
          if (once('locked', 3.0)) say(CV(), 'Hatch is locked. It takes the ship’s key.', 3);
          if (once('in', 5.6)) K.jingleAt = 0;
          if (once('down', 6.4)) say(me.tag, 'One of them is coming down past me. It is carrying something.', 3.6, true);
          if (once('ours', 10.0)) say(MSV(), 'That is our key ring. It is bringing it back.', 3.2);
          if (once('seat', 11.75)) { sound.burst(0, 0.05, 0.2, 1800); sound.click(); }
          if (once('turn', 12.6)) { sound.burst(0, 0.2, 0.45, 260); sound.tone(72, 0.25, 0.4, 0, 'sine'); T.glitch = Math.max(T.glitch, 0.25); }
          if (once('wheel', 12.9)) { K.whTo = -Math.PI * 3; for (let k = 0; k < 6; k++) sound.burst(k * 0.2, 0.04, 0.12, 1200); }
          if (once('lid', 14.2)) { K.lidTo = 1; K.lidRate = 2.2; sound.burst(0, 0.5, 0.2, 500); sound.tone(110, 0.5, 0.2, 0, 'sine'); }
          if (once('unl', 14.6)) say(CV(), 'It unlocked the pod.', 2.4);
          if (once('can', 15.8)) { K.canGo = true; T.leaveTxt = own ? 'Climb into the pod' : 'Seal the pod behind CaseOh'; }
          if (once('let', 16.8)) say(OT(), 'They are letting one of us go.', 2.8);
          if (once('who', 19.4)) say(MSV(), own ? 'You go, CaseOh.' : 'CaseOh goes.', 2);
          if (once('rule', 21.2)) say(CV(), 'Commander carries the record home. That is the rule.', 3.2);
          if (once('not', 24.2)) say(own ? me.tag : CAS.tag, 'I am not leaving three of you out here.', 3, own);
          if (once('go', 27.0)) say(own ? OT() : me.tag, 'You are leaving us a ship that still flies. Take the tapes and go.', 3.6, !own);
          if (!own && once('blink', 30.4)) T.fadeTo = 0;
          if (!own && once('cas', 31.0)) { casIn(); T.fadeTo = 1; say(CAS.tag, 'I have the tapes. Seal it behind me.', 3.4); }
        } else if (K.bay === 'seal') {
          if (once('bye', 0.5)) say(me.tag, 'Go home, CaseOh.', 2.4, true);
          if (once('duck', 1.4)) K.duckTo = 1;
          if (once('lid', 2.4)) { K.lidTo = 0; K.lidRate = 2.0; }
          if (once('clang', 3.5)) { sound.burst(0, 0.3, 0.55, 300); sound.tone(64, 0.35, 0.5, 0, 'sine'); T.glitch = Math.max(T.glitch, 0.35); K.whTo = 0; for (let k = 0; k < 5; k++) sound.burst(0.2 + k * 0.2, 0.04, 0.12, 1200); }
          if (once('rel', 4.8)) say(CV(), 'Pod is sealed. Letting it go.', 2.6);
          if (once('fade', 6.2)) T.fadeTo = 0;
          if (q.t > 7.1) startPod();
        } else if (K.bay === 'climb') {
          if (once('in', 0.95)) {
            // you are in the couch now, looking back up the shaft
            K.up = true; K.bay = 'up'; T.seq = { t: 0, mark: {} };
            T.viewName = 'RETURN POD';
            E.camLook.yaw = E.camLook.pitch = 0;
            // the other three, afloat over the hole, heads together, looking down at you
            const a = [idA(), idB(), idC()], R = 1.9;
            a.forEach((id, i) => {
              const an = (i * 2 * Math.PI) / 3 + Math.PI / 2, x = Math.sin(an) * R, z = Math.cos(an) * R;
              stand(id, 'lower', x, z, -x, -z);
              bayScene.add(seatFigs[id].g);
              seatFigs[id].g.position.y = YF + 0.02;
              seatFigs[id].g.rotateX(1.35);
            });
            T.fadeTo = 1; T.glitch = 0.5;
            sound.burst(0, 0.25, 0.2, 700);
            T.leaveTxt = 'Pull the hatch shut';
          }
        } else if (K.bay === 'up') {
          if (once('rack', 1.4)) say(OT(), 'Tapes are in the rack by your left hand.', 3);
          if (once('tell', 4.8)) say(MSV(), 'Tell them what the ring is made of.', 3);
          if (once('warm', 8.2)) say(CV(), 'And tell them we kept the engine warm.', 3);
          if (q.t > 16) startShut();
        } else if (K.bay === 'shut') {
          if (once('clang', 1.9)) { sound.burst(0, 0.3, 0.55, 300); sound.tone(64, 0.35, 0.5, 0, 'sine'); T.glitch = Math.max(T.glitch, 0.35); for (let k = 0; k < 5; k++) sound.burst(0.25 + k * 0.2, 0.04, 0.12, 1200); }
          if (once('fade', 3.0)) T.fadeTo = 0;
          if (q.t > 3.9) startPod();
        }
      } else if (T.busy === 'pod5') {
        const pod = own ? me.tag : CAS.tag;
        K.snow = own ? 0 : 1 - J.smooth(0.1, 0.7, q.t);
        if (!q.done) {
          const mv = ui.move(), ix = J.clamp(mv.x - (mv.turn || 0), -1, 1), iy = J.clamp(mv.y, -1, 1);
          q.ix = J.damp(q.ix, ix, 9, dt); q.iy = J.damp(q.iy, iy, 9, dt);
          K.vx = J.damp(K.vx, ix * 2.6, 4.5, dt); K.vy = J.damp(K.vy, iy * 2.6, 4.5, dt);
          K.px += K.vx * dt; K.py += K.vy * dt;
          laneC(K.s, c2);
          let ex = K.px - c2.x, ey = K.py - c2.y;
          const e = Math.hypot(ex, ey);
          if (e > 2.25) { const k = 2.25 / e; ex *= k; ey *= k; K.px = c2.x + ex; K.py = c2.y + ey; K.vx *= 0.6; K.vy *= 0.6; }
          const ok = e <= 1.5;
          K.v = J.damp(K.v, (2 + 4.6 * J.smooth(0.5, 5, q.t)) * (ok ? 1 : 0.55), 2.5, dt);
          K.s += K.v * dt;
          if (!ok) {
            q.sc -= dt;
            if (!q.out) { q.out = true; K.scrapes++; q.sc = 0; if (q.t - q.warn > 6) { q.warn = q.t; say(own ? CV() : CAS.tag, own ? 'Easy. Back to the middle.' : 'That was the hull. Back to the middle.', 2.8); } }
            if (q.sc <= 0) { q.sc = 0.28 + 0.25 * rnd(); sound.burst(0, 0.12, 0.3, 500 + 900 * rnd()); sound.tone(1700 + 2600 * rnd(), 0.09, 0.05, 0, 'sine'); T.glitch = Math.max(T.glitch, 0.3); }
          } else q.out = false;
          // a puff of gas each time the stick moves
          if (Math.abs(ix - K.lx) + Math.abs(iy - K.ly) > 0.5) { K.lx = ix; K.ly = iy; sound.burst(0, 0.1, 0.07, 2600); }
          ui.align(true, {
            title: 'Return pod', dot: [ex / 1.5, ey / 1.5], pull: [q.ix, q.iy], dv: Math.max(0, Math.round(SLEN - K.s)) + ' m', frac: K.s / SLEN, on: ok,
            good: 'IN THE LANE', bad: 'SCRAPING', bar: 'RING EDGE', note: 'Keep the dot in the ring. The lane bends.',
          });
          const at = (k, s) => { if (K.s < s || q.mark[k]) return false; q.mark[k] = true; return true; };
          if (at('away', 1.5)) say(own ? OT() : CV(), own ? 'Pod is away. You are clear of the hull, CaseOh.' : 'Pod is away. ' + me.short + ', you have the remote.', 3.6);
          if (at('wall', 9)) say(pod, 'I cannot see a way through. It is all keys.', 3.2, own);
          if (at('road', 36)) say(MSV(), 'They are moving. Look at them. They are making a road.', 3.8);
          if (at('mid', 90)) say(own ? CV() : me.tag, own ? 'Stay in the middle of it.' : 'Sit still, CaseOh. I have the stick.', 3, !own);
          if (at('sun', 138)) say(pod, 'I can see the Sun.', 2.6, own);
          if (at('edge', 188)) say(MSV(), 'Ring edge is coming up. Keep going.', 3);
          if (K.s >= SLEN) {
            q.done = q.t; T.stick = false;
            say(CV(), own ? 'Ring edge. You are clear.' : 'Ring edge. CaseOh is clear.', 3);
          }
        } else {
          K.vx = J.damp(K.vx, 0, 3, dt); K.vy = J.damp(K.vy, 0, 3, dt);
          K.px += K.vx * dt; K.py += K.vy * dt;
          K.s += K.v * dt;
          if (q.t - q.done > 1.0) ui.align(false);
          if (q.t - q.done > 3.6) startFin();
        }
      } else if (T.busy === 'fin5') {
        const pod = own ? me.tag : CAS.tag;
        K.s += K.v * dt * (1 - J.smooth(0, 3, q.t));
        // the tape cuts to the pod's other camera
        if (once('cut', 0.01)) {
          K.rear = true;
          scene.remove(nose);
          ui.port(false); ui.setEyes(false);
          T.viewName = 'POD CAM · AFT';
          E.camLook.yaw = E.camLook.pitch = 0;
          T.glitch = 1; sound.glitch();
        }
        K.zoom = J.smooth(0.5, 12, q.t);
        if (once('clear', 1.0)) say(own ? MSV() : me.tag, 'Pod, Odyssey. You are clear of the ring.', 3, !own);
        if (once('see', 4.2)) say(pod, 'Odyssey, I can see all of you from here. The whole ship.', 3.2, own);
        if (once('home', 7.6)) say(own ? OT() : MSV(), 'Then take the picture home.', 2.6);
        if (q.t > 8.2) K.shut = -40 + (SLEN + 100) * J.sat((q.t - 8.2) / 6.6);
        if (once('close', 10.6)) say(pod, 'They are closing it behind me.', 2.6, own);
        if (once('here', 13.2)) say(own ? CV() : me.tag, 'We know. We are still here. Odyssey out.', 3.2, !own);
        if (q.t > 13.9) K.hero = q.t - 13.9;
        if (once('click', 16.55)) {
          // a key turns, and that is the end of the tape
          T.fade = 0; T.fadeTo = 0;
          sound.burst(0, 0.06, 0.6, 1500); sound.burst(0.05, 0.2, 0.5, 240); sound.tone(70, 0.3, 0.5, 0.05, 'sine');
          ui.clearCaptions();
        }
        if (once('pulse', 17.8)) {
          for (let k = 0; k < 3; k++) sound.tone(1180, 0.5, 0.08, k * 1.1);
          say('DEEP SPACE BAND', 'Carrier tone. Three pulses, then nothing.', 3.4);
        }
        if (q.t > 21.6 && !T.ended) {
          T.ended = true; T.busy = 'ended';
          const stay = J.CREW.filter((c) => c.id !== 'cdr').map((c) => c.short).join(' · ');
          E.end({
            title: 'Recovered', sub: 'Tape 5 of 5 · Ends 25 Dec 2011',
            stats: [['Return pod', 'Splashed down 26 Dec 2011'], ['Aboard', 'CaseOh · five tapes'], ['Still aboard Odyssey 9', stay], ['Pod hull', K.scrapes ? K.scrapes + (K.scrapes === 1 ? ' scrape' : ' scrapes') + ', key-shaped' : 'Not a mark on it']],
            text: 'The pod came down in the South Pacific one day after it left Jupiter. A ring of keys was still in its lock. Odyssey 9 still answers on the deep space band: three pulses, every eleven seconds.',
            stamp: 'Do not duplicate', button: 'Rewind the tape', next: J.shipStories[6] ? 'One more reel came home in the pod: the splashdown.' : 'End of the recovered tapes.', nextTape: J.shipStories[6] ? 6 : 1,
          });
        }
      }
    }

    // ------------------------------------------------------------ the picture
    function viewCam(cam, look) {
      if (T.view === 'bay') {
        cam.up.set(0, 0, -1);
        if (K.up) {
          cam.position.set(0, YF - HD - 0.66, 0.04);
          cam.lookAt(tmp.set(0, YF + 2, 0));
          cam.rotateY(look.yaw * 0.2); cam.rotateX(look.pitch * 0.2);
          return J.lerp(64, 36, K.upZ);
        }
        cam.position.set(0, YF - 0.08, 0.05);
        cam.lookAt(tmp.set(0, YF - HD, 0));
        cam.rotateY(look.yaw * 0.25); cam.rotateX(look.pitch * 0.25);
        return 40;
      }
      podPos(pp);
      if (K.rear) {
        cam.up.copy(UP);
        cam.position.copy(pp);
        cam.lookAt(AIM);
        cam.rotateY(look.yaw * 0.15); cam.rotateX(look.pitch * 0.15);
        return J.lerp(28, 14, K.zoom);
      }
      // lean a little into where the lane goes next
      laneC(K.s + 20, c2);
      cam.up.copy(UPP);
      cam.position.copy(pp);
      cam.lookAt(tmp.copy(pp).addScaledVector(DP, 60).addScaledVector(RP, (c2.x - K.px) * 0.9).addScaledVector(UPP, (c2.y - K.py) * 0.9));
      cam.rotateZ(K.roll);
      cam.rotateY(look.yaw * 0.5); cam.rotateX(look.pitch * 0.5);
      return mine() ? 62 : 68;
    }

    function keysUpdate(t) {
      const items = xk.items, f = xk.field;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        q.setFromAxisAngle(it.ax, it.ph + it.rate * t).multiply(it.q0);
        if (i >= NL) { sc.setScalar(it.len); m4.compose(it.home, q, sc); f.setMatrixAt(i, m4); continue; }
        if (!K.fly) { f.setMatrixAt(i, ZERO); continue; }
        // shut ahead, open where the pod is and behind it; at the end it shuts again from the ship's end
        let open = 1 - J.smooth(9, 30, it.s - K.s + it.lag * 6), home = it.r;
        if (K.shut > -900) { open *= J.smooth(K.shut - 30, K.shut + 6, it.s - it.lag * 14); home = it.r * 0.45; }
        laneC(it.s, c2);
        rad.set(0, 0, 0).addScaledVector(RP, Math.cos(it.a)).addScaledVector(UPP, Math.sin(it.a));
        const rr = it.r < it.rw ? home + (it.rw - home) * open : it.r;
        pos.copy(it.home).addScaledVector(RP, c2.x).addScaledVector(UPP, c2.y).addScaledVector(rad, rr);
        if (open > 0.01) {
          // standing aside, bits to the road
          orient(qo, ax.copy(DP).multiplyScalar(0.85).addScaledVector(rad, -0.5), rad);
          q.slerp(qo, open * 0.88);
        }
        pos.addScaledVector(tmp.set(0, 1, 0).applyQuaternion(q), -0.5 * it.len);
        sc.setScalar(it.len);
        m4.compose(pos, q, sc);
        f.setMatrixAt(i, m4);
      }
      f.instanceMatrix.needsUpdate = true;
    }

    /* The ones on the mid deck: they watch you, and they get out of your way. */
    function insiders(dt) {
      const t = S.wall, eyes = T.view === 'eyes', here = eyes && P.deck === 'mid' && !P.climb;
      const ey = P.eyeY || y1 + 1.62;
      for (let i = 0; i < mids.length; i++) {
        const m = mids[i], c = m.userData.c;
        if (!eyes) { m.visible = false; m.userData.fresh = true; continue; }
        ctr.copy(MID[i]); ctr.y += 0.03 * Math.sin(t * 0.9 + i * 1.7);
        ax.set(Math.sin(t * 0.31 + i * 2.1), 0.75, Math.cos(t * 0.27 + i * 1.3)).normalize();
        fc.set(Math.cos(t * 0.2 + i), 0.2, Math.sin(t * 0.2 + i));
        let spin = 2.2;
        if (here) {
          const dx = ctr.x - P.x, dz = ctr.z - P.z, d = Math.hypot(dx, dz), k = J.sat((0.95 - d) / 0.95);
          if (k > 0) { ctr.x += (dx / (d + 1e-3)) * k * 0.55; ctr.z += (dz / (d + 1e-3)) * k * 0.55; ctr.y += k * 0.3; }
          const l = Math.hypot(ctr.x, ctr.z); if (l > 1.5) { ctr.x *= 1.5 / l; ctr.z *= 1.5 / l; }
          ctr.y = Math.min(ctr.y, y1 + 1.98);
          ax.set(P.x, ey, P.z).sub(ctr).normalize();           // bit first, at you
          spin = 2.2 + 3 * K.watch;
        }
        orient(qa, ax, fc);
        if (m.userData.fresh) { c.copy(ctr); m.quaternion.copy(qa); m.userData.fresh = false; }
        else { c.lerp(ctr, 1 - Math.exp(-3 * dt)); m.quaternion.slerp(qa, 1 - Math.exp(-spin * dt)); }
        m.position.copy(c).addScaledVector(tmp2.set(0, 1, 0).applyQuaternion(m.quaternion), -0.5 * VLEN);
        m.visible = true;
      }
      if (eyes && (P.deck === 'mid' || P.deck === 'flight') && S.wall > K.jingleAt) {
        K.jingleAt = S.wall + 0.3 + 0.7 * rnd();
        sound.tone(2300 + 2400 * rnd(), 0.07, 0.014 + 0.012 * rnd(), 0, 'sine');
      }
    }

    /* The bay set: the key that comes down, the ring it carries, the lock, the wheel and the lid. */
    function bayAnim(dt) {
      const u = K.uT, al = 0.5 + 0.5 * Math.sin(S.wall * 6.5);
      K.lid = J.damp(K.lid, K.lidTo, K.lidRate, dt);
      K.wh = J.damp(K.wh, K.whTo, 2.4, dt);
      K.duck = J.damp(K.duck, K.duckTo, 3, dt);
      K.upZ = J.damp(K.upZ, K.bay === 'up' ? 1 : 0, K.bay === 'up' ? 0.7 : 2.5, dt);
      lid.rotation.x = -1.45 * K.lid;
      wheel.rotation.y = K.wh;
      const unl = u > 12.6;
      led.color.setRGB(unl ? 0.3 : 2.6, unl ? 2.6 : 0.2, unl ? 0.5 : 0.1);
      L.down.intensity = K.up ? 0 : 0.62;
      L.up.intensity = K.up ? 1.5 : 0;
      L.wall.intensity = K.up ? 0.12 : 0.2;
      L.pod.intensity = (K.up ? 0.5 : 1.6) * J.sat(K.lid * 1.4 + (K.up ? 1 : 0));
      L.alarm.intensity = K.up ? 0 : 0.25 + 1.5 * al;
      L.strip.color.setRGB(0.5 + 2.2 * al, 0.25 + 0.5 * al, 0.2 + 0.4 * al);
      if (K.casIn) seatFigs.cdr.g.position.y = YF - HD - 1.42 - 0.75 * K.duck;
      if (car.visible && S.wall > K.jingleAt) { K.jingleAt = S.wall + 0.25 + 0.6 * rnd(); sound.tone(2300 + 2400 * rnd(), 0.07, 0.016 + 0.012 * rnd(), 0, 'sine'); }
      // the carrier comes down past your shoulder, holds over the hatch, then leaves the way it came
      const ent = J.smooth(5.6, 9.4, u), away = J.smooth(12.9, 14.5, u);
      car.visible = u > 5.6 && away < 0.999;
      ctr.lerpVectors(A0, A1, ent).lerp(A3, away);
      ctr.x += 0.02 * Math.sin(u * 1.3); ctr.z += 0.02 * Math.sin(u * 0.9 + 1);
      ax.set(0.72, -0.22 + 0.06 * Math.sin(u * 0.8), 0.66).normalize();
      orient(car.quaternion, ax, fc.set(0.1 * Math.sin(u * 0.7), 1, 0));
      car.position.copy(ctr).addScaledVector(ax, -0.5 * VLEN);
      // the ship's keys: on its bit, then into the pod's lock, then a quarter turn
      ringG.visible = u > 5.6;
      const seat = J.smooth(10.4, 11.75, u), turn = J.smooth(11.9, 12.6, u);
      tmp.copy(ctr).addScaledVector(ax, 0.5 * VLEN - 0.03 + 0.06 * RS);
      orient(qa, fc.copy(ax).multiplyScalar(-1), tmp2.set(0, 1, 0));
      const ph = 0.6 + (Math.PI / 2) * turn;
      orient(qb, tmp2.set(0, 1, 0), fc.set(Math.cos(ph), 0, Math.sin(ph)));
      ringG.quaternion.copy(qa).slerp(qb, seat);
      ringG.position.copy(tmp).lerp(tmp2.set(PLOCK.x, PLOCK.y + 0.1, PLOCK.z), seat);
    }

    function world(dt, o) {
      o.ring = T.ch.ring || null;
      if (!xk || T.ch !== CH.last) return;
      const me = ME(), bay = T.view === 'bay', pod = T.view === 'pod';
      xk.group.visible = true;
      keysUpdate(S.wall);
      insiders(dt);
      if (bay) bayAnim(dt);
      // the pod
      const fwd = pod && !K.rear;
      K.roll = J.damp(K.roll, fwd ? -K.vx * 0.045 * (S.reduce ? 0.2 : 1) : 0, 4, dt);
      nose.visible = fwd && !mine();
      lamp.intensity = fwd ? 40 : 0;
      if (fwd) {
        podPos(nose.position);
        nose.quaternion.setFromRotationMatrix(mb.makeBasis(RP, UPP, tmp.copy(DP).multiplyScalar(-1)));
        nose.rotateZ(K.roll);
      }
      glow.visible = plume.visible = pod && K.rear;
      if (K.rear) {
        const fl = 0.85 + 0.15 * Math.sin(S.wall * 31) * Math.sin(S.wall * 7.3);
        glow.quaternion.copy(camera.quaternion);
        glow.scale.setScalar(5.5 * fl);
        glow.material.color.setRGB(12 * fl, 15 * fl, 22 * fl);
      }
      // the last key: straight at the lens, bit first, and then it turns
      const h = xk.hero;
      h.visible = K.rear && K.hero >= 0;
      if (h.visible) {
        const LEN = 1.1, come = J.smooth(0, 1.5, K.hero), tip = J.smooth(1.75, 2.62, K.hero), th = (Math.PI / 2) * tip;
        nn.copy(AIM).sub(podPos(pp)).normalize();                                 // the way the aft camera looks
        tmp.crossVectors(nn, UP).normalize(); tmp2.crossVectors(tmp, nn);         // right and up, as the camera has them
        // held up in front of the lens, bow high and bit low; then the bit swings in at the lens
        ctr.copy(pp).addScaledVector(nn, J.lerp(J.lerp(16, 6.2, come), 0.78, tip)).addScaledVector(tmp, 1.4 * (1 - come)).addScaledVector(tmp2, -2.6 * (1 - come) + 0.03 * Math.sin(K.hero * 2.2));
        ax.set(0, 0, 0).addScaledVector(tmp2, -Math.cos(th)).addScaledVector(nn, -Math.sin(th));
        fc.set(0, 0, 0).addScaledVector(nn, -Math.cos(th)).addScaledVector(tmp2, Math.sin(th)).addScaledVector(tmp, 0.25 * Math.sin(K.hero * 1.7) * (1 - tip));
        orient(h.quaternion, ax, fc);
        h.scale.setScalar(LEN);
        h.position.copy(ctr).addScaledVector(ax, -0.5 * LEN);
      }
      if (pod) { o.expMax = 2.6; o.gain = K.rear ? 1.0 : 1.3; }
      if (T.busy !== 'ended') T.burn = J.damp(T.burn, K.burnTo, 1.4, dt);
      // things you say the first time you see them
      if (T.view === 'eyes' && !P.climb && !T.busy) {
        if (P.deck === 'mid' && !K.saidMid) { K.saidMid = true; say(me.tag, 'They are all over the mid deck. They are moving out of my way.', 4.5, true); }
        if (P.deck === 'flight' && !K.saidUp) { K.saidUp = true; say(me.tag, 'Still in our seats. The key in the start lock is turned all the way over.', 4.5, true); }
      }
    }

    function hint() {
      const key = !ui.coarse;
      if (T.busy === 'tapes5') return 'Pulling the tapes';
      if (T.busy === 'bay5') {
        if (K.bay === 'unlock') return K.canGo ? (mine() ? 'The couch is yours · climb into the pod' : 'CaseOh takes the tapes home · seal the pod') : 'At the propulsion bay';
        if (K.bay === 'up') return 'In the pod · pull the hatch shut';
        return '';
      }
      if (T.busy === 'pod5') return T.seq.done ? '' : key ? 'W A S D keep the pod in the lane' : 'Left thumb keeps the pod in the lane';
      if (T.busy === 'fin5') return '';
      return null;
    }

    return {
      start, reset, use, useTxt, seq, world, hint, viewCam, leaveView,
      tapeView: () => T.view === 'pod' && (K.rear || !mine()),
      viewInside: () => (T.view === 'bay' ? bayScene : null),
      viewSnow: () => (T.view === 'pod' ? K.snow : 0),
      // for automated checks
      K, lane: laneC, jump: { bay: startBay, pod: startPod, fin: startFin }, get keys() { return xk; },
    };
  };
})();
