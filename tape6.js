/* Tape 6, the splashdown. The pod has one couch, so this tape is CaseOh's.
   It falls back into the air at dusk with the sun going down behind the fire,
   opens its parachutes into a storm, and comes down on a black sea. A recovery
   ship has to find it. Everything outside is the same sky, cloud, rain and
   lightning as launch day, a few hours darker; the sea close by is a real
   surface the pod rides on. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;
  const DEG = Math.PI / 180;
  J.shipStories = J.shipStories || {};

  /* Swell and chop: wavelength, height, heading. The same list drives the
     surface on screen and the pod riding it. */
  const WAVES = [[95, 2.0, 0.96, 0.28], [58, 1.1, 0.8, -0.6], [31, 0.55, 0.55, 0.83], [14, 0.22, 0.98, -0.2], [6.5, 0.1, 0.3, 0.95]].map(([lam, a, dx, dz]) => {
    const k = (2 * Math.PI) / lam, n = Math.hypot(dx, dz);
    return { kx: (k * dx) / n, kz: (k * dz) / n, a, w: Math.sqrt(9.81 * k) };
  });
  function waveAt(x, z, t, out) {
    let h = 0, gx = 0, gz = 0;
    for (const w of WAVES) {
      const ph = w.kx * x + w.kz * z - w.w * t, c = w.a * Math.cos(ph);
      h += w.a * Math.sin(ph); gx += c * w.kx; gz += c * w.kz;
    }
    out.h = h; out.gx = gx; out.gz = gz;
    return out;
  }

  const SEA_V = `
  uniform vec2 uCenter;
  uniform vec3 uOrigin;
  uniform float uTime, uRmax;
  uniform vec4 uW[5];
  varying vec3 vP; varying vec3 vN; varying vec2 vXZ; varying float vH; varying float vEdge;
  void main() {
    vec2 xz = uCenter + position.xz;
    float r = length(position.xz);
    float sp = r * 0.075 + 0.03;
    float h = 0.0; vec2 g = vec2(0.0);
    for (int i = 0; i < 5; i++) {
      vec4 w = uW[i];
      float lam = 6.2832 / length(w.xy);
      float a = w.z * (1.0 - smoothstep(0.1 * lam, 0.3 * lam, sp));
      float ph = dot(w.xy, xz) - w.w * uTime;
      h += a * sin(ph);
      g += a * cos(ph) * w.xy;
    }
    float edge = 1.0 - smoothstep(0.55 * uRmax, 0.95 * uRmax, r);
    h *= edge; g *= edge;
    vP = vec3(xz.x, h, xz.y) - uOrigin;
    vN = normalize(vec3(-g.x, 1.0, -g.y));
    vH = h; vEdge = edge; vXZ = xz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
  }`;
  const SEA_F = `
  uniform sampler2D tSky, tNoise2;
  uniform float uTime, uFade, uFlash;
  uniform vec3 uAmb;
  uniform vec2 uWind, uOff;
  uniform vec3 uSpotPos, uSpotDir, uSpotCol; uniform vec2 uSpotCos;
  uniform vec3 uPtPos[2]; uniform vec3 uPtCol[2];
  varying vec3 vP; varying vec3 vN; varying vec2 vXZ; varying float vH; varying float vEdge;
  vec2 equirect(vec3 d) { return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5); }
  void main() {
    vec3 toCam = cameraPosition - vP;
    float dist = length(toCam);
    vec3 V = toCam / dist;
    vec2 xz = vXZ + uOff;
    float amp = 0.25 + 0.05 * length(uWind);
    vec2 dr = uWind * uTime * 0.06;
    vec4 wa = texture2D(tNoise2, (xz - dr + uTime * vec2(0.9, 0.3)) / 61.0);
    vec4 wb = texture2D(tNoise2, (xz - dr * 1.7 - uTime * vec2(0.4, 0.8)) / 13.0);
    vec4 wc = texture2D(tNoise2, (xz + dr) / 330.0);
    vec4 wd = texture2D(tNoise2, (xz + uTime * vec2(-0.7, 0.45)) / 2.7);
    float nearK = 1.0 - smoothstep(5.0, 70.0, dist);
    vec3 N = normalize(vN + vec3((wa.r - 0.5) * amp + (wb.g - 0.5) * amp * 0.7 + (wc.r - 0.5) * 0.12 + (wd.r - 0.5) * 0.45 * nearK, 0.0,
                                 (wa.g - 0.5) * amp + (wb.r - 0.5) * amp * 0.7 + (wc.g - 0.5) * 0.12 + (wd.g - 0.5) * 0.45 * nearK));
    if (dot(N, V) < 0.0) N = -N;
    vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.01; R = normalize(R);
    float F = 0.02 + 0.98 * pow(1.0 - max(dot(V, N), 0.0), 5.0);
    vec3 flash = vec3(0.75, 0.82, 1.0) * uFlash;
    vec3 Eamb = uAmb + flash;
    vec3 body = vec3(0.008, 0.035, 0.055);
    vec3 col = body * Eamb * 1.6 * (1.0 - F) + (texture2D(tSky, equirect(R)).rgb + flash * 0.3) * F;
    // lamps: the ship's searchlight, the pod's strobe, a flare overhead
    vec3 Ld = vec3(0.0), Lp = vec3(0.0), Ls = vec3(0.0);
    {
      vec3 d = uSpotPos - vP; float d2 = dot(d, d); vec3 L = d * inversesqrt(d2);
      vec3 I = uSpotCol * smoothstep(uSpotCos.x, uSpotCos.y, dot(-L, uSpotDir)) / d2;
      Ld += I * max(dot(N, L), 0.0); Ls += I * pow(max(dot(R, L), 0.0), 140.0) * 36.0;
    }
    for (int i = 0; i < 2; i++) {
      vec3 d = uPtPos[i] - vP; float d2 = dot(d, d) + 1.0; vec3 L = d * inversesqrt(d2);
      vec3 I = uPtCol[i] / d2;
      Lp += I * max(dot(N, L), 0.0); Ls += I * pow(max(dot(R, L), 0.0), 90.0) * 22.0;
    }
    col += (body * 1.6 + 0.02) * Ld * 0.12 + body * Lp * 0.03 + F * Ls;
    // whitecaps on the crests, lace close by
    float caps = smoothstep(0.7, 0.84, wa.b * 0.55 + wb.b * 0.45 + 0.065 * vH);
    caps *= mix(1.0, smoothstep(0.3, 0.62, wd.b), nearK);
    float lace = smoothstep(0.66, 0.92, wd.b) * smoothstep(0.5, 0.75, wb.b) * 0.22 * nearK;
    col = mix(col, vec3(0.82) * (Eamb + (Ld + Lp) * 0.32), clamp(caps + lace, 0.0, 1.0));
    float a = uFade * smoothstep(0.0, 0.25, vEdge);
    gl_FragColor = vec4(col * a, a);
  }`;

  /* Fire outside the port: the flow comes round the shoulder of the pod at the
     edge of the glass and runs away to a point far behind. */
  const PLASMA_V = `
  varying vec2 vNdc;
  void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
  const PLASMA_F = `
  uniform sampler2D tNoise2;
  uniform vec2 uVP; uniform float uAspect, uHeat, uTime;
  varying vec2 vNdc;
  float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  void main() {
    vec2 p = (vNdc - uVP) * vec2(uAspect, 1.0);
    float r = length(p) + 1e-4, a = atan(p.y, p.x) * 0.15915494;
    float s = log(r + 0.03);
    float n1 = texture2D(tNoise2, vec2(a * 3.0, s * 0.33 + uTime * 0.85)).r;
    float n2 = texture2D(tNoise2, vec2(a * 8.0 + 0.37, s * 0.8 + uTime * 2.1)).g;
    float n3 = texture2D(tNoise2, vec2(a * 19.0 + 0.11, s * 1.9 + uTime * 4.7)).b;
    float sheet = smoothstep(0.2, 0.75, n1);
    float fil = pow(n2, 2.0) * 2.4 + pow(n3, 4.0) * 3.4;
    float edge = smoothstep(0.12, 1.3, r);
    float flick = 0.86 + 0.14 * sin(uTime * 37.0) * sin(uTime * 23.0 + 1.7);
    float I = uHeat * flick * (edge * edge * (0.35 + 0.5 * sheet + 1.5 * fil * (0.3 + sheet)) + 0.1 * edge * sheet + 0.35 * exp(-r * r * 60.0));
    // deep red where it is thin, orange in the body, the pink-white of burning air in the threads
    vec3 c = mix(vec3(1.0, 0.1, 0.02), vec3(1.0, 0.42, 0.1), smoothstep(0.05, 0.5, I));
    c = mix(c, vec3(1.0, 0.8, 0.62), smoothstep(0.6, 1.8, I));
    c = mix(c, vec3(1.0, 0.86, 0.97), smoothstep(1.8, 4.0, I) * uHeat);
    c = mix(c, vec3(0.75, 0.45, 1.0), 0.25 * smoothstep(0.9, 1.6, r) * uHeat);
    vec3 col = c * I * (0.5 + 5.5 * uHeat * uHeat);
    // bits of the shield, burning as they go
    for (int i = 0; i < 12; i++) {
      float fi = float(i);
      float ang = hash(fi * 3.1) * 6.2832 + 0.2 * sin(uTime + fi);
      float ph = fract(hash(fi * 7.7) + uTime * (0.35 + 0.5 * hash(fi * 1.3)));
      float rr = pow(1.0 - ph, 2.2) * 1.5;
      vec2 dir = vec2(cos(ang), sin(ang));
      vec2 q = p - dir * rr;
      float along = dot(q, dir), across = dot(q, vec2(-dir.y, dir.x));
      float d2 = along * along * 0.06 + across * across;
      col += vec3(1.0, 0.62, 0.25) * exp(-d2 / (0.00002 + 0.0001 * rr)) * uHeat * 14.0 * smoothstep(0.0, 0.1, ph) * (1.0 - ph);
    }
    gl_FragColor = vec4(col, 0.0);
  }`;

  const BEAM_V = `
  varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vD;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vUv = uv; vD = length(mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
  const BEAM_F = `
  uniform sampler2D tNoise2;
  uniform float uTime, uInt; uniform vec3 uCol;
  varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vD;
  DEPTH
  void main() {
    float f = abs(dot(normalize(vN), normalize(vV)));
    float s = 1.0 - vUv.y;
    float rain = texture2D(tNoise2, vec2(vUv.x * 3.0, s * 5.0 + uTime * 0.9)).r;
    float body = pow(f, 1.5) * (0.8 + 0.4 * rain) * smoothstep(5.0, 18.0, vD);
    float fall = 1.0 / (1.0 + 26.0 * s * s) + 0.05;
    gl_FragColor = vec4(uCol * uInt * body * fall * depthFade(2.5) * smoothstep(1.0, 0.9, s), 0.0);
  }`;
  const DEPTH_GLSL = `
  uniform sampler2D tDepth; uniform vec2 uRes; uniform float uNear, uFar;
  float linD(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / ((uFar + uNear) - z * (uFar - uNear)); }
  float depthFade(float soft) { float sd = texture2D(tDepth, gl_FragCoord.xy / uRes).r; return clamp((linD(sd) - linD(gl_FragCoord.z)) / soft, 0.0, 1.0); }`;

  J.shipStories[6] = function (E) {
    const { T, CH, V, UP, camera, camLook, sound, ui, S, say, setChapter, goStep, env, post, renderer } = E;
    const V3 = THREE.Vector3;
    const CAS = J.crewById('cdr');
    const K = {};
    const rnd = J.rng(2611);
    const v1 = new V3(), v2 = new V3(), v3 = new V3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m1 = new THREE.Matrix4();
    const wv = { h: 0, gx: 0, gz: 0 };

    // sim space: x east, y height above the sea, z south. The ship waits at the origin.
    const POD = new V3(), SHIP = new V3(), camSim = new V3(), rainCam = new V3(), rainVel = new V3();
    const OFF = new THREE.Vector2(182000, 41000);      // where that is on the launch-day map: far out to sea
    const WIND = { x: 13, z: 4.5 };
    const WXS = { windAt: () => WIND, now: { wind: WIND } };
    const BASE = 420, TOP = 11800;                     // storm cloud base and anvil top, metres
    const BACK = V(-Math.cos(9 * DEG), Math.sin(9 * DEG), 0.05);   // out of the hatch port in the fire: back up the track
    const FWD = V(0.94, 0, 0.34);                      // the way the pod drifts, toward the ship
    const SIDE = new V3().crossVectors(FWD, UP).normalize();
    const SUNAZ = 0.16;
    const SUN = new V3();
    const DECKCAM = new V3(-9.5, 6.6, 5.95), PODOFF = new V3(-5, 0, 15.5), LAMP = new V3(14.5, 17.6, 0);

    CH.home = {
      day: 143, date: 'DEC. 26 2011', clock: 19 * 3600 + 31 * 60, state: 'RE-ENTRY', cls: 'hold', sunLum: 0.1, sunDir: V(0, 1, 0), amb: 0, bodies: [],
      crew() {}, screens() {},
    };

    let built = false, fx6 = null;
    const set = new THREE.Scene();
    let stars, sea, seaU, shipG, podX, wheelX, lidX, ringX, innerL, chuteG, drogueG, mains = [], wetChute, flareM;
    let hemi, flashDir, flashAmb, strobe, flareL, spot;
    let plasma, plasmaU, beam, beamU, gStrobe, gFlare, gLamp, g6;

    // ------------------------------------------------------------ building the sets
    function canopy(R, gores, depth, cA, cB) {
      const NJ = 10, NI = gores * 4, th0 = 0.1, th1 = 1.36;
      const pos = [], col = [], idx = [];
      for (let j = 0; j <= NJ; j++) {
        const th = th0 + ((th1 - th0) * j) / NJ, hem = Math.pow(j / NJ, 3);
        for (let i = 0; i <= NI; i++) {
          const ph = (i / NI) * Math.PI * 2;
          const sc = 1 - 0.07 * hem * (0.5 + 0.5 * Math.cos(ph * gores));
          const r = ((R * Math.sin(th)) / Math.sin(th1)) * sc;
          pos.push(r * Math.cos(ph), R * depth * (Math.cos(th) - Math.cos(th1)), r * Math.sin(ph));
          const g = Math.floor(((i + 0.5) / NI) * gores) % 2 === 0, band = j === 3 || j === 7;
          const c = g !== band ? cA : cB;
          col.push(c[0], c[1], c[2]);
        }
      }
      for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) {
        const a = j * (NI + 1) + i, b = a + NI + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx); geo.computeVertexNormals();
      return geo;
    }
    /* One parachute: canopy up the +y axis from where its lines meet. */
    function chute(R, gores, depth, lineLen, mat, lineMat) {
      const g = new THREE.Group();
      const can = new THREE.Mesh(canopy(R, gores, depth, [0.86, 0.3, 0.05], [0.82, 0.82, 0.78]), mat);
      can.position.y = lineLen; can.frustumCulled = false;
      const pts = [];
      for (let i = 0; i < gores; i++) { const ph = (i / gores) * Math.PI * 2; pts.push(0, 0, 0, R * 0.93 * Math.cos(ph), lineLen, R * 0.93 * Math.sin(ph)); }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const lines = new THREE.LineSegments(lg, lineMat); lines.frustumCulled = false;
      g.add(can, lines);
      g.userData = { can, lines, R };
      return g;
    }
    /* Open a parachute to k (0 shut, 1 full), breathing a little. */
    function inflate(g, k, t, ph) {
      const b = 1 + 0.035 * Math.sin(t * 4.3 + ph) * k, w = Math.max(0.03, k) * b;
      g.userData.can.scale.set(w, 0.45 + 0.55 * k, w);
      g.userData.lines.scale.set(w, 1, w);
    }

    function buildShip() {
      const g = new THREE.Group();
      const M = (o) => new THREE.MeshStandardMaterial(o);
      const hullM = M({ color: 0x141c28, roughness: 0.7, metalness: 0.15 });
      const whiteM = M({ color: 0xd4d2c8, roughness: 0.8, emissive: 0xffc890, emissiveIntensity: 0.02 });
      const deckM = M({ color: 0x33423c, roughness: 0.9, emissive: 0xffc890, emissiveIntensity: 0.012 });
      const steelM = M({ color: 0xc8782a, roughness: 0.7, emissive: 0xff9a50, emissiveIntensity: 0.01 });
      const hdr = (r, gg, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, gg, b), toneMapped: false });
      const winM = hdr(1.5, 1.05, 0.5), lampM = hdr(9, 7.6, 5.4), redL = hdr(5, 0.25, 0.12), greenL = hdr(0.15, 3.6, 0.8), whiteL = hdr(7, 7, 7);
      const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m); return m; };
      const L = 64, B = 13, FB = 4.5;
      const sh = new THREE.Shape();
      sh.moveTo(-L / 2, -B / 2); sh.lineTo(L / 2 - 17, -B / 2); sh.quadraticCurveTo(L / 2 - 4, -B / 2 + 0.8, L / 2, 0);
      sh.quadraticCurveTo(L / 2 - 4, B / 2 - 0.8, L / 2 - 17, B / 2); sh.lineTo(-L / 2, B / 2); sh.closePath();
      const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: FB + 3.2, bevelEnabled: false, curveSegments: 10 }), hullM);
      hull.rotation.x = -Math.PI / 2; hull.position.y = -3.2; g.add(hull);
      const deck = new THREE.Mesh(new THREE.ShapeGeometry(sh, 10), deckM);
      deck.rotation.x = -Math.PI / 2; deck.position.y = FB + 0.02; g.add(deck);
      box(L - 18, 0.5, 0.25, hullM, -9, FB + 0.25, -B / 2 + 0.12); box(34, 0.5, 0.25, hullM, 6, FB + 0.25, B / 2 - 0.12);   // bulwarks
      // house and bridge, forward
      box(15, 5.4, 11, whiteM, 11, FB + 2.7, 0);
      box(11, 3.0, 12.4, whiteM, 12.5, FB + 6.9, 0);
      box(8, 0.5, 9, whiteM, 13, FB + 8.65, 0);
      box(0.12, 1.1, 11.2, winM, 18.05, FB + 7.3, 0); box(9.6, 1.1, 0.12, winM, 12.6, FB + 7.3, 6.25); box(9.6, 1.1, 0.12, winM, 12.6, FB + 7.3, -6.25);
      for (let i = 0; i < 5; i++) { box(0.9, 0.7, 0.1, winM, 5.2 + i * 2.7, FB + 3.4, 5.56); box(0.9, 0.7, 0.1, winM, 5.2 + i * 2.7, FB + 3.4, -5.56); }
      box(0.1, 0.7, 0.9, winM, 3.45, FB + 3.4, 2.4); box(0.1, 1.9, 0.9, winM, 3.45, FB + 1.1, -2.2);   // a lit door aft
      // mast, funnel, lights
      box(0.45, 9, 0.45, whiteM, 10.5, FB + 13.2, 0); box(0.2, 0.2, 5, whiteM, 10.5, FB + 15.5, 0); box(2.6, 0.25, 0.35, whiteM, 10.5, FB + 17.2, 0);
      box(3, 4.6, 3.4, steelM, 5.5, FB + 7.7, 0);
      box(0.28, 0.28, 0.28, whiteL, 10.5, FB + 17.9, 0); box(0.25, 0.25, 0.25, whiteL, -31.4, FB + 2.2, 0);
      box(0.3, 0.3, 0.3, redL, 14, FB + 8.3, -6.4); box(0.3, 0.3, 0.3, greenL, 14, FB + 8.3, 6.4);
      for (const z of [-4, 0, 4]) box(0.25, 0.45, 0.7, lampM, 3.4, FB + 5.0, z);              // floods over the working deck
      box(0.7, 0.7, 0.7, whiteM, LAMP.x - 0.2, LAMP.y - 0.1, 0);                                 // the searchlight on the monkey island
      // working deck aft: A-frame, crane, a boat cradle
      for (const z of [-5, 5]) { const leg = box(0.6, 10, 0.6, steelM, -28.5, FB + 4.8, z); leg.rotation.z = -0.28; }
      box(0.6, 0.6, 10.6, steelM, -29.9, FB + 9.6, 0);
      box(1.6, 3.2, 1.6, steelM, -12, FB + 1.6, -4.2); { const boom = box(11, 0.5, 0.5, steelM, -8, FB + 5.4, -2.2); boom.rotation.y = 0.5; boom.rotation.z = 0.32; }
      box(5, 1.1, 2.2, hdr(0.5, 0.2, 0.05), -20, FB + 0.8, -3.6);
      // rail down the starboard side, where the deck camera stands
      const railM = M({ color: 0xb8b6ac, roughness: 0.6, emissive: 0xffc890, emissiveIntensity: 0.03 });
      box(36, 0.07, 0.07, railM, -13, FB + 1.1, B / 2 - 0.15); box(36, 0.05, 0.05, railM, -13, FB + 0.6, B / 2 - 0.15);
      for (let i = 0; i <= 18; i++) box(0.06, 1.1, 0.06, railM, -31 + i * 2, FB + 0.55, B / 2 - 0.15);
      return g;
    }

    function buildPod() {
      const g = new THREE.Group();
      const M = (o) => new THREE.MeshStandardMaterial(o);
      const pts = [[0, -0.52], [0.55, -0.48], [1.0, -0.36], [1.17, -0.2], [1.2, -0.04], [1.16, 0.06], [0.56, 1.42], [0.5, 1.5], [0, 1.5]].map((p) => new THREE.Vector2(p[0], p[1]));
      const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), M({ color: 0x5d564c, roughness: 0.85, metalness: 0.2 }));
      g.add(body);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(1.34, 0.3, 10, 28), M({ color: 0xd8541a, roughness: 0.75 }));
      collar.rotation.x = Math.PI / 2; collar.position.y = 0.1; g.add(collar);
      for (const a of [2.15, 3.5, 4.85]) { const bag = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), M({ color: 0xe0601c, roughness: 0.7 })); bag.position.set(Math.cos(a) * 0.74, 1.38, Math.sin(a) * 0.74); g.add(bag); }
      // hatch on top: a lid on a hinge, a wheel, and the lock beside it
      lidX = new THREE.Group(); lidX.position.set(-0.36, 1.52, 0);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 24), M({ color: 0x8a8880, roughness: 0.5, metalness: 0.6 }));
      lid.position.set(0.36, 0, 0); lidX.add(lid);
      wheelX = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 20), M({ color: 0xc23a1c, roughness: 0.5, metalness: 0.3 }));
      wheelX.rotation.x = Math.PI / 2; wheelX.position.set(0.36, 0.07, 0); lidX.add(wheelX);
      for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.025), wheelX.material); sp.rotation.z = (i * Math.PI) / 3; wheelX.add(sp); }
      g.add(lidX);
      // light from inside, for when the lid comes up
      innerL = new THREE.Mesh(new THREE.CircleGeometry(0.33, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0), toneMapped: false }));
      innerL.rotation.x = -Math.PI / 2; innerL.position.set(0, 1.505, 0); g.add(innerL);
      // the ring of keys, still in the lock where it was put at Jupiter
      ringX = new THREE.Group(); ringX.position.set(0.3, 1.5, 0.34); ringX.scale.setScalar(1.45);
      const gold = M({ color: 0xf0b838, metalness: 0.85, roughness: 0.3, emissive: 0x7a4c06, emissiveIntensity: 0.5 });
      const kg = J.keyGeometry(true);
      const stem = new THREE.Mesh(kg, gold); stem.scale.setScalar(0.2); stem.rotation.z = Math.PI; stem.position.y = 0.21; ringX.add(stem);
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.006, 6, 18), gold); loop.position.set(0, 0.26, 0); ringX.add(loop);
      for (let i = 0; i < 4; i++) { const k = new THREE.Mesh(kg, gold); k.scale.setScalar(0.15); k.position.set(0, 0.26, 0); k.rotation.set(0.5 + i * 0.35, i * 1.4, 2.2 + i * 0.5); ringX.add(k); }
      ringX.userData.gold = gold;
      g.add(ringX);
      const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), M({ color: 0x222222 })); stub.position.set(-0.3, 1.65, -0.3); g.add(stub);
      return g;
    }

    function build() {
      if (built) return;
      built = true;
      const M = (o) => new THREE.MeshStandardMaterial(o);

      // lights: dusk under cloud, lightning, the pod's strobe, a flare, the ship's searchlight
      hemi = new THREE.HemisphereLight(0x8fa6dc, 0x18222c, 0.05);
      flashDir = new THREE.DirectionalLight(0xc4d2ff, 0); flashAmb = new THREE.AmbientLight(0xc4d2ff, 0);
      strobe = new THREE.PointLight(0xdfe8ff, 0, 0, 2);
      flareL = new THREE.PointLight(0xff3a22, 0, 0, 2);
      spot = new THREE.SpotLight(0xf2f5ff, 0, 0, 3.2 * DEG, 0.55, 2);
      set.add(hemi, flashDir, flashAmb, strobe, flareL, spot, spot.target);

      // stars, for the minutes the sky is clear
      {
        const N = 1000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
        for (let i = 0; i < N; i++) {
          const u = rnd() * 1.11 - 0.11, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u), m = 0.004 + 0.12 * Math.pow(rnd(), 7), w = rnd();
          pos[i * 3] = s * Math.cos(a) * 6000; pos[i * 3 + 1] = u * 6000; pos[i * 3 + 2] = s * Math.sin(a) * 6000;
          col[i * 3] = m * (0.85 + 0.3 * w); col[i * 3 + 1] = m; col[i * 3 + 2] = m * (1.15 - 0.3 * w);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
        stars.frustumCulled = false;
        set.add(stars);
      }

      // the sea close by: rings of surface that ride out from under the camera
      {
        const RMAX = 1700, NS = 128, rs = [];
        for (let r = 0.5; r < RMAX; r *= 1.075) rs.push(r);
        rs.push(RMAX);
        const pos = [0, 0, 0], idx = [];
        for (const r of rs) for (let i = 0; i < NS; i++) { const a = (i / NS) * Math.PI * 2; pos.push(r * Math.cos(a), 0, r * Math.sin(a)); }
        for (let i = 0; i < NS; i++) idx.push(0, 1 + ((i + 1) % NS), 1 + i);
        for (let j = 0; j < rs.length - 1; j++) for (let i = 0; i < NS; i++) {
          const a = 1 + j * NS + i, b = 1 + j * NS + ((i + 1) % NS), c = a + NS, d = b + NS;
          idx.push(a, b, c, b, d, c);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
        seaU = {
          uCenter: { value: new THREE.Vector2() }, uOrigin: { value: new V3() }, uTime: { value: 0 }, uRmax: { value: RMAX },
          uW: { value: WAVES.map((w) => new THREE.Vector4(w.kx, w.kz, w.a, w.w)) },
          tSky: { value: env.skyRT.texture }, tNoise2: { value: env.noise2 }, uFade: { value: 1 }, uFlash: { value: 0 }, uAmb: { value: new V3() },
          uWind: { value: new THREE.Vector2(WIND.x, WIND.z) }, uOff: { value: OFF },
          uSpotPos: { value: new V3() }, uSpotDir: { value: new V3(0, -1, 0) }, uSpotCol: { value: new V3() }, uSpotCos: { value: new THREE.Vector2(0.99, 0.999) },
          uPtPos: { value: [new V3(), new V3()] }, uPtCol: { value: [new V3(), new V3()] },
        };
        sea = new THREE.Mesh(g, new THREE.ShaderMaterial({
          vertexShader: SEA_V, fragmentShader: SEA_F, uniforms: seaU, transparent: true, side: THREE.DoubleSide,
          blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        }));
        sea.frustumCulled = false; sea.renderOrder = 5;
        set.add(sea);
      }

      shipG = buildShip(); set.add(shipG);
      podX = buildPod(); set.add(podX);

      // parachutes, hung over the pod: a drogue first, then three mains
      {
        const mat = M({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 });
        const lineMat = new THREE.LineBasicMaterial({ color: new THREE.Color(0.25, 0.25, 0.24), toneMapped: false });
        chuteG = new THREE.Group(); chuteG.position.y = 1.5;
        drogueG = chute(1.9, 8, 0.75, 14, mat, lineMat);
        chuteG.add(drogueG);
        for (let i = 0; i < 3; i++) {
          const c = chute(6.6, 12, 0.62, 30, mat, lineMat);
          const a = (i * Math.PI * 2) / 3 + 0.5;
          c.quaternion.setFromAxisAngle(v1.set(Math.cos(a), 0, Math.sin(a)), 0.26);
          chuteG.add(c); mains.push(c);
        }
        set.add(chuteG);
        // one main, spent, afloat beside the pod
        wetChute = new THREE.Mesh(canopy(6.6, 12, 0.1, [0.86, 0.3, 0.05], [0.82, 0.82, 0.78]), mat);
        wetChute.scale.set(1, 1, 0.62); set.add(wetChute);
      }

      flareM = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(40, 6, 3), toneMapped: false }));
      set.add(flareM);

      // what draws over the weather: rain, spray, lightning, fire at the port, the beam, lamp glare
      fx6 = new J.FX(env, { particles: 900, rain: 6000 });
      fx6.rain.material.premultipliedAlpha = true;   // streaks are written with no alpha: add them as they are
      g6 = new THREE.Group(); fx6.scene.add(g6);
      {
        const tri = new THREE.BufferGeometry();
        tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
        plasmaU = { tNoise2: { value: env.noise2 }, uVP: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uHeat: { value: 0 }, uTime: { value: 0 } };
        plasma = new THREE.Mesh(tri, fx6._mat(PLASMA_V, PLASMA_F, plasmaU));
        plasma.frustumCulled = false; g6.add(plasma);
        const cone = new THREE.CylinderGeometry(0.004, 1, 1, 28, 1, true); cone.translate(0, -0.5, 0);
        beamU = { tNoise2: { value: env.noise2 }, uTime: { value: 0 }, uInt: { value: 0 }, uCol: { value: new V3(0.85, 0.92, 1.0) } };
        beam = new THREE.Mesh(cone, fx6._mat(BEAM_V, BEAM_F.replace('DEPTH', DEPTH_GLSL), beamU, { side: THREE.DoubleSide }));
        beam.frustumCulled = false; g6.add(beam);
        gStrobe = fx6.addGlow(g6, new V3()); gFlare = fx6.addGlow(g6, new V3()); gLamp = fx6.addGlow(g6, new V3());
        gStrobe.u.uCol.value.set(0.85, 0.92, 1.0); gFlare.u.uCol.value.set(1, 0.2, 0.1); gLamp.u.uCol.value.set(0.9, 0.95, 1.0);
      }
      renderer.compile(set, camera);
      renderer.compile(fx6.scene, camera);
    }

    // ------------------------------------------------------------ reset, start
    function reset() {
      const was = K.live;
      Object.assign(K, {
        live: false, ph: '', cam: 'port', alt: 80000, vf: 0, heat: 0, g: 0, speed: 7.6, ex: 0, ey: 0, roll: 0, sunEl: -5.4 * DEG, scorch: 0,
        dT: -1, mT: -1, handD: false, handM: false, dOpen: 0, mOpen: 0, sway: 0, dist: 1100, splash: -1, splashAt: 0,
        flares: 3, used: 0, flT: -1, flCrest: false, flX: 0, flY: 0, flZ: 0, flDX: 1, flDZ: 0, seen: false, seenT: 0, beam: 0, aim: 0, podYaw: 0, crest: 0,
        wheel: 0, lid: 0, rain: 0, expMax: 2.6, ltg: 3, wind: 0, roar: 0, sky: false,
      });
      ui.port(false);
      if (!built) return;
      // launch day lights its own sky again
      if (was) { const u = env.u; u.uFlashPos.value.w = 0; u.uFlashAmb.value = 0; }
      fx6.clearParticles();
      for (const e of fx6.flashQ) if (e.line) { fx6.simGroup.remove(e.line); e.line.geometry.dispose(); e.line.material.dispose(); }
      fx6.flashQ.length = 0; fx6.flash = null;
    }

    function start() {
      build();
      K.live = true;
      ui.who(CAS.code + ' · ' + CAS.name);
      setChapter(CH.home);
      goStep('z_home');
      startEntry();
    }

    function cut() { T.glitch = 1; T.fade = 0; T.fadeTo = 1; sound.glitch(); E.queue.length = 0; }

    function startEntry() {
      T.view = 'pod'; T.busy = 're6'; T.seq = { t: 0, mark: {}, px: 0, py: 0, ex: 0, ey: 0, off: 0, warn: -9, out: false };
      K.ph = 're'; K.cam = 'port'; T.viewName = 'HATCH PORT'; T.leaveTxt = '';
      ui.setEyes(true); ui.port(true); T.stick = true;
      camLook.yaw = camLook.pitch = 0; camLook.zoom = 1;
      K.alt = 80000; K.heat = 0; K.expMax = 2.6;
      T.stateTxt = 'RE-ENTRY'; T.stateCls = 'hold';
    }
    function startDrogue() {
      cut(); ui.align(false); T.stick = false;
      T.busy = 'dr6'; T.seq = { t: 0, mark: {}, st: 'fall' };
      K.ph = 'dr'; K.cam = 'up'; T.viewName = 'POD CAM · UP'; T.leaveTxt = '';
      ui.setEyes(false); ui.port(false);
      camLook.yaw = camLook.pitch = 0;
      K.alt = 12500; K.vf = 105; K.heat = 0; K.dT = -1; K.mT = -1; K.dOpen = 0; K.mOpen = 0; K.expMax = 7;
      K.sunEl = -7.4 * DEG; K.ltg = 1.2;
      POD.set(-2600, K.alt, -900);
      T.stateTxt = 'FREE FALL'; T.stateCls = 'bad';
    }
    function startDescent() {
      cut();
      T.busy = 'ds6'; T.seq = { t: 0, mark: {}, px: 0, py: 0, ex: 0, ey: 0, off: 0, warn: -9, out: false, n: 0, on: 0 };
      K.ph = 'ds'; K.cam = 'down'; T.viewName = 'POD CAM · DOWN'; T.leaveTxt = '';
      ui.setEyes(false); ui.port(false); T.stick = true;
      camLook.yaw = camLook.pitch = 0;
      K.alt = 455; K.vf = 10.5; K.dist = 1100; K.dOpen = 0; K.mOpen = 1; K.expMax = 9; K.ltg = 2.5; K.sunEl = -7.8 * DEG;
      SHIP.set(0, 0, 0);
      T.stateTxt = 'MAINS OUT'; T.stateCls = 'go';
    }
    function startSea() {
      T.busy = 'sea6'; T.seq = { t: 0, mark: {}, can: false };
      K.ph = 'sea'; K.cam = 'side'; T.viewName = 'SIDE PORT'; T.leaveTxt = '';
      ui.setEyes(true); ui.port(true); T.stick = false; ui.align(false);
      camLook.yaw = camLook.pitch = 0;
      K.alt = 0; K.mOpen = 0; K.expMax = 10; K.ltg = 2; K.sunEl = -8 * DEG;
      K.flares = 3; K.flT = -1; K.seen = false; K.beam = 0; K.aim = 0;
      SHIP.set(0, 0, 0); POD.set(-FWD.x * K.dist, 0, -FWD.z * K.dist);
      T.fade = 0; T.fadeTo = 1; T.glitch = 0.6;
      T.stateTxt = 'ADRIFT'; T.stateCls = 'hold';
    }
    function startFin() {
      cut();
      T.busy = 'fin6'; T.seq = { t: 0, mark: {} };
      K.ph = 'fin'; K.cam = 'deck'; T.viewName = 'MERIDIAN · DECK CAM'; T.leaveTxt = '';
      ui.setEyes(false); ui.port(false); T.stick = false; ui.align(false);
      camLook.yaw = camLook.pitch = 0;
      K.alt = 0; K.expMax = 1.15; K.ltg = 5; K.flT = -1; K.beam = 1; K.aim = 1; K.wheel = 0; K.lid = 0;
      SHIP.set(0, 0, 0);
      T.stateTxt = 'RECOVERY'; T.stateCls = 'go';
    }

    // ------------------------------------------------------------ what the Use button does
    function fireDrogue(hand) {
      const q = T.seq;
      if (K.dT >= 0) return;
      K.dT = 0; K.handD = hand; T.leaveTxt = ''; q.st = 'drogue';
      sound.burst(0, 0.18, 0.7, 180); sound.tone(70, 0.25, 0.5, 0, 'sine'); sound.burst(0.75, 0.5, 0.5, 420);
      T.glitch = Math.max(T.glitch, 0.35);
      T.stateTxt = 'DROGUE OUT'; T.stateCls = 'hold';
    }
    function fireMains(hand) {
      const q = T.seq;
      if (K.mT >= 0) return;
      K.mT = 0; K.handM = hand; T.leaveTxt = ''; q.st = 'mains';
      sound.burst(0, 0.2, 0.7, 160); sound.tone(62, 0.3, 0.5, 0, 'sine'); sound.burst(1.1, 0.7, 0.55, 360); sound.burst(2.9, 0.6, 0.45, 300);
      T.glitch = Math.max(T.glitch, 0.35);
    }
    function fireFlare() {
      const q = T.seq;
      if (!q.can || K.flT >= 0 || K.seen || K.flares <= 0) return;
      K.flares--; K.used++; K.flT = 0; K.flCrest = K.crest > 0.5 || K.flares === 0;
      T.stateTxt = 'FLARE AWAY'; T.stateCls = 'hold';
      K.flX = POD.x; K.flY = POD.y + 1.6; K.flZ = POD.z;
      camera.getWorldDirection(v1); v1.y = 0; v1.normalize(); K.flDX = v1.x; K.flDZ = v1.z;
      T.leaveTxt = '';
      sound.burst(0, 0.5, 0.6, 1400); sound.burst(0.05, 1.6, 0.25, 3200); sound.tone(180, 0.2, 0.3, 0, 'sawtooth');
      q.fl = q.t; q.nag = q.t;
    }
    function leaveView() {
      const q = T.seq;
      if (!q) return;
      if (T.busy === 'dr6') { if (q.st === 'arm1') fireDrogue(true); else if (q.st === 'arm2') fireMains(true); }
      else if (T.busy === 'sea6') fireFlare();
    }

    // ------------------------------------------------------------ the tape, beat by beat
    /* The stick against something that pushes: the same feel as the capture burn. */
    function steer(dt, q, a, b) {
      const mv = ui.move();
      q.px = J.damp(q.px, J.clamp(mv.x - (mv.turn || 0), -1, 1) * 1.25, 7, dt);
      q.py = J.damp(q.py, J.clamp(mv.y, -1, 1) * 1.25, 7, dt);
      q.ex = a * (0.62 * Math.sin(b * 0.55 + 0.4) + 0.38 * Math.sin(b * 1.37 + 2.0)) + q.px;
      q.ey = a * (0.62 * Math.cos(b * 0.47 + 1.1) + 0.38 * Math.sin(b * 1.13 + 0.3)) + q.py;
      K.ex = q.ex; K.ey = q.ey;
      return Math.hypot(q.ex, q.ey) <= 1;
    }

    function seq(dt, q, once) {
      const me = CAS.tag;
      if (T.busy === 're6') {
        const t = q.t, D = 33;
        K.alt = 80000 - 34000 * Math.pow(J.sat(t / D), 1.25);
        K.heat = J.smooth(1.5, 9, t) * (1 - 0.95 * J.smooth(21, 31.5, t));
        K.g = 0.3 + 4.1 * J.smooth(4, 15, t) * (1 - 0.8 * J.smooth(19, 32, t));
        K.speed = 7.6 - 6.1 * J.smooth(5, 31, t);
        K.sunEl = (-5.4 - 2.6 * J.sat(t / D)) * DEG;
        K.roll = 0.3 * Math.sin(t * 0.19 + 0.4) + 0.07 * Math.sin(t * 0.53);
        K.expMax = 2.6 + 3 * J.smooth(27, 33, t);
        POD.set(-240000 + 6400 * t, K.alt, -3000);
        const on = steer(dt, q, J.smooth(1, 6, t) * (0.45 + 1.3 * K.heat), t);
        if (!on) {
          q.off += dt;
          if (!q.out) { q.out = true; K.scorch++; }
          T.glitch = Math.max(T.glitch, 0.3 * K.heat);
          if (q.off > 1.4 && t - q.warn > 7) { q.warn = t; say('POD', 'Attitude. Shoulder heating.', 3); sound.alarm(); }
        } else { q.off = 0; q.out = false; }
        ui.align(true, {
          title: 'Heat shield', dot: [q.ex, q.ey], pull: [q.px, q.py], dv: K.speed.toFixed(1) + ' km/s', frac: t / D, on,
          good: 'SHIELD FIRST', bad: 'SHOULDER HOT', bar: 'ENTRY', note: 'Keep the dot in the ring. The fire pushes back.',
        });
        const black = t > 8.5 && t < 26;
        T.stateTxt = black ? 'COMM BLACKOUT' : 'RE-ENTRY'; T.stateCls = black ? 'bad' : 'hold';
        if (once('ei', 0.8)) say('POD', 'Entry interface. Eighty kilometres.', 3.2);
        if (once('hold', 3.6)) say(me, 'Shield first. Hold it there.', 3, true);
        if (once('mer', 6.2)) { sound.comm(); say('MERIDIAN', 'Pod, this is recovery ship Meridian. We have you on the scope. We lose you in the fire now.', 4.6); }
        if (once('static', 9.2)) { sound.burst(0, 1.2, 0.2, 3000); T.glitch = Math.max(T.glitch, 0.3); }
        if (once('fire', 13.5)) say(me, 'It is all fire out the port. The sun is going down behind it.', 4.2, true);
        if (once('peak', 20.5)) say('POD', 'Peak heating passed. Four g.', 3);
        if (once('sky', 28.2)) say(me, 'Sky is coming back.', 2.8, true);
        if (t >= D) startDrogue();
      } else if (T.busy === 'dr6') {
        const t = q.t;
        if (q.st === 'fall' && once('arm', 1.2)) { q.st = 'arm1'; q.armT = t; T.leaveTxt = 'Deploy the drogue'; say('POD', 'Twelve kilometres. Drogue armed.', 3); sound.tone(1200, 0.12, 0.05); }
        if (q.st === 'arm1' && t - q.armT > 5.5) { fireDrogue(false); say('POD', 'Drogue. Automatic.', 2.4); }
        if (K.dT >= 0 && K.mT < 0) {
          K.dT += dt;
          K.dOpen = J.smooth(0.7, 1.15, K.dT);
          K.vf = J.damp(K.vf, K.dOpen > 0.5 ? 62 : 105, 1.4, dt);
          if (K.dT > 1.7 && !q.mark.dsay) { q.mark.dsay = true; say(me, 'Drogue is out. Good chute.', 3, true); }
          if (K.alt < TOP - 250 && !q.mark.wx && q.st === 'drogue') { q.mark.wx = true; say(me, 'Into the weather. I cannot see the top of it.', 3.6, true); T.stateTxt = 'IN CLOUD'; }
          if (q.st === 'drogue' && K.dT > 9.2) {
            // the tape jumps: nine kilometres of cloud go by
            cut(); T.cut = true; q.st = 'low'; q.lowT = t;
            K.alt = 3350; K.ltg = 0.8;
          }
          if (q.st === 'low' && t - q.lowT > 1.6) { T.cut = false; q.st = 'arm2'; q.armT = t; T.leaveTxt = 'Deploy the mains'; say('POD', 'Three thousand metres. Mains armed.', 3); sound.tone(1200, 0.12, 0.05); }
          if (q.st === 'arm2' && t - q.armT > 5.5) { fireMains(false); say('POD', 'Mains. Automatic.', 2.4); }
        }
        if (K.mT >= 0) {
          K.mT += dt;
          K.dOpen = 1 - J.smooth(0.15, 0.6, K.mT);
          K.mOpen = 0.34 * J.smooth(0.9, 1.5, K.mT) + 0.66 * J.smooth(2.7, 3.5, K.mT);
          K.vf = J.damp(K.vf, K.mOpen > 0.9 ? 8 : K.mOpen > 0.2 ? 26 : 62, 1.6, dt);
          if (K.mT > 3.6) { T.stateTxt = 'MAINS OUT'; T.stateCls = 'go'; }
          if (K.mT > 4.2 && !q.mark.m3) { q.mark.m3 = true; say(me, 'Three good mains.', 2.8, true); }
          if (K.mT > 6.6 && !q.mark.mer) { q.mark.mer = true; sound.comm(); say('MERIDIAN', 'Pod, Meridian. Radar has three canopies. We are a kilometre off your track with every light on. Steer for us.', 5); }
          if (K.mT > 11.4) startDescent();
        }
        K.alt -= K.vf * dt;
        POD.y = K.alt; POD.x += WIND.x * dt; POD.z += WIND.z * dt;
        K.sway = J.damp(K.sway, K.mOpen > 0.5 ? 0.5 : 1, 1, dt);
      } else if (T.busy === 'ds6') {
        const t = q.t;
        K.alt = Math.max(0, K.alt - K.vf * dt);
        const on = steer(dt, q, J.smooth(0.5, 4, t) * 1.55, t + 3);
        q.n += dt; if (on) q.on += dt;
        K.dist = Math.max(160, K.dist - (on ? 23 : 6) * dt);
        if (!on) { q.off += dt; if (q.off > 1.6 && t - q.warn > 8) { q.warn = t; sound.comm(); say('MERIDIAN', 'You are sliding off us. Come back to the lights.', 3.4); } } else q.off = 0;
        POD.set(SHIP.x - FWD.x * K.dist, K.alt, SHIP.z - FWD.z * K.dist);
        ui.align(true, {
          title: 'Under the mains', dot: [q.ex, q.ey], pull: [q.px, q.py], dv: Math.round(K.dist / 10) * 10 + ' m', frac: 1 - K.alt / 455, on,
          good: 'ON THE LIGHTS', bad: 'DRIFTING', bar: 'DESCENT', note: 'Keep the dot in the ring. The wind takes you off the ship.',
        });
        if (once('four', 0.9)) say('POD', 'Four hundred metres.', 2.6);
        if (K.alt < BASE - 25 && !q.mark.see) { q.mark.see = true; say(me, 'Below the cloud. I see deck lights. That is the ship.', 4, true); }
        if (K.alt < 210 && !q.mark.sea) { q.mark.sea = true; say(me, 'That sea is big.', 2.6, true); }
        if (K.alt < 75 && !q.mark.brace) { q.mark.brace = true; say('POD', 'Brace.', 2); sound.alarm(); }
        if (K.alt <= 0) {
          // down: a wall of water, then the dark
          T.busy = 'sp6'; T.seq = { t: 0, mark: {} };
          ui.align(false); T.stick = false; E.queue.length = 0;
          K.splash = 0; K.splashAt = Math.round(K.dist / 10) * 10; K.mOpen = 0.6;
          T.glitch = 1; T.fadeTo = 0;
          sound.burst(0, 1.4, 0.9, 220); sound.burst(0.05, 2.2, 0.5, 900); sound.tone(48, 0.6, 0.6, 0, 'sine');
          T.stateTxt = 'SPLASHDOWN'; T.stateCls = 'go';
          for (let i = 0; i < 70; i++) {
            const a = rnd() * 6.283, sp = 4 + 9 * rnd();
            fx6.emit({ x: POD.x + Math.cos(a) * 1.2, y: 0.4, z: POD.z + Math.sin(a) * 1.2, vx: Math.cos(a) * sp, vy: 6 + 10 * rnd(), vz: Math.sin(a) * sp, life: 1.2 + 1.2 * rnd(), s0: 0.5, s1: 3 + 3 * rnd(), col: [0.8, 0.85, 0.9, 0.7], drag: 0.9, rise: -6, grow: 2 });
          }
        }
      } else if (T.busy === 'sp6') {
        K.splash += dt;
        if (q.t > 1.7) startSea();
      } else if (T.busy === 'sea6') {
        const t = q.t;
        if (once('down', 1.4)) say(me, 'Splashdown. Pod is upright. The tapes are dry.', 3.8, true);
        if (once('crew', 5.6)) say(me, 'Speed. Kreek. Joe. I am down.', 3.4, true);
        if (once('mer', 9.4)) { sound.comm(); say('MERIDIAN', 'Pod, Meridian. We lost you in the swell. Give us a flare from the top of a wave.', 4.6); }
        if (!q.can && t > 11.4) { q.can = true; q.nag = t; }
        if (q.can && !K.seen && K.flT < 0 && t - q.nag > 24) { q.nag = t; sound.comm(); say('MERIDIAN', 'Pod, Meridian. Still nothing seen. Flare, from the top of a wave.', 3.8); }
        if (q.can && K.flT < 0 && !K.seen && K.flares > 0) {
          T.leaveTxt = 'Fire a flare · ' + K.flares + ' left';
          const up = K.crest > 0.5 || K.flares === 1 && K.crest > 0.2;
          T.stateTxt = up ? 'ON THE CREST' : 'IN THE TROUGH'; T.stateCls = up ? 'go' : 'hold';
        }
        if (K.flT >= 0) {
          K.flT += dt;
          if (!K.flCrest && K.flT > 1.4 && !q.mark['w' + K.used]) {
            q.mark['w' + K.used] = true;
            sound.burst(0, 0.5, 0.35, 2400);
            for (let i = 0; i < 14; i++) fx6.emit({ x: K.flX + K.flDX * 46 + (rnd() - 0.5) * 2, y: K.flY + 1, z: K.flZ + K.flDZ * 46 + (rnd() - 0.5) * 2, vx: (rnd() - 0.5) * 5, vy: 3 + 5 * rnd(), vz: (rnd() - 0.5) * 5, life: 1.2, s0: 0.4, s1: 3, col: [0.85, 0.8, 0.8, 0.5], drag: 0.8, rise: -5, grow: 2 });
          }
          if (K.flT > 2.3 && !q.mark['f' + K.used]) {
            q.mark['f' + K.used] = true;
            if (K.flCrest) {
              K.seen = true; K.seenT = t; sound.comm();
              say('MERIDIAN', 'Flare, flare. Red one, fine on the starboard bow. The light is coming round.', 4.6);
              T.stateTxt = 'SIGHTED'; T.stateCls = 'go';
            } else {
              say(me, 'Too low. The wave ate it.', 2.8, true);
              E.later(3.2, 'MERIDIAN', 'Nothing seen. Try again from the crest.');
            }
          }
          if (K.flT > (K.seen ? 12 : 5.2)) K.flT = -1;
        }
        if (K.seen) {
          const s = t - K.seenT;
          K.beam = J.smooth(1.6, 2.4, s);
          K.aim = J.smooth(2.4, 7.2, s);
          K.dist = Math.max(95, K.dist - (K.dist - 80) * J.smooth(6, 9, s) * 0.45 * dt);
          if (s > 7.6 && !q.mark.light) { q.mark.light = true; say(me, 'That is a lot of light.', 2.6, true); }
          if (s > 10.6 && !q.mark.have) { q.mark.have = true; sound.comm(); say('MERIDIAN', 'We have you. Hold on. Coming alongside.', 3.6); }
          if (s > 12.4 && !q.mark.ring) { q.mark.ring = true; say(me, 'The key ring is still in the hatch lock. It has not moved since Jupiter.', 4.6, true); }
          if (s > 17.6) startFin();
        }
        K.podYaw = 0.32 * Math.sin(t * 0.21) + 0.12 * Math.sin(t * 0.47 + 1);
      } else if (T.busy === 'fin6') {
        const t = q.t;
        if (once('deck', 1.2)) { sound.comm(); say('DECK', 'Pod is in the light. One strobe. Chute in the water.', 3.8); }
        if (once('ring', 5.2)) say('DECK', 'There is a ring of keys in the hatch lock. On the outside.', 4);
        if (once('bridge', 9.2)) { sound.comm(); say('BRIDGE', 'Deck, bridge. Say again. On the outside?', 3.2); }
        if (once('turn', 12.2)) { say('DECK', 'The hatch wheel is turning. Is that your pilot?', 3.6); sound.burst(0, 0.5, 0.2, 520); }
        K.wheel = 7.5 * J.smooth(11.6, 15.6, t);
        if (t > 11.6 && t < 15.6 && Math.floor(t * 3) !== Math.floor((t - dt) * 3)) sound.burst(0, 0.07, 0.12, 700 + 300 * rnd());
        if (once('caseoh', 15.4)) { sound.comm(); say(me, 'That is not me. Both my hands are on the tapes.', 3.6, true); }
        if (once('click', 18.4)) { sound.click(); sound.tone(52, 0.35, 0.5, 0, 'sine'); sound.burst(0, 0.25, 0.4, 260); T.glitch = Math.max(T.glitch, 0.4); }
        K.lid = J.smooth(18.4, 19.5, t);
        if (once('black', 20.3)) { T.fade = 0; T.fadeTo = 0; sound.click(); E.queue.length = 0; }
        if (once('pulse', 21.5)) {
          for (let i = 0; i < 3; i++) sound.tone(440, 0.32, 0.07, i * 0.62, 'sine');
          say('DEEP SPACE BAND', 'Carrier tone. Three pulses. Odyssey 9 is still answering.', 4);
        }
        if (once('end', 25.6)) {
          T.ended = true; T.busy = 'ended'; K.live = false;
          const sc = K.scorch;
          E.end({
            title: 'Splashdown', sub: 'Tape 6 · Ends 26 Dec 2011',
            stats: [
              ['Heat shield', sc === 0 ? 'Clean' : sc === 1 ? 'Scorched once' : 'Scorched ' + sc + ' times'],
              ['Parachutes', (K.handD ? 'Drogue by hand' : 'Drogue automatic') + ' · ' + (K.handM ? 'mains by hand' : 'mains automatic')],
              ['Came down', K.splashAt + ' m from the ship'],
              ['Flares', K.used + ' of 3'],
            ],
            text: 'CaseOh climbed out of the pod at 8:14 PM with five dry tapes. The key ring was logged as item 6 and locked in the ship’s safe. In the morning the safe was standing open and item 6 was gone.',
            stamp: 'Do not duplicate', button: 'Rewind the tape', next: 'End of the recovered tapes.', nextTape: 1,
          });
        }
      }
      place(dt);
    }

    // ------------------------------------------------------------ where everything is
    const podQ = new THREE.Quaternion(), shipQ = new THREE.Quaternion(), tiltQ = new THREE.Quaternion();
    function place(dt) {
      const t = S.wall;
      if (K.ph === 'sea' || K.ph === 'fin') {
        // the ship rides the swell, slow and heavy
        let sx = SHIP.x, sz = SHIP.z, head;
        if (K.ph === 'sea') head = Math.atan2(-FWD.z, -FWD.x) + 0.5 - 0.9 * J.smooth(8, 16, K.seen ? T.seq.t - K.seenT : 0);
        else head = Math.atan2(FWD.z, FWD.x) + 0.25;
        waveAt(sx, sz, t, wv);
        const hs = wv.h * 0.35;
        shipQ.setFromAxisAngle(UP, -head);
        q1.setFromAxisAngle(v1.set(1, 0, 0), 0.05 * Math.sin(t * 0.62) + wv.gz * 0.12); shipQ.multiply(q1);
        q1.setFromAxisAngle(v1.set(0, 0, 1), 0.025 * Math.sin(t * 0.47 + 1) + wv.gx * 0.1); shipQ.multiply(q1);
        SHIP.y = hs;
        if (K.ph === 'fin') {
          // the pod lies off the starboard side, in the light
          v1.copy(PODOFF).applyQuaternion(shipQ);
          POD.set(SHIP.x + v1.x, 0, SHIP.z + v1.z);
        } else POD.set(SHIP.x - FWD.x * K.dist, 0, SHIP.z - FWD.z * K.dist);
        waveAt(POD.x, POD.z, t, wv);
        POD.y = wv.h + 0.05;
        K.crest = J.smooth(0.3, 1.5, wv.h);
        v1.set(-wv.gx, 1, -wv.gz).normalize();
        q1.setFromUnitVectors(UP, v1);
        q2.setFromAxisAngle(v2.set(1, 0, 0), 0.07 * Math.sin(t * 1.7) + 0.04 * Math.sin(t * 2.9 + 1)); q1.multiply(q2);
        tiltQ.slerp(q1, 1 - Math.exp(-5 * dt));
      } else tiltQ.identity();
    }

    function viewCam(cam, look) {
      const t = S.wall, fr = S.reduce ? 0.25 : 1;
      cam.up.copy(UP);
      if (K.cam === 'port') {
        cam.position.set(0, 0.9, 0);
        cam.lookAt(v1.copy(cam.position).add(BACK));
        cam.rotateY(-K.ex * 0.1 + look.yaw * 0.4); cam.rotateX(K.ey * 0.1 + look.pitch * 0.4); cam.rotateZ(K.roll);
        const sh = (0.004 + 0.02 * K.heat) * fr;
        cam.rotateX(J.noise1(t * 31, 5) * sh); cam.rotateY(J.noise1(t * 27, 6) * sh); cam.rotateZ(J.noise1(t * 19, 7) * sh * 0.6);
        return 64;
      }
      if (K.cam === 'up') {
        cam.position.set(0.25, 1.75, 0.1);
        cam.up.set(0, 0, -1);
        cam.lookAt(v1.set(0.6, 30, 1.5));
        const sw = 0.09 * K.sway * fr, buf = (K.mT >= 0 && K.mT < 4 ? 0.02 : K.dT >= 0 ? 0.012 : 0.025) * fr;
        cam.rotateX(sw * Math.sin(t * 0.83) + J.noise1(t * 23, 5) * buf + look.pitch * 0.5);
        cam.rotateY(sw * Math.sin(t * 0.67 + 1.3) + J.noise1(t * 21, 6) * buf + look.yaw * 0.5);
        return 60;
      }
      if (K.cam === 'down') {
        cam.position.set(0, -0.7, 0);
        v1.copy(FWD).multiplyScalar(Math.cos(27 * DEG)); v1.y = -Math.sin(27 * DEG);
        cam.lookAt(v2.copy(cam.position).add(v1));
        cam.rotateY(-K.ex * 0.17 + look.yaw * 0.5); cam.rotateX(K.ey * 0.12 + look.pitch * 0.5);
        cam.rotateZ((0.07 * Math.sin(t * 0.7) + K.ex * 0.05) * fr); cam.rotateX(0.035 * Math.sin(t * 0.53 + 0.8) * fr);
        return 66;
      }
      if (K.cam === 'side') {
        // the side port, a metre off the water, riding with the pod
        cam.position.set(0, 0.95, 0).applyQuaternion(tiltQ);
        const yaw = Math.atan2(-FWD.x, -FWD.z) + 0.2 + K.podYaw + look.yaw * 1.6;
        cam.quaternion.copy(tiltQ);
        q1.setFromAxisAngle(UP, yaw); cam.quaternion.multiply(q1);
        const follow = K.flT >= 0 && K.flCrest ? 0.44 * J.smooth(0.2, 1.5, K.flT) * (1 - J.smooth(3.4, 6.2, K.flT)) : 0;
        q1.setFromAxisAngle(v1.set(1, 0, 0), 0.06 + follow + look.pitch); cam.quaternion.multiply(q1);
        if (K.splash >= 0 && K.splash < 3) cam.rotateZ(0.25 * Math.exp(-K.splash) * Math.sin(K.splash * 5));
        return 70;
      }
      // the deck camera on the ship, held on the pod
      v1.copy(DECKCAM).applyQuaternion(shipQ).add(SHIP).sub(POD);
      cam.position.copy(v1);
      const z = J.smooth(3, 17, T.seq ? T.seq.t : 0), hold = 1 - 0.75 * z;
      cam.lookAt(v2.set(0.3 * hold * Math.sin(t * 0.31), J.lerp(0.8, 1.32, z) + 0.2 * hold * Math.sin(t * 0.43), 0));
      cam.rotateY(look.yaw * 0.5); cam.rotateX(look.pitch * 0.5);
      return J.lerp(38, 11.5, z);
    }

    // ------------------------------------------------------------ sky, sea and light, every frame
    function storm(dt) {
      if (K.ph === 're' || K.ph === '') return;
      K.ltg -= dt;
      if (K.ltg > 0) return;
      const low = K.ph !== 'dr';
      const cg = low && rnd() < 0.6;
      camera.getWorldDirection(v1);
      const az = Math.atan2(v1.z, v1.x) + (rnd() - 0.5) * (K.ph === 'fin' ? 0.5 : 1.5);
      const d = cg ? 1500 + 3600 * rnd() : 500 + 3500 * rnd();
      const x = camSim.x + Math.cos(az) * d, z = camSim.z + Math.sin(az) * d;
      const e = fx6.strike({ x, z, cg, d }, low ? BASE : Math.max(BASE, Math.min(K.alt, TOP - 2200) - 1500));
      if (e) sound.thunder(d * 0.8, cg, (d / 343) * 0.4);
      K.ltg = cg ? 5 + 5 * rnd() : 1.8 + 3.4 * rnd();
      if (K.ph === 'fin') K.ltg += 4;
    }

    const ambP = new V3(), ZERO = new V3(), IDENT = new THREE.Matrix4(), sunView = new V3(0, 1, 0), lampW = new V3(), aimW = new V3(), spotDir = new V3();
    function world(dt, o) {
      if (!K.live || !built) return;
      const t = S.wall, u = env.u;
      camSim.copy(camera.position).add(POD);

      // the storm: one big cell over the ship, more around it
      SUN.set(-Math.cos(K.sunEl) * Math.cos(SUNAZ), Math.sin(K.sunEl), Math.cos(K.sunEl) * Math.sin(SUNAZ));
      u.uSunDir.value.copy(SUN);
      u.uSunTOA.value.set(14.5, 14.3, 13.8);
      u.uSunCol.value.set(0, 0, 0);
      u.uTurb.value = 3.2;
      u.uCells.value[0].set(OFF.x + 800, OFF.y - 500, 9800, 0.95);
      u.uCells.value[1].set(OFF.x - 26000, OFF.y + 12000, 8200, 0.8);
      u.uCells.value[2].set(OFF.x + 21000, OFF.y - 24000, 6800, 0.6);
      u.uCells.value[3].set(OFF.x - 9000, OFF.y - 31000, 5200, 0.5);
      u.uCloud.value.set(BASE, 1500, 0.7, TOP);
      u.uWindOff.value.set(WIND.x * t, WIND.z * t);
      u.uWind.value.set(WIND.x, WIND.z);
      u.uTime.value = t;
      u.uFrame.value = (u.uFrame.value + 1) % 64;
      u.uWet.value = 1;
      const dens = K.ph === 're' ? 0 : env.density(camSim.x + OFF.x, camSim.y, camSim.z + OFF.y);
      const inCloud = dens > 0.02, below = camSim.y < BASE + 60;
      K.rain = below ? 0.9 : inCloud ? 0.55 : 0;
      u.uRain.value = K.rain;
      // dusk, under cloud: what is left of the light
      const dk = K.ph === 're' ? 1 : J.lerp(0.75, 1, J.smooth(BASE, TOP, camSim.y));
      u.uAmbGround.value.set(0.011, 0.014, 0.021).multiplyScalar(dk);
      u.uAmbCloud.value.set(0.016, 0.021, 0.034);
      const high = K.ph === 're' ? 0 : J.smooth(TOP - 1500, TOP + 300, camSim.y);
      u.uAmbSky.value.set(0.011 + 0.1 * high, 0.014 + 0.14 * high, 0.022 + 0.26 * high);
      u.uVeilCol.value.set(0.007, 0.0085, 0.012);
      u.uPlumeSim.value.w = 0; u.uPlumeGround.value = 0; u.uFlood.value = 0; u.uShadowOn.value = 0;
      u.uProbeAlt.value = Math.max(camSim.y, 3);
      u.uProbeXZ.value.set(camSim.x + OFF.x, camSim.z + OFF.y);
      u.uProbePlanet.value.set(0, 0);
      u.uProbeFog.value = J.sat(dens * 3);
      // the view
      u.uProjInv.value.copy(camera.projectionMatrixInverse);
      u.uCamWorld.value.copy(camera.matrixWorld);
      u.uCamScene.value.copy(camera.position);
      u.uNear.value = camera.near; u.uFar.value = camera.far;
      u.uCamAlt.value = Math.max(camSim.y, 0.3);
      u.uCamXZ.value.set(camSim.x + OFF.x, camSim.z + OFF.y);
      u.uPlanetXZ.value.set(0, 0);

      // lightning
      storm(dt);
      const lowView = K.ph === 'ds' || K.ph === 'sea' || K.ph === 'fin';
      rainCam.copy(camSim); if (!lowView) rainCam.y = 0;
      const sFlash = Math.max(0, Math.sin(t * 4.2)) > 0.985 && (K.ph === 'dr' || lowView) ? 1 : 0;   // the pod's strobe, once every second and a half
      const flareI = K.flT >= 0.15 ? J.smooth(0.15, 0.6, K.flT) * (1 - (K.flCrest ? J.smooth(9, 11.5, K.flT) : J.smooth(1.3, 1.5, K.flT))) * (0.85 + 0.15 * Math.sin(t * 31)) : 0;
      ambP.copy(u.uAmbGround.value).multiplyScalar(2.2);
      fx6.update({ dt, simDt: dt, wx: WXS, origin: POD, camera, camSim: rainCam, sunView, sunCol: ZERO, amb: ambP, plumePos: ZERO, plumeI: 0, plumeCol: ZERO, rain: K.rain, rocketMatrix: IDENT, post });
      const fl = fx6.flash;
      let famb = 0;
      if (fl) {
        // how bright the flash is here depends on how far it is from the camera, not from the map's middle
        const d0 = Math.hypot(fl.x, fl.z), d = Math.hypot(fl.x - camSim.x, fl.z - camSim.z);
        famb = (fl.amb * (1 + Math.pow(d0 / 5000, 2))) / (1 + Math.pow(d / 4200, 2));
        u.uFlashPos.value.set(fl.x + OFF.x, fl.y, fl.z + OFF.y, fl.i); u.uFlashAmb.value = famb;
        flashDir.position.set(fl.x - POD.x, fl.y - POD.y, fl.z - POD.z).normalize().multiplyScalar(1000);
      } else { u.uFlashPos.value.w = 0; u.uFlashAmb.value = 0; }
      flashDir.intensity = Math.PI * famb * 0.8; flashAmb.intensity = Math.PI * famb * 0.35;
      // rain: seen from a falling pod it comes up past the lens
      if (K.ph === 'dr') rainVel.set(WIND.x * 0.2, K.mT >= 3 ? -1.5 : 34, WIND.z * 0.2);
      else if (K.ph === 'ds') rainVel.set(-FWD.x * 9, 1.6, -FWD.z * 9);
      else rainVel.set(WIND.x * 1.1, -8.6, WIND.z * 1.1);
      fx6.ru.uVel.value.copy(rainVel); fx6.ru.uLen.value = K.ph === 'dr' ? 0.022 : K.ph === 'fin' ? J.lerp(0.03, 0.011, J.smooth(4, 19, T.seq.t)) : 0.042;
      fx6.ru.uCol.value.multiplyScalar(K.ph === 'fin' ? 3 : K.ph === 'ds' ? 0.6 : 1.5);
      if (K.ph === 'ds') fx6.ru.uAmount.value = 0.5;
      { const c = fx6.ru.uCol.value, bm = (K.ph === 'fin' ? 0.1 : 0.06) * K.beam * K.aim; c.x += 0.12 * sFlash + 0.1 * flareI + bm * 0.9; c.y += 0.13 * sFlash + 0.02 * flareI + bm * 0.95; c.z += 0.15 * sFlash + 0.01 * flareI + bm; }
      fx6.pu.uAmb.value.addScalar(famb * 2 + sFlash * 0.4);

      // sky map for the sea to mirror
      if (S.frame % 6 === 1 || !K.sky) { K.sky = true; renderer.setRenderTarget(env.skyRT); renderer.render(env.skyScene, env.cam); renderer.setRenderTarget(null); }

      // ---- things
      stars.position.copy(camera.position); stars.visible = K.ph === 're' || (K.ph === 'dr' && camSim.y > TOP - 600);
      const seaOn = K.ph === 'sea' || K.ph === 'fin' || (K.ph === 'ds' && camSim.y < 260);
      sea.visible = seaOn;
      if (seaOn) {
        seaU.uCenter.value.set(camSim.x, camSim.z); seaU.uOrigin.value.copy(POD); seaU.uTime.value = t;
        seaU.uFade.value = K.ph === 'ds' ? 1 - J.smooth(120, 250, camSim.y) : 1;
        seaU.uFlash.value = famb;
        seaU.uAmb.value.copy(u.uAmbGround.value);
      }
      // the ship and its light
      const shipOn = lowView;
      shipG.visible = shipOn;
      if (shipOn) {
        if (K.ph === 'ds') { shipQ.setFromAxisAngle(UP, -(Math.atan2(-FWD.z, -FWD.x) + 0.5)); SHIP.y = 0; }
        shipG.position.copy(SHIP).sub(POD); shipG.quaternion.copy(shipQ);
        lampW.copy(LAMP).applyQuaternion(shipQ).add(shipG.position);
      }
      const bOn = shipOn ? K.beam : 0;
      if (bOn > 0.01) {
        // the light hunts across the water, then holds the pod
        const s = K.ph === 'sea' ? T.seq.t - K.seenT : 99;
        const miss = (1 - K.aim) * (1 - K.aim);
        aimW.set(0, 0.6, 0);
        v1.copy(SIDE).multiplyScalar(miss * (160 + 60 * Math.sin(s * 1.7))); aimW.add(v1);
        v1.copy(FWD).multiplyScalar(miss * 90 * Math.sin(s * 1.1)); aimW.add(v1);
        const fin = K.ph === 'fin', wob = fin ? 0.3 : 1.2, ha = (fin ? 5.2 : 3.2) * DEG;
        aimW.x += (1 - miss) * wob * Math.sin(t * 0.7); aimW.z += (1 - miss) * wob * Math.sin(t * 0.9 + 1);
        spotDir.copy(aimW).sub(lampW); const L = spotDir.length(); spotDir.multiplyScalar(1 / L);
        const I = (fin ? 4600 : 1.5e6) * bOn;
        spot.position.copy(lampW); spot.target.position.copy(aimW); spot.target.updateMatrixWorld(); spot.intensity = I; spot.angle = ha;
        seaU.uSpotPos.value.copy(lampW); seaU.uSpotDir.value.copy(spotDir); seaU.uSpotCol.value.set(0.95, 0.97, 1.0).multiplyScalar(I);
        seaU.uSpotCos.value.set(Math.cos(ha * 1.06), Math.cos(ha * 0.62));
        beam.visible = true;
        beam.position.copy(lampW); beam.quaternion.setFromUnitVectors(v1.set(0, -1, 0), spotDir);
        const BL = Math.min(L * 1.08, 520); beam.scale.set(BL * Math.tan(ha), BL, BL * Math.tan(ha));
        beamU.uTime.value = t; beamU.uInt.value = (fin ? 0.26 : 0.45) * bOn;
        // straight down the lens it is blinding
        v1.copy(camera.position).sub(lampW); const dc = v1.length(); v1.multiplyScalar(1 / dc);
        const glare = J.smooth(Math.cos(4.2 * DEG), Math.cos(1.2 * DEG), v1.dot(spotDir));
        gLamp.mesh.visible = true; gLamp.mesh.position.copy(lampW); gLamp.u.uCol.value.set(0.9, 0.95, 1.0);
        gLamp.u.uSize.value = dc * (0.01 + 0.026 * glare); gLamp.u.uInt.value = bOn * (5 + 55 * glare);
      } else {
        spot.intensity = 0; seaU.uSpotCol.value.set(0, 0, 0); beam.visible = false;
        // from the air the ship is a smear of warm light in the rain: something to steer for
        gLamp.mesh.visible = K.ph === 'ds';
        if (gLamp.mesh.visible) {
          gLamp.mesh.position.copy(shipG.position); gLamp.mesh.position.y += 9;
          const dc = gLamp.mesh.position.distanceTo(camera.position);
          gLamp.u.uCol.value.set(1.0, 0.74, 0.44);
          gLamp.u.uSize.value = 22 + dc * 0.035; gLamp.u.uInt.value = (0.9 + 0.12 * Math.sin(t * 2.3)) / Math.max(post.exposure, 0.06);
        }
      }
      // the pod from outside, and what is left of its parachutes
      const out = K.cam === 'deck';
      podX.visible = out; wetChute.visible = out;
      if (out) {
        podX.position.set(0, 0, 0); podX.quaternion.copy(tiltQ);
        q1.setFromAxisAngle(UP, 0.4 - Math.atan2(camera.position.z, camera.position.x) + 0.1 * Math.sin(t * 0.23)); podX.quaternion.multiply(q1);
        wheelX.rotation.z = K.wheel;
        lidX.rotation.z = 1.25 * K.lid;
        innerL.material.color.setRGB(7 * K.lid, 4.6 * K.lid, 2.2 * K.lid);
        ringX.rotation.y = K.wheel * 0.5; ringX.userData.gold.emissiveIntensity = 0.5 + 1.6 * J.smooth(0, 3, K.wheel);
        waveAt(POD.x + 7, POD.z - 5, t, wv);
        wetChute.position.set(7, wv.h - POD.y + 0.08, -5);
        v1.set(-wv.gx, 1, -wv.gz).normalize(); wetChute.quaternion.setFromUnitVectors(UP, v1);
      }
      chuteG.visible = K.cam === 'up' || K.cam === 'down';
      if (chuteG.visible) {
        drogueG.visible = K.dOpen > 0.01; inflate(drogueG, K.dOpen, t * 1.6, 0);
        const sw = K.cam === 'up' ? 0.06 : 0.03;
        chuteG.rotation.set(sw * Math.sin(t * 0.83), 0, sw * Math.sin(t * 0.67 + 1.3));
        mains.forEach((c, i) => { c.visible = K.mOpen > 0.01; inflate(c, K.mOpen, t, i * 2.1); });
      }
      // strobe on the pod's shoulder
      strobe.position.set(-0.3, 1.9, -0.3).applyQuaternion(tiltQ);
      strobe.intensity = sFlash * (K.ph === 'fin' ? 40 : 700);
      seaU.uPtPos.value[0].copy(strobe.position); seaU.uPtCol.value[0].set(0.87, 0.91, 1).multiplyScalar(strobe.intensity);
      gStrobe.mesh.visible = sFlash > 0 && K.cam === 'deck';
      gStrobe.mesh.position.copy(strobe.position); gStrobe.u.uSize.value = 0.7; gStrobe.u.uInt.value = 5;
      // a flare: up fast, then down slowly under its little parachute, red on everything
      const flOn = K.flT >= 0 && lowView;
      flareM.visible = flOn && flareI > 0.02; gFlare.mesh.visible = flareM.visible;
      if (flOn) {
        const k = 1 - Math.pow(1 - Math.min(K.flT / 2.3, 1), 2), lo = Math.min(K.flT / 1.45, 1), dr = Math.max(0, K.flT - 2.3);
        const up = K.flCrest ? 112 * k - 3.2 * dr : Math.max(-0.4, 6.5 * Math.sin(lo * 2.6));
        const fw = K.flCrest ? 150 * k : 46 * lo;
        v1.set(K.flX + K.flDX * fw + WIND.x * 0.35 * dr, K.flY + up, K.flZ + K.flDZ * fw + WIND.z * 0.35 * dr).sub(POD);
        flareM.position.copy(v1); flareL.position.copy(v1); gFlare.mesh.position.copy(v1);
        flareL.intensity = 15000 * flareI;
        seaU.uPtPos.value[1].copy(v1); seaU.uPtCol.value[1].set(1, 0.2, 0.1).multiplyScalar(flareL.intensity);
        gFlare.u.uSize.value = (K.flCrest ? 15 : 3.2) * (1 + 0.15 * Math.sin(t * 23)); gFlare.u.uInt.value = 2.8 * flareI / Math.max(post.exposure, 0.06);
        if (flareI > 0.1 && S.frame % 3 === 0) fx6.emit({ x: v1.x + POD.x, y: v1.y + POD.y, z: v1.z + POD.z, vx: 0, vy: 1, vz: 0, life: 3.5, s0: 0.6, s1: 5, col: [1.4, 0.35, 0.25, 0.35], drag: 0.7, rise: 0.6, grow: 1.5 });
      } else { flareL.intensity = 0; seaU.uPtCol.value[1].set(0, 0, 0); }

      // fire at the port
      plasma.visible = K.ph === 're' && K.heat > 0.005;
      if (plasma.visible) {
        v1.copy(camera.position).addScaledVector(BACK, 100).project(camera);
        plasmaU.uVP.value.set(v1.x, v1.y); plasmaU.uAspect.value = camera.aspect; plasmaU.uHeat.value = K.heat; plasmaU.uTime.value = t % 1000;
      }
      // spray off the crests when the pod is afloat
      if (K.ph === 'sea' && S.frame % 4 === 0 && K.crest > 0.55) {
        fx6.emit({ x: POD.x - 2 - 4 * rnd(), y: POD.y + 0.3, z: POD.z + (rnd() - 0.5) * 6, vx: WIND.x * 0.8, vy: 1.5 + 2 * rnd(), vz: WIND.z * 0.8, life: 1.4, s0: 0.3, s1: 2.2, col: [0.8, 0.85, 0.9, 0.35], drag: 0.6, rise: -2, grow: 2 });
      }

      K.wind = K.ph === 're' ? 10 + 60 * K.heat : K.ph === 'dr' ? (K.mT > 3 ? 16 : 34) : K.ph === 'ds' ? 17 : 15;
      K.roar = K.ph === 're' ? 0.15 + 0.8 * K.heat : 0;
      o.expMax = K.ph === 'dr' ? J.lerp(K.expMax, 4.2, J.sat(dens * 4)) : K.expMax;
      T.expBias = 1 + 2.4 * (K.ph === 're' ? K.heat : 0);
      // light on the canopies comes up from below as much as down from the sky
      hemi.groundColor.setHex(K.cam === 'up' ? 0x93a4cc : 0x18222c); hemi.intensity = K.cam === 'up' ? 0.11 : 0.05;
      T.countTxt = K.ph === 're' ? 'ALT ' + Math.round(K.alt / 1000) + ' KM' : K.ph === 'dr' ? 'ALT ' + (K.alt / 1000).toFixed(1) + ' KM' : K.ph === 'ds' ? 'ALT ' + Math.round(K.alt / 10) * 10 + ' M' : null;
    }

    function audio(o) {
      if (!K.live) return;
      const inside = K.cam === 'port' || K.cam === 'side';
      o.wind = K.wind * (inside ? 2.2 : 1);       // the engine quiets wind heard from inside; the pod is thin-walled
      o.rain = K.rain * (inside ? 1.6 : 1);
      o.power = K.roar; o.onboard = inside; o.dist = 1e6; o.air = 1;
    }

    function hint() {
      const key = !ui.coarse, q = T.seq;
      if (T.busy === 're6') return key ? 'W A S D hold the heat shield into the fire' : 'Left thumb holds the heat shield into the fire';
      if (T.busy === 'dr6') return q.st === 'arm1' ? (key ? 'Drogue armed · press E' : 'Drogue armed · tap DEPLOY') : q.st === 'arm2' ? (key ? 'Mains armed · press E' : 'Mains armed · tap DEPLOY') : '';
      if (T.busy === 'ds6') return key ? 'W A S D steer for the ship’s lights' : 'Left thumb steers for the ship’s lights';
      if (T.busy === 'sea6') return K.seen ? 'Hold on' : q.can && K.flT < 0 ? 'Fire a flare from the top of a wave' : '';
      return '';
    }

    return {
      start, reset, seq, world, hint, viewCam, leaveView, audio,
      tapeView: () => K.cam === 'up' || K.cam === 'down' || K.cam === 'deck',
      viewInside: () => (built ? set : null),
      viewEnv: () => (K.live ? env : null),
      viewFx: () => (K.live && fx6 ? fx6.scene : null),
      viewClip: () => [0.08, 9000],
      K, waveAt,
      jump: { re: startEntry, dr: startDrogue, ds: startDescent, sea: startSea, fin: startFin },
      get fx() { return fx6; }, get pod() { return POD; },
    };
  };
})();
