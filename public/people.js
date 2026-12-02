// Builds an articulated 3D office character with detailed clothing, facial features,
// procedural body mechanics, and dynamic held props.
import * as THREE from 'three';
import { CAST } from './cast.js';

const LEG_H = 0.36;
const LEG_W = 0.125;
const LEG_D = 0.145;
const TORSO_H = 0.4;
const ARM_H = 0.36;
const ARM_W = 0.095;
const ARM_D = 0.115;
const HEAD_W = 0.35;
const HEAD_H = 0.34;
const HEAD_D = 0.32;
const SIT_LIFT = 0.06;
const EYE = '#181820';

const materials = new Map();
export function mat(color, opts = {}) {
  const id = `${color}|${opts.opacity || 1}|${opts.rough ?? 0.82}|${opts.metal ?? 0}`;
  if (!materials.has(id)) {
    materials.set(id, new THREE.MeshStandardMaterial({
      color,
      roughness: opts.rough ?? 0.82,
      metalness: opts.metal ?? 0,
      transparent: !!opts.opacity,
      opacity: opts.opacity || 1,
    }));
  }
  return materials.get(id);
}

function shade(hex, amt) {
  const c = new THREE.Color(hex);
  return `#${(amt < 0 ? c.multiplyScalar(1 + amt) : c.lerp(new THREE.Color('#ffffff'), amt)).getHexString()}`;
}

function box(parent, w, h, d, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function cyl(parent, rTop, rBot, h, color, x = 0, y = 0, z = 0, seg = 12, opts) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat(color, opts));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function addHair(head, look) {
  const c = look.hair;
  const hi = shade(c, 0.08);
  const dk = shade(c, -0.12);
  const h = (w, hh, d, x, y, z, col = c) => box(head, w, hh, d, col, x, y, z, { rough: 0.75 });
  const top = () => {
    h(0.38, 0.075, 0.35, 0, 0.36, 0);
    h(0.32, 0.03, 0.28, 0, 0.395, -0.01, hi);
  };
  const back = (len = 0.21) => {
    h(0.38, len, 0.055, 0, 0.36 - len / 2, -0.162);
    h(0.34, len * 0.6, 0.03, 0, 0.33 - len / 2, -0.18, dk);
  };
  const sides = (len = 0.13) => {
    h(0.035, len, 0.21, -0.182, 0.35 - len / 2, -0.025);
    h(0.035, len, 0.21, 0.182, 0.35 - len / 2, -0.025);
    // sideburns
    h(0.025, 0.06, 0.045, -0.178, 0.23, 0.07, dk);
    h(0.025, 0.06, 0.045, 0.178, 0.23, 0.07, dk);
  };
  const fringe = (w = 0.36, x = 0) => h(w, 0.05, 0.045, x, 0.335, 0.165, hi);

  switch (look.hairStyle) {
    case 'part':
      // Dwight's iconic center part
      h(0.175, 0.085, 0.36, -0.102, 0.365, 0);
      h(0.175, 0.085, 0.36, 0.102, 0.365, 0);
      back(0.22);
      sides(0.17);
      h(0.145, 0.055, 0.045, -0.105, 0.332, 0.166, hi).rotation.z = 0.1;
      h(0.145, 0.055, 0.045, 0.105, 0.332, 0.166, hi).rotation.z = -0.1;
      break;
    case 'messy':
      // Jim's tousled locks
      h(0.39, 0.09, 0.36, 0, 0.365, 0);
      back(0.23);
      sides(0.15);
      h(0.14, 0.07, 0.15, -0.09, 0.42, 0.05, hi).rotation.z = 0.28;
      h(0.12, 0.06, 0.13, 0.1, 0.42, -0.04, hi).rotation.z = -0.24;
      h(0.11, 0.055, 0.12, 0.01, 0.43, 0.02, c).rotation.x = 0.2;
      h(0.31, 0.075, 0.055, 0.035, 0.33, 0.17, hi).rotation.z = 0.12;
      break;
    case 'side':
      top();
      back();
      sides(0.14);
      fringe(0.25, -0.055);
      h(0.18, 0.04, 0.22, -0.06, 0.4, 0.02, hi).rotation.z = 0.08;
      break;
    case 'slick':
      h(0.375, 0.065, 0.36, 0, 0.358, -0.01);
      h(0.31, 0.075, 0.13, 0, 0.392, 0.095, hi);
      back(0.2);
      sides(0.12);
      break;
    case 'buzz':
      h(0.365, 0.035, 0.33, 0, 0.352, 0);
      h(0.365, 0.15, 0.025, 0, 0.27, -0.162, dk);
      h(0.022, 0.1, 0.22, -0.178, 0.28, -0.02, dk);
      h(0.022, 0.1, 0.22, 0.178, 0.28, -0.02, dk);
      break;
    case 'bald':
      // horseshoe hair around back & sides
      h(0.375, 0.14, 0.055, 0, 0.2, -0.16);
      h(0.032, 0.12, 0.25, -0.182, 0.2, -0.035);
      h(0.032, 0.12, 0.25, 0.182, 0.2, -0.035);
      break;
    case 'long':
      top();
      h(0.39, 0.52, 0.065, 0, 0.11, -0.17);
      h(0.33, 0.48, 0.04, 0, 0.09, -0.19, dk);
      h(0.045, 0.44, 0.15, -0.188, 0.14, -0.015);
      h(0.045, 0.44, 0.15, 0.188, 0.14, -0.015);
      h(0.07, 0.26, 0.05, -0.15, 0.04, 0.12, hi);
      h(0.07, 0.26, 0.05, 0.15, 0.04, 0.12, hi);
      fringe();
      break;
    case 'curly':
      h(0.42, 0.1, 0.39, 0, 0.37, 0);
      h(0.44, 0.36, 0.1, 0, 0.19, -0.17);
      h(0.075, 0.32, 0.26, -0.195, 0.19, -0.02);
      h(0.075, 0.32, 0.26, 0.195, 0.19, -0.02);
      // extra curl volume puffs
      h(0.09, 0.12, 0.09, -0.19, 0.06, 0.08, hi);
      h(0.09, 0.12, 0.09, 0.19, 0.06, 0.08, hi);
      fringe(0.34);
      break;
    case 'bun':
      top();
      back(0.22);
      sides(0.11);
      fringe(0.34);
      cyl(head, 0.085, 0.085, 0.11, hi, 0, 0.42, -0.1, 10);
      box(head, 0.14, 0.025, 0.14, shade(c, -0.25), 0, 0.37, -0.1); // hair tie
      break;
    case 'ponytail':
      top();
      back(0.2);
      sides(0.12);
      fringe(0.34);
      box(head, 0.06, 0.06, 0.05, '#34516b', 0, 0.28, -0.19); // hairband
      {
        const tail = h(0.085, 0.32, 0.085, 0, 0.17, -0.24, hi);
        tail.rotation.x = 0.32;
      }
      break;
    default:
      top();
      back();
      sides();
      fringe();
  }
}

function addFace(head, look) {
  const z = HEAD_D / 2;
  // Eye whites (sclera) + pupils for expressive gaze
  const eyeGroups = [];
  const pupils = [];
  const browMeshes = [];

  for (const sx of [-1, 1]) {
    const eg = group(head, sx * 0.085, 0.2, z);
    // sclera
    box(eg, 0.068, 0.062, 0.014, '#faf9f5', 0, 0, 0, { rough: 0.4 });
    // iris/pupil
    const pupil = box(eg, 0.038, 0.048, 0.02, EYE, 0, -0.002, 0.003, { rough: 0.25 });
    // tiny eye catchlight
    box(pupil, 0.012, 0.012, 0.006, '#ffffff', 0.008, 0.01, 0.01);
    // upper eyelid rim
    box(eg, 0.072, 0.012, 0.018, shade(look.skin, -0.18), 0, 0.028, 0.002);
    eyeGroups.push(eg);
    pupils.push(pupil);
  }

  // 3D sculpted nose (bridge + tip)
  box(head, 0.034, 0.065, 0.035, shade(look.skin, -0.07), 0, 0.162, z + 0.008);
  box(head, 0.044, 0.028, 0.044, shade(look.skin, -0.11), 0, 0.135, z + 0.012);

  // Ears with inner ear contour
  for (const sx of [-1, 1]) {
    box(head, 0.032, 0.085, 0.062, look.skin, sx * (HEAD_W / 2 + 0.012), 0.175, -0.005);
    box(head, 0.016, 0.048, 0.034, shade(look.skin, -0.14), sx * (HEAD_W / 2 + 0.022), 0.175, -0.005);
  }

  // Expressive eyebrows for everyone (animatable!)
  const baseTilt = look.brows === 'stern' ? -0.28 : look.brows === 'sad' ? 0.24 : 0.03;
  const browColor = shade(look.hair, -0.2);
  for (const sx of [-1, 1]) {
    const bm = box(head, 0.084, 0.02, 0.022, browColor, sx * 0.085, 0.258, z + 0.004);
    bm.rotation.z = sx < 0 ? baseTilt : -baseTilt;
    bm.userData.baseTilt = bm.rotation.z;
    bm.userData.baseY = 0.258;
    bm.userData.sx = sx;
    browMeshes.push(bm);
  }

  if (look.glasses) {
    const frame = look.hairStyle === 'part' ? '#8c6f3e' : '#2b2b30'; // Dwight has gold/wire frames
    for (const sx of [-1, 1]) {
      box(head, 0.112, 0.082, 0.01, '#c8e0f4', sx * 0.085, 0.2, z + 0.018, { opacity: 0.3, rough: 0.15 });
      box(head, 0.122, 0.013, 0.016, frame, sx * 0.085, 0.244, z + 0.02);
      box(head, 0.122, 0.012, 0.016, frame, sx * 0.085, 0.158, z + 0.02);
      box(head, 0.012, 0.086, 0.016, frame, sx * 0.14, 0.201, z + 0.02);
      box(head, 0.012, 0.086, 0.016, frame, sx * 0.03, 0.201, z + 0.02);
      // temple arms going back to ears
      box(head, 0.01, 0.012, 0.16, frame, sx * 0.145, 0.22, z - 0.06);
    }
    box(head, 0.052, 0.013, 0.016, frame, 0, 0.212, z + 0.02);
  }

  if (look.blush) {
    box(head, 0.054, 0.028, 0.01, '#f29aa4', -0.12, 0.12, z + 0.002, { opacity: 0.65 });
    box(head, 0.054, 0.028, 0.01, '#f29aa4', 0.12, 0.12, z + 0.002, { opacity: 0.65 });
  }
  if (look.stubble) {
    box(head, HEAD_W + 0.006, 0.105, HEAD_D + 0.006, shade(look.skin, -0.18), 0, 0.054, 0.002);
  }

  let mouth;
  const lip = shade(look.skin, -0.42);
  if (look.mustache) {
    box(head, 0.165, 0.038, 0.032, look.hair, 0, 0.104, z + 0.006);
    mouth = box(head, 0.082, 0.018, 0.022, lip, 0, 0.072, z + 0.003);
  } else if (look.goatee) {
    box(head, 0.145, 0.025, 0.028, look.hair, 0, 0.112, z + 0.005);
    box(head, 0.105, 0.068, 0.032, look.hair, 0, 0.044, z + 0.005);
    mouth = box(head, 0.072, 0.018, 0.036, lip, 0, 0.085, z + 0.003);
  } else if (look.mouth === 'grin') {
    mouth = box(head, 0.12, 0.032, 0.022, '#ffffff', 0, 0.084, z + 0.003);
    box(head, 0.135, 0.012, 0.02, lip, 0, 0.066, z + 0.003);
  } else if (look.mouth === 'smirk') {
    mouth = box(head, 0.082, 0.022, 0.022, lip, 0.028, 0.086, z + 0.003);
    mouth.rotation.z = 0.18;
  } else if (look.mouth === 'smile') {
    mouth = box(head, 0.098, 0.022, 0.022, lip, 0, 0.084, z + 0.003);
  } else {
    mouth = box(head, 0.088, 0.018, 0.022, lip, 0, 0.084, z + 0.003);
  }
  return { eyes: eyeGroups, pupils, browMeshes, mouth };
}

function addArm(upper, look, side, torsoW) {
  const shoulder = group(upper, side * (torsoW / 2 + ARM_W / 2), TORSO_H - 0.035, 0);
  const sleeve = look.jacket || look.cardigan || look.top;
  const upperH = 0.17;
  const lowerH = 0.15;

  // Upper arm + shoulder cap
  box(shoulder, ARM_W + 0.012, 0.06, ARM_D + 0.012, sleeve, 0, -0.02, 0);
  box(shoulder, ARM_W, upperH, ARM_D, shade(sleeve, -0.05), 0, -upperH / 2, 0);

  // Articulated elbow joint -> forearm -> hand
  const elbow = group(shoulder, 0, -upperH, 0);
  if (look.shortSleeves) {
    box(shoulder, ARM_W + 0.016, 0.03, ARM_D + 0.016, shade(sleeve, -0.12), 0, -upperH + 0.01, 0);
    box(elbow, ARM_W - 0.012, lowerH, ARM_D - 0.012, look.skin, 0, -lowerH / 2, 0);
  } else {
    box(elbow, ARM_W - 0.004, lowerH - 0.02, ARM_D - 0.004, shade(sleeve, -0.08), 0, -(lowerH - 0.02) / 2, 0);
    // Shirt cuff
    box(elbow, ARM_W - 0.006, 0.025, ARM_D - 0.006, look.inner || '#f4f4f4', 0, -lowerH + 0.01, 0);
  }

  // Hand with thumb detail
  const hand = group(elbow, 0, -lowerH - 0.025, 0);
  box(hand, ARM_W - 0.014, 0.065, ARM_D - 0.014, look.skin, 0, 0, 0);
  box(hand, 0.025, 0.035, 0.03, look.skin, -side * 0.04, 0.008, 0.025);

  return { shoulder, elbow, hand };
}

function addLeg(rig, look, side, bw) {
  const hip = group(rig, side * 0.1 * bw, LEG_H, 0);
  const thighH = 0.18;
  const calfH = 0.14;
  const upperColor = look.skirt ? look.legs : look.pants;
  const lowerColor = look.skirt ? look.legs : shade(look.pants, -0.05);

  // Thigh
  box(hip, LEG_W, thighH, LEG_D, upperColor, 0, -thighH / 2, 0);

  // Articulated knee joint -> calf -> shoe
  const knee = group(hip, 0, -thighH, 0);
  box(knee, LEG_W - 0.008, calfH, LEG_D - 0.008, lowerColor, 0, -calfH / 2, 0);

  // Shoe with sole and rounded toe cap
  const shoeColor = look.skirt ? shade(look.skirt, -0.35) : '#1e1e26';
  box(knee, LEG_W + 0.015, 0.048, LEG_D + 0.055, shoeColor, 0, -calfH - 0.016, 0.022, { rough: 0.5 });
  box(knee, LEG_W + 0.02, 0.016, LEG_D + 0.062, '#111116', 0, -calfH - 0.036, 0.022);

  return { hip, knee };
}

function buildActionProps(handR, handL, upper, front, key) {
  // Held coffee mug (for 'drink') — Michael gets his iconic "WORLD'S BEST BOSS" mug
  const mug = group(handR, 0, -0.02, 0.055);
  const mugCol = key === 'michael' ? '#f6f6f2' : CAST[key]?.top || '#d47a34';
  cyl(mug, 0.036, 0.032, 0.08, mugCol, 0, 0, 0, 10);
  if (key === 'michael') {
    box(mug, 0.052, 0.028, 0.015, '#1d3f7a', 0, 0, 0.032); // "WORLD'S BEST BOSS" plaque on mug front
  }
  cyl(mug, 0.031, 0.031, 0.01, '#3b2416', 0, 0.038, 0, 10); // coffee inside
  box(mug, 0.012, 0.045, 0.025, mugCol, 0, 0, -0.04); // handle
  mug.rotation.x = Math.PI / 2;
  mug.visible = false;

  // Held smartphone (for 'phone') — Kelly gets her hot-pink bedazzled case
  const phone = group(handR, 0, -0.02, 0.04);
  const caseCol = key === 'kelly' ? '#e4489f' : '#1d1f27';
  box(phone, 0.045, 0.088, 0.012, caseCol, 0, 0, 0, { rough: 0.3 });
  box(phone, 0.039, 0.074, 0.004, '#7fc3ec', 0, 0, 0.006);
  phone.visible = false;

  // Held pen + notepad / crossword / sketchpad (for 'write')
  const penCol = key === 'stanley' ? '#c8323c' : key === 'pam' ? '#5c3d28' : '#2f6fd1';
  const pen = box(handR, 0.012, 0.012, 0.11, penCol, 0, -0.02, 0.04);
  pen.visible = false;
  const pad = group(handL, 0.02, -0.02, 0.06);
  if (key === 'stanley') {
    // Stanley's crossword puzzle book with black & white grid squares
    box(pad, 0.14, 0.012, 0.18, '#fbfaf4', 0, 0, 0);
    box(pad, 0.11, 0.006, 0.13, '#22252e', 0, 0.008, 0);
    box(pad, 0.05, 0.008, 0.06, '#fbfaf4', -0.02, 0.009, 0.02);
    box(pad, 0.04, 0.008, 0.05, '#fbfaf4', 0.025, 0.009, -0.025);
  } else {
    box(pad, 0.13, 0.014, 0.17, '#8c6239', 0, 0, 0);
    box(pad, 0.115, 0.008, 0.15, '#fbfaf4', 0, 0.01, 0);
  }
  pad.visible = false;

  // Phyllis's knitting needles & pink yarn scarf-in-progress (for 'knit')
  const knitting = group(upper, 0, 0.18, front + 0.15);
  const needleL = box(knitting, 0.01, 0.01, 0.22, '#cfd5de', -0.05, 0.02, 0, { metal: 0.7, rough: 0.2 });
  needleL.rotation.y = 0.45;
  const needleR = box(knitting, 0.01, 0.01, 0.22, '#cfd5de', 0.05, 0.02, 0, { metal: 0.7, rough: 0.2 });
  needleR.rotation.y = -0.45;
  box(knitting, 0.11, 0.14, 0.025, '#e27ca6', 0, -0.04, 0.03); // knitted pink scarf strip
  knitting.visible = false;

  // Andy's 5-string open-back Banjo (for Andy's 'sing' routine)
  const banjo = group(upper, 0.02, 0.16, front + 0.12);
  const bDrum = cyl(banjo, 0.11, 0.11, 0.04, '#f5efe2', -0.08, 0, 0, 14);
  bDrum.rotation.x = Math.PI / 2;
  const bRim = cyl(banjo, 0.118, 0.118, 0.032, '#8c5832', -0.08, 0, -0.003, 14);
  bRim.rotation.x = Math.PI / 2;
  const bNeck = box(banjo, 0.34, 0.032, 0.022, '#4a2e1b', 0.12, 0.09, 0.008);
  bNeck.rotation.z = 0.38;
  const bStrings = box(banjo, 0.38, 0.014, 0.006, '#d8dde6', 0.06, 0.06, 0.024, { metal: 0.6 });
  bStrings.rotation.z = 0.38;
  banjo.visible = false;

  // Kevin's Famous Chili stockpot (for 'chili' carry)
  const chiliPot = group(upper, 0, 0.16, front + 0.21);
  cyl(chiliPot, 0.135, 0.125, 0.18, '#cfd5de', 0, 0, 0, 14, { metal: 0.75, rough: 0.25 });
  cyl(chiliPot, 0.125, 0.125, 0.015, '#9e2a1b', 0, 0.086, 0, 14); // simmering red chili
  box(chiliPot, 0.31, 0.022, 0.035, '#8a929e', 0, 0.05, 0, { metal: 0.7 }); // pot side handles
  chiliPot.visible = false;

  // Held folder & document stack (for 'carry')
  const paper = group(upper, 0, 0.19, front + 0.2);
  box(paper, 0.24, 0.016, 0.3, '#d9b578', 0, 0, 0); // manila folder
  box(paper, 0.22, 0.02, 0.28, '#fbfaf4', 0.006, 0.016, -0.004); // pages
  box(paper, 0.14, 0.004, 0.02, '#3a5584', -0.02, 0.028, 0.06); // header bar
  box(paper, 0.16, 0.004, 0.015, '#9aa2ad', 0, 0.028, 0.01);
  box(paper, 0.16, 0.004, 0.015, '#9aa2ad', 0, 0.028, -0.03);
  paper.visible = false;

  return { mug, phone, pen, pad, knitting, banjo, chiliPot, paper };
}

const STATUS_COLORS = { working: '#45cf86', called: '#f2c12e', delivering: '#f2c12e', break: '#e2479f', meeting: '#4f8cff' };

/**
 * @returns {{ root: THREE.Group, key: string, update: Function, setStatus: Function, setHighlight: Function, headHeight: number }}
 */
export function buildPerson(key) {
  const look = CAST[key];
  const bw = look.build.w;
  const torsoW = 0.4 * bw;
  const torsoD = 0.22 * (bw > 1.15 ? 1.28 : 1);
  const body = look.jacket || look.cardigan || look.top;

  const root = new THREE.Group();
  root.scale.setScalar(look.build.h);
  const rig = group(root);
  const legL = addLeg(rig, look, -1, bw);
  const legR = addLeg(rig, look, 1, bw);
  if (look.skirt) {
    box(rig, torsoW + 0.045, 0.21, torsoD + 0.055, look.skirt, 0, LEG_H - 0.065, 0);
    box(rig, torsoW + 0.055, 0.03, torsoD + 0.065, shade(look.skirt, -0.12), 0, LEG_H - 0.16, 0);
  }

  const upper = group(rig, 0, LEG_H, 0);
  // Main torso + subtle lower-waist taper
  box(upper, torsoW, TORSO_H, torsoD, body, 0, TORSO_H / 2, 0);
  const front = torsoD / 2;

  // Neck cylinder
  cyl(upper, 0.075, 0.085, 0.06, shade(look.skin, -0.05), 0, TORSO_H + 0.015, -0.01, 10);

  // Clothing details: lapels, collar flaps, buttons, pocket, belt buckle
  if (look.jacket || look.cardigan) {
    const innerCol = look.inner || '#f4f4f4';
    box(upper, 0.135, look.cardigan ? TORSO_H - 0.03 : 0.28, 0.014, innerCol, 0, look.cardigan ? TORSO_H / 2 : TORSO_H - 0.145, front + 0.004);
    // Jacket lapels or cardigan trim
    const lapelCol = shade(body, -0.14);
    const lLapel = box(upper, 0.042, 0.24, 0.016, lapelCol, -0.078, TORSO_H - 0.13, front + 0.006);
    lLapel.rotation.z = -0.14;
    const rLapel = box(upper, 0.042, 0.24, 0.016, lapelCol, 0.078, TORSO_H - 0.13, front + 0.006);
    rLapel.rotation.z = 0.14;
    if (look.jacket) {
      // Breast pocket & pocket square / ID clip
      box(upper, 0.065, 0.014, 0.012, shade(body, -0.22), 0.115 * bw, TORSO_H - 0.13, front + 0.006);
      if (key === 'michael') box(upper, 0.038, 0.025, 0.012, '#fbfaf4', 0.115 * bw, TORSO_H - 0.115, front + 0.007);
    }
  } else {
    // Dress shirt collar flaps + vertical button placket
    const colShade = shade(body, 0.35);
    const cL = box(upper, 0.075, 0.038, 0.018, colShade, -0.048, TORSO_H - 0.022, front + 0.006);
    cL.rotation.z = 0.22;
    const cR = box(upper, 0.075, 0.038, 0.018, colShade, 0.048, TORSO_H - 0.022, front + 0.006);
    cR.rotation.z = -0.22;
    box(upper, 0.028, TORSO_H - 0.05, 0.008, shade(body, 0.12), 0, TORSO_H / 2 - 0.01, front + 0.003);
    // Shirt pocket for Dwight/Jim/Stanley
    if (look.tie) {
      box(upper, 0.075, 0.085, 0.008, shade(body, -0.08), 0.11 * bw, TORSO_H - 0.15, front + 0.004);
      if (key === 'dwight') {
        // Dwight's oversized laminated Security ID badge clipped to his mustard shirt pocket
        box(upper, 0.056, 0.036, 0.012, '#f6f3ea', 0.11 * bw, TORSO_H - 0.11, front + 0.008);
        box(upper, 0.05, 0.008, 0.014, '#2f6fd1', 0.11 * bw, TORSO_H - 0.098, front + 0.009);
      }
    }
    if (key === 'andy') {
      // Andy Bernard's signature preppy argyle sweater vest over his dress shirt
      box(upper, torsoW + 0.008, TORSO_H - 0.08, torsoD + 0.006, '#355c48', 0, TORSO_H / 2 - 0.03, 0);
      for (const [dx, dy, col] of [[-0.08, 0.21, '#f2c12e'], [0.08, 0.21, '#f2c12e'], [0, 0.12, '#e05a68'], [-0.08, 0.07, '#e05a68'], [0.08, 0.07, '#e05a68']]) {
        const dm = box(upper, 0.048, 0.048, 0.012, col, dx, dy, front + 0.006);
        dm.rotation.z = Math.PI / 4;
      }
    }
  }

  // Angela's Victorian high-neck lace collar & gold cameo brooch; Phyllis's pearl necklace
  if (key === 'angela') {
    box(upper, 0.11, 0.034, 0.016, '#fbfaf4', 0, TORSO_H - 0.025, front + 0.008);
    cyl(upper, 0.018, 0.018, 0.012, '#d4af37', 0, TORSO_H - 0.026, front + 0.016, 10).rotation.x = Math.PI / 2;
  } else if (key === 'phyllis') {
    for (const px of [-0.055, -0.028, 0, 0.028, 0.055]) {
      box(upper, 0.016, 0.016, 0.016, '#fbf8f0', px, TORSO_H - 0.05 - (0.06 - Math.abs(px)) * 0.35, front + 0.012);
    }
  }

  if (look.tie) {
    // Tie knot + blade
    box(upper, 0.048, 0.042, 0.02, shade(look.tie, -0.12), 0, TORSO_H - 0.045, front + 0.016);
    box(upper, 0.054, 0.22, 0.016, look.tie, 0, TORSO_H - 0.17, front + 0.014);
    box(upper, 0.038, 0.038, 0.016, look.tie, 0, TORSO_H - 0.28, front + 0.014).rotation.z = Math.PI / 4;
  }

  if (!look.skirt) {
    // Belt + metallic buckle
    box(upper, torsoW + 0.014, 0.038, torsoD + 0.014, '#241c18', 0, 0.015, 0);
    box(upper, 0.055, 0.042, 0.016, '#d4b872', 0, 0.015, front + 0.008, { metal: 0.4, rough: 0.35 });
    if (key === 'dwight') {
      // Dwight's clip-on black belt cell phone holster & pager on his right hip
      box(upper, 0.036, 0.072, 0.052, '#181a20', torsoW / 2 + 0.016, 0.025, 0.035);
      box(upper, 0.03, 0.045, 0.04, '#2b2e3a', -torsoW / 2 - 0.014, 0.022, 0.03);
    }
  }

  const armL = addArm(upper, look, -1, torsoW);
  const armR = addArm(upper, look, 1, torsoW);
  const head = group(upper, 0, TORSO_H + 0.025, 0);
  box(head, HEAD_W, HEAD_H, HEAD_D, look.skin, 0, HEAD_H / 2, 0);
  const face = addFace(head, look);
  addHair(head, look);

  const props = buildActionProps(armR.hand, armL.hand, upper, front, key);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.34, 0.44, 32),
    new THREE.MeshBasicMaterial({ color: '#45cf86', transparent: true, opacity: 0.9, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  ring.visible = false;
  root.add(ring);
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.52, 32),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.025;
  halo.visible = false;
  root.add(halo);

  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.3, 0.62), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.65;
  hit.userData.key = key;
  root.add(hit);

  const seed = key.length * 1.7 + key.charCodeAt(0) * 0.31;
  const cur = {
    legL: 0, legR: 0, kneeL: 0, kneeR: 0,
    alx: 0, alz: 0, elL: 0,
    arx: 0, arz: 0, elR: 0,
    hx: 0, hy: 0, hz: 0,
    rigY: 0, lean: 0, twist: 0, sway: 0,
  };

  /** state: { pose, action, carry, headYaw, talking, jump, pace } */
  function update(dt, t, state) {
    const s = (speed, amp = 1) => Math.sin(t * speed + seed) * amp;
    const c = (speed, amp = 1) => Math.cos(t * speed + seed) * amp;

    // Idle micro-movements so characters never look frozen
    const idleLookYaw = !state.headYaw && !state.action ? s(0.55, 0.09) + s(1.3, 0.04) : 0;
    const idleHeadTilt = !state.action ? s(0.8, 0.025) : 0;

    const tg = {
      legL: 0, legR: 0, kneeL: 0, kneeR: 0,
      alx: 0, alz: 0, elL: -0.12,
      arx: 0, arz: 0, elR: -0.12,
      hx: s(1.1, 0.02),
      hy: (state.headYaw || 0) + idleLookYaw,
      hz: idleHeadTilt,
      rigY: 0, lean: 0, twist: 0, sway: 0,
    };

    if (state.pose === 'walk') {
      const ph = t * 9 * (state.pace || 1);
      const stride = Math.sin(ph);
      tg.legL = stride * 0.72;
      tg.legR = -stride * 0.72;
      // Realistic knee flexion when leg swings back/lifts
      tg.kneeL = Math.max(0, -Math.cos(ph) * 0.65);
      tg.kneeR = Math.max(0, Math.cos(ph) * 0.65);
      tg.alx = -stride * 0.52;
      tg.arx = stride * 0.52;
      tg.elL = -0.25 - Math.max(0, stride) * 0.35;
      tg.elR = -0.25 - Math.max(0, -stride) * 0.35;
      tg.rigY = Math.abs(Math.cos(ph)) * 0.036;
      tg.twist = stride * 0.1;
      tg.sway = Math.cos(ph) * 0.025;
      tg.lean = 0.045;
    } else if (state.pose === 'sit') {
      tg.legL = -Math.PI / 2;
      tg.legR = -Math.PI / 2;
      tg.kneeL = Math.PI / 2 - 0.08;
      tg.kneeR = Math.PI / 2 - 0.08;
      tg.rigY = SIT_LIFT;
      tg.alx = -0.45 + s(1.1, 0.03);
      tg.arx = -0.45 - s(1.1, 0.03);
      tg.elL = -0.55;
      tg.elR = -0.55;
      tg.twist = s(0.45, 0.03);
    } else {
      // Natural standing weight-shift & breathing sway
      tg.alx = s(1.3, 0.05);
      tg.arx = -s(1.3, 0.05);
      tg.alz = -0.05;
      tg.arz = 0.05;
      tg.sway = s(0.7, 0.02);
      tg.twist = c(0.6, 0.035);
    }

    let browLift = 0;
    let browFurrow = 0;

    switch (state.action) {
      case 'type':
        tg.alx = -0.78 + s(17, 0.08);
        tg.arx = -0.78 - s(17, 0.08);
        tg.elL = -0.72 + c(19, 0.1);
        tg.elR = -0.72 - c(19, 0.1);
        tg.alz = 0.12;
        tg.arz = -0.12;
        tg.hx = 0.11 + s(2.2, 0.03);
        tg.hy += s(1.4, 0.08);
        browFurrow = 0.12;
        break;
      case 'write':
        tg.arx = -0.68 + s(9, 0.05);
        tg.elR = -0.65 + c(11, 0.07);
        tg.arz = -0.18;
        tg.alx = -0.55;
        tg.elL = -0.5;
        tg.hx = 0.28;
        browFurrow = 0.1;
        break;
      case 'wave':
        tg.arx = -0.4;
        tg.arz = 2.35 + s(11, 0.28);
        tg.elR = -0.45 + s(11, 0.2);
        browLift = 0.015;
        break;
      case 'shrug':
        tg.alz = -0.55;
        tg.arz = 0.55;
        tg.alx = -0.45;
        tg.arx = -0.45;
        tg.elL = -0.85;
        tg.elR = -0.85;
        tg.rigY += 0.025;
        tg.hx = 0.06;
        tg.hz = 0.12;
        browLift = 0.022;
        break;
      case 'point':
        tg.arx = -1.48;
        tg.elR = -0.05;
        tg.twist = -0.12;
        browLift = 0.012;
        break;
      case 'salute':
        tg.arx = -1.45;
        tg.arz = -0.65;
        tg.elR = -1.15;
        browFurrow = 0.15;
        break;
      case 'facepalm':
        tg.arx = -1.45;
        tg.arz = -0.42;
        tg.elR = -1.1;
        tg.hx = 0.38;
        browFurrow = 0.2;
        break;
      case 'nod':
        tg.hx = s(10, 0.24);
        browLift = 0.01;
        break;
      case 'shake':
        tg.hy += s(12, 0.42);
        browFurrow = 0.12;
        break;
      case 'dance':
        tg.alz = -1.15 + s(8, 0.58);
        tg.arz = 1.15 + s(8, 0.58);
        tg.elL = -0.5 + c(8, 0.35);
        tg.elR = -0.5 - c(8, 0.35);
        tg.twist = s(8, 0.42);
        tg.sway = c(8, 0.05);
        tg.rigY += Math.abs(s(8)) * 0.065;
        browLift = 0.02;
        break;
      case 'clap':
        tg.alx = -0.85;
        tg.arx = -0.85;
        tg.elL = -0.65;
        tg.elR = -0.65;
        tg.alz = 0.34 + s(20, 0.15);
        tg.arz = -0.34 - s(20, 0.15);
        browLift = 0.015;
        break;
      case 'cheer':
        tg.alz = -2.55 + s(9, 0.15);
        tg.arz = 2.55 - s(9, 0.15);
        tg.elL = -0.25;
        tg.elR = -0.25;
        tg.rigY += Math.abs(s(9)) * 0.11;
        browLift = 0.025;
        break;
      case 'angry':
        tg.alz = -0.85;
        tg.arz = 0.85;
        tg.alx = -0.35;
        tg.arx = -0.35;
        tg.elL = -0.65;
        tg.elR = -0.65;
        tg.hy += s(14, 0.14);
        tg.hx = -0.08;
        browFurrow = 0.28;
        break;
      case 'sleep':
        tg.hx = 0.58;
        tg.lean = 0.22;
        tg.alx = -0.7;
        tg.arx = -0.7;
        tg.elL = -0.5;
        tg.elR = -0.5;
        break;
      case 'phone':
        tg.arx = -1.35;
        tg.arz = -0.35;
        tg.elR = -1.05;
        tg.hy += 0.18;
        tg.hz = -0.08;
        break;
      case 'drink':
        tg.arx = -1.25 + s(2.2, 0.18);
        tg.elR = -0.95 + s(2.2, 0.15);
        tg.arz = -0.18;
        tg.hx = -0.1 + s(2.2, 0.08);
        break;
      case 'sing':
        tg.hx = -0.18 + s(5, 0.08);
        if (key === 'andy') {
          // Andy strumming his 5-string banjo
          tg.alx = -0.82;
          tg.alz = -0.35;
          tg.elL = -0.55;
          tg.arx = -0.75 + s(16, 0.16);
          tg.arz = -0.22;
          tg.elR = -0.78 + c(16, 0.14);
        } else {
          tg.alz = -0.95 + s(5, 0.32);
          tg.arz = 0.95 + s(5, 0.32);
          tg.elL = -0.45;
          tg.elR = -0.45;
        }
        tg.twist = s(2.5, 0.18);
        browLift = 0.022;
        break;
      case 'knit':
        tg.alx = -0.72;
        tg.arx = -0.72;
        tg.elL = -0.68;
        tg.elR = -0.68;
        tg.alz = 0.24 + s(7, 0.1);
        tg.arz = -0.24 - s(7, 0.1);
        tg.hx = 0.24;
        break;
      case 'karate':
        tg.arx = -1.45 + s(12, 0.25);
        tg.elR = -0.2;
        tg.alx = -0.8;
        tg.elL = -0.75;
        tg.alz = -0.55;
        tg.twist = 0.48 + s(12, 0.18);
        tg.lean = -0.08;
        browFurrow = 0.25;
        break;
      case 'look':
        tg.hy += s(1.6, 0.85);
        tg.hx = c(1.2, 0.08);
        browLift = 0.01;
        break;
      case 'think':
        tg.arx = -1.25;
        tg.arz = -0.25;
        tg.elR = -1.05;
        tg.alx = -0.55;
        tg.alz = 0.45;
        tg.elL = -0.7;
        tg.hx = 0.1;
        tg.hz = 0.07;
        browFurrow = 0.15;
        break;
      case 'crossarms':
        tg.alx = -0.72;
        tg.alz = 0.58;
        tg.elL = -0.85;
        tg.arx = -0.72;
        tg.arz = -0.58;
        tg.elR = -0.85;
        browFurrow = 0.14;
        break;
      case 'keys':
        tg.alx = -0.82 + s(7, 0.22);
        tg.arx = -0.82 - s(7, 0.22);
        tg.elL = -0.6 + c(7, 0.15);
        tg.elR = -0.6 - c(7, 0.15);
        tg.hx = s(3.5, 0.14);
        tg.twist = s(3.5, 0.14);
        tg.sway = c(3.5, 0.03);
        break;
      default:
        break;
    }

    if (state.carry || state.chili) {
      tg.alx = -0.75;
      tg.arx = -0.75;
      tg.elL = -0.65;
      tg.elR = -0.65;
      tg.alz = 0.16;
      tg.arz = -0.16;
    }

    // Dynamic held prop visibility
    props.paper.visible = !!state.carry && !state.chili;
    props.chiliPot.visible = !!state.chili;
    props.mug.visible = state.action === 'drink' && !state.carry && !state.chili;
    props.phone.visible = state.action === 'phone' && !state.carry && !state.chili;
    props.pen.visible = state.action === 'write' && !state.carry && !state.chili;
    props.pad.visible = state.action === 'write' && (state.pose !== 'sit' || key === 'stanley') && !state.carry && !state.chili;
    props.knitting.visible = state.action === 'knit' && !state.carry;
    props.banjo.visible = state.action === 'sing' && key === 'andy' && !state.carry;

    const k = 1 - Math.exp(-dt * 14);
    for (const key2 of Object.keys(cur)) cur[key2] += (tg[key2] - cur[key2]) * k;

    legL.hip.rotation.x = cur.legL;
    legR.hip.rotation.x = cur.legR;
    legL.knee.rotation.x = cur.kneeL;
    legR.knee.rotation.x = cur.kneeR;

    armL.shoulder.rotation.set(cur.alx, 0, cur.alz);
    armL.elbow.rotation.x = cur.elL;
    armR.shoulder.rotation.set(cur.arx, 0, cur.arz);
    armR.elbow.rotation.x = cur.elR;

    head.rotation.set(cur.hx, Math.max(-1.3, Math.min(1.3, cur.hy)), cur.hz);
    rig.position.y = cur.rigY + (state.jump || 0);
    rig.position.x = cur.sway;
    upper.rotation.set(cur.lean, cur.twist, -cur.sway * 0.7);
    upper.scale.y = 1 + Math.sin(t * 1.8 + seed) * 0.013;

    // Eye blinking & subtle pupil tracking
    const blink = (t + seed) % 4.1 < 0.13 || state.action === 'sleep';
    for (const e of face.eyes) e.scale.y = blink ? 0.1 : 1;
    const pupilShift = Math.max(-0.01, Math.min(0.01, cur.hy * 0.012));
    for (const p of face.pupils) p.position.x = pupilShift;

    // Eyebrow expression animation
    for (const bm of face.browMeshes) {
      bm.position.y = bm.userData.baseY + browLift - browFurrow * 0.04;
      bm.rotation.z = bm.userData.baseTilt + (bm.userData.sx < 0 ? -browFurrow : browFurrow);
    }

    // Talking lip animation
    face.mouth.scale.y = state.talking ? 1 + Math.abs(Math.sin(t * 18)) * 1.85 : 1;
    face.mouth.scale.x = state.talking ? 0.92 + Math.abs(Math.cos(t * 15)) * 0.22 : 1;
  }

  return {
    root,
    key,
    update,
    headHeight: (LEG_H + TORSO_H + 0.025 + HEAD_H + 0.1) * look.build.h,
    setStatus(status) {
      const color = STATUS_COLORS[status];
      ring.visible = !!color;
      if (color) ring.material.color.set(color);
    },
    setHighlight(on) {
      halo.visible = on;
    },
  };
}
