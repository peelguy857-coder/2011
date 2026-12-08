/* Deep space behind the ship: stars, the sun and the planets drawn as lit
   spheres. A drop-in for the environment pass once the atmosphere is gone:
   wherever the scene depth is at the far plane this draws the sky, everywhere
   else the scene colour passes straight through. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;

  const VERT = `
  in vec3 position;
  out vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  const FRAG = /* glsl */ `
  precision highp float;
  precision highp sampler2D;
  in vec2 vUv;
  out vec4 fragColor;
  uniform sampler2D tScene, tDepth, tNoise2;
  uniform mat4 uProjInv, uCamWorld;
  uniform float uPixAng, uSunLum, uSunAng, uSunVis, uStars, uTime, uGain;
  uniform vec3 uSunDir, uGalN, uGalU, uGalV;
  uniform int uCount;
  uniform vec4 uBody[6];     // xyz: direction to the centre, w: angular radius
  uniform vec4 uBodyP[6];    // x: kind, y: spin, z: sin(angular radius)
  uniform vec3 uBodyAxis[6]; // north pole
  uniform vec4 uRing;        // a ring around the giant planet: inner and outer radius in planet radii, brightness, sparkle
  const float PI = 3.14159265;

  float gLod = 0.0; // mip level for one repeat per turn, set per body from the pixel footprint
  vec4 nz(vec2 uv, float k) { return textureLod(tNoise2, uv, max(gLod + log2(k), 0.0)); }

  vec3 h23(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xxy + q.yzz) * q.zyx);
  }

  /* One layer of stars on a cube grid: at most one star per cell, kept away
     from the cell edge so no neighbour search is needed. */
  vec3 starLayer(vec3 rd, float N, float dens, float sig, float peak) {
    vec3 a = abs(rd);
    float m = max(a.x, max(a.y, a.z));
    vec2 uv; float face;
    if (m == a.x) { uv = rd.yz / a.x; face = rd.x > 0.0 ? 0.0 : 1.0; }
    else if (m == a.y) { uv = rd.zx / a.y; face = rd.y > 0.0 ? 2.0 : 3.0; }
    else { uv = rd.xy / a.z; face = rd.z > 0.0 ? 4.0 : 5.0; }
    vec2 id = floor((uv * 0.5 + 0.5) * N);
    vec3 r = h23(id + face * 71.7 + N * 3.1);
    if (r.z > dens) return vec3(0.0);
    vec2 sp = (id + 0.18 + 0.64 * r.xy) / N * 2.0 - 1.0;
    vec3 sd;
    if (face < 0.5) sd = vec3(1.0, sp.x, sp.y);
    else if (face < 1.5) sd = vec3(-1.0, sp.x, sp.y);
    else if (face < 2.5) sd = vec3(sp.y, 1.0, sp.x);
    else if (face < 3.5) sd = vec3(sp.y, -1.0, sp.x);
    else if (face < 4.5) sd = vec3(sp.x, sp.y, 1.0);
    else sd = vec3(sp.x, sp.y, -1.0);
    vec3 dd = rd - normalize(sd);
    float u = r.z / dens;
    float b = peak * (0.05 + 0.95 * pow(1.0 - u, 9.0));
    float tcol = fract(r.x * 7.31 + r.y * 3.17);
    vec3 col = mix(vec3(1.0, 0.8, 0.62), vec3(0.72, 0.84, 1.0), tcol);
    col = mix(col, vec3(1.0), 0.45);
    return col * b * exp(-dot(dd, dd) / (2.0 * sig * sig));
  }

  vec3 skyStars(vec3 rd) {
    float sig = max(0.62 * uPixAng, 0.00042);
    float gz = dot(rd, uGalN);
    float band = exp(-gz * gz / 0.045);
    vec3 c = starLayer(rd, 22.0, 0.55, sig * 1.25, 0.34);
    c += starLayer(rd, 64.0, 0.5, sig, 0.12);
    c += starLayer(rd, 150.0, 0.06 + 0.55 * band, sig, 0.05);
    // the Milky Way: an unresolved glow with dust lanes
    float lon = atan(dot(rd, uGalU), dot(rd, uGalV));
    vec2 gu = vec2(lon / (2.0 * PI) * 4.0, gz * 1.6);
    float ls = max(log2(uPixAng * 256.0 * 4.0 / (2.0 * PI)), 0.0);
    float n1 = textureLod(tNoise2, gu, ls).r, n2 = textureLod(tNoise2, gu * vec2(2.0, 3.1) + 0.37, ls + 1.0).g;
    float dust = smoothstep(0.42, 0.62, textureLod(tNoise2, gu * vec2(1.0, 2.2) + 0.11, ls).g) * exp(-gz * gz / 0.006);
    float glow = exp(-gz * gz / 0.022) * (0.25 + 1.5 * n1 * n2) * (1.0 - 0.75 * dust);
    c += vec3(0.82, 0.86, 1.0) * glow * 0.011;
    return c * uStars;
  }

  void frame(vec3 ax, out vec3 e1, out vec3 e2) {
    vec3 hlp = abs(ax.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    e1 = normalize(cross(hlp, ax));
    e2 = cross(ax, e1);
  }
  float bump(float y, float c, float w) { float d = (y - c) / w; return exp(-d * d * d * d); }
  float wrapPi(float a) { return a - 2.0 * PI * floor((a + PI) / (2.0 * PI)); }

  vec3 jupiterAlbedo(float lon, float lt) {
    float cl = cos(lt);
    float lu = lon / (2.0 * PI);
    // large slow warps bend the band edges, small ones fray them
    float w1 = nz(vec2(lu * 2.0, lt * 0.9), 2.0).r - 0.5;
    float w2 = nz(vec2(lu * 6.0 + 0.3, lt * 2.6), 6.0).g - 0.5;
    float w3 = nz(vec2(lu * 18.0, lt * 7.0 + 0.6), 18.0).b - 0.5;
    float edge = 1.0 - smoothstep(0.9, 1.2, abs(lt));
    float y = lt + edge * (0.05 * w1 + 0.03 * w2 + 0.012 * w3 + 0.010 * sin(lon * 14.0 + w1 * 9.0));
    // streaks drawn out along the flow, sheared differently in every band
    float sh = sin(y * 23.0) * 0.35;
    float st1 = nz(vec2(lu * 5.0 + sh, y * 9.0), 9.0).g - 0.5;
    float st2 = nz(vec2(lu * 16.0 - sh * 2.0, y * 26.0), 26.0).b - 0.5;
    float streak = st1 * 1.1 + st2 * 0.7;
    float neb = bump(y, 0.215, 0.105), seb = bump(y, -0.245, 0.12);
    float ntb = bump(y, 0.47, 0.05), stb = bump(y, -0.53, 0.05);
    float nn = bump(y, 0.70, 0.05), ss = bump(y, -0.74, 0.05), eb = bump(y, 0.0, 0.022);
    vec3 zone = vec3(0.86, 0.80, 0.68);
    vec3 col = zone * (0.94 + 0.16 * w1 + 0.10 * streak);
    // faint thin lanes inside the zones
    col *= 1.0 - 0.07 * smoothstep(0.55, 1.0, sin(y * 61.0 + w2 * 5.0));
    col = mix(col, vec3(0.78, 0.66, 0.50), 0.36 * eb);
    col = mix(col, vec3(0.50, 0.27, 0.15) * (1.0 + 0.75 * streak), 0.94 * neb);
    col = mix(col, vec3(0.52, 0.33, 0.20) * (1.0 + 0.8 * streak), 0.90 * seb);
    col = mix(col, vec3(0.56, 0.41, 0.29) * (1.0 + 0.6 * streak), 0.78 * ntb);
    col = mix(col, vec3(0.58, 0.45, 0.33) * (1.0 + 0.6 * streak), 0.72 * stb);
    col = mix(col, vec3(0.60, 0.51, 0.42) * (1.0 + 0.4 * streak), 0.55 * (nn + ss));
    // pale ovals strung along the south temperate belt
    float ov = wrapPi(lon * 5.0 + 0.7) / 5.0 * cl, oy = y + 0.60;
    col = mix(col, vec3(0.90, 0.86, 0.78), 0.8 * smoothstep(1.0, 0.5, (ov * ov) / (0.045 * 0.045) + (oy * oy) / (0.028 * 0.028)));
    // blue-grey festoons trailing off the north belt into the equatorial zone
    float fest = smoothstep(0.08, 0.28, w2 + 0.4 * w3) * bump(y, 0.085, 0.065);
    col = mix(col, vec3(0.46, 0.52, 0.62), 0.55 * fest);
    // polar hoods
    float pol = smoothstep(0.85, 1.25, abs(lt));
    col = mix(col, vec3(0.40, 0.38, 0.39) * (0.9 + 0.5 * w2), pol);
    // the Great Red Spot in its hollow on the south belt
    float dx = wrapPi(lon - 1.1) * cl, dy = lt + 0.385;
    float e = (dx * dx) / (0.165 * 0.165) + (dy * dy) / (0.088 * 0.088);
    float hollow = smoothstep(2.6, 1.1, e);
    col = mix(col, zone * 0.98, hollow * 0.85);
    float swirl = 0.5 + 0.5 * sin(atan(dy * 1.9, dx) * 2.0 + sqrt(e) * 9.0);
    vec3 grs = mix(vec3(0.72, 0.33, 0.20), vec3(0.58, 0.23, 0.14), swirl * 0.6);
    col = mix(col, grs, smoothstep(1.0, 0.6, e));
    // its turbulent wake to the west
    float wk = smoothstep(0.0, 0.5, -dx) * smoothstep(1.3, 0.3, -dx) * bump(dy, 0.0, 0.11);
    col = mix(col, vec3(0.80, 0.72, 0.60) * (1.0 + 1.2 * st2), 0.6 * wk * (1.0 - smoothstep(1.4, 1.0, e)));
    return col;
  }

  vec3 earthAlbedo(float lon, float s, out float land, out float cloud) {
    float lt = asin(clamp(s, -1.0, 1.0));
    vec2 u1 = vec2(lon / (2.0 * PI), lt / PI * 0.62 + 0.21);
    float c1 = nz(u1, 1.0).r, c2 = nz(u1 * 2.0 + 0.3, 2.0).g, c3 = nz(u1 * vec2(6.0, 5.0), 6.0).b;
    float h = 0.62 * c1 + 0.30 * c2 + 0.08 * c3;
    land = smoothstep(0.515, 0.545, h);
    float arid = smoothstep(0.25, 0.42, abs(lt)) * smoothstep(0.7, 0.5, abs(lt)) * smoothstep(0.45, 0.6, c2);
    vec3 veg = mix(vec3(0.035, 0.085, 0.022), vec3(0.09, 0.13, 0.04), c3);
    vec3 dry = vec3(0.30, 0.22, 0.12);
    vec3 lc = mix(veg, dry, arid);
    lc = mix(lc, vec3(0.20, 0.17, 0.13), smoothstep(0.6, 0.72, h));
    vec3 sea = mix(vec3(0.004, 0.018, 0.065), vec3(0.012, 0.07, 0.12), smoothstep(0.475, 0.515, h));
    vec3 col = mix(sea, lc, land);
    float ice = smoothstep(0.86, 0.93, abs(s) + 0.07 * (c2 - 0.5));
    col = mix(col, vec3(0.82, 0.86, 0.9), ice);
    // weather: warped noise so the cloud decks curl
    vec2 w = (nz(u1 * 3.0 + 0.5, 3.0).rg - 0.5) * 0.09;
    vec2 uc = vec2(lon / (2.0 * PI) * 2.0 + uTime * 0.0004, lt * 0.9) + w;
    float k1 = nz(uc, 2.0).g, k2 = nz(uc * vec2(3.0, 2.6) + 0.2, 6.0).b, k3 = nz(uc * 0.5 + 0.7, 1.0).r;
    float belt = 0.07 * cos(lt * 6.0);
    cloud = smoothstep(0.545, 0.70, 0.55 * k1 + 0.25 * k2 + 0.3 * k3 + belt - 0.02);
    cloud = max(cloud, ice * 0.3);
    return col;
  }

  vec3 moonAlbedo(float lon, float s) {
    vec2 u1 = vec2(lon / (2.0 * PI), s * 0.3 + 0.5);
    float m = nz(u1, 1.0).r, c = nz(u1 * vec2(6.0, 4.0), 6.0).b, f = nz(u1 * vec2(3.0, 2.0) + 0.4, 3.0).g;
    float mare = smoothstep(0.52, 0.62, m);
    vec3 col = mix(vec3(0.19, 0.185, 0.175), vec3(0.075, 0.075, 0.08), mare);
    col *= 0.82 + 0.4 * (c - 0.5) + 0.3 * (f - 0.5);
    col += vec3(0.12) * smoothstep(0.80, 0.9, c) * (1.0 - mare);
    return col;
  }

  vec3 galileanAlbedo(int kind, float lon, float s) {
    vec2 u1 = vec2(lon / (2.0 * PI) * 2.0, s * 0.7 + 0.5);
    float a = nz(u1, 2.0).r, b = nz(u1 * 3.0 + 0.2, 6.0).g;
    if (kind == 3) return mix(vec3(0.78, 0.66, 0.24), vec3(0.62, 0.30, 0.10), smoothstep(0.5, 0.7, b)) * (0.85 + 0.3 * a);
    if (kind == 4) return mix(vec3(0.80, 0.77, 0.70), vec3(0.60, 0.47, 0.34), smoothstep(0.52, 0.68, b)) * (0.9 + 0.2 * a);
    if (kind == 5) return mix(vec3(0.36, 0.33, 0.30), vec3(0.58, 0.55, 0.50), smoothstep(0.45, 0.62, a)) * (0.85 + 0.3 * b);
    return mix(vec3(0.20, 0.18, 0.16), vec3(0.34, 0.31, 0.27), smoothstep(0.6, 0.75, b)) * (0.85 + 0.3 * a);
  }

  void main() {
    vec4 sc = texture(tScene, vUv);
    float depth = texture(tDepth, vUv).r;
    if (depth < 1.0) { fragColor = vec4(sc.rgb, 1.0); return; }
    vec4 p = uProjInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 rd = normalize(mat3(uCamWorld) * (p.xyz / p.w));

    vec3 col = skyStars(rd);

    // the sun's disc: kept at least a pixel wide, with its flux conserved
    float cs = dot(rd, uSunDir);
    float sn = length(cross(rd, uSunDir));
    float th = cs > 0.0 ? asin(min(sn, 1.0)) : PI - asin(min(sn, 1.0));
    float ra = max(uSunAng, uPixAng * 0.9);
    float disc = smoothstep(ra + uPixAng * 0.75, ra - uPixAng * 0.75, th) * (uSunAng * uSunAng) / (ra * ra);
    col += vec3(1.0, 0.97, 0.92) * disc * 1800.0;

    for (int i = 0; i < 6; i++) {
      if (i >= uCount) break;
      vec3 bd = uBody[i].xyz;
      float ca = dot(rd, bd);
      float sa = uBodyP[i].z;
      int kind = int(uBodyP[i].x + 0.5);
      // The ring lies in the planet's equator. Lengths here are in planet radii, the eye at -bd / sa.
      vec3 ringC = vec3(0.0); float ringA = 0.0, ringT = -1.0;
      if (kind == 2 && uRing.z > 0.0) {
        vec3 ax = uBodyAxis[i];
        float dn = dot(rd, ax), D = 1.0 / sa;
        float tr = abs(dn) > 1e-5 ? D * dot(bd, ax) / dn : -1.0;
        if (tr > 0.0) {
          vec3 p = rd * tr - bd * D;
          float r = length(p);
          if (r > uRing.x && r < uRing.y) {
            float fr = (r - uRing.x) / (uRing.y - uRing.x);
            float lane = 0.55 + 0.45 * sin(fr * 37.0) * sin(fr * 11.0 + 1.7);
            float prof = smoothstep(0.0, 0.06, fr) * (1.0 - smoothstep(0.86, 1.0, fr)) * (0.35 + 0.65 * lane * lane);
            // the planet's shadow falls across the far side
            float ps = dot(p, uSunDir);
            float lit = ps < 0.0 && length(p - uSunDir * ps) < 1.0 ? 0.03 : 1.0;
            vec3 e1, e2; frame(ax, e1, e2);
            float th = atan(dot(p, e1), dot(p, e2));
            // glitter: one glint per cell, the cells sized to a few pixels wherever the eye is
            float px = max(tr * uPixAng, 1e-6);
            float lv = log2(px * 2.5 / 0.004), l0 = floor(lv), lf = lv - l0, spark = 0.0;
            for (int k = 0; k < 2; k++) {
              float cs = 0.004 * exp2(l0 + float(k));
              vec2 gp = vec2(th * r, r) / cs;
              vec2 id = floor(gp);
              vec3 h = h23(id + float(k) * 19.7 + l0 * 7.3);
              float d = length(fract(gp) - 0.2 - 0.6 * h.xy);
              float tw = 0.5 + 0.5 * sin(uTime * (1.5 + 5.0 * h.z) + h.x * 40.0);
              float on = step(0.62, h.z) * tw * tw;
              spark += smoothstep(0.34, 0.05, d) * on * (k == 0 ? 1.0 - lf : lf);
            }
            float graze = min(1.0 / max(abs(dn), 0.04), 14.0);
            float body = prof * min(0.016 * graze, 0.5);
            ringA = clamp(body * 1.6, 0.0, 0.6) * lit;
            ringC = vec3(1.0, 0.72, 0.2) * uSunLum * uRing.z * lit * prof * (0.05 * graze + uRing.w * spark * 3.2);
            ringT = tr;
          }
        }
      }
      if (ca <= 0.0) { col = col * (1.0 - ringA) + ringC * uGain; continue; }
      float q = length(cross(rd, bd)) / sa;
      float pix = uPixAng / sa;
      float halo = kind == 0 ? 0.03 : 0.0;
      if (q > 1.0 + halo + pix) { col = col * (1.0 - ringA) + ringC * uGain; continue; }
      // the planet hides the ring that passes behind it, and the ring crosses in front of the rest
      bool ringFront = ringT > 0.0 && (q >= 1.0 || ringT < ca / sa - sqrt(max(1.0 - q * q, 0.0)));
      float cov = clamp(0.5 - (q - 1.0) / pix, 0.0, 1.0);
      float D = 1.0 / sa;
      float hh = sqrt(max(1.0 - q * q, 0.0));
      vec3 n = normalize((rd * ca - bd) * D - rd * hh);
      float mu0 = dot(n, uSunDir), mu = max(dot(n, -rd), 0.0);
      gLod = log2(max(pix / max(mu, 0.2), 1e-6) * 256.0 / (2.0 * PI));
      vec3 ax = uBodyAxis[i], e1, e2;
      frame(ax, e1, e2);
      float s = dot(n, ax);
      float lon = atan(dot(n, e1), dot(n, e2)) + uBodyP[i].y;
      vec3 bc;
      if (kind == 2) {
        vec3 alb = jupiterAlbedo(lon, asin(clamp(s, -1.0, 1.0)));
        float lit = smoothstep(-0.04, 0.22, mu0) * pow(max(mu0, 0.0) + 0.02, 0.8);
        bc = alb * uSunLum * lit * (0.5 + 0.5 * pow(mu, 0.55));
        // a breath of twilight past the terminator
        bc += alb * vec3(0.5, 0.6, 0.9) * uSunLum * 0.012 * smoothstep(-0.25, 0.0, mu0) * (1.0 - smoothstep(0.0, 0.2, mu0));
      } else if (kind == 0) {
        float land, cloud;
        vec3 alb = earthAlbedo(lon, s, land, cloud);
        float day = smoothstep(-0.1, 0.22, mu0);
        float nl = max(mu0, 0.0);
        vec3 surf = alb * nl;
        vec3 R = reflect(-uSunDir, n);
        surf += vec3(1.0, 0.95, 0.85) * (pow(max(dot(R, -rd), 0.0), 260.0) * 1.6 + pow(max(dot(R, -rd), 0.0), 40.0) * 0.12) * (1.0 - land) * (1.0 - cloud);
        surf = mix(surf, vec3(0.80, 0.82, 0.85) * (0.10 * day + 0.90 * nl), cloud * 0.94);
        // air: a blue veil that thickens toward the limb
        float rim = pow(1.0 - mu, 2.6);
        surf = surf * (1.0 - 0.45 * rim) + vec3(0.13, 0.34, 0.95) * (0.03 + 0.5 * rim) * day;
        bc = surf * uSunLum * 0.34; // held well under the true radiance: the gain rides at its ceiling against black space
        float city = land * (1.0 - cloud) * smoothstep(0.60, 0.72, nz(vec2(lon / (2.0 * PI) * 12.0, s * 4.0), 12.0).b);
        bc += (vec3(0.0012, 0.0018, 0.004) + vec3(1.0, 0.68, 0.32) * 0.014 * city) * (1.0 - day) * min(uSunLum, 4.6) / 4.6;
        // the airglow line just outside the solid limb
        if (q > 1.0) {
          float lim = smoothstep(-0.3, 0.25, mu0);
          col += vec3(0.22, 0.48, 1.0) * uSunLum * 0.2 * lim * exp(-(q - 1.0) / 0.009) * (1.0 - cov);
        }
      } else if (kind == 1) {
        bc = moonAlbedo(lon, s) * uSunLum * 0.55 * pow(max(mu0, 0.0), 0.75);
      } else {
        bc = galileanAlbedo(kind, lon, s) * uSunLum * pow(max(mu0, 0.0), 0.8);
      }
      if (ringT > 0.0 && !ringFront) col = col * (1.0 - ringA * (1.0 - cov)) + ringC * uGain * (1.0 - cov);
      col = mix(col, bc * uGain, cov);
      if (ringFront) col = col * (1.0 - ringA) + ringC * uGain;
    }

    // glare around the sun, laid over everything like a lens would
    float gs = sqrt(clamp(uSunLum / 4.6, 0.0, 4.0));
    float glare = 0.0009 / (th * th + 0.00012) + 0.00035 / (th * th + 0.004);
    col += vec3(1.0, 0.95, 0.88) * glare * gs * uSunVis;

    fragColor = vec4(col * (1.0 - sc.a) + sc.rgb, 1.0);
  }
  `;

  const KIND = { earth: 0, moon: 1, jupiter: 2, io: 3, europa: 4, ganymede: 5, callisto: 6 };
  const AXIS = new THREE.Vector3(0.12, 0.985, 0.12).normalize();

  class SpaceEnv {
    constructor(renderer, hdrType, opt) {
      opt = opt || {};
      this.renderer = renderer;
      let t2 = opt.noise2;
      if (!t2) {
        const n = J.noise;
        t2 = new THREE.DataTexture(n.n2, n.M, n.M, THREE.RGBAFormat, THREE.UnsignedByteType);
        t2.minFilter = THREE.LinearMipmapLinearFilter; t2.magFilter = THREE.LinearFilter;
        t2.wrapS = t2.wrapT = THREE.RepeatWrapping; t2.generateMipmaps = true; t2.needsUpdate = true;
      }
      this.noise2 = t2;
      const v4 = () => { const a = []; for (let i = 0; i < 6; i++) a.push(new THREE.Vector4(0, 0, 1, 0.01)); return a; };
      const v3 = () => { const a = []; for (let i = 0; i < 6; i++) a.push(AXIS.clone()); return a; };
      const galN = new THREE.Vector3(0.55, 0.35, 0.76).normalize();
      const galU = new THREE.Vector3().crossVectors(galN, new THREE.Vector3(0, 1, 0)).normalize();
      const galV = new THREE.Vector3().crossVectors(galN, galU);
      this.u = {
        tScene: { value: null }, tDepth: { value: null }, tNoise2: { value: t2 },
        uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
        uPixAng: { value: 0.001 }, uSunLum: { value: 4.6 }, uSunAng: { value: 0.00465 }, uSunVis: { value: 1 },
        uStars: { value: 1 }, uTime: { value: 0 }, uGain: { value: 1 },
        uSunDir: { value: new THREE.Vector3(0.6, 0.3, 0.74).normalize() },
        uGalN: { value: galN }, uGalU: { value: galU }, uGalV: { value: galV },
        uCount: { value: 0 }, uBody: { value: v4() }, uBodyP: { value: v4() }, uBodyAxis: { value: v3() },
        uRing: { value: new THREE.Vector4(1.5, 2.0, 0, 1) },
      };
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, depthTest: false, depthWrite: false });
      this.mesh = new THREE.Mesh(geo, this.mat);
      this.mesh.frustumCulled = false;
      this.scene = new THREE.Scene();
      this.scene.add(this.mesh);
      this.quality = 'medium';
    }

    setQuality(name) { this.quality = name; }

    /* Per frame, after the camera's matrices are current. */
    setView(cam) {
      this.u.uProjInv.value.copy(cam.projectionMatrixInverse);
      this.u.uCamWorld.value.copy(cam.matrixWorld);
    }

    /* o: { sunDir, sunLum, sunAng?, bodies:[{kind, dir, ang, spin?, axis?}], stars, time }
       Bodies are painted in list order: put the far ones first. */
    set(o) {
      const u = this.u;
      if (o.sunDir) u.uSunDir.value.copy(o.sunDir).normalize();
      if (o.sunLum !== undefined) {
        u.uSunLum.value = o.sunLum;
        u.uSunAng.value = o.sunAng !== undefined ? o.sunAng : 0.00465 * Math.sqrt(Math.min(1, o.sunLum / 4.6));
      } else if (o.sunAng !== undefined) u.uSunAng.value = o.sunAng;
      if (o.stars !== undefined) u.uStars.value = o.stars;
      if (o.time !== undefined) u.uTime.value = o.time;
      if (o.gain !== undefined) u.uGain.value = o.gain;
      // ring: { r1, r2, lum, spark } around the giant planet, or null for none
      if (o.ring !== undefined) { if (o.ring) u.uRing.value.set(o.ring.r1, o.ring.r2, o.ring.lum, o.ring.spark === undefined ? 1 : o.ring.spark); else u.uRing.value.z = 0; }
      if (o.bodies) {
        const n = Math.min(6, o.bodies.length);
        u.uCount.value = n;
        let vis = 1;
        for (let i = 0; i < n; i++) {
          const b = o.bodies[i];
          const ang = Math.max(1e-6, Math.min(1.45, b.ang));
          u.uBody.value[i].set(b.dir.x, b.dir.y, b.dir.z, ang);
          u.uBodyP.value[i].set(KIND[b.kind] === undefined ? 1 : KIND[b.kind], b.spin || 0, Math.sin(ang), 0);
          u.uBodyAxis.value[i].copy(b.axis || AXIS).normalize();
          // the sun's glare goes out when a body covers it
          const c = J.clamp(u.uSunDir.value.dot(b.dir), -1, 1);
          const sep = Math.acos(c);
          vis = Math.min(vis, J.smooth(ang - u.uSunAng.value * 2, ang + u.uSunAng.value * 2, sep));
        }
        u.uSunVis.value = vis;
      }
    }
  }

  J.SpaceEnv = SpaceEnv;
})();
