/* Everything that glows or drifts: engine plumes, smoke and steam, vent
   vapour, rain streaks and lightning. These draw after the environment pass,
   straight into the HDR frame, testing against the mesh depth by hand. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;

  const DEPTH = `
  uniform sampler2D tDepth;
  uniform vec2 uRes;
  uniform float uNear, uFar;
  float linD(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / ((uFar + uNear) - z * (uFar - uNear)); }
  float depthFade(float soft) {
    float sd = texture2D(tDepth, gl_FragCoord.xy / uRes).r;
    return clamp((linD(sd) - linD(gl_FragCoord.z)) / soft, 0.0, 1.0);
  }`;

  const PLUME_V = `
  uniform float uLen, uR0, uR1, uTime, uSeed;
  varying float vS; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
  void main() {
    float s = 0.5 - position.y;
    float rad = mix(uR0, uR1, pow(s, 0.65)) * (1.0 - 0.8 * smoothstep(0.7, 1.0, s));
    rad *= 1.0 + 0.07 * sin(s * 23.0 - uTime * 43.0 + uSeed) * s;
    vec3 p = vec3(position.x * rad, -s * uLen, position.z * rad);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vN = normalize(normalMatrix * vec3(position.x, 0.2, position.z));
    vV = normalize(-mv.xyz);
    vS = s; vUv = uv;
    gl_Position = projectionMatrix * mv;
  }`;
  const PLUME_F = `
  uniform sampler2D tNoise2;
  uniform float uTime, uSeed, uInt, uPower, uFall, uEdge, uSpeed, uDiam, uVeil;
  uniform vec3 uHot, uCool;
  varying float vS; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
  ${DEPTH}
  void main() {
    float f = abs(dot(normalize(vN), normalize(vV)));
    float n1 = texture2D(tNoise2, vec2(vUv.x * 2.0 + uSeed, vS * 1.4 - uTime * uSpeed)).r;
    float n2 = texture2D(tNoise2, vec2(vUv.x * 5.0 - uSeed, vS * 4.0 - uTime * uSpeed * 2.3)).g;
    float body = pow(f, uEdge) * (0.5 + 2.0 * n1 * n2);
    float along = exp(-vS * uFall) + 0.1 * (1.0 - vS);
    float diam = 1.0 + uDiam * pow(0.5 + 0.5 * cos(vS * 38.0), 8.0) * exp(-vS * 5.0) * f * f;
    vec3 col = mix(uHot, uCool, smoothstep(0.0, 0.55, vS)) * uInt * uPower * body * along * diam;
    col *= depthFade(1.5) * uVeil;
    gl_FragColor = vec4(col, 0.0);
  }`;

  const GLOW_V = `
  uniform float uSize;
  varying vec2 vUv;
  void main() {
    vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mv.xy += position.xy * uSize;
    vUv = position.xy;
    gl_Position = projectionMatrix * mv;
  }`;
  const GLOW_F = `
  uniform vec3 uCol; uniform float uInt;
  varying vec2 vUv;
  ${DEPTH}
  void main() {
    float r = length(vUv);
    float g = exp(-r * r * 9.0) + 0.18 * exp(-r * r * 2.2);
    g *= smoothstep(1.0, 0.7, r);
    gl_FragColor = vec4(uCol * uInt * g * (0.35 + 0.65 * depthFade(6.0)), 0.0);
  }`;

  const PART_V = `
  attribute vec4 iPos; attribute vec4 iParam; attribute vec4 iCol;
  uniform vec3 uOrigin; uniform vec3 uPlumePos; uniform float uPlumeI;
  varying vec2 vUv; varying vec4 vCol; varying float vKind, vSeed, vAge, vSize, vPl;
  void main() {
    vec3 c = iPos.xyz - uOrigin;
    vec4 mv = viewMatrix * vec4(c, 1.0);
    float cs = cos(iParam.y), sn = sin(iParam.y);
    vec2 q = position.xy;
    mv.xy += vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) * iParam.x;
    gl_Position = projectionMatrix * mv;
    vUv = q; vCol = iCol; vKind = iPos.w; vSeed = iParam.w; vAge = iParam.z; vSize = iParam.x;
    vec3 dl = uPlumePos - c;
    vPl = uPlumeI / (dot(dl, dl) + 900.0);
  }`;
  const PART_F = `
  uniform sampler2D tNoise2;
  uniform vec3 uSunView, uSunCol, uAmb, uPlumeCol;
  varying vec2 vUv; varying vec4 vCol; varying float vKind, vSeed, vAge, vSize, vPl;
  ${DEPTH}
  void main() {
    float r2 = dot(vUv, vUv);
    if (r2 > 1.0 || vCol.a <= 0.0) discard;
    float r = sqrt(r2);
    vec2 nuv = vUv * 0.21 + vec2(vSeed * 7.3, vSeed * 3.1);
    float n = texture2D(tNoise2, nuv).r * 0.62 + texture2D(tNoise2, nuv * 3.3).g * 0.38;
    float a = smoothstep(1.0, 0.2, r) * smoothstep(0.22 + 0.3 * vAge, 0.62 + 0.25 * vAge, n + 0.42 * (1.0 - r));
    a *= depthFade(vSize * 0.4 + 0.3) * vCol.a;
    vec3 N = normalize(vec3(vUv, sqrt(max(1.0 - r2, 0.0))) + vec3(n - 0.5, n - 0.5, 0.0) * 0.9);
    float diff = clamp(dot(N, uSunView) * 0.5 + 0.5, 0.0, 1.0);
    vec3 lit = vCol.rgb * (uSunCol * (0.2 + 0.8 * diff * diff) + uAmb + uPlumeCol * vPl);
    if (vKind > 0.5) {
      // fire: glows hot, then leaves soot
      float heat = pow(1.0 - vAge, 2.5);
      vec3 em = mix(vec3(9.0, 1.6, 0.25), vec3(90.0, 46.0, 14.0), heat) * heat;
      lit = vec3(0.05) * (uSunCol * diff + uAmb) + em * n * 1.6;
    }
    gl_FragColor = vec4(lit * a, a * (vKind > 0.5 ? 0.25 + 0.75 * vAge : 1.0));
  }`;

  const RAIN_V = `
  attribute vec3 aBase; attribute vec2 aEnd;
  uniform vec3 uCamMod; uniform vec3 uVel; uniform float uT, uBox, uLen, uAmount;
  varying float vA;
  void main() {
    vec3 p = mod(aBase * uBox + uVel * uT - uCamMod, vec3(uBox)) - 0.5 * uBox;
    p -= uVel * uLen * aEnd.x;
    vec4 mv = viewMatrix * vec4(cameraPosition + p, 1.0);
    gl_Position = projectionMatrix * mv;
    float d = length(p);
    vA = step(aEnd.y, uAmount) * smoothstep(0.5 * uBox, 0.25 * uBox, d) * smoothstep(0.6, 2.5, d) * (1.0 - 0.6 * aEnd.x);
  }`;
  const RAIN_F = `
  uniform vec3 uCol;
  varying float vA;
  ${DEPTH}
  void main() {
    if (vA <= 0.0) discard;
    gl_FragColor = vec4(uCol * vA * depthFade(0.5), 0.0);
  }`;

  const PREMULT = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, transparent: true, depthTest: false, depthWrite: false };

  class FX {
    constructor(env, opts) {
      opts = opts || {};
      this.env = env;
      this.scene = new THREE.Scene();
      this.depthU = { tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: 1 }, uFar: { value: 1e5 } };
      this.rocketFrame = new THREE.Group();
      this.rocketFrame.matrixAutoUpdate = false;
      this.scene.add(this.rocketFrame);
      this.simGroup = new THREE.Group(); // children are placed in sim coordinates
      this.scene.add(this.simGroup);
      this.time = 0;
      this.plumes = [];
      this._initParticles(opts.particles || 5200);
      this._initRain(opts.rain || 7000);
      this.bolts = [];
      this.flash = null; // current lightning light for the environment pass
      this.flashQ = [];
    }

    _mat(v, f, uniforms, extra) {
      return new THREE.ShaderMaterial(Object.assign({ vertexShader: v, fragmentShader: f, uniforms: Object.assign(uniforms, this.depthU) }, PREMULT, extra || {}));
    }

    /* A plume hangs from a point in the rocket's frame. cfg: {r0, len, hot, cool, int, fall, edge, speed, diam} */
    addPlume(parent, pos, cfg) {
      const geo = new THREE.CylinderGeometry(1, 1, 1, 20, 14, true);
      const u = {
        tNoise2: { value: this.env.noise2 }, uLen: { value: cfg.len }, uR0: { value: cfg.r0 }, uR1: { value: cfg.r0 * 1.6 },
        uTime: { value: 0 }, uSeed: { value: Math.random() * 10 }, uInt: { value: cfg.int }, uPower: { value: 0 }, uFall: { value: cfg.fall },
        uEdge: { value: cfg.edge }, uSpeed: { value: cfg.speed }, uDiam: { value: cfg.diam || 0 }, uVeil: { value: 1 },
        uHot: { value: new THREE.Vector3().fromArray(cfg.hot) }, uCool: { value: new THREE.Vector3().fromArray(cfg.cool) },
      };
      const m = new THREE.Mesh(geo, this._mat(PLUME_V, PLUME_F, u, { side: THREE.DoubleSide }));
      m.frustumCulled = false;
      m.position.copy(pos);
      m.visible = false;
      parent.add(m);
      const p = { mesh: m, u, cfg, power: 0 };
      this.plumes.push(p);
      return p;
    }

    addGlow(parent, pos) {
      const geo = new THREE.PlaneGeometry(2, 2);
      const u = { uSize: { value: 30 }, uCol: { value: new THREE.Vector3(1, 0.7, 0.4) }, uInt: { value: 0 } };
      const m = new THREE.Mesh(geo, this._mat(GLOW_V, GLOW_F, u));
      m.frustumCulled = false; m.position.copy(pos); m.visible = false;
      parent.add(m);
      return { mesh: m, u };
    }

    _initParticles(N) {
      this.N = N;
      this.head = 0;
      const f = (k) => new Float32Array(N * k);
      this.p = { pos: f(3), vel: f(3), age: f(1), life: f(1), s0: f(1), s1: f(1), col: f(4), kind: f(1), drag: f(1), rise: f(1), seed: f(1), rot: f(1), rotv: f(1), grow: f(1) };
      this.p.life.fill(0);
      const geo = new THREE.InstancedBufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
      this.aParam = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
      this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('iPos', this.aPos); geo.setAttribute('iParam', this.aParam); geo.setAttribute('iCol', this.aCol);
      geo.instanceCount = 0;
      this.pu = {
        tNoise2: { value: this.env.noise2 }, uOrigin: { value: new THREE.Vector3() }, uPlumePos: { value: new THREE.Vector3() }, uPlumeI: { value: 0 },
        uSunView: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Vector3(4, 4, 4) }, uAmb: { value: new THREE.Vector3(0.4, 0.4, 0.4) }, uPlumeCol: { value: new THREE.Vector3(1, 0.6, 0.3) },
      };
      this.pMesh = new THREE.Mesh(geo, this._mat(PART_V, PART_F, this.pu));
      this.pMesh.frustumCulled = false;
      this.pMesh.renderOrder = -1;
      this.scene.add(this.pMesh);
      this.live = 0;
    }

    /* o: {x,y,z, vx,vy,vz, life, s0, s1, col:[r,g,b,a], kind, drag, rise, grow} in sim coordinates */
    emit(o) {
      const i = this.head, p = this.p;
      this.head = (this.head + 1) % this.N;
      p.pos[i * 3] = o.x; p.pos[i * 3 + 1] = o.y; p.pos[i * 3 + 2] = o.z;
      p.vel[i * 3] = o.vx || 0; p.vel[i * 3 + 1] = o.vy || 0; p.vel[i * 3 + 2] = o.vz || 0;
      p.age[i] = 0; p.life[i] = o.life; p.s0[i] = o.s0; p.s1[i] = o.s1;
      p.col[i * 4] = o.col[0]; p.col[i * 4 + 1] = o.col[1]; p.col[i * 4 + 2] = o.col[2]; p.col[i * 4 + 3] = o.col[3];
      p.kind[i] = o.kind || 0; p.drag[i] = o.drag === undefined ? 1 : o.drag; p.rise[i] = o.rise || 0;
      p.seed[i] = Math.random(); p.rot[i] = Math.random() * 6.28; p.rotv[i] = (Math.random() - 0.5) * 0.5; p.grow[i] = o.grow || 2;
    }

    _stepParticles(dt, wx, origin) {
      const p = this.p, N = this.N;
      const ap = this.aPos.array, aq = this.aParam.array, ac = this.aCol.array;
      let n = 0;
      for (let i = 0; i < N; i++) {
        if (p.life[i] <= 0) continue;
        p.age[i] += dt;
        const f = p.age[i] / p.life[i];
        if (f >= 1) { p.life[i] = 0; continue; }
        const i3 = i * 3;
        const y = p.pos[i3 + 1];
        const w = wx.windAt(Math.max(0, y), undefined, true);
        const k = 1 - Math.exp(-p.drag[i] * dt);
        p.vel[i3] += (w.x - p.vel[i3]) * k;
        p.vel[i3 + 1] += (p.rise[i] - p.vel[i3 + 1]) * k;
        p.vel[i3 + 2] += (w.z - p.vel[i3 + 2]) * k;
        p.pos[i3] += p.vel[i3] * dt; p.pos[i3 + 1] += p.vel[i3 + 1] * dt; p.pos[i3 + 2] += p.vel[i3 + 2] * dt;
        const size = p.s0[i] + (p.s1[i] - p.s0[i]) * (1 - Math.pow(1 - f, p.grow[i]));
        if (p.pos[i3 + 1] < size * 0.35) { p.pos[i3 + 1] = size * 0.35; if (p.vel[i3 + 1] < 0) p.vel[i3 + 1] = 0; }
        p.rot[i] += p.rotv[i] * dt;
        const o = n * 4;
        ap[o] = p.pos[i3]; ap[o + 1] = p.pos[i3 + 1]; ap[o + 2] = p.pos[i3 + 2]; ap[o + 3] = p.kind[i];
        aq[o] = size; aq[o + 1] = p.rot[i]; aq[o + 2] = f; aq[o + 3] = p.seed[i];
        const fade = Math.min(1, f / 0.04) * Math.pow(1 - f, 1.4);
        ac[o] = p.col[i * 4]; ac[o + 1] = p.col[i * 4 + 1]; ac[o + 2] = p.col[i * 4 + 2]; ac[o + 3] = p.col[i * 4 + 3] * fade;
        n++;
      }
      this.live = n;
      this.pMesh.geometry.instanceCount = n;
      this.aPos.needsUpdate = true; this.aParam.needsUpdate = true; this.aCol.needsUpdate = true;
      this.pMesh.visible = n > 0;
    }

    _initRain(N) {
      const base = new Float32Array(N * 2 * 3), end = new Float32Array(N * 2 * 2);
      for (let i = 0; i < N; i++) {
        const x = Math.random(), y = Math.random(), z = Math.random(), s = Math.random();
        for (let k = 0; k < 2; k++) {
          const o = (i * 2 + k);
          base[o * 3] = x; base[o * 3 + 1] = y; base[o * 3 + 2] = z;
          end[o * 2] = k; end[o * 2 + 1] = s;
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
      geo.setAttribute('aBase', new THREE.BufferAttribute(base, 3));
      geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 2));
      this.ru = { uCamMod: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(0, -9, 0) }, uT: { value: 0 }, uBox: { value: 46 }, uLen: { value: 0.03 }, uAmount: { value: 0 }, uCol: { value: new THREE.Vector3(0.2, 0.2, 0.2) } };
      this.rain = new THREE.LineSegments(geo, this._mat(RAIN_V, RAIN_F, this.ru, { blending: THREE.AdditiveBlending }));
      this.rain.frustumCulled = false;
      this.rain.visible = false;
      this.scene.add(this.rain);
      this.rainT = 0;
    }

    /* Lightning. s: weather strike {x, z, cg, d}; base: cloud base altitude. */
    strike(s, base, toRocket) {
      if (this.flashQ.length > 2) return;
      const top = base + 400 + Math.random() * 600;
      const ev = { x: s.x, z: s.z, y: top, t: 0, dur: 0.28 + Math.random() * 0.35, seed: Math.random() * 100, cg: s.cg, line: null, d: s.d };
      if (s.cg) {
        const pts = [];
        const start = new THREE.Vector3(s.x + (Math.random() - 0.5) * 500, top, s.z + (Math.random() - 0.5) * 500);
        const end = toRocket ? new THREE.Vector3(toRocket.x, toRocket.y, toRocket.z) : new THREE.Vector3(s.x, 0, s.z);
        const path = (a, b, depth, jag, out) => {
          let seg = [a, b];
          for (let k = 0; k < depth; k++) {
            const nx = [];
            for (let i = 0; i < seg.length - 1; i++) {
              const p = seg[i], q = seg[i + 1];
              const m = p.clone().lerp(q, 0.5);
              const L = p.distanceTo(q) * jag;
              m.x += (Math.random() - 0.5) * L; m.z += (Math.random() - 0.5) * L; m.y += (Math.random() - 0.5) * L * 0.4;
              nx.push(p, m);
            }
            nx.push(seg[seg.length - 1]);
            seg = nx;
          }
          for (let i = 0; i < seg.length - 1; i++) out.push(seg[i], seg[i + 1]);
          return seg;
        };
        const main = path(start, end, 6, 0.28, pts);
        const nb = toRocket ? 2 : 3 + Math.floor(Math.random() * 3);
        for (let b = 0; b < nb; b++) {
          const a = main[Math.floor((0.15 + Math.random() * 0.6) * main.length)];
          const len = a.y * (0.25 + Math.random() * 0.35);
          const e = new THREE.Vector3(a.x + (Math.random() - 0.5) * len * 1.6, a.y - len, a.z + (Math.random() - 0.5) * len * 1.6);
          path(a, e, 4, 0.3, pts);
        }
        if (toRocket) path(end, new THREE.Vector3(toRocket.gx, 0, toRocket.gz), 5, 0.12, pts);
        const mat = new THREE.LineBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
        ev.line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), mat);
        ev.line.frustumCulled = false;
        this.simGroup.add(ev.line);
      }
      this.flashQ.push(ev);
      return ev;
    }

    _stepFlash(dt) {
      let best = null;
      for (let i = this.flashQ.length - 1; i >= 0; i--) {
        const e = this.flashQ[i];
        e.t += dt;
        const f = e.t / e.dur;
        if (f >= 1) {
          if (e.line) { this.simGroup.remove(e.line); e.line.geometry.dispose(); e.line.material.dispose(); }
          this.flashQ.splice(i, 1);
          continue;
        }
        // several return strokes: sharp attack, flicker, decay
        const fl = Math.max(0, J.noise1(e.t * 34 + e.seed, 3) * 0.5 + 0.5);
        const env = Math.pow(1 - f, 1.3) * (0.35 + 0.65 * (fl > 0.45 ? 1 : 0.15));
        e.i = env;
        if (e.line) { const k = 420 * env; e.line.material.color.setRGB(k * 0.85, k * 0.9, k); }
        if (!best || e.i > best.i) best = e;
      }
      if (best) {
        const d = Math.hypot(best.x, best.z);
        this.flash = { x: best.x, y: best.y + 900, z: best.z, i: best.i * (best.cg ? 26 : 16), amb: best.i * (best.cg ? 1.1 : 0.5) / (1 + Math.pow(d / 5000, 2)) };
      } else this.flash = null;
    }

    /* s: {dt, time, wx, origin, camera, camSim, sunView:Vector3, sunCol, amb, plumePos (scene), plumeI, plumeCol, rain, rocketMatrix, post} */
    update(s) {
      this.time += s.dt;
      const du = this.depthU;
      du.tDepth.value = s.post.rtScene.depthTexture;
      du.uRes.value.set(s.post.w, s.post.h);
      du.uNear.value = s.camera.near; du.uFar.value = s.camera.far;
      this.rocketFrame.matrix.copy(s.rocketMatrix);
      this.rocketFrame.matrixWorldNeedsUpdate = true;
      this.simGroup.position.set(-s.origin.x, -s.origin.y, -s.origin.z);
      for (const p of this.plumes) {
        p.u.uTime.value = this.time;
        p.mesh.visible = p.u.uPower.value > 0.003;
      }
      const pu = this.pu;
      pu.uOrigin.value.set(s.origin.x, s.origin.y, s.origin.z);
      pu.uSunView.value.copy(s.sunView);
      pu.uSunCol.value.copy(s.sunCol);
      pu.uAmb.value.copy(s.amb);
      pu.uPlumePos.value.copy(s.plumePos);
      pu.uPlumeI.value = s.plumeI;
      pu.uPlumeCol.value.copy(s.plumeCol);
      this._stepParticles(s.simDt, s.wx, s.origin);
      this._stepFlash(s.dt);

      // rain follows the camera; only below the cloud base
      const amt = s.rain;
      this.rain.visible = amt > 0.02;
      if (this.rain.visible) {
        const ru = this.ru, B = ru.uBox.value;
        this.rainT += s.dt;
        ru.uT.value = this.rainT % 1000;
        const w = s.wx.now.wind;
        ru.uVel.value.set(w.x * 1.1, -8.6, w.z * 1.1);
        const m = (v) => ((v % B) + B) % B;
        ru.uCamMod.value.set(m(s.camSim.x), m(s.camSim.y), m(s.camSim.z));
        ru.uAmount.value = J.sat(amt * 1.15);
        const a = s.amb, fl = this.flash ? this.flash.amb * 2.5 : 0;
        const k = 0.55 + 0.6 * amt;
        ru.uCol.value.set((a.x + fl) * k, (a.y + fl) * k, (a.z + fl * 1.1) * k);
        ru.uLen.value = 0.028;
      }
    }

    clearParticles() { this.p.life.fill(0); }
  }

  J.FX = FX;
})();
