/* All sound is synthesised: wind, rain, thunder, the engines (delayed by the
   speed of sound to wherever the camera is), comm tones and alarms. */
(function () {
  const J = window.J11;

  class Sound {
    constructor() { this.ctx = null; this.muted = false; this.ok = false; }

    start() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const c = (this.ctx = new AC());
        const sr = c.sampleRate;
        const mk = (sec, fn) => { const b = c.createBuffer(1, Math.floor(sr * sec), sr); fn(b.getChannelData(0)); return b; };
        this.white = mk(2, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
        this.brown = mk(4, (d) => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } });
        this.crackle = mk(3, (d) => {
          let e = 0;
          for (let i = 0; i < d.length; i++) {
            if (Math.random() < 38 / sr) e = 0.4 + Math.random() * 0.6;
            e *= 1 - 90 / sr;
            d[i] = (Math.random() * 2 - 1) * e;
          }
        });
        const comp = c.createDynamicsCompressor();
        comp.threshold.value = -14; comp.ratio.value = 6;
        this.master = c.createGain(); this.master.gain.value = 0.9;
        this.master.connect(comp); comp.connect(c.destination);
        const loop = (buf) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
        const filt = (type, f, q) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; };
        const gain = (v) => { const g = c.createGain(); g.gain.value = v; return g; };

        // wind
        this.windG = gain(0);
        const wf = (this.windF = filt('bandpass', 320, 0.5));
        loop(this.brown).connect(wf); wf.connect(this.windG); this.windG.connect(this.master);
        // rain
        this.rainG = gain(0);
        const r1 = filt('highpass', 1100), r2 = filt('lowpass', 7500);
        loop(this.white).connect(r1); r1.connect(r2); r2.connect(this.rainG); this.rainG.connect(this.master);
        // engines: source level -> delay (distance) -> listener level
        this.engSrc = gain(0);
        this.engLP = filt('lowpass', 220);
        loop(this.brown).connect(this.engLP); this.engLP.connect(this.engSrc);
        this.crkSrc = gain(0);
        const cb = filt('bandpass', 1500, 0.7);
        loop(this.crackle).connect(cb); cb.connect(this.crkSrc);
        this.delay = c.createDelay(60);
        this.engSrc.connect(this.delay); this.crkSrc.connect(this.delay);
        this.engOut = gain(0);
        this.delay.connect(this.engOut); this.engOut.connect(this.master);
        // cabin rumble has no delay
        this.cabG = gain(0);
        const cl = filt('lowpass', 90);
        loop(this.brown).connect(cl); cl.connect(this.cabG); this.cabG.connect(this.master);
        this.ok = true;
      } catch (e) { this.ok = false; }
    }

    setMuted(m) {
      this.muted = m;
      if (this.ok) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
    }

    /* s: {wind m/s, rain 0..1, power 0..1 (engine), srb 0..1, dist m, onboard bool, air 0..1 (density ratio at vehicle), ff bool} */
    update(s) {
      if (!this.ok) return;
      const t = this.ctx.currentTime;
      const q = s.ff ? 0.25 : 1;
      this.windG.gain.setTargetAtTime(q * Math.min(0.5, 0.012 + s.wind * 0.016) * (s.onboard ? 0.2 : 1), t, 0.3);
      this.windF.frequency.setTargetAtTime(240 + s.wind * 22, t, 0.5);
      this.rainG.gain.setTargetAtTime(q * s.rain * 0.16 * (s.onboard ? 0.3 : 1), t, 0.4);
      const p = s.power;
      this.engSrc.gain.setTargetAtTime(p * 1.0, t, 0.08);
      this.crkSrc.gain.setTargetAtTime((0.25 * p + 0.75 * s.srb) * 0.9, t, 0.08);
      const d = Math.max(60, s.dist);
      const delay = s.onboard ? 0 : Math.min(58, d / 343);
      this.delay.delayTime.setTargetAtTime(delay, t, 0.12);
      // level falls with distance and with thinning air at the vehicle
      const lvl = s.onboard ? 0 : Math.min(1.6, 260 / d) * (0.15 + 0.85 * s.air);
      this.engOut.gain.setTargetAtTime(lvl, t, 0.25);
      this.engLP.frequency.setTargetAtTime(J.clamp(90 + 90000 / d, 80, 900), t, 0.3);
      this.cabG.gain.setTargetAtTime(s.onboard ? p * (0.25 + 0.5 * s.air) : 0, t, 0.2);
    }

    thunder(dist, cg, when) {
      if (!this.ok || this.muted) return;
      const c = this.ctx, t0 = c.currentTime + (when || 0);
      const vol = Math.min(1, 2600 / (dist + 1500)) * (cg ? 1 : 0.6);
      if (vol < 0.03) return;
      const src = c.createBufferSource(); src.buffer = this.brown; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = J.clamp(900 - dist * 0.05, 90, 700);
      const g = c.createGain();
      const len = 3.5 + Math.random() * 3 + dist / 5000;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.06 + dist / 30000);
      for (let k = 1; k < 5; k++) g.gain.linearRampToValueAtTime(vol * (0.25 + Math.random() * 0.6) * (1 - k / 6), t0 + (len * k) / 5);
      g.gain.linearRampToValueAtTime(0, t0 + len);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0, Math.random() * 3); src.stop(t0 + len + 0.1);
      if (dist < 4500 && cg) {
        const w = c.createBufferSource(); w.buffer = this.crackle; w.loop = true;
        const g2 = c.createGain();
        g2.gain.setValueAtTime(0, t0); g2.gain.linearRampToValueAtTime(vol * 0.9, t0 + 0.01); g2.gain.exponentialRampToValueAtTime(0.001, t0 + 0.5);
        w.connect(g2); g2.connect(this.master); w.start(t0, Math.random() * 2); w.stop(t0 + 0.6);
      }
    }

    tone(freq, dur, vol, when, type) {
      if (!this.ok || this.muted) return;
      const c = this.ctx, t0 = c.currentTime + (when || 0);
      const o = c.createOscillator(); o.type = type || 'sine'; o.frequency.value = freq;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
      g.gain.setValueAtTime(vol, t0 + dur - 0.01); g.gain.linearRampToValueAtTime(0, t0 + dur);
      o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
    }
    comm() { this.tone(2525, 0.22, 0.035); this.burst(0.22, 0.5, 0.03, 2600); }
    click() { this.burst(0, 0.05, 0.12, 900); }
    alarm() { this.tone(880, 0.12, 0.07, 0, 'square'); this.tone(660, 0.12, 0.07, 0.14, 'square'); }
    burst(when, dur, vol, freq) {
      if (!this.ok || this.muted) return;
      const c = this.ctx, t0 = c.currentTime + when;
      const s = c.createBufferSource(); s.buffer = this.white;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
      const g = c.createGain();
      g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t0, Math.random()); s.stop(t0 + dur + 0.05);
    }
    glitch() { this.burst(0, 0.7, 0.3, 3200); this.burst(0.05, 0.4, 0.25, 600); }
  }

  J.Sound = Sound;
})();
