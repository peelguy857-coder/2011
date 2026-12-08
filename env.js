/* The world outside the meshes: atmosphere, volumetric clouds, rain shafts,
   the ground and the sea are all ray-traced in one full-screen pass that reads
   the mesh colour and depth, so the rocket can climb into and above the cloud.
   A small sky map rendered from the same model lights the meshes and feeds
   reflections on water and wet concrete. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;

  /* Shared GLSL: planet geometry and single scattering. No textures, so the
     sky-map pass can reuse it. Distances in metres. */
  const ATMO = /* glsl */ `
  const float RE = 6371000.0;
  const float HA = 80000.0;
  const float HR = 8000.0;
  const float HM = 1200.0;
  const vec3 BR = vec3(5.8e-6, 13.5e-6, 33.1e-6);
  const float BM = 7.0e-6;
  const float PI = 3.14159265359;
  uniform vec3 uSunDir;
  uniform vec3 uSunTOA;
  uniform vec3 uSunCol;
  uniform vec3 uAmbSky;
  uniform vec3 uAmbCloud;
  uniform vec3 uAmbGround;
  uniform float uTurb;
  uniform vec4 uCells[4];
  uniform vec4 uCloud; // base altitude, fair-weather thickness, cover, storm top

  // Roots of t^2 + 2bt + c = 0 without cancellation. No roots -> (1e20, -1e20).
  vec2 quad(float b, float c) {
    float d = b * b - c;
    if (d < 0.0) return vec2(1e20, -1e20);
    float s = sqrt(d);
    float q = b > 0.0 ? -(b + s) : (s - b);
    float t0 = q;
    float t1 = abs(q) > 0.0 ? c / q : 0.0;
    return vec2(min(t0, t1), max(t0, t1));
  }
  // Schueler's approximation to the Chapman function (optical depth toward a zenith angle).
  float chapman(float X, float h, float c) {
    float k = sqrt(X + h);
    if (c >= 0.0) return k / (k * c + 1.0) * exp(-h);
    float x0 = sqrt(1.0 - c * c) * (X + h);
    float c0 = sqrt(x0);
    return 2.0 * c0 * exp(min(X - x0, 50.0)) - k / (1.0 - k * c) * exp(-h);
  }
  float cellAt(vec2 xz, float rs) {
    float c = 0.0;
    for (int i = 0; i < 4; i++) {
      vec4 k = uCells[i];
      float d = distance(xz, k.xy);
      c = max(c, k.w * smoothstep(k.z * 1.25 * rs, k.z * 0.45 * rs, d));
    }
    return c;
  }
  float phR(float mu) { return 3.0 / (16.0 * PI) * (1.0 + mu * mu); }
  float phM(float mu) {
    const float g = 0.76;
    float g2 = g * g;
    return 3.0 / (8.0 * PI) * ((1.0 - g2) * (1.0 + mu * mu)) / ((2.0 + g2) * pow(1.0 + g2 - 2.0 * g * mu, 1.5));
  }
  float hgp(float mu, float g) {
    float g2 = g * g;
    return (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * mu, 1.5));
  }

  /* In-scattered light along a ray from altitude h0. pxz is the planet centre's
     horizontal offset from the eye, camXZ the eye's map position. Light beyond
     tCloud is dimmed by the cloud transmittance. */
  vec3 scatter(vec3 rd, float h0, vec2 pxz, vec2 camXZ, float tMax, float tCloud, float Tcloud, out vec3 Tr, out vec3 TrC) {
    Tr = vec3(1.0); TrC = vec3(1.0);
    float b = rd.y * (RE + h0) - dot(rd.xz, pxz);
    float c0 = h0 * (2.0 * RE + h0) + dot(pxz, pxz);
    vec2 ra = quad(b, c0 - HA * (2.0 * RE + HA));
    if (ra.x > ra.y || ra.y <= 0.0) return vec3(0.0);
    float ta = max(ra.x, 0.0);
    float tb = min(ra.y, tMax);
    float L = tb - ta;
    if (L <= 0.0) return vec3(0.0);
    vec3 pc = vec3(-pxz.x, RE + h0, -pxz.y);
    float mu = dot(rd, uSunDir);
    float pr = phR(mu), pm = phM(mu);
    vec3 sum = vec3(0.0);
    float odR = 0.0, odM = 0.0;
    bool crossed = false;
    for (int i = 0; i < ATM_STEPS; i++) {
      float u0 = float(i) / float(ATM_STEPS), u1 = float(i + 1) / float(ATM_STEPS);
      float t0 = ta + L * u0 * u0, t1 = ta + L * u1 * u1;
      float dt = t1 - t0;
      float t = 0.5 * (t0 + t1);
      float e = c0 + 2.0 * b * t + t * t;
      float h = max(e / (sqrt(e + RE * RE) + RE), 0.0);
      float dR = exp(-h / HR), dM = exp(-h / HM) * uTurb;
      odR += dR * dt * 0.5; odM += dM * dt * 0.5;
      vec3 Tv = exp(-(BR * odR + BM * 1.1 * odM));
      vec3 pn = normalize(pc + rd * t);
      float muS = dot(pn, uSunDir);
      float oR = HR * chapman(RE / HR, h / HR, muS);
      float oM = HM * chapman(RE / HM, h / HM, muS) * uTurb;
      vec3 Ts = exp(-(BR * oR + BM * 1.1 * oM));
      float rr = RE / (RE + h);
      float vis = smoothstep(-0.03, 0.03, muS + sqrt(max(0.0, 1.0 - rr * rr)));
      float sh = 1.0;
      if (h < uCloud.x) {
        vec2 xz = camXZ + rd.xz * t;
        sh = 1.0 - 0.93 * smoothstep(0.05, 0.6, cellAt(xz, 1.0));
        sh *= 1.0 - 0.45 * uCloud.z;
      }
      vec3 S = (BR * dR * pr + BM * dM * pm) * uSunTOA * Ts * vis * sh + (BR * dR + BM * dM) * uAmbSky;
      if (t > tCloud && !crossed) { TrC = Tv; crossed = true; }
      sum += Tv * S * dt * (t > tCloud ? Tcloud : 1.0);
      odR += dR * dt * 0.5; odM += dM * dt * 0.5;
    }
    Tr = exp(-(BR * odR + BM * 1.1 * odM));
    if (!crossed) TrC = Tr;
    return sum;
  }
  vec2 equirect(vec3 d) {
    return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
  }
  `;

  const VERT = /* glsl */ `
  in vec3 position;
  out vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  /* Low-resolution equirectangular sky used for image-based lighting and reflections. */
  const SKY_FRAG = /* glsl */ `
  precision highp float;
  #define ATM_STEPS 8
  in vec2 vUv;
  out vec4 fragColor;
  uniform float uProbeAlt;
  uniform vec2 uProbeXZ;
  uniform vec2 uProbePlanet;
  uniform float uProbeFog;
  ${ATMO}
  void main() {
    float lon = (vUv.x - 0.5) * 2.0 * PI, lat = (vUv.y - 0.5) * PI;
    vec3 rd = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
    float h0 = uProbeAlt;
    float b = rd.y * (RE + h0) - dot(rd.xz, uProbePlanet);
    float c0 = h0 * (2.0 * RE + h0) + dot(uProbePlanet, uProbePlanet);
    vec2 g = quad(b, c0);
    float tG = (g.x <= g.y && g.x > 0.0) ? g.x : 1e20;
    vec3 Tr, TrC;
    vec3 col = scatter(rd, h0, uProbePlanet, uProbeXZ, tG, 1e20, 1.0, Tr, TrC);
    if (tG < 1e19) {
      vec2 xz = uProbeXZ + rd.xz * tG;
      float sea = step(900.0, xz.x);
      vec3 alb = mix(vec3(0.12, 0.13, 0.07), vec3(0.03, 0.07, 0.10), sea);
      if (dot(xz, xz) < 14000.0) alb = vec3(0.36);
      float sh = 1.0 - 0.93 * smoothstep(0.05, 0.6, cellAt(xz, 1.0));
      sh *= 1.0 - 0.5 * uCloud.z;
      col += Tr * alb * (uSunCol * max(uSunDir.y, 0.0) * sh + uAmbGround);
    }
    float base = uCloud.x;
    if (h0 < base && rd.y > 0.01) {
      float tb = (base - h0) / rd.y;
      vec2 xz = uProbeXZ + rd.xz * tb;
      float cell = cellAt(xz, 1.1);
      float cov = max(uCloud.z * 0.8 * smoothstep(0.02, 0.3, rd.y), smoothstep(0.03, 0.4, cell));
      vec3 cc = mix(uSunCol * 0.4 + uAmbCloud, uAmbCloud * 0.32, smoothstep(0.1, 0.6, cell));
      col = mix(col, cc, cov * exp(-tb / 60000.0));
    } else if (h0 >= base && rd.y < -0.01) {
      float tb = (h0 - (base + uCloud.y * 0.6)) / (-rd.y);
      if (tb > 0.0 && tb < tG) {
        vec2 xz = uProbeXZ + rd.xz * tb;
        float cov = max(uCloud.z * 0.7, smoothstep(0.03, 0.4, cellAt(xz, 1.2)));
        col = mix(col, uSunCol * max(uSunDir.y, 0.2) * 0.8 + uAmbCloud, cov * exp(-tb / 150000.0));
      }
    }
    col = mix(col, uAmbCloud * 0.9 + uSunCol * 0.12, uProbeFog);
    fragColor = vec4(col, 1.0);
  }
  `;

  function envFrag(q) {
    return /* glsl */ `
  precision highp float;
  precision highp sampler3D;
  #define ATM_STEPS ${q.atm}
  #define CLOUD_STEPS ${q.cloud}
  #define LIGHT_STEPS ${q.light}
  in vec2 vUv;
  out vec4 fragColor;
  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform sampler2D tNoise2;
  uniform sampler3D tNoise3;
  uniform sampler2D tShadow;
  uniform sampler2D tSky;
  uniform mat4 uProjInv;
  uniform mat4 uCamWorld;
  uniform mat4 uShadowMat;
  uniform vec3 uCamScene;
  uniform float uNear, uFar, uPixAng, uShadowOn, uShadowTexel;
  uniform float uCamAlt;
  uniform vec2 uCamXZ;
  uniform vec2 uPlanetXZ;
  uniform vec2 uWindOff;
  uniform vec2 uWind;
  uniform float uTime, uFrame, uWet, uRain;
  uniform vec3 uVeilCol;
  uniform vec4 uFlashPos;
  uniform float uFlashAmb;
  uniform vec4 uPlumeSim;
  uniform vec3 uPlumeScene;
  uniform vec3 uPlumeCol;
  uniform float uPlumeGround;
  uniform float uFlood;
  ${ATMO}
  const float SIG = 0.013;
  float gB, gC0;

  float hash12(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  vec4 n2(vec2 p, float period, float fw) {
    float lod = max(0.0, log2(max(fw, 1e-3) * 256.0 / period));
    return textureLod(tNoise2, p / period, lod);
  }
  vec3 skyLut(vec3 d) { return textureLod(tSky, equirect(d), 0.0).rgb; }

  float cloudDensity(vec3 sp, bool cheap, float lod) {
    float base = uCloud.x;
    if (sp.y < base || sp.y > uCloud.w) return 0.0;
    float cell = cellAt(sp.xz, 1.0);
    float sc = smoothstep(0.1, 0.85, cell);
    float topC = base + mix(uCloud.y, uCloud.w - base, sc);
    vec2 q = sp.xz - uWindOff;
    float cov2 = textureLod(tNoise2, q * (1.0 / 37000.0), 0.0).r;
    float cover = clamp(uCloud.z + (cov2 - 0.5) * 0.6, 0.0, 1.0);
    cover = mix(cover, 1.0, smoothstep(0.05, 0.5, cell));
    float hn = (sp.y - base) / (topC - base);
    vec3 uvw = vec3(q.x, q.y, sp.y) * (1.0 / 5600.0);
    vec4 n = textureLod(tNoise3, uvw, lod);
    float thr = mix(0.86, 0.22, cover);
    float d = clamp((n.r - thr - 0.22 * hn * hn) / 0.18, 0.0, 1.0) * smoothstep(0.0, 0.07, hn) * step(hn, 1.0);
    if (uCloud.w > base + 6000.0) {
      float ha = (sp.y - (uCloud.w - 2600.0)) / 2600.0;
      if (ha > 0.0) {
        float ca = cellAt(sp.xz, 1.8);
        d = max(d, 0.8 * ca * smoothstep(0.0, 0.3, ha) * smoothstep(1.0, 0.7, ha) * (0.35 + 0.65 * n.a));
      }
    }
    if (!cheap && d > 0.0) {
      vec4 m = textureLod(tNoise3, uvw * 4.3 + vec3(0.13, 0.57, 0.31), lod);
      float e = (1.0 - (m.g * 0.6 + m.b * 0.4)) * 0.42;
      d = clamp((d - e) / (1.0 - e), 0.0, 1.0);
    }
    return d * (1.0 + 0.8 * sc);
  }

  // Share of direct sunlight that reaches the ground at xz. Mirrored in JS (Env.sunShadeAt).
  float sunShade(vec2 xz) {
    vec2 o = uSunDir.xz / max(uSunDir.y, 0.15);
    float h1 = uCloud.x + uCloud.y * 0.2, h2 = uCloud.x + uCloud.y * 0.45;
    float a = cloudDensity(vec3(xz.x + o.x * h1, h1, xz.y + o.y * h1), true, 0.0);
    float b = cloudDensity(vec3(xz.x + o.x * h2, h2, xz.y + o.y * h2), true, 0.0);
    float cs = cellAt(xz + o * 3000.0, 1.15);
    return exp(-(a + b) * 3.0) * (1.0 - 0.97 * smoothstep(0.03, 0.45, cs));
  }

  vec4 clouds(vec3 rd, float tMax, float jit, out float tMean) {
    tMean = 1e20;
    float base = uCloud.x, h0 = uCamAlt;
    float fairTop = base + uCloud.y;
    float top = fairTop;
    bool tall = false;
    if (uCloud.w > top + 500.0) {
      for (int i = 0; i < 4; i++) {
        vec4 k = uCells[i];
        if (k.w < 0.06) continue;
        float R = k.z * 2.3;
        vec2 o = uCamXZ - k.xy;
        float cc = dot(o, o) - R * R;
        if (cc < 0.0) tall = true;
        else {
          float a = dot(rd.xz, rd.xz), bb = dot(o, rd.xz);
          if (bb < 0.0 && bb * bb - a * cc > 0.0) tall = true;
        }
      }
      if (tall) top = uCloud.w;
    }
    vec2 rb = quad(gB, gC0 - base * (2.0 * RE + base));
    vec2 rt = quad(gB, gC0 - top * (2.0 * RE + top));
    float t0, t1;
    if (h0 < base) {
      if (rb.y <= 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
      t0 = rb.y; t1 = rt.y;
    } else if (h0 > top) {
      if (rt.x > rt.y || rt.y <= 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
      t0 = max(rt.x, 0.0);
      t1 = (rb.x <= rb.y && rb.x > 0.0) ? rb.x : rt.y;
    } else {
      t0 = 0.0;
      t1 = (rb.x <= rb.y && rb.x > 0.0) ? rb.x : rt.y;
    }
    t1 = min(min(t1, tMax), t0 + 110000.0);
    float len = t1 - t0;
    if (len <= 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
    // Steps grow with distance, so nearby cloud gets the detail and far cloud the reach.
    float nf = float(CLOUD_STEPS);
    float ta = max(t0, 250.0);
    float kk = pow(max(t1 / ta, 1.0002), 1.0 / nf) - 1.0;
    float mu = dot(rd, uSunDir);
    float ph = min(4.0 * PI * mix(hgp(mu, 0.72), hgp(mu, -0.2), 0.45), 2.4);
    vec3 L = vec3(0.0);
    float T = 1.0, tw = 0.0, ww = 0.0;
    float t = t0 + ta * kk * jit;
    for (int i = 0; i < CLOUD_STEPS + 8; i++) {
      if (t >= t1 || T < 0.02) break;
      float e = gC0 + 2.0 * gB * t + t * t;
      float h = e / (sqrt(e + RE * RE) + RE);
      float dt = max(t, ta) * kk;
      vec3 sp = vec3(uCamXZ.x + rd.x * t, h, uCamXZ.y + rd.z * t);
      float lod = clamp(log2(1.0 + t / 12000.0), 0.0, 3.0);
      float d = cloudDensity(sp, false, lod);
      if (d > 0.003) {
        float od = 0.0, ls = 95.0;
        vec3 lp = sp;
        for (int j = 0; j < LIGHT_STEPS; j++) {
          lp += uSunDir * ls;
          od += cloudDensity(lp, true, lod + 1.0) * ls;
          ls *= 2.2;
        }
        float ts = exp(-od * SIG), tms = 0.75 * exp(-od * SIG * 0.18);
        vec3 S = uSunCol * (tms * 0.7 + ts * ph * 0.35);
        S += uAmbCloud * (0.16 + 0.84 * exp(-od * SIG * 0.06)) * (0.55 + 0.45 * smoothstep(base, base + 1500.0, h));
        S += uAmbGround * 0.25 * exp(-(h - base) / 500.0);
        if (uFlashPos.w > 0.0) {
          vec3 dv = sp - uFlashPos.xyz;
          S += vec3(0.7, 0.78, 1.0) * uFlashPos.w / (1.0 + dot(dv, dv) / (2400.0 * 2400.0));
        }
        if (uPlumeSim.w > 0.0) {
          vec3 dv = sp - uPlumeSim.xyz;
          S += uPlumeCol * uPlumeSim.w / (1.0 + dot(dv, dv) / (170.0 * 170.0));
        }
        float a = 1.0 - exp(-d * SIG * dt);
        L += T * a * S; tw += T * a * t; ww += T * a;
        T *= 1.0 - a;
      }
      t += dt;
    }
    if (ww > 0.0) tMean = tw / ww;
    if (T < 0.02) T = 0.0;
    return vec4(L, T);
  }

  // Optical depth of rain along the ray: curtains under each storm cell.
  float rainTau(vec3 rd, float tMax) {
    float base = uCloud.x, h0 = uCamAlt;
    float ta = 0.0, tb = tMax;
    if (abs(rd.y) > 1e-4) {
      float t1 = -h0 / rd.y, t2 = (base - h0) / rd.y;
      ta = max(ta, min(t1, t2)); tb = min(tb, max(t1, t2));
    } else if (h0 > base) return 0.0;
    if (tb <= ta) return 0.0;
    float tau = 0.0;
    float a = dot(rd.xz, rd.xz);
    for (int i = 0; i < 4; i++) {
      vec4 k = uCells[i];
      if (k.w < 0.08) continue;
      vec2 o = uCamXZ - k.xy;
      for (int j = 0; j < 2; j++) {
        float R = k.z * (j == 0 ? 0.95 : 0.6);
        float t0c = ta, t1c = tb;
        if (a < 1e-6) { if (dot(o, o) > R * R) continue; }
        else {
          float bb = dot(o, rd.xz) / a, cc = (dot(o, o) - R * R) / a;
          float disc = bb * bb - cc;
          if (disc <= 0.0) continue;
          float s = sqrt(disc);
          t0c = max(ta, -bb - s); t1c = min(tb, -bb + s);
        }
        tau += max(0.0, t1c - t0c) * 0.00017 * k.w * k.w;
      }
    }
    return tau;
  }

  float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
  float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }

  float meshShadow(vec3 sp) {
    if (uShadowOn < 0.5) return 1.0;
    vec4 sc = uShadowMat * vec4(sp, 1.0);
    vec3 c = sc.xyz / sc.w;
    if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
    const vec4 UF = (255.0 / 256.0) / vec4(16777216.0, 65536.0, 256.0, 1.0);
    float s = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 o = vec2(float(i & 1) - 0.5, float(i >> 1) - 0.5) * uShadowTexel * 1.5;
      s += step(c.z - 0.002, dot(texture(tShadow, c.xy + o), UF));
    }
    return s * 0.25;
  }

  // the four floodlight towers around the pad
  vec3 floodPos(int i) { return vec3(i < 2 ? -105.0 : 96.0, 34.5, ((i & 1) == 0 ? 1.0 : -1.0) * (i < 2 ? 62.0 : 40.0)); }

  vec3 shadeGround(vec3 rd, float t) {
    vec2 xz = uCamXZ + rd.xz * t;
    vec3 sp = uCamScene + rd * t;
    float fw = max(t * uPixAng / max(-rd.y, 0.22), 0.01);
    float fwT = max(t * uPixAng / max(-rd.y, 0.03), 0.01);
    float aa = fwT * 0.6;
    float coast = 900.0 + 80.0 * sin(xz.y / 1300.0) + 35.0 * sin(xz.y / 410.0 + 1.3);
    float lagE = -2700.0 + 300.0 * sin(xz.y / 2100.0 + 0.7) + 500.0 * sin(xz.y / 9000.0);
    float lagW = -7600.0 + 700.0 * sin(xz.y / 3300.0 + 2.0);
    vec4 nA = n2(xz, 26000.0, fw);
    vec4 nB = n2(xz, 2400.0, fw);
    vec4 nC = n2(xz, 310.0, fw);
    vec4 nD = n2(xz, 37.0, fw);
    vec4 nE = n2(xz, 4.7, fw);
    float sea = smoothstep(-aa - 2.0, aa + 2.0, xz.x - coast);
    float lag = smoothstep(-aa - 2.0, aa + 2.0, lagE - xz.x) * smoothstep(-aa - 2.0, aa + 2.0, xz.x - lagW);
    lag *= smoothstep(0.40, 0.46, nA.g * 0.7 + nB.r * 0.3 + 0.12);
    float water = max(sea, lag);

    // scrub, sand and the mainland beyond the lagoon
    float veg = nB.g * 0.45 + nC.r * 0.35 + nD.g * 0.2;
    vec3 alb = mix(vec3(0.026, 0.036, 0.016), vec3(0.085, 0.088, 0.044), smoothstep(0.25, 0.8, veg));
    alb = mix(alb, vec3(0.34, 0.31, 0.23), smoothstep(0.56, 0.70, nB.r * 0.55 + nC.g * 0.45));
    alb = mix(alb, vec3(0.12, 0.10, 0.06), 0.5 * smoothstep(0.45, 0.7, nC.b * 0.6 + nD.r * 0.4));
    float inland = smoothstep(lagW + 200.0, lagW - 200.0, xz.x);
    alb = mix(alb, mix(vec3(0.09, 0.12, 0.05), vec3(0.28, 0.27, 0.25), smoothstep(0.55, 0.7, nA.r)), inland * 0.8);
    alb *= 0.6 + 0.8 * nE.r;
    alb *= 0.72 + 0.56 * n2(xz, 0.61, fw).g;
    float beach = smoothstep(coast - 95.0, coast - 35.0, xz.x);
    alb = mix(alb, vec3(0.60, 0.55, 0.44) * (0.85 + 0.3 * nD.r), beach);
    float porous = 1.0, puddle = 0.0, paved = 0.0;

    if (dot(xz, xz) < 9.0e6) {
      // roads
      float dRoad = abs(length(xz) - 285.0) - 4.0;
      dRoad = min(dRoad, sdSeg(xz, vec2(-200.0, 203.0), vec2(-930.0, 1340.0)) - 3.5);
      dRoad = min(dRoad, sdSeg(xz, vec2(-278.0, 62.0), vec2(-2700.0, 240.0)) - 4.5);
      float road = 1.0 - smoothstep(-aa, aa, dRoad);
      alb = mix(alb, vec3(0.062, 0.063, 0.068) * (0.8 + 0.4 * nE.g), road);
      paved = road;
      // crawlerway from the integration building to the pad
      float cw = 1.0 - smoothstep(-aa, aa, sdBox(xz - vec2(-330.0, 0.0), vec2(235.0, 15.0)));
      vec3 grav = vec3(0.36, 0.34, 0.30) * (0.75 + 0.5 * nE.b);
      float rail = (1.0 - smoothstep(0.45, 0.45 + aa, abs(abs(xz.y) - 6.5))) * smoothstep(6.0, 1.5, fw);
      grav = mix(grav, vec3(0.09, 0.085, 0.08), rail);
      alb = mix(alb, grav, cw);
      // concrete aprons
      float dAp = min(sdBox(xz, vec2(100.0)) - 8.0, sdBox(xz - vec2(-600.0, 0.0), vec2(70.0, 80.0)) - 5.0);
      float ap = 1.0 - smoothstep(-aa, aa, dAp);
      if (ap > 0.0) {
        vec3 conc = vec3(0.42, 0.41, 0.385) * (0.80 + 0.3 * nD.b) * (0.9 + 0.2 * nC.g);
        vec2 jd = abs(fract(xz / 7.5 + 0.5) - 0.5) * 7.5;
        float joint = (1.0 - smoothstep(0.03, 0.06 + aa, min(jd.x, jd.y))) * smoothstep(4.0, 0.8, fw);
        conc *= 1.0 - 0.5 * joint;
        float scorch = smoothstep(80.0, 8.0, length(xz * vec2(1.7, 1.0)));
        conc *= 1.0 - 0.55 * scorch * (0.6 + 0.4 * nD.r);
        float tr = 1.0 - smoothstep(-aa, aa, sdBox(vec2(xz.x, abs(xz.y) - 46.0), vec2(8.5, 30.0)));
        conc = mix(conc, vec3(0.028, 0.026, 0.025), tr);
        float edge = (1.0 - smoothstep(0.35, 0.35 + aa, abs(sdBox(vec2(xz.x, abs(xz.y) - 46.0), vec2(8.5, 30.0)) - 1.6))) * smoothstep(5.0, 1.0, fw);
        conc = mix(conc, vec3(0.62, 0.50, 0.08), edge * 0.8 * (1.0 - tr));
        alb = mix(alb, conc, ap);
        puddle = ap * (1.0 - tr) * smoothstep(0.50, 0.60, nC.b * 0.6 + nD.r * 0.4);
        porous = mix(porous, 0.65, ap);
        paved = max(paved, ap * (1.0 - tr));
      }
      puddle = max(puddle, road * smoothstep(0.55, 0.65, nD.g));
      puddle *= smoothstep(14.0, 3.0, fwT);
    }

    float sh = meshShadow(sp) * sunShade(xz);
    vec3 E = uSunCol * max(uSunDir.y, 0.0) * sh + uAmbGround + vec3(0.75, 0.82, 1.0) * uFlashAmb;
    if (uPlumeGround > 0.0) {
      vec3 dl = uPlumeScene - sp;
      float d2 = dot(dl, dl) + 60.0;
      E += uPlumeCol * uPlumeGround * max(dl.y, 0.0) / (d2 * sqrt(d2));
    }
    bool lamps = uFlood > 0.0 && dot(xz, xz) < 2.5e5;
    if (lamps) {
      for (int i = 0; i < 4; i++) {
        vec3 dl = floodPos(i) - vec3(xz.x, 0.0, xz.y);
        float d2 = dot(dl, dl);
        d2 = max(d2, 4200.0);
        E += vec3(1.0, 0.94, 0.86) * uFlood * 0.45 * dl.y / (d2 * sqrt(d2));
      }
    }
    alb *= mix(1.0, 0.55, uWet * porous);
    vec3 col = alb * E;
    vec3 V = -rd;

    // wet film and puddles mirror the sky
    float pud = puddle * smoothstep(0.3, 0.75, uWet);
    float film = max(pud, 0.3 * uWet * paved);
    if (film > 0.001) {
      vec3 Np = vec3(0.0, 1.0, 0.0);
      if (uRain > 0.01) {
        vec4 rr = n2(xz + uTime * vec2(3.1, -2.3), 1.9, fw);
        Np = normalize(vec3((rr.r - 0.5) * 0.25 * uRain, 1.0, (rr.g - 0.5) * 0.25 * uRain));
      }
      vec3 R = reflect(rd, Np);
      float F = 0.02 + 0.98 * pow(1.0 - max(dot(V, Np), 0.0), 5.0);
      vec3 refl = skyLut(R) + uSunCol * sh * 60.0 * pow(max(dot(R, uSunDir), 0.0), 900.0);
      if (uPlumeGround > 0.0) {
        vec3 dl = normalize(uPlumeScene - sp);
        refl += uPlumeCol * uPlumeGround * 0.004 * pow(max(dot(R, dl), 0.0), 60.0);
      }
      if (lamps) {
        for (int i = 0; i < 4; i++) {
          vec3 dl = normalize(floodPos(i) - vec3(xz.x, 0.0, xz.y));
          refl += vec3(1.0, 0.94, 0.86) * uFlood * 0.0007 * pow(max(dot(R, dl), 0.0), 380.0);
        }
      }
      col = mix(col, refl, F * film + pud * 0.04);
    }

    if (water > 0.001) {
      float amp = 0.25 + 0.05 * length(uWind);
      vec2 dr = uWind * uTime * 0.06;
      vec4 wa = n2(xz - dr + uTime * vec2(0.9, 0.3), 61.0, fw);
      vec4 wb = n2(xz * 1.0 - dr * 1.7 - uTime * vec2(0.4, 0.8), 13.0, fw);
      vec4 wc = n2(xz + dr, 330.0, fw);
      vec3 Nw = normalize(vec3((wa.r - 0.5) * amp + (wb.g - 0.5) * amp * 0.7 + (wc.r - 0.5) * 0.12, 1.0, (wa.g - 0.5) * amp + (wb.r - 0.5) * amp * 0.7 + (wc.g - 0.5) * 0.12));
      vec3 R = reflect(rd, Nw);
      R.y = abs(R.y) + 0.01;
      R = normalize(R);
      float F = 0.02 + 0.98 * pow(1.0 - max(dot(V, Nw), 0.0), 5.0);
      float shallow = smoothstep(coast + 260.0, coast, xz.x) * sea + lag * 0.6;
      vec3 body = mix(vec3(0.008, 0.035, 0.055), vec3(0.03, 0.105, 0.09), shallow);
      vec3 wcol = body * (uSunCol * max(uSunDir.y, 0.0) * sh + uAmbGround) * 1.6 * (1.0 - F) + skyLut(R) * F;
      float rgh = mix(700.0, 40.0, clamp(fw / 25.0, 0.0, 1.0));
      wcol += uSunCol * sh * pow(max(dot(R, uSunDir), 0.0), rgh) * rgh * 0.045;
      // surf and whitecaps
      float surf = sea * smoothstep(coast + 70.0, coast + 4.0, xz.x) * smoothstep(0.35, 0.75, 0.5 + 0.5 * sin((xz.x - coast) * 0.21 - uTime * 0.9 + wc.b * 6.0));
      float caps = sea * smoothstep(0.66, 0.8, wa.b * 0.55 + wb.b * 0.45 + 0.012 * length(uWind)) * smoothstep(20.0, 2.0, fw);
      wcol = mix(wcol, vec3(0.82) * E, clamp(surf * 0.8 + caps, 0.0, 1.0));
      col = mix(col, wcol, water);
    }
    return col;
  }

  void main() {
    vec4 sc = texture(tScene, vUv);
    float depth = texture(tDepth, vUv).r;
    vec4 v4 = uProjInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 rdV = normalize(v4.xyz / v4.w);
    vec3 rd = normalize(mat3(uCamWorld) * rdV);
    float h0 = uCamAlt;
    gB = rd.y * (RE + h0) - dot(rd.xz, uPlanetXZ);
    gC0 = h0 * (2.0 * RE + h0) + dot(uPlanetXZ, uPlanetXZ);

    float tScene = 1e20;
    if (depth < 1.0) {
      float zn = depth * 2.0 - 1.0;
      float vz = 2.0 * uNear * uFar / ((uFar + uNear) - zn * (uFar - uNear));
      tScene = vz / max(-rdV.z, 1e-4);
    }
    vec2 g = quad(gB, gC0);
    float tG = (g.x <= g.y && g.x > 0.0) ? g.x : 1e20;
    float tSurf = min(tScene, tG);

    float jit = hash12(gl_FragCoord.xy + 5.588238 * uFrame);
    float tC;
    vec4 cl = clouds(rd, tSurf, jit, tC);

    vec3 col = sc.rgb;
    if (sc.a < 0.999 && cl.a > 0.0) {
      vec3 bg;
      if (tG < 1e19) bg = shadeGround(rd, tG);
      else {
        float ang = acos(clamp(dot(rd, uSunDir), -1.0, 1.0));
        bg = uSunTOA * 290.0 * smoothstep(0.0064, 0.0044, ang);
      }
      col = bg * (1.0 - sc.a) + sc.rgb;
    }
    vec3 Tr, TrC;
    vec3 ins = scatter(rd, h0, uPlanetXZ, uCamXZ, tSurf, tC, cl.a, Tr, TrC);
    col = col * Tr * cl.a + cl.rgb * TrC + ins;

    float tau = rainTau(rd, min(tSurf, 90000.0));
    if (tau > 0.0) {
      float tv = exp(-tau);
      col = col * tv + (uVeilCol + vec3(0.75, 0.82, 1.0) * uFlashAmb * 0.6) * (1.0 - tv);
    }
    fragColor = vec4(min(col, vec3(20000.0)), 1.0);
  }
  `;
  }

  const QUALITY = {
    low: { atm: 6, cloud: 20, light: 2 },
    medium: { atm: 8, cloud: 34, light: 3 },
    high: { atm: 10, cloud: 56, light: 4 },
  };

  class Env {
    constructor(renderer, hdrType) {
      this.renderer = renderer;
      const n = J.noise;
      const t3 = new THREE.DataTexture3D(n.n3, n.N, n.N, n.N);
      t3.format = THREE.RGBAFormat; t3.type = THREE.UnsignedByteType;
      t3.minFilter = THREE.LinearMipmapLinearFilter; t3.magFilter = THREE.LinearFilter;
      t3.wrapS = t3.wrapT = t3.wrapR = THREE.RepeatWrapping;
      t3.generateMipmaps = true; t3.unpackAlignment = 1; t3.needsUpdate = true;
      const t2 = new THREE.DataTexture(n.n2, n.M, n.M, THREE.RGBAFormat, THREE.UnsignedByteType);
      t2.minFilter = THREE.LinearMipmapLinearFilter; t2.magFilter = THREE.LinearFilter;
      t2.wrapS = t2.wrapT = THREE.RepeatWrapping; t2.generateMipmaps = true; t2.needsUpdate = true;
      this.noise2 = t2; this.noise3 = t3;

      this.skyRT = new THREE.WebGLRenderTarget(128, 64, {
        type: hdrType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
        depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
      });
      this.skyRT.texture.mapping = THREE.EquirectangularReflectionMapping;
      this.skyRT.texture.wrapS = THREE.RepeatWrapping;

      const cells = [];
      for (let i = 0; i < 4; i++) cells.push(new THREE.Vector4(0, 0, 1, 0));
      const u = (this.u = {
        tScene: { value: null }, tDepth: { value: null }, tNoise2: { value: t2 }, tNoise3: { value: t3 },
        tShadow: { value: null }, tSky: { value: this.skyRT.texture },
        uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uShadowMat: { value: new THREE.Matrix4() },
        uCamScene: { value: new THREE.Vector3() }, uNear: { value: 1 }, uFar: { value: 1e5 }, uPixAng: { value: 0.001 },
        uShadowOn: { value: 0 }, uShadowTexel: { value: 1 / 2048 },
        uCamAlt: { value: 2 }, uCamXZ: { value: new THREE.Vector2() }, uPlanetXZ: { value: new THREE.Vector2() },
        uWindOff: { value: new THREE.Vector2() }, uWind: { value: new THREE.Vector2() },
        uTime: { value: 0 }, uFrame: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 },
        uVeilCol: { value: new THREE.Vector3(0.3, 0.32, 0.35) },
        uFlashPos: { value: new THREE.Vector4() }, uFlashAmb: { value: 0 },
        uPlumeSim: { value: new THREE.Vector4() }, uPlumeScene: { value: new THREE.Vector3() },
        uPlumeCol: { value: new THREE.Vector3(1, 0.62, 0.3) }, uPlumeGround: { value: 0 }, uFlood: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.5).normalize() },
        uSunTOA: { value: new THREE.Vector3(14.5, 14.5, 14.5) }, uSunCol: { value: new THREE.Vector3(4, 4, 4) },
        uAmbSky: { value: new THREE.Vector3() }, uAmbCloud: { value: new THREE.Vector3() }, uAmbGround: { value: new THREE.Vector3() },
        uTurb: { value: 2 }, uCells: { value: cells }, uCloud: { value: new THREE.Vector4(950, 1600, 0.35, 2550) },
        uProbeAlt: { value: 50 }, uProbeXZ: { value: new THREE.Vector2() }, uProbePlanet: { value: new THREE.Vector2() }, uProbeFog: { value: 0 },
      });

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      this.geo = geo;
      this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.skyMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: SKY_FRAG, uniforms: u, depthTest: false, depthWrite: false });
      this.skyMesh = new THREE.Mesh(geo, this.skyMat);
      this.skyMesh.frustumCulled = false;
      this.skyScene = new THREE.Scene(); this.skyScene.add(this.skyMesh);
      this.mesh = new THREE.Mesh(geo, null);
      this.mesh.frustumCulled = false;
      this.scene = new THREE.Scene(); this.scene.add(this.mesh);
      this.setQuality('medium');

      this.pmrem = new THREE.PMREMGenerator(renderer);
      this.envRT = null;
      this.sunShade = 1; // direct sun reaching the pad, 0..1
      this.wet = 0;
      this._sig = '';
      this._lastEnv = -10;
    }

    setQuality(name) {
      if (this.quality === name) return;
      this.quality = name;
      const old = this.mesh.material;
      this.mesh.material = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: envFrag(QUALITY[name]), uniforms: this.u, depthTest: false, depthWrite: false,
      });
      if (old) old.dispose();
    }

    cellAt(x, z, rs) {
      let c = 0;
      for (const k of this.u.uCells.value) {
        const d = Math.hypot(x - k.x, z - k.y);
        c = Math.max(c, k.w * J.smooth(k.z * 1.25 * rs, k.z * 0.45 * rs, d));
      }
      return c;
    }

    /* CPU copy of the shader's low-detail cloud density. */
    density(x, alt, z) {
      const cl = this.u.uCloud.value, wo = this.u.uWindOff.value;
      const base = cl.x;
      if (alt < base || alt > cl.w) return 0;
      const cell = this.cellAt(x, z, 1);
      const sc = J.smooth(0.1, 0.85, cell);
      const topC = base + J.lerp(cl.y, cl.w - base, sc);
      const qx = x - wo.x, qz = z - wo.y;
      let cover = J.sat(cl.z + (J.tex2(qx / 37000, qz / 37000, 0) - 0.5) * 0.6);
      cover = J.lerp(cover, 1, J.smooth(0.05, 0.5, cell));
      const hn = (alt - base) / (topC - base);
      const nr = J.tex3(qx / 5600, qz / 5600, alt / 5600, 0);
      const thr = J.lerp(0.86, 0.22, cover);
      let d = hn <= 1 ? J.sat((nr - thr - 0.22 * hn * hn) / 0.18) * J.smooth(0, 0.07, hn) : 0;
      if (cl.w > base + 6000) {
        const ha = (alt - (cl.w - 2600)) / 2600;
        if (ha > 0) {
          const na = J.tex3(qx / 5600, qz / 5600, alt / 5600, 3);
          d = Math.max(d, 0.8 * this.cellAt(x, z, 1.8) * J.smooth(0, 0.3, ha) * J.smooth(1, 0.7, ha) * (0.35 + 0.65 * na));
        }
      }
      return d * (1 + 0.8 * sc);
    }

    sunShadeAt(x, z) {
      const s = this.u.uSunDir.value, cl = this.u.uCloud.value;
      const k = 1 / Math.max(s.y, 0.15);
      const ox = s.x * k, oz = s.z * k;
      const h1 = cl.x + cl.y * 0.2, h2 = cl.x + cl.y * 0.45;
      const a = this.density(x + ox * h1, h1, z + oz * h1);
      const b = this.density(x + ox * h2, h2, z + oz * h2);
      const cs = this.cellAt(x + ox * 3000, z + oz * 3000, 1.15);
      return Math.exp(-(a + b) * 3) * (1 - 0.97 * J.smooth(0.03, 0.45, cs));
    }

    /* Transmittance through cloud between two sim points (used to veil the plume). */
    cloudT(ax, ay, az, bx, by, bz) {
      const cl = this.u.uCloud.value;
      const lo = Math.min(ay, by), hi = Math.max(ay, by);
      if (hi < cl.x || lo > cl.w) return 1;
      const len = Math.hypot(bx - ax, by - ay, bz - az);
      const N = 10;
      let od = 0;
      for (let i = 0; i < N; i++) {
        const f = (i + 0.5) / N;
        od += this.density(J.lerp(ax, bx, f), J.lerp(ay, by, f), J.lerp(az, bz, f)) * (len / N);
      }
      return Math.exp(-od * 0.013);
    }

    /* Push weather, sun and probe state into the uniforms. Call once per frame. */
    update(wx, tapeT, wallT, dtTape, probe, flash) {
      const u = this.u, n = wx.now;
      const sd = J.sunDir(tapeT);
      u.uSunDir.value.set(sd.x, sd.y, sd.z);
      this.sun = sd;
      // Direct sunlight after the clear-air path.
      const am = 1 / (Math.sin(sd.el) + 0.15 * Math.pow((sd.el * 180) / Math.PI + 3.885, -1.253));
      const turb = 2.2 + 2.5 * n.cellInf;
      u.uTurb.value = turb;
      const tau = [5.8e-6, 13.5e-6, 33.1e-6].map((b) => b * 8000 * am + 7e-6 * 1.1 * 1200 * turb * am);
      const E = 14.5;
      u.uSunTOA.value.set(E, E * 0.985, E * 0.95);
      u.uSunCol.value.set((E / Math.PI) * Math.exp(-tau[0]), ((E * 0.985) / Math.PI) * Math.exp(-tau[1]), ((E * 0.95) / Math.PI) * Math.exp(-tau[2]));

      const cells = wx.cellsNow;
      let maxI = 0;
      for (let i = 0; i < 4; i++) {
        const c = cells[i];
        if (c) { u.uCells.value[i].set(c.x, c.z, c.r, c.I); maxI = Math.max(maxI, c.I); }
        else u.uCells.value[i].set(0, 0, 1, 0);
      }
      const base = n.base, fair = 1500;
      u.uCloud.value.set(base, fair, wx.baseCover, base + fair + J.smooth(0.1, 0.5, maxI) * (11800 - base - fair));
      u.uWindOff.value.set(wx.windOff.x, wx.windOff.z);
      u.uWind.value.set(n.wind.x, n.wind.z);
      u.uTime.value = wallT;
      u.uFrame.value = (u.uFrame.value + 1) % 64;

      // Ground wetness soaks in with rain and dries slowly.
      this.wet = J.clamp(this.wet + (n.precip > 0.03 ? n.precip * dtTape / 45 : -dtTape / 2400), 0, 1);
      u.uWet.value = this.wet;
      u.uRain.value = n.precip;

      const shade = (this.sunShade = this.sunShadeAt(0, 0));
      const cov = n.coverPad, ci = n.cellInf;
      const mix3 = (a, b, t) => [J.lerp(a[0], b[0], t), J.lerp(a[1], b[1], t), J.lerp(a[2], b[2], t)];
      const ambClear = [0.3, 0.4, 0.6];
      const ambOver = mix3([0.5, 0.52, 0.55], [0.085, 0.092, 0.108], J.smooth(0.15, 0.9, ci));
      const ag = mix3(ambClear, ambOver, J.smooth(0.3, 0.95, cov));
      u.uAmbGround.value.set(ag[0], ag[1], ag[2]);
      u.uAmbCloud.value.set(0.36, 0.46, 0.64);
      u.uAmbSky.value.set(0.9, 1.05, 1.3).multiplyScalar(0.55 * (1 - 0.6 * ci));
      const vc = 0.55 * (ag[0] + ag[1] + ag[2]) / 3 + 0.02;
      u.uVeilCol.value.set(vc * 0.95, vc, vc * 1.06);

      if (flash) { u.uFlashPos.value.set(flash.x, flash.y, flash.z, flash.i); u.uFlashAmb.value = flash.amb; }
      else { u.uFlashPos.value.w = 0; u.uFlashAmb.value = 0; }

      // Probe for image-based lighting (follows the rocket).
      u.uProbeAlt.value = Math.max(probe.y, 3);
      u.uProbeXZ.value.set(probe.x, probe.z);
      const s = J.smooth(15000, 40000, probe.y);
      u.uProbePlanet.value.set(-probe.x * (1 - s), -probe.z * (1 - s));
      u.uProbeFog.value = J.sat(this.density(probe.x, probe.y, probe.z) * 3);
    }

    /* View-dependent uniforms for the main pass. cam: THREE camera; sim: its sim-space position. */
    setView(cam, sim, origin) {
      const u = this.u;
      u.uProjInv.value.copy(cam.projectionMatrixInverse);
      u.uCamWorld.value.copy(cam.matrixWorld);
      u.uCamScene.value.set(sim.x - origin.x, sim.y - origin.y, sim.z - origin.z);
      u.uNear.value = cam.near; u.uFar.value = cam.far;
      u.uCamAlt.value = Math.max(sim.y, 0.3);
      u.uCamXZ.value.set(sim.x, sim.z);
      const s = J.smooth(15000, 40000, sim.y);
      u.uPlanetXZ.value.set(-sim.x * (1 - s), -sim.z * (1 - s));
    }

    /* Refresh the sky map; rebuild the prefiltered environment when lighting has moved enough. */
    renderSky(wallT, force) {
      const r = this.renderer, u = this.u;
      r.setRenderTarget(this.skyRT);
      r.render(this.skyScene, this.cam);
      r.setRenderTarget(null);
      const cl = u.uCloud.value;
      const alt = u.uProbeAlt.value;
      const band = alt < 600 ? 0 : alt < cl.x ? 1 : alt < cl.x + 2500 ? 2 : alt < 12000 ? 3 : alt < 30000 ? 4 : alt < 70000 ? 5 : 6;
      const sig = [Math.round(this.sunShade * 5), Math.round(u.uAmbGround.value.x * 25), band, Math.round(u.uSunDir.value.y * 20), Math.round(u.uProbeFog.value * 3)].join(',');
      if (force || (sig !== this._sig && wallT - this._lastEnv > 0.8)) {
        this._sig = sig; this._lastEnv = wallT;
        const rt = this.pmrem.fromEquirectangular(this.skyRT.texture);
        if (this.envRT) this.envRT.dispose();
        this.envRT = rt;
        return rt.texture;
      }
      return null;
    }
  }

  J.Env = Env;
  J.ENV_QUALITY = QUALITY;
})();
