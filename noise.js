/* Tiling noise volumes for the clouds and ground, built once at load.
   The raw arrays are kept so the game logic can sample the same cloud field
   the shader draws (for sun occlusion at the pad). */
(function () {
  const J = window.J11;

  function hash3(x, y, z, s) {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683) + Math.imul(s, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }
  const mod = (a, n) => ((a % n) + n) % n;
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const GR = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]];

  // Periodic gradient noise, roughly [-1, 1].
  function perlin(x, y, z, P, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = fade(xf), v = fade(yf), w = fade(zf);
    let r = 0;
    for (let c = 0; c < 8; c++) {
      const dx = c & 1, dy = (c >> 1) & 1, dz = (c >> 2) & 1;
      const g = GR[hash3(mod(xi + dx, P), mod(yi + dy, P), mod(zi + dz, P), seed) % 12];
      const d = g[0] * (xf - dx) + g[1] * (yf - dy) + g[2] * (zf - dz);
      r += d * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
    }
    return r * 1.1;
  }
  function fbm(x, y, z, P, seed, oct) {
    let a = 0.5, s = 0, f = 1, n = 0;
    for (let o = 0; o < oct; o++) {
      s += a * perlin(x * f, y * f, z * f, P * f, seed + o * 17);
      n += a; a *= 0.5; f *= 2;
    }
    return s / n;
  }

  // Feature points for periodic Worley noise with C cells per axis.
  function worleyPoints(C, seed) {
    const p = new Float32Array(C * C * C * 3);
    for (let z = 0; z < C; z++) for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) {
      const i = (x + C * (y + C * z)) * 3;
      p[i] = hash3(x, y, z, seed) / 4294967296;
      p[i + 1] = hash3(x, y, z, seed + 101) / 4294967296;
      p[i + 2] = hash3(x, y, z, seed + 211) / 4294967296;
    }
    return p;
  }
  // 1 at a feature point, falling to 0 between them.
  function worley(px, py, pz, C, pts) {
    const x = px * C, y = py * C, z = pz * C;
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    let best = 9;
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = xi + dx, cy = yi + dy, cz = zi + dz;
      const i = (mod(cx, C) + C * (mod(cy, C) + C * mod(cz, C))) * 3;
      const ex = cx + pts[i] - x, ey = cy + pts[i + 1] - y, ez = cz + pts[i + 2] - z;
      const d = ex * ex + ey * ey + ez * ez;
      if (d < best) best = d;
    }
    return 1 - Math.min(1, Math.sqrt(best));
  }

  /* Build the volumes in slices so the page stays responsive. onProgress(0..1). */
  J.buildNoise = function (onProgress) {
    const N = 64, M = 256;
    const n3 = new Uint8Array(N * N * N * 4);
    const n2 = new Uint8Array(M * M * 4);
    const w4 = worleyPoints(4, 3), w8 = worleyPoints(8, 5), w7 = worleyPoints(7, 9), w14 = worleyPoints(14, 11), w22 = worleyPoints(22, 13);
    const b8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
    let z = 0;

    function slice() {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = (x + 0.5) / N, v = (y + 0.5) / N, w = (z + 0.5) / N;
        const p = fbm(u * 4, v * 4, w * 4, 4, 1, 4) * 0.5 + 0.5; // 0..1
        const wl = worley(u, v, w, 4, w4) * 0.62 + worley(u, v, w, 8, w8) * 0.38;
        // Perlin-Worley: billowy shapes with soft large-scale variation.
        const pw = J.sat((p * 0.62 + wl * 0.62 - 0.12));
        const wm = worley(u, v, w, 7, w7) * 0.6 + worley(u, v, w, 14, w14) * 0.4;
        const wh = worley(u, v, w, 14, w14) * 0.55 + worley(u, v, w, 22, w22) * 0.45;
        const pf = fbm(u * 8, v * 8, w * 8, 8, 40, 3) * 0.5 + 0.5;
        const i = (x + N * (y + N * z)) * 4;
        n3[i] = b8(pw); n3[i + 1] = b8(wm); n3[i + 2] = b8(wh); n3[i + 3] = b8(pf);
      }
      z++;
    }
    function plane() {
      for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
        const u = (x + 0.5) / M, v = (y + 0.5) / M;
        const i = (x + M * y) * 4;
        n2[i] = b8(fbm(u * 6, v * 6, 0.37, 6, 71, 5) * 0.62 + 0.5);
        n2[i + 1] = b8(fbm(u * 12, v * 12, 1.71, 12, 83, 4) * 0.62 + 0.5);
        n2[i + 2] = b8(fbm(u * 40, v * 40, 2.93, 40, 97, 2) * 0.6 + 0.5);
        n2[i + 3] = hash3(x, y, 7, 5) & 255;
      }
    }

    return new Promise((resolve) => {
      function run() {
        const t0 = performance.now();
        while (z < N && performance.now() - t0 < 24) slice();
        if (onProgress) onProgress(z / N);
        if (z < N) return setTimeout(run, 0);
        plane();
        J.noise = { n3, N, n2, M };
        resolve(J.noise);
      }
      run();
    });
  };

  // CPU-side lookups that match the GPU's wrapped linear filtering at mip 0.
  J.tex3 = function (u, v, w, ch) {
    const { n3, N } = J.noise;
    const x = u * N - 0.5, y = v * N - 0.5, z = w * N - 0.5;
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const fx = x - xi, fy = y - yi, fz = z - zi;
    let r = 0;
    for (let c = 0; c < 8; c++) {
      const dx = c & 1, dy = (c >> 1) & 1, dz = (c >> 2) & 1;
      const val = n3[(mod(xi + dx, N) + N * (mod(yi + dy, N) + N * mod(zi + dz, N))) * 4 + ch];
      r += val * (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy) * (dz ? fz : 1 - fz);
    }
    return r / 255;
  };
  J.tex2 = function (u, v, ch) {
    const { n2, M } = J.noise;
    const x = u * M - 0.5, y = v * M - 0.5;
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi;
    const g = (a, b) => n2[(mod(a, M) + M * mod(b, M)) * 4 + ch];
    return (g(xi, yi) * (1 - fx) * (1 - fy) + g(xi + 1, yi) * fx * (1 - fy) + g(xi, yi + 1) * (1 - fx) * fy + g(xi + 1, yi + 1) * fx * fy) / 255;
  };
})();
