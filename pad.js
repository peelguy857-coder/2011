/* Launch Complex 9: mount, umbilical tower with swing arms, lightning masts,
   propellant farm, water tower, integration building and windsocks.
   The ground itself is drawn by the environment shader; these are the things
   that stand on it. Group origin is the pad centre at ground level. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;

  J.PAD_H = 7.0; // height of the launch mount deck: the rocket's base sits here

  function canvasTex(w, h, draw, srgb) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    return t;
  }

  /* Collects box-shaped members and bakes them into one instanced mesh. */
  class Lattice {
    constructor() { this.items = []; }
    // a beam of square section s from point a to point b
    beam(a, b, s) {
      const d = new THREE.Vector3().subVectors(b, a);
      const len = d.length();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      const m = new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(s, len, s));
      this.items.push(m);
    }
    box(cx, cy, cz, sx, sy, sz) {
      this.items.push(new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)));
    }
    build(mat) {
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, this.items.length);
      this.items.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      return mesh;
    }
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  J.buildPad = function () {
    const root = new THREE.Group();
    const H = J.PAD_H;
    const sh = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
    const mConc = new THREE.MeshStandardMaterial({ color: 0x77736b, roughness: 0.9, metalness: 0 });
    const mScorch = new THREE.MeshStandardMaterial({ color: 0x2a2725, roughness: 0.85, metalness: 0.1 });
    const mSteel = new THREE.MeshStandardMaterial({ color: 0x8b9094, roughness: 0.55, metalness: 0.55 });
    const mSteelDk = new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.6, metalness: 0.5 });
    const mRed = new THREE.MeshStandardMaterial({ color: 0xa3261c, roughness: 0.55, metalness: 0.3 });
    const mWhite = new THREE.MeshStandardMaterial({ color: 0xe2e2de, roughness: 0.5, metalness: 0.05 });
    const mYellow = new THREE.MeshStandardMaterial({ color: 0xc79a1a, roughness: 0.6, metalness: 0.2 });
    const mats = [mConc, mScorch, mSteel, mSteelDk, mRed, mWhite, mYellow];

    // ---- launch mount: a deck with a square opening over the flame trench
    const mount = new Lattice();
    const o = 7.6, hole = 4.7, th = 2.2;
    mount.box(0, H - th / 2, (o + hole) / 2, 2 * o, th, o - hole);
    mount.box(0, H - th / 2, -(o + hole) / 2, 2 * o, th, o - hole);
    mount.box((o + hole) / 2, H - th / 2, 0, o - hole, th, 2 * hole);
    mount.box(-(o + hole) / 2, H - th / 2, 0, o - hole, th, 2 * hole);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mount.box(sx * 6.2, (H - th) / 2, sz * 6.2, 2.6, H - th, 2.6);
    root.add(mount.build(mConc));
    const defl = new Lattice();
    for (const s of [-1, 1]) {
      const m = new THREE.Matrix4().compose(V(0, 2.3, s * 2.6), new THREE.Quaternion().setFromEuler(new THREE.Euler(s * 0.75, 0, 0)), V(9.4, 0.5, 7.2));
      defl.items.push(m);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) defl.box(sx * 3.86 * 0.7071 * 1.0, H + 0.25, sz * 3.86 * 0.7071 * 1.0, 1.5, 0.5, 1.5);
    root.add(defl.build(mScorch));
    // deluge pipes
    const pipes = new Lattice();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      pipes.beam(V(sx * 7, 0, sz * 7), V(sx * 7, H + 3.2, sz * 7), 0.5);
      pipes.beam(V(sx * 7, H + 3.2, sz * 7), V(sx * 5.4, H + 2.6, sz * 5.4), 0.5);
    }
    pipes.beam(V(-60, 0.5, -112), V(-9, 0.5, -9), 0.7);
    pipes.beam(V(118, 0.6, -80), V(9, 0.6, -6), 0.45);
    pipes.beam(V(134, 0.6, 66), V(9, 0.6, 6), 0.45);
    pipes.beam(V(-40, 0.6, 140), V(-6, 0.6, 9), 0.45);
    root.add(pipes.build(mSteel));

    // ---- umbilical tower, west of the vehicle
    const tw = new Lattice(), twRed = new Lattice(), twDk = new Lattice();
    const tx = -13.2, half = 3.2, top = 88, lev = 6;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) tw.beam(V(tx + sx * half, 0, sz * half), V(tx + sx * half, top, sz * half), 0.55);
    for (let y = lev, k = 0; y <= top + 0.1; y += lev, k++) {
      const L = y > top - 13 ? twRed : tw;
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (let i = 0; i < 4; i++) {
        const a = c[i], b = c[(i + 1) % 4];
        L.beam(V(tx + a[0] * half, y, a[1] * half), V(tx + b[0] * half, y, b[1] * half), 0.32);
        const up = k % 2 === i % 2;
        L.beam(V(tx + a[0] * half, y - (up ? lev : 0), a[1] * half), V(tx + b[0] * half, y - (up ? 0 : lev), b[1] * half), 0.2);
      }
      twDk.box(tx, y + 0.12, 0, 2 * half - 0.3, 0.12, 2 * half - 0.3);
      // handrail line on the vehicle side
      twDk.beam(V(tx + half + 0.05, y + 1.1, -half), V(tx + half + 0.05, y + 1.1, half), 0.07);
    }
    twDk.box(tx - 0.6, top / 2, 0, 2.3, top, 2.3); // lift shaft
    twRed.beam(V(tx, top, 0), V(tx, top + 16, 0), 0.5);
    tw.beam(V(tx, top + 16, 0), V(tx, top + 24, 0), 0.16);
    root.add(tw.build(mSteel), twRed.build(mRed), twDk.build(mSteelDk));

    // swing arms: pivot at the tower's south-east column, reach to the vehicle
    const arms = [];
    function arm(y, reach, kind, w) {
      const g = new THREE.Group();
      g.position.set(tx + half, H + y, half);
      const L = new Lattice();
      const tipX = -tx - half - reach, tipZ = -half; // toward the vehicle centreline
      const dir = V(tipX, 0, tipZ);
      const len = dir.length();
      const yaw = Math.atan2(-tipZ, tipX);
      const inner = new THREE.Group();
      inner.rotation.y = yaw;
      const LL = new Lattice();
      for (const s of [-1, 1]) {
        const gate = kind === 'crew' && s === -1 ? 2.2 : 0; // open bay where the crew step on from the tower
        LL.beam(V(0, 0, s * w), V(len, 0, s * w), 0.24);
        LL.beam(V(gate, 1.9, s * w), V(len, 1.9, s * w), 0.2);
        for (let x = gate; x < len - 0.5; x += 2.2) LL.beam(V(x, 0, s * w), V(Math.min(len, x + 2.2), 1.9, s * w), 0.11);
      }
      LL.box(len / 2, 0.06, 0, len, 0.1, 2 * w);
      inner.add(LL.build(kind === 'crew' ? mWhite : mSteel));
      if (kind === 'crew') {
        const room = sh(new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.9, 3.0), mWhite));
        room.position.set(len - 1.4, 1.5, 0); inner.add(room);
      } else {
        const plate = sh(new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 2.2), mYellow));
        plate.position.set(len - 0.1, 1.0, 0); inner.add(plate);
        const hose = sh(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, len, 8), mSteelDk));
        hose.rotation.z = Math.PI / 2; hose.position.set(len / 2, 0.5, 0.4); inner.add(hose);
      }
      g.add(inner);
      root.add(g);
      const a = { g, kind, open: 0, target: 0 };
      arms.push(a);
      return a;
    }
    arm(21, 2.75, 'core', 0.8);
    arm(50.5, 2.35, 'upper', 0.8);
    arm(61.2, 2.5, 'crew', 1.1);

    // ---- lightning protection: four masts and a catenary
    const masts = new THREE.Group();
    const wirePts = [];
    const mastTop = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * 80, z = sz * 80;
      const m = sh(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.7, 90, 10), mSteel));
      m.position.set(x, 45, z); masts.add(m);
      const f = sh(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 16, 8), mWhite));
      f.position.set(x, 98, z); masts.add(f);
      mastTop.push(V(x, 106, z));
      // down conductors
      wirePts.push(V(x, 106, z), V(x + sx * 62, 0, z + sz * 62));
    }
    const order = [0, 1, 3, 2, 0];
    for (let i = 0; i < 4; i++) {
      const a = mastTop[order[i]], b = mastTop[order[i + 1]];
      for (let k = 0; k < 12; k++) {
        const t0 = k / 12, t1 = (k + 1) / 12;
        const p0 = a.clone().lerp(b, t0), p1 = a.clone().lerp(b, t1);
        p0.y -= 9 * Math.sin(Math.PI * t0); p1.y -= 9 * Math.sin(Math.PI * t1);
        wirePts.push(p0, p1);
      }
    }
    const wires = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wirePts), new THREE.LineBasicMaterial({ color: 0x1a1a1c, transparent: true, opacity: 0.8 }));
    masts.add(wires);
    root.add(masts);

    // ---- water tower for the sound suppression deluge
    const wt = new THREE.Group();
    wt.position.set(-62, 0, -118);
    const tank = sh(new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 9, 28), mWhite)); tank.position.y = 44; wt.add(tank);
    const roof = sh(new THREE.Mesh(new THREE.ConeGeometry(8.3, 3, 28), mWhite)); roof.position.y = 50; wt.add(roof);
    const bowl = sh(new THREE.Mesh(new THREE.SphereGeometry(8, 28, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mWhite)); bowl.scale.y = 0.5; bowl.position.y = 39.5; wt.add(bowl);
    const wl = new Lattice();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3, b = ((i + 1) * Math.PI) / 3;
      wl.beam(V(Math.sin(a) * 9, 0, Math.cos(a) * 9), V(Math.sin(a) * 6.8, 40, Math.cos(a) * 6.8), 0.5);
      for (const y of [12, 26]) wl.beam(V(Math.sin(a) * (9 - y * 0.055), y, Math.cos(a) * (9 - y * 0.055)), V(Math.sin(b) * (9 - y * 0.055), y, Math.cos(b) * (9 - y * 0.055)), 0.2);
    }
    wl.beam(V(0, 0, 0), V(0, 38, 0), 1.3);
    wt.add(wl.build(mSteel));
    root.add(wt);

    // ---- propellant farm
    function sphere(x, z, r) {
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const s = sh(new THREE.Mesh(new THREE.SphereGeometry(r, 36, 24), mWhite)); s.position.y = r + 2.5; g.add(s);
      const L = new Lattice();
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; L.beam(V(Math.sin(a) * r * 0.92, 0, Math.cos(a) * r * 0.92), V(Math.sin(a) * r * 0.86, r + 2.5, Math.cos(a) * r * 0.86), 0.4); }
      L.beam(V(0, 2 * r + 2.5, 0), V(0, 2 * r + 5, 0), 0.5);
      g.add(L.build(mSteel));
      root.add(g);
    }
    sphere(120, -84, 8.5);
    sphere(138, 70, 10);
    for (const z of [146, 156]) {
      const t = sh(new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 20, 22), mWhite));
      t.rotation.z = Math.PI / 2; t.position.set(-42, 4.4, z); root.add(t);
      for (const sx of [-1, 1]) { const c = sh(new THREE.Mesh(new THREE.SphereGeometry(3.2, 18, 12), mWhite)); c.scale.x = 0.5; c.position.set(-42 + sx * 10, 4.4, z); root.add(c); }
    }

    // ---- floodlight towers
    const floodMat = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
    const fl = new Lattice();
    const lamps = new Lattice();
    for (const [x, z] of [[-105, 62], [-105, -62], [96, 40], [96, -40]]) {
      fl.beam(V(x, 0, z), V(x, 34, z), 0.7);
      fl.box(x, 34.5, z, 5.5, 2.2, 0.8);
      const m = new THREE.Matrix4().compose(V(x - Math.sign(x) * 0.5, 34.5, z), new THREE.Quaternion(), V(0.25, 1.8, 5));
      lamps.items.push(m);
    }
    root.add(fl.build(mSteelDk));
    const lampMesh = lamps.build(floodMat); lampMesh.castShadow = false; root.add(lampMesh);

    // ---- integration building at the far end of the crawlerway
    const vifTex = canvasTex(512, 1024, (g, w, h) => {
      g.fillStyle = '#c9c9c4'; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 8) { g.fillStyle = x % 16 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)'; g.fillRect(x, 0, 4, h); }
      g.fillStyle = '#8f9396'; g.fillRect(w * 0.3, h * 0.12, w * 0.4, h * 0.88);
      for (let y = h * 0.12; y < h; y += 46) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(w * 0.3, y, w * 0.4, 3); }
      g.fillStyle = '#1e3a5c'; g.fillRect(0, 0, w, h * 0.035);
      J.drawPatch(g, w * 0.5, h * 0.07, 34);
      g.fillStyle = '#23262a'; g.font = '700 54px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center';
      g.fillText('OSA', w * 0.15, h * 0.09); g.fillText('LC-9', w * 0.85, h * 0.09);
      const st = g.createLinearGradient(0, 0, 0, h); st.addColorStop(0, 'rgba(60,55,45,0)'); st.addColorStop(1, 'rgba(60,55,45,0.22)');
      g.fillStyle = st; g.fillRect(0, 0, w, h);
    }, true);
    const mVif = new THREE.MeshStandardMaterial({ map: vifTex, roughness: 0.7, metalness: 0.15 });
    mats.push(mVif);
    const vif = sh(new THREE.Mesh(new THREE.BoxGeometry(40, 84, 46), [mWhite, mVif, mWhite, mWhite, mWhite, mWhite]));
    vif.position.set(-600, 42, 0); root.add(vif);
    const wing = sh(new THREE.Mesh(new THREE.BoxGeometry(60, 15, 38), mWhite)); wing.position.set(-640, 7.5, 44); root.add(wing);
    const blk = sh(new THREE.Mesh(new THREE.BoxGeometry(22, 6, 14), mConc)); blk.position.set(-170, 3, 196); root.add(blk);
    const blk2 = sh(new THREE.Mesh(new THREE.BoxGeometry(10, 4, 8), mConc)); blk2.position.set(162, 2, -150); root.add(blk2);

    // ---- windsocks: the quickest read on the surface wind
    const sockTex = canvasTex(8, 64, (g) => { for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#e9e6dc' : '#d5571c'; g.fillRect(0, i * 12.8, 8, 12.8); } }, true);
    const mSock = new THREE.MeshStandardMaterial({ map: sockTex, roughness: 0.8, side: THREE.DoubleSide });
    const socks = [];
    for (const [x, z, hgt] of [[150, 118, 9], [-756, 1033, 7], [-250, -40, 9]]) {
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const pole = sh(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, hgt, 8), mSteel)); pole.position.y = hgt / 2; g.add(pole);
      const piv = new THREE.Group(); piv.position.y = hgt; g.add(piv);
      const droop = new THREE.Group(); piv.add(droop);
      const sock = sh(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.5, 3.4, 14, 1, true), mSock));
      sock.rotation.z = Math.PI / 2; sock.position.x = 1.7; droop.add(sock);
      root.add(g);
      socks.push({ piv, droop, ph: x * 0.01 });
    }

    const pad = { root, arms, socks, mats, floodMat, wires, t: 0 };
    /* s: { dt, wind:{x,z}, windSpd, dark (0..1), armsOut: {core, upper, crew} booleans, time } */
    pad.update = function (s) {
      pad.t += s.dt;
      for (const a of arms) {
        a.target = s.armsOut[a.kind] ? 1 : 0;
        const speed = a.kind === 'crew' ? 0.11 : 0.9;
        a.open = J.clamp(a.open + Math.sign(a.target - a.open) * speed * s.dt, 0, 1);
        const e = a.open * a.open * (3 - 2 * a.open);
        a.g.rotation.y = -e * (a.kind === 'crew' ? 1.25 : 0.95);
      }
      const ang = Math.atan2(-s.wind.z, s.wind.x);
      for (const k of socks) {
        const fl = J.noise1(pad.t * 1.7 + k.ph, 4);
        k.piv.rotation.y = ang + fl * 0.22 * (1.2 - Math.min(1, s.windSpd / 12));
        const lift = J.sat(s.windSpd / 9);
        k.droop.rotation.z = -(1 - lift) * 1.35 + J.noise1(pad.t * 4.3 + k.ph, 9) * 0.07 * (0.3 + lift);
      }
      const k = 30 * J.smooth(0.45, 0.85, s.dark);
      floodMat.color.setRGB(k, k * 0.93, k * 0.8);
    };
    return pad;
  };
})();
