/* Odyssey 9 ascent model. A point mass with attitude, flown in a local frame
   (x downrange east, y altitude, z crossrange south) with the frame terms that
   make a flat frame behave like a round planet. Pure logic, no rendering. */
(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const J = root.J11;
  const G0 = J.G0, R = J.R, MU = J.MU;

  const V = (J.Vehicle = {
    core: { prop: 380e3, dry: 30e3, Fsl: 5.2e6, Fvac: 5.75e6, isp: 338, minThr: 0.55 },
    srb: { n: 4, prop: 45e3, dry: 5.5e3, F: 1.62e6, burn: 76 },
    s2: { prop: 35e3, dry: 4.2e3, F: 6.2e5, isp: 451 },
    payload: 22e3,
    les: 4.2e3,
    area: 36,
    areaCore: 21,
    CNa: 3.0,
    Lmax: 3350, // structural limit on q * alpha, Pa * rad
    gLimit: 4.0,
    kick: 0.062, // pitch-over, rad
    targetAlt: 185e3,
  });

  const DEG = Math.PI / 180;

  const BIAS_MAX = 12; // the most lean the stick may ask for, deg

  class Flight {
    constructor(wx) {
      this.wx = wx; // object with windAt(h, t) or null
      this.reset();
    }

    reset() {
      this.t = 0; // mission elapsed time, s (starts at liftoff)
      this.phase = 'pre'; // pre | boost | core | coast | s2 | orbit | fail
      this.x = 0; this.y = 0; this.z = 0;
      this.vx = 0; this.vy = 0; this.vz = 0;
      this.pitch = 0; this.yaw = 0; // attitude: pitch from vertical toward +x, yaw toward +z
      this.trimP = 0; this.trimY = 0;
      this.coreProp = V.core.prop; this.srbProp = V.srb.prop; this.s2Prop = V.s2.prop;
      this.srbOn = false; this.srbAttached = true; this.coreAttached = true; this.lesAttached = true;
      this.coreThr = 0; this.s2Thr = 0; this.srbThr = 0;
      this.q = 0; this.qMax = 0; this.mach = 0; this.g = 1; this.alphaP = 0; this.alphaY = 0;
      this.load = 0; this.loadMax = 0; this.strain = 0;
      this.closed = false; this.tgo = 0; this.coastT = 0;
      this.upset = false; this.upsetT = 0; this.driftP = 0; this.driftY = 0;
      this.events = [];
      this.fresh = []; // events raised during the latest step
      this.fail = null;
      this.maxQPassed = false; this.mach1 = false; this.towerClear = false;
      this.wind = { x: 0, z: 0 };
      this.thrust = 0;
      this.orbit = null;
      this._hold = Math.PI / 2;
      this.gt = false;
      this.steerLoss = 0;
    }

    mass() {
      let m = V.payload + V.s2.dry + this.s2Prop;
      if (this.lesAttached) m += V.les;
      if (this.coreAttached) m += V.core.dry + this.coreProp;
      if (this.srbAttached) m += V.srb.n * (V.srb.dry + this.srbProp);
      return m;
    }

    event(name) {
      const e = { name, t: this.t, alt: this.y, v: Math.hypot(this.vx, this.vy, this.vz) };
      this.events.push(e);
      this.fresh.push(e);
    }

    liftoff() {
      this.phase = 'boost';
      this.srbOn = true;
      this.coreThr = 1;
      this.t = 0;
      this.event('LIFTOFF');
    }

    /* Lightning strike: the guidance platform starts to drift until SCE is switched to AUX. */
    strike() {
      if (this.phase === 'pre' || this.phase === 'orbit' || this.phase === 'fail') return;
      this.upset = true;
      this.upsetT = 0;
      this.event('LIGHTNING STRIKE');
    }

    sceAux() {
      if (!this.upset) return false;
      this.upset = false;
      this.event('SCE TO AUX');
      return true;
    }

    /* Seconds of burn left to gain dv of horizontal speed, across staging. */
    _tgo(dv, m) {
      let t = 0;
      if (this.coreAttached && this.coreProp > 0) {
        const ve = V.core.isp * G0;
        const md = (V.core.Fvac / ve) * Math.max(this.coreThr, V.core.minThr);
        const dvMax = ve * Math.log(m / (m - this.coreProp));
        if (dv <= dvMax) return (m / md) * (1 - Math.exp(-dv / ve));
        t += this.coreProp / md + 7;
        dv -= dvMax;
        m = V.payload + V.s2.dry + this.s2Prop + (this.lesAttached && this.y < 90e3 ? V.les : 0);
      }
      const ve2 = V.s2.isp * G0;
      const md2 = V.s2.F / ve2;
      const dvMax2 = ve2 * Math.log(m / Math.max(1, m - this.s2Prop));
      t += (m / md2) * (1 - Math.exp(-Math.min(dv, dvMax2) / ve2));
      return t;
    }

    step(dt, inp) {
      this.fresh.length = 0;
      if (this.phase === 'pre' || this.phase === 'orbit' || this.phase === 'fail') return;
      inp = inp || {};
      this.t += dt;
      const t = this.t;
      const h = Math.max(0, this.y);
      const r = R + h;
      let m = this.mass();

      // --- propulsion
      const pr = Math.exp(-h / 7400); // ambient pressure ratio
      let F = 0;
      if (this.srbAttached && this.srbOn) {
        const tb = V.srb.burn;
        const shape = t < 0.25 ? t / 0.25 : t < tb - 8 ? 1.04 - 0.1 * (t / tb) : Math.max(0, (tb - t) / 8) * 0.96;
        this.srbThr = shape;
        const f = V.srb.n * V.srb.F * shape;
        F += f;
        this.srbProp = Math.max(0, this.srbProp - (V.srb.prop / (tb - 4.2)) * shape * dt);
        if (t >= tb) { this.srbOn = false; this.srbThr = 0; }
      }
      if (this.srbAttached && !this.srbOn && t >= V.srb.burn + 1.2) {
        this.srbAttached = false;
        this.phase = 'core';
        this.event('BOOSTER SEP');
        m = this.mass();
      }
      if (this.coreAttached && this.coreProp > 0 && (this.phase === 'boost' || this.phase === 'core')) {
        const full = V.core.Fvac - (V.core.Fvac - V.core.Fsl) * pr;
        // Throttle bucket through max q, then hold the crew g limit.
        let thr = J.clamp(1 - (this.q - 21000) / 30000, 0.68, 1);
        const others = F;
        const gThr = (V.gLimit * G0 * m - others) / full;
        thr = J.clamp(Math.min(thr, gThr), V.core.minThr, 1);
        this.coreThr = J.damp(this.coreThr, thr, 4, dt);
        F += full * this.coreThr;
        this.coreProp -= (V.core.Fvac / (V.core.isp * G0)) * this.coreThr * dt;
        if (this.coreProp <= 0) {
          this.coreProp = 0; this.coreThr = 0;
          this.phase = 'coast'; this.coastT = 0;
          this.event('MECO');
        }
      } else if (this.phase === 'coast') {
        this.coastT += dt;
        if (this.coreAttached && this.coastT > 2.5) { this.coreAttached = false; this.event('STAGE SEP'); }
        if (this.coastT > 7) { this.phase = 's2'; this.s2Thr = 0; this.event('SES-1'); }
      } else if (this.phase === 's2') {
        this.s2Thr = J.damp(this.s2Thr, 1, 3, dt);
        F += V.s2.F * this.s2Thr;
        this.s2Prop -= (V.s2.F / (V.s2.isp * G0)) * this.s2Thr * dt;
      }
      if (this.lesAttached && h > 92e3 && (this.phase === 's2' ? this.s2Thr > 0.9 : this.phase === 'core')) {
        this.lesAttached = false;
        this.event('TOWER JETT');
      }
      this.thrust = F;

      // --- air
      const w = this.wx ? this.wx.windAt(h, undefined) : { x: 0, z: 0 };
      this.wind = w;
      const rvx = this.vx - w.x, rvy = this.vy, rvz = this.vz - w.z;
      const vr = Math.hypot(rvx, rvy, rvz);
      const rho = 1.225 * Math.exp(-h / 7600);
      const q = 0.5 * rho * vr * vr;
      this.q = q;
      const cs = Math.max(295, 340 - h * 0.0041);
      this.mach = vr / cs;
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
      const bx = sp * cy, by = cp * cy, bz = sy;
      let ap = 0, ay = 0, nx = 0, ny = 0, nz = 0;
      if (vr > 1) {
        const ux = rvx / vr, uy = rvy / vr, uz = rvz / vr;
        const bd = bx * ux + by * uy + bz * uz;
        nx = bx - bd * ux; ny = by - bd * uy; nz = bz - bd * uz; // body axis component across the airflow
        ap = nx * cp * cy + ny * -sp * cy;
        ay = nx * -sp * sy + ny * -cp * sy + nz * cy;
      }
      this.alphaP = ap; this.alphaY = ay;
      const alpha = Math.hypot(ap, ay);
      this.load = (q * alpha) / V.Lmax;
      if (this.load > this.loadMax) this.loadMax = this.load;
      const A = this.srbAttached ? V.area : V.areaCore;
      const cd = 0.3 + 0.3 * Math.exp(-Math.pow((this.mach - 1.15) / 0.38, 2));
      // The climb is driven along the guidance attitude, without the pilot's lean: the stick
      // relieves load, it does not bend the path, so nothing comes back at you when you let go.
      const gP = this.pitch - this.trimP, gY = this.yaw - this.trimY;
      const gx = Math.sin(gP) * Math.cos(gY), gy = Math.cos(gP) * Math.cos(gY), gz = Math.sin(gY);
      let fx = F * gx, fy = F * gy, fz = F * gz;
      if (vr > 1) {
        const D = q * cd * A / vr;
        fx -= D * rvx; fy -= D * rvy; fz -= D * rvz;
        const N = q * A * V.CNa, gd = (gx * rvx + gy * rvy + gz * rvz) / vr;
        fx += N * (gx - gd * rvx / vr); fy += N * (gy - gd * rvy / vr); fz += N * (gz - gd * rvz / vr);
      }

      // --- motion
      const g = MU / (r * r);
      const ax = fx / m - (this.vx * this.vy) / r;
      const ayy = fy / m - g + (this.vx * this.vx) / r;
      const az = fz / m;
      this.g = Math.hypot(fx, fy, fz) / m / G0;
      this.vx += ax * dt; this.vy += ayy * dt; this.vz += az * dt;
      this.x += ((this.vx * R) / r) * dt; this.y += this.vy * dt; this.z += this.vz * dt;
      if (this.y < 0 && this.t > 1) { this.y = 0; }

      // --- milestones
      if (!this.towerClear && h > 95) { this.towerClear = true; this.event('TOWER CLEAR'); }
      if (!this.mach1 && this.mach >= 1) { this.mach1 = true; this.event('MACH 1'); }
      if (q > this.qMax) this.qMax = q;
      if (!this.maxQPassed && h > 6000 && q < this.qMax * 0.985) { this.maxQPassed = true; this.event('MAX Q'); }

      // --- guidance
      const v = Math.hypot(this.vx, this.vy, this.vz);
      let Pc, Yc = 0;
      if (!this.closed) {
        if (this.gt) {
          // Reference run: a pure gravity turn after the pitch-over.
          const prog = V.kick * J.smooth(6, 15, t);
          const pro = Math.atan2(this.vx, Math.max(1, this.vy));
          Pc = Math.max(prog, t > 10 ? pro : 0);
        } else {
          // Flights follow the stored pitch program, so wind shows up as angle of attack.
          const tab = Flight.nominal().pitch;
          const i = Math.min(tab.length - 2, Math.floor(t * 2));
          Pc = J.lerp(tab[i], tab[i + 1], J.sat(t * 2 - i));
        }
        if ((h > 42000 && q < 1200) || t > 125) this.closed = true;
      } else {
        const vc = Math.sqrt(MU / (R + V.targetAlt));
        const dv = Math.max(0, vc - this.vx);
        const T = this._tgo(dv, m) * 1.03;
        this.tgo = T;
        if (T > 9 && F > 0) {
          const Aneed = (6 * (V.targetAlt - h) - 4 * this.vy * T) / (T * T);
          const geff = g - (this.vx * this.vx) / r;
          const sinEl = J.clamp((Aneed + geff) / (F / m), -0.3, 0.93);
          this._hold = Math.PI / 2 - Math.asin(sinEl);
        } else if (F <= 0 && this.phase === 'coast') {
          // keep the attitude through staging
        }
        Pc = this._hold;
        Yc = J.clamp(-this.vz / Math.max(200, v) * 1.5 - this.z * 2e-6, -0.12, 0.12);
      }

      // --- pilot trim and lightning upset
      // The stick asks for load, not for an angle: full stick is worth about one ring of the
      // load indicator wherever the air is thick enough to matter, and it leans the vehicle at
      // once, so the dot follows the thumb and stays put while it is held. Thin air fades it
      // out: nothing to relieve up there. Lean into the wind through max q, then let go.
      const bias = J.clamp((1.3 * V.Lmax) / Math.max(q, 1), 7 * DEG, BIAS_MAX * DEG) * J.smooth(200, 2500, q);
      if (!this.upset) {
        let sx = J.clamp(inp.sx || 0, -1, 1), sy = J.clamp(inp.sy || 0, -1, 1);
        // Load relief: near the limit the stick still pulls the dot in, but will not push it further out.
        if (this.load > 0.84 && alpha > 1e-6) {
          const ux = ay / alpha, uy = ap / alpha, out = sx * ux + sy * uy;
          if (out > 0) { const cut = out * J.sat((this.load - 0.84) / 0.12); sx -= ux * cut; sy -= uy * cut; }
        }
        const oP = this.trimP, oY = this.trimY;
        this.trimP = J.damp(this.trimP, sy * bias, 6, dt);
        this.trimY = J.damp(this.trimY, sx * bias, 6, dt);
        this.pitch += this.trimP - oP; this.yaw += this.trimY - oY;
        this.driftP = J.damp(this.driftP, 0, 1.4, dt);
        this.driftY = J.damp(this.driftY, 0, 1.4, dt);
      } else {
        this.upsetT += dt;
        const k = (0.5 + this.upsetT * 0.55) * DEG;
        this.driftP += k * dt * 1.0;
        this.driftY += k * dt * 0.7;
      }
      this.steerLoss += (Math.abs(this.trimP) + Math.abs(this.trimY)) * dt;
      const tp = Pc + this.trimP + this.driftP, ty = Yc + this.trimY + this.driftY;
      const maxRate = 7 * DEG * dt;
      this.pitch += J.clamp((tp - this.pitch) * (1 - Math.exp(-dt / 0.45)), -maxRate, maxRate);
      this.yaw += J.clamp((ty - this.yaw) * (1 - Math.exp(-dt / 0.45)), -maxRate, maxRate);

      // --- structure
      const over = this.load - 1;
      if (over > 0) this.strain += over * (1 + 2 * over) * dt;
      else this.strain = Math.max(0, this.strain - 0.25 * dt);
      if (this.strain > 0.22 || this.load > 1.7) {
        this.phase = 'fail';
        this.fail = 'breakup';
        this.event('BREAKUP');
        return;
      }

      // --- orbit insertion
      if (this.phase === 's2') {
        const e = (this.vx * this.vx + this.vy * this.vy) / 2 - MU / r;
        const eT = -MU / (2 * (R + V.targetAlt + 1500));
        if (e >= eT || this.s2Prop <= 0) {
          this.s2Thr = 0;
          this.thrust = 0;
          this.orbit = Flight.orbitOf(r, this.vx, this.vy);
          this.orbit.propLeft = Math.max(0, this.s2Prop);
          this.s2Prop = Math.max(0, this.s2Prop);
          this.event('SECO');
          if (this.orbit.perigee > 120e3) { this.phase = 'orbit'; this.event('ORBIT'); }
          else { this.phase = 'fail'; this.fail = 'underspeed'; }
        }
      }
      if (this.y <= 0 && this.t > 5 && this.vy < 0) { this.phase = 'fail'; this.fail = 'impact'; }
    }

    static orbitOf(r, vx, vy) {
      const e = (vx * vx + vy * vy) / 2 - MU / r;
      const hh = r * vx;
      const a = -MU / (2 * e);
      const ecc = Math.sqrt(Math.max(0, 1 + (2 * e * hh * hh) / (MU * MU)));
      return { apogee: a * (1 + ecc) - R, perigee: a * (1 - ecc) - R, ecc, a };
    }

    /* Calm-air reference ascent, used to predict wind loads before launch. */
    static nominal() {
      if (Flight._nom) return Flight._nom;
      const f = new Flight(null);
      f.gt = true;
      f.liftoff();
      const tab = [];
      tab.pitch = [0];
      let next = 0, nextT = 0.5;
      for (let i = 0; i < 200 * 100 && !f.closed; i++) {
        f.step(0.01);
        if (f.t >= nextT) { tab.pitch.push(f.pitch); nextT += 0.5; }
        if (f.y >= next && f.y < 45000) {
          tab.push({ h: f.y, v: Math.hypot(f.vx, f.vy), q: f.q, cosP: Math.cos(f.pitch) });
          next += 400;
        }
      }
      tab.pitch.push(f.pitch, f.pitch);
      Flight._nom = tab;
      return tab;
    }

    /* Peak q*alpha (as a fraction of the limit) that a wind profile would cause with no load relief. */
    static predictLoad(windAt) {
      const tab = Flight.nominal();
      let worst = 0;
      for (const p of tab) {
        if (p.v < 60) continue;
        const w = windAt(p.h);
        const a = Math.hypot(w.x * p.cosP, w.z) / p.v;
        worst = Math.max(worst, (0.88 * p.q * a) / V.Lmax);
      }
      return worst;
    }
  }

  J.Flight = Flight;
})();
