import * as THREE from "three";
import "./bouquet.css";

const canvas = document.getElementById("bouquet-canvas");
const resetButton = document.getElementById("bouquet-reset");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const renderer = new THREE.WebGLRenderer({
  canvas,
  alpha: true,
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(37, 1, 0.1, 60);
const bouquet = new THREE.Group();
scene.add(bouquet);

scene.add(new THREE.HemisphereLight(0xfff7f4, 0x87636a, 2.05));

const keyLight = new THREE.DirectionalLight(0xfff1e9, 2.5);
keyLight.position.set(-3.5, 6.5, 6);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xffdce7, 1.25);
fillLight.position.set(4.5, 3.5, 2.5);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xfff4e9, 1.8);
rimLight.position.set(1.5, 4.5, -4);
scene.add(rimLight);

const petalMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.64,
  metalness: 0,
  side: THREE.DoubleSide,
});

const leafMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.72,
  metalness: 0,
  side: THREE.DoubleSide,
});

const stemMaterial = new THREE.MeshStandardMaterial({
  color: "#496b4b",
  roughness: 0.82,
});

const calyxMaterial = new THREE.MeshStandardMaterial({
  color: "#52724f",
  roughness: 0.78,
});

const paperMaterial = new THREE.MeshStandardMaterial({
  color: "#eab9c6",
  roughness: 0.88,
  side: THREE.DoubleSide,
});

const paperLightMaterial = new THREE.MeshStandardMaterial({
  color: "#f5d5dc",
  roughness: 0.9,
  side: THREE.DoubleSide,
});

const paperShadeMaterial = new THREE.MeshStandardMaterial({
  color: "#dca5b5",
  roughness: 0.9,
  side: THREE.DoubleSide,
});

const ribbonMaterial = new THREE.MeshStandardMaterial({
  color: "#f7dfe3",
  roughness: 0.38,
  metalness: 0.04,
});

const flowerPickMeshes = [];
const flowers = [];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOutCubic = (v) => 1 - Math.pow(1 - clamp(v, 0, 1), 3);

function makePetalGeometry(length, width, baseRadius, baseHex, tipHex, isLeaf = false) {
  const rows = 16;
  const cols = 10;
  const positions = [];
  const colors = [];
  const indices = [];
  const base = new THREE.Color(baseHex);
  const tip = new THREE.Color(tipHex);

  for (let row = 0; row <= rows; row += 1) {
    const v = row / rows;
    const profile = isLeaf
      ? Math.pow(Math.sin(Math.PI * v), 0.92)
      : 0.14 + 0.86 * Math.pow(Math.sin((Math.PI * Math.pow(v, 0.78)) / 2), 0.82);

    for (let col = 0; col <= cols; col += 1) {
      const side = (col / cols) * 2 - 1;
      const x = baseRadius + length * v;
      const y = side * width * 0.5 * profile;
      const z = isLeaf
        ? 0.018 + 0.045 * Math.sin(v * Math.PI) * (1 - side * side)
        : 0.012 + 0.052 * Math.sin(v * Math.PI) + 0.035 * side * side + 0.018 * v * v;

      positions.push(x, y, z);

      const blend = isLeaf
        ? clamp(0.16 + v * 0.62 + (1 - Math.abs(side)) * 0.12, 0, 1)
        : clamp(0.18 + v * 0.64 + (1 - Math.abs(side)) * 0.18, 0, 1);
      const color = base.clone().lerp(tip, blend);
      colors.push(color.r, color.g, color.b);
    }
  }

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const a = row * (cols + 1) + col;
      const b = a + cols + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addPetalLayer(flower, spec) {
  const geometry = makePetalGeometry(
    spec.length,
    spec.width,
    spec.base,
    spec.baseColor,
    spec.tipColor,
  );

  for (let i = 0; i < spec.count; i += 1) {
    const angle = (i / spec.count) * Math.PI * 2 + spec.offset;
    const petal = new THREE.Mesh(geometry, petalMaterial);
    petal.rotation.z = angle;
    petal.rotation.x = spec.curl * Math.sin(angle * 2.0 + 0.4);
    petal.rotation.y = spec.tilt + 0.035 * Math.cos(angle * 3.0);
    petal.position.z = spec.depth + 0.008 * Math.sin(angle * 4.0);
    petal.renderOrder = spec.renderOrder;
    petal.userData.flowerRoot = flower;
    flower.add(petal);
    flowerPickMeshes.push(petal);
  }
}

function createRose(spec, index) {
  const flower = new THREE.Group();
  flower.position.set(spec.x, spec.y, spec.z);
  flower.rotation.set(spec.tiltX, spec.tiltY, spec.tiltZ);
  flower.userData.baseScale = spec.size;
  flower.userData.delay = 0.16 + (index % 4) * 0.12;
  flower.userData.pulseStart = -10;
  flower.userData.index = index;

  const base = spec.color;
  const outer = new THREE.Color(base).multiplyScalar(0.82);
  const middle = new THREE.Color(base).multiplyScalar(0.91);
  const inner = new THREE.Color(base).lerp(new THREE.Color("#ffe0e5"), 0.22);
  const light = new THREE.Color(base).lerp(new THREE.Color("#fff0ef"), 0.58);
  const pale = new THREE.Color(base).lerp(new THREE.Color("#fff4f1"), 0.72);

  const calyx = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 8), calyxMaterial);
  calyx.scale.set(1.0, 0.82, 0.52);
  calyx.position.z = -0.065;
  flower.add(calyx);

  addPetalLayer(flower, {
    count: 10, length: 0.48, width: 0.31, base: 0.035,
    baseColor: outer, tipColor: light, depth: -0.025,
    offset: 0.13 + index * 0.11, curl: 0.13, tilt: -0.08, renderOrder: 1,
  });
  addPetalLayer(flower, {
    count: 9, length: 0.39, width: 0.285, base: 0.0,
    baseColor: middle, tipColor: pale, depth: 0.025,
    offset: 0.44 + index * 0.09, curl: 0.16, tilt: -0.13, renderOrder: 2,
  });
  addPetalLayer(flower, {
    count: 8, length: 0.30, width: 0.235, base: -0.035,
    baseColor: middle, tipColor: light, depth: 0.078,
    offset: 0.19 + index * 0.13, curl: 0.18, tilt: -0.2, renderOrder: 3,
  });
  addPetalLayer(flower, {
    count: 6, length: 0.205, width: 0.17, base: -0.065,
    baseColor: outer, tipColor: inner, depth: 0.132,
    offset: 0.68 + index * 0.08, curl: 0.2, tilt: -0.27, renderOrder: 4,
  });

  const center = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 14, 10),
    new THREE.MeshStandardMaterial({ color: base, roughness: 0.56 }),
  );
  center.scale.set(1, 0.9, 0.56);
  center.position.z = 0.17;
  flower.add(center);

  flowers.push(flower);
  bouquet.add(flower);
  return flower;
}

function makeLeaf(length, width, baseHex, tipHex) {
  return makePetalGeometry(length, width, 0, baseHex, tipHex, true);
}

const leafGeometries = [
  makeLeaf(0.56, 0.19, "#315b3e", "#83a875"),
  makeLeaf(0.48, 0.17, "#365f40", "#91b17e"),
];
const veinMaterial = new THREE.MeshStandardMaterial({
  color: "#a5bd8b",
  roughness: 0.8,
});

function addStemAndLeaves(spec, index) {
  const start = new THREE.Vector3(spec.x * 0.18, 0.48, -0.24 + spec.z * 0.12);
  const end = new THREE.Vector3(spec.x * 0.98, spec.y - 0.16, spec.z - 0.11);
  const curve = new THREE.CatmullRomCurve3([
    start,
    new THREE.Vector3(start.x * 0.55 + end.x * 0.45, 1.35, -0.25),
    new THREE.Vector3(end.x * 0.7, 2.05, end.z - 0.08),
    end,
  ]);
  const stem = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 32, 0.022, 7, false),
    stemMaterial,
  );
  bouquet.add(stem);

  const leafCount = index % 3 === 0 ? 2 : 1;
  for (let j = 0; j < leafCount; j += 1) {
    const t = leafCount === 1 ? 0.66 : 0.49 + j * 0.22;
    const point = curve.getPoint(t);
    const direction = (index + j) % 2 === 0 ? 1 : -1;
    const leaf = new THREE.Mesh(leafGeometries[(index + j) % leafGeometries.length], leafMaterial);
    leaf.position.copy(point);
    leaf.position.z += 0.035;
    leaf.rotation.z = direction * (0.55 + 0.18 * ((index + j) % 3));
    leaf.rotation.x = -0.12 + 0.14 * ((index + j) % 2);
    leaf.rotation.y = direction * 0.22;
    bouquet.add(leaf);

    const veinCurve = new THREE.CatmullRomCurve3([
      point.clone().add(new THREE.Vector3(0, 0, 0.018)),
      point.clone().add(new THREE.Vector3(direction * 0.19, direction * 0.07, 0.04)),
      point.clone().add(new THREE.Vector3(direction * 0.39, direction * 0.015, 0.025)),
    ]);
    bouquet.add(new THREE.Mesh(
      new THREE.TubeGeometry(veinCurve, 12, 0.0045, 4, false),
      veinMaterial,
    ));
  }
}

function addPaperAndRibbon() {
  const wrapper = new THREE.Mesh(
    new THREE.CylinderGeometry(1.39, 0.43, 2.36, 72, 1, true),
    paperMaterial,
  );
  wrapper.position.set(0, 1.43, -0.045);
  bouquet.add(wrapper);

  const frontFold = new THREE.Mesh(
    new THREE.CylinderGeometry(1.425, 0.46, 2.37, 36, 1, true, Math.PI * 0.12, Math.PI * 0.78),
    paperLightMaterial,
  );
  frontFold.position.set(0, 1.445, 0.0);
  bouquet.add(frontFold);

  const sideFold = new THREE.Mesh(
    new THREE.CylinderGeometry(1.415, 0.455, 2.35, 22, 1, true, Math.PI * 1.05, Math.PI * 0.38),
    paperShadeMaterial,
  );
  sideFold.position.set(0, 1.43, 0.012);
  bouquet.add(sideFold);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.39, 0.012, 7, 72),
    paperLightMaterial,
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 2.61;
  bouquet.add(rim);

  const bandY = 1.13;
  const bandRadius = 0.43 + (1.39 - 0.43) * ((bandY - 0.25) / 2.36);
  const bandPoints = [];
  for (let i = 0; i <= 80; i += 1) {
    const a = (i / 80) * Math.PI * 2;
    bandPoints.push(new THREE.Vector3(
      Math.cos(a) * bandRadius,
      bandY + 0.018 * Math.sin(a * 2),
      Math.sin(a) * bandRadius,
    ));
  }
  const bandCurve = new THREE.CatmullRomCurve3(bandPoints);
  bouquet.add(new THREE.Mesh(
    new THREE.TubeGeometry(bandCurve, 100, 0.043, 8, true),
    ribbonMaterial,
  ));

  const bowCenter = new THREE.Vector3(0, bandY + 0.01, bandRadius + 0.035);
  const makeBowTube = (points, radius = 0.038) => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(
      bowCenter.x + p[0],
      bowCenter.y + p[1],
      bowCenter.z + p[2],
    )));
    bouquet.add(new THREE.Mesh(
      new THREE.TubeGeometry(curve, 32, radius, 8, false),
      ribbonMaterial,
    ));
  };

  makeBowTube([
    [-0.035, 0.015, 0], [-0.2, 0.16, 0.025], [-0.43, 0.13, 0.015],
    [-0.48, 0.005, 0.025], [-0.31, -0.075, 0.035], [-0.12, -0.035, 0.025],
    [-0.035, 0.015, 0],
  ], 0.043);
  makeBowTube([
    [0.035, 0.015, 0], [0.2, 0.16, 0.025], [0.43, 0.13, 0.015],
    [0.48, 0.005, 0.025], [0.31, -0.075, 0.035], [0.12, -0.035, 0.025],
    [0.035, 0.015, 0],
  ], 0.043);
  makeBowTube([
    [-0.035, 0, 0.01], [-0.13, -0.18, 0.035], [-0.21, -0.39, 0.055],
    [-0.38, -0.55, 0.04],
  ], 0.045);
  makeBowTube([
    [0.035, 0, 0.01], [0.15, -0.17, 0.035], [0.23, -0.37, 0.055],
    [0.39, -0.53, 0.04],
  ], 0.045);

  const knot = new THREE.Mesh(
    new THREE.SphereGeometry(0.105, 16, 12),
    ribbonMaterial,
  );
  knot.scale.set(1.1, 0.72, 0.6);
  knot.position.copy(bowCenter);
  bouquet.add(knot);
}

const flowerSpecs = [
  { x: -0.72, y: 3.52, z: -0.12, size: 0.86, color: "#e990a9", tiltX: -0.13, tiltY: -0.16, tiltZ: -0.08 },
  { x: 0.00, y: 3.72, z: -0.08, size: 1.02, color: "#f0a6b8", tiltX: -0.11, tiltY: 0.02, tiltZ: 0.02 },
  { x: 0.72, y: 3.52, z: -0.12, size: 0.88, color: "#df819d", tiltX: -0.14, tiltY: 0.16, tiltZ: 0.08 },
  { x: -1.05, y: 3.08, z: 0.02, size: 0.78, color: "#f2b3c0", tiltX: -0.08, tiltY: -0.2, tiltZ: -0.12 },
  { x: -0.38, y: 3.18, z: 0.38, size: 0.92, color: "#e78da5", tiltX: -0.16, tiltY: -0.06, tiltZ: -0.04 },
  { x: 0.40, y: 3.18, z: 0.40, size: 0.92, color: "#f4b5c2", tiltX: -0.15, tiltY: 0.08, tiltZ: 0.04 },
  { x: 1.05, y: 3.08, z: 0.02, size: 0.78, color: "#e88aa3", tiltX: -0.08, tiltY: 0.2, tiltZ: 0.12 },
  { x: -0.72, y: 2.93, z: 0.72, size: 0.78, color: "#e994ab", tiltX: -0.18, tiltY: -0.16, tiltZ: -0.08 },
  { x: 0.00, y: 2.96, z: 0.88, size: 0.88, color: "#f2aabd", tiltX: -0.2, tiltY: 0.02, tiltZ: 0.01 },
  { x: 0.72, y: 2.93, z: 0.72, size: 0.78, color: "#e38aa2", tiltX: -0.18, tiltY: 0.16, tiltZ: 0.08 },
  { x: 0.00, y: 3.38, z: -0.48, size: 0.78, color: "#f0b4c0", tiltX: -0.1, tiltY: 0.0, tiltZ: 0.02 },
];

flowerSpecs.forEach(addStemAndLeaves);
addPaperAndRibbon();
flowerSpecs.forEach((spec, index) => createRose(spec, index));

const clock = new THREE.Clock();
const pointer = new THREE.Vector2(0, 0);
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let dragActive = false;
let dragMoved = false;
let pointerStart = { x: 0, y: 0 };
let rotationY = 0;
let rotationX = 0;
let targetPointerX = 0;
let targetPointerY = 0;

function resize() {
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  const aspect = width / height;
  camera.aspect = aspect;

  if (aspect < 0.58) {
    camera.fov = 40;
    camera.position.set(0, 2.42, 9.15);
  } else if (aspect < 0.95) {
    camera.fov = 37;
    camera.position.set(0, 2.38, 8.1);
  } else {
    camera.fov = 35;
    camera.position.set(0, 2.34, 7.25);
  }

  camera.lookAt(0, 2.18, 0);
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

const resizeObserver = new ResizeObserver(resize);
resizeObserver.observe(canvas);
resize();

canvas.addEventListener("pointerdown", (event) => {
  dragActive = true;
  dragMoved = false;
  pointerStart = { x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener("pointermove", (event) => {
  const rect = canvas.getBoundingClientRect();
  targetPointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
  targetPointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;

  if (!dragActive) return;
  const dx = event.clientX - pointerStart.x;
  const dy = event.clientY - pointerStart.y;
  if (Math.abs(dx) + Math.abs(dy) > 5) dragMoved = true;
  rotationY += dx * 0.006;
  rotationX = clamp(rotationX + dy * 0.0026, -0.2, 0.2);
  pointerStart = { x: event.clientX, y: event.clientY };
});

function pickFlower(event) {
  if (dragMoved) return;
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(flowerPickMeshes, false);
  if (!hits.length) return;
  const flower = hits[0].object.userData.flowerRoot;
  if (flower) flower.userData.pulseStart = clock.elapsedTime;
}

canvas.addEventListener("pointerup", (event) => {
  if (dragActive) pickFlower(event);
  dragActive = false;
});
canvas.addEventListener("pointercancel", () => { dragActive = false; });

resetButton.addEventListener("click", () => {
  rotationY = 0;
  rotationX = 0;
  targetPointerX = 0;
  targetPointerY = 0;
});

function animate() {
  requestAnimationFrame(animate);
  const elapsed = clock.getElapsedTime();
  const idleY = reducedMotion ? 0 : Math.sin(elapsed * 0.22) * 0.045;
  const idleZ = reducedMotion ? 0 : Math.sin(elapsed * 0.48) * 0.007;

  bouquet.rotation.y += (rotationY + idleY + targetPointerX * 0.035 - bouquet.rotation.y) * 0.035;
  bouquet.rotation.x += (rotationX - targetPointerY * 0.018 - bouquet.rotation.x) * 0.035;
  bouquet.rotation.z += (idleZ - bouquet.rotation.z) * 0.035;

  for (const flower of flowers) {
    const reveal = reducedMotion ? 1 : easeOutCubic((elapsed - flower.userData.delay) / 1.05);
    const pulseAge = elapsed - flower.userData.pulseStart;
    const pulse = pulseAge >= 0 && pulseAge < 0.72
      ? 1 + 0.075 * Math.sin((pulseAge / 0.72) * Math.PI)
      : 1;
    flower.scale.setScalar(flower.userData.baseScale * (0.001 + reveal * 0.999) * pulse);
  }

  renderer.render(scene, camera);
}

animate();
