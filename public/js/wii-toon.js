(function (global) {
  function createThreeStepGradient() {
    const data = new Uint8Array([90, 175, 255]);
    const tex = new THREE.DataTexture(data, 3, 1, THREE.LuminanceFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  const sharedGradient = createThreeStepGradient();
  const matOutline = new THREE.MeshBasicMaterial({ color: 0x1e293b, side: THREE.BackSide });
  const matShadow = new THREE.MeshBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.24 });
  const geoShadow = new THREE.CircleGeometry(0.55, 24);

  function toonMat(hex) {
    return new THREE.MeshToonMaterial({ color: hex, gradientMap: sharedGradient });
  }

  function addWithOutline(parent, geometry, material, outlineScale) {
    const mesh = new THREE.Mesh(geometry, material);
    const outline = new THREE.Mesh(geometry, matOutline);
    outline.scale.setScalar(outlineScale || 1.07);
    mesh.add(outline);
    parent.add(mesh);
    return mesh;
  }

  function createBlobShadow(scale) {
    const m = new THREE.Mesh(geoShadow, matShadow);
    m.rotation.x = -Math.PI * 0.5;
    m.position.y = 0.03;
    m.scale.set(scale, scale, 1);
    return m;
  }

  function createSetup(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 1.5));
    renderer.setSize(global.innerWidth, global.innerHeight);
    renderer.shadowMap.enabled = false;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87CEEB);
    scene.fog = new THREE.Fog(0x87CEEB, 24, 64);

    const camera = new THREE.PerspectiveCamera(50, global.innerWidth / global.innerHeight, 0.1, 80);
    scene.add(new THREE.HemisphereLight(0xFFFFFF, 0x58C952, 0.85));
    const dir = new THREE.DirectionalLight(0xFFFDF5, 0.9);
    dir.position.set(8, 15, 10);
    scene.add(dir);

    global.addEventListener('resize', function () {
      camera.aspect = global.innerWidth / global.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(global.innerWidth, global.innerHeight);
    });

    return { renderer: renderer, scene: scene, camera: camera };
  }

  function createMii(shirtHex, withRacket) {
    const mii = new THREE.Group();
    const matSkin = toonMat(0xF7D3B0);
    const matShirt = toonMat(shirtHex);
    const matBlack = toonMat(0x1E293B);
    const matRacket = toonMat(0x2CA8E8);
    const matSteel = toonMat(0xEEF3F8);

    const torsoGeo = new THREE.CapsuleGeometry(0.45, 0.55, 8, 24);
    const torso = addWithOutline(mii, torsoGeo, matShirt, 1.06);
    torso.position.y = 1.05;

    const headGeo = new THREE.SphereGeometry(0.5, 28, 20);
    const head = addWithOutline(mii, headGeo, matSkin, 1.06);
    head.position.y = 2.15;

    const eyeGeo = new THREE.SphereGeometry(0.055, 16, 12);
    const eyeL = new THREE.Mesh(eyeGeo, matBlack);
    eyeL.position.set(-0.16, 2.2, 0.46);
    mii.add(eyeL);
    const eyeR = new THREE.Mesh(eyeGeo, matBlack);
    eyeR.position.set(0.16, 2.2, 0.46);
    mii.add(eyeR);

    const handGeo = new THREE.SphereGeometry(0.16, 18, 14);
    const handL = addWithOutline(mii, handGeo, matSkin, 1.1);
    handL.position.set(-0.78, 1.1, 0.22);

    const prop = new THREE.Group();
    prop.position.set(0.8, 1.12, 0.25);
    addWithOutline(prop, handGeo, matSkin, 1.1);

    if (withRacket) {
      const handle = addWithOutline(prop, new THREE.CylinderGeometry(0.05, 0.05, 0.55, 24), matBlack, 1.12);
      handle.position.y = 0.3;
      const rim = addWithOutline(prop, new THREE.TorusGeometry(0.36, 0.055, 12, 24), matRacket, 1.08);
      rim.position.y = 0.85;
    } else {
      const blade = addWithOutline(prop, new THREE.CylinderGeometry(0.035, 0.05, 1.25, 24), matSteel, 1.1);
      blade.position.y = 0.72;
    }

    mii.add(prop);
    mii.add(createBlobShadow(1.3));
    mii.userData.prop = prop;
    return mii;
  }

  function createTree(x, z, scale) {
    const g = new THREE.Group();
    const matTrunk = toonMat(0x8A5A36);
    const matLeaf = toonMat(0x3BB24A);
    const trunk = addWithOutline(g, new THREE.CylinderGeometry(0.24, 0.34, 2.2, 24), matTrunk, 1.06);
    trunk.position.y = 1.1;
    const c1 = addWithOutline(g, new THREE.SphereGeometry(1.18, 24, 18), matLeaf, 1.05);
    c1.position.y = 2.6;
    const c2 = addWithOutline(g, new THREE.SphereGeometry(0.88, 24, 16), matLeaf, 1.05);
    c2.position.set(0.45, 3.25, -0.2);
    g.add(createBlobShadow(2.2));
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    return g;
  }

  global.WiiToon = {
    toonMat: toonMat,
    addWithOutline: addWithOutline,
    createBlobShadow: createBlobShadow,
    createSetup: createSetup,
    createMii: createMii,
    createTree: createTree,
    matOutline: matOutline
  };
})(window);
