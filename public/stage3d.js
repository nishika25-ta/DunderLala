// The 3D stage: renderer, lights, camera and its controls, picking and screen projection.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GX, GY } from './layout.js';

const HOME = { theta: 0.42, phi: 0.9 }; // camera angle: slightly right of front, about 50° down
const MIN_R = 5;
const MAX_R = 70;

const DAYLIGHT = [
  // from hour, sky, sun colour, sun strength, ambient strength
  [0, '#141d3d', '#8fa6ff', 0.25, 0.85],
  [5, '#8f86c8', '#ffc9a0', 0.8, 0.85],
  [7, '#9fd0f2', '#fff4e0', 1.9, 0.95],
  [17, '#f0a070', '#ffb27a', 1.3, 0.9],
  [20, '#141d3d', '#8fa6ff', 0.25, 0.85],
];

export function createStage(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.domElement.className = 'world-canvas';
  container.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0f1526');
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 240);

  const hemi = new THREE.HemisphereLight('#ffffff', '#8a8f9c', 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff4e0', 1.9);
  sun.position.set(GX / 2 - 9, 22, GY / 2 + 12);
  sun.target.position.set(GX / 2, 0, GY / 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 16, bottom: -16, near: 1, far: 70 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.screenSpacePanning = false;
  controls.minDistance = MIN_R;
  controls.maxDistance = MAX_R;
  controls.minPolarAngle = 0.08;
  controls.maxPolarAngle = 1.38;
  controls.zoomToCursor = true;
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };

  let userMoved = false;
  let follow = null;
  let fly = null;
  let width = 1;
  let height = 1;
  controls.addEventListener('start', () => {
    userMoved = true;
    fly = null;
  });

  const center = new THREE.Vector3(GX / 2, 0, GY / 2 + 0.4);
  const corners = [];
  for (const x of [0, GX]) for (const z of [0, GY]) for (const y of [0, 2.5]) corners.push(new THREE.Vector3(x, y, z));

  function place(target, r, theta, phi) {
    camera.position.setFromSphericalCoords(r, phi, theta).add(target);
    controls.target.copy(target);
    camera.lookAt(target);
  }

  /** Smallest distance at which the whole building fits the view for a given angle. */
  function fitRadius(theta, phi) {
    const probe = camera.clone();
    let lo = 8;
    let hi = MAX_R;
    for (let i = 0; i < 18; i++) {
      const r = (lo + hi) / 2;
      probe.position.setFromSphericalCoords(r, phi, theta).add(center);
      probe.lookAt(center);
      probe.updateMatrixWorld();
      probe.updateProjectionMatrix();
      const fits = corners.every((c) => {
        const v = c.clone().project(probe);
        return Math.abs(v.x) < 0.94 && Math.abs(v.y) < 0.9;
      });
      if (fits) hi = r;
      else lo = r;
    }
    return hi;
  }

  function current() {
    const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    return { target: controls.target.clone(), r: s.radius, theta: s.theta, phi: s.phi };
  }

  function flyTo(goal, ms = 650) {
    const from = current();
    const to = { ...from, ...goal };
    // take the short way round when turning
    while (to.theta - from.theta > Math.PI) to.theta -= Math.PI * 2;
    while (to.theta - from.theta < -Math.PI) to.theta += Math.PI * 2;
    to.r = Math.max(MIN_R, Math.min(MAX_R, to.r));
    to.phi = Math.max(controls.minPolarAngle, Math.min(controls.maxPolarAngle, to.phi));
    fly = { from, to, t: 0, ms };
  }

  function resetView(instant = false) {
    userMoved = false;
    follow = null;
    const goal = { target: center.clone(), r: fitRadius(HOME.theta, HOME.phi), ...HOME };
    if (instant) {
      fly = null;
      place(goal.target, goal.r, goal.theta, goal.phi);
    } else {
      flyTo(goal);
    }
  }

  function resize() {
    const r = container.getBoundingClientRect();
    width = Math.max(1, r.width);
    height = Math.max(1, r.height);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (!userMoved && !follow) resetView(true);
  }
  new ResizeObserver(resize).observe(container);
  resize();

  function stepCamera(dt) {
    if (fly) {
      fly.t = Math.min(1, fly.t + (dt * 1000) / fly.ms);
      const e = fly.t < 0.5 ? 2 * fly.t * fly.t : 1 - (-2 * fly.t + 2) ** 2 / 2;
      const lerp = (a, b) => a + (b - a) * e;
      place(
        fly.from.target.clone().lerp(fly.to.target, e),
        lerp(fly.from.r, fly.to.r),
        lerp(fly.from.theta, fly.to.theta),
        lerp(fly.from.phi, fly.to.phi),
      );
      if (fly.t >= 1) fly = null;
    } else if (follow) {
      const p = follow();
      if (p) {
        const delta = new THREE.Vector3(p.x, 0, p.z).sub(controls.target).multiplyScalar(1 - Math.exp(-dt * 5));
        controls.target.add(delta);
        camera.position.add(delta);
      }
    }
    controls.target.x = Math.max(-3, Math.min(GX + 3, controls.target.x));
    controls.target.z = Math.max(-3, Math.min(GY + 3, controls.target.z));
    controls.target.y = 0;
    controls.update();
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmp = new THREE.Vector3();

  return {
    scene,
    camera,
    dom: renderer.domElement,
    resetView,
    flyTo,
    current,
    /** Projects a world point to stage pixels. */
    toScreen(x, y, z) {
      tmp.set(x, y, z).project(camera);
      return { x: (tmp.x * 0.5 + 0.5) * width, y: (-tmp.y * 0.5 + 0.5) * height, visible: tmp.z < 1 && Math.abs(tmp.x) < 1.15 && Math.abs(tmp.y) < 1.2 };
    },
    /** First object under the pointer, or null. */
    pick(clientX, clientY, objects) {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects(objects, false)[0];
      return hit ? hit.object : null;
    },
    rotateBy(angle) {
      flyTo({ theta: current().theta + angle }, 450);
    },
    zoomBy(factor) {
      flyTo({ r: current().r * factor }, 300);
    },
    topView() {
      follow = null;
      userMoved = true;
      flyTo({ target: center.clone(), theta: 0, phi: 0.1, r: fitRadius(0, 0.1) });
    },
    focus(getPos, r = 13) {
      userMoved = true;
      const p = getPos();
      flyTo({ target: new THREE.Vector3(p.x, 0, p.z), r: Math.min(current().r, r) }, 550);
      follow = getPos;
    },
    stopFollowing() {
      follow = null;
    },
    isFollowing: () => !!follow,
    /** Sky and light for an hour of the day. Returns the sky colour for the windows. */
    setDaylight(hour) {
      let row = DAYLIGHT[0];
      for (const d of DAYLIGHT) if (hour >= d[0]) row = d;
      const [, sky, sunColor, sunPower, ambient] = row;
      sun.color.set(sunColor);
      sun.intensity = sunPower;
      hemi.intensity = ambient;
      const night = hour >= 20 || hour < 5;
      hemi.color.set(night ? '#ffe9c4' : '#ffffff'); // office lights are on at night
      scene.background.set(night ? '#0a0f1e' : '#101729');
      return sky;
    },
    step(dt) {
      stepCamera(dt);
    },
    render() {
      renderer.render(scene, camera);
    },
    size: () => ({ width, height }),
  };
}
