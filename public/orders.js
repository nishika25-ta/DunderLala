// Acts out the CEO's office orders (parsed by commands.js): walk somewhere, call someone over,
// visit a desk, hold a meeting, say a line, dance. Local animation only: no Claude, no tokens.
// People on a real job (called, working, delivering) are never pulled off it.
import { PLACES, findPath, walkable } from './layout.js';
import { firstName, WOMEN } from './cast.js';
import { pick, MEETING, pickLine } from './lines.js';

const STAY = 25; // seconds someone stays where they were sent before drifting back
const MEETING_MAX = 60;
const REAL_WORK = ['working', 'called', 'delivering'];

const ACK = {
  default: ['On it.', 'Sure thing.', 'Okay!', 'Going.'],
  michael: ['You got it, boss!', 'Consider it done. By me.', 'That is what I do.'],
  dwight: ['Yes, sir!', 'Consider it done.', 'Moving out.'],
  jim: ['Sure.', 'Why not.', 'Okay.'],
  stanley: ['Fine.', 'Did I stutter? Fine.', 'If I have to.'],
  kevin: ['Okay!', 'Cool cool cool.', 'Is there food?'],
  angela: ['If I must.', 'Fine. Quickly.'],
  andy: ['Nard Dog is on it!', 'Here comes Andy!'],
  kelly: ['Oh my god, okay!', 'Coming, coming!'],
  ryan: ['Whatever.', 'Yeah, sure.'],
  creed: ['Already there.', 'I was going anyway.'],
  meredith: ['Sure, why not.'],
  toby: ['Okay.', 'Sure. Nobody asked me, but sure.'],
};

const LABEL = {
  conference: 'the conference room', michaelOffice: "Michael's office", window: 'the window',
  breakroom: 'the break room', kitchen: 'the kitchen', cooler: 'the water cooler', copier: 'the copier',
  restroom: 'the restroom', reception: 'reception', bullpen: 'the bullpen', accounting: 'accounting',
  annex: 'the annex', entrance: 'the entrance', warehouse: "Darryl's office", gallery: "Pam's Gallery",
};

const CALL_LINES = ['{n}! Get in here!', '{n}, can you come here?', '{n}! I need you!', '{n}. A word.'];
const CALL_CHATS = [
  [['a', 'Thanks for coming.'], ['b', 'What do you need?'], ['a', 'Nothing. I just wanted to see if you would come.']],
  [['a', 'Great work today.'], ['b', 'It is ten in the morning.'], ['a', 'And already great.']],
  [['a', 'I need your honest opinion.'], ['b', 'Okay…'], ['a', 'Never mind. I trust my gut.']],
];
const SPECIAL_CALLS = {
  'michael>dwight': [['a', 'Dwight. You are my number two.'], ['b', 'Assistant regional manager.'], ['a', 'Assistant TO the regional manager.']],
  'michael>toby': [['a', 'Toby. Why are you the way that you are?'], ['b', 'You called me in here.'], ['a', 'And I regret it.']],
  'michael>jim': [['a', 'Jim. Big Tuna. Buddy.'], ['b', 'Hey, Michael.'], ['a', 'That is all. Go be great.']],
  'dwight>jim': [['a', 'Jim. Did you touch my stapler?'], ['b', 'Which stapler?'], ['a', 'You know which stapler.']],
};
const VISIT_CHATS = [
  [['a', 'Hey, got a minute?'], ['b', 'Sure, what is up?'], ['a', 'Just checking in.']],
  [['a', 'So. How is it going?'], ['b', 'It was going fine.'], ['a', 'Great. Great talk.']],
  [['a', 'Quick question.'], ['b', 'Shoot.'], ['a', 'Forgot it. I will come back.']],
];

const snap = (v) => Math.floor(v / 0.5) * 0.5 + 0.25;
const keyOf = (p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
const RINGS = [[0, 0.5], [0.5, 0], [-0.5, 0], [0, -0.5], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5],
  [0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 1.5], [1.5, 0], [-1.5, 0], [0, -1.5]];

export function createOrders(A) {
  const { cast, S } = A;
  const onRealWork = (ch) => REAL_WORK.includes(ch.status) || (ch.key === 'michael' && A.michaelBusy());
  const ack = (ch) => pick(ACK[ch.key] || ACK.default);

  /** A free standing spot next to `center` that `ch` can walk to. */
  function spotNear(center, ch, used) {
    const cx = snap(center.x);
    const cy = snap(center.y);
    for (const [dx, dy] of RINGS) {
      const pt = { x: cx + dx, y: cy + dy, look: { x: center.x, y: center.y } };
      if (!walkable(pt) || used.has(keyOf(pt))) continue;
      if (Math.hypot(pt.x - center.x, pt.y - center.y) < 0.3) continue;
      if (findPath({ x: ch.x, y: ch.y }, pt)) return pt;
    }
    return null;
  }

  function take(ch, activity, status = 'break') {
    A.interrupt(ch);
    ch.routine = true;
    A.setStatus(ch, status, activity);
  }
  function release(ch) {
    ch.routine = false;
    if (ch.status === 'break' || ch.status === 'meeting') A.setStatus(ch, 'idle', 'At their desk');
  }
  const goHome = (ch) => A.home(ch, () => release(ch));

  /** Named people who cannot do it say why; everyone else carries on. */
  function available(people, named) {
    return people.filter((ch) => {
      if (!onRealWork(ch)) return true;
      if (named) A.say(ch, 'Can’t. I’m on a real job.', 3, 'thought');
      return false;
    });
  }

  function baseSpots(place, ch) {
    switch (place) {
      case 'conference': return [PLACES.confFront];
      case 'michaelOffice': return PLACES.michaelVisit;
      case 'window': return [PLACES.michaelWindow];
      case 'breakroom': return [PLACES.breakA, PLACES.breakB, PLACES.vending];
      case 'kitchen': return [PLACES.coffee];
      case 'restroom': return [WOMEN.includes(ch.key) ? PLACES.womens : PLACES.mens];
      case 'reception': return [PLACES.erinFront];
      case 'accounting': return [PLACES.kevinSide];
      case 'annex': return [PLACES.tobySide];
      case 'warehouse': return [{ x: cast.darryl.home.x, y: cast.darryl.home.y, look: null }];
      default: return [PLACES[place]].filter(Boolean);
    }
  }

  function go(people, place, named) {
    const used = new Set();
    let seat = 0;
    const going = available(people, named);
    going.forEach((ch, i) => {
      const delay = i * 0.3;
      if ((place === 'michaelOffice' && ch.key === 'michael') || (place === 'warehouse' && ch.key === 'darryl')) {
        take(ch, 'At his desk');
        goHome(ch);
        return;
      }
      let spot;
      let sit = false;
      if (place === 'conference' && ch.key !== 'michael' && seat < PLACES.confSeats.length) {
        spot = PLACES.confSeats[seat++];
        sit = true;
      } else {
        const bases = baseSpots(place, ch);
        spot = bases.find((p) => !used.has(keyOf(p)) && walkable(p)) || spotNear(bases[0], ch, used) || bases[0];
      }
      used.add(keyOf(spot));
      take(ch, `Sent to ${LABEL[place]}`);
      A.later(delay, () => A.say(ch, ack(ch), 2.4));
      const doing = place === 'kitchen' || place === 'cooler' ? 'drink' : 'look';
      A.push(ch, S.wait(delay), S.stand(), S.walk(spot), ...(spot.look ? [S.face(spot.look)] : []),
        ...(sit ? [S.set({ pose: 'sit' })] : []), S.act(doing, 3), S.wait(STAY), S.stand());
      goHome(ch);
    });
    return going.length ? `${names(going)} ${going.length === 1 ? 'is' : 'are'} heading to ${LABEL[place]}.` : 'Nobody is free to go right now.';
  }

  function home(people) {
    const back = people.filter((ch) => !onRealWork(ch) && (!A.atDesk(ch) || ch.routine));
    back.forEach((ch) => {
      A.interrupt(ch);
      if (A.atDesk(ch)) {
        release(ch);
        A.setStatus(ch, 'idle', 'At their desk');
        return;
      }
      ch.routine = true;
      goHome(ch);
    });
    return back.length ? `${names(back)} ${back.length === 1 ? 'is' : 'are'} going back to work.` : 'Everyone is already at their desk.';
  }

  function call(caller, target, followUp) {
    if (onRealWork(caller)) return `${firstName(caller.key)} is busy on a real job.`;
    if (target.gone) A.setGone(target, false);
    if (onRealWork(target)) {
      A.say(caller, pick(CALL_LINES).replace('{n}', firstName(target.key)), 3);
      A.later(1.2, () => A.say(target, 'One sec, I’m on a real job.', 3, 'thought'));
      return `${firstName(target.key)} is busy on a real job.`;
    }
    const used = new Set();
    const callerAtDesk = A.atDesk(caller);
    if (!callerAtDesk) take(caller, `Waiting for ${firstName(target.key)}`);
    else caller.routine = true;
    const spot = (caller.key === 'michael' && callerAtDesk ? PLACES.michaelVisit[0] : null)
      || spotNear({ x: caller.x, y: caller.y }, target, used);
    if (!spot) {
      caller.routine = false;
      return `${firstName(target.key)} can't reach ${firstName(caller.key)} from there.`;
    }

    A.say(caller, pick(CALL_LINES).replace('{n}', firstName(target.key)), 3);
    A.act(caller, 'point', 1.6);
    take(target, `Called by ${firstName(caller.key)}`, 'called');
    A.later(0.9, () => A.say(target, pickLine(target.key, 'called') || ack(target), 2.4));

    if (followUp && (followUp.verb === 'act' || followUp.verb === 'say')) {
      const dur = 4.2;
      A.push(target, S.wait(0.6), S.stand(), S.walk(spot), S.face({ x: caller.x, y: caller.y }), S.fn(() => {
        A.lookAt(caller, target, dur);
        if (followUp.verb === 'say') {
          A.say(target, followUp.text, 4);
        } else if (followUp.action === 'camera') {
          A.lookAtCamera(target, dur);
          A.act(target, 'shrug', 2);
        } else {
          A.act(target, followUp.action, dur);
          if (followUp.action === 'sing') {
            A.emote(target, '♪ ♫ ♪', dur);
            A.say(target, pickLine(target.key, 'sing') || 'Roo-doo-doo-da-doo! ♪', 3.6);
          } else if (followUp.action === 'sleep') {
            A.emote(target, 'z Z z', dur);
          }
        }
      }), S.wait(dur), S.fn(() => {
        if (callerAtDesk) caller.routine = false;
        else goHome(caller);
      }));
      goHome(target);
      return `${firstName(caller.key)} called ${firstName(target.key)} over to ${followUp.verb === 'say' ? `say “${followUp.text}”` : followUp.action}.`;
    }

    const script = SPECIAL_CALLS[`${caller.key}>${target.key}`] || pick(CALL_CHATS);
    const secs = script.length * 2.3 + 1;
    A.push(target, S.wait(0.6), S.stand(), S.walk(spot), S.face({ x: caller.x, y: caller.y }), S.fn(() => {
      A.lookAt(caller, target, secs);
      A.chat({ a: caller, b: target }, script);
    }), S.wait(secs), S.fn(() => {
      if (callerAtDesk) caller.routine = false;
      else goHome(caller);
    }));
    goHome(target);
    return `${firstName(caller.key)} called ${firstName(target.key)} over.`;
  }

  function visit(visitor, host) {
    if (onRealWork(visitor)) return `${firstName(visitor.key)} is busy on a real job.`;
    if (host.gone) {
      A.say(visitor, `Where is ${firstName(host.key)}?`, 3);
      return `${firstName(host.key)} is not in.`;
    }
    const spot = spotNear({ x: host.x, y: host.y }, visitor, new Set());
    if (!spot) return `${firstName(visitor.key)} can't get to ${firstName(host.key)}.`;
    const script = pick(VISIT_CHATS);
    const secs = script.length * 2.3 + 1;
    take(visitor, `Visiting ${firstName(host.key)}`);
    A.say(visitor, ack(visitor), 2.2);
    A.push(visitor, S.stand(), S.walk(spot), S.face({ x: host.x, y: host.y }), S.fn(() => {
      A.lookAt(host, visitor, secs);
      A.chat({ a: visitor, b: host }, script);
    }), S.wait(secs));
    goHome(visitor);
    return `${firstName(visitor.key)} is going over to ${firstName(host.key)}.`;
  }

  function meeting(people) {
    const m = cast.michael;
    if (onRealWork(m)) return 'Michael is busy on a real job. The meeting can wait.';
    const guests = available(people.filter((c) => c !== m && !c.gone), false).slice(0, PLACES.confSeats.length);
    const state = { seated: 0, over: false };
    take(m, 'Running a meeting', 'meeting');
    A.say(m, pick(MEETING.call), 3.5);
    guests.forEach((g, i) => {
      const seat = PLACES.confSeats[i];
      take(g, 'In a meeting', 'meeting');
      const line = g.key === 'dwight' ? 'Yes! Front row!' : g.key === 'stanley' ? pick(MEETING.refuse) : pick(MEETING.groan);
      A.later(0.6 + i * 0.4, () => A.say(g, line, 2.4, 'thought'));
      A.push(g, S.wait(0.4 + i * 0.35), S.stand(), S.walk(seat), S.face(seat.look), S.set({ pose: 'sit' }),
        S.fn(() => { state.seated += 1; }), S.until(() => state.over, MEETING_MAX), S.stand());
      goHome(g);
    });
    A.push(m, S.stand(), S.walk(PLACES.confFront), S.face(PLACES.confFront.look), S.until(() => state.seated >= guests.length, 18));
    pick(MEETING.speech).forEach((line, i) => {
      A.push(m, S.fn(() => A.say(m, line, 3.2)), S.act(['point', 'shrug', 'cheer'][i % 3], 3.2));
    });
    A.push(m, S.fn(() => { state.over = true; }));
    goHome(m);
    return guests.length ? `Michael called a meeting. ${guests.length} ${guests.length === 1 ? 'person is' : 'people are'} heading to the conference room.` : 'Michael called a meeting. Nobody came.';
  }

  function prank(actor, target) {
    if (onRealWork(actor) || onRealWork(target)) return 'Not now. Someone is on a real job.';
    if (actor.key === 'jim' && target.key === 'dwight') {
      for (const ch of [actor, target]) {
        if (!A.atDesk(ch)) return 'Jim needs Dwight at his desk first. Try sending everyone back to work.';
        A.interrupt(ch);
        A.setStatus(ch, 'idle', 'At their desk');
      }
      if (A.routines.run('jimPrank', 'jim')) return 'Jim is setting up the jello stapler.';
      return 'Jim says: not now, he is watching.';
    }
    const spot = spotNear({ x: target.home.x, y: target.home.y }, actor, new Set());
    if (!spot) return `${firstName(actor.key)} can't get to ${firstName(target.key)}'s desk.`;
    take(actor, `Pranking ${firstName(target.key)}`);
    A.say(actor, 'This is going to be good.', 2.6, 'thought');
    A.push(actor, S.stand(), S.walk(spot), S.act('type', 2.4), S.fn(() => {
      A.lookAtCamera(actor, 2.5);
      A.later(1.4, () => {
        A.act(target, 'angry', 2.5);
        A.say(target, `${firstName(actor.key)}!`, 2.5);
      });
    }), S.wait(2.5));
    goHome(actor);
    return `${firstName(actor.key)} is pranking ${firstName(target.key)}.`;
  }

  function act(people, action) {
    people.forEach((ch, i) => {
      if (ch.gone) return;
      A.later(i * 0.15, () => {
        if (action === 'camera') {
          A.lookAtCamera(ch, 3.5);
          A.act(ch, 'shrug', 2);
          return;
        }
        A.act(ch, action, 4);
        if (action === 'sleep') A.emote(ch, 'z Z z', 4);
        if (action === 'sing') {
          A.emote(ch, '♪ ♫ ♪', 4);
          A.say(ch, pickLine(ch.key, 'sing') || 'Roo-doo-doo-da-doo! ♪', 3.5);
        }
      });
    });
    return `${names(people)} ${people.length === 1 ? 'does' : 'do'} a ${action}.`;
  }

  function say(people, text) {
    people.forEach((ch, i) => A.later(i * 0.4, () => A.say(ch, text, 5)));
    return `${names(people)}: “${text}”`;
  }

  const names = (people) => {
    if (people.length > 3) return `${people.length} people`;
    const n = people.map((c) => firstName(c.key));
    return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0];
  };

  /** Runs one parsed order. Returns a short line for the chat. */
  function run(order) {
    const named = order.actors !== 'all';
    const everyone = Object.values(cast).filter((c) => !c.gone);
    const people = named ? order.actors.map((k) => cast[k]).filter(Boolean) : everyone;
    if (!people.length) return 'Nobody here by that name.';
    const first = people[0];
    const target = order.target && cast[order.target];
    switch (order.verb) {
      case 'go': return go(people, order.place, named);
      case 'home': return home(people);
      // "Michael, start a meeting" invites everyone; "meeting with Jim and Pam" only them
      case 'meeting': return meeting(named && people.some((c) => c.key !== 'michael') ? people : everyone);
      case 'call': return target ? call(first, target, order.followUp) : 'Who should they call?';
      case 'visit': return target ? visit(first, target) : 'Visit who?';
      case 'prank': return target ? prank(first, target) : 'Prank who?';
      case 'party':
        A.celebrate();
        return 'Party in the office!';
      case 'act': return act(people, order.action);
      case 'say': return say(people, order.text);
      default: return 'The office did not understand that one.';
    }
  }

  return { run };
}
