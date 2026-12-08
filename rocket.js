/* Odyssey 9: an original two-stage crewed launcher built from plausible parts.
   A kerosene/oxygen core with four strap-on solids, a hydrogen upper stage,
   a service module, a capsule under its boost cover and an escape tower.
   All surfaces are painted procedurally; no image files. Origin is the centre
   of the nozzle exit plane, +y toward the nose. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;

  const DIM = (J.RocketDim = {
    coreR: 2.5, coreY0: 5, coreY1: 41,
    interY1: 45.5, s2R: 2.1, s2Y1: 56.5,
    adY1: 58, smR: 2.3, smY1: 62.2, cmY1: 67.4,
    lesY0: 69.6, lesY1: 74.8, tip: 76.6,
    srbR: 1.15, srbOff: 3.86, srbY0: 1.5, srbY1: 25.5, srbTip: 30.2,
  });

  function canvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    return c;
  }
  function tex(c, srgb) {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    t.wrapS = THREE.RepeatWrapping;
    return t;
  }
  function speckle(g, w, h, n, col, a, r, rnd) {
    g.fillStyle = col;
    for (let i = 0; i < n; i++) {
      g.globalAlpha = a * rnd();
      const s = r * (0.3 + rnd());
      g.fillRect(rnd() * w, rnd() * h, s, s);
    }
    g.globalAlpha = 1;
  }
  function streaks(g, w, y0, y1, n, col, a, rnd) {
    for (let i = 0; i < n; i++) {
      const x = rnd() * w, len = (y1 - y0) * (0.2 + 0.8 * rnd()), ww = 1 + rnd() * 5;
      const gr = g.createLinearGradient(0, y0, 0, y0 + len);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = a * (0.3 + 0.7 * rnd());
      g.fillStyle = gr;
      g.fillRect(x, y0, ww, len);
    }
    g.globalAlpha = 1;
  }

  /* Mission patch, also used by the title card. */
  J.drawPatch = function (g, cx, cy, R) {
    g.save();
    g.translate(cx, cy);
    g.beginPath(); g.arc(0, 0, R, 0, 7); g.fillStyle = '#0d1a2b'; g.fill();
    g.lineWidth = R * 0.07; g.strokeStyle = '#d9d4c5'; g.stroke();
    g.beginPath(); g.arc(0, 0, R * 0.8, 0, 7); g.lineWidth = R * 0.015; g.strokeStyle = '#b9862f'; g.stroke();
    // the banded planet
    g.save();
    g.beginPath(); g.arc(R * 0.16, -R * 0.08, R * 0.38, 0, 7); g.clip();
    const bands = ['#c9a57a', '#a6764c', '#dcc3a0', '#8f5f3d', '#d4b48a', '#b98a5c', '#e3d2b6', '#9c6c48'];
    for (let i = 0; i < bands.length; i++) { g.fillStyle = bands[i]; g.fillRect(-R, -R * 0.46 + i * R * 0.095, 2 * R, R * 0.1); }
    g.fillStyle = '#b5532f'; g.beginPath(); g.ellipse(R * 0.3, R * 0.06, R * 0.09, R * 0.05, 0, 0, 7); g.fill();
    const sh = g.createRadialGradient(-R * 0.05, -R * 0.25, R * 0.05, R * 0.16, -R * 0.08, R * 0.42);
    sh.addColorStop(0, 'rgba(255,255,255,0.12)'); sh.addColorStop(1, 'rgba(0,0,10,0.55)');
    g.fillStyle = sh; g.fillRect(-R, -R, 2 * R, 2 * R);
    g.restore();
    // trajectory arc and ship
    g.beginPath(); g.ellipse(-R * 0.02, R * 0.05, R * 0.66, R * 0.3, -0.5, 2.3, 5.6);
    g.lineWidth = R * 0.03; g.strokeStyle = '#e8e3d2'; g.stroke();
    g.fillStyle = '#e8e3d2';
    g.beginPath(); g.moveTo(-R * 0.6, R * 0.12); g.lineTo(-R * 0.5, R * 0.2); g.lineTo(-R * 0.47, R * 0.07); g.fill();
    g.fillStyle = '#d9d4c5'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 ' + R * 0.2 + 'px "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
    g.fillText('ODYSSEY 9', 0, R * 0.56);
    g.font = '600 ' + R * 0.085 + 'px "Arial Narrow", Arial, sans-serif';
    g.fillText('JOVIAN CREWED SURVEY · 2011', 0, -R * 0.63);
    g.restore();
  };

  function stackText(g, txt, x, y0, size, gap, col) {
    g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 ' + size + 'px "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
    for (let i = 0; i < txt.length; i++) g.fillText(txt[i], x, y0 + i * gap);
  }

  function coreMaps() {
    const W = 1024, H = 2048;
    const Y = (m) => ((DIM.coreY1 - m) / (DIM.coreY1 - DIM.coreY0)) * H;
    const rnd = J.rng(11);
    const col = canvas(W, H, (g) => {
      g.fillStyle = '#e6e4dd'; g.fillRect(0, 0, W, H);
      // panel tone variation
      for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) {
        g.globalAlpha = 0.05 * rnd(); g.fillStyle = rnd() < 0.5 ? '#fff' : '#b9b6ac';
        g.fillRect((j * W) / 8, (i * H) / 12, W / 8, H / 12);
      }
      g.globalAlpha = 1;
      // oxygen tank: frost bloom over the paint
      const fr = g.createLinearGradient(0, Y(41), 0, Y(20));
      fr.addColorStop(0, 'rgba(243,247,250,0.75)'); fr.addColorStop(0.9, 'rgba(243,247,250,0.7)'); fr.addColorStop(1, 'rgba(243,247,250,0.2)');
      g.fillStyle = fr; g.fillRect(0, Y(41), W, Y(20) - Y(41));
      speckle(g, W, Y(20), 5000, '#ffffff', 0.5, 4, rnd);
      speckle(g, W, Y(20), 2500, '#aab4bb', 0.25, 5, rnd);
      // intertank
      g.fillStyle = '#26282a'; g.fillRect(0, Y(20), W, Y(17) - Y(20));
      for (let x = 0; x < W; x += 16) { g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x, Y(20), 5, Y(17) - Y(20)); }
      g.fillStyle = '#c4551f'; g.fillRect(0, Y(20.35), W, 8);
      // roll pattern at the top
      g.fillStyle = '#111213';
      g.fillRect(0, Y(40.4), W / 4, Y(37.6) - Y(40.4)); g.fillRect(W / 2, Y(40.4), W / 4, Y(37.6) - Y(40.4));
      g.fillRect(0, Y(6.4), W, 10); g.fillRect(0, Y(16.9), W, 6);
      // weld seams
      g.fillStyle = 'rgba(70,70,66,0.35)';
      for (let m = 8; m < 41; m += 3) if (m < 17 || m > 20) g.fillRect(0, Y(m), W, 2);
      // lettering: stacked name on two sides, patch and agency on the others
      stackText(g, 'ODYSSEY', W * 0.125, Y(35.6), 122, 128, '#141516');
      stackText(g, 'ODYSSEY', W * 0.625, Y(35.6), 122, 128, '#141516');
      g.fillStyle = '#141516'; g.font = '700 300px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('9', W * 0.125, Y(12)); g.fillText('9', W * 0.625, Y(12));
      J.drawPatch(g, W * 0.375, Y(33), 86); J.drawPatch(g, W * 0.875, Y(33), 86);
      stackText(g, 'OSA', W * 0.375, Y(29.2), 78, 84, '#141516'); stackText(g, 'OSA', W * 0.875, Y(29.2), 78, 84, '#141516');
      g.font = '600 20px Arial, sans-serif'; g.fillStyle = '#2b2b2b';
      for (const u of [0.26, 0.76]) {
        g.fillText('LOX FILL / DRAIN', W * u, Y(21.3)); g.fillText('RP-1 FILL', W * u, Y(8.2));
        g.fillStyle = '#3a3c3e'; g.fillRect(W * u - 22, Y(22.4), 44, 40); g.fillRect(W * u - 18, Y(9.2), 36, 34); g.fillStyle = '#2b2b2b';
        g.strokeStyle = '#b0392a'; g.lineWidth = 3; g.strokeRect(W * u - 26, Y(22.5), 52, 48);
      }
      // frost run-off and soot
      streaks(g, W, Y(20), Y(12), 90, 'rgba(250,252,255,0.9)', 0.35, rnd);
      streaks(g, W, Y(41), Y(30), 60, 'rgba(120,130,138,0.8)', 0.12, rnd);
      const soot = g.createLinearGradient(0, Y(9.5), 0, Y(5));
      soot.addColorStop(0, 'rgba(40,36,32,0)'); soot.addColorStop(1, 'rgba(40,36,32,0.55)');
      g.fillStyle = soot; g.fillRect(0, Y(9.5), W, Y(5) - Y(9.5));
      speckle(g, W, H, 2600, '#6b675f', 0.12, 3, rnd);
    });
    const bump = canvas(W, H, (g) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#585858';
      for (let m = 8; m < 41; m += 3) g.fillRect(0, Y(m), W, 3);
      for (let x = 0; x < W; x += 64) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x, 0, 2, H); }
      for (let x = 0; x < W; x += 16) { g.fillStyle = '#b0b0b0'; g.fillRect(x, Y(20), 6, Y(17) - Y(20)); g.fillStyle = '#505050'; g.fillRect(x + 8, Y(20), 6, Y(17) - Y(20)); }
      g.fillStyle = '#a8a8a8';
      for (let m = 8; m < 41; m += 3) for (let x = 6; x < W; x += 14) g.fillRect(x, Y(m) - 6, 2, 2);
      speckle(g, W, Y(20), 5000, '#b8b8b8', 0.6, 3, rnd);
    });
    const rough = canvas(256, 512, (g) => {
      const y = (m) => ((DIM.coreY1 - m) / 36) * 512;
      g.fillStyle = 'rgb(105,105,105)'; g.fillRect(0, 0, 256, 512);
      g.fillStyle = 'rgb(200,200,200)'; g.fillRect(0, 0, 256, y(20));
      g.fillStyle = 'rgb(150,150,150)'; g.fillRect(0, y(20), 256, y(17) - y(20));
      const s = g.createLinearGradient(0, y(10), 0, 512);
      s.addColorStop(0, 'rgba(210,210,210,0)'); s.addColorStop(1, 'rgba(210,210,210,0.9)');
      g.fillStyle = s; g.fillRect(0, y(10), 256, 512 - y(10));
    });
    return { map: tex(col, true), bumpMap: tex(bump), roughnessMap: tex(rough) };
  }

  function srbMap() {
    const W = 512, H = 1024, rnd = J.rng(23);
    return tex(canvas(W, H, (g) => {
      g.fillStyle = '#e9e8e2'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#17181a'; g.fillRect(0, 26, W, 44);
      for (let i = 1; i < 5; i++) {
        const y = (i * H) / 5;
        g.fillStyle = '#8b8c8a'; g.fillRect(0, y - 9, W, 18);
        g.fillStyle = '#4b4c4d'; g.fillRect(0, y - 2, W, 4);
      }
      g.fillStyle = '#17181a'; g.font = '700 54px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center';
      g.save(); g.translate(W * 0.25, H * 0.5); g.rotate(-Math.PI / 2); g.fillText('OSA  SRM-4', 0, 18); g.restore();
      g.save(); g.translate(W * 0.75, H * 0.5); g.rotate(-Math.PI / 2); g.fillText('OSA  SRM-4', 0, 18); g.restore();
      const soot = g.createLinearGradient(0, H * 0.86, 0, H);
      soot.addColorStop(0, 'rgba(40,36,32,0)'); soot.addColorStop(1, 'rgba(40,36,32,0.6)');
      g.fillStyle = soot; g.fillRect(0, H * 0.86, W, H * 0.14);
      streaks(g, W, 80, H * 0.6, 40, 'rgba(120,118,110,0.8)', 0.1, rnd);
      speckle(g, W, H, 900, '#6b675f', 0.14, 3, rnd);
    }), true);
  }

  function s2Maps() {
    const W = 1024, H = 1024, rnd = J.rng(31);
    const col = canvas(W, H, (g) => {
      g.fillStyle = '#eceae4'; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(244,248,251,0.7)'; g.fillRect(0, H * 0.3, W, H * 0.7);
      speckle(g, W, H, 4000, '#ffffff', 0.5, 4, rnd);
      g.fillStyle = '#141516'; g.fillRect(0, 12, W, 14); g.fillRect(0, H - 30, W, 10);
      g.fillStyle = '#c4551f'; g.fillRect(0, 40, W, 10);
      g.font = '700 62px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#141516';
      g.fillText('ODYSSEY 9', W * 0.25, H * 0.22); g.fillText('ODYSSEY 9', W * 0.75, H * 0.22);
      J.drawPatch(g, W * 0.5, H * 0.24, 92);
      g.font = '600 26px Arial, sans-serif'; g.fillText('LH2', W * 0.5, H * 0.52); g.fillText('LH2', W, H * 0.52); g.fillText('LH2', 0, H * 0.52);
      streaks(g, W, H * 0.3, H, 70, 'rgba(250,252,255,0.9)', 0.3, rnd);
      speckle(g, W, H, 800, '#7b7a74', 0.12, 3, rnd);
    });
    const bump = canvas(512, 512, (g) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 512);
      for (let y = 30; y < 512; y += 80) { g.fillStyle = '#5c5c5c'; g.fillRect(0, y, 512, 2); }
      speckle(g, 512, 512, 3000, '#b0b0b0', 0.5, 3, rnd);
    });
    return { map: tex(col, true), bumpMap: tex(bump) };
  }

  function smMap() {
    const W = 1024, H = 256, rnd = J.rng(41);
    return tex(canvas(W, H, (g) => {
      g.fillStyle = '#e4e3de'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 8; i++) {
        const x = (i * W) / 8;
        g.fillStyle = i % 2 ? '#cfd2d2' : '#dcdcd6'; g.fillRect(x + 10, 36, W / 8 - 20, 150);
        g.strokeStyle = 'rgba(60,60,60,0.5)'; g.lineWidth = 2; g.strokeRect(x + 10, 36, W / 8 - 20, 150);
        for (let k = 1; k < 5; k++) { g.fillStyle = 'rgba(90,95,98,0.25)'; g.fillRect(x + 10, 36 + k * 30, W / 8 - 20, 1.5); }
      }
      for (let i = 0; i < 4; i++) { const x = (i + 0.5) * (W / 4); g.fillStyle = '#2a2b2d'; g.fillRect(x - 16, 200, 32, 30); g.fillStyle = '#787a7c'; g.fillRect(x - 7, 207, 14, 14); }
      g.fillStyle = '#141516'; g.fillRect(0, 0, W, 10); g.fillStyle = '#c4551f'; g.fillRect(0, 14, W, 8);
      speckle(g, W, H, 600, '#77766f', 0.12, 3, rnd);
    }), true);
  }

  function bpcMap() {
    const W = 1024, H = 512, rnd = J.rng(53);
    return tex(canvas(W, H, (g) => {
      g.fillStyle = '#e8e7e2'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 4; i++) {
        const x = (i + 0.5) * (W / 4);
        g.fillStyle = '#0b0c0e';
        g.beginPath(); g.ellipse(x - 34, H * 0.56, 15, 24, 0, 0, 7); g.fill();
        g.beginPath(); g.ellipse(x + 34, H * 0.56, 15, 24, 0, 0, 7); g.fill();
        g.strokeStyle = 'rgba(40,40,40,0.55)'; g.lineWidth = 2;
        g.strokeRect(x - 60, H * 0.68, 120, 120);
        g.beginPath(); g.moveTo((i * W) / 4, 0); g.lineTo((i * W) / 4, H); g.stroke();
      }
      g.fillStyle = '#141516'; g.fillRect(0, H - 14, W, 14);
      g.font = '700 46px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#141516';
      g.fillText('OSA', W * 0.25, H * 0.92); g.fillText('OSA', W * 0.75, H * 0.92);
      streaks(g, W, 0, H * 0.6, 30, 'rgba(110,108,100,0.8)', 0.1, rnd);
    }), true);
  }

  function interMap() {
    const W = 512, H = 256;
    return tex(canvas(W, H, (g) => {
      g.fillStyle = '#141516'; g.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 32) { g.fillStyle = 'rgba(255,255,255,0.045)'; g.fillRect(x, 0, 14, H); }
      g.fillStyle = '#e6e4dd';
      for (let i = 0; i < 4; i++) g.fillRect((i * W) / 4 + 10, H * 0.42, 34, H * 0.4);
      g.font = '700 44px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center';
      g.fillText('OSA', W * 0.375, H * 0.72); g.fillText('OSA', W * 0.875, H * 0.72);
      g.fillStyle = '#c4551f'; g.fillRect(0, 8, W, 7);
    }), true);
  }

  // Bell nozzle profile for LatheGeometry, exit at y = 0.
  function bell(rThroat, rExit, len, n) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push(new THREE.Vector2(rThroat + (rExit - rThroat) * Math.pow(1 - t, 0.55), len * t));
    }
    return pts.reverse();
  }

  J.buildRocket = function (maxAniso) {
    const root = new THREE.Group();
    const mats = [];
    const std = (o) => { const m = new THREE.MeshStandardMaterial(o); mats.push(m); return m; };
    const shadow = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

    const cm = coreMaps();
    const mCore = std(Object.assign({ roughness: 1, metalness: 0.02, bumpScale: 0.035 }, cm));
    const mSrb = std({ map: srbMap(), roughness: 0.5, metalness: 0.02 });
    const s2m = s2Maps();
    const mS2 = std(Object.assign({ roughness: 0.62, metalness: 0.02, bumpScale: 0.02 }, s2m));
    const mSm = std({ map: smMap(), roughness: 0.5, metalness: 0.05 });
    const mBpc = std({ map: bpcMap(), roughness: 0.45, metalness: 0.02 });
    const mInter = std({ map: interMap(), roughness: 0.55, metalness: 0.15 });
    const mWhite = std({ color: 0xe6e4dd, roughness: 0.5, metalness: 0.02 });
    const mDark = std({ color: 0x1b1c1e, roughness: 0.55, metalness: 0.3 });
    const mSteel = std({ color: 0x70685f, roughness: 0.38, metalness: 0.85 });
    const mNoz = std({ color: 0x4a3f38, roughness: 0.42, metalness: 0.8, side: THREE.DoubleSide });
    const mGrey = std({ color: 0x9a9b98, roughness: 0.6, metalness: 0.1 });
    [mCore, mSrb, mS2, mSm, mBpc, mInter].forEach((m) => { if (m.map) m.map.anisotropy = maxAniso || 8; });
    // Turn the paint so the name faces south, between two boosters and toward the cameras.
    for (const k of ['map', 'bumpMap', 'roughnessMap']) if (cm[k]) cm[k].offset.x = 0.125;
    for (const k of ['map', 'bumpMap']) { s2m[k].wrapS = THREE.RepeatWrapping; s2m[k].offset.x = 0.25; }

    const glows = { core: [], srb: [], s2: [] };
    function nozzle(rT, rE, len, kind) {
      const g = new THREE.Group();
      const n = shadow(new THREE.Mesh(new THREE.LatheGeometry(bell(rT, rE, len, 14), 28), mNoz));
      g.add(n);
      const gm = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(rE * 0.96, 24), gm);
      disc.rotation.x = Math.PI / 2; disc.position.y = len * 0.35;
      g.add(disc);
      glows[kind].push(gm);
      return g;
    }

    // ---- core stage
    const core = new THREE.Group();
    root.add(core);
    const tank = shadow(new THREE.Mesh(new THREE.CylinderGeometry(DIM.coreR, DIM.coreR, DIM.coreY1 - DIM.coreY0, 56, 1, true), mCore));
    tank.position.y = (DIM.coreY0 + DIM.coreY1) / 2;
    core.add(tank);
    const skirt = shadow(new THREE.Mesh(new THREE.CylinderGeometry(DIM.coreR, 2.78, 2.9, 56, 1, true), mDark));
    skirt.position.y = 3.55; core.add(skirt);
    const base = shadow(new THREE.Mesh(new THREE.CircleGeometry(2.78, 40), mDark));
    base.rotation.x = Math.PI / 2; base.position.y = 2.1; core.add(base);
    const engAnch = [];
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const n = nozzle(0.36, 0.86, 2.5, 'core');
      n.position.set(Math.sin(a) * 1.28, 0, Math.cos(a) * 1.28);
      core.add(n);
      const pump = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.0, 14), mSteel));
      pump.position.set(Math.sin(a) * 1.28, 2.6, Math.cos(a) * 1.28); core.add(pump);
      engAnch.push(new THREE.Vector3(n.position.x, 0, n.position.z));
    }
    // raceway and oxygen feed line
    // (angles are measured from +z toward +x; the boosters sit at 45, 135, 225 and 315 degrees)
    const raceA = 112 * Math.PI / 180, feedA = 258 * Math.PI / 180;
    const race = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.42, 25.5, 0.2), mGrey));
    race.position.set(Math.sin(raceA) * (DIM.coreR + 0.08), 18.4, Math.cos(raceA) * (DIM.coreR + 0.08)); race.rotation.y = raceA; core.add(race);
    const feed = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 15.6, 12), mWhite));
    feed.position.set(Math.sin(feedA) * (DIM.coreR + 0.24), 12.6, Math.cos(feedA) * (DIM.coreR + 0.24)); core.add(feed);
    const inter = shadow(new THREE.Mesh(new THREE.CylinderGeometry(DIM.s2R, DIM.coreR, DIM.interY1 - DIM.coreY1, 48, 1, true), mInter));
    inter.position.y = (DIM.coreY1 + DIM.interY1) / 2; core.add(inter);
    const dome = new THREE.Mesh(new THREE.CircleGeometry(DIM.coreR * 0.98, 40), mDark);
    dome.rotation.x = -Math.PI / 2; dome.position.y = DIM.coreY1 + 0.3; core.add(dome);

    // ---- strap-on boosters
    const srbs = [], srbAnch = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const g = new THREE.Group();
      g.position.set(Math.sin(a) * DIM.srbOff, 0, Math.cos(a) * DIM.srbOff);
      g.userData.ang = a;
      const body = shadow(new THREE.Mesh(new THREE.CylinderGeometry(DIM.srbR, DIM.srbR, DIM.srbY1 - DIM.srbY0, 36, 1, true), mSrb));
      body.position.y = (DIM.srbY0 + DIM.srbY1) / 2; body.rotation.y = -a; g.add(body);
      const pts = [];
      for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(new THREE.Vector2(DIM.srbR * Math.cos((t * Math.PI) / 2) * (1 - 0.15 * t) + 0.02, DIM.srbY1 + (DIM.srbTip - DIM.srbY1) * Math.sin((t * Math.PI) / 2))); }
      g.add(shadow(new THREE.Mesh(new THREE.LatheGeometry(pts, 28), mGrey)));
      const sk = shadow(new THREE.Mesh(new THREE.CylinderGeometry(DIM.srbR, DIM.srbR * 1.28, 1.7, 30, 1, true), mDark));
      sk.position.y = DIM.srbY0 + 0.1; g.add(sk);
      const n = nozzle(0.45, 0.98, 1.9, 'srb'); n.position.y = -0.3; g.add(n);
      // attach struts
      for (const y of [4.2, 23.6]) {
        const st = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.0, 8), mSteel));
        st.rotation.z = Math.PI / 2; st.rotation.y = a + Math.PI / 2;
        st.position.set(-Math.sin(a) * 0.75, y, -Math.cos(a) * 0.75); g.add(st);
      }
      root.add(g); srbs.push(g);
      srbAnch.push(new THREE.Vector3(g.position.x, -0.3, g.position.z));
    }

    // ---- upper stack
    const upper = new THREE.Group();
    root.add(upper);
    const s2 = shadow(new THREE.Mesh(new THREE.CylinderGeometry(DIM.s2R, DIM.s2R, DIM.s2Y1 - DIM.interY1, 48, 1, true), mS2));
    s2.position.y = (DIM.interY1 + DIM.s2Y1) / 2; upper.add(s2);
    const s2aft = new THREE.Mesh(new THREE.SphereGeometry(DIM.s2R, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mSteel);
    s2aft.scale.y = 0.45; s2aft.position.y = DIM.interY1; upper.add(s2aft);
    const s2n = nozzle(0.3, 1.25, 3.0, 's2'); s2n.position.y = DIM.coreY1 + 0.9; upper.add(s2n);
    const ad = shadow(new THREE.Mesh(new THREE.CylinderGeometry(DIM.smR, DIM.s2R, DIM.adY1 - DIM.s2Y1, 48, 1, true), mDark));
    ad.position.y = (DIM.s2Y1 + DIM.adY1) / 2; upper.add(ad);
    const sm = shadow(new THREE.Mesh(new THREE.CylinderGeometry(DIM.smR, DIM.smR, DIM.smY1 - DIM.adY1, 48, 1, true), mSm));
    sm.position.y = (DIM.adY1 + DIM.smY1) / 2; upper.add(sm);
    // capsule under its boost cover: an ogive
    const og = [];
    const hC = DIM.cmY1 - DIM.smY1;
    for (let k = 0; k <= 16; k++) { const t = k / 16; og.push(new THREE.Vector2(0.55 + (DIM.smR - 0.55) * Math.pow(Math.cos((t * Math.PI) / 2), 0.8), DIM.smY1 + hC * t)); }
    const cmGeo = new THREE.LatheGeometry(og, 48);
    const bpc = shadow(new THREE.Mesh(cmGeo, mBpc)); upper.add(bpc);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(0.56, 20), mWhite); cap.rotation.x = -Math.PI / 2; cap.position.y = DIM.cmY1; upper.add(cap);

    // ---- escape tower
    const les = new THREE.Group();
    upper.add(les);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const leg = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.45, 6), mDark));
      leg.position.set(Math.sin(a) * 0.43, (DIM.cmY1 + DIM.lesY0) / 2, Math.cos(a) * 0.43);
      leg.rotation.z = -Math.sin(a) * 0.09; leg.rotation.x = Math.cos(a) * 0.09; les.add(leg);
      const br = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5), mDark));
      br.position.set(Math.sin(a + Math.PI / 4) * 0.33, DIM.cmY1 + 0.7 + (i % 2) * 0.9, Math.cos(a + Math.PI / 4) * 0.33);
      br.rotation.z = Math.PI / 2; br.rotation.y = a + Math.PI / 4 + Math.PI / 2; les.add(br);
      const nz = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.7, 12, 1, true), mNoz));
      nz.position.set(Math.sin(a) * 0.5, DIM.lesY0 + 0.1, Math.cos(a) * 0.5);
      nz.rotation.z = -Math.sin(a) * 0.5; nz.rotation.x = Math.cos(a) * 0.5; les.add(nz);
    }
    const motor = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.42, DIM.lesY1 - DIM.lesY0, 20), mWhite));
    motor.position.y = (DIM.lesY0 + DIM.lesY1) / 2; les.add(motor);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.425, 0.425, 0.5, 20, 1, true), mDark); band.position.y = DIM.lesY1 - 0.9; les.add(band);
    const tip = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.4, DIM.tip - DIM.lesY1, 20), mGrey));
    tip.position.y = (DIM.lesY1 + DIM.tip) / 2; les.add(tip);
    for (let i = 0; i < 2; i++) {
      const fin = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 0.05), mDark));
      fin.position.y = DIM.lesY1 + 0.25; fin.rotation.y = (i * Math.PI) / 2; les.add(fin);
    }

    return {
      root, core, srbs, upper, les, mats, glows,
      anchors: { core: engAnch, srb: srbAnch, s2: new THREE.Vector3(0, DIM.coreY1 + 0.9, 0), vents: [new THREE.Vector3(DIM.coreR + 0.1, 39.5, 0.4), new THREE.Vector3(-DIM.s2R - 0.1, 55, -0.3), new THREE.Vector3(0.5, 30, -DIM.coreR - 0.1)] },
      height: DIM.tip,
    };
  };
})();
