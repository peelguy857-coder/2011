/* Walking out to the vehicle: the crew van on the apron, the tower lift, the
   crew access level and the arm to the hatch. The player either walks it or
   lets the character go on alone while watching the cameras. Coordinates are
   the pad's own (ground at y = 0, vehicle centreline at the origin). */
(function () {
  const J = window.J11;
  const THREE = window.THREE;

  const H = 68.3;                       // crew access level
  const RIDE = 6.5;                     // lift ride, seconds
  const LIFT = { x: -13.8, z: 0 }, DOOR = { x: -16.5, z: 0 };
  const PIV = { x: -10, z: 3.2 };
  const AL = Math.hypot(7.5, 3.2), AX = 7.5 / AL, AZ = -3.2 / AL, NX = -AZ, NZ = AX;
  const armPt = (s, n) => ({ x: PIV.x + s * AX + n * NX, z: PIV.z + s * AZ + n * NZ });
  const VAN = { x: -52, z: 30 };
  const GP = [[-45, 25], [-30, 12], [DOOR.x, DOOR.z]];
  const a1 = armPt(1.2, -0.25), a2 = armPt(5.4, 0);
  const TP = [[-11.2, 1.6], [-9.9, 2.7], [a1.x, a1.z], [a2.x, a2.z]];   // round the end of the rail, then along the arm

  const inGround = (x, z) => {
    if (Math.hypot(x + 30, z - 14) > 64) return false;
    if (Math.hypot(x, z) < 12) return false;
    if (Math.hypot(x + 13.2, z) < 3.1) return false;
    if (Math.abs(x - VAN.x) < 1.55 && Math.abs(z - VAN.z) < 3.3) return false;
    return true;
  };
  const inTop = (x, z) => {
    if (x > -12.35 && x < -9.75 && Math.abs(z) < 3.0) return true;
    const dx = x - PIV.x, dz = z - PIV.z, s = dx * AX + dz * AZ, n = dx * NX + dz * NZ;
    return s > 0.3 && s < 5.7 && Math.abs(n) < 0.85;
  };
  const ease = (t) => { t = J.sat(t); return t * t * (3 - 2 * t); };

  class Boarding {
    constructor(padRoot) {
      const root = (this.root = new THREE.Group());
      padRoot.add(root);
      const van = J.buildVan(); van.position.set(VAN.x, 0, VAN.z); root.add(van);
      const steel = new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.6, metalness: 0.5 });
      const yel = new THREE.MeshStandardMaterial({ color: 0xc79a1a, roughness: 0.6, metalness: 0.2 });
      const box = (sx, sy, sz, x, y, z, m, parent) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; (parent || root).add(b); return b; };
      box(6.9, 0.12, 6.2, -12.95, H - 0.1, 0, steel);                       // crew access level deck
      box(0.08, 0.08, 5.6, -9.72, H + 1.05, -0.4, yel);                     // rail on the vehicle side, open at the arm
      for (const z of [-3.1, -1.2, 0.9]) box(0.07, 1.05, 0.07, -9.72, H + 0.5, z, yel);
      const car = (this.car = new THREE.Group());
      box(2.05, 0.1, 2.05, 0, -0.05, 0, steel, car);
      box(2.05, 0.08, 2.05, 0, 2.45, 0, steel, car);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.07, 2.5, 0.07, sx * 0.98, 1.2, sz * 0.98, yel, car);
      for (const sz of [-1, 1]) box(2.0, 0.06, 0.06, 0, 1.05, sz * 0.98, yel, car);
      car.position.set(LIFT.x, 0, LIFT.z);
      root.add(car);
      this.w = J.CREW.map((def) => {
        const fig = J.buildFigure(def);
        root.add(fig.g);
        return { id: def.id, def, fig, x: 0, y: 0, z: 0, yaw: 0, stage: 'ground', wp: 0, t: 0, delay: 0, off: 0 };
      });
      this.me = this.w[1];
      this.H = H;
    }

    reset(who) {
      this.me = this.w.find((w) => w.id === who) || this.w[1];
      let k = 0;
      for (const w of this.w) {
        const mine = w === this.me;
        const i = mine ? 3 : k++;
        w.x = VAN.x + 2.6 + (mine ? 0.9 : 0); w.z = VAN.z - 2.2 + i * 1.15; w.y = 0;
        w.stage = 'ground'; w.wp = 0; w.t = 0;
        w.delay = mine ? 5.5 : 0.8 + i * 1.7;
        w.off = mine ? 0 : (i - 1) * 0.55;
        w.yaw = Math.atan2(DOOR.x - w.x, DOOR.z - w.z);
        this.root.add(w.fig.g);
        w.fig.g.visible = true;
        w.fig.g.quaternion.identity();
        w.fig.walk(0, false);
        this._place(w);
      }
      this.car.position.y = 0;
      this.manual = false;
    }

    _place(w) {
      w.fig.g.position.set(w.x, w.y, w.z);
      w.fig.g.rotation.set(0, w.yaw, 0);
    }

    _ride(w, dt) {
      w.t += dt;
      w.y = H * ease(w.t / RIDE);
      w.x = LIFT.x; w.z = LIFT.z;
      if (w.t >= RIDE) { w.stage = 'top'; w.x = -12.1; w.z = 0.2; w.y = H; w.wp = 0; w.yaw = Math.PI / 2; }
    }

    _auto(w, dt) {
      if (w.delay > 0) { w.delay -= dt; w.fig.walk(0, false); return; }
      if (w.stage === 'lift') { this._ride(w, dt); w.fig.walk(0, false); return; }
      if (w.stage === 'aboard') return;
      const list = w.stage === 'ground' ? GP : TP;
      const last = w.wp >= list.length - 1;
      const p = list[Math.min(w.wp, list.length - 1)];
      const tx = p[0] + (last || w.stage !== 'ground' ? 0 : w.off * 0.6), tz = p[1] + (last || w.stage !== 'ground' ? 0 : w.off);
      const dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz);
      const v = w.stage === 'ground' ? 1.9 : 1.35, step = Math.min(d, v * dt);
      if (d > 1e-3) { w.x += (dx / d) * step; w.z += (dz / d) * step; w.yaw = Math.atan2(dx, dz); }
      w.fig.walk(step, true);
      if (d < 0.25) {
        w.wp++;
        if (w.wp >= list.length) {
          if (w.stage === 'ground') { w.stage = 'lift'; w.t = 0; }
          else { w.stage = 'aboard'; w.fig.g.visible = false; }
        }
      }
    }

    _nearest(w) {
      const list = w.stage === 'ground' ? GP : TP;
      let best = 0, bd = 1e9;
      for (let i = 0; i < list.length; i++) { const d = Math.hypot(list[i][0] - w.x, list[i][1] - w.z); if (d < bd) { bd = d; best = i; } }
      if (best < list.length - 1) {
        const a = list[best], b = list[best + 1];
        if (Math.hypot(b[0] - w.x, b[1] - w.z) < Math.hypot(b[0] - a[0], b[1] - a[1])) best++;
      }
      w.wp = best;
    }

    _manual(w, dt, inp) {
      if (w.stage === 'lift') { this._ride(w, dt); return; }
      if (w.stage === 'aboard') return;
      const top = w.stage === 'top', ok = top ? inTop : inGround;
      const v = top ? 2.3 : 3.6;
      const fx = -Math.sin(inp.yaw), fz = -Math.cos(inp.yaw), rx = Math.cos(inp.yaw), rz = -Math.sin(inp.yaw);
      let mx = fx * inp.fwd + rx * inp.right, mz = fz * inp.fwd + rz * inp.right;
      const m = Math.hypot(mx, mz);
      if (m > 1) { mx /= m; mz /= m; }
      const nx = w.x + mx * v * dt, nz = w.z + mz * v * dt;
      const ox = w.x, oz = w.z;
      if (ok(nx, nz)) { w.x = nx; w.z = nz; }
      else if (ok(nx, w.z)) w.x = nx;
      else if (ok(w.x, nz)) w.z = nz;
      const moved = Math.hypot(w.x - ox, w.z - oz);
      if (moved > 1e-4) w.yaw = Math.atan2(w.x - ox, w.z - oz);
      w.fig.walk(moved, moved > 1e-4);
      this.bob = (this.bob || 0) + moved * 3.4;
      if (!top && Math.hypot(w.x - DOOR.x, w.z - DOOR.z) < 1.3) { w.stage = 'lift'; w.t = 0; this.event = 'lift'; }
      if (top) {
        const dx = w.x - PIV.x, dz = w.z - PIV.z;
        if (dx * AX + dz * AZ > 5.1) { w.stage = 'aboard'; w.fig.g.visible = false; this.event = 'aboard'; }
      }
    }

    /* inp: { fwd, right (-1..1), yaw (view heading), manual (player is driving) } */
    update(dt, inp) {
      this.event = null;
      const me = this.me;
      const wasStage = me.stage;
      if (inp.manual !== this.manual) { this.manual = inp.manual; if (!inp.manual && (me.stage === 'ground' || me.stage === 'top')) { this._nearest(me); me.delay = 0; } }
      for (const w of this.w) {
        if (w === me && inp.manual) this._manual(w, dt, inp);
        else this._auto(w, dt);
        this._place(w);
      }
      if (me.stage !== wasStage && !this.event) this.event = me.stage === 'lift' ? 'lift' : me.stage === 'aboard' ? 'aboard' : me.stage === 'top' ? 'top' : null;
      if (me.stage !== wasStage && me.stage === 'top' && !this.event) this.event = 'top';
      this.car.position.y = me.stage === 'lift' ? me.y : me.stage === 'ground' ? 0 : H;
    }

    eye(v) {
      const me = this.me;
      const b = me.stage === 'lift' ? 0 : Math.sin(this.bob || 0) * 0.022;
      return v.set(me.x, me.y + 1.66 + b, me.z);
    }
    /* Where to go next, for the on-screen marker. */
    target(v) {
      const me = this.me;
      if (me.stage === 'ground') { v.set(DOOR.x, 1.5, DOOR.z); return 'LIFT'; }
      if (me.stage === 'top') {
        // first the gap in the rail where the arm starts, then the hatch at its far end
        if (me.x < -9.75) { v.set(-9.55, H + 1.2, 2.72); return 'ARM'; }
        const p = armPt(5.3, 0); v.set(p.x, H + 1.5, p.z); return 'HATCH';
      }
      return null;
    }
    count() {
      const c = { ground: 0, lift: 0, top: 0, aboard: 0 };
      for (const w of this.w) c[w.stage]++;
      return c;
    }
    get meAboard() { return this.me.stage === 'aboard'; }
    get allAboard() { return this.w.every((w) => w.stage === 'aboard'); }
    skip() { for (const w of this.w) { w.stage = 'aboard'; w.fig.g.visible = false; w.delay = 0; } this.car.position.y = H; }
    showMe(v) { if (this.me.stage !== 'aboard') this.me.fig.g.visible = v; }
    /* Heading that faces the next waypoint: used when the player takes over. */
    facing() {
      const me = this.me, v = new THREE.Vector3();
      if (!this.target(v)) return 0;
      return Math.atan2(-(v.x - me.x), -(v.z - me.z));
    }
  }
  J.Boarding = Boarding;
})();
