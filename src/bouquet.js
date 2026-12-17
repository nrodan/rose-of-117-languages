import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

import { createLanguageTextAtlas } from "./rose/graphics/textAtlas";
import { buildRoseGeometryBuffers } from "./rose/graphics/roseGeometry";
import { createRoseMaterial } from "./rose/graphics/roseShaders";
import { evaluateTimeline } from "./rose/graphics/timeline";
import "./bouquet.css";

const canvas = document.getElementById("bouquet-gl");
const loading = document.getElementById("bouquet-loading");
const quote = document.getElementById("bouquet-quote");
const replayButton = document.getElementById("bouquet-replay");

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smooth = (a, b, value) => {
  const t = clamp((value - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const INTRO_ROSE_SECONDS = 9.2;
const INTRO_STAGGER = 0.38;
const INTRO_END = INTRO_ROSE_SECONDS + INTRO_STAGGER * 4;

async function init() {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.setClearColor("#08060b", 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#08060b");

  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 90);
  camera.position.set(0, 0.25, 12.8);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.24, 0.42, 0.62);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const bouquet = new THREE.Group();
  bouquet.scale.setScalar(0.94);
  scene.add(bouquet);

  const atlas = await createLanguageTextAtlas(renderer);
  const roseData = buildRoseGeometryBuffers(atlas.entries);

  const plane = new THREE.PlaneGeometry(1, 1);
  const makeInstancedGeometry = (buffer) => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute("position", plane.getAttribute("position"));
    geometry.setAttribute("uv", plane.getAttribute("uv"));
    geometry.instanceCount = buffer.count;

    const set = (name, array, itemSize) => {
      geometry.setAttribute(name, new THREE.InstancedBufferAttribute(array, itemSize));
    };

    set("aUvRect", buffer.uvRect, 4);
    set("aScatterPosScale", buffer.scatterPosScale, 4);
    set("aBudPosAspect", buffer.budPosAspect, 4);
    set("aBudRot", buffer.budRot, 4);
    set("aBloomPosLayer", buffer.bloomPosLayer, 4);
    set("aBloomRot", buffer.bloomRot, 4);
    set("aColorPart", buffer.colorPart, 4);
    set("aBudColorSeed", buffer.budColorSeed, 4);
    set("aTiming", buffer.timing, 2);
    return geometry;
  };

  const baseGeometry = makeInstancedGeometry(roseData.base);
  const petalGeometry = makeInstancedGeometry(roseData.petals);

  // Five complete copies of the original text-built rose.
  // Their stems lean inward so the bundle meets at one ribbon.
  const roseSpecs = [
    {
      x: 0.00, y: 0.62, z: -0.42, scale: 0.49,
      rx: -0.28, ry: 0.02, rz: 0.00,
      tint: "#fff0f5", delay: 0.00,
    },
    {
      x: -0.76, y: 0.46, z: -0.18, scale: 0.46,
      rx: -0.12, ry: -0.10, rz: 0.54,
      tint: "#ffe0eb", delay: INTRO_STAGGER,
    },
    {
      x: 0.76, y: 0.46, z: -0.18, scale: 0.46,
      rx: -0.12, ry: 0.10, rz: -0.54,
      tint: "#fbd0df", delay: INTRO_STAGGER * 2,
    },
    {
      x: -0.48, y: 0.10, z: 0.36, scale: 0.45,
      rx: 0.12, ry: -0.12, rz: 0.31,
      tint: "#ffd8e5", delay: INTRO_STAGGER * 3,
    },
    {
      x: 0.48, y: 0.10, z: 0.36, scale: 0.45,
      rx: 0.12, ry: 0.12, rz: -0.31,
      tint: "#f8c6d8", delay: INTRO_STAGGER * 4,
    },
  ];

  const roseMaterials = [];

  roseSpecs.forEach((spec) => {
    const rose = new THREE.Group();
    rose.position.set(spec.x, spec.y, spec.z);
    rose.rotation.set(spec.rx, spec.ry, spec.rz);
    rose.scale.setScalar(spec.scale);
    bouquet.add(rose);

    const material = createRoseMaterial(atlas.texture, spec.tint);
    roseMaterials.push({ material, delay: spec.delay });

    const baseMesh = new THREE.Mesh(baseGeometry, material);
    const petalMesh = new THREE.Mesh(petalGeometry, material);
    baseMesh.frustumCulled = false;
    petalMesh.frustumCulled = false;
    baseMesh.renderOrder = 0;
    petalMesh.renderOrder = 1;
    rose.add(baseMesh, petalMesh);
  });

  // A quiet, translucent wrap behind the text stems.
  const wrapMaterial = new THREE.MeshBasicMaterial({
    color: "#9a5474",
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wrap = new THREE.Mesh(
    new THREE.CylinderGeometry(1.12, 0.36, 2.05, 56, 1, true),
    wrapMaterial,
  );
  wrap.position.set(0, -0.72, -0.55);
  wrap.renderOrder = -2;
  bouquet.add(wrap);

  // Satin band and a small bow, gathered around the stems.
  const ribbonMaterial = new THREE.MeshBasicMaterial({ color: "#e9a0bd" });
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.026, 10, 64),
    ribbonMaterial,
  );
  band.rotation.x = Math.PI / 2;
  band.position.set(0, -1.13, 0.06);
  bouquet.add(band);

  const bowCenter = new THREE.Vector3(0, -1.12, 0.39);
  const addBowCurve = (points, radius = 0.032) => {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, y, z]) => new THREE.Vector3(
        bowCenter.x + x,
        bowCenter.y + y,
        bowCenter.z + z,
      )),
    );
    bouquet.add(new THREE.Mesh(
      new THREE.TubeGeometry(curve, 28, radius, 8, false),
      ribbonMaterial,
    ));
  };

  addBowCurve([
    [-0.025, 0.00, 0], [-0.20, 0.15, 0.02], [-0.42, 0.12, 0.025],
    [-0.46, 0.00, 0.035], [-0.28, -0.10, 0.03], [-0.08, -0.035, 0.02],
    [-0.025, 0.00, 0],
  ]);
  addBowCurve([
    [0.025, 0.00, 0], [0.20, 0.15, 0.02], [0.42, 0.12, 0.025],
    [0.46, 0.00, 0.035], [0.28, -0.10, 0.03], [0.08, -0.035, 0.02],
    [0.025, 0.00, 0],
  ]);
  addBowCurve([
    [-0.025, -0.02, 0.015], [-0.13, -0.19, 0.04], [-0.22, -0.38, 0.04],
    [-0.32, -0.52, 0.02],
  ], 0.036);
  addBowCurve([
    [0.025, -0.02, 0.015], [0.13, -0.18, 0.04], [0.22, -0.36, 0.04],
    [0.34, -0.50, 0.02],
  ], 0.036);

  const knot = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 16, 12),
    ribbonMaterial,
  );
  knot.position.copy(bowCenter);
  knot.scale.set(1.1, 0.78, 0.62);
  bouquet.add(knot);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, -0.12, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.enablePan = false;
  controls.minDistance = 7.3;
  controls.maxDistance = 17;
  controls.minPolarAngle = 0.62;
  controls.maxPolarAngle = 2.35;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.22;
  controls.enabled = false;

  const clock = new THREE.Clock();
  let startTime = performance.now();
  let previousTime = startTime;
  let introFinished = false;

  const resize = () => {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    const aspect = width / height;
    camera.aspect = aspect;

    if (aspect < 0.62) {
      camera.fov = 38;
      camera.position.set(0, 0.22, 11.2);
    } else if (aspect < 1.05) {
      camera.fov = 36;
      camera.position.set(0, 0.18, 10.1);
    } else {
      camera.fov = 34;
      camera.position.set(0, 0.15, 9.4);
    }

    camera.lookAt(controls.target);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    bloom.setSize(width, height);
  };

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  loading.classList.add("is-hidden");

  function replay() {
    startTime = performance.now();
    previousTime = startTime;
    introFinished = false;
    controls.enabled = false;
    controls.autoRotate = true;
    controls.target.set(0, -0.12, 0);
    camera.position.set(0, 0.25, 12.8);
    camera.lookAt(controls.target);
    controls.update();
    bouquet.rotation.set(0, 0, 0);
    quote.classList.remove("is-visible");
    document.body.classList.remove("bouquet-ready");
  }

  replayButton.addEventListener("click", replay);

  function animate(now) {
    requestAnimationFrame(animate);
    const elapsed = (now - startTime) / 1000;
    const dt = Math.min(0.05, Math.max(0, (now - previousTime) / 1000));
    previousTime = now;

    for (const item of roseMaterials) {
      const localTime = Math.max(0, elapsed - item.delay);
      const timelineTime = Math.min(25, (localTime / INTRO_ROSE_SECONDS) * 25);
      const snap = evaluateTimeline(timelineTime);
      const u = item.material.uniforms;
      u.uTime.value = elapsed;
      u.uGatherProgress.value = snap.gatherProgress;
      u.uStemProgress.value = snap.stemProgress;
      u.uBloomProgress.value = snap.bloomProgress;
      u.uMacroDim.value = 0;
    }

    if (!introFinished) {
      const progress = smooth(0, INTRO_END, elapsed);
      const desiredZ = 12.8 - progress * 2.2;
      camera.position.lerp(new THREE.Vector3(0, 0.18, desiredZ), 1 - Math.exp(-dt * 1.7));
      camera.lookAt(controls.target);
      if (elapsed >= INTRO_END) {
        introFinished = true;
        controls.enabled = true;
        document.body.classList.add("bouquet-ready");
        controls.update();
      }
    } else {
      controls.update();
    }

    bouquet.rotation.y = Math.sin(elapsed * 0.16) * 0.018;
    quote.classList.toggle("is-visible", elapsed >= INTRO_END - 0.3);
    composer.render();
  }

  requestAnimationFrame(animate);
}

init().catch((error) => {
  console.error(error);
  loading.textContent = "не получилось собрать букет. попробуй обновить страницу.";
  loading.classList.remove("is-hidden");
});
