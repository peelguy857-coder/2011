/* Launch-day weather: storm cells that drift over the pad, lightning, surface
   and upper-level wind, and the launch commit criteria derived from them.
   Pure logic (no rendering) so the sky shader, the radar and the flight model
   all read the same state. Distances in metres, +x east, +z south. */
(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const J = root.J11;

  const TEN_NMI = 10 * J.NMI;
  const FIVE_NMI = 5 * J.NMI;

  class Weather {
    constructor(seed) {
      const r = (this.r = J.rng(seed || 1));
      this.seed = seed;
      this.t = 0;
      this.strikes = []; // {x, z, t, cg, cell}
      this.lastNear = -1e9; // tape time of last strike within 10 nmi
      this.newStrikes = [];

      const a = (r() * 2 - 1) * 0.36; // steering flow, roughly west to east
      this.steerAng = a;
      this.steer = { x: Math.cos(a), z: Math.sin(a) };
      this.speed = 10 + r() * 2.5;
      const d = this.steer;
      const n = { x: -d.z, z: d.x };

      // Cell A sits just past the pad as the tape starts and moves out to sea.
      const latA = (r() * 2 - 1) * 1500;
      const holdA = (4.5 + r() * 2.5) * 60;
      this.cells = [
        {
          x0: d.x * 2500 + n.x * latA, z0: d.z * 2500 + n.z * latA,
          r: 6800 + r() * 1400,
          I: [[-1e9, 0.95], [holdA, 0.95], [holdA + 5.5 * 60, 0.3], [holdA + 22 * 60, 0.1], [holdA + 45 * 60, 0]],
        },
      ];
      // Cell B closes the window from the west.
      const tB = (100 + r() * 9) * 60;
      const latB = (r() * 2 - 1) * 3000;
      const D = this.speed * tB;
      this.cells.push({
        x0: -d.x * D + n.x * latB, z0: -d.z * D + n.z * latB,
        r: 8600 + r() * 1200,
        I: [[-1e9, 0.25], [15 * 60, 0.3], [48 * 60, 1.0], [1e9, 1.0]],
      });
      // Cell C: a smaller shower that passes well clear, for the radar and the horizon.
      const sideC = r() < 0.5 ? -1 : 1;
      this.cells.push({
        x0: -d.x * 16000 + n.x * sideC * (27000 + r() * 6000), z0: -d.z * 16000 + n.z * sideC * (27000 + r() * 6000),
        r: 5200 + r() * 1200,
        I: [[-1e9, 0.5], [20 * 60, 0.75], [50 * 60, 0.25], [75 * 60, 0]],
      });

      this.baseCover = 0.3 + r() * 0.1;
      this.jet0 = 30 + r() * 4;
      this.jetDecay = (22 + r() * 9) * 60;
      this.veer = 0.25 + r() * 0.3;
      this.shearPh = r() * 10;
      this.shearAmp = 4 + r() * 3;
      this.windOff = { x: 0, z: 0 }; // how far the cloud field has drifted
      this._flashClock = 0;
      this.update();
    }

    cellI(c, t) {
      const k = c.I;
      for (let i = 0; i < k.length - 1; i++) {
        if (t <= k[i + 1][0]) {
          const u = J.sat((t - k[i][0]) / (k[i + 1][0] - k[i][0]));
          return J.lerp(k[i][1], k[i + 1][1], u);
        }
      }
      return k[k.length - 1][1];
    }

    cellPos(c, t) {
      return { x: c.x0 + this.steer.x * this.speed * t, z: c.z0 + this.steer.z * this.speed * t };
    }

    /* State of every cell at tape time t. */
    cellsAt(t) {
      return this.cells.map((c) => {
        const p = this.cellPos(c, t);
        return { x: p.x, z: p.z, r: c.r, I: this.cellI(c, t) };
      });
    }

    jet(t) {
      const m = t / 60;
      return this.jet0 + 40 * Math.exp(-t / this.jetDecay) + 34 * J.smooth(72, 108, m);
    }

    /* Wind vector (m/s, blowing toward) at altitude h. */
    windAt(h, t, calm) {
      if (t === undefined) t = this.t;
      const s = this.now;
      const surf = s ? s.windSpd : 5;
      const jet = this.jet(t);
      let sp = surf * (0.35 + 0.65 * (1 - Math.exp(-h / 180))) + (jet - surf) * Math.exp(-Math.pow((h - 11200) / 4300, 2));
      sp += this.shearAmp * Math.sin(h / 870 + this.shearPh) * J.smooth(1500, 5000, h) * J.smooth(26000, 16000, h);
      let ang = this.steerAng + this.veer * (h / 11200 - 1) + 0.18 * Math.sin(h / 2300 + this.shearPh * 2);
      if (s) {
        // Near the ground the wind follows the surface flow, which storm outflow can turn.
        const k = Math.exp(-h / 900);
        ang = ang * (1 - k) + s.windAng * k;
      }
      let gx = 0, gz = 0;
      if (!calm) {
        const turb = (2.2 + (s ? s.turb : 0) * 7) * J.smooth(60000, 20000, h);
        gx = turb * J.noise1(t * 0.55 + h / 420, 3);
        gz = turb * J.noise1(t * 0.5 + h / 380, 7);
      }
      const fade = J.smooth(70000, 30000, h);
      sp = Math.max(0, sp) * (0.25 + 0.75 * fade);
      return { x: Math.cos(ang) * sp + gx, z: Math.sin(ang) * sp + gz };
    }

    /* Cloud cover fraction over a ground point. */
    coverAt(x, z, t) {
      let cell = 0;
      for (const c of this.cellsAt(t === undefined ? this.t : t)) {
        const dx = x - c.x, dz = z - c.z;
        const d = Math.sqrt(dx * dx + dz * dz);
        cell = Math.max(cell, c.I * J.smooth(c.r * 1.25, c.r * 0.45, d));
      }
      return { base: this.baseCover, cell };
    }

    update() {
      const t = this.t;
      const cells = (this.cellsNow = this.cellsAt(t));
      let precip = 0, cellInf = 0, nearestEdge = 1e9, eField = 0.15, turb = 0;
      let ox = 0, oz = 0;
      for (const c of cells) {
        const d = Math.sqrt(c.x * c.x + c.z * c.z);
        precip = Math.max(precip, c.I * J.smooth(c.r * 0.98, c.r * 0.3, d));
        cellInf = Math.max(cellInf, c.I * J.smooth(c.r * 1.25, c.r * 0.45, d));
        if (c.I > 0.3) nearestEdge = Math.min(nearestEdge, Math.max(0, d - c.r));
        eField += c.I * 4.2 * Math.exp(-d / (c.r * 1.15));
        turb = Math.max(turb, c.I * J.smooth(c.r * 2.4, c.r * 0.8, d));
        // Outflow: strongest at the gust front just outside the rain.
        const g = c.I * (13 * Math.exp(-Math.pow((d - c.r * 1.05) / 2600, 2)) + 5 * J.smooth(c.r, c.r * 0.3, d));
        if (d > 1) { ox += (-c.x / d) * g; oz += (-c.z / d) * g; }
      }
      const bw = 4.2 + 1.2 * J.noise1(t / 500, 11);
      const inCell = 9 * precip;
      const wx = this.steer.x * (bw + inCell) + ox, wz = this.steer.z * (bw + inCell) + oz;
      const sustained = Math.sqrt(wx * wx + wz * wz);
      const gustF = 1.22 + 0.2 * J.noise1(t / 7, 5) + turb * 0.25;
      const windSpd = sustained * (1 + 0.14 * J.noise1(t / 3.1, 2));
      const peak = sustained * Math.max(1.1, gustF);
      const coverPad = J.sat(this.baseCover * (1 - cellInf) + cellInf);
      const base = 980 - 520 * cellInf;
      const vis = 1 / (1 / 24000 + precip * precip * (1 / 6500) + cellInf * (1 / 60000));
      const lastAge = t - this.lastNear;

      const predLoad = J.Flight ? J.Flight.predictLoad((h) => this.windAt(h, t, true)) : 0.5;
      this.now = {
        t, precip, cellInf, coverPad, base, vis, turb,
        windSpd, windAng: Math.atan2(wz, wx), wind: { x: wx, z: wz }, peak,
        nearestEdge, eField, lastAge, jet: this.jet(t), predLoad,
        ceiling: coverPad > 0.62 ? base : Infinity,
      };
      const n = this.now;
      const kt = (v) => Math.round(v * J.KT);
      const nmi = (v) => (v / J.NMI).toFixed(1);
      const wait = Math.max(0, 30 * 60 - lastAge);
      this.lcc = [
        { id: 'ltg', label: 'LIGHTNING', rule: 'No lightning within 10 nautical miles for 30 minutes', go: lastAge >= 30 * 60, value: lastAge > 5e8 ? 'NONE OBS' : wait > 0 ? 'CLR IN ' + Math.ceil(wait / 60) + ' MIN' : 'LAST ' + Math.floor(lastAge / 60) + ' MIN' },
        { id: 'cu', label: 'CUMULUS', rule: 'No storm cell edge within 5 nautical miles', go: nearestEdge >= FIVE_NMI, value: nearestEdge > 9e8 ? 'NONE' : nmi(nearestEdge) + ' NMI' },
        { id: 'pcp', label: 'PRECIP', rule: 'No rain at the pad', go: precip < 0.03, value: precip < 0.03 ? 'NONE' : precip < 0.3 ? 'LIGHT' : precip < 0.65 ? 'MODERATE' : 'HEAVY' },
        { id: 'sfc', label: 'SFC WIND', rule: 'Peak surface wind 30 knots or less', go: peak * J.KT <= 30, value: kt(sustained) + ' G ' + kt(peak) + ' KT' },
        { id: 'upr', label: 'UPPER WIND', rule: 'Predicted wind load in flight 80 percent of the limit or less', go: predLoad <= 0.8, value: Math.round(predLoad * 100) + '% OF LIMIT' },
        { id: 'ceil', label: 'CEILING', rule: 'Cloud ceiling 6000 feet or higher and visibility 4 nautical miles or more', go: (n.ceiling === Infinity || n.ceiling >= 1800) && vis >= 4 * J.NMI, value: (n.ceiling === Infinity ? 'NONE' : Math.round((n.ceiling * J.FT) / 100) * 100 + ' FT') + ' \u00b7 ' + Math.min(10, vis / J.NMI).toFixed(vis / J.NMI < 9.5 ? 1 : 0) + ' NM' },
      ];
      this.go = this.lcc.every((l) => l.go);
    }

    /* Advance by dt tape seconds. Returns strikes that happened in this step. */
    step(dt) {
      this.t += dt;
      const t = this.t;
      this.newStrikes.length = 0;
      const w = this.windAt(1500, t, true);
      this.windOff.x += w.x * dt;
      this.windOff.z += w.z * dt;
      for (let i = 0; i < this.cells.length; i++) {
        const c = this.cells[i];
        const I = this.cellI(c, t);
        if (I < 0.34) continue;
        const rate = 0.11 * Math.pow((I - 0.3) / 0.7, 1.4); // flashes per tape second
        let n = rate * dt;
        // Poisson draw; n is small at normal speed and a handful per frame when fast-forwarding.
        let count = Math.floor(n);
        if (this.r() < n - count) count++;
        for (let k = 0; k < count; k++) {
          const p = this.cellPos(c, t);
          const ang = this.r() * Math.PI * 2;
          const rad = Math.sqrt(this.r()) * c.r * 0.72;
          const s = { x: p.x + Math.cos(ang) * rad, z: p.z + Math.sin(ang) * rad, t, cg: this.r() < 0.3, cell: i };
          const d = Math.sqrt(s.x * s.x + s.z * s.z);
          s.d = d;
          if (d < TEN_NMI) this.lastNear = t;
          this.strikes.push(s);
          this.newStrikes.push(s);
        }
      }
      // Keep the radar history short.
      while (this.strikes.length && t - this.strikes[0].t > 420) this.strikes.shift();
      this.update();
      return this.newStrikes;
    }

    /* Rough clearing times for the weather officer's forecasts (tape seconds). */
    forecast() {
      const out = {};
      const a = this.cells[0], b = this.cells[1];
      // Lightning rule: 30 minutes after cell A stops flashing or leaves 10 nmi.
      let tQuiet = 0;
      for (let t = 0; t < 60 * 60; t += 30) {
        const p = this.cellPos(a, t);
        const d = Math.sqrt(p.x * p.x + p.z * p.z);
        if (this.cellI(a, t) >= 0.34 && d - a.r * 0.72 < TEN_NMI) tQuiet = t;
      }
      out.ltgClear = Math.max(this.lastNear, tQuiet) + 30 * 60;
      out.upperClear = null;
      if (J.Flight) {
        for (let t = 0; t < 100 * 60; t += 120) {
          const save = this.now;
          if (J.Flight.predictLoad((h) => this.windAt(h, t, true)) <= 0.8) { out.upperClear = t; break; }
          this.now = save;
        }
      }
      out.nextLtg = null;
      for (let t = this.t; t < 120 * 60; t += 30) {
        const p = this.cellPos(b, t);
        const d = Math.sqrt(p.x * p.x + p.z * p.z);
        if (this.cellI(b, t) >= 0.34 && d - b.r * 0.72 < TEN_NMI) { out.nextLtg = t; break; }
      }
      return out;
    }
  }

  J.Weather = Weather;
})();
