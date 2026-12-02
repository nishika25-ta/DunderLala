// The floor plan: rooms, walls, desks, furniture, seats and the walking grid.
// Coordinates are tiles (x runs down-right on screen, y runs down-left). Walls sit on
// half-tile lines so the 0.5-tile walking grid has a clean edge on either side of them.
export const GX = 26; // office size in tiles
export const GY = 16;

// ------------------------------------------------------------------ rooms (for floor colour)

export const ROOMS = [
  { key: 'michael', x: 3, y: 0, w: 4.5, d: 4.5 },
  { key: 'conference', x: 7.5, y: 0, w: 5.5, d: 4.5 },
  { key: 'break', x: 22, y: 0, w: 4, d: 6 },
  { key: 'kitchen', x: 13.5, y: 5.5, w: 6, d: 3.5 },
  { key: 'closet', x: 14.8, y: 9, w: 2.0, d: 1.5 },
  { key: 'mens', x: 13.5, y: 10.5, w: 3, d: 5.5 },
  { key: 'womens', x: 16.5, y: 10.5, w: 3, d: 5.5 },
  { key: 'darryl', x: 10.5, y: 13, w: 3, d: 3 },
  { key: 'annex', x: 19.5, y: 6, w: 6.5, d: 10 },
];

export function roomAt(x, y) {
  for (const r of ROOMS) {
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.d) return r.key;
  }
  return 'bullpen';
}

// ------------------------------------------------------------------ walls
// axis 'h' = runs along x at y = at; axis 'v' = runs along y at x = at. kind: 'solid' | 'glass'.

const h = (at, from, to, kind = 'solid') => ({ axis: 'h', at, from, to, kind });
const v = (at, from, to, kind = 'solid') => ({ axis: 'v', at, from, to, kind });

export const WALLS = [
  // Entrance vestibule south wall (door at x 0.8..1.8 swinging north into the vestibule)
  h(2.0, 0, 0.8), h(2.0, 1.8, 3.0),
  // Michael's office (matching blueprint: solid upper-west wall, west window y 2.5..4.0, solid SW corner, front window x 4.0..6.0, door at x 6.0..7.0)
  v(3, 0, 2.5), v(3, 2.5, 4.0, 'glass'), v(3, 4.0, 4.5),
  h(4.5, 3, 4.0), h(4.5, 4.0, 6.0, 'glass'), h(4.5, 7, 7.5), v(7.5, 0, 4.5),
  // conference room (door at x 7.5..8.5)
  h(4.5, 8.5, 13, 'glass'), v(13, 0, 4.5),
  // break room (door at y 4.5..5.5)
  v(22, 0, 4.5), v(22, 5.5, 6), h(6, 22, 26),
  // kitchen (doors: west at y 7..8, east at y 6.5..7.5, south into Ryan's closet at x 15.3..16.3)
  h(5.5, 13.5, 19.5), v(13.5, 5.5, 7), v(13.5, 8, 9), h(9, 13.5, 15.3), h(9, 16.3, 18.0), h(9, 19.0, 19.5), v(19.5, 5.5, 6.5), v(19.5, 7.5, 9),
  // Ryan's closet (tight utility closet x 14.8..16.8, y 9..10.5, opening north into the kitchen)
  v(14.8, 9, 10.5), v(16.8, 9, 10.5), v(19.5, 9, 10.5), h(10.5, 13.5, 19.5),
  // restrooms (doors at y 11..12)
  v(13.5, 10.5, 11), v(13.5, 12, 16), v(16.5, 10.5, 16), v(19.5, 10.5, 11), v(19.5, 12, 16),
  // Darryl's office (corner against the south wall and men's room; door at x 12.5..13.5)
  h(13, 10.5, 12.5, 'glass'), v(10.5, 13, 16, 'glass'),
  // Annex cubicles (matching blueprint: Kelly's divider with left return hook + bottom-left L-partition)
  h(12.0, 22.5, 26.0), v(22.5, 12.0, 12.65), v(20.8, 12.0, 16.0), h(12.0, 20.8, 21.9),
];

// ------------------------------------------------------------------ desks
// side: where the owner sits relative to the desk. N/W = behind it (we see their face over
// the desk), S/E = in front of it (we see the monitor screen).

const desk = (owner, x, y, w, d, side) => ({ owner, x, y, w, d, side });

export const DESKS = [
  desk('michael', 4.3, 1.35, 2.1, 0.9, 'N'),
  desk('jim', 5.2, 6.75, 1.8, 0.8, 'N'),
  desk('pam', 5.2, 7.55, 0.9, 1.9, 'W'),
  desk('dwight', 6.1, 7.55, 0.9, 1.9, 'E'),
  desk('andy', 9.3, 6.65, 1.8, 0.8, 'N'),
  desk('phyllis', 9.3, 7.45, 0.9, 1.9, 'W'),
  desk('stanley', 10.2, 7.45, 0.9, 1.9, 'E'),
  desk('angela', 0.85, 11.2, 1.9, 0.8, 'N'),
  desk('kevin', 0.85, 12.05, 1.9, 0.8, 'S'),
  desk('oscar', 2.75, 11.2, 0.82, 1.65, 'E'),
  desk('meredith', 6.5, 12.3, 0.9, 1.9, 'W'),
  desk('creed', 7.4, 12.3, 0.9, 1.9, 'E'),
  desk('darryl', 11.05, 14.15, 1.8, 0.82, 'S'),
  desk('ryan', 15.15, 9.88, 1.3, 0.56, 'N'),
  desk('toby', 25.05, 9.45, 0.85, 2.45, 'W'),
  desk('kelly', 23.65, 15.05, 2.25, 0.85, 'N'),
  desk(null, 23.65, 12.1, 2.25, 0.85, 'S'),
  desk(null, 21.1, 7.35, 0.85, 2.05, 'W'),
  desk(null, 21.95, 6.8, 0.85, 2.05, 'E'),
];

export function seatFor(d) {
  const cx = d.x + d.w / 2;
  const cy = d.y + d.d / 2;
  const gap = 0.45;
  if (d.side === 'N') return { x: cx, y: d.y - gap, flip: false };
  if (d.side === 'S') return { x: cx, y: d.y + d.d + gap, flip: true };
  if (d.side === 'W') return { x: d.x - gap, y: cy, flip: false };
  return { x: d.x + d.w + gap, y: cy, flip: true };
}

// reception: curved L-shaped counter facing North & East, Erin seated inside the curve (matching blueprint)
export const RECEPTION = [
  { x: 0.85, y: 6.45, w: 1.9, d: 0.58 },
  { x: 2.15, y: 7.03, w: 0.6, d: 1.52 },
];

export const SEATS = { erin: { x: 1.65, y: 7.55, flip: true, side: 'S' } };
for (const d of DESKS) {
  if (d.owner) SEATS[d.owner] = { ...seatFor(d), side: d.side };
}

// ------------------------------------------------------------------ other furniture
// kind decides how scenery.js draws it; every entry blocks walking over its footprint.

const f = (kind, x, y, w, d, extra = {}) => ({ kind, x, y, w, d, ...extra });

export const FURNITURE = [
  // entrance vestibule & waiting lounge (matching blueprint)
  f('plant', 2.48, 2.08, 0.42, 0.42),
  f('couch', 0.16, 2.45, 0.78, 2.38),
  f('sideTable', 0.16, 4.9, 0.58, 0.58),
  f('armchair', 3.05, 4.62, 0.72, 0.72),
  f('sideTable', 3.85, 4.64, 0.52, 0.52, { withPlant: true }),
  // erin's reception west side cabinet & south half-wall planter credenza (matching blueprint)
  f('credenza', 0.06, 7.1, 0.36, 0.88),
  f('receptionCredenza', 1.05, 8.58, 2.05, 0.42),
  // accounting & bullpen south (matching blueprint)
  f('copier', 0.16, 14.15, 0.78, 0.74),
  f('credenza', 1.15, 15.38, 2.55, 0.48),
  // sales pod 1 (Jim/Pam/Dwight) south attachments: bushy plant under Pam + low cabinet under Dwight
  f('plant', 5.3, 9.5, 0.5, 0.5, { big: true }),
  f('podCabinet', 6.0, 9.46, 0.92, 0.36),
  // sales pod 2 (Andy/Phyllis/Stanley) south attachments: low cabinet under Phyllis + square printer stand under Stanley
  f('podCabinet', 9.0, 9.38, 0.95, 0.38),
  f('annexStand', 10.02, 9.36, 0.56, 0.52),
  // meredith & creed pod north attachment: centered cabinet + round bin on left
  f('podCabinet', 6.95, 11.84, 1.0, 0.42, { withRoundBin: true }),
  // michael's office (matching blueprint: NW plant + small cabinet, NE credenza, W credenza, E side cabinet, SW lamp table, 1 west guest chair + 2 south guest chairs)
  f('plant', 3.12, 0.14, 0.44, 0.44),
  f('credenza', 3.65, 0.12, 0.68, 0.38),
  f('credenza', 6.25, 0.12, 1.05, 0.38),
  f('credenza', 3.08, 1.15, 0.42, 1.2),
  f('credenza', 7.04, 1.15, 0.36, 0.78),
  f('sideTable', 3.12, 3.92, 0.46, 0.46),
  f('guestChair', 3.16, 3.15, 0.48, 0.48, { rot: Math.PI / 2 }),
  f('guestChair', 4.35, 3.84, 0.48, 0.48, { rot: Math.PI }),
  f('guestChair', 5.05, 3.84, 0.48, 0.48, { rot: Math.PI }),
  f('tv', 7.62, 1.4, 0.15, 1.6),
  // conference room & bullpen north-east credenza (matching blueprint: spiky plant, long credenza, small square file cabinet)
  f('easel', 7.75, 0.35, 0.65, 0.85),
  f('podium', 7.75, 3.35, 0.48, 0.55),
  f('plant', 12.3, 0.25, 0.5, 0.5, { big: true }),
  f('plant', 12.3, 3.85, 0.45, 0.45),
  f('plant', 8.55, 4.58, 0.48, 0.48, { big: true }),
  f('credenza', 9.15, 4.58, 2.65, 0.48),
  f('annexCabinet', 12.15, 4.58, 0.52, 0.46, { face: 'S', single: true }),
  // bullpen east wall (outside kitchen wall: two stacked file cabinets north of kitchen door + water cooler & round stand south of door)
  f('annexCabinet', 12.92, 5.55, 0.5, 0.62, { face: 'W', single: true }),
  f('annexCabinet', 12.92, 6.2, 0.5, 0.62, { face: 'W', single: true }),
  f('cooler', 12.95, 8.45, 0.45, 0.45),
  // darryl's office (matching blueprint: NE corner plant, east-wall console with lamp & round bin, SE small cabinet)
  f('plant', 13.02, 13.12, 0.4, 0.4),
  f('darrylConsole', 13.02, 13.62, 0.4, 1.15),
  f('podCabinet', 12.6, 15.48, 0.78, 0.4),
  // kitchen
  f('counter', 14.0, 5.6, 3.4, 0.6),
  f('fridge', 17.6, 5.6, 0.8, 0.7),
  f('roundTable', 17.6, 7.2, 1.0, 1.0, { orange: true }),
  f('plant', 18.85, 6.0, 0.45, 0.45),
  f('recycleBins', 16.45, 8.48, 1.4, 0.42),
  // ryan's closet (built-in utility shelves on west & east walls of his cramped closet)
  // break room
  f('roundTable', 22.7, 0.9, 1.0, 1.0),
  f('roundTable', 24.4, 0.9, 1.0, 1.0),
  f('roundTable', 23.0, 3.9, 1.0, 1.0),
  f('vending', 25.2, 1.25, 0.7, 0.8, { color: '#3b4252' }),
  f('vending', 25.2, 2.2, 0.7, 0.8, { color: '#c8323c' }),
  f('vending', 25.2, 3.15, 0.7, 0.8, { color: '#2f6fd1' }),
  // hall + pam's gallery + annex
  f('plant', 14.7, 0.3, 0.45, 0.45),
  f('artEasel', 15.25, 1.5, 0.65, 0.75, { variant: 'building' }),
  f('galleryBench', 16.35, 2.35, 1.5, 0.55),
  f('artEasel', 18.25, 1.5, 0.65, 0.75, { variant: 'teapot' }),
  f('plant', 19.05, 0.3, 0.45, 0.45),
  f('couch', 20.2, 0.25, 1.5, 0.7, { wide: true }),
  f('sideTable', 19.65, 0.25, 0.45, 0.45),
  // annex blueprint furniture:
  // 1) attached to center staggered desks ("THE ANNEX"): north lateral cabinet, south square stand, top-right extra chair
  f('annexCabinet', 21.15, 6.85, 0.75, 0.48, { face: 'N' }),
  f('annexStand', 21.95, 8.85, 0.58, 0.55),
  f('annexChair', 23.15, 6.25, 0.44, 0.44, { side: 'N' }),
  // 2) east wall above Toby's desk: commercial steel/putty archive shelving unit + square filing cabinet
  f('annexShelf', 25.4, 6.05, 0.55, 2.75),
  f('annexCabinet', 25.3, 8.82, 0.65, 0.6, { face: 'W' }),
  // 3) west wall below kitchen-to-annex door: small upper cabinet + two wide lateral filing cabinets
  f('annexCabinet', 19.56, 7.65, 0.44, 0.6, { face: 'E', single: true }),
  f('annexCabinet', 19.56, 8.3, 0.56, 1.2, { face: 'E' }),
  f('annexCabinet', 19.56, 9.55, 0.56, 1.2, { face: 'E' }),
  // 4) south wall & bottom-left annex nook: two side-by-side lateral filing cabinets
  f('annexCabinet', 21.45, 15.42, 0.88, 0.52, { face: 'N' }),
  f('annexCabinet', 22.38, 15.42, 0.88, 0.52, { face: 'N' }),
  // restrooms (matching blueprint & TV show "Women's Appreciation")
  // Men's room (x: 13.5..16.5, y: 10.5..16): 3 south-wall sinks, 2 east-wall urinals with divider, 1 enclosed stall, paper towel dispenser
  f('mensVanity', 13.62, 15.32, 1.95, 0.54),
  f('urinal', 16.05, 12.05, 0.38, 0.44),
  f('urinal', 16.05, 13.05, 0.38, 0.44),
  f('mensStall', 15.15, 13.85, 1.28, 1.25),
  // Women's room (x: 16.5..19.5, y: 10.5..16): L-shaped lounge sofas + corner table, 3 east-wall vanity sinks, bottom-left enclosed stall
  f('bathroomCornerTable', 16.6, 10.58, 0.52, 0.52),
  f('bathroomSofaN', 17.18, 10.58, 1.22, 0.54),
  f('bathroomSofaW', 16.6, 11.18, 0.54, 1.45),
  f('womensVanity', 18.92, 12.45, 0.52, 3.25),
  f('womensStall', 16.58, 14.4, 1.32, 1.45),
];
for (let i = 0; i < 4; i++) {
  for (let j = 0; j < 3; j++) FURNITURE.push(f('confChair', 9.3 + i * 0.9, 0.7 + j * 1.15, 0.5, 0.5));
}

// ------------------------------------------------------------------ places people walk to

// `look` is the point a person faces once they arrive.
const p = (x, y, lx, ly) => ({ x, y, look: lx === undefined ? null : { x: lx, y: ly } });

export const PLACES = {
  michaelVisit: [p(4.75, 2.75, 5.35, 1.25), p(5.75, 2.75, 5.35, 1.25), p(5.25, 3.25, 5.35, 1.25)],
  michaelWindow: p(4.75, 0.75, 4.75, 0),
  entrance: p(1.25, 1.25, 0, 1.25),
  coffee: p(15.25, 6.75, 15.25, 5.6),
  vending: p(24.75, 3.25, 25.6, 3.25),
  cooler: p(12.25, 8.75, 13.15, 8.68),
  copier: p(1.25, 14.25, 0.55, 14.52),
  mens: p(14.75, 12.25, 14.75, 14),
  womens: p(17.75, 12.25, 17.75, 14),
  bullpen: p(8.25, 5.75, 8.25, 9),
  confFront: p(8.25, 2.25, 12, 2.25),
  confSeats: [0, 1, 2, 3].flatMap((i) => [0, 1, 2].map((j) => p(9.55 + i * 0.9, 0.95 + j * 1.15, 7.6, 0.95 + j * 1.15))),
  dwightDesk: p(7.75, 7.75, 7.45, 8.5),
  pamSide: p(4.25, 8.75, 4.75, 8.5),
  erinFront: p(3.25, 7.75, 1.65, 7.55),
  kevinSide: p(2.75, 13.75, 1.8, 13.3),
  ryanDoor: p(15.75, 8.25, 15.8, 9.43),
  tobySide: p(23.75, 10.75, 24.6, 10.68),
  stanleySide: p(11.75, 9.25, 11.55, 8.4),
  breakA: p(24.25, 2.25, 25.6, 2.6),
  breakB: p(24.25, 5.25, 26, 5.25),
  gallery: p(17.0, 1.85, 17.0, 0),
  patrol: [p(8.25, 5.75), p(12.25, 5.75), p(12.25, 10.25), p(5.25, 10.75), p(3.75, 9.75), p(1.75, 5.75)],
  creed: [p(0.75, 13.75, 0, 13.75), p(11.25, 3.75, 13, 3.75), p(24.75, 5.25, 26, 5.25), p(20.75, 3.25, 20.75, 0), p(9.75, 14.25, 10.5, 14.25)],
};

// ------------------------------------------------------------------ walking grid + pathfinding

const CELL = 0.5;
const NX = GX / CELL;
const NY = GY / CELL;
const idx = (i, j) => j * NX + i;

const blocked = new Uint8Array(NX * NY);
const chairCost = new Float32Array(NX * NY);
const wallAbove = new Uint8Array(NX * NY); // wall between (i, j-1) and (i, j)
const wallLeft = new Uint8Array(NX * NY); // wall between (i-1, j) and (i, j)

// Every chair and stool in the office (owned desk chairs, unowned annex desk chairs, guest/conf chairs, break stools)
export const ALL_CHAIRS = [
  { x: SEATS.erin.x, y: SEATS.erin.y, r: 0.34 },
  ...DESKS.map((d) => ({ ...seatFor(d), r: 0.34 })),
];
for (const it of FURNITURE) {
  if (['confChair', 'guestChair', 'annexChair', 'loungeChair', 'armchair'].includes(it.kind)) {
    ALL_CHAIRS.push({ x: it.x + it.w / 2, y: it.y + it.d / 2, r: 0.32 });
  } else if (it.kind === 'roundTable') {
    const cx = it.x + it.w / 2;
    const cz = it.y + it.d / 2;
    for (const [ox, oz] of [[-0.66, 0], [0.66, 0], [0, -0.66], [0, 0.66]]) {
      ALL_CHAIRS.push({ x: cx + ox, y: cz + oz, r: 0.24 });
    }
  }
}

function blockRect(r, pad = 0.08) {
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NX; i++) {
      const cx = (i + 0.5) * CELL;
      const cy = (j + 0.5) * CELL;
      if (cx > r.x - pad && cx < r.x + r.w + pad && cy > r.y - pad && cy < r.y + r.d + pad) blocked[idx(i, j)] = 1;
    }
  }
}

for (const d of DESKS) blockRect(d);
for (const r of RECEPTION) blockRect(r);
for (const it of FURNITURE) blockRect(it);
for (const s of Object.values(SEATS)) blockRect({ x: s.x - 0.18, y: s.y - 0.18, w: 0.36, d: 0.36 }, 0.02);
for (const d of DESKS) {
  if (!d.owner) {
    const s = seatFor(d);
    blockRect({ x: s.x - 0.18, y: s.y - 0.18, w: 0.36, d: 0.36 }, 0.02);
  }
}
// Mark cells overlapping any chair (even chairs centered on grid lines) with a high traversal cost so paths route around chairs
for (let j = 0; j < NY; j++) {
  for (let i = 0; i < NX; i++) {
    const cx = (i + 0.5) * CELL;
    const cy = (j + 0.5) * CELL;
    for (const ch of ALL_CHAIRS) {
      const dist = Math.hypot(cx - ch.x, cy - ch.y);
      if (dist < ch.r + 0.15) {
        chairCost[idx(i, j)] = Math.max(chairCost[idx(i, j)], 14);
      }
    }
  }
}

for (const w of WALLS) {
  const line = Math.round(w.at / CELL);
  const a = Math.round(w.from / CELL);
  const b = Math.round(w.to / CELL);
  for (let k = a; k < b; k++) {
    if (w.axis === 'h' && line < NY) wallAbove[idx(k, line)] = 1;
    if (w.axis === 'v' && line < NX) wallLeft[idx(line, k)] = 1;
  }
}

const cellOf = (p) => [
  Math.max(0, Math.min(NX - 1, Math.floor(p.x / CELL))),
  Math.max(0, Math.min(NY - 1, Math.floor(p.y / CELL))),
];

const DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
];

function canStep(i, j, dir) {
  const [di, dj] = DIRS[dir];
  const ni = i + di;
  const nj = j + dj;
  if (ni < 0 || nj < 0 || ni >= NX || nj >= NY) return false;
  if (dir === 0 && wallLeft[idx(ni, j)]) return false;
  if (dir === 1 && wallLeft[idx(i, j)]) return false;
  if (dir === 2 && wallAbove[idx(i, nj)]) return false;
  if (dir === 3 && wallAbove[idx(i, j)]) return false;
  return true;
}

/**
 * Shortest route on the grid, preferring straight lines and routing around chairs and people.
 * @param {{x:number,y:number}} from
 * @param {{x:number,y:number}} to
 * @param {{x:number,y:number}[]} [avoidPoints] dynamic positions of other characters to route around
 * @returns {{x:number,y:number}[]|null} waypoints ending exactly at `to`, or null if unreachable
 */
export function findPath(from, to, avoidPoints = []) {
  const [si, sj] = cellOf(from);
  const [ti, tj] = cellOf(to);
  const TURN = 0.7;
  const size = NX * NY * 4;
  const dist = new Float64Array(size).fill(Infinity); // 64-bit: costs must compare exactly
  const prev = new Int32Array(size).fill(-1);
  const heap = []; // [cost, state]
  const push = (c, s) => {
    heap.push([c, s]);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p][0] <= heap[k][0]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]];
      k = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = k * 2 + 1;
        const r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };

  for (let dir = 0; dir < 4; dir++) {
    const s = idx(si, sj) * 4 + dir;
    dist[s] = 0;
    push(0, s);
  }
  let goal = -1;
  while (heap.length) {
    const [c, s] = pop();
    if (c > dist[s]) continue;
    const cell = s >> 2;
    const dir = s & 3;
    const i = cell % NX;
    const j = (cell - i) / NX;
    if (i === ti && j === tj) {
      goal = s;
      break;
    }
    for (let nd = 0; nd < 4; nd++) {
      if (!canStep(i, j, nd)) continue;
      const ni = i + DIRS[nd][0];
      const nj = j + DIRS[nd][1];
      const isGoal = ni === ti && nj === tj;
      const isStart = ni === si && nj === sj;
      const cellIdx = idx(ni, nj);
      if (blocked[cellIdx] && !isGoal) continue;
      let extra = !isGoal && !isStart ? chairCost[cellIdx] : 0;
      if (!isGoal && !isStart && avoidPoints.length) {
        const cx = (ni + 0.5) * CELL;
        const cy = (nj + 0.5) * CELL;
        for (let pIdx = 0; pIdx < avoidPoints.length; pIdx++) {
          const ap = avoidPoints[pIdx];
          if (Math.hypot(cx - ap.x, cy - ap.y) < 0.52) {
            extra += 16;
            break;
          }
        }
      }
      const ns = cellIdx * 4 + nd;
      const nc = c + 1 + extra + (nd === dir ? 0 : TURN);
      if (nc < dist[ns]) {
        dist[ns] = nc;
        prev[ns] = s;
        push(nc, ns);
      }
    }
  }
  if (goal < 0) return null;

  const cells = [];
  for (let s = goal; s >= 0; s = prev[s]) cells.push(s >> 2);
  cells.reverse();
  const pts = cells.map((cIdx) => {
    const i = cIdx % NX;
    const j = (cIdx - i) / NX;
    return { x: (i + 0.5) * CELL, y: (j + 0.5) * CELL };
  });
  // drop points in the middle of straight runs
  const out = [];
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1];
    const b = pts[k];
    const n = pts[k + 1];
    if (n && ((a.x === b.x && b.x === n.x) || (a.y === b.y && b.y === n.y))) continue;
    out.push(b);
  }
  out.push({ x: to.x, y: to.y });
  return out;
}

/** True when a person can stand on this point (inside the office, not on a desk or furniture). */
export function walkable(pt) {
  const i = Math.floor(pt.x / CELL);
  const j = Math.floor(pt.y / CELL);
  return i >= 0 && j >= 0 && i < NX && j < NY && !blocked[idx(i, j)];
}

/** True when moving from (ax, ay) to (bx, by) does not cross any interior or outer wall. */
export function canStepPoint(ax, ay, bx, by, margin = 0.08) {
  if (bx < margin || by < margin || bx > GX - margin || by > GY - margin) return false;
  for (const w of WALLS) {
    if (w.axis === 'h') {
      if ((ax >= w.from && ax <= w.to) || (bx >= w.from && bx <= w.to)) {
        const da = ay - w.at;
        const db = by - w.at;
        if (da * db <= 0 || Math.abs(db) < 0.08) return false;
      }
    } else {
      if ((ay >= w.from && ay <= w.to) || (by >= w.from && by <= w.to)) {
        const da = ax - w.at;
        const db = bx - w.at;
        if (da * db <= 0 || Math.abs(db) < 0.08) return false;
      }
    }
  }
  return true;
}

/** Sanity check used at startup: every seat and place must be reachable from the bullpen. */
export function unreachablePlaces() {
  const start = { x: 5.25, y: 5.75 };
  const targets = { ...SEATS };
  for (const [k, place] of Object.entries(PLACES)) {
    if (Array.isArray(place)) place.forEach((q, n) => { targets[`${k}${n}`] = q; });
    else targets[k] = place;
  }
  return Object.entries(targets).filter(([, t]) => !findPath(start, t)).map(([k]) => k);
}
