/* The Keys. Gold keys adrift in Jupiter's ring: one shape, drawn many times,
   plus one close enough to count its teeth. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;

  function merge(parts) {
    const list = parts.map(([g, m]) => { const q = g.index ? g.toNonIndexed() : g; q.applyMatrix4(m); return q; });
    let n = 0;
    for (const q of list) n += q.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    let o = 0;
    for (const q of list) { pos.set(q.attributes.position.array, o); nor.set(q.attributes.normal.array, o); o += q.attributes.position.array.length; q.dispose(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.computeBoundingSphere();
    return g;
  }

  /* One unit long, lying along +y: the bow at the origin end, the bit at the far end. */
  J.keyGeometry = function (fine) {
    const M = (x, y, z, rx, ry, rz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(1, 1, 1));
    const rs = fine ? 14 : 6;
    return merge([
      [new THREE.TorusGeometry(0.15, 0.036, fine ? 10 : 5, fine ? 30 : 12), M(0, 0.15, 0)],
      [new THREE.CylinderGeometry(0.03, 0.03, 0.68, rs), M(0, 0.62, 0)],
      [new THREE.CylinderGeometry(0.048, 0.048, 0.045, rs), M(0, 0.33, 0)],
      [new THREE.CylinderGeometry(0.04, 0.04, 0.03, rs), M(0, 0.4, 0)],
      [new THREE.BoxGeometry(0.16, 0.07, 0.034), M(0.1, 0.9, 0)],
      [new THREE.BoxGeometry(0.11, 0.06, 0.034), M(0.075, 0.795, 0)],
      [new THREE.BoxGeometry(0.035, 0.045, 0.034), M(0.165, 0.845, 0)],
      [new THREE.SphereGeometry(0.036, 8, 6), M(0, 0.965, 0)],
    ]);
  };

  /* o: { count } */
  J.buildKeys = function (o) {
    const N = (o && o.count) || 220;
    const mat = new THREE.MeshStandardMaterial({ color: 0xe9b030, metalness: 0.72, roughness: 0.34, emissive: 0x7a4c06, emissiveIntensity: 0.55 });
    const group = new THREE.Group();
    const field = new THREE.InstancedMesh(J.keyGeometry(false), mat, N);
    field.frustumCulled = false; field.castShadow = false; field.receiveShadow = false;
    group.add(field);
    const heroMat = new THREE.MeshStandardMaterial({ color: 0xf0b838, metalness: 0.82, roughness: 0.3, emissive: 0x7a4c06, emissiveIntensity: 0.8 });
    const hero = new THREE.Mesh(J.keyGeometry(true), heroMat);
    hero.castShadow = false; hero.visible = false;
    group.add(hero);
    group.visible = false;

    const rnd = J.rng ? J.rng(2011) : Math.random;
    const items = [];
    for (let i = 0; i < N; i++) {
      const ax = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
      items.push({ home: new THREE.Vector3(), pos: new THREE.Vector3(), ax, rate: (0.15 + 0.5 * rnd()) * (rnd() < 0.5 ? -1 : 1), ph: rnd() * 6.283, len: 1, h: rnd(), off: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(1.6 + 5 * rnd()), q0: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), rnd() * 6.283) });
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), sc = new THREE.Vector3(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

    const api = {
      group, field, hero, items, mat, heroMat, pull: 0, target: new THREE.Vector3(),
      /* place(i, rnd) fills item.home and item.len */
      scatter(place) { for (let i = 0; i < N; i++) { place(items[i], i, rnd); items[i].pos.copy(items[i].home); } },
      /* t: seconds. pull 0..1 draws every key toward the target, teeth first. */
      update(t) {
        const p = api.pull;
        for (let i = 0; i < N; i++) {
          const it = items[i];
          q.setFromAxisAngle(it.ax, it.ph + it.rate * t).multiply(it.q0);
          if (p > 0) {
            // the near ones come first and the whole cloud tightens as it comes
            const k = J.sat((p - it.h * 0.35) / 0.65), e = k * k * (3 - 2 * k);
            // each has its own place in the swarm, and keeps some of its tumble so it still reads as a key
            v.copy(api.target).add(it.off);
            it.pos.lerpVectors(it.home, v, e * 0.95);
            v.sub(it.pos).normalize();
            q2.setFromUnitVectors(Y, v);
            q.slerp(q2, J.sat(p * 3) * 0.6);
          } else it.pos.copy(it.home);
          sc.setScalar(it.len);
          m4.compose(it.pos, q, sc);
          field.setMatrixAt(i, m4);
        }
        field.instanceMatrix.needsUpdate = true;
      },
      setGlow(k) { mat.emissiveIntensity = k; },
    };
    return api;
  };
})();
