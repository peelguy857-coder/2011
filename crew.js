/* The crew of Odyssey 9 as the meme casts it: four streamers, by name only. The
   figures are plain suited astronauts with closed visors and no likeness. Also the
   van that brings them to the pad. */
(function () {
  const J = window.J11;
  const THREE = window.THREE;

  J.CREW = [
    { id: 'cdr', code: 'CDR', role: 'Commander', name: 'CaseOh', short: 'CaseOh', pick: 'CaseOh', tag: 'CASEOH', stripe: 0xb3261c, bio: 'In the meme, the only one who makes it home.' },
    { id: 'plt', code: 'PLT', role: 'Pilot', name: 'IShowSpeed', short: 'Speed', pick: 'Speed', tag: 'SPEED', stripe: 0x2a62c9, bio: 'Flew every Odyssey profile in the simulator, twice, flat out.' },
    { id: 'fe', code: 'FE', role: 'Flight engineer', name: 'KreekCraft', short: 'Kreek', pick: 'KreekCraft', tag: 'KREEK', stripe: 0xd9a514, bio: 'Built half the ship. Knows which breaker is lying.' },
    { id: 'ms', code: 'MS', role: 'Mission specialist', name: 'Joe Bartolozzi', short: 'Joe', pick: 'Joe Bart', tag: 'JOE BART', stripe: 0x2f9c5c, bio: 'Runs the cameras and the Jupiter instruments.' },
  ];
  J.crewById = (id) => J.CREW.find((c) => c.id === id) || J.CREW[1];

  let shared = null;
  function mats() {
    if (shared) return shared;
    shared = {
      suit: new THREE.MeshStandardMaterial({ color: 0xd4621e, roughness: 0.82, metalness: 0 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.6, metalness: 0.2 }),
      white: new THREE.MeshStandardMaterial({ color: 0xe6e4dc, roughness: 0.42, metalness: 0.05 }),
      visor: new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.1, metalness: 0.9 }),
      geo: {
        torso: new THREE.BoxGeometry(0.44, 0.58, 0.27), band: new THREE.BoxGeometry(0.46, 0.1, 0.29), hips: new THREE.BoxGeometry(0.4, 0.2, 0.25),
        pack: new THREE.BoxGeometry(0.3, 0.38, 0.12), head: new THREE.SphereGeometry(0.165, 16, 12), visor: new THREE.SphereGeometry(0.128, 14, 10),
        leg: new THREE.CylinderGeometry(0.09, 0.078, 0.84, 8), arm: new THREE.CylinderGeometry(0.07, 0.06, 0.6, 8), boot: new THREE.BoxGeometry(0.13, 0.1, 0.28), glove: new THREE.SphereGeometry(0.065, 8, 6),
      },
    };
    return shared;
  }

  /* A figure 1.8 m tall standing at its origin, facing +z. */
  J.buildFigure = function (def) {
    const M = mats(), G = M.geo;
    const g = new THREE.Group();
    const stripe = new THREE.MeshStandardMaterial({ color: def.stripe, roughness: 0.7 });
    const add = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; (parent || g).add(m); return m; };
    add(G.torso, M.suit, 0, 1.17, 0);
    add(G.band, stripe, 0, 1.37, 0);
    add(G.hips, M.suit, 0, 0.86, 0);
    add(G.pack, M.white, 0, 1.2, -0.19);
    add(G.head, M.white, 0, 1.635, 0);
    add(G.visor, M.visor, 0, 1.64, 0.062);
    const limb = (x, y, geo, len, end, endMat, ez) => {
      const p = new THREE.Group(); p.position.set(x, y, 0);
      add(geo, M.suit, 0, -len / 2, 0, p);
      add(end, endMat, 0, -len - 0.02, ez, p);
      g.add(p);
      return p;
    };
    const legL = limb(-0.12, 0.84, G.leg, 0.84, G.boot, M.dark, 0.05), legR = limb(0.12, 0.84, G.leg, 0.84, G.boot, M.dark, 0.05);
    const armL = limb(-0.285, 1.4, G.arm, 0.6, G.glove, M.dark, 0), armR = limb(0.285, 1.4, G.arm, 0.6, G.glove, M.dark, 0);
    const fig = { g, def, phase: Math.random() * 6 };
    fig.walk = function (dist, moving) {
      fig.phase += dist * 3.4;
      const a = moving ? 1 : 0, s = Math.sin(fig.phase);
      legL.rotation.x = s * 0.55 * a; legR.rotation.x = -s * 0.55 * a;
      armL.rotation.x = -s * 0.4 * a; armR.rotation.x = s * 0.4 * a;
      armL.rotation.z = -0.06; armR.rotation.z = 0.06;
      g.position.y += 0; // height is set by the caller
    };
    fig.sit = function () {
      legL.rotation.x = legR.rotation.x = -1.32;
      armL.rotation.x = armR.rotation.x = -0.85;
      armL.rotation.z = -0.1; armR.rotation.z = 0.1;
    };
    /* Place the figure in a couch: hip point p, facing fwd, head toward up (all in the parent's space). */
    fig.seat = function (parent, p, fwd, up) {
      const x = new THREE.Vector3().crossVectors(up, fwd).normalize();
      const m = new THREE.Matrix4().makeBasis(x, up.clone().normalize(), fwd.clone().normalize());
      parent.add(g);
      g.quaternion.setFromRotationMatrix(m);
      g.position.copy(p).addScaledVector(up, -0.86);
      fig.sit();
      g.visible = true;
    };
    return fig;
  };

  J.buildVan = function () {
    const g = new THREE.Group();
    const M = mats();
    const body = new THREE.MeshStandardMaterial({ color: 0xe9e8e3, roughness: 0.45, metalness: 0.1 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x1e3a5c, roughness: 0.5 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x0d1116, roughness: 0.1, metalness: 0.8 });
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    add(new THREE.BoxGeometry(2.2, 1.75, 5.7), body, 0, 1.4, 0);
    add(new THREE.BoxGeometry(2.24, 0.22, 5.74), blue, 0, 0.95, 0);
    add(new THREE.BoxGeometry(2.24, 0.55, 3.2), glass, 0, 1.78, -0.6);
    add(new THREE.BoxGeometry(2.0, 0.6, 0.1), glass, 0, 1.75, 2.83);
    add(new THREE.BoxGeometry(0.5, 0.14, 0.2), new THREE.MeshBasicMaterial({ color: 0xffa726 }), 0, 2.35, 1.6);
    const wheel = new THREE.CylinderGeometry(0.43, 0.43, 0.3, 14);
    for (const sx of [-1, 1]) for (const z of [-1.9, 1.9]) { const w = add(wheel, M.dark, sx * 1.02, 0.43, z); w.rotation.z = Math.PI / 2; }
    const c = document.createElement('canvas'); c.width = 512; c.height = 64;
    const k = c.getContext('2d');
    k.fillStyle = '#e9e8e3'; k.fillRect(0, 0, 512, 64);
    k.fillStyle = '#1e3a5c'; k.font = '700 34px "Arial Narrow", Arial, sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle';
    k.fillText('OSA · CREW TRANSPORT 9', 256, 34);
    const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    const lab = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });
    for (const sx of [-1, 1]) { const p = add(new THREE.PlaneGeometry(3.4, 0.42), lab, sx * 1.125, 1.3, 0.2); p.rotation.y = (sx * Math.PI) / 2; p.castShadow = false; }
    return g;
  };
})();
