// The office engine: puts the cast in the 3D building, runs their step queues,
// plays out real work from Claude events, and keeps the overlays in place.
import * as THREE from 'three';
import { createStage } from './stage3d.js';
import { buildBuilding, seatHeading } from './building.js';
import { buildPerson } from './people.js';
import { CAST, firstName } from './cast.js';
import { SEATS, PLACES, ALL_CHAIRS, findPath, unreachablePlaces, walkable, canStepPoint } from './layout.js';
import { pickLine, pick, REACTIONS } from './lines.js';
import { createRoutines } from './routines.js';
import { createOrders } from './orders.js';

const FPS_STEP = 1 / 30;
const WALK_SPEED = 2.5; // tiles per second at pace 1
const MAX_THOUGHTS = 3;
const GREETINGS = { dwight: 'salute', jim: 'wave', angela: 'crossarms', kelly: 'cheer', darryl: 'nod', creed: 'look' };

const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// Step constructors: the small script language everyone's behaviour is written in.
const S = {
  stand: () => ({ t: 'set', props: { pose: 'stand' } }),
  walk: (to) => ({ t: 'walk', to }),
  face: (to) => ({ t: 'face', to }),
  act: (name, secs) => ({ t: 'act', name, secs }),
  wait: (secs) => ({ t: 'wait', secs }),
  fn: (fn) => ({ t: 'fn', fn }),
  set: (props) => ({ t: 'set', props }),
  until: (pred, timeout) => ({ t: 'until', pred, timeout }),
};

export function createOffice(stageEl, { onStatus = () => {}, onSelect = () => {} } = {}) {
  const stage = createStage(stageEl);
  const building = buildBuilding(stage.scene);
  const overlay = document.createElement('div');
  overlay.className = 'world-overlay';
  stageEl.append(overlay);

  const bad = unreachablePlaces();
  if (bad.length) console.warn('[office] unreachable places:', bad.join(', '));

  let now = 0;
  let mode = 'general';
  let michaelBusy = false;
  let gateWaiting = false;
  let hover = null;
  let selected = null;
  let visitCount = 0;
  let timers = [];
  let effects = []; // confetti, flying paper
  let nextSlow = 0;

  // ------------------------------------------------------------------ cast
  const cast = {};
  const hitBoxes = [];
  for (const key of Object.keys(CAST)) {
    const seat = SEATS[key];
    if (!seat) continue;
    const model = buildPerson(key);
    stage.scene.add(model.root);
    hitBoxes.push(model.root.children.find((c) => c.userData.key));
    const home = { x: seat.x, y: seat.y, heading: seatHeading(seat.side) };
    const pin = document.createElement('div');
    pin.className = 'pin';
    pin.innerHTML = '<div class="bubble"></div><div class="emote"></div><div class="tag"></div>';
    pin.querySelector('.tag').textContent = firstName(key);
    overlay.append(pin);
    cast[key] = {
      key, model, home, pin,
      x: home.x, y: home.y, heading: home.heading, headingTarget: home.heading,
      pose: 'sit', action: null, actionUntil: 0, carry: false, jumpUntil: 0,
      status: 'idle', activity: 'At their desk',
      steps: [], path: null, waitUntil: 0, until: null,
      bubble: null, emote: null, look: null, routine: false, gone: false,
      pace: CAST[key].pace || 1,
    };
  }
  const everyone = Object.values(cast);

  // ------------------------------------------------------------------ helpers shared with routines.js
  const atDesk = (ch) => !ch.path && !ch.steps.length && ch.x === ch.home.x && ch.y === ch.home.y;
  const free = (ch) => !!ch && !ch.gone && !ch.routine && ch.status === 'idle' && atDesk(ch);
  const later = (secs, fn) => timers.push({ at: now + secs, fn });
  const push = (ch, ...steps) => ch.steps.push(...steps);

  function setStatus(ch, status, activity) {
    ch.status = status;
    if (activity) ch.activity = activity;
    ch.model.setStatus(status);
    onStatus(ch.key, { status: ch.status, activity: ch.activity });
  }

  function say(ch, text, secs = 3.5, kind = 'speech') {
    if (!ch || !text || ch.gone) return;
    if (kind === 'thought' && everyone.filter((c) => c.bubble && c.bubble.until > now && c.bubble.kind === 'thought').length >= MAX_THOUGHTS) return;
    ch.bubble = { text, until: now + secs, kind };
  }

  const emote = (ch, text, secs = 3) => { ch.emote = { text, until: now + secs }; };
  const act = (ch, name, secs) => { ch.action = name; ch.actionUntil = now + secs; };
  const lookAt = (ch, other, secs) => { ch.look = { other, until: now + secs }; };
  const lookAtCamera = (ch, secs) => { ch.look = { camera: true, until: now + secs }; };

  function chat({ a, b }, script) {
    script.forEach(([who, text], i) => later(i * 2.3, () => say(who === 'a' ? a : b, text, 2.2)));
  }

  function home(ch, then) {
    push(ch, S.walk(ch.home), S.fn((c) => {
      c.x = c.home.x;
      c.y = c.home.y;
      c.pose = 'sit';
      c.headingTarget = c.home.heading;
      c.carry = false;
      c.chili = false;
      if (then) then(c);
    }));
  }

  function setGone(ch, gone) {
    ch.gone = gone;
    ch.model.root.visible = !gone;
    if (!gone) {
      ch.x = PLACES.entrance.x;
      ch.y = PLACES.entrance.y;
      ch.pose = 'stand';
    }
  }

  /** Drops whatever a person was doing so real work can take over. */
  function interrupt(ch) {
    ch.steps = [];
    ch.path = null;
    ch.until = null;
    ch.waitUntil = 0;
    ch.routine = false;
    ch.action = null;
    ch.carry = false;
    ch.chili = false;
    if (ch.gone) setGone(ch, false);
    if (ch.pose !== 'sit' || !atDesk(ch)) ch.pose = 'stand';
    // anyone waiting at their desk for this person to visit is free again
    for (const other of everyone) {
      if (other.host === ch.key) {
        other.host = null;
        other.routine = false;
      }
    }
  }

  const workInProgress = () => michaelBusy || everyone.some((c) => ['called', 'delivering', 'working'].includes(c.status));

  const routines = createRoutines({
    cast, S, now: () => now, free, atDesk, setStatus, say, emote, act, push, home, later,
    lookAt, lookAtCamera, chat, workInProgress, setGone, jello: building.jello,
  });

  // the CEO's typed office orders ("Michael, call Dwight"): local animation, no Claude
  const orders = createOrders({
    cast, S, free, atDesk, setStatus, say, emote, act, push, home, later, lookAt, lookAtCamera,
    chat, setGone, interrupt, routines, celebrate: () => celebrate(), michaelBusy: () => michaelBusy,
  });

  // ------------------------------------------------------------------ step queue
  // Find a nearby walkable standing spot that does not overlap any other standing/walking person or chair
  function resolveStandingSpot(ch, dest) {
    const isHome = Math.hypot(dest.x - ch.home.x, dest.y - ch.home.y) < 0.08;
    if (isHome) return dest;
    const isCrowded = (pt) =>
      everyone.some((o) => {
        if (o === ch || o.gone || o.pose === 'sit') return false;
        if (Math.hypot(o.x - pt.x, o.y - pt.y) < 0.58) return true;
        const oGoal = o.path && o.path.length ? o.path[o.path.length - 1] : null;
        return oGoal && Math.hypot(oGoal.x - pt.x, oGoal.y - pt.y) < 0.58;
      });
    if (!isCrowded(dest)) return dest;
    const radii = [0.65, 0.85, 1.05];
    const angles = [0, Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, -(3 * Math.PI) / 4];
    for (const r of radii) {
      for (const a of angles) {
        const cand = { x: dest.x + Math.cos(a) * r, y: dest.y + Math.sin(a) * r };
        if (!walkable(cand)) continue;
        if (ALL_CHAIRS.some((c) => Math.hypot(c.x - cand.x, c.y - cand.y) < c.r + 0.25)) continue;
        if (!isCrowded(cand)) return cand;
      }
    }
    return dest;
  }

  function runSteps(ch, dt) {
    if (ch.path) {
      const target = ch.path[0];
      const dx = target.x - ch.x;
      const dy = target.y - ch.y;
      const dist = Math.hypot(dx, dy);
      const stepLen = WALK_SPEED * ch.pace * dt;
      const goalPt = ch.path[ch.path.length - 1];
      const goingHome = Math.hypot(goalPt.x - ch.home.x, goalPt.y - ch.home.y) < 0.08;
      // If we are arriving at a non-seat destination and another standing person is already on that spot, stop beside them
      if (
        !goingHome &&
        ch.path.length === 1 &&
        dist < 0.68 &&
        everyone.some((o) => o !== ch && !o.gone && o.pose !== 'sit' && Math.hypot(o.x - target.x, o.y - target.y) < 0.52)
      ) {
        ch.path = null;
        ch.pose = 'stand';
      } else if (dist <= stepLen) {
        ch.x = target.x;
        ch.y = target.y;
        ch.path.shift();
        if (!ch.path.length) {
          ch.path = null;
          ch.pose = 'stand';
        } else {
          return;
        }
      } else {
        const vx = dx / dist;
        const vy = dy / dist;
        // Steer around all nearby characters (both seated & walking) and all chairs using radial + tangential sidestep forces
        let avoidX = 0;
        let avoidY = 0;
        const addRepulsion = (ox, oy, radius, weight) => {
          const d = Math.hypot(ox, oy);
          if (d > 0.001 && d < radius) {
            const push = (radius - d) / radius;
            const rx = ox / d;
            const ry = oy / d;
            // Tangential sidestep vector perpendicular to obstacle so characters walk around instead of stalling head-on
            const tx = -ry;
            const ty = rx;
            const side = (tx * vx + ty * vy) >= 0 ? 1 : -1;
            avoidX += (rx * 1.25 + tx * side * 1.1) * push * weight;
            avoidY += (ry * 1.25 + ty * side * 1.1) * push * weight;
          }
        };

        for (const other of everyone) {
          if (other === ch || other.gone) continue;
          addRepulsion(ch.x - other.x, ch.y - other.y, 0.66, 1.2);
        }
        for (const chair of ALL_CHAIRS) {
          // Allow the character to leave their own chair or sit into their target chair
          if (Math.hypot(chair.x - ch.home.x, chair.y - ch.home.y) < 0.28 && Math.hypot(ch.x - ch.home.x, ch.y - ch.home.y) < 0.52) continue;
          if (Math.hypot(chair.x - goalPt.x, chair.y - goalPt.y) < 0.32) continue;
          addRepulsion(ch.x - chair.x, ch.y - chair.y, chair.r + 0.28, 1.2);
        }

        const ax = vx + avoidX;
        const ay = vy + avoidY;
        const alen = Math.hypot(ax, ay) || 1;
        const nx = ch.x + (ax / alen) * stepLen;
        const ny = ch.y + (ay / alen) * stepLen;
        const isLast = ch.path.length === 1;
        if ((avoidX || avoidY) && canStepPoint(ch.x, ch.y, nx, ny) && (isLast || walkable({ x: nx, y: ny }))) {
          ch.x = nx;
          ch.y = ny;
        } else {
          // always follow the unobstructed grid path so nobody ever freezes at a wall
          ch.x += vx * stepLen;
          ch.y += vy * stepLen;
        }
        ch.headingTarget = Math.atan2(dx, dy);
        return;
      }
    }
    // Gentle personal-space separation when standing idle so two standing people never overlap on the same tile
    if (ch.pose !== 'sit' && !ch.gone && !ch.steps.length) {
      for (const other of everyone) {
        if (other === ch || other.gone || other.pose === 'sit') continue;
        const ox = ch.x - other.x;
        const oy = ch.y - other.y;
        const d = Math.hypot(ox, oy);
        if (d < 0.56) {
          const ang = d > 0.001 ? Math.atan2(oy, ox) : (everyone.indexOf(ch) * 1.7);
          const pushStep = Math.min(0.08, (0.56 - d) * Math.min(1, dt * 6));
          const nx = ch.x + Math.cos(ang) * pushStep;
          const ny = ch.y + Math.sin(ang) * pushStep;
          if (walkable({ x: nx, y: ny }) && canStepPoint(ch.x, ch.y, nx, ny)) {
            ch.x = nx;
            ch.y = ny;
          }
        }
      }
    }
    if (now < ch.waitUntil) return;
    if (ch.until) {
      if (!ch.until.pred() && now < ch.until.deadline) return;
      ch.until = null;
    }
    // run steps until one of them takes time
    for (let guard = 0; guard < 12 && ch.steps.length; guard++) {
      const s = ch.steps.shift();
      if (s.t === 'walk') {
        const dest = resolveStandingSpot(ch, s.to);
        const others = everyone
          .filter((o) => o !== ch && !o.gone && Math.hypot(o.x - dest.x, o.y - dest.y) > 0.35)
          .map((o) => ({ x: o.x, y: o.y }));
        const path = findPath({ x: ch.x, y: ch.y }, dest, others);
        if (path && path.length) {
          ch.path = path;
          ch.pose = 'walk';
        } else {
          ch.pose = 'stand';
        }
        return;
      }
      if (s.t === 'wait') {
        ch.waitUntil = now + s.secs;
        return;
      }
      if (s.t === 'act') {
        act(ch, s.name, s.secs);
        ch.waitUntil = now + s.secs;
        return;
      }
      if (s.t === 'until') {
        ch.until = { pred: s.pred, deadline: now + s.timeout };
        return;
      }
      if (s.t === 'face') ch.headingTarget = Math.atan2(s.to.x - ch.x, s.to.y - ch.y);
      else if (s.t === 'set') Object.assign(ch, s.props);
      else if (s.t === 'fn') s.fn(ch);
    }
  }

  // ------------------------------------------------------------------ real work (driven by Claude events)
  function summon(key, task) {
    const ch = cast[key];
    if (!ch) return;
    interrupt(ch);
    const spot = PLACES.michaelVisit[visitCount++ % PLACES.michaelVisit.length];
    setStatus(ch, 'called', task || 'Called in by Michael');
    say(cast.michael, pickLine('michael', 'assign', firstName(key)), 3.6);
    act(cast.michael, 'point', 1.6);
    later(0.5, () => say(ch, pickLine(key, 'called') || 'On my way.', 2.4));
    if (Math.random() < 0.6) {
      const reactors = Object.keys(REACTIONS).filter((k) => k !== key && free(cast[k]));
      if (reactors.length) {
        const r = pick(reactors);
        later(1.6, () => say(cast[r], pick(REACTIONS[r]).replace('{n}', firstName(key)), 3.5, 'thought'));
      }
    }
    push(ch, S.stand(), S.walk(spot), S.face(spot.look), S.act(GREETINGS[key] || 'nod', 1.0), S.set({ carry: true }));
    home(ch, (c) => setStatus(c, 'working', task || 'Working'));
  }

  function deliver(key, isError) {
    const ch = cast[key];
    if (!ch) return;
    const spot = PLACES.michaelVisit[visitCount++ % PLACES.michaelVisit.length];
    push(
      ch,
      S.fn((c) => setStatus(c, 'delivering', 'Taking it to Michael')),
      S.set({ carry: true, pose: 'stand' }),
      S.walk(spot),
      S.face(spot.look),
      S.wait(0.4),
      S.fn((c) => {
        c.carry = false;
        say(c, isError ? 'It did not work out.' : pickLine(key, 'done') || 'Done.', 3, isError ? 'error' : 'done');
        flyPaper(c);
        if (!isError) {
          later(1.1, () => {
            say(cast.michael, pickLine('michael', 'praise', firstName(key)), 3.4);
            act(cast.michael, 'clap', 1.6);
          });
        }
      }),
      S.wait(0.9),
    );
    home(ch, (c) => setStatus(c, 'idle', isError ? 'Hit a problem' : 'Delivered'));
  }

  function sendMichaelHome() {
    const m = cast.michael;
    if (atDesk(m)) return;
    interrupt(m);
    home(m);
  }

  function celebrate() {
    say(cast.michael, 'Approved! That is what I am talking about!', 4);
    for (const c of everyone) {
      if (c.gone) continue;
      const move = c.key === 'michael' ? 'dance' : c.key === 'stanley' ? null : c.key === 'angela' ? 'crossarms' : Math.random() < 0.5 ? 'cheer' : 'clap';
      if (move) act(c, move, c.key === 'michael' ? 4.5 : 2.6);
    }
    later(1.5, () => say(cast.angela, 'Celebrating is premature.', 3, 'thought'));
    spawnConfetti(5.4, 2.4);
    spawnConfetti(8.5, 8.5);
  }

  function onEvent(ev) {
    switch (ev.kind) {
      case 'busy':
        michaelBusy = ev.busy;
        if (ev.busy) sendMichaelHome();
        setStatus(cast.michael, ev.busy ? 'working' : 'idle', ev.busy ? 'Thinking it through' : 'In his office');
        if (ev.busy && mode === 'general') later(0.6, () => say(cast.michael, pickLine('michael', 'solo'), 3.2, 'thought'));
        if (!ev.busy) {
          for (const c of everyone) {
            if (c.key !== 'michael' && c.status === 'working' && !c.steps.length) deliver(c.key, false);
          }
        }
        break;
      case 'text':
        if (cast[ev.who]) {
          const flat = ev.text.replace(/\s+/g, ' ').replace(/CEO GATE.*$/i, '').trim();
          say(cast[ev.who], flat.length > 110 ? `${flat.slice(0, 109)}…` : flat, 6.5);
        }
        break;
      case 'delegate':
        summon(ev.agent, ev.task);
        break;
      case 'agentDone':
        deliver(ev.agent, ev.isError);
        break;
      case 'tool': {
        const ch = cast[ev.who];
        if (!ch) break;
        say(ch, ev.summary.slice(0, 48), 2.6, 'tool');
        ch.activity = ev.summary;
        onStatus(ch.key, { status: ch.status, activity: ch.activity });
        break;
      }
      case 'approved':
        celebrate();
        break;
      default:
        break;
    }
  }

  // ------------------------------------------------------------------ effects
  function flyPaper(ch) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.012, 0.28), new THREE.MeshStandardMaterial({ color: '#fbfaf4' }));
    stage.scene.add(mesh);
    const from = new THREE.Vector3(ch.x, 0.7, ch.y);
    const to = new THREE.Vector3(5.2, 0.72, 2.3);
    effects.push({
      life: 0.7,
      max: 0.7,
      update(e) {
        const k = 1 - e.life / e.max;
        mesh.position.lerpVectors(from, to, k);
        mesh.position.y += Math.sin(k * Math.PI) * 0.9;
        mesh.rotation.y = k * 6;
      },
      done() {
        later(4, () => stage.scene.remove(mesh));
      },
    });
  }

  function spawnConfetti(x, z) {
    const n = 140;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const vel = [];
    const palette = ['#f2c12e', '#e2479f', '#4bab63', '#4f8cff', '#ffffff', '#ff5d6c'].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      pos.set([x + (Math.random() - 0.5) * 2, 2.4 + Math.random(), z + (Math.random() - 0.5) * 2], i * 3);
      const c = palette[i % palette.length];
      col.set([c.r, c.g, c.b], i * 3);
      vel.push([(Math.random() - 0.5) * 3, 1.5 + Math.random() * 3, (Math.random() - 0.5) * 3]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true }));
    stage.scene.add(points);
    effects.push({
      life: 3.2,
      max: 3.2,
      update(e, dt) {
        for (let i = 0; i < n; i++) {
          vel[i][1] -= 5 * dt;
          pos[i * 3] += vel[i][0] * dt;
          pos[i * 3 + 1] = Math.max(0.03, pos[i * 3 + 1] + vel[i][1] * dt);
          pos[i * 3 + 2] += vel[i][2] * dt;
        }
        geo.attributes.position.needsUpdate = true;
        points.material.opacity = Math.min(1, e.life / 0.8);
      },
      done() {
        stage.scene.remove(points);
        geo.dispose();
      },
    });
  }

  // ------------------------------------------------------------------ per-frame updates
  function headYawFor(ch) {
    if (!ch.look || ch.look.until < now) return 0;
    const tx = ch.look.camera ? stage.camera.position.x : ch.look.other.x;
    const ty = ch.look.camera ? stage.camera.position.z : ch.look.other.y;
    return Math.max(-1.25, Math.min(1.25, angleDiff(Math.atan2(tx - ch.x, ty - ch.y), ch.heading)));
  }

  function update(dt) {
    now += dt;
    const due = timers.filter((x) => x.at <= now);
    timers = timers.filter((x) => x.at > now);
    for (const x of due) x.fn();

    for (const ch of everyone) {
      runSteps(ch, dt);
      ch.heading += angleDiff(ch.headingTarget, ch.heading) * (1 - Math.exp(-dt * 12));
      const action = ch.action && now < ch.actionUntil ? ch.action : ch.status === 'working' && atDesk(ch) ? 'type' : gateWaiting && ch.key === 'michael' && atDesk(ch) ? 'think' : null;
      const jump = ch.jumpUntil > now ? Math.abs(Math.sin((ch.jumpUntil - now) * 9)) * 0.12 : 0;
      ch.model.root.position.set(ch.x, 0, ch.y);
      ch.model.root.rotation.y = ch.heading;
      ch.model.update(dt, now, {
        pose: ch.pose,
        action,
        carry: ch.carry,
        chili: ch.chili,
        headYaw: headYawFor(ch),
        talking: !!ch.bubble && ch.bubble.until > now && ch.bubble.kind === 'speech',
        jump,
        pace: ch.pace,
      });
    }
    routines.tick();

    effects = effects.filter((e) => {
      e.life -= dt;
      e.update(e, dt);
      if (e.life > 0) return true;
      e.done();
      return false;
    });

    // monitors glow while their owner works, and ambient screens keep a soft standby glow
    for (const [key, screen] of Object.entries(building.monitors)) {
      const ch = cast[key];
      const on = ch && ch.status === 'working' && atDesk(ch);
      const seated = ch && !ch.gone && atDesk(ch);
      screen.material.emissiveIntensity = on
        ? 0.9 + Math.sin(now * 9 + key.length) * 0.14
        : seated
          ? 0.26 + Math.sin(now * 2 + key.length) * 0.03
          : 0.07;
    }

    // animate dynamic building & office props (ceiling fans, coffee steam, cooler bubbles, copier scanner, clock second hand)
    if (building.updateProps) {
      const copierActive = everyone.some((c) => !c.gone && Math.hypot(c.x - PLACES.copier.x, c.y - PLACES.copier.y) < 0.8);
      const coolerActive = everyone.some((c) => !c.gone && Math.hypot(c.x - PLACES.cooler.x, c.y - PLACES.cooler.y) < 0.8);
      building.updateProps(now, dt, { copierActive, coolerActive });
    }
    // outer walls fade when the camera is behind them
    for (const w of building.walls) {
      const outside = stage.camera.position.clone().sub(w.center).dot(w.normal) > 0.5;
      w.alpha += ((outside ? 0 : 1) - w.alpha) * (1 - Math.exp(-dt * 8));
      w.group.visible = w.alpha > 0.02;
      for (const m of w.mats) m.opacity = (m.userData.baseOpacity || 1) * w.alpha;
    }
    if (now >= nextSlow) {
      nextSlow = now + 30;
      const date = new Date();
      const sky = stage.setDaylight(date.getHours());
      for (const m of building.skyMats) m.color.set(sky);
      building.setClock(date);
    }
  }

  function placePins() {
    for (const ch of everyone) {
      const showBubble = ch.bubble && ch.bubble.until > now;
      const marker = gateWaiting && ch.key === 'michael' ? { text: '!', alert: true } : ch.emote && ch.emote.until > now ? ch.emote : null;
      const showTag = hover === ch.key || selected === ch.key || (ch.status !== 'idle' && ch.status !== 'break');
      const p = stage.toScreen(ch.x, ch.model.headHeight + 0.08, ch.y);
      const visible = !ch.gone && p.visible && (showBubble || marker || showTag);
      ch.pin.classList.toggle('show', !!visible);
      if (!visible) continue;
      ch.pin.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
      const [bubble, emoteEl, tag] = ch.pin.children;
      bubble.classList.toggle('show', !!showBubble);
      if (showBubble && bubble.dataset.text !== ch.bubble.text) {
        bubble.textContent = ch.bubble.text;
        bubble.dataset.text = ch.bubble.text;
        bubble.dataset.kind = ch.bubble.kind;
      }
      emoteEl.classList.toggle('show', !!marker);
      if (marker) {
        emoteEl.textContent = marker.text;
        emoteEl.classList.toggle('alert', !!marker.alert);
      }
      tag.classList.toggle('show', showTag);
      tag.dataset.status = ch.status;
    }
  }

  // ------------------------------------------------------------------ input
  function select(key, point) {
    if (selected && cast[selected]) cast[selected].model.setHighlight(false);
    selected = key && cast[key] ? key : null;
    if (selected) cast[selected].model.setHighlight(true);
    else stage.stopFollowing();
    if (selected && point) onSelect(selected, point);
  }

  function focus(key) {
    const ch = cast[key];
    if (!ch || ch.gone) return;
    select(key);
    stage.focus(() => ({ x: ch.x, z: ch.y }));
  }

  let down = null;
  stage.dom.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  stage.dom.addEventListener('pointerup', (e) => {
    const wasClick = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6;
    down = null;
    if (!wasClick || e.button !== 0) return;
    const hit = stage.pick(e.clientX, e.clientY, hitBoxes);
    if (hit && !cast[hit.userData.key].gone) {
      focus(hit.userData.key);
      onSelect(hit.userData.key, { x: e.clientX, y: e.clientY });
    } else {
      select(null);
    }
  });
  let lastHover = 0;
  stage.dom.addEventListener('pointermove', (e) => {
    if (down || performance.now() - lastHover < 60) return;
    lastHover = performance.now();
    const hit = stage.pick(e.clientX, e.clientY, hitBoxes);
    hover = hit && !cast[hit.userData.key].gone ? hit.userData.key : null;
    stage.dom.style.cursor = hover ? 'pointer' : 'grab';
  });
  stage.dom.addEventListener('pointerleave', () => { hover = null; });
  stage.dom.addEventListener('dblclick', () => stage.resetView());
  stage.dom.addEventListener('contextmenu', (e) => e.preventDefault());

  // ------------------------------------------------------------------ loop
  if (new Date().getHours() >= 17 || new Date().getHours() < 6) {
    setGone(cast.stanley, true);
    cast.stanley.activity = 'Left at five. Obviously.';
  }

  function frame(dt) {
    update(dt);
    stage.step(dt);
    stage.render();
    placePins();
  }
  let last = performance.now();
  function loop(ts) {
    requestAnimationFrame(loop);
    const dt = Math.min((ts - last) / 1000, 0.1);
    last = ts;
    if (dt > 0) frame(dt);
  }
  requestAnimationFrame(loop);

  return {
    onEvent,
    focus,
    select,
    statusOf: (key) => (cast[key] ? { status: cast[key].status, activity: cast[key].activity } : { status: 'idle', activity: '' }),
    setMode(next) { mode = next; },
    setGateWaiting(on) { gateWaiting = on; },
    camera: {
      reset: () => { select(null); stage.resetView(); },
      top: () => stage.topView(),
      rotate: (dir) => stage.rotateBy(dir * (Math.PI / 4)),
      zoom: (dir) => stage.zoomBy(dir > 0 ? 0.75 : 1.33),
    },
    /** Fast-forwards the office by `secs` (for testing from devtools). */
    advance(secs) {
      for (let i = 0; i < Math.round(secs / FPS_STEP); i++) {
        update(FPS_STEP);
        stage.step(FPS_STEP);
      }
      frame(0.001);
    },
    play: (routine, key) => routines.run(routine, key),
    /** Acts out a parsed office order (see commands.js). Returns a short line for the chat. */
    order: (parsed) => orders.run(parsed),
    positions: () => Object.fromEntries(everyone.map((c) => [c.key, [Number(c.x.toFixed(2)), Number(c.y.toFixed(2)), c.status, c.routine ? 'r' : '']])),
  };
}
