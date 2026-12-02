// Renders a head-and-shoulders portrait of each character once, as an image URL,
// so the dashboard's avatars match the people in the 3D office.
import * as THREE from 'three';
import { buildPerson } from './people.js';
import { CAST } from './cast.js';

const SIZE = 144;

export function renderPortraits() {
  const out = {};
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch (err) {
    console.warn('[portraits] WebGL unavailable:', err.message);
    return out;
  }
  renderer.setSize(SIZE, SIZE, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a8f9c', 1.2));
  const key = new THREE.DirectionalLight('#ffffff', 1.6);
  key.position.set(1.5, 2.5, 3);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 20);

  for (const id of Object.keys(CAST)) {
    const person = buildPerson(id);
    for (let i = 0; i < 20; i++) person.update(0.05, 2.2, { pose: 'stand' });
    scene.add(person.root);
    const h = CAST[id].build.h;
    camera.position.set(0.55, 1.02 * h, 2.5);
    camera.lookAt(0, 0.93 * h, 0);
    renderer.render(scene, camera);
    out[id] = renderer.domElement.toDataURL('image/png');
    scene.remove(person.root);
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
