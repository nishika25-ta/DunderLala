// Builds the 3D office from the floor plan: floors, walls, windows, doors, desks, furniture,
// signature character props, and dynamic animated environment props.
// Static geometry is merged per material via Batcher so the building renders in a handful of draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GX, GY, ROOMS, WALLS, DESKS, RECEPTION, FURNITURE, SEATS, seatFor } from './layout.js';
import { CAST } from './cast.js';

const WALL_H = 2.5;
const LOW_H = 1.15;
const DESK_H = 0.62;
const WOOD = '#b9895a';
const DARK_WOOD = '#7a573a';

class Batcher {
  constructor() {
    this.groups = new Map();
  }

  add(geom, color, opts = {}) {
    const id = `${color}|${opts.opacity || 1}|${opts.emissive || ''}|${opts.rough ?? 0.88}|${opts.metal ?? 0}`;
    if (!this.groups.has(id)) this.groups.set(id, { color, opts, list: [] });
    this.groups.get(id).list.push(geom.index ? geom.toNonIndexed() : geom);
  }

  /** Axis-aligned box. x, z = min corner on the floor; base = height of its underside. */
  box(x, z, base, w, d, h, color, opts) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x + w / 2, base + h / 2, z + d / 2);
    this.add(g, color, opts);
  }

  cyl(cx, cz, base, r, h, color, opts, seg = 16) {
    const g = new THREE.CylinderGeometry(r, r, h, seg);
    g.translate(cx, base + h / 2, cz);
    this.add(g, color, opts);
  }

  cone(cx, cz, base, r, h, color, opts, seg = 14) {
    const g = new THREE.ConeGeometry(r, h, seg);
    g.translate(cx, base + h / 2, cz);
    this.add(g, color, opts);
  }

  ball(cx, cz, cy, r, color, opts) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.translate(cx, cy, cz);
    this.add(g, color, opts);
  }

  /** Builder for a piece placed at (x, z) and turned by rot; local +z is its front. */
  at(x, z, rot) {
    return {
      box: (lx, lz, base, w, d, h, color, opts) => {
        const g = new THREE.BoxGeometry(w, h, d);
        g.translate(lx, base + h / 2, lz);
        g.rotateY(rot);
        g.translate(x, 0, z);
        this.add(g, color, opts);
      },
      cyl: (lx, lz, base, r, h, color, opts, seg = 14) => {
        const g = new THREE.CylinderGeometry(r, r, h, seg);
        g.translate(lx, base + h / 2, lz);
        g.rotateY(rot);
        g.translate(x, 0, z);
        this.add(g, color, opts);
      },
      ball: (lx, lz, ly, r, color, opts) => {
        const g = new THREE.IcosahedronGeometry(r, 1);
        g.translate(lx, ly, lz);
        g.rotateY(rot);
        g.translate(x, 0, z);
        this.add(g, color, opts);
      },
    };
  }

  build(parent, { shadow = true, fade = false } = {}) {
    const meshes = [];
    for (const { color, opts, list } of this.groups.values()) {
      const material = new THREE.MeshStandardMaterial({
        color,
        roughness: opts.rough === undefined ? 0.88 : opts.rough,
        metalness: opts.metal === undefined ? 0 : opts.metal,
        transparent: !!opts.opacity || fade,
        opacity: opts.opacity || 1,
        emissive: opts.emissive || '#000000',
        emissiveIntensity: opts.emissive ? (opts.emissiveIntensity ?? 1) : 0,
        depthWrite: !opts.opacity,
      });
      material.userData.baseOpacity = opts.opacity || 1;
      const mesh = new THREE.Mesh(mergeGeometries(list), material);
      mesh.castShadow = shadow && !opts.opacity;
      mesh.receiveShadow = true;
      parent.add(mesh);
      meshes.push(mesh);
    }
    return meshes;
  }
}

function shade(hex, amt) {
  const c = new THREE.Color(hex);
  return `#${(amt < 0 ? c.multiplyScalar(1 + amt) : c.lerp(new THREE.Color('#ffffff'), amt)).getHexString()}`;
}

// ------------------------------------------------------------------ floors

const FLOORS = {
  bullpen: ['carpet', '#5b6883', '#54617a'],
  michael: ['carpet', '#76685c', '#6e6054'],
  conference: ['carpet', '#5f726c', '#586a65'],
  break: ['tile', '#dfd9c9', '#cfc8b6'],
  kitchen: ['tile', '#e2dccf', '#d1cab9'],
  closet: ['carpet', '#697080', '#636a7a'],
  mens: ['tile', '#c9dae2', '#bbcdd6'],
  womens: ['tile', '#e6d1da', '#dac3cd'],
  darryl: ['carpet', '#6d7265', '#666b5e'],
  annex: ['carpet', '#606b88', '#596480'],
};

function floorTexture(kind, c1, c2) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = c1;
  g.fillRect(0, 0, size, size);
  g.fillStyle = c2;
  g.fillRect(0, 0, size / 2, size / 2);
  g.fillRect(size / 2, size / 2, size / 2, size / 2);

  if (kind === 'tile') {
    // subtle ceramic speckle & sheen variation
    for (let i = 0; i < 450; i++) {
      g.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(90,80,65,0.05)';
      g.fillRect((i * 53) % size, (i * 97) % size, 3, 3);
    }
    g.strokeStyle = 'rgba(85,78,66,0.38)';
    g.lineWidth = 3;
    for (const p of [0, size / 2, size]) {
      g.beginPath();
      g.moveTo(p, 0);
      g.lineTo(p, size);
      g.moveTo(0, p);
      g.lineTo(size, p);
      g.stroke();
    }
    // inner tile highlight bevel
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.lineWidth = 1;
    g.strokeRect(3, 3, size / 2 - 6, size / 2 - 6);
    g.strokeRect(size / 2 + 3, size / 2 + 3, size / 2 - 6, size / 2 - 6);
  } else if (kind === 'carpet') {
    // realistic commercial loop-pile carpet weave + subtle tile seam
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.055)' : i % 2 ? 'rgba(0,0,0,0.065)' : 'rgba(200,210,230,0.04)';
      const x = (i * 41) % size;
      const y = (i * 107) % size;
      g.fillRect(x, y, i % 2 ? 3 : 2, i % 2 ? 2 : 3);
    }
    g.strokeStyle = 'rgba(0,0,0,0.08)';
    g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, size / 2 - 1, size / 2 - 1);
    g.strokeRect(size / 2 + 0.5, size / 2 + 0.5, size / 2 - 1, size / 2 - 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addFloor(parent, x, z, w, d, key, lift) {
  const [kind, c1, c2] = FLOORS[key];
  const tex = floorTexture(kind, c1, c2);
  tex.repeat.set(w / 2, d / 2);
  const geo = new THREE.PlaneGeometry(w, d);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: tex,
      roughness: kind === 'tile' ? 0.72 : 0.94,
      metalness: kind === 'tile' ? 0.05 : 0,
    }),
  );
  mesh.position.set(x + w / 2, lift, z + d / 2);
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function textPlane(text, { size = 0.34, color = '#ffffff', opacity = 0.5, weight = 700, bg = null } = {}) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = `${weight} 64px Inter, system-ui, sans-serif`;
  g.font = font;
  c.width = Math.ceil(g.measureText(text).width) + 28;
  c.height = 88;
  const g2 = c.getContext('2d');
  if (bg) {
    g2.fillStyle = bg;
    g2.fillRect(0, 0, c.width, c.height);
  }
  g2.font = font;
  g2.fillStyle = color;
  g2.textBaseline = 'middle';
  g2.fillText(text, 14, 46);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const w = (c.width / c.height) * size;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, size),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false }),
  );
  mesh.userData.width = w;
  return mesh;
}

// ------------------------------------------------------------------ outer walls (fade when the camera is behind them)

const BACK_WINDOWS = [[4.4, 6.15], [8.2, 10.2], [10.6, 12.6], [22.6, 25.4]];
const SIDE_WINDOWS = [[6.7, 8.5], [10.5, 12.3], [12.8, 14.6]];

function buildOuterWalls(scene) {
  const T = 0.16;
  const wallColor = '#e6e3d8';
  const skyMats = [];
  const walls = [];

  const make = (name, normal, center, fill) => {
    const grp = new THREE.Group();
    scene.add(grp);
    const B = new Batcher();
    const sky = new THREE.MeshBasicMaterial({ color: '#8fc7ee', transparent: true });
    skyMats.push(sky);
    const glass = (geo) => {
      const m = new THREE.Mesh(geo, sky);
      grp.add(m);
    };
    fill(B, glass, grp);
    const meshes = B.build(grp, { fade: true });
    walls.push({ name, normal: new THREE.Vector3(...normal), center: new THREE.Vector3(...center), group: grp, mats: [...meshes.map((m) => m.material), sky], alpha: 1 });
  };

  // Detailed window with frame, sill, radiator heater underneath, and Venetian blinds with pull cord
  const windowX = (B, glass, a, b, zFace, dir) => {
    const w = b - a;
    const zOff = dir > 0 ? 0 : -0.05;
    B.box(a - 0.08, zFace + zOff, 0.82, w + 0.16, 0.05, 1.36, '#f6f6f0');
    // Window sill ledge
    B.box(a - 0.1, zFace + (dir > 0 ? 0.01 : -0.07), 0.78, w + 0.2, 0.07, 0.04, '#dcdad0');
    // Baseboard radiator unit under window
    B.box(a + 0.1, zFace + (dir > 0 ? 0.01 : -0.06), 0.14, w - 0.2, 0.05, 0.45, '#d5d3c8');
    for (let r = 0; r < 4; r++) {
      B.box(a + 0.14, zFace + (dir > 0 ? 0.055 : -0.065), 0.22 + r * 0.09, w - 0.28, 0.01, 0.02, '#9fa29a');
    }
    const g = new THREE.PlaneGeometry(w, 1.2);
    if (dir < 0) g.rotateY(Math.PI);
    g.translate((a + b) / 2, 1.5, zFace + dir * 0.055);
    glass(g);
    // Venetian blind headrail + slats + vertical ladder strings
    B.box(a - 0.02, zFace + (dir > 0 ? 0.045 : -0.075), 2.02, w + 0.04, 0.035, 0.06, '#e8e8e2');
    for (let k = 0; k < 5; k++) {
      B.box(a + 0.02, zFace + (dir > 0 ? 0.05 : -0.07), 1.96 - k * 0.085, w - 0.04, 0.022, 0.038, '#fbfbf7');
    }
    B.box((a + b) / 2 - 0.02, zFace + (dir > 0 ? 0.05 : -0.07), 0.9, 0.04, 0.02, 1.2, '#f6f6f0');
  };

  const windowZ = (B, glass, a, b, xFace, dir) => {
    const d = b - a;
    const xOff = dir > 0 ? 0 : -0.05;
    B.box(xFace + xOff, a - 0.08, 0.82, 0.05, d + 0.16, 1.36, '#f6f6f0');
    // Window sill ledge
    B.box(xFace + (dir > 0 ? 0.01 : -0.07), a - 0.1, 0.78, 0.07, d + 0.2, 0.04, '#dcdad0');
    // Radiator unit under window
    B.box(xFace + (dir > 0 ? 0.01 : -0.06), a + 0.1, 0.14, 0.05, d - 0.2, 0.45, '#d5d3c8');
    const g = new THREE.PlaneGeometry(d, 1.2);
    g.rotateY(dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    g.translate(xFace + dir * 0.055, 1.5, (a + b) / 2);
    glass(g);
    B.box(xFace + (dir > 0 ? 0.045 : -0.075), a - 0.02, 2.02, 0.035, d + 0.04, 0.06, '#e8e8e2');
    for (let k = 0; k < 5; k++) {
      B.box(xFace + (dir > 0 ? 0.05 : -0.07), a + 0.02, 1.96 - k * 0.085, 0.022, d - 0.04, 0.038, '#fbfbf7');
    }
    B.box(xFace + (dir > 0 ? 0.05 : -0.07), (a + b) / 2 - 0.02, 0.9, 0.02, 0.04, 1.2, '#f6f6f0');
  };

  make('north', [0, 0, -1], [GX / 2, 1, 0], (B, glass, grp) => {
    B.box(-T, -T, 0, GX + 2 * T, T, WALL_H, wallColor);
    B.box(0, 0, 0, GX, 0.035, 0.12, '#9a9c93'); // baseboard
    B.box(0, 0, WALL_H - 0.06, GX, 0.04, 0.06, '#d4d1c5'); // crown trim
    for (const [a, b] of BACK_WINDOWS) windowX(B, glass, a, b, 0, 1);

    // Michael's "World's Best Boss" & Seiko timepiece certificate on north wall above NE credenza (x = 6.6..6.94)
    B.box(6.6, 0, 1.35, 0.34, 0.03, 0.42, '#3a2a22');
    B.box(6.63, 0.015, 1.38, 0.28, 0.022, 0.36, '#fbfaf2');
    B.box(6.69, 0.025, 1.48, 0.16, 0.015, 0.05, '#d4af37');

    // Framed real photograph of The Office Scranton employee group under the clock (x = 13.05..14.45, y = 0.88..1.88)
    B.box(13.05, 0, 0.88, 1.4, 0.04, 1.0, '#2c221b'); // dark walnut frame
    B.box(13.1, 0.015, 0.93, 1.3, 0.032, 0.9, '#fbfaf4'); // white mat board
    // Optional: the photo is not in the repository. Without it the frame shows an empty mat.
    const castPhotoTex = new THREE.TextureLoader().load('office-cast.jpg', undefined, undefined, () => {
      castPhotoMesh.visible = false;
    });
    castPhotoTex.colorSpace = THREE.SRGBColorSpace;
    const castPhotoMat = new THREE.MeshBasicMaterial({ map: castPhotoTex, transparent: true });
    castPhotoMat.userData.baseOpacity = 1;
    const castPhotoMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.82), castPhotoMat);
    castPhotoMesh.position.set(13.75, 1.38, 0.052);
    grp.add(castPhotoMesh);

    // Company sign over the entrance area with backplate plaque
    B.box(0.45, 0, 1.48, 2.1, 0.03, 0.65, '#1d2740');
    B.box(0.48, 0.01, 1.51, 2.04, 0.025, 0.59, '#f4f2ea');
    const sign = textPlane('DUNDER MIFFLIN', { size: 0.28, color: '#1d2740', opacity: 1, weight: 800 });
    sign.position.set(1.5, 1.88, 0.04);
    grp.add(sign);
    const sub = textPlane('PAPER COMPANY · SCRANTON', { size: 0.13, color: '#4d5b78', opacity: 1, weight: 700 });
    sub.position.set(1.5, 1.64, 0.04);
    grp.add(sub);

    // Pam's Mural & "PAM GALLERY" header along the north wall (x 14.8..19.3)
    const mx = 14.85;
    const my = 0.64;
    const mw = 4.35;
    const mh = 1.24;
    // Wooden mural border frame & gallery lighting rail
    B.box(mx - 0.06, 0, my - 0.06, mw + 0.12, 0.04, mh + 0.12, '#5a3f28');
    B.box(mx - 0.02, 0.015, my - 0.02, mw + 0.04, 0.03, mh + 0.04, '#fbfaf4');
    for (const lx of [15.4, 16.5, 17.55, 18.65]) {
      B.box(lx - 0.18, 0, my + mh + 0.1, 0.36, 0.09, 0.035, '#c8a962', { metal: 0.5, rough: 0.3 });
    }
    // High-resolution painted canvas texture for Pam's Scranton Mural ("The History of Paper & Us")
    const muralCanvas = document.createElement('canvas');
    muralCanvas.width = 1024;
    muralCanvas.height = 300;
    const mg = muralCanvas.getContext('2d');
    // 1) Golden-blue watercolor sky gradient
    const skyGrad = mg.createLinearGradient(0, 0, 1024, 220);
    skyGrad.addColorStop(0, '#6ba8d8');
    skyGrad.addColorStop(0.45, '#9ed0f0');
    skyGrad.addColorStop(0.78, '#f7d794');
    skyGrad.addColorStop(1, '#f3a683');
    mg.fillStyle = skyGrad;
    mg.fillRect(0, 0, 1024, 300);
    // Warm sun & soft sunburst rays
    mg.fillStyle = 'rgba(255, 243, 160, 0.85)';
    mg.beginPath();
    mg.arc(820, 74, 42, 0, Math.PI * 2);
    mg.fill();
    mg.fillStyle = 'rgba(255, 255, 255, 0.55)';
    for (const [cx, cy, r] of [[180, 58, 28], [210, 52, 34], [242, 60, 24], [520, 48, 30], [555, 44, 36], [588, 52, 26]]) {
      mg.beginPath();
      mg.arc(cx, cy, r, 0, Math.PI * 2);
      mg.fill();
    }
    // 2) Rolling Pocono mountains & green Pennsylvania hills
    mg.fillStyle = '#5c8478';
    mg.beginPath();
    mg.moveTo(0, 210);
    mg.quadraticCurveTo(180, 125, 380, 185);
    mg.quadraticCurveTo(580, 115, 790, 180);
    mg.quadraticCurveTo(920, 135, 1024, 175);
    mg.lineTo(1024, 300);
    mg.lineTo(0, 300);
    mg.fill();
    mg.fillStyle = '#4e8c57';
    mg.beginPath();
    mg.moveTo(0, 225);
    mg.quadraticCurveTo(260, 168, 520, 215);
    mg.quadraticCurveTo(780, 170, 1024, 218);
    mg.lineTo(1024, 300);
    mg.lineTo(0, 300);
    mg.fill();
    // 3) Left side: Pine & birch trees ("Where Paper Begins")
    for (const [tx, ty, th] of [[48, 225, 85], [88, 232, 96], [132, 228, 78], [172, 235, 88]]) {
      mg.fillStyle = '#5c4033';
      mg.fillRect(tx - 5, ty - 24, 10, 28);
      mg.fillStyle = '#2e6f40';
      mg.beginPath();
      mg.arc(tx, ty - 42, th * 0.34, 0, Math.PI * 2);
      mg.fill();
      mg.fillStyle = '#449456';
      mg.beginPath();
      mg.arc(tx + 8, ty - 48, th * 0.25, 0, Math.PI * 2);
      mg.fill();
    }
    // 4) Center: Dunder Mifflin Scranton Business Park building & parking lot
    mg.fillStyle = '#626875';
    mg.fillRect(280, 236, 460, 64);
    mg.fillStyle = '#dad6cb';
    mg.fillRect(355, 132, 280, 108);
    mg.fillStyle = '#b8b3a6';
    mg.fillRect(348, 124, 294, 12);
    // Peaked roof tower on building
    mg.beginPath();
    mg.moveTo(410, 124);
    mg.lineTo(445, 92);
    mg.lineTo(480, 124);
    mg.fill();
    // Building windows
    mg.fillStyle = '#5a94c8';
    for (let wx = 374; wx < 615; wx += 38) {
      mg.fillRect(wx, 146, 24, 22);
      mg.fillRect(wx, 182, 24, 22);
    }
    // Entrance awning
    mg.fillStyle = '#3a4a68';
    mg.fillRect(432, 206, 36, 34);
    // 5) Swirling white paper sheets & paper airplanes flying from the trees across the building toward the sunset
    mg.fillStyle = '#fbfaf4';
    for (const [px, py, rot] of [[210, 145, -0.3], [265, 118, -0.2], [320, 96, -0.1], [540, 82, 0.15], [665, 104, 0.22], [745, 125, 0.1]]) {
      mg.save();
      mg.translate(px, py);
      mg.rotate(rot);
      mg.fillRect(-16, -11, 32, 22);
      mg.strokeStyle = '#6fa8dc';
      mg.lineWidth = 2;
      mg.strokeRect(-16, -11, 32, 22);
      mg.restore();
    }
    // 6) Right side: Iconic Scranton branch tributes (Blue-green teapot, Gold Dundie trophy, Cast silhouettes)
    // Teapot emblem
    mg.fillStyle = '#5fa8aa';
    mg.beginPath();
    mg.arc(835, 212, 26, 0, Math.PI * 2);
    mg.fill();
    // Gold Dundie trophy
    mg.fillStyle = '#e8c13a';
    mg.fillRect(910, 175, 14, 48);
    mg.beginPath();
    mg.arc(917, 164, 11, 0, Math.PI * 2);
    mg.fill();
    mg.fillStyle = '#3a2a22';
    mg.fillRect(900, 223, 34, 14);
    // Foreground grass & flowers border
    mg.fillStyle = '#386b42';
    mg.fillRect(0, 282, 1024, 18);

    const muralTex = new THREE.CanvasTexture(muralCanvas);
    muralTex.colorSpace = THREE.SRGBColorSpace;
    const muralMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(mw, mh),
      new THREE.MeshStandardMaterial({ map: muralTex, roughness: 0.75 }),
    );
    muralMesh.position.set(mx + mw / 2, my + mh / 2, 0.048);
    grp.add(muralMesh);

    // Prominent "PAM GALLERY" header plaque mounted above the mural
    B.box(16.05, 0, 2.02, 2.0, 0.035, 0.32, '#2b241e');
    B.box(16.09, 0.012, 2.05, 1.92, 0.03, 0.26, '#fbfaf4');
    const galTitle = textPlane('PAM GALLERY', { size: 0.2, color: '#2b241e', opacity: 1, weight: 800 });
    galTitle.position.set(17.05, 2.18, 0.048);
    grp.add(galTitle);
  });

  make('west', [-1, 0, 0], [0, 1, GY / 2], (B, glass) => {
    B.box(-T, 0, 0, T, GY, WALL_H, shade(wallColor, -0.06));
    B.box(0, 0, 0, 0.035, GY, 0.12, '#8c8e86');
    B.box(0, 0, WALL_H - 0.06, 0.04, GY, 0.06, '#cac7bc');
    for (const [a, b] of SIDE_WINDOWS) windowZ(B, glass, a, b, 0, 1);
    // Entrance door with frosted window insert, door closer & glowing EXIT sign
    B.box(0, 0.55, 0, 0.05, 1.3, 2.05, '#5c4630');
    B.box(0.03, 0.62, 0, 0.04, 1.16, 1.95, '#86674a');
    B.box(0.055, 0.88, 1.15, 0.02, 0.64, 0.6, '#c4e6f6', { opacity: 0.45, rough: 0.2 });
    B.box(0.06, 1.55, 0.95, 0.03, 0.06, 0.12, '#d7c48a', { metal: 0.5, rough: 0.3 });
    // Illuminated red EXIT sign above main entrance
    B.box(0.02, 0.95, 2.14, 0.05, 0.48, 0.2, '#f4f4f0');
    B.box(0.05, 0.99, 2.17, 0.025, 0.4, 0.14, '#e02f38', { emissive: '#ff3038', emissiveIntensity: 0.9 });

    // Framed picture above the waiting couch & cork noticeboard by reception
    B.box(0, 3.6, 1.25, 0.04, 1.4, 0.85, '#3a3a44');
    B.box(0.03, 3.68, 1.32, 0.02, 1.24, 0.71, '#d9a441');
    B.box(0.045, 3.85, 1.44, 0.015, 0.9, 0.42, '#5c8a72');
    B.box(0, 8.95, 1.05, 0.04, 1.1, 0.9, '#9a7850');
    [['#fbfaf4', 0.12, 0.5], ['#f2c12e', 0.5, 0.52], ['#8fc7ee', 0.78, 0.2], ['#e2479f', 0.2, 0.12], ['#fbfaf4', 0.6, 0.1], ['#45cf86', 0.38, 0.28]].forEach(([c, u, v]) => {
      B.box(0.04, 9.0 + u, 1.1 + v, 0.012, 0.22, 0.26, c);
    });
  });

  make('south', [0, 0, 1], [GX / 2, 1, GY], (B, glass) => {
    B.box(-T, GY, 0, GX + 2 * T, T, WALL_H, wallColor);
    B.box(0, GY - 0.035, 0, GX, 0.035, 0.12, '#9a9c93');
    // Exterior windows on the bullpen south wall only (the Annex south wall in the TV show is an interior/solid cubicle wall)
    for (const [a, b] of [[1.5, 4.5], [5.5, 8.5]]) windowX(B, glass, a, b, GY, -1);
    // South annex hallway door at x = 19.6..20.65 (matching blueprint)
    B.box(19.6, GY - 0.05, 0, 1.05, 0.05, 2.05, '#5c4630');
    B.box(19.66, GY - 0.04, 0, 0.93, 0.04, 1.95, '#86674a');
    B.box(20.42, GY - 0.06, 0.95, 0.06, 0.03, 0.12, '#d7c48a', { metal: 0.5, rough: 0.3 });
    // Kelly's cubicle south wall: overhead flip-up cubicle storage bin + fabric tackboard with pink pop-culture posters
    B.box(23.65, GY - 0.32, 1.38, 2.22, 0.3, 0.34, '#b8b4a6'); // overhead cubicle bin
    B.box(23.67, GY - 0.33, 1.4, 1.06, 0.02, 0.3, '#a4a092'); // left flip door
    B.box(24.78, GY - 0.33, 1.4, 1.06, 0.02, 0.3, '#a4a092'); // right flip door
    B.box(23.65, GY - 0.04, 0.72, 2.22, 0.03, 0.62, '#c89eb4'); // Kelly's pink fabric tackboard
    [['#e4489f', 23.8, 0.88, 0.28, 0.34], ['#fbfaf4', 24.18, 0.92, 0.24, 0.28], ['#f48fc4', 24.52, 0.85, 0.32, 0.36], ['#f2c12e', 24.95, 0.96, 0.2, 0.22], ['#8fc7ee', 25.25, 0.88, 0.26, 0.32]].forEach(([col, px, py, pw, ph]) => {
      B.box(px, GY - 0.05, py, pw, 0.015, ph, col);
    });
    // Framed Dunder Mifflin posters above the south annex lateral filing cabinets
    B.box(21.55, GY - 0.04, 1.15, 0.72, 0.03, 0.54, '#3b3f4a');
    B.box(21.6, GY - 0.05, 1.2, 0.62, 0.015, 0.44, '#e8e4d8');
    B.box(22.5, GY - 0.04, 1.15, 0.72, 0.03, 0.54, '#3b3f4a');
    B.box(22.55, GY - 0.05, 1.2, 0.62, 0.015, 0.44, '#d9e4f0');
  });

  make('east', [1, 0, 0], [GX, 1, GY / 2], (B) => {
    B.box(GX, 0, 0, T, GY, WALL_H, shade(wallColor, -0.06));
    B.box(GX - 0.035, 0, 0, 0.035, GY, 0.12, '#8c8e86');
    // Toby's HR workstation wall: overhead cubicle binder cabinets + HR compliance corkboard
    B.box(GX - 0.32, 9.48, 1.4, 0.3, 2.4, 0.34, '#b8b4a6'); // Toby's overhead binder bin
    B.box(GX - 0.33, 9.52, 1.42, 0.02, 1.14, 0.3, '#a29e90');
    B.box(GX - 0.33, 10.71, 1.42, 0.02, 1.14, 0.3, '#a29e90');
    B.box(GX - 0.04, 9.55, 0.74, 0.03, 2.25, 0.6, '#9a7b56'); // HR corkboard
    [['#fbfaf4', 9.7, 0.86, 0.32, 0.38], ['#d8e2dc', 10.15, 0.9, 0.28, 0.32], ['#fbfaf4', 10.55, 0.84, 0.36, 0.4], ['#e8d8a8', 11.05, 0.92, 0.24, 0.26], ['#fbfaf4', 11.4, 0.88, 0.28, 0.34]].forEach(([col, pz, py, pd, ph]) => {
      B.box(GX - 0.05, pz, py, 0.015, pd, ph, col);
    });
    // Kelly's east wall pinboard & fashion calendar
    B.box(GX - 0.04, 13.3, 0.95, 0.03, 1.5, 0.7, '#d8b4c8');
    B.box(GX - 0.05, 13.5, 1.08, 0.015, 0.45, 0.48, '#fbfaf4');
    B.box(GX - 0.05, 14.1, 1.05, 0.015, 0.5, 0.52, '#f48fc4');
  });

  return { walls, skyMats };
}

// ------------------------------------------------------------------ interior walls, doors & cubicle partitions

function addDoorFrame(B, x, z, axis, openAngle = 0.35, hasGlass = false, plaqueColor = null) {
  const H = 1.92;
  const W = 0.88;
  // Door jamb posts + top lintel
  if (axis === 'h') {
    B.box(x - 0.04, z - 0.07, 0, 0.07, 0.14, H + 0.06, '#7a573a');
    B.box(x + W + 0.04, z - 0.07, 0, 0.07, 0.14, H + 0.06, '#7a573a');
    B.box(x - 0.04, z - 0.07, H, W + 0.15, 0.14, 0.07, '#7a573a');
  } else {
    B.box(x - 0.07, z - 0.04, 0, 0.14, 0.07, H + 0.06, '#7a573a');
    B.box(x - 0.07, z + W + 0.04, 0, 0.14, 0.07, H + 0.06, '#7a573a');
    B.box(x - 0.07, z - 0.04, H, 0.14, W + 0.15, 0.07, '#7a573a');
  }
  // Slightly ajar wooden door leaf swung clear of the walking path
  const baseRot = axis === 'h' ? 0 : Math.PI / 2;
  const D = B.at(x, z, baseRot + openAngle);
  D.box(W / 2, 0, 0.01, W, 0.045, H - 0.02, '#9c7148');
  D.box(W / 2, 0, 0.16, W - 0.16, 0.055, 0.65, '#865f3b');
  if (hasGlass) {
    D.box(W / 2, 0, 1.0, W - 0.2, 0.055, 0.72, '#c4e6f6', { opacity: 0.35, rough: 0.2 });
  } else {
    D.box(W / 2, 0, 1.0, W - 0.16, 0.055, 0.72, '#865f3b');
  }
  // Brass door handle on both sides
  D.box(W - 0.1, 0, 0.92, 0.04, 0.1, 0.04, '#d4b872', { metal: 0.6, rough: 0.25 });
  if (plaqueColor) {
    D.box(W / 2, 0, 1.38, 0.22, 0.06, 0.16, plaqueColor);
  }
}

function addInteriorWalls(B, scene) {
  const T = 0.1;
  for (const w of WALLS) {
    const len = w.to - w.from;
    const [x, z, ww, dd] = w.axis === 'h' ? [w.from, w.at - T / 2, len, T] : [w.at - T / 2, w.from, T, len];
    if (w.kind === 'glass') {
      // Base knee-wall with wood baseboard
      B.box(x, z, 0, ww, dd, 0.34, '#cfd3d8');
      B.box(x - 0.01, z - 0.01, 0, ww + 0.02, dd + 0.02, 0.08, '#7a573a');
      // Clear glass window pane
      B.box(
        x + (w.axis === 'h' ? 0 : 0.03),
        z + (w.axis === 'h' ? 0.03 : 0),
        0.34,
        w.axis === 'h' ? ww : 0.04,
        w.axis === 'h' ? 0.04 : dd,
        1.56,
        '#c4e6f6',
        { opacity: 0.24, rough: 0.18 },
      );
      // Interior mini-blinds inside the office glass partitions
      for (let b = 0; b < 4; b++) {
        B.box(
          x + (w.axis === 'h' ? 0.04 : 0.035),
          z + (w.axis === 'h' ? 0.035 : 0.04),
          1.76 - b * 0.09,
          w.axis === 'h' ? Math.max(0.1, ww - 0.08) : 0.03,
          w.axis === 'h' ? 0.03 : Math.max(0.1, dd - 0.08),
          0.03,
          '#f4f4ee',
        );
      }
      // Top aluminum header & vertical mullions
      B.box(x, z, 1.9, ww, dd, 0.06, '#8f98a3', { metal: 0.3, rough: 0.4 });
      for (let s = 0; s <= len + 0.01; s += 1.5) {
        const t = Math.min(s, len - 0.06);
        if (w.axis === 'h') B.box(w.from + t, z, 0.34, 0.06, dd, 1.56, '#8f98a3');
        else B.box(x, w.from + t, 0.34, ww, 0.06, 1.56, '#8f98a3');
      }
    } else {
      // Room walls (Michael's office, conference room, kitchen, restrooms) match door/glass height (1.96);
      // all annex interior cubicle dividers (x >= 20.5) are waist-high (LOW_H = 1.15) with putty fabric & charcoal trim.
      const isCubicle = x >= 20.5;
      const wh = isCubicle ? LOW_H : 1.96;
      if (isCubicle) {
        B.box(x, z, 0, ww, dd, wh, '#b6b2a6', { rough: 0.92 });
        B.box(x - 0.008, z - 0.008, 0, ww + 0.016, dd + 0.016, 0.07, '#3b3f4a');
        B.box(x - 0.012, z - 0.012, wh, ww + 0.024, dd + 0.024, 0.04, '#3b3f4a', { metal: 0.35, rough: 0.45 });
        // Vertical metal panel join seams every ~1.1 tiles
        for (let s = 0; s <= len + 0.01; s += 1.15) {
          const t = Math.min(s, len - 0.03);
          if (w.axis === 'h') B.box(w.from + t, z - 0.006, 0.07, 0.03, dd + 0.012, wh - 0.07, '#3b3f4a');
          else B.box(x - 0.006, w.from + t, 0.07, ww + 0.012, 0.03, wh - 0.07, '#3b3f4a');
        }
      } else {
        B.box(x, z, 0, ww, dd, wh, '#e2dfd4');
        B.box(x - 0.008, z - 0.008, 0, ww + 0.016, dd + 0.016, 0.08, '#9a988e');
        B.box(x - 0.012, z - 0.012, wh, ww + 0.024, dd + 0.024, 0.045, DARK_WOOD);
      }
    }
  }

  // Interior observation window with blinds on the wall between the Break Room and the Annex (y = 6.0, x = 23.0..24.8)
  B.box(22.95, 5.93, 0.88, 1.9, 0.14, 0.94, '#8f98a3');
  B.box(23.02, 5.94, 0.94, 1.76, 0.12, 0.82, '#c4e6f6', { opacity: 0.28, rough: 0.18 });
  for (let b = 0; b < 4; b++) {
    B.box(23.05, 5.95, 1.66 - b * 0.12, 1.7, 0.04, 0.03, '#f4f4ee');
  }

  // ---- Pam's iconic watercolor painting of the Dunder Mifflin Scranton building ----
  // Mounted right outside Michael's office door on the wall pillar at (x = 7.0..7.5, z = 4.55)
  // where Michael proudly hung it in "Business School" (S3E17) and Pam took it down in the Finale.
  B.box(7.02, 4.54, 1.24, 0.46, 0.028, 0.38, '#5a3f28'); // wood frame
  B.box(7.05, 4.552, 1.27, 0.4, 0.022, 0.32, '#fbfaf4'); // white mat board
  B.box(7.08, 4.56, 1.3, 0.34, 0.018, 0.26, '#a8d1f0'); // watercolor sky
  B.box(7.08, 4.564, 1.3, 0.34, 0.018, 0.08, '#7a808c'); // parking lot asphalt
  B.box(7.13, 4.568, 1.38, 0.24, 0.018, 0.11, '#d8d5cc'); // Scranton Business Park building
  B.box(7.16, 4.57, 1.49, 0.08, 0.018, 0.04, '#b8b4a8'); // peaked roof turret
  for (const wx of [7.15, 7.21, 7.27, 7.32]) {
    B.box(wx, 4.573, 1.43, 0.035, 0.018, 0.032, '#5c96cc'); // upper office windows
    B.box(wx, 4.573, 1.39, 0.035, 0.018, 0.028, '#5c96cc'); // lower office windows
  }
  B.box(7.14, 4.573, 1.32, 0.05, 0.018, 0.024, '#c8323c'); // Pam's red car in lot
  B.box(7.28, 4.573, 1.32, 0.055, 0.018, 0.024, '#c4c8d0'); // Michael's silver Sebring
  B.box(7.36, 4.57, 1.51, 0.035, 0.018, 0.035, '#f4d35e'); // sun ("shadows from two directions")

  // ---- Andy's famous hole punch in the wall ("The Return", S3E14 — Rockin' Robin in the ceiling) ----
  // 1) On the wall right outside Michael's office door below Pam's painting (x = 7.25, z = 4.55, y = 0.88)
  B.box(7.18, 4.542, 0.82, 0.15, 0.022, 0.15, '#f5f4ee'); // jagged broken white drywall rim
  B.box(7.2, 4.546, 0.84, 0.11, 0.025, 0.11, '#16171f'); // deep dark punched hole cavity
  B.box(7.245, 4.55, 0.84, 0.022, 0.026, 0.11, '#8c6742'); // exposed wooden wall stud inside hole
  B.box(7.16, 4.548, 0.89, 0.04, 0.018, 0.008, '#7a7870'); // drywall crack left
  B.box(7.31, 4.548, 0.86, 0.04, 0.018, 0.008, '#7a7870'); // drywall crack right
  // Fallen white drywall plaster crumbs on the floor below the punch
  B.box(7.21, 4.58, 0.005, 0.03, 0.025, 0.015, '#f5f4ee');
  B.box(7.27, 4.6, 0.005, 0.022, 0.02, 0.012, '#f5f4ee');

  // 2) Also on the bullpen-facing kitchen hallway wall right across from Andy's desk (x = 13.44, z = 6.25, y = 1.02)
  B.box(13.438, 6.18, 0.96, 0.022, 0.15, 0.15, '#f5f4ee');
  B.box(13.434, 6.2, 0.98, 0.025, 0.11, 0.11, '#16171f');
  B.box(13.43, 6.245, 0.98, 0.026, 0.022, 0.11, '#8c6742');
  B.box(13.41, 6.21, 0.005, 0.025, 0.03, 0.015, '#f5f4ee');
  B.box(13.4, 6.27, 0.005, 0.02, 0.022, 0.012, '#f5f4ee');

  if (scene) {
    const holeNote1 = textPlane('sorry for the hole guys, andy', { size: 0.036, color: '#181310', opacity: 1, weight: 800 });
    holeNote1.position.set(7.26, 0.77, 4.568);
    scene.add(holeNote1);

    const holeNote2 = textPlane('sorry for the hole guys, andy', { size: 0.044, color: '#181310', opacity: 1, weight: 800 });
    holeNote2.rotation.y = -Math.PI / 2;
    holeNote2.position.set(13.42, 0.9, 6.255);
    scene.add(holeNote2);
  }

  // Realistic door frames & ajar doors at key room entrances (swung into wall corners so paths stay 100% clear)
  addDoorFrame(B, 0.82, 2.0, 'h', -1.35, true); // Entrance vestibule door swinging north into the vestibule
  addDoorFrame(B, 6.02, 4.5, 'h', -1.35, true); // Michael's office door
  addDoorFrame(B, 7.52, 4.5, 'h', 1.38, true); // Conference room door
  addDoorFrame(B, 22.0, 4.52, 'v', 1.35, true); // Break room door
  addDoorFrame(B, 13.5, 11.02, 'v', 1.4, false, '#4f8cff'); // Men's restroom door
  addDoorFrame(B, 19.5, 11.02, 'v', -1.4, false, '#e2479f'); // Women's restroom door
  addDoorFrame(B, 12.52, 13.0, 'h', -1.3, true); // Darryl's office door
  addDoorFrame(B, 19.5, 6.52, 'v', -1.32, true); // Kitchen-to-Annex door swinging into the Annex
  addDoorFrame(B, 15.32, 9.0, 'h', -1.38, false); // Ryan's closet door swinging north into the Kitchen (matching blueprint)
  addDoorFrame(B, 18.02, 9.0, 'h', -1.35, false); // Kitchen-to-restroom vestibule door (matching blueprint)

  // ---- Ryan's Closet Office ("St. Patrick's Day" S6E19 / "WUPHF.com" S7E9) ----
  // 1) Built-in narrow utility shelving along both the West (x = 14.86) and East (x = 16.5) walls of Ryan's closet
  for (const sy of [0.42, 0.88, 1.34]) {
    B.box(14.85, 9.08, sy, 0.24, 1.32, 0.03, '#7a573a'); // West shelf board
    B.box(16.5, 9.08, sy, 0.24, 1.32, 0.03, '#7a573a'); // East shelf board
  }
  // West shelf janitorial supplies: paper towel rolls, blue spray cleaner bottle, toilet paper packs & utility box
  B.cyl(14.97, 9.25, 0.45, 0.07, 0.22, '#fbfaf4');
  B.cyl(14.97, 9.45, 0.45, 0.07, 0.22, '#fbfaf4');
  B.cyl(14.97, 9.85, 0.45, 0.04, 0.18, '#2f8fd1'); // window cleaner spray bottle
  B.box(14.88, 10.05, 0.45, 0.18, 0.28, 0.22, '#c9ab7c');
  B.box(14.88, 9.2, 0.91, 0.18, 0.34, 0.24, '#e6e3da'); // bulk tissue pack
  B.cyl(14.97, 9.8, 0.91, 0.06, 0.16, '#4eb05b'); // cleanser canister
  B.box(14.88, 9.3, 1.37, 0.18, 0.42, 0.26, '#7cb4d8');
  // East shelf WUPHF.com startup supplies: bright orange WUPHF flyer stacks, swag boxes & spare binders
  B.box(16.53, 9.2, 0.45, 0.18, 0.36, 0.24, '#e86f2c'); // WUPHF.com orange swag box
  B.box(16.53, 9.75, 0.45, 0.18, 0.32, 0.14, '#f4c430'); // yellow flyer bundle
  B.box(16.53, 9.22, 0.91, 0.18, 0.3, 0.22, '#c9a679');
  B.box(16.53, 9.7, 0.91, 0.18, 0.38, 0.26, '#2f3b52');
  B.box(16.53, 9.3, 1.37, 0.18, 0.44, 0.24, '#e86f2c');
  // 2) Exposed vertical utility plumbing pipes & red shutoff valve on the back closet wall (z = 10.42)
  B.cyl(15.05, 10.41, 0, 0.024, 1.95, '#9aa2ad', { metal: 0.65, rough: 0.3 });
  B.cyl(15.05, 10.38, 1.12, 0.045, 0.02, '#c8323c'); // red plumbing valve wheel
  B.cyl(16.65, 10.41, 0, 0.02, 1.95, '#b87333', { metal: 0.6, rough: 0.35 }); // copper water pipe
  // 3) Taped "WUPHF.COM" orange & navy startup poster on the south back wall above Ryan's monitor
  B.box(15.48, 10.42, 1.18, 0.64, 0.02, 0.42, '#1d2740');
  B.box(15.52, 10.41, 1.22, 0.56, 0.015, 0.34, '#e86f2c');
  B.box(15.58, 10.405, 1.34, 0.44, 0.012, 0.1, '#fbfaf4');
  // 4) Hanging bare overhead pull-chain utility light bulb inside Ryan's closet
  B.cyl(15.8, 9.55, 1.95, 0.01, 0.38, '#2b2e38');
  B.ball(15.8, 9.55, 1.92, 0.045, '#fff4c8', { emissive: '#ffdf80', emissiveIntensity: 0.9 });
}

// ------------------------------------------------------------------ desks, chairs, monitors & signature props

const SEAT_ROT = { N: 0, S: Math.PI, W: Math.PI / 2, E: -Math.PI / 2 };
export const seatHeading = (side) => SEAT_ROT[side];

function addChair(B, seat, color = '#2b2e3a', tall = false) {
  const L = B.at(seat.x, seat.y, SEAT_ROT[seat.side]);
  // 5-star caster base + wheels
  L.cyl(0, 0, 0.04, 0.035, 0.25, '#303442', { metal: 0.5, rough: 0.35 });
  L.box(0, 0, 0.03, 0.46, 0.055, 0.03, '#303442', { metal: 0.5, rough: 0.35 });
  L.box(0, 0, 0.03, 0.055, 0.46, 0.03, '#303442', { metal: 0.5, rough: 0.35 });
  for (const [wx, wz] of [[-0.21, 0], [0.21, 0], [0, -0.21], [0, 0.21]]) {
    L.cyl(wx, wz, 0, 0.024, 0.03, '#181a20');
  }
  // Contoured seat cushion
  L.box(0, 0, 0.29, 0.44, 0.43, 0.065, color);
  // Armrests (L-brackets)
  for (const sx of [-1, 1]) {
    L.box(sx * 0.23, 0, 0.32, 0.03, 0.04, 0.16, '#2a2d38');
    L.box(sx * 0.23, 0.02, 0.47, 0.045, 0.24, 0.03, '#1e2028');
  }
  // Backrest spine + cushioned lumbar/headrest
  L.box(0, -0.21, 0.3, 0.05, 0.04, 0.22, '#2a2d38');
  L.box(0, -0.19, 0.38, 0.42, 0.06, tall ? 0.58 : 0.44, color);
  if (tall) {
    L.box(0, -0.185, 0.96, 0.32, 0.065, 0.12, shade(color, 0.06));
  }
}

function bodyColor(owner) {
  const look = CAST[owner];
  return look ? look.jacket || look.cardigan || look.top : '#d0d0d0';
}

function createMonitorTexture(owner) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = '#111927';
  g.fillRect(0, 0, 128, 80);
  // Top window bar
  g.fillStyle = '#1e2b42';
  g.fillRect(0, 0, 128, 12);
  g.fillStyle = '#ff5f56';
  g.fillRect(5, 4, 4, 4);
  g.fillStyle = '#ffbd2e';
  g.fillRect(12, 4, 4, 4);
  g.fillStyle = '#27c93f';
  g.fillRect(19, 4, 4, 4);
  // Sidebar
  g.fillStyle = '#162033';
  g.fillRect(0, 12, 26, 68);
  // Content lines / charts based on department
  const isAcct = ['angela', 'kevin', 'oscar'].includes(owner);
  if (isAcct) {
    // Spreadsheet grid
    g.strokeStyle = 'rgba(110, 195, 255, 0.25)';
    g.lineWidth = 1;
    for (let x = 32; x < 120; x += 22) g.strokeRect(x, 18, 20, 52);
    g.fillStyle = '#45cf86';
    g.fillRect(36, 48, 14, 18);
    g.fillStyle = '#4f8cff';
    g.fillRect(60, 36, 14, 30);
    g.fillStyle = '#f2c12e';
    g.fillRect(84, 28, 14, 38);
  } else {
    const cols = ['#56b6c2', '#98c379', '#e5c07b', '#61afef', '#c678dd'];
    for (let row = 0; row < 8; row++) {
      g.fillStyle = cols[(row + (owner ? owner.length : 0)) % cols.length];
      const indent = (row % 3) * 8;
      const len = 28 + ((row * 19) % 52);
      g.fillRect(32 + indent, 18 + row * 7, len, 3.5);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addDeskProps(B, d, dynamicProps) {
  const wide = d.w >= d.d;
  const span = Math.max(d.w, d.d);
  const cx = d.x + d.w / 2;
  const cz = d.y + d.d / 2;
  const p2 = wide ? [d.x + d.w - 0.26, cz] : [cx, d.y + d.d - 0.26];
  const top = DESK_H + 0.06;

  // Use desk-local rotated coordinates (facing the chair) so phone, notepad & mug are always oriented toward the seat
  const rot = SEAT_ROT[d.side] + Math.PI;
  const L = B.at(cx, cz, rot);
  const sideX = -(span / 2 - 0.26);
  // Multi-line office desk telephone + handset + glowing LCD screen
  L.box(sideX, -0.14, top, 0.18, 0.15, 0.045, '#252832');
  L.box(sideX - 0.04, -0.14, top + 0.045, 0.045, 0.13, 0.025, '#191b22');
  L.box(sideX + 0.03, -0.15, top + 0.045, 0.07, 0.05, 0.008, '#8fc7ee');
  // Coffee mug with dark coffee fill
  const mugCol = d.owner === 'michael' ? '#f7f7f2' : bodyColor(d.owner);
  L.cyl(sideX + 0.16, 0.05, top, 0.042, 0.095, mugCol, { rough: 0.4 });
  L.cyl(sideX + 0.16, 0.05, top + 0.088, 0.036, 0.01, '#3b2314');
  // Stack of Dunder Mifflin documents + pen facing the chair
  L.box(sideX - 0.01, 0.12, top, 0.2, 0.24, 0.025, '#f6f3ea');
  L.box(sideX + 0.05, 0.12, top + 0.025, 0.015, 0.12, 0.012, '#2f6fd1');

  // Under-desk wastebasket
  const binX = wide ? d.x + 0.18 : d.x + d.w - 0.22;
  const binZ = wide ? d.y + d.d - 0.22 : d.y + 0.18;
  B.cyl(binX, binZ, 0, 0.11, 0.28, '#4a5060');
  B.cyl(binX, binZ, 0.25, 0.09, 0.04, '#fbfaf4');

  const [x, z] = p2;
  const rightX = span / 2 - 0.28;
  switch (d.owner) {
    case 'michael':
      // Gleaming Dundie Trophy on marble plinth + miniature toy train
      B.box(x - 0.06, z - 0.06, top, 0.12, 0.12, 0.04, '#2b221e');
      B.box(x - 0.03, z - 0.03, top + 0.04, 0.06, 0.06, 0.17, '#e8c13a', { metal: 0.65, rough: 0.25 });
      B.ball(x, z, top + 0.24, 0.045, '#e8c13a', { metal: 0.65, rough: 0.25 });
      // Mini silver train car on desk
      B.box(x - 0.22, z + 0.12, top, 0.16, 0.05, 0.05, '#3b4252');
      B.cyl(x - 0.18, z + 0.145, top + 0.04, 0.025, 0.04, '#c8323c');
      break;
    case 'dwight': {
      // Beet jar + brass nameplate + animated bobblehead
      B.cyl(x + 0.06, z + 0.16, top, 0.055, 0.12, '#7d1e38', { opacity: 0.78, rough: 0.25 });
      B.cyl(x + 0.06, z + 0.16, top + 0.12, 0.048, 0.02, '#c8b88a', { metal: 0.4 });
      B.box(x - 0.06, z - 0.24, top, 0.14, 0.045, 0.045, '#5a3f28');
      B.box(x - 0.055, z - 0.235, top + 0.01, 0.13, 0.046, 0.028, '#d4af37', { metal: 0.5, rough: 0.3 });
      // Bobblehead body (static) + bobbling head (dynamic)
      B.cyl(x - 0.02, z, top, 0.045, 0.02, '#2b2e3a');
      B.box(x - 0.055, z - 0.03, top + 0.02, 0.075, 0.06, 0.085, '#d9b23c');
      const bhHead = new THREE.Mesh(
        new THREE.BoxGeometry(0.105, 0.095, 0.09),
        new THREE.MeshStandardMaterial({ color: '#f1c49d', roughness: 0.75 }),
      );
      bhHead.position.set(x - 0.018, top + 0.15, z);
      bhHead.castShadow = true;
      dynamicProps.bobbleheads.push({ mesh: bhHead, baseX: x - 0.018, baseY: top + 0.15, baseZ: z });
      break;
    }
    case 'jim':
      // Blue-green ceramic teapot with spout + pencil cup
      B.cyl(x, z, top, 0.075, 0.11, '#5fa8aa', { rough: 0.35 });
      B.ball(x, z, top + 0.12, 0.045, '#4b8f91', { rough: 0.35 });
      B.box(x + 0.07, z - 0.015, top + 0.04, 0.04, 0.03, 0.05, '#5fa8aa');
      B.cyl(x - 0.15, z + 0.08, top, 0.035, 0.09, '#5c4630');
      B.box(x - 0.15, z + 0.08, top + 0.09, 0.015, 0.015, 0.05, '#f2c12e');
      break;
    case 'pam':
      // Watercolor palette with colorful paint wells + brush jar
      B.box(x - 0.14, z - 0.12, top, 0.26, 0.18, 0.02, '#fbf3ea');
      [['#e03c44', -0.08, -0.06], ['#2f6fd1', -0.02, -0.06], ['#f2c12e', 0.04, -0.06], ['#3b9455', -0.08, 0.01], ['#9b51e0', -0.02, 0.01], ['#e87a34', 0.04, 0.01]].forEach(([col, ox, oz]) => {
        B.box(x + ox, z + oz, top + 0.02, 0.042, 0.042, 0.006, col);
      });
      B.cyl(x + 0.04, z + 0.15, top, 0.036, 0.1, '#7fb8d8', { opacity: 0.75, rough: 0.25 });
      B.box(x + 0.04, z + 0.15, top + 0.1, 0.014, 0.014, 0.06, '#8c6239');
      break;
    case 'angela':
      // Framed picture of Sprinkles + ceramic cat figurine
      B.box(x - 0.08, z - 0.02, top, 0.16, 0.025, 0.15, '#d4af37');
      B.box(x - 0.065, z + 0.002, top + 0.015, 0.13, 0.012, 0.12, '#f7e6ef');
      B.ball(x, z + 0.01, top + 0.07, 0.038, '#ffffff'); // fluffy white cat
      // Cat figurine
      B.cyl(x + 0.12, z + 0.06, top, 0.032, 0.07, '#f5f2eb');
      B.ball(x + 0.12, z + 0.06, top + 0.09, 0.028, '#f5f2eb');
      break;
    case 'oscar':
      // Financial ledger binders + desktop calculator
      B.box(x - 0.14, z - 0.1, top, 0.26, 0.19, 0.04, '#344055');
      B.box(x - 0.13, z - 0.09, top + 0.04, 0.24, 0.17, 0.035, '#5a3a42');
      B.box(x - 0.06, z + 0.12, top, 0.11, 0.14, 0.025, '#2b2e38');
      B.box(x - 0.05, z + 0.13, top + 0.025, 0.09, 0.035, 0.008, '#9fd6b8');
      break;
    case 'kevin':
      // Famous M&M candy jar with multi-colored candies + big adding machine
      B.cyl(x, z, top, 0.078, 0.15, '#cfe4f2', { opacity: 0.48, rough: 0.2 });
      B.cyl(x, z, top + 0.005, 0.066, 0.04, '#c8323c');
      B.cyl(x, z, top + 0.045, 0.066, 0.035, '#f2c12e');
      B.cyl(x, z, top + 0.08, 0.064, 0.03, '#2f6fd1');
      B.cyl(x, z, top + 0.15, 0.055, 0.025, '#8a929e', { metal: 0.4 });
      B.box(x - 0.22, z - 0.05, top, 0.12, 0.15, 0.035, '#d8dadf');
      break;
    case 'stanley':
      // Crossword puzzle book + red pencil + steel thermos
      B.box(x - 0.13, z - 0.13, top, 0.26, 0.26, 0.018, '#fbfaf4');
      B.box(x - 0.1, z - 0.1, top + 0.018, 0.2, 0.2, 0.005, '#2b2e38');
      B.box(x - 0.06, z - 0.06, top + 0.023, 0.12, 0.12, 0.004, '#fbfaf4');
      B.cyl(x + 0.06, z + 0.18, top, 0.042, 0.16, '#5c7a6b', { metal: 0.35, rough: 0.35 });
      B.cyl(x + 0.06, z + 0.18, top + 0.16, 0.038, 0.035, '#cfd4dc', { metal: 0.6, rough: 0.25 });
      break;
    case 'phyllis':
      // Knitting yarn basket with pink & purple yarn balls + needles
      B.cyl(x, z, top, 0.095, 0.07, '#c29b68');
      B.ball(x - 0.025, z - 0.01, top + 0.085, 0.055, '#d78fb0');
      B.ball(x + 0.035, z + 0.02, top + 0.08, 0.048, '#9b7ec4');
      B.box(x, z, top + 0.11, 0.18, 0.01, 0.01, '#d8dadf');
      break;
    case 'andy':
      // Cornell crimson pennant stand + mini desk lamp
      B.cyl(x + 0.05, z - 0.05, top, 0.04, 0.015, '#3a2a22');
      B.cyl(x + 0.05, z - 0.05, top + 0.015, 0.008, 0.24, '#d8dadf');
      B.box(x - 0.07, z - 0.05, top + 0.18, 0.12, 0.012, 0.065, '#b31b1b');
      break;
    case 'meredith':
      // Insulated tumbler cup with straw + folder stack
      B.cyl(x, z, top, 0.042, 0.13, '#4f8a84');
      B.cyl(x, z, top + 0.13, 0.007, 0.05, '#fbfaf4');
      break;
    case 'creed':
      // Famous sprouted mung beans on a damp paper towel tray!
      B.box(x - 0.11, z - 0.09, top, 0.22, 0.18, 0.012, '#e8e4d8');
      B.ball(x - 0.04, z - 0.02, top + 0.03, 0.032, '#6b8e3d');
      B.ball(x + 0.03, z + 0.02, top + 0.028, 0.028, '#7fa64b');
      B.ball(x, z - 0.03, top + 0.035, 0.03, '#58782f');
      B.cyl(x + 0.04, z + 0.15, top, 0.05, 0.08, '#8a6a45');
      break;
    case 'toby':
      // Towering stack of HR complaint binders & inbox tray oriented toward Toby's chair
      for (let k = 0; k < 5; k++) {
        L.box(rightX + (k % 2) * 0.02, 0.02, top + k * 0.036, 0.22, 0.24, 0.032, k % 2 ? '#f6f3ea' : '#7a889b');
      }
      L.box(rightX - 0.26, 0.04, top, 0.2, 0.24, 0.05, '#555b66');
      break;
    case 'kelly':
      // Pink table lamp + fashion magazines + vanity mirror
      L.cyl(rightX + 0.06, -0.06, top, 0.035, 0.19, '#fbfaf4');
      L.cyl(rightX + 0.06, -0.06, top + 0.19, 0.095, 0.11, '#f48fc4');
      L.box(rightX - 0.16, 0.04, top, 0.16, 0.2, 0.022, '#e2479f');
      break;
    case 'ryan':
      // Sleek aluminum laptop + orange WUPHF.com flyer stack + espresso cup + black fedora on Ryan's closet desk
      L.box(rightX, 0.04, top, 0.18, 0.14, 0.012, '#b8bec8', { metal: 0.5, rough: 0.3 });
      L.box(rightX - 0.18, 0.06, top, 0.12, 0.16, 0.02, '#e86f2c');
      L.cyl(rightX + 0.14, -0.06, top, 0.026, 0.055, '#fbfaf4');
      L.cyl(rightX - 0.04, -0.1, top, 0.08, 0.015, '#222228');
      L.cyl(rightX - 0.04, -0.1, top + 0.015, 0.052, 0.052, '#222228');
      break;
    case 'darryl':
      // 49-key MIDI synthesizer keyboard with white & black keys facing Darryl (south side)
      B.box(x - 0.32, z - 0.1, top, 0.64, 0.2, 0.048, '#1b1d24');
      B.box(x - 0.29, z - 0.01, top + 0.048, 0.58, 0.1, 0.014, '#fbfaf4');
      for (let k = 0; k < 10; k++) {
        B.box(x - 0.26 + k * 0.054, z - 0.01, top + 0.06, 0.022, 0.058, 0.01, '#15171e');
      }
      B.box(x + 0.27, z + 0.04, top + 0.05, 0.035, 0.03, 0.015, '#c8323c');
      break;
    default:
      // Unowned annex desks: two-tier metal document letter tray with manila files + brass banker's lamp
      L.box(rightX, 0.04, top, 0.22, 0.24, 0.045, '#555b66');
      L.box(rightX, 0.04, top + 0.045, 0.19, 0.21, 0.018, '#d9b578');
      L.cyl(rightX - 0.22, -0.1, top, 0.04, 0.16, '#c8a962', { metal: 0.5, rough: 0.3 });
      L.box(rightX - 0.22, -0.1, top + 0.16, 0.14, 0.09, 0.05, '#2f7a45');
  }
}

function addDesks(B, scene, dynamicProps) {
  const monitors = {};
  for (const d of DESKS) {
    const wood = d.owner === 'michael' ? '#8c603c' : WOOD;
    const wide = d.w >= d.d;
    const cx = d.x + d.w / 2;
    const cz = d.y + d.d / 2;
    // Beveled desktop surface + darker edge banding
    B.box(d.x - 0.025, d.y - 0.025, DESK_H - 0.005, d.w + 0.05, d.d + 0.05, 0.025, shade(wood, -0.18));
    B.box(d.x - 0.02, d.y - 0.02, DESK_H + 0.02, d.w + 0.04, d.d + 0.04, 0.04, wood, { rough: 0.72 });

    if (wide) {
      B.box(d.x, d.y + 0.04, 0, 0.05, d.d - 0.08, DESK_H, shade(wood, -0.22));
      B.box(d.x + d.w - 0.05, d.y + 0.04, 0, 0.05, d.d - 0.08, DESK_H, shade(wood, -0.22));
      // 3-drawer pedestal cabinet with silver drawer pulls
      B.box(d.x + d.w - 0.5, d.y + 0.05, 0.08, 0.44, d.d - 0.1, DESK_H - 0.08, shade(wood, -0.12));
      for (const dy of [0.18, 0.32, 0.46]) {
        B.box(d.x + d.w - 0.34, d.y + 0.035, dy, 0.12, 0.12 + d.d - 0.1, 0.02, '#c8ccd4', { metal: 0.5 });
      }
    } else {
      B.box(d.x + 0.04, d.y, 0, d.w - 0.08, 0.05, DESK_H, shade(wood, -0.22));
      B.box(d.x + 0.04, d.y + d.d - 0.05, 0, d.w - 0.08, 0.05, DESK_H, shade(wood, -0.22));
      B.box(d.x + 0.05, d.y + d.d - 0.5, 0.08, d.w - 0.1, 0.44, DESK_H - 0.08, shade(wood, -0.12));
    }

    // Monitor, keyboard, desk mat & mouse on the far side of the desk, facing the seat
    const top = DESK_H + 0.06;
    const far = { N: [cx, d.y + d.d - 0.2], S: [cx, d.y + 0.2], W: [d.x + d.w - 0.2, cz], E: [d.x + 0.2, cz] }[d.side];
    const rot = SEAT_ROT[d.side] + Math.PI;
    const M = B.at(far[0], far[1], rot);
    // Monitor stand base, neck, bezel & power LED
    M.box(0, -0.02, top, 0.22, 0.14, 0.018, '#262932', { rough: 0.5 });
    M.box(0, -0.03, top + 0.018, 0.055, 0.045, 0.14, '#262932');
    M.box(0, 0, top + 0.135, 0.54, 0.042, 0.34, '#2a2e39', { rough: 0.45 });
    M.box(0.22, 0.022, top + 0.145, 0.018, 0.008, 0.01, '#45cf86', { emissive: '#45cf86' });
    // Desk blotter mat, mechanical keyboard & mouse on mousepad
    M.box(0.03, 0.34, top, 0.58, 0.24, 0.006, '#232733');
    M.box(-0.02, 0.34, top + 0.006, 0.35, 0.12, 0.02, '#d9dbe0');
    M.box(-0.02, 0.34, top + 0.024, 0.32, 0.09, 0.006, '#aeb4c0');
    M.box(0.25, 0.34, top + 0.006, 0.12, 0.14, 0.005, '#343b4d');
    M.box(0.25, 0.34, top + 0.011, 0.052, 0.082, 0.02, '#d9dbe0');

    const tex = createMonitorTexture(d.owner || 'annex');
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.48, 0.28),
      new THREE.MeshStandardMaterial({
        color: '#222d42',
        map: tex,
        emissive: '#6fb8ff',
        emissiveMap: tex,
        emissiveIntensity: 0.12,
        roughness: 0.25,
      }),
    );
    screen.rotation.y = rot;
    const off = new THREE.Vector3(0, 0, 0.023).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
    screen.position.set(far[0] + off.x, top + 0.305, far[1] + off.z);
    scene.add(screen);
    if (d.owner) {
      monitors[d.owner] = screen;
      addChair(B, SEATS[d.owner], d.owner === 'michael' ? '#3a2820' : '#2b2e3a', d.owner === 'michael');
    } else {
      addChair(B, { ...seatFor(d), side: d.side }, '#2b2e3a', false);
    }
    addDeskProps(B, d, dynamicProps);
  }
  return monitors;
}

// ------------------------------------------------------------------ furniture

function plant(B, it) {
  const cx = it.x + it.w / 2;
  const cz = it.y + it.d / 2;
  const s = it.big ? 1.35 : 1;
  // Terracotta / ceramic pot with rim & dark soil
  B.cyl(cx, cz, 0, 0.19 * s, 0.28 * s, '#b4573a');
  B.cyl(cx, cz, 0.25 * s, 0.21 * s, 0.05 * s, '#c46345');
  B.cyl(cx, cz, 0.28 * s, 0.18 * s, 0.025 * s, '#3d2c1e');
  // Branching woody stems
  B.cyl(cx, cz, 0.3 * s, 0.032, 0.28 * s, '#5c4630');
  B.cyl(cx + 0.05 * s, cz - 0.03 * s, 0.35 * s, 0.022, 0.22 * s, '#5c4630');
  // Multi-layered lush foliage canopies
  B.ball(cx, cz, 0.74 * s, 0.26 * s, '#3b9455');
  B.ball(cx + 0.14 * s, cz - 0.08 * s, 0.59 * s, 0.19 * s, '#2f7a45');
  B.ball(cx - 0.13 * s, cz + 0.1 * s, 0.63 * s, 0.18 * s, '#4bab63');
  B.ball(cx + 0.07 * s, cz + 0.11 * s, 0.68 * s, 0.15 * s, '#58bd70');
  B.ball(cx - 0.09 * s, cz - 0.11 * s, 0.56 * s, 0.15 * s, '#296b3c');
}

const FURNISH = {
  plant,
  couch(B, it) {
    const along = it.wide ? it.w : it.d;
    const L = B.at(it.x + it.w / 2, it.y + it.d / 2, it.wide ? 0 : Math.PI / 2);
    const c = it.wide ? '#8a6f5a' : '#6f8068';
    // Base frame + individual seat cushions + throw pillows
    L.box(0, 0, 0.04, along - 0.06, 0.62, 0.1, '#32323a');
    L.box(-along / 4 + 0.02, 0.05, 0.14, along / 2 - 0.1, 0.56, 0.18, c);
    L.box(along / 4 - 0.02, 0.05, 0.14, along / 2 - 0.1, 0.56, 0.18, shade(c, 0.03));
    L.box(0, -0.26, 0.14, along - 0.04, 0.16, 0.64, shade(c, -0.08));
    L.box(-along / 2 + 0.08, 0.02, 0.12, 0.16, 0.66, 0.44, shade(c, -0.12));
    L.box(along / 2 - 0.08, 0.02, 0.12, 0.16, 0.66, 0.44, shade(c, -0.12));
    // Accent throw pillows
    L.box(-along / 2 + 0.24, -0.08, 0.34, 0.16, 0.18, 0.18, '#d9a441');
    L.box(along / 2 - 0.24, -0.08, 0.34, 0.16, 0.18, 0.18, '#c85a48');
  },
  cabinet(B, it) {
    B.box(it.x, it.y, 0, it.w, it.d, 1.22, '#8f97a3', { metal: 0.25, rough: 0.6 });
    for (const y of [0.4, 0.8]) {
      B.box(it.x - 0.006, it.y - 0.006, y, it.w + 0.012, it.d + 0.012, 0.016, '#5c636e');
    }
    // Label holders & silver drawer handles on front face
    const faceX = it.x < GX / 2 ? it.x + it.w : it.x - 0.02;
    for (const y of [0.22, 0.62, 1.02]) {
      B.box(faceX, it.y + it.d / 2 - 0.08, y, 0.02, 0.16, 0.035, '#fbfaf4');
      B.box(faceX, it.y + it.d / 2 - 0.06, y - 0.07, 0.025, 0.12, 0.02, '#3a3f4a', { metal: 0.6 });
    }
  },
  copier(B, it) {
    // Multi-function office Xerox copier with paper trays, control touchscreen & feeder
    B.box(it.x, it.y, 0, it.w, it.d, 0.78, '#454a58');
    // Paper drawer seams
    B.box(it.x + 0.06, it.y - 0.01, 0.12, it.w - 0.12, it.d + 0.02, 0.18, '#555b6b');
    B.box(it.x + 0.06, it.y - 0.01, 0.34, it.w - 0.12, it.d + 0.02, 0.18, '#555b6b');
    // Scanner glass bed + automatic document feeder lid
    B.box(it.x - 0.02, it.y - 0.02, 0.78, it.w + 0.04, it.d + 0.04, 0.12, '#dcdee4');
    B.box(it.x + 0.06, it.y + 0.08, 0.9, it.w - 0.22, it.d - 0.16, 0.08, '#c5c9d4');
    // Control panel with glowing LCD screen
    B.box(it.x + it.w - 0.18, it.y + 0.05, 0.9, 0.16, 0.24, 0.05, '#2b2e3a');
    B.box(it.x + it.w - 0.16, it.y + 0.08, 0.95, 0.12, 0.12, 0.01, '#45cf86', { emissive: '#45cf86', emissiveIntensity: 0.7 });
    // Side output paper catch tray with printed sheets
    B.box(it.x + it.w, it.y + 0.15, 0.55, 0.25, it.d - 0.3, 0.03, '#dcdee4');
    B.box(it.x + it.w + 0.02, it.y + 0.2, 0.58, 0.18, it.d - 0.4, 0.015, '#fbfaf4');
  },
  shelf(B, it) {
    B.box(it.x, it.y, 0, it.w, it.d, 1.8, DARK_WOOD);
    // Horizontal shelf boards
    for (const sy of [0.33, 0.83, 1.33]) {
      B.box(it.x - 0.01, it.y + 0.02, sy, it.w + 0.02, it.d - 0.04, 0.03, shade(DARK_WOOD, -0.15));
    }
    const colors = ['#c8323c', '#2f6fd1', '#f2c12e', '#2f9d55', '#e2479f', '#f6f3ea'];
    const face = it.x > GX / 2 ? it.x - 0.02 : it.x + it.w;
    for (let row = 0; row < 3; row++) {
      for (let k = 0; k < 7; k++) {
        B.box(face, it.y + 0.08 + k * ((it.d - 0.16) / 7), 0.36 + row * 0.5, 0.025, (it.d - 0.2) / 7.6, 0.3 - (k % 3) * 0.04, colors[(k + row * 2) % colors.length]);
      }
    }
  },
  tv(B, it) {
    B.box(it.x, it.y, 1.0, 0.06, it.d, 0.95, '#1b1d24', { rough: 0.4 });
    B.box(it.x + 0.06, it.y + 0.06, 1.06, 0.01, it.d - 0.12, 0.83, '#22487a', { emissive: '#1d3f6b' });
  },
  cooler(B, it) {
    B.box(it.x, it.y, 0, 0.42, 0.42, 0.95, '#e7eaee');
    // Drip tray & red/blue hot-cold taps
    B.box(it.x - 0.03, it.y + 0.1, 0.62, 0.04, 0.22, 0.03, '#9aa2ad');
    B.box(it.x - 0.02, it.y + 0.14, 0.74, 0.03, 0.04, 0.05, '#c8323c');
    B.box(it.x - 0.02, it.y + 0.24, 0.74, 0.03, 0.04, 0.05, '#2f6fd1');
    // Paper cup dispenser tube mounted on side
    B.cyl(it.x + 0.21, it.y + 0.45, 0.58, 0.035, 0.32, '#cfd6e0');
    // Translucent water jug
    B.cyl(it.x + 0.21, it.y + 0.21, 0.95, 0.16, 0.42, '#7fc3ec', { opacity: 0.62, rough: 0.15 });
    B.cyl(it.x + 0.21, it.y + 0.21, 1.37, 0.165, 0.03, '#4f9fd4');
    // Adjacent round waste/cup bin & spare jug stand just north of the cooler (matching blueprint circle icon)
    B.cyl(it.x + 0.22, it.y - 0.24, 0, 0.16, 0.46, '#555b66');
    B.cyl(it.x + 0.22, it.y - 0.24, 0.44, 0.14, 0.03, '#3b3f4a');
  },
  counter(B, it) {
    // Lower kitchen cabinetry with doors & toe-kick + granite countertop
    B.box(it.x, it.y, 0, it.w, it.d, 0.88, '#8c6a48');
    B.box(it.x - 0.02, it.y - 0.02, 0.88, it.w + 0.04, it.d + 0.06, 0.05, '#e9e4d8', { rough: 0.45 });
    // Stainless steel sink basin + gooseneck faucet + dish rack
    B.box(it.x + 1.3, it.y + 0.12, 0.9, 0.6, 0.36, 0.035, '#9aa3ad', { metal: 0.6, rough: 0.3 });
    B.cyl(it.x + 1.6, it.y + 0.1, 0.93, 0.018, 0.22, '#cfd4dc', { metal: 0.7, rough: 0.2 });
    B.box(it.x + 1.58, it.y + 0.1, 1.13, 0.04, 0.14, 0.025, '#cfd4dc', { metal: 0.7, rough: 0.2 });
    // Coffee maker with glass carafe & glowing brew switch
    B.box(it.x + 0.2, it.y + 0.1, 0.93, 0.3, 0.36, 0.34, '#242022');
    B.cyl(it.x + 0.35, it.y + 0.32, 0.95, 0.085, 0.16, '#3b2314', { opacity: 0.85, rough: 0.2 });
    B.box(it.x + 0.3, it.y + 0.47, 1.05, 0.1, 0.02, 0.05, '#ff5d6c', { emissive: '#ff5d6c' });
    // Mug tree rack & paper towel roll
    B.cyl(it.x + 0.85, it.y + 0.25, 0.93, 0.065, 0.26, '#fbfaf4');
    // Microwave oven with window & digital clock LED
    B.box(it.x + 2.4, it.y + 0.08, 0.93, 0.62, 0.4, 0.34, '#d8d8d8', { metal: 0.3, rough: 0.4 });
    B.box(it.x + 2.45, it.y + 0.48, 0.97, 0.4, 0.01, 0.26, '#2a2d36');
    B.box(it.x + 2.9, it.y + 0.48, 1.14, 0.08, 0.01, 0.04, '#45cf86', { emissive: '#45cf86' });
    // Upper wall-mounted kitchen cabinets above counter
    B.box(it.x + 0.1, it.y, 1.55, 1.1, 0.36, 0.55, '#8c6a48');
    B.box(it.x + 2.1, it.y, 1.55, 1.2, 0.36, 0.55, '#8c6a48');
  },
  fridge(B, it) {
    B.box(it.x, it.y, 0, it.w, it.d, 1.82, '#eef0f3', { rough: 0.4, metal: 0.15 });
    B.box(it.x - 0.005, it.y + it.d, 1.15, it.w + 0.01, 0.015, 0.025, '#9aa2ad');
    B.box(it.x + 0.08, it.y + it.d, 0.5, 0.035, 0.045, 0.52, '#aab0b8', { metal: 0.5 });
    B.box(it.x + 0.08, it.y + it.d, 1.24, 0.035, 0.045, 0.42, '#aab0b8', { metal: 0.5 });
    // Colorful magnets & Vance Refrigeration flyer on fridge door
    B.box(it.x + 0.32, it.y + it.d + 0.005, 1.38, 0.22, 0.01, 0.26, '#fbfaf4');
    B.box(it.x + 0.4, it.y + it.d + 0.01, 1.6, 0.04, 0.015, 0.04, '#c8323c');
    B.box(it.x + 0.22, it.y + it.d + 0.01, 0.92, 0.16, 0.01, 0.14, '#f2c12e');
  },
  roundTable(B, it) {
    const cx = it.x + it.w / 2;
    const cz = it.y + it.d / 2;
    B.cyl(cx, cz, 0.68, 0.5, 0.05, it.orange ? '#d47a34' : '#c79a63');
    B.cyl(cx, cz, 0, 0.06, 0.68, '#5b5e66', { metal: 0.4 });
    B.cyl(cx, cz, 0, 0.26, 0.03, '#5b5e66', { metal: 0.4 });
    // Napkin dispenser & salt/pepper shakers on break table
    B.box(cx - 0.05, cz - 0.04, 0.73, 0.1, 0.08, 0.11, '#d8dadf', { metal: 0.4 });
    for (const [ox, oz] of [[-0.66, 0], [0.66, 0], [0, -0.66], [0, 0.66]]) {
      B.cyl(cx + ox, cz + oz, 0, 0.17, 0.42, '#3a3f52');
    }
  },
  vending(B, it) {
    B.box(it.x, it.y, 0, it.w, it.d, 1.85, it.color);
    // Illuminated glass display window + colorful snack/soda rows inside
    B.box(it.x - 0.012, it.y + 0.08, 0.5, 0.012, it.d - 0.28, 1.15, '#eaf2ff', { emissive: '#aebfe0', emissiveIntensity: 0.55 });
    const snackCols = ['#e03c44', '#f2c12e', '#3b9455', '#2f6fd1', '#e87a34'];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        B.box(it.x - 0.022, it.y + 0.12 + c * 0.15, 0.58 + r * 0.26, 0.012, 0.11, 0.16, snackCols[(r + c) % snackCols.length]);
      }
    }
    // Coin slot, bill acceptor & bottom push-flap
    B.box(it.x - 0.015, it.y + it.d - 0.18, 0.75, 0.018, 0.12, 0.55, '#22252e');
    B.box(it.x - 0.02, it.y + it.d - 0.15, 1.12, 0.015, 0.06, 0.04, '#45cf86', { emissive: '#45cf86' });
    B.box(it.x - 0.018, it.y + 0.1, 0.18, 0.018, it.d - 0.3, 0.2, '#1d2028');
  },
  mensVanity(B, it) {
    // 3-sink vanity counter along the south wall of the Men's Room (matching blueprint)
    B.box(it.x, it.y, 0, it.w, it.d, 0.78, '#6e7682');
    B.box(it.x - 0.02, it.y - 0.02, 0.78, it.w + 0.04, it.d + 0.04, 0.045, '#e6e3da', { rough: 0.35 });
    for (let k = 0; k < 3; k++) {
      const sx = it.x + 0.14 + k * 0.62;
      // Inset porcelain sink basin + dark drain + chrome faucet & handles
      B.box(sx, it.y + 0.08, 0.825, 0.44, 0.34, 0.015, '#ffffff', { rough: 0.2 });
      B.box(sx + 0.04, it.y + 0.11, 0.835, 0.36, 0.26, 0.012, '#cfd8e0', { rough: 0.2 });
      B.cyl(sx + 0.22, it.y + 0.25, 0.842, 0.022, 0.008, '#2b2e38');
      B.cyl(sx + 0.22, it.y + 0.41, 0.825, 0.016, 0.11, '#d8dde6', { metal: 0.75, rough: 0.2 });
      B.box(sx + 0.205, it.y + 0.32, 0.915, 0.03, 0.1, 0.02, '#d8dde6', { metal: 0.75, rough: 0.2 });
      B.box(sx + 0.14, it.y + 0.41, 0.825, 0.025, 0.025, 0.035, '#d8dde6', { metal: 0.7 });
      B.box(sx + 0.28, it.y + 0.41, 0.825, 0.025, 0.025, 0.035, '#d8dde6', { metal: 0.7 });
    }
    // Soap dispenser & wide south-wall mirror with overhead vanity light bar
    B.cyl(it.x + 0.68, it.y + 0.38, 0.825, 0.025, 0.09, '#f4f6f8');
    B.box(it.x + 0.08, GY - 0.04, 1.0, it.w - 0.16, 0.025, 0.72, '#c4e6f6', { metal: 0.45, rough: 0.12 });
    B.box(it.x + 0.15, GY - 0.06, 1.76, it.w - 0.3, 0.04, 0.04, '#fff6e0', { emissive: '#ffefc8', emissiveIntensity: 0.65 });
    // Wall-mounted stainless paper towel dispenser & waste bin on west wall
    B.box(13.56, 13.8, 1.05, 0.1, 0.36, 0.42, '#cfd5de', { metal: 0.5, rough: 0.35 });
    B.box(13.56, 13.84, 0.0, 0.22, 0.32, 0.52, '#555b66');
  },
  urinal(B, it) {
    // Wall-mounted porcelain urinal on the east dividing wall of the Men's Room (facing West)
    const ex = 16.44;
    const cy = it.y + it.d / 2;
    // Porcelain back & contoured wing walls + bottom basin trough
    B.box(ex - 0.14, cy - 0.17, 0.38, 0.14, 0.34, 0.64, '#f6f8fa', { rough: 0.22 });
    B.box(ex - 0.26, cy - 0.17, 0.38, 0.12, 0.045, 0.58, '#ffffff', { rough: 0.2 });
    B.box(ex - 0.26, cy + 0.125, 0.38, 0.12, 0.045, 0.58, '#ffffff', { rough: 0.2 });
    B.box(ex - 0.26, cy - 0.13, 0.36, 0.14, 0.26, 0.1, '#ffffff', { rough: 0.2 });
    B.box(ex - 0.22, cy - 0.11, 0.46, 0.09, 0.22, 0.02, '#cfd8e2');
    // Chrome flushometer valve and vertical pipe on top
    B.cyl(ex - 0.12, cy, 1.02, 0.018, 0.18, '#d8dde6', { metal: 0.8, rough: 0.18 });
    B.box(ex - 0.16, cy - 0.04, 1.14, 0.05, 0.08, 0.03, '#d8dde6', { metal: 0.8, rough: 0.18 });
    // Privacy divider screen mounted on the wall between the two urinals (at y = 12.77)
    if (it.y < 12.5) {
      B.box(ex - 0.42, 12.76, 0.32, 0.42, 0.04, 0.92, '#aeb8c2', { rough: 0.5 });
    }
  },
  mensStall(B, it) {
    // Enclosed toilet stall in the Men's Room (against east dividing wall, facing West)
    const wallCol = '#9fb0bc';
    // North & South stall side partition walls + overhead chrome rail
    B.box(it.x, it.y, 0.12, it.w, 0.045, 1.48, wallCol);
    B.box(it.x, it.y + it.d - 0.045, 0.12, it.w, 0.045, 1.48, wallCol);
    // Front stall pilaster + slightly ajar stall door with chrome latch
    B.box(it.x, it.y, 0, 0.05, 0.28, 1.66, '#8899a6');
    B.box(it.x, it.y + it.d - 0.24, 0, 0.05, 0.24, 1.66, '#8899a6');
    B.box(it.x, it.y, 1.62, 0.05, it.d, 0.045, '#cfd5de', { metal: 0.5 });
    const D = B.at(it.x + 0.02, it.y + 0.28, -0.25);
    D.box(0, 0.36, 0.14, 0.04, 0.72, 1.42, '#b2c2ce');
    D.box(-0.025, 0.64, 0.82, 0.03, 0.05, 0.04, '#d8dde6', { metal: 0.7 });
    // Realistic porcelain toilet mounted against east wall (x = 16.42, facing West)
    const ty = it.y + it.d / 2;
    B.box(15.86, ty - 0.17, 0, 0.36, 0.34, 0.2, '#eff3f6', { rough: 0.25 }); // pedestal base
    B.box(15.78, ty - 0.2, 0.2, 0.44, 0.4, 0.16, '#ffffff', { rough: 0.18 }); // contoured bowl
    B.box(15.81, ty - 0.17, 0.36, 0.34, 0.34, 0.025, '#ffffff', { rough: 0.18 }); // toilet seat ring
    B.box(15.85, ty - 0.13, 0.365, 0.24, 0.26, 0.02, '#a8d1f0'); // water inside bowl
    B.box(16.22, ty - 0.21, 0.36, 0.18, 0.42, 0.38, '#ffffff', { rough: 0.2 }); // water tank
    B.box(16.21, ty - 0.22, 0.74, 0.2, 0.44, 0.035, '#f6f8fa', { rough: 0.2 }); // tank lid
    B.box(16.19, ty - 0.18, 0.68, 0.03, 0.06, 0.025, '#d8dde6', { metal: 0.8 }); // chrome flush lever
    // Wall-mounted toilet paper dispenser on north stall panel
    B.box(15.85, it.y + 0.05, 0.56, 0.14, 0.08, 0.12, '#cfd5de', { metal: 0.5 });
    B.cyl(15.92, it.y + 0.09, 0.54, 0.045, 0.09, '#ffffff');
  },
  bathroomCornerTable(B, it) {
    // Corner accent table in the Women's Room lounge ("Women's Appreciation", S3E21)
    B.box(it.x, it.y, 0, it.w, it.d, 0.52, '#6b4f35');
    B.box(it.x - 0.02, it.y - 0.02, 0.52, it.w + 0.04, it.d + 0.04, 0.04, '#866345');
    // Warm shaded table lamp & decorative floral bowl
    const cx = it.x + it.w / 2;
    const cz = it.y + it.d / 2;
    B.cyl(cx - 0.06, cz - 0.06, 0.56, 0.065, 0.14, '#d4af37', { metal: 0.45, rough: 0.3 });
    B.cyl(cx - 0.06, cz - 0.06, 0.7, 0.13, 0.15, '#fff3d6', { emissive: '#5a4828', emissiveIntensity: 0.35 });
    B.cyl(cx + 0.1, cz + 0.1, 0.56, 0.055, 0.06, '#e29bb0');
    B.ball(cx + 0.1, cz + 0.1, 0.65, 0.055, '#4bab63');
  },
  bathroomSofaN(B, it) {
    // Women's Room lounge loveseat against the north wall (facing South, matching blueprint)
    const c = '#b85d78'; // warm rose-mauve upholstery
    B.box(it.x + 0.04, it.y + 0.04, 0, it.w - 0.08, it.d - 0.06, 0.1, '#3a2a22');
    B.box(it.x + 0.12, it.y + 0.12, 0.1, (it.w - 0.26) / 2, it.d - 0.14, 0.2, c);
    B.box(it.x + 0.14 + (it.w - 0.26) / 2, it.y + 0.12, 0.1, (it.w - 0.26) / 2, it.d - 0.14, 0.2, shade(c, 0.03));
    B.box(it.x + 0.08, it.y + 0.02, 0.1, it.w - 0.16, 0.14, 0.58, shade(c, -0.08));
    B.box(it.x, it.y + 0.02, 0.1, 0.12, it.d - 0.04, 0.42, shade(c, -0.12));
    B.box(it.x + it.w - 0.12, it.y + 0.02, 0.1, 0.12, it.d - 0.04, 0.42, shade(c, -0.12));
    // Cream throw pillows
    B.box(it.x + 0.16, it.y + 0.16, 0.3, 0.16, 0.14, 0.16, '#f7efe2');
    B.box(it.x + it.w - 0.32, it.y + 0.16, 0.3, 0.16, 0.14, 0.16, '#f2d388');
  },
  bathroomSofaW(B, it) {
    // Women's Room lounge loveseat against the west dividing wall (facing East, forming L-sectional)
    const c = '#b85d78';
    B.box(it.x + 0.04, it.y + 0.04, 0, it.w - 0.06, it.d - 0.08, 0.1, '#3a2a22');
    B.box(it.x + 0.12, it.y + 0.12, 0.1, it.w - 0.14, (it.d - 0.26) / 2, 0.2, c);
    B.box(it.x + 0.12, it.y + 0.14 + (it.d - 0.26) / 2, 0.1, it.w - 0.14, (it.d - 0.26) / 2, 0.2, shade(c, 0.03));
    B.box(it.x + 0.02, it.y + 0.08, 0.1, 0.14, it.d - 0.16, 0.58, shade(c, -0.08));
    B.box(it.x + 0.02, it.y, 0.1, it.w - 0.04, 0.12, 0.42, shade(c, -0.12));
    B.box(it.x + 0.02, it.y + it.d - 0.12, 0.1, it.w - 0.04, 0.12, 0.42, shade(c, -0.12));
    B.box(it.x + 0.16, it.y + 0.18, 0.3, 0.14, 0.16, 0.16, '#f7efe2');
    // Soft plush lounge rug & framed botanical prints on the Women's Room wall
    B.box(17.22, 11.25, 0.005, 1.35, 1.4, 0.012, '#f2e6ea');
    B.box(17.3, 11.33, 0.007, 1.19, 1.24, 0.01, '#d49bae');
  },
  womensVanity(B, it) {
    // 3-sink vanity counter along the east wall of the Women's Room (matching blueprint)
    B.box(it.x, it.y, 0, it.w, it.d, 0.78, '#8c6a5a');
    B.box(it.x - 0.02, it.y - 0.02, 0.78, it.w + 0.04, it.d + 0.04, 0.045, '#f5efe6', { rough: 0.3 });
    for (let k = 0; k < 3; k++) {
      const sz = it.y + 0.22 + k * 1.02;
      // Inset porcelain sink basin + drain + chrome faucet & handles
      B.box(it.x + 0.08, sz, 0.825, 0.34, 0.52, 0.015, '#ffffff', { rough: 0.18 });
      B.box(it.x + 0.11, sz + 0.05, 0.835, 0.26, 0.42, 0.012, '#d8e2ea', { rough: 0.18 });
      B.cyl(it.x + 0.24, sz + 0.26, 0.842, 0.022, 0.008, '#2b2e38');
      B.cyl(it.x + 0.41, sz + 0.26, 0.825, 0.016, 0.11, '#d8dde6', { metal: 0.75, rough: 0.2 });
      B.box(it.x + 0.32, sz + 0.245, 0.915, 0.1, 0.03, 0.02, '#d8dde6', { metal: 0.75, rough: 0.2 });
      B.box(it.x + 0.41, sz + 0.16, 0.825, 0.025, 0.025, 0.035, '#d8dde6', { metal: 0.7 });
      B.box(it.x + 0.41, sz + 0.36, 0.825, 0.025, 0.025, 0.035, '#d8dde6', { metal: 0.7 });
      // Individual framed vanity mirror above each sink on the east wall
      B.box(19.41, sz - 0.04, 0.98, 0.03, 0.6, 0.74, '#c8a962');
      B.box(19.395, sz, 1.02, 0.02, 0.52, 0.66, '#c4e6f6', { metal: 0.45, rough: 0.12 });
    }
    // Soap dispensers, tissue box & flower vase on the vanity counter
    B.cyl(it.x + 0.32, it.y + 0.88, 0.825, 0.026, 0.09, '#f48fc4');
    B.cyl(it.x + 0.32, it.y + 1.92, 0.825, 0.035, 0.11, '#fbfaf4');
    B.ball(it.x + 0.32, it.y + 1.92, 0.97, 0.06, '#e2479f');
  },
  womensStall(B, it) {
    // Enclosed bottom-left toilet stall in the Women's Room (matching blueprint)
    const wallCol = '#c4a6b4';
    // North stall partition wall + East stall door pilaster & outward-swinging door (matching blueprint arc)
    B.box(it.x, it.y, 0.12, it.w, 0.05, 1.52, wallCol);
    B.box(it.x + it.w - 0.05, it.y, 0, 0.05, 0.42, 1.68, '#a68896');
    B.box(it.x + it.w - 0.05, it.y + it.d - 0.25, 0, 0.05, 0.25, 1.68, '#a68896');
    B.box(it.x + it.w - 0.05, it.y, 1.64, 0.05, it.d, 0.045, '#cfd5de', { metal: 0.5 });
    const D = B.at(it.x + it.w - 0.02, it.y + it.d - 0.25, 0.42);
    D.box(0, -0.39, 0.14, 0.04, 0.78, 1.44, '#d4b8c6');
    D.box(0.025, -0.68, 0.82, 0.03, 0.05, 0.04, '#d8dde6', { metal: 0.7 });
    // Realistic porcelain toilet mounted against west dividing wall (x = 16.58, facing East)
    const ty = it.y + 0.72;
    B.box(16.78, ty - 0.17, 0, 0.36, 0.34, 0.2, '#eff3f6', { rough: 0.25 });
    B.box(16.78, ty - 0.2, 0.2, 0.44, 0.4, 0.16, '#ffffff', { rough: 0.18 });
    B.box(16.84, ty - 0.17, 0.36, 0.34, 0.34, 0.025, '#ffffff', { rough: 0.18 });
    B.box(16.88, ty - 0.13, 0.365, 0.24, 0.26, 0.02, '#a8d1f0');
    B.box(16.58, ty - 0.21, 0.36, 0.18, 0.42, 0.38, '#ffffff', { rough: 0.2 });
    B.box(16.57, ty - 0.22, 0.74, 0.2, 0.44, 0.035, '#f6f8fa', { rough: 0.2 });
    B.box(16.77, ty + 0.14, 0.68, 0.03, 0.06, 0.025, '#d8dde6', { metal: 0.8 });
    // Toilet paper roll dispenser & sanitary disposal box on north partition wall
    B.box(17.05, it.y + 0.05, 0.56, 0.14, 0.08, 0.12, '#cfd5de', { metal: 0.5 });
    B.cyl(17.12, it.y + 0.09, 0.54, 0.045, 0.09, '#ffffff');
  },
  confChair(B, it) {
    const L = B.at(it.x + it.w / 2, it.y + it.d / 2, -Math.PI / 2);
    L.box(0, 0, 0.3, 0.42, 0.42, 0.06, '#3a3f52');
    L.box(0, -0.19, 0.36, 0.42, 0.05, 0.42, '#3a3f52');
    for (const [ox, oz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) L.box(ox, oz, 0, 0.04, 0.04, 0.3, '#22252e');
  },
  guestChair(B, it) {
    const L = B.at(it.x + it.w / 2, it.y + it.d / 2, it.rot ?? Math.PI);
    L.box(0, 0, 0.28, 0.44, 0.42, 0.065, '#5c3d32');
    L.box(0, -0.18, 0.34, 0.44, 0.055, 0.42, '#5c3d32');
    // Wooden armrests on both sides matching blueprint & TV show
    for (const sx of [-1, 1]) {
      L.box(sx * 0.21, 0, 0.34, 0.035, 0.035, 0.14, '#3a2a22');
      L.box(sx * 0.21, -0.02, 0.47, 0.045, 0.34, 0.03, '#4a3328');
    }
    for (const [ox, oz] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) L.box(ox, oz, 0, 0.04, 0.04, 0.28, '#3a2a22');
  },
  podium(B, it) {
    B.box(it.x + 0.04, it.y + 0.04, 0, it.w - 0.08, it.d - 0.08, 0.98, DARK_WOOD);
    B.box(it.x, it.y, 0.98, it.w, it.d, 0.06, shade(DARK_WOOD, 0.1));
    B.box(it.x + 0.08, it.y + 0.1, 1.04, it.w - 0.16, it.d - 0.2, 0.015, '#fbfaf4');
  },
  umbrellaStand(B, it) {
    const cx = it.x + it.w / 2;
    const cz = it.y + it.d / 2;
    B.cyl(cx, cz, 0, 0.12, 0.44, '#3a3f4d', { metal: 0.4, rough: 0.4 });
    B.cyl(cx - 0.03, cz - 0.02, 0.1, 0.025, 0.52, '#c8323c');
    B.cyl(cx + 0.04, cz + 0.03, 0.1, 0.025, 0.48, '#2f6fd1');
  },
  coatRack(B, it) {
    const cx = it.x + it.w / 2;
    const cz = it.y + it.d / 2;
    B.cyl(cx, cz, 0, 0.16, 0.04, DARK_WOOD);
    B.cyl(cx, cz, 0.04, 0.03, 1.55, DARK_WOOD);
    B.box(cx - 0.14, cz - 0.02, 1.48, 0.28, 0.04, 0.03, DARK_WOOD);
    B.box(cx - 0.02, cz - 0.14, 1.48, 0.04, 0.28, 0.03, DARK_WOOD);
    // Hanging trench coat / scarf
    B.box(cx + 0.04, cz - 0.05, 0.78, 0.12, 0.14, 0.62, '#6b5b4b');
    B.box(cx - 0.09, cz + 0.02, 1.02, 0.08, 0.1, 0.42, '#8a3b48');
  },
  magazineRack(B, it) {
    B.box(it.x, it.y, 0, it.w, it.d, 0.72, DARK_WOOD);
    const cols = ['#2f6fd1', '#f2c12e', '#c8323c', '#3b9455'];
    for (let k = 0; k < 4; k++) {
      B.box(it.x + 0.06, it.y + 0.05 + k * 0.08, 0.22 + k * 0.12, it.w - 0.1, 0.06, 0.18, cols[k]);
    }
  },
  shredder(B, it) {
    B.box(it.x, it.y, 0, it.w, it.d, 0.56, '#2e323d');
    B.box(it.x - 0.01, it.y - 0.01, 0.56, it.w + 0.02, it.d + 0.02, 0.09, '#aeb4c0');
    B.box(it.x + 0.06, it.y + it.d / 2 - 0.02, 0.65, it.w - 0.12, 0.04, 0.01, '#181a20');
  },
  paperStack(B, it) {
    // Stacks of Dunder Mifflin wrapped reams of paper
    B.box(it.x, it.y, 0, it.w, it.d, 0.08, '#5c4630'); // mini wooden pallet
    for (let k = 0; k < 4; k++) {
      B.box(it.x + 0.03, it.y + 0.04, 0.08 + k * 0.11, 0.22, 0.34, 0.1, k % 2 ? '#fbfaf4' : '#dbe6f5');
      B.box(it.x + 0.27, it.y + 0.04, 0.08 + k * 0.11, 0.22, 0.34, 0.1, k % 2 ? '#dbe6f5' : '#fbfaf4');
    }
  },
  guitarStand(B, it) {
    const cx = it.x + it.w / 2;
    const cz = it.y + it.d / 2;
    B.cyl(cx, cz, 0, 0.14, 0.03, '#22252e');
    B.cyl(cx, cz, 0.03, 0.02, 0.65, '#22252e');
    B.cyl(cx, cz + 0.03, 0.24, 0.13, 0.06, '#b8622a');
    B.box(cx - 0.025, cz + 0.02, 0.36, 0.05, 0.03, 0.48, '#5a3a22');
  },
  coffeeTable(B, it) {
    B.box(it.x, it.y, 0.36, it.w, it.d, 0.05, DARK_WOOD);
    for (const [ox, oz] of [[0.05, 0.05], [it.w - 0.1, 0.05], [0.05, it.d - 0.1], [it.w - 0.1, it.d - 0.1]]) {
      B.box(it.x + ox, it.y + oz, 0, 0.05, 0.05, 0.36, '#3a2a22');
    }
    B.box(it.x + 0.12, it.y + 0.25, 0.41, 0.24, 0.32, 0.02, '#f6f3ea');
    B.box(it.x + 0.16, it.y + 0.72, 0.41, 0.22, 0.28, 0.02, '#4e7ac7');
  },
  armchair(B, it) {
    const L = B.at(it.x + it.w / 2, it.y + it.d / 2, 0);
    const c = '#b5a892';
    L.box(0, 0.04, 0.1, it.w - 0.08, it.d - 0.1, 0.24, c);
    L.box(0, -it.d / 2 + 0.1, 0.1, it.w - 0.08, 0.16, 0.56, shade(c, -0.08));
    L.box(-it.w / 2 + 0.09, 0.02, 0.1, 0.14, it.d - 0.1, 0.4, shade(c, -0.12));
    L.box(it.w / 2 - 0.09, 0.02, 0.1, 0.14, it.d - 0.1, 0.4, shade(c, -0.12));
    L.box(0, 0, 0, it.w - 0.16, it.d - 0.16, 0.1, '#3c3c44');
  },
  sideTable(B, it) {
    B.box(it.x, it.y, 0.48, it.w, it.d, 0.05, DARK_WOOD);
    for (const [ox, oz] of [[0.03, 0.03], [it.w - 0.07, 0.03], [0.03, it.d - 0.07], [it.w - 0.07, it.d - 0.07]]) {
      B.box(it.x + ox, it.y + oz, 0, 0.04, 0.04, 0.48, '#3a2a22');
    }
    const cx = it.x + it.w / 2;
    const cz = it.y + it.d / 2;
    if (it.withPlant) {
      // Potted tabletop fern plant (next to the armchair outside Michael's office, matching blueprint)
      B.cyl(cx, cz, 0.53, 0.085, 0.12, '#b4573a');
      B.ball(cx, cz, 0.72, 0.12, '#3b9455');
      B.ball(cx + 0.06, cz - 0.04, 0.68, 0.085, '#2f7a45');
      B.ball(cx - 0.05, cz + 0.05, 0.69, 0.085, '#4bab63');
    } else {
      B.cyl(cx, cz, 0.53, 0.06, 0.14, '#5a4a3a');
      B.cyl(cx, cz, 0.67, 0.13, 0.14, '#f2e8cf', { emissive: '#5a4828', emissiveIntensity: 0.25 });
    }
  },
  credenza(B, it) {
    B.box(it.x, it.y, 0, it.w, it.d, 0.72, WOOD);
    B.box(it.x - 0.02, it.y - 0.02, 0.72, it.w + 0.04, it.d + 0.04, 0.04, shade(WOOD, -0.12));
    const cols = ['#4a9b60', '#d8c593', '#2f6fd1', '#c8323c', '#f2c12e'];
    const count = Math.max(2, Math.floor(it.w / 0.55));
    for (let k = 0; k < count; k++) {
      B.box(it.x + 0.15 + k * 0.52, it.y + 0.1, 0.76, 0.34, 0.28, 0.16 + (k % 2) * 0.08, cols[k % cols.length]);
    }
  },
  boxes(B, it) {
    // Dunder Mifflin cardboard banker boxes with lids
    B.box(it.x, it.y, 0, 0.38, 0.32, 0.26, '#c9a679');
    B.box(it.x - 0.01, it.y - 0.01, 0.25, 0.4, 0.34, 0.04, '#fbfaf4');
    B.box(it.x + 0.02, it.y + 0.02, 0.29, 0.34, 0.28, 0.22, '#f3f1ea');
    B.box(it.x + 0.01, it.y + 0.01, 0.5, 0.36, 0.3, 0.035, '#2f6fd1');
    B.box(it.x + 0.22, it.y + 0.2, 0, 0.32, 0.3, 0.26, '#7cb4d8');
  },
  printer(B, it) {
    B.box(it.x, it.y, 0, it.w, it.d, 0.64, WOOD);
    B.box(it.x + 0.08, it.y + 0.06, 0.64, it.w - 0.16, it.d - 0.12, 0.26, '#e2e4ea');
    B.box(it.x + 0.14, it.y + 0.1, 0.9, it.w - 0.28, it.d - 0.2, 0.04, '#3a3e4a');
    B.box(it.x + 0.18, it.y + it.d - 0.06, 0.78, it.w - 0.36, 0.12, 0.015, '#fbfaf4');
  },
  easel(B, it) {
    const cx = it.x + it.w / 2;
    const cz = it.y + it.d / 2;
    const L = B.at(cx, cz, Math.PI / 4);
    L.box(-0.24, 0, 0, 0.04, 0.04, 1.45, '#5a4632');
    L.box(0.24, 0, 0, 0.04, 0.04, 1.45, '#5a4632');
    L.box(0, -0.18, 0, 0.04, 0.04, 1.45, '#5a4632');
    L.box(0, 0.04, 0.72, 0.68, 0.04, 0.88, '#f7f8f4');
    // Pyramid / flow diagram drawn on flipchart pad
    L.box(0, 0.065, 1.35, 0.46, 0.01, 0.035, '#2f6fd1');
    L.box(-0.05, 0.065, 1.18, 0.36, 0.01, 0.035, '#c8323c');
    L.box(0.02, 0.065, 1.02, 0.42, 0.01, 0.035, '#2f9d55');
    L.box(0, 0.065, 0.86, 0.28, 0.01, 0.08, '#f2c12e');
  },
  recycleBins(B, it) {
    const cols = ['#2f6fd1', '#3b9455', '#424652'];
    const step = it.w / 3;
    const bw = Math.min(0.42, step - 0.05);
    for (let k = 0; k < 3; k++) {
      B.box(it.x + k * step, it.y + 0.04, 0, bw, 0.34, 0.62, cols[k]);
      B.box(it.x + k * step - 0.01, it.y + 0.03, 0.62, bw + 0.02, 0.36, 0.05, shade(cols[k], -0.2));
      B.box(it.x + k * step + bw * 0.3, it.y + 0.025, 0.34, bw * 0.4, 0.015, 0.14, '#fbfaf4');
    }
  },
  greenLockers(B, it) {
    B.box(it.x, it.y, 0, it.w, it.d, 1.55, '#4eb05b');
    for (let k = 0; k < 4; k++) {
      B.box(it.x - 0.01, it.y + 0.04 + k * (it.d / 4), 0.06, 0.02, it.d / 4 - 0.08, 1.42, '#3b8c46');
      B.box(it.x - 0.02, it.y + 0.12 + k * (it.d / 4), 0.85, 0.015, 0.04, 0.08, '#d8dadf', { metal: 0.5 });
    }
  },
  loungeChair(B, it) {
    const L = B.at(it.x + it.w / 2, it.y + it.d / 2, 0);
    const c = '#b52f6a';
    L.box(0, 0.04, 0.1, it.w - 0.06, it.d - 0.08, 0.24, c);
    L.box(0, -it.d / 2 + 0.08, 0.1, it.w - 0.06, 0.14, 0.54, shade(c, -0.1));
    L.box(-it.w / 2 + 0.08, 0.02, 0.1, 0.12, it.d - 0.08, 0.38, shade(c, -0.15));
    L.box(it.w / 2 - 0.08, 0.02, 0.1, 0.12, it.d - 0.08, 0.38, shade(c, -0.15));
  },
  artEasel(B, it) {
    const cx = it.x + it.w / 2;
    const cz = it.y + it.d / 2;
    const L = B.at(cx, cz, it.variant === 'teapot' ? -Math.PI / 8 : Math.PI / 8);
    L.box(-0.22, 0, 0, 0.04, 0.04, 1.48, '#6b4f35');
    L.box(0.22, 0, 0, 0.04, 0.04, 1.48, '#6b4f35');
    L.box(0, -0.2, 0, 0.04, 0.04, 1.48, '#6b4f35');
    L.box(0, 0.04, 0.56, 0.64, 0.06, 0.04, '#6b4f35');
    L.box(0, 0.04, 0.6, 0.64, 0.04, 0.78, '#5a3f28');
    L.box(0, 0.055, 0.64, 0.56, 0.02, 0.7, '#fbfaf4');
    if (it.variant === 'teapot') {
      L.box(0, 0.062, 0.66, 0.48, 0.015, 0.6, '#f4e3d7');
      L.box(0, 0.068, 0.8, 0.2, 0.012, 0.18, '#6fa8dc');
      L.box(0.12, 0.068, 0.94, 0.08, 0.012, 0.08, '#e27d60');
    } else {
      L.box(0, 0.062, 0.66, 0.48, 0.015, 0.6, '#a8d1f0');
      L.box(0, 0.068, 0.74, 0.44, 0.012, 0.18, '#68a357');
      L.box(-0.04, 0.072, 0.88, 0.24, 0.012, 0.18, '#d8d5cc');
    }
  },
  galleryBench(B, it) {
    B.box(it.x, it.y, 0.34, it.w, it.d, 0.07, DARK_WOOD);
    B.box(it.x + 0.06, it.y + 0.06, 0.41, it.w - 0.12, it.d - 0.12, 0.03, '#d9cfc1');
    for (const [ox, oz] of [[0.08, 0.08], [it.w - 0.14, 0.08], [0.08, it.d - 0.14], [it.w - 0.14, it.d - 0.14]]) {
      B.box(it.x + ox, it.y + oz, 0, 0.06, 0.06, 0.34, '#3a3a44');
    }
  },
  annexShelf(B, it) {
    // TV-show commercial steel/putty archive shelving unit with Dunder Mifflin banker boxes & HR ring binders
    B.box(it.x, it.y, 0, it.w, it.d, 1.78, '#7a808c', { metal: 0.3, rough: 0.55 });
    for (const sy of [0.06, 0.48, 0.9, 1.32, 1.74]) {
      B.box(it.x - 0.015, it.y + 0.01, sy, it.w + 0.02, it.d - 0.02, 0.035, '#9ea4b0', { metal: 0.35 });
    }
    const binderCols = ['#2f3b52', '#4a5260', '#5c3d46', '#3d5245', '#d9b578'];
    for (let row = 0; row < 4; row++) {
      const by = 0.095 + row * 0.42;
      if (row % 2 === 0) {
        // Row of kraft/manila cardboard archive banker boxes with white lids & blue labels
        for (let k = 0; k < 5; k++) {
          const bz = it.y + 0.1 + k * 0.52;
          B.box(it.x - 0.01, bz, by, 0.44, 0.44, 0.28, '#c9ab7c');
          B.box(it.x - 0.02, bz - 0.01, by + 0.26, 0.46, 0.46, 0.045, '#fbfaf4');
          B.box(it.x - 0.022, bz + 0.12, by + 0.1, 0.015, 0.2, 0.1, '#2f6fd1');
        }
      } else {
        // Row of upright 3-ring HR & accounting binders
        for (let k = 0; k < 14; k++) {
          const bz = it.y + 0.08 + k * 0.185;
          B.box(it.x - 0.01, bz, by, 0.36, 0.14, 0.31, binderCols[(k + row) % binderCols.length]);
          B.box(it.x - 0.015, bz + 0.04, by + 0.2, 0.01, 0.06, 0.07, '#fbfaf4');
        }
      }
    }
  },
  annexCabinet(B, it) {
    // Putty-beige commercial steel 2-drawer lateral filing cabinet matching the TV-show Annex & blueprint
    const bodyCol = '#c4c0b2';
    B.box(it.x, it.y, 0, it.w, it.d, 0.74, bodyCol, { metal: 0.18, rough: 0.62 });
    B.box(it.x - 0.015, it.y - 0.015, 0.74, it.w + 0.03, it.d + 0.03, 0.035, '#a8a496');
    B.box(it.x - 0.005, it.y - 0.005, 0.37, it.w + 0.01, it.d + 0.01, 0.014, '#7c796e');
    const pulls = it.single ? [0] : [-0.15, 0.15];
    for (const y of [0.22, 0.56]) {
      for (const off of pulls) {
        if (it.face === 'N') B.box(it.x + it.w / 2 + off - 0.045, it.y - 0.018, y, 0.09, 0.022, 0.024, '#3b3f4a', { metal: 0.6 });
        else if (it.face === 'S') B.box(it.x + it.w / 2 + off - 0.045, it.y + it.d - 0.004, y, 0.09, 0.022, 0.024, '#3b3f4a', { metal: 0.6 });
        else if (it.face === 'E') B.box(it.x + it.w - 0.004, it.y + it.d / 2 + off - 0.045, y, 0.022, 0.09, 0.024, '#3b3f4a', { metal: 0.6 });
        else if (it.face === 'W') B.box(it.x - 0.018, it.y + it.d / 2 + off - 0.045, y, 0.022, 0.09, 0.024, '#3b3f4a', { metal: 0.6 });
      }
    }
    // Stacked file folders or banker box on top of wide lateral cabinets
    if (!it.single && Math.max(it.w, it.d) >= 0.85) {
      B.box(it.x + 0.12, it.y + 0.12, 0.775, 0.26, 0.22, 0.03, '#d9b578');
      B.box(it.x + 0.14, it.y + 0.14, 0.805, 0.22, 0.18, 0.02, '#fbfaf4');
    }
  },
  annexStand(B, it) {
    // Low putty-grey utility / laser-printer stand attached to the south end of the right vertical annex desk
    B.box(it.x, it.y, 0, it.w, it.d, DESK_H + 0.02, '#989488', { rough: 0.65 });
    B.box(it.x - 0.015, it.y - 0.015, DESK_H + 0.02, it.w + 0.03, it.d + 0.03, 0.035, '#b6b2a6');
    // HP-style office laser printer with paper tray & status LED on top
    B.box(it.x + 0.07, it.y + 0.07, DESK_H + 0.055, it.w - 0.14, it.d - 0.14, 0.22, '#dcdee4');
    B.box(it.x + 0.11, it.y + 0.11, DESK_H + 0.275, it.w - 0.22, it.d - 0.22, 0.03, '#3a3e4a');
    B.box(it.x + 0.14, it.y + 0.14, DESK_H + 0.305, 0.18, 0.14, 0.01, '#fbfaf4');
  },
  annexChair(B, it) {
    addChair(B, { x: it.x + it.w / 2, y: it.y + it.d / 2, side: it.side || 'N' }, '#2b2e3a', false);
  },
  receptionCredenza(B, it) {
    // Low half-wall divider & planter credenza separating Erin's reception from Angela's accounting cluster (matching blueprint)
    B.box(it.x - 0.15, it.y - 0.05, 0, it.w + 0.25, 0.06, 1.05, '#9aa2ad');
    B.box(it.x - 0.16, it.y - 0.06, 1.05, it.w + 0.27, 0.08, 0.035, DARK_WOOD);
    // Low wood credenza cabinet attached to south face of divider
    B.box(it.x, it.y, 0, it.w, it.d, 0.72, WOOD);
    B.box(it.x - 0.02, it.y - 0.015, 0.72, it.w + 0.04, it.d + 0.03, 0.035, shade(WOOD, -0.12));
    // Sliding cabinet door seam & handles on south face
    B.box(it.x + it.w / 2 - 0.008, it.y + it.d, 0.08, 0.016, 0.012, 0.62, shade(WOOD, -0.22));
    B.box(it.x + it.w / 2 - 0.09, it.y + it.d + 0.005, 0.42, 0.05, 0.018, 0.02, '#c8ccd4', { metal: 0.5 });
    B.box(it.x + it.w / 2 + 0.04, it.y + it.d + 0.005, 0.42, 0.05, 0.018, 0.02, '#c8ccd4', { metal: 0.5 });
    // Ledger stacks on left + leafy potted plant on right end of credenza (matching blueprint icon)
    B.box(it.x + 0.22, it.y + 0.1, 0.755, 0.34, 0.24, 0.08, '#344055');
    B.box(it.x + 0.64, it.y + 0.1, 0.755, 0.3, 0.22, 0.06, '#d9b578');
    const px = it.x + it.w - 0.52;
    const pz = it.y + it.d / 2;
    B.cyl(px, pz, 0.755, 0.09, 0.13, '#b4573a');
    B.ball(px, pz, 0.96, 0.13, '#3b9455');
    B.ball(px + 0.07, pz - 0.04, 0.91, 0.095, '#2f7a45');
    B.ball(px - 0.06, pz + 0.04, 0.92, 0.095, '#4bab63');
  },
  podCabinet(B, it) {
    // Low storage cabinet attached to ends of desk pods (Dwight, Phyllis, Meredith/Creed, Darryl SE corner)
    B.box(it.x, it.y, 0, it.w, it.d, DESK_H - 0.01, WOOD);
    B.box(it.x - 0.018, it.y - 0.018, DESK_H - 0.01, it.w + 0.036, it.d + 0.036, 0.035, shade(WOOD, -0.14));
    B.box(it.x - 0.005, it.y - 0.005, (DESK_H - 0.01) / 2, it.w + 0.01, it.d + 0.01, 0.014, shade(WOOD, -0.22));
    // File folders / reference trays on top
    B.box(it.x + 0.12, it.y + 0.08, DESK_H + 0.025, 0.26, it.d - 0.16, 0.035, '#d9b578');
    B.box(it.x + it.w - 0.36, it.y + 0.08, DESK_H + 0.025, 0.24, it.d - 0.16, 0.05, '#3b4252');
    if (it.withRoundBin) {
      // Adjacent round wastebasket/stool on the left of Meredith & Creed's north pod cabinet (matching blueprint circle)
      B.cyl(it.x - 0.18, it.y + it.d / 2, 0, 0.13, 0.36, '#4a5060');
      B.cyl(it.x - 0.18, it.y + it.d / 2, 0.34, 0.11, 0.03, '#fbfaf4');
    }
  },
  darrylConsole(B, it) {
    // Darryl's east-wall wooden credenza console with center table lamp & south round bin (matching blueprint)
    B.box(it.x, it.y, 0, it.w, it.d, 0.72, WOOD);
    B.box(it.x - 0.02, it.y - 0.02, 0.72, it.w + 0.04, it.d + 0.04, 0.038, shade(WOOD, -0.14));
    // Warm table lamp centered on the console
    const cx = it.x + it.w / 2;
    const cz = it.y + it.d / 2;
    B.cyl(cx, cz, 0.758, 0.068, 0.15, '#3a2a22');
    B.cyl(cx, cz, 0.91, 0.135, 0.15, '#f5ebd6', { emissive: '#5a4828', emissiveIntensity: 0.3 });
    // Binder stack & small stereo speaker on console ends
    B.box(it.x + 0.08, it.y + 0.12, 0.758, 0.24, 0.22, 0.06, '#2f3b52');
    B.box(it.x + 0.08, it.y + it.d - 0.32, 0.758, 0.22, 0.2, 0.14, '#22252e');
    // Round waste/utility bin just south of the console (matching blueprint circle icon at x = 13.22, y = 15.0)
    B.cyl(cx, it.y + it.d + 0.22, 0, 0.135, 0.38, '#4a5060');
  },
};

function addFurniture(B, scene) {
  for (const it of FURNITURE) FURNISH[it.kind](B, it);
  // Center Annex cubicle island spine & wing panels (putty-taupe padded fabric with charcoal steel trim)
  B.box(21.92, 6.78, 0, 0.07, 2.62, LOW_H, '#b6b2a6', { rough: 0.9 });
  B.box(21.915, 6.77, LOW_H, 0.08, 2.64, 0.04, '#3b3f4a', { metal: 0.35 });
  B.box(21.915, 6.77, 0, 0.08, 0.05, LOW_H + 0.04, '#3b3f4a');
  B.box(21.915, 9.37, 0, 0.08, 0.05, LOW_H + 0.04, '#3b3f4a');
  // Fabric tackboard strip on the south face of the y = 12.0 partition above the upper Kelly-pod desk
  B.box(23.7, 12.055, 0.74, 2.1, 0.015, 0.34, '#8a98a8');
  for (const r of RECEPTION) {
    // Desk height base + raised outer transaction counter ledge matching the TV show reception desk
    B.box(r.x, r.y, 0, r.w, r.d, DESK_H, DARK_WOOD);
    B.box(r.x - 0.02, r.y - 0.02, DESK_H, r.w + 0.04, r.d + 0.04, 0.04, WOOD);
  }
  // Raised L-shaped reception transaction counter top (north front & east front, with curved NE outer corner)
  B.box(0.85, 6.45, DESK_H + 0.04, 1.9, 0.24, 0.28, DARK_WOOD);
  B.box(0.82, 6.42, 1.02, 1.96, 0.3, 0.045, '#d3bb93');
  B.box(2.51, 6.69, DESK_H + 0.04, 0.24, 1.86, 0.28, DARK_WOOD);
  B.box(2.48, 6.69, 1.02, 0.3, 1.89, 0.045, '#d3bb93');
  // Curved NE outer corner pillar of the reception counter
  B.cyl(2.48, 6.72, 0, 0.27, 1.02, DARK_WOOD);
  B.cyl(2.48, 6.72, 1.02, 0.3, 0.045, '#d3bb93');
  // Reception computer monitor, multi-line switchboard console, visitor logbook & Jelly Belly candy bowl
  B.box(1.5, 6.76, DESK_H + 0.04, 0.48, 0.05, 0.31, '#2f333e');
  B.box(1.52, 6.84, DESK_H + 0.04, 0.32, 0.12, 0.02, '#d9dbe0'); // keyboard facing Erin
  B.box(2.24, 7.25, DESK_H + 0.04, 0.18, 0.24, 0.055, '#22252e'); // multi-line phone switchboard
  B.box(1.1, 6.5, 1.065, 0.26, 0.2, 0.02, '#fbfaf4'); // visitor sign-in logbook on upper counter
  B.cyl(2.62, 7.65, 1.065, 0.085, 0.05, '#cfe4f2', { opacity: 0.65, rough: 0.2 });
  B.cyl(2.62, 7.65, 1.075, 0.072, 0.035, '#f48fc4'); // Pam/Erin's candy dish on east counter ledge
  addChair(B, SEATS.erin);

  // Accounting desk dividers (separating Angela, Kevin and Oscar) with fabric tack-panels
  B.box(0.85, 12.0, 0, 1.9, 0.05, 1.05, '#9aa2ad');
  B.box(0.84, 11.99, 1.05, 1.92, 0.07, 0.03, DARK_WOOD);
  B.box(2.73, 11.2, 0, 0.05, 1.65, 1.05, '#9aa2ad');
  B.box(2.72, 11.19, 1.05, 0.07, 1.67, 0.03, DARK_WOOD);
  // Sales cluster low desk privacy dividers (between Pam & Dwight, Phyllis & Stanley, Meredith & Creed)
  B.box(6.08, 7.57, DESK_H, 0.04, 1.86, 0.34, '#8e96a3');
  B.box(10.18, 7.47, DESK_H, 0.04, 1.86, 0.34, '#8e96a3');
  B.box(7.38, 12.32, DESK_H, 0.035, 1.86, 0.34, '#8e96a3');

  // ---- Iconic TV Show Set Props & Easter Eggs ----
  // 1) The Homer Simpson plush doll sitting perched on the pod cabinet between Sales & Accounting (x = 6.46, z = 9.64)
  B.box(6.42, 9.61, DESK_H + 0.025, 0.09, 0.07, 0.06, '#3b73b9'); // blue pants
  B.box(6.42, 9.59, DESK_H + 0.085, 0.09, 0.06, 0.08, '#fbfaf4'); // white polo shirt
  B.ball(6.465, 9.62, DESK_H + 0.2, 0.048, '#f5d130'); // Homer's yellow head
  B.ball(6.465, 9.65, DESK_H + 0.185, 0.025, '#c8a67a'); // muzzle

  // 2) "FROGGY 101" yellow & green radio bumper sticker on Dwight's desk privacy divider (x = 6.122, z = 8.92)
  B.box(6.118, 8.85, DESK_H + 0.16, 0.012, 0.26, 0.09, '#f5d738');
  B.box(6.122, 8.87, DESK_H + 0.18, 0.012, 0.22, 0.045, '#2b8a44');

  // 3) Angela's infamous "Jazz Babies" poster (two babies playing saxophones, "Conflict Resolution" S2E21) on her accounting divider
  B.box(1.22, 11.98, 0.68, 0.34, 0.016, 0.26, '#f4cad8'); // pastel pink poster
  B.ball(1.31, 11.975, 0.82, 0.032, '#f5cfb2'); // baby 1 head
  B.ball(1.45, 11.975, 0.82, 0.032, '#f5cfb2'); // baby 2 head
  B.box(1.28, 11.972, 0.85, 0.06, 0.014, 0.02, '#2b2e3a'); // baby 1 fedora
  B.box(1.42, 11.972, 0.85, 0.06, 0.014, 0.02, '#2b2e3a'); // baby 2 fedora
  B.box(1.32, 11.972, 0.74, 0.025, 0.014, 0.06, '#e8c13a'); // gold saxophone 1
  B.box(1.46, 11.972, 0.74, 0.025, 0.014, 0.06, '#e8c13a'); // gold saxophone 2

  // 4) Kevin's Famous Chili stockpot & ladle on the accounting south credenza (x = 1.4, z = 15.58, "Casual Friday" S5E26)
  B.cyl(1.42, 15.58, 0.76, 0.13, 0.17, '#cfd5de', { metal: 0.75, rough: 0.25 });
  B.cyl(1.42, 15.58, 0.925, 0.12, 0.015, '#9e2a1b'); // red chili inside pot
  B.box(1.26, 15.56, 0.87, 0.32, 0.035, 0.02, '#8a929e', { metal: 0.7 }); // stockpot side handles

  // 5) Michael's Office Wall Landmarks:
  //    a) Framed "Certificate of Authenticity — Quality Seyko Timepiece" behind Michael's desk (x = 5.1, z = 0.03)
  B.box(5.1, 0.03, 1.32, 0.42, 0.025, 0.32, '#5a3f28');
  B.box(5.13, 0.04, 1.35, 0.36, 0.02, 0.26, '#fbf8ee');
  B.box(5.2, 0.048, 1.51, 0.22, 0.015, 0.03, '#d4af37', { metal: 0.6 });
  //    b) Glowing "St. Pauli Girl" neon sign on Michael's west wall ("Dinner Party", S4E13)
  B.box(3.06, 2.35, 1.28, 0.03, 0.46, 0.48, '#1b202e');
  B.box(3.075, 2.39, 1.32, 0.02, 0.38, 0.4, '#38d478', { emissive: '#2ec468', emissiveIntensity: 0.55 });
  B.box(3.082, 2.46, 1.42, 0.02, 0.24, 0.2, '#ff4d79', { emissive: '#ff4d79', emissiveIntensity: 0.65 });

  // 6) "IT IS YOUR BIRTHDAY." banner with Dwight & Jim's brown and grey half-inflated balloons ("Lecture Circuit", S5E16)
  //    Mounted on the bullpen-facing kitchen wall below the water cooler (x = 13.43, z = 9.35..10.75, y = 1.54)
  B.box(13.432, 9.38, 1.48, 0.018, 1.32, 0.22, '#fbfaf4');
  B.box(13.43, 9.36, 1.47, 0.014, 1.36, 0.24, '#2b2e3a');
  // Taped brown & grey deflated balloons flanking the banner
  for (const [bz, by, col] of [[9.26, 1.64, '#6b4c35'], [9.31, 1.42, '#7c828d'], [10.76, 1.62, '#7c828d'], [10.82, 1.44, '#6b4c35']]) {
    B.ball(13.41, bz, by, 0.055, col);
  }
  if (scene) {
    const bdaySign = textPlane('IT IS YOUR BIRTHDAY.', { size: 0.056, color: '#141418', opacity: 1, weight: 900 });
    bdaySign.rotation.y = -Math.PI / 2;
    bdaySign.position.set(13.415, 1.59, 10.04);
    scene.add(bdaySign);
  }

  // Detailed area rugs with woven borders
  B.box(3.65, 2.9, 0.003, 3.2, 1.4, 0.01, '#d9cfc1');
  B.box(3.7, 2.95, 0.005, 3.1, 1.3, 0.012, '#7b3f4a');
  B.box(1.15, 3.15, 0.003, 1.6, 2.3, 0.01, '#d4cab8');
  B.box(1.2, 3.2, 0.005, 1.5, 2.2, 0.012, '#4b6a5c');
  B.box(0.15, 0.6, 0.004, 1.2, 1.2, 0.014, '#3e4a3f');
  B.box(6.35, 15.65, 0.004, 0.8, 0.32, 0.012, '#2f9d55');
  // Pam's gallery rug
  B.box(14.8, 0.9, 0.004, 4.5, 2.7, 0.01, '#6b3e46');
  B.box(14.95, 1.05, 0.006, 4.2, 2.4, 0.01, '#dfd6c5');
  // Kitchen striped runner rug
  const stripes = ['#c8323c', '#e6d8b8', '#3c5a78', '#d47a34', '#4e7d5b', '#b89f6d', '#2b2e3a'];
  for (let k = 0; k < 14; k++) {
    B.box(14.1 + k * 0.19, 6.45, 0.005, 0.17, 0.85, 0.012, stripes[k % stripes.length]);
  }
  // Wall decor: framed pictures & fire extinguisher with nozzle
  B.box(20.6, 0.03, 1.2, 0.9, 0.03, 0.65, '#3a3a44');
  B.box(20.67, 0.05, 1.27, 0.76, 0.02, 0.51, '#d8c39b');
  B.cyl(13.35, 5.7, 0.95, 0.06, 0.36, '#c8323c');
  B.cyl(13.35, 5.7, 1.31, 0.025, 0.06, '#22252e');
}

function addClock(scene) {
  const grp = new THREE.Group();
  grp.position.set(13.75, 2.15, 0.03);
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 28), new THREE.MeshStandardMaterial({ color: '#fbfbf6' }));
  face.rotation.x = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.025, 28), new THREE.MeshStandardMaterial({ color: '#32353d', roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.z = -0.01;
  // 12 hour tick markers around the dial
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.032, 0.008), new THREE.MeshBasicMaterial({ color: '#2b2e38' }));
    tick.position.set(Math.sin(a) * 0.165, Math.cos(a) * 0.165, 0.018);
    tick.rotation.z = -a;
    grp.add(tick);
  }
  const hand = (len, w, color, zOff = 0.02) => {
    const pivot = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.01), new THREE.MeshBasicMaterial({ color }));
    m.position.y = len / 2;
    pivot.add(m);
    pivot.position.z = zOff;
    grp.add(pivot);
    return pivot;
  };
  grp.add(face, rim);
  const hour = hand(0.105, 0.024, '#1d1d24', 0.02);
  const minute = hand(0.16, 0.018, '#1d1d24', 0.022);
  const second = hand(0.17, 0.01, '#c8323c', 0.025);
  scene.add(grp);
  return {
    setClock(date) {
      hour.rotation.z = -(((date.getHours() % 12) + date.getMinutes() / 60) / 12) * Math.PI * 2;
      minute.rotation.z = -((date.getMinutes() + date.getSeconds() / 60) / 60) * Math.PI * 2;
      second.rotation.z = -(date.getSeconds() / 60) * Math.PI * 2;
    },
    secondHand: second,
  };
}

/** Jim's favourite prank: Dwight's stapler in gelatin. Hidden until Jim strikes. */
function addJello(scene) {
  const d = DESKS.find((x) => x.owner === 'dwight');
  const grp = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.015, 16), new THREE.MeshStandardMaterial({ color: '#fbfaf4' }));
  plate.position.y = -0.075;
  const stapler = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.05), new THREE.MeshStandardMaterial({ color: '#2b2e38' }));
  const jelly = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.12, 0.15, 16),
    new THREE.MeshStandardMaterial({ color: '#f2c83b', transparent: true, opacity: 0.62, roughness: 0.12 }),
  );
  grp.add(plate, stapler, jelly);
  grp.position.set(d.x + d.w / 2, DESK_H + 0.14, d.y + 0.45);
  grp.visible = false;
  scene.add(grp);
  return grp;
}

/** Dynamic animated props: coffee steam, water cooler bubbles, copier scanner beam, bobbleheads. */
function buildDynamicEnvironmentProps(scene, dynamicProps) {
  // 1. Rising steam puffs above the kitchen coffee maker (x: 14.35, z: 5.92)
  const steamPuffs = [];
  const steamMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.32, depthWrite: false });
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.032, 1), steamMat.clone());
    puff.position.set(14.35, 1.15 + i * 0.08, 5.92);
    scene.add(puff);
    steamPuffs.push({ mesh: puff, phase: i * 1.57 });
  }

  // 2. Rising air bubbles inside the water cooler jug (x: 13.16, z: 8.66, y: 0.96..1.34)
  const bubbles = [];
  const bubMat = new THREE.MeshBasicMaterial({ color: '#e6f7ff', transparent: true, opacity: 0.75 });
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.016, 1), bubMat);
    b.position.set(13.16 + ((i % 3) - 1) * 0.04, 0.98 + i * 0.07, 8.66 + ((i % 2) - 0.5) * 0.04);
    scene.add(b);
    bubbles.push({ mesh: b, phase: i * 1.3 });
  }

  // 3. Copier green scanner light bar (sweeps when someone uses the copier at x: 0.16..0.94, z: 14.15..14.89)
  const scanBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.015, 0.56),
    new THREE.MeshBasicMaterial({ color: '#45cf86', transparent: true, opacity: 0.85 }),
  );
  scanBar.position.set(0.55, 0.905, 14.52);
  scanBar.visible = false;
  scene.add(scanBar);

  // 4. Add bobbleheads to the scene
  for (const bh of dynamicProps.bobbleheads) {
    scene.add(bh.mesh);
  }

  // 4b. Animated bouncing "DVD Video" logo on the Conference Room TV screen ("Launch Party", S4E3)
  const dvdCols = ['#ff4da6', '#45cf86', '#4f8cff', '#f2c12e', '#ff7a33', '#b86bff'];
  const dvdMat = new THREE.MeshBasicMaterial({ color: dvdCols[0] });
  const dvdLogo = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.13, 0.24), dvdMat);
  dvdLogo.position.set(7.694, 1.45, 2.2);
  scene.add(dvdLogo);
  let lastDvdBounce = -1;

  // 5. Warm interior ceiling accent lights so rooms have realistic depth and glow
  const roomLights = [
    new THREE.PointLight('#fff3dc', 0.45, 9),
    new THREE.PointLight('#fff3dc', 0.4, 8),
    new THREE.PointLight('#fff3dc', 0.4, 8),
  ];
  roomLights[0].position.set(7.5, 2.3, 8.5); // Bullpen
  roomLights[1].position.set(5.2, 2.3, 2.2); // Michael's office
  roomLights[2].position.set(16.5, 2.3, 7.2); // Kitchen / Gallery
  for (const l of roomLights) scene.add(l);

  return function updateProps(now, dt, { jello, copierActive = false, coolerActive = false } = {}) {
    // Bouncing Conference Room TV DVD screensaver cube
    const tri = (t) => 1 - Math.abs((t % 2) - 1);
    const tx = now * 0.42;
    const ty = now * 0.31 + 0.37;
    dvdLogo.position.z = 1.59 + tri(tx) * 1.22;
    dvdLogo.position.y = 1.14 + tri(ty) * 0.67;
    const bounceCount = Math.floor(tx) + Math.floor(ty);
    if (bounceCount !== lastDvdBounce) {
      lastDvdBounce = bounceCount;
      dvdMat.color.set(dvdCols[Math.abs(bounceCount) % dvdCols.length]);
    }
    // Coffee steam puffs drift up and fade
    for (const p of steamPuffs) {
      const cycle = ((now * 0.65 + p.phase) % 1);
      p.mesh.position.y = 1.12 + cycle * 0.28;
      p.mesh.position.x = 14.35 + Math.sin(now * 2.2 + p.phase) * 0.03;
      p.mesh.scale.setScalar(0.7 + cycle * 0.9);
      p.mesh.material.opacity = Math.sin(cycle * Math.PI) * 0.35;
    }
    // Water cooler bubbles rise
    const bubSpeed = coolerActive ? 1.8 : 0.7;
    for (const b of bubbles) {
      const cycle = ((now * bubSpeed + b.phase) % 1);
      b.mesh.position.y = 0.97 + cycle * 0.36;
      b.mesh.position.x = 13.16 + Math.sin(now * 4 + b.phase) * 0.045;
    }
    // Copier scanner bar sweeps when active or periodically
    const scanOn = copierActive || (Math.floor(now) % 19 === 0);
    scanBar.visible = scanOn;
    if (scanOn) {
      scanBar.position.x = 0.55 + Math.sin(now * 5.5) * 0.26;
    }
    // Dwight's bobblehead gentle nod
    for (const bh of dynamicProps.bobbleheads) {
      bh.mesh.rotation.x = Math.sin(now * 5.2) * 0.09;
      bh.mesh.rotation.z = Math.cos(now * 4.1) * 0.06;
    }
    // Jello wobble when visible
    if (jello && jello.visible) {
      jello.scale.y = 1 + Math.sin(now * 11) * 0.035;
      jello.scale.x = 1 - Math.sin(now * 11) * 0.02;
    }
  };
}

/**
 * @returns {{ walls, skyMats, monitors, jello, setClock, updateProps }}
 */
export function buildBuilding(scene) {
  // Ground outside the building, plus realistic parking lot & greenery border
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 140),
    new THREE.MeshStandardMaterial({ color: '#131a2c', roughness: 0.98 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(GX / 2, -0.02, GY / 2);
  ground.receiveShadow = true;
  scene.add(ground);

  addFloor(scene, 0, 0, GX, GY, 'bullpen', 0);
  for (const r of ROOMS) addFloor(scene, r.x, r.y, r.w, r.d, r.key, 0.004);

  const { walls, skyMats } = buildOuterWalls(scene);

  const B = new Batcher();
  // Perimeter curb & exterior landscaped hedge bushes outside the windows
  B.box(-0.18, -0.18, 0, GX + 0.36, 0.18, 0.15, '#3b4257');
  B.box(-0.18, GY, 0, GX + 0.36, 0.18, 0.15, '#3b4257');
  B.box(-0.18, 0, 0, 0.18, GY, 0.15, '#3b4257');
  B.box(GX, 0, 0, 0.18, GY, 0.15, '#3b4257');

  const dynamicProps = { bobbleheads: [] };
  addInteriorWalls(B, scene);
  const monitors = addDesks(B, scene, dynamicProps);
  addFurniture(B, scene);
  B.build(scene);

  const clock = addClock(scene);
  const jello = addJello(scene);
  const updateProps = buildDynamicEnvironmentProps(scene, dynamicProps);

  return {
    walls,
    skyMats,
    monitors,
    jello,
    setClock: clock.setClock,
    updateProps: (now, dt, state) => {
      clock.secondHand.rotation.z = -((now % 60) / 60) * Math.PI * 2;
      updateProps(now, dt, { jello, ...state });
    },
  };
}
