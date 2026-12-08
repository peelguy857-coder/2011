/* Frame pipeline: meshes -> HDR target with depth; the environment pass
   composites sky, cloud and ground around them; additive effects go on top;
   then bloom, metered exposure and the camcorder look. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;

  const VERT = `
  in vec3 position;
  out vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

  const DOWN = `
  precision highp float;
  in vec2 vUv; out vec4 fragColor;
  uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst;
  vec3 tap(vec2 o) {
    vec3 c = min(texture(tSrc, vUv + o * uTexel).rgb, vec3(600.0));
    // On the first pass, weigh down isolated hot pixels so they do not flicker.
    float w = mix(1.0, 1.0 / (1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722)) * 0.04), uFirst);
    return c * w;
  }
  void main() {
    vec3 c = tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0));
    fragColor = vec4(c * 0.25, 1.0);
  }`;

  const UP = `
  precision highp float;
  in vec2 vUv; out vec4 fragColor;
  uniform sampler2D tSrc; uniform vec2 uTexel;
  void main() {
    vec3 c = texture(tSrc, vUv).rgb * 4.0;
    c += (texture(tSrc, vUv + vec2(uTexel.x, 0.0)).rgb + texture(tSrc, vUv - vec2(uTexel.x, 0.0)).rgb + texture(tSrc, vUv + vec2(0.0, uTexel.y)).rgb + texture(tSrc, vUv - vec2(0.0, uTexel.y)).rgb) * 2.0;
    c += texture(tSrc, vUv + uTexel).rgb + texture(tSrc, vUv - uTexel).rgb + texture(tSrc, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture(tSrc, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
    fragColor = vec4(c / 16.0, 1.0);
  }`;

  const METER = `
  precision highp float;
  in vec2 vUv; out vec4 fragColor;
  uniform sampler2D tSrc;
  void main() {
    float s = 0.0, a = 0.0, wsum = 0.0;
    for (int y = 0; y < 6; y++) for (int x = 0; x < 8; x++) {
      vec2 uv = (vec2(float(x), float(y)) + 0.5) / vec2(8.0, 6.0);
      vec3 c = texture(tSrc, uv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float w = 1.0 - 0.6 * length(uv - 0.5);
      s += log2(max(l, 1e-4)) * w; a += l * w; wsum += w;
    }
    // log-average for the general level, plain average so highlights against black still count
    float v = clamp((s / wsum + 14.0) / 28.0, 0.0, 1.0) * 65535.0;
    float v2 = clamp((log2(max(a / wsum, 1e-4)) + 14.0) / 28.0, 0.0, 1.0) * 65535.0;
    fragColor = vec4(floor(v / 256.0) / 255.0, mod(v, 256.0) / 255.0, floor(v2 / 256.0) / 255.0, mod(v2, 256.0) / 255.0);
  }`;

  const TAPE = `
  precision highp float;
  in vec2 vUv; out vec4 fragColor;
  uniform sampler2D tSrc, tBloom;
  uniform vec2 uRes;
  uniform float uTime, uExposure, uGlitch, uFF, uVhs, uFade, uBloom, uEye, uSnow;
  float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  vec3 src(vec2 uv) { return texture(tSrc, uv).rgb * (1.0 - uBloom) + texture(tBloom, uv).rgb * (uBloom * 0.2); }
  void main() {
    vec2 uv = vUv;
    float line = floor(uv.y * 262.0);
    float fr = floor(uTime * 30.0);
    // head-switching wobble, stronger when the tape is disturbed
    uv.x += (hash(line + fr * 3.7) - 0.5) * (0.0007 * uVhs + 0.004 * uGlitch);
    float band = step(1.0 - 0.3 * uGlitch, hash(floor(uv.y * 31.0) + fr * 7.0));
    uv.x += band * (hash(line * 3.1 + fr) - 0.5) * 0.12 * uGlitch;
    float bar = 0.0;
    if (uFF > 0.0) {
      float y = fract(uv.y * 2.0 - uTime * 1.9);
      bar = smoothstep(0.0, 0.015, y) * smoothstep(0.11, 0.07, y) * uFF;
      uv.x += bar * (hash(line + fr * 91.0) - 0.5) * 0.07;
      uv.x += (hash(line * 0.7 + fr) - 0.5) * 0.0025 * uFF;
    }
    // bottom-of-frame skew from the tape heads
    uv.x += smoothstep(0.035, 0.0, uv.y) * 0.012 * uVhs * (0.6 + 0.4 * sin(uTime * 7.0));
    vec2 d = uv - 0.5;
    float r2 = dot(d, d);
    vec2 ca = d * r2 * 0.014;
    vec2 px = vec2(1.0 / uRes.x, 0.0);
    // a small tent filter: tape softness, and it melts the dither in the cloud march
    vec2 hp = 0.5 / uRes;
    vec3 c0 = 0.25 * (src(uv + hp) + src(uv - hp) + src(uv + vec2(hp.x, -hp.y)) + src(uv + vec2(-hp.x, hp.y)));
    // chroma is smeared sideways, luma stays sharper
    float sm = uRes.x / 640.0;
    vec3 cl = src(uv - px * sm + ca), cr = src(uv + px * sm - ca);
    vec3 col = vec3(mix(c0.r, cl.r, 0.55), c0.g, mix(c0.b, cr.b, 0.55));
    col = mix(c0, col, (0.35 + 0.65 * uVhs) * (1.0 - uEye));
    // seen with your own eyes: sharp, no tape colour smear
    col = mix(col, src(uv), 0.6 * uEye);
    col *= uExposure;
    col = aces(col);
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(l), col, mix(0.9, 1.03, uEye) - 0.25 * bar);
    col = mix(col * 0.965 + 0.016, col, uEye);
    col = pow(col, vec3(1.0 / 2.2));
    float n = hash2(uv * uRes + fract(uTime) * 311.0) - 0.5;
    col += n * (mix(0.028, 0.008, uEye) + 0.05 * uVhs * (1.0 - l) + 0.25 * bar + 0.2 * uGlitch);
    col += bar * 0.12;
    float lines = min(uRes.y * 0.5, 480.0);
    col *= 1.0 - 0.03 * uVhs * smoothstep(500.0, 900.0, uRes.y) * (0.5 + 0.5 * sin(uv.y * lines * 6.28318));
    if (uSnow > 0.0) {
      // a camera with nothing coming down the wire: coarse static and a slow rolling bar
      float sn = hash2(floor(vUv * vec2(uRes.x * 0.5, 262.0)) + fr * 17.0);
      float roll = fract(vUv.y - uTime * 0.31);
      float barS = smoothstep(0.0, 0.05, roll) * smoothstep(0.24, 0.14, roll);
      col = mix(col, vec3(0.03 + 0.42 * sn * sn + 0.1 * barS), uSnow);
    }
    col *= 1.0 - r2 * mix(0.5, 0.2, uEye);
    col *= uFade;
    fragColor = vec4(col, 1.0);
  }`;

  class Post {
    constructor(renderer) {
      this.r = renderer;
      const gl = renderer.getContext();
      const hf = renderer.extensions.get('EXT_color_buffer_float') || renderer.extensions.get('EXT_color_buffer_half_float');
      this.hdr = !!hf;
      this.type = hf ? THREE.HalfFloatType : THREE.UnsignedByteType;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const mk = (frag, uniforms, extra) => new THREE.RawShaderMaterial(Object.assign({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false }, extra || {}));
      this.mDown = mk(DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
      this.mUp = mk(UP, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
      this.mMeter = mk(METER, { tSrc: { value: null } });
      this.mTape = mk(TAPE, {
        tSrc: { value: null }, tBloom: { value: null }, uRes: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 0 }, uExposure: { value: 0.25 }, uGlitch: { value: 0 }, uFF: { value: 0 }, uVhs: { value: 1 }, uFade: { value: 1 }, uBloom: { value: 0.07 }, uEye: { value: 0 }, uSnow: { value: 0 },
      });
      this.quad = new THREE.Mesh(geo, this.mDown);
      this.quad.frustumCulled = false;
      this.scene = new THREE.Scene();
      this.scene.add(this.quad);
      this.rtMeter = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      this.meterBuf = new Uint8Array(4);
      this.exposure = 0.25;
      this.avgLum = 0.6;
      this.frame = 0;
      this.w = 0; this.h = 0;
    }

    setSize(w, h) {
      w = Math.max(8, Math.floor(w)); h = Math.max(8, Math.floor(h));
      if (w === this.w && h === this.h) return;
      this.w = w; this.h = h;
      const opt = { type: this.type, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: false, generateMipmaps: false };
      if (this.rtScene) { this.rtScene.depthTexture.dispose(); this.rtScene.dispose(); this.rtComp.dispose(); this.mips.forEach((m) => m.dispose()); }
      this.rtScene = new THREE.WebGLRenderTarget(w, h, Object.assign({ depthBuffer: true }, opt));
      this.rtScene.texture.minFilter = THREE.NearestFilter; this.rtScene.texture.magFilter = THREE.NearestFilter;
      this.rtScene.depthTexture = new THREE.DepthTexture(w, h);
      this.rtScene.depthTexture.type = THREE.UnsignedIntType;
      this.rtComp = new THREE.WebGLRenderTarget(w, h, Object.assign({ depthBuffer: false }, opt));
      this.mips = [];
      let mw = w, mh = h;
      for (let i = 0; i < 5; i++) {
        mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1);
        this.mips.push(new THREE.WebGLRenderTarget(mw, mh, Object.assign({ depthBuffer: false }, opt)));
      }
    }

    pass(mat, target) {
      this.quad.material = mat;
      this.r.setRenderTarget(target);
      this.r.render(this.scene, this.cam);
    }

    /* o: { scene, scene2, fx, camera, env (J.Env or J.SpaceEnv), time, dt, glitch, ff, vhs, eye, fade, exposureBias, exposureMax } */
    render(o) {
      const r = this.r;
      r.autoClear = true;
      r.setClearColor(0x000000, 0);
      r.setRenderTarget(this.rtScene);
      r.render(o.scene, o.camera);
      // a second scene with its own lights (the cabin), drawn into the same picture and depth
      if (o.scene2) { r.autoClear = false; r.render(o.scene2, o.camera); r.autoClear = true; }

      const eu = o.env.u;
      eu.tScene.value = this.rtScene.texture;
      eu.tDepth.value = this.rtScene.depthTexture;
      eu.uPixAng.value = (2 * Math.tan((o.camera.fov * Math.PI) / 360)) / this.h;
      r.setRenderTarget(this.rtComp);
      r.render(o.env.scene, o.env.cam);

      if (o.fx) {
        r.autoClear = false;
        r.setRenderTarget(this.rtComp);
        r.render(o.fx, o.camera);
        r.autoClear = true;
      }

      // bloom pyramid
      let src = this.rtComp;
      for (let i = 0; i < this.mips.length; i++) {
        this.mDown.uniforms.tSrc.value = src.texture;
        this.mDown.uniforms.uTexel.value.set(0.5 / src.width, 0.5 / src.height);
        this.mDown.uniforms.uFirst.value = i === 0 ? 1 : 0;
        this.pass(this.mDown, this.mips[i]);
        src = this.mips[i];
      }
      this.frame++;
      if (this.frame % 6 === 0) {
        this.mMeter.uniforms.tSrc.value = this.mips[this.mips.length - 1].texture;
        this.pass(this.mMeter, this.rtMeter);
        r.readRenderTargetPixels(this.rtMeter, 0, 0, 1, 1, this.meterBuf);
        const v = (this.meterBuf[0] * 256 + this.meterBuf[1]) / 65535;
        const v2 = (this.meterBuf[2] * 256 + this.meterBuf[3]) / 65535;
        this.avgLum = Math.max(Math.pow(2, v * 28 - 14), 0.4 * Math.pow(2, v2 * 28 - 14));
      }
      r.autoClear = false;
      for (let i = this.mips.length - 1; i > 0; i--) {
        this.mUp.uniforms.tSrc.value = this.mips[i].texture;
        this.mUp.uniforms.uTexel.value.set(1 / this.mips[i].width, 1 / this.mips[i].height);
        this.pass(this.mUp, this.mips[i - 1]);
      }
      r.autoClear = true;

      // camcorder auto-gain: quick to clamp down on a bright frame, slow to open up
      const target = J.clamp((0.2 / Math.max(this.avgLum, 1e-3)) * (o.exposureBias || 1), 0.012, o.exposureMax || 2.6);
      const rate = target < this.exposure ? 3.2 : 0.9;
      this.exposure = this.exposure * Math.exp(Math.log(target / this.exposure) * (1 - Math.exp(-rate * o.dt)));

      const t = this.mTape.uniforms;
      t.tSrc.value = this.rtComp.texture;
      t.tBloom.value = this.mips[0].texture;
      t.uRes.value.set(this.w, this.h);
      t.uTime.value = o.time;
      t.uExposure.value = this.exposure;
      t.uGlitch.value = o.glitch || 0;
      t.uFF.value = o.ff || 0;
      t.uVhs.value = o.vhs === undefined ? 1 : o.vhs;
      t.uFade.value = o.fade === undefined ? 1 : o.fade;
      t.uEye.value = o.eye || 0;
      t.uSnow.value = o.snow || 0;
      t.uBloom.value = 0.085;
      this.pass(this.mTape, null);
    }
  }

  J.Post = Post;
})();
