// Office life: what each person does when they are not on a real task.
// Everything here is local animation. None of it calls Claude or costs tokens.
import { PLACES } from './layout.js';
import { firstName, WOMEN } from './cast.js';
import { pickLine, pick, CHATS, MEETING, HALL_GREETINGS } from './lines.js';

const MAX_WANDERERS = 6;
const MEETING_GAP = 300; // seconds between Michael's meetings
const BREAKS = ['coffee', 'coffee', 'vending', 'cooler', 'copier', 'restroom'];

// weight, routine name. "thought" is always available as the fallback.
const HABITS = {
  michael: [[4, 'thought'], [2, 'michaelWindow'], [2, 'michaelWalkabout'], [1, 'michaelBankruptcy'], [1, 'parkour'], [1, 'michaelToby'], [1, 'michaelDarryl'], [1, 'trip'], [1, 'meeting']],
  dwight: [[3, 'thought'], [3, 'dwightPatrol'], [1, 'dwightFireDrill'], [1, 'parkour'], [1, 'dwightAngela'], [2, 'trip']],
  jim: [[3, 'thought'], [3, 'jimCamera'], [2, 'jimPam'], [2, 'jimDwight'], [2, 'jimPrank'], [1, 'coolerChat'], [1, 'trip']],
  pam: [[4, 'thought'], [2, 'sketch'], [2, 'pamErin'], [1, 'coolerChat'], [2, 'trip']],
  oscar: [[4, 'thought'], [2, 'oscarKevin'], [1, 'coolerChat'], [2, 'trip']],
  angela: [[4, 'thought'], [3, 'angelaKevin'], [2, 'trip']],
  kelly: [[3, 'thought'], [3, 'kellyRyan'], [2, 'kellyErin'], [2, 'coolerChat'], [1, 'trip']],
  darryl: [[4, 'thought'], [3, 'darrylKeys'], [2, 'trip']],
  ryan: [[4, 'thought'], [3, 'phone'], [2, 'trip']],
  kevin: [[3, 'thought'], [3, 'snack'], [2, 'kevinChili'], [1, 'coolerChat'], [2, 'trip']],
  stanley: [[5, 'thought'], [3, 'crossword'], [2, 'nap']],
  phyllis: [[3, 'thought'], [3, 'knit'], [2, 'phyllisStanley'], [1, 'coolerChat'], [2, 'trip']],
  andy: [[3, 'thought'], [3, 'sing'], [1, 'parkour'], [2, 'andyErin'], [1, 'coolerChat'], [1, 'trip']],
  meredith: [[3, 'thought'], [3, 'nap'], [1, 'coolerChat'], [2, 'trip']],
  creed: [[3, 'thought'], [4, 'creedOdd'], [1, 'trip']],
  toby: [[5, 'thought'], [2, 'trip']],
  erin: [[4, 'thought'], [3, 'erinPhone']],
};

export function createRoutines(A) {
  const { cast, S } = A;
  let nextAmbient = 2;
  let lastMeeting = -MEETING_GAP;
  let lastGreet = -99;
  let lastCross = -99;
  let lastMichaelPeek = -99;
  let nextSlowCheck = 0;

  const free = (key) => A.free(cast[key]);
  // people who are out of their seat, or about to be (desk habits do not count)
  const isOut = (c) => c.x !== c.home.x || c.y !== c.home.y || c.steps.some((s) => s.t === 'walk');
  const wanderers = () => Object.values(cast).filter((c) => c.routine && isOut(c)).length;
  // true if any character is currently standing near or walking toward `place`
  const spotBusy = (place, radius = 0.85) =>
    Object.values(cast).some((c) => {
      if (c.gone) return false;
      if (Math.hypot(c.x - place.x, c.y - place.y) < radius) return true;
      if (c.path && c.path.length) {
        const g = c.path[c.path.length - 1];
        if (Math.hypot(g.x - place.x, g.y - place.y) < radius) return true;
      }
      return c.steps.some((s) => s.t === 'walk' && s.to && Math.hypot(s.to.x - place.x, s.to.y - place.y) < radius);
    });
  const begin = (ch, status, activity) => {
    ch.routine = true;
    if (status) A.setStatus(ch, status, activity);
  };
  const end = (ch) => {
    ch.routine = false;
    if (ch.status === 'break' || ch.status === 'meeting') A.setStatus(ch, 'idle', 'At their desk');
  };

  /** A desk habit: hold an animation for a while, optionally with a line and an emote. */
  function atDesk(ch, action, secs, { line, kind = 'thought', emote } = {}) {
    begin(ch);
    if (line) A.say(ch, line, Math.min(secs, 4.5), kind);
    if (emote) A.emote(ch, emote, secs);
    A.push(ch, S.act(action, secs), S.fn(() => end(ch)));
  }

  /** Walk somewhere, do something there, come back. */
  function outing(ch, place, steps, activity = 'Stepped away') {
    begin(ch, 'break', activity);
    A.push(ch, S.stand(), S.walk(place), ...(place.look ? [S.face(place.look)] : []), ...steps);
    A.home(ch, () => end(ch));
  }

  /** `a` walks to `b` and they talk. Roles in the script: a = visitor, b = host. */
  function visit(a, b, place, chatKey, activity) {
    if (!A.free(b)) return false;
    const script = pick(CHATS[chatKey]);
    const secs = script.length * 2.3 + 0.6;
    begin(b);
    b.host = a.key; // if the visitor is called away, office.js releases the host
    outing(a, place, [
      S.fn(() => {
        A.lookAt(b, a, secs);
        A.chat({ a, b }, script);
        A.later(secs, () => {
          b.host = null;
          end(b);
        });
      }),
      S.wait(secs),
    ], activity);
    return true;
  }

  const R = {
    thought(ch) {
      A.say(ch, pickLine(ch.key, 'idle'), 4.5, 'thought');
      return true;
    },

    trip(ch) {
      if (wanderers() >= MAX_WANDERERS) return false;
      let spot = pick(BREAKS);
      if (spot === 'restroom') spot = WOMEN.includes(ch.key) ? 'womens' : 'mens';
      if (spotBusy(PLACES[spot])) return false;
      const label = { coffee: 'Getting coffee', vending: 'At the vending machine', cooler: 'At the water cooler', copier: 'At the copier' }[spot] || 'Stepped away';
      outing(ch, PLACES[spot], [
        S.fn(() => A.say(ch, pickLine(ch.key, 'break'), 3.2, 'thought')),
        S.act(spot === 'coffee' || spot === 'cooler' ? 'drink' : 'look', 3 + Math.random() * 2),
      ], label);
      return true;
    },

    // ---- Michael
    michaelWindow(ch) {
      outing(ch, PLACES.michaelWindow, [S.fn(() => A.say(ch, pickLine('michael', 'window'), 4, 'thought')), S.act('think', 3.5)], 'Looking out the window');
      return true;
    },
    michaelWalkabout(ch) {
      if (A.workInProgress()) return false;
      outing(ch, PLACES.bullpen, [
        S.fn(() => {
          A.say(ch, pickLine('michael', 'walkabout'), 4);
          if (free('stanley')) A.later(1.4, () => A.say(cast.stanley, pick(MEETING.refuse), 2.5, 'thought'));
          if (free('jim')) A.later(2, () => R.jimCamera(cast.jim));
        }),
        S.act('wave', 2),
        S.act('point', 1.6),
      ], 'Checking on morale');
      return true;
    },
    michaelBankruptcy(ch) {
      if (A.workInProgress() || wanderers() >= MAX_WANDERERS) return false;
      outing(ch, PLACES.bullpen, [
        S.fn(() => {
          A.say(ch, 'I… DECLARE… BANKRUPTCY!!', 3.8);
          if (free('oscar')) {
            A.later(2.4, () => {
              A.lookAt(cast.oscar, ch, 4);
              A.say(cast.oscar, "Hey. You can't just say the word bankruptcy and expect anything to happen.", 3.6);
            });
            A.later(6.2, () => A.say(ch, "I didn't say it. I declared it.", 3.2));
          }
          if (free('jim')) A.later(3.2, () => A.lookAtCamera(cast.jim, 2.8));
        }),
        S.act('cheer', 3.2),
        S.wait(4.2),
      ], 'Declaring bankruptcy');
      return true;
    },
    michaelToby(ch) {
      if (A.workInProgress() || wanderers() >= MAX_WANDERERS) return false;
      return visit(ch, cast.toby, PLACES.tobySide, 'michaelToby', 'Bothering Toby');
    },
    michaelDarryl(ch) {
      if (A.workInProgress() || wanderers() >= MAX_WANDERERS || !free('darryl')) return false;
      return visit(ch, cast.darryl, { x: 12.25, y: 13.55, look: cast.darryl.home }, 'michaelDarryl', "In Darryl's office");
    },
    meeting(ch) {
      if (A.workInProgress() || A.now() - lastMeeting < MEETING_GAP) return false;
      const pool = Object.values(cast).filter((c) => A.free(c) && !['michael', 'stanley', 'erin', 'dwight'].includes(c.key));
      if (pool.length < 3) return false;
      lastMeeting = A.now();
      const guests = pool.sort(() => Math.random() - 0.5).slice(0, 5);
      if (free('dwight')) guests.unshift(cast.dwight);
      const meeting = { over: false, seated: 0 };
      const speech = pick(MEETING.speech);

      begin(ch, 'meeting', 'Running a meeting');
      A.say(ch, pick(MEETING.call), 3.5);
      if (free('stanley')) A.later(1.2, () => A.say(cast.stanley, pick(MEETING.refuse), 2.5));
      guests.forEach((g, i) => {
        begin(g, 'meeting', 'In a meeting');
        A.later(0.6 + i * 0.5, () => A.say(g, g.key === 'dwight' ? pick(MEETING.eager) : pick(MEETING.groan), 2.4, g.key === 'dwight' ? 'speech' : 'thought'));
        const seat = PLACES.confSeats[i * 2 + (i % 2)];
        A.push(g, S.wait(0.4 + i * 0.5), S.stand(), S.walk(seat), S.face(seat.look), S.set({ pose: 'sit' }), S.fn(() => { meeting.seated += 1; }), S.until(() => meeting.over, 45), S.stand());
        A.home(g, () => end(g));
      });
      A.push(ch, S.act('wave', 1.5), S.stand(), S.walk(PLACES.confFront), S.face(PLACES.confFront.look), S.until(() => meeting.seated >= guests.length, 14));
      speech.forEach((line, i) => {
        A.push(ch, S.fn(() => {
          A.say(ch, line, 3.2);
          if (i === 1 && guests.includes(cast.jim)) A.lookAtCamera(cast.jim, 2.5);
        }), S.act(['point', 'shrug', 'cheer'][i % 3], 3.2));
      });
      A.push(ch, S.fn(() => { meeting.over = true; }));
      A.home(ch, () => end(ch));
      return true;
    },

    // ---- Dwight
    dwightFireDrill(ch) {
      if (A.workInProgress() || wanderers() >= MAX_WANDERERS) return false;
      outing(ch, PLACES.bullpen, [
        S.fn(() => {
          A.say(ch, 'THIS IS NOT A DRILL! Check the doors for heat! Today, smoking is going to save lives!', 4.2);
          if (free('michael')) {
            A.later(1.8, () => {
              A.act(cast.michael, 'cheer', 2.6);
              A.say(cast.michael, "Oh my God! Okay, it's happening! Everybody stay calm! STAY CALM!", 3.8);
            });
          }
          if (free('angela')) A.later(3.4, () => A.say(cast.angela, 'Save Bandit!', 2.8));
          if (free('kevin')) A.later(4.2, () => A.say(cast.kevin, 'Head for the vending machines!', 2.8));
        }),
        S.act('point', 2.2),
        S.act('cheer', 2.4),
      ], 'Running a safety drill');
      return true;
    },
    dwightPatrol(ch, { pranked } = {}) {
      if (wanderers() >= MAX_WANDERERS) return false;
      begin(ch, 'break', 'On patrol');
      const stops = [...PLACES.patrol].sort(() => Math.random() - 0.5).slice(0, 3);
      A.push(ch, S.stand());
      stops.forEach((p, i) => {
        A.push(ch, S.walk(p), S.act(i === 1 ? 'karate' : 'look', 1.3));
        if (i === 0) A.push(ch, S.fn(() => A.say(ch, pickLine('dwight', 'patrol'), 3.2)));
      });
      A.home(ch, () => {
        end(ch);
        if (pranked && A.jello.visible) {
          A.act(ch, 'angry', 2.5);
          A.chat({ a: cast.jim, b: ch }, pick(CHATS.prank));
          A.later(2.4, () => A.lookAtCamera(cast.jim, 3));
          A.later(16, () => { A.jello.visible = false; });
        }
      });
      return true;
    },
    dwightAngela(ch) {
      if (!free('angela') || wanderers() >= MAX_WANDERERS - 1) return false;
      const angela = cast.angela;
      const state = { there: 0, done: false };
      const script = pick(CHATS.dwightAngela);
      const secs = script.length * 2.3 + 0.5;
      for (const [who, place] of [[ch, PLACES.breakA], [angela, PLACES.breakB]]) {
        begin(who, 'break', 'At the vending machine');
        A.push(who, S.stand(), S.walk(place), S.face(place.look), S.fn(() => { state.there += 1; }), S.until(() => state.there >= 2, 20));
      }
      A.push(ch, S.fn(() => A.chat({ a: ch, b: angela }, script)), S.wait(secs), S.fn(() => { state.done = true; }), S.wait(2.5));
      A.push(angela, S.until(() => state.done, 30));
      A.home(angela, () => end(angela));
      A.home(ch, () => end(ch));
      return true;
    },

    // ---- Jim
    jimCamera(ch) {
      if (!A.free(ch)) return false;
      begin(ch);
      A.lookAtCamera(ch, 3.6);
      A.push(ch, S.wait(0.7), S.fn(() => A.say(ch, pickLine('jim', 'camera'), 2.8)), S.act('shrug', 1.6), S.wait(1.2), S.fn(() => end(ch)));
      return true;
    },
    jimPam(ch) {
      return visit(ch, cast.pam, PLACES.pamSide, 'jimPam', 'Talking to Pam');
    },
    jimPrank(ch) {
      if (!free('dwight') || A.jello.visible || wanderers() >= MAX_WANDERERS - 1) return false;
      R.dwightPatrol(cast.dwight, { pranked: true });
      outing(ch, PLACES.dwightDesk, [
        S.act('look', 1),
        S.act('type', 2.4),
        S.fn(() => {
          A.jello.visible = true;
          A.say(ch, 'Gelatin. A classic.', 2.6, 'thought');
        }),
      ], "At Dwight's desk");
      ch.steps.unshift(S.wait(2.2));
      return true;
    },

    // ---- desk-to-desk visits
    pamErin: (ch) => wanderers() < MAX_WANDERERS && visit(ch, cast.erin, PLACES.erinFront, 'pamErin', 'At reception'),
    andyErin: (ch) => wanderers() < MAX_WANDERERS && visit(ch, cast.erin, PLACES.erinFront, 'andyErin', 'Flirting at reception'),
    jimDwight: (ch) => wanderers() < MAX_WANDERERS && visit(ch, cast.dwight, PLACES.dwightDesk, 'jimDwight', 'Bothering Dwight'),
    kellyErin: (ch) => wanderers() < MAX_WANDERERS && visit(ch, cast.erin, PLACES.erinFront, 'kellyErin', 'Gossiping at reception'),
    kellyRyan: (ch) => wanderers() < MAX_WANDERERS && visit(ch, cast.ryan, PLACES.ryanDoor, 'kellyRyan', 'Talking at Ryan'),
    oscarKevin: (ch) => wanderers() < MAX_WANDERERS && visit(ch, cast.kevin, PLACES.kevinSide, 'oscarKevin', 'Correcting Kevin'),
    phyllisStanley: (ch) => wanderers() < MAX_WANDERERS && visit(ch, cast.stanley, PLACES.stanleySide, 'phyllisStanley', 'Chatting with Stanley'),
    angelaKevin(ch) {
      if (!free('kevin')) return false;
      const script = pick(CHATS.angelaKevin);
      const secs = script.length * 2.3 + 0.5;
      begin(ch);
      begin(cast.kevin);
      A.lookAt(ch, cast.kevin, secs);
      A.lookAt(cast.kevin, ch, secs);
      A.chat({ a: ch, b: cast.kevin }, script);
      A.push(ch, S.act('crossarms', secs), S.fn(() => { end(ch); end(cast.kevin); }));
      return true;
    },

    // ---- desk habits
    sketch: (ch) => (atDesk(ch, 'write', 6, { line: pickLine('pam', 'idle') }), true),
    knit: (ch) => (atDesk(ch, 'knit', 7), true),
    crossword: (ch) => (atDesk(ch, 'write', 6, { line: 'Seven across. Leave me alone.' }), true),
    nap: (ch) => (atDesk(ch, 'sleep', 9, { emote: 'z Z z' }), true),
    phone: (ch) => (atDesk(ch, 'phone', 5, { line: 'Yeah. No. Totally. Let us circle back.', kind: 'speech' }), true),
    erinPhone: (ch) => (atDesk(ch, 'phone', 4.5, { line: pickLine('erin', 'phone'), kind: 'speech' }), true),
    darrylKeys: (ch) => (atDesk(ch, 'keys', 7, { line: pickLine('darryl', 'keys'), emote: '♪ ♫' }), true),
    sing(ch) {
      atDesk(ch, 'sing', 5.5, { line: pickLine('andy', 'sing'), kind: 'speech', emote: '♪ ♫ ♪' });
      const critic = ['stanley', 'phyllis', 'angela'].map((k) => cast[k]).find((c) => A.free(c));
      if (critic) A.later(2.2, () => A.say(critic, 'Please stop.', 2.6, 'thought'));
      return true;
    },
    snack(ch) {
      if (wanderers() >= MAX_WANDERERS || spotBusy(PLACES.vending)) return false;
      outing(ch, PLACES.vending, [S.fn(() => A.say(ch, pickLine('kevin', 'break'), 3.2, 'thought')), S.act('look', 2.5)], 'At the vending machine');
      A.push(ch, S.fn(() => A.emote(ch, '♥', 3)), S.act('drink', 3));
      return true;
    },
    kevinChili(ch) {
      if (wanderers() >= MAX_WANDERERS) return false;
      const chiliSpot = { x: 4.25, y: 10.25, look: { x: 4.25, y: 7.5 } };
      if (spotBusy(chiliSpot)) return false;
      begin(ch, 'break', "Carrying Malone's Famous Chili");
      A.push(
        ch,
        S.stand(),
        S.set({ chili: true }),
        S.fn(() => A.say(ch, "At least once a year, I like to bring in some of my Kevin's Famous Chili.", 3.8)),
        S.walk(chiliSpot),
        S.face(chiliSpot.look),
        S.fn(() => A.say(ch, 'The trick is to undercook the onions. Everybody is going to get to know each other in the pot.', 4.4)),
        S.wait(4.4),
        S.fn(() => A.say(ch, 'Easy… easy… do NOT spill the pot…', 3.0, 'thought')),
        S.wait(1.6),
      );
      A.home(ch, () => end(ch));
      return true;
    },
    parkour(ch) {
      atDesk(ch, 'cheer', 3.2, { line: 'PARKOUR! Hardcore parkour!', kind: 'speech', emote: '!' });
      const buddy = ['michael', 'dwight', 'andy'].filter((k) => k !== ch.key && free(k)).map((k) => cast[k])[0];
      if (buddy) {
        A.later(1.1, () => {
          A.act(buddy, 'cheer', 2.2);
          A.say(buddy, 'PARKOUR!', 2.2);
        });
      }
      return true;
    },
    creedOdd(ch) {
      if (wanderers() >= MAX_WANDERERS) return false;
      const spot = pick(PLACES.creed);
      if (spotBusy(spot)) return false;
      outing(ch, spot, [S.fn(() => A.say(ch, pickLine('creed', 'odd'), 3.6, 'thought')), S.act('look', 3.5)], 'Somewhere he should not be');
      return true;
    },
    coolerChat(ch) {
      if (wanderers() >= MAX_WANDERERS - 1) return false;
      const peers = Object.values(cast).filter((c) => c !== ch && A.free(c) && !['stanley', 'creed'].includes(c.key));
      if (!peers.length) return false;
      const partner = pick(peers);
      const isCoffee = Math.random() < 0.5;
      const base = isCoffee ? PLACES.coffee : PLACES.cooler;
      const spotB = isCoffee ? { x: 15.95, y: 6.75, look: base } : { x: 12.25, y: 9.45, look: base };
      if (spotBusy(base, 0.95) || spotBusy(spotB, 0.95)) return false;
      const script = pick(CHATS[isCoffee ? 'coffeeChat' : 'coolerGossip']);
      const secs = script.length * 2.3 + 0.5;
      const state = { there: 0, done: false };
      for (const [who, place] of [[ch, base], [partner, spotB]]) {
        begin(who, 'break', isCoffee ? 'Getting coffee' : 'At the water cooler');
        A.push(who, S.stand(), S.walk(place), S.face(place.look), S.fn(() => { state.there += 1; }), S.until(() => state.there >= 2, 20));
      }
      A.push(ch, S.fn(() => A.chat({ a: ch, b: partner }, script)), S.wait(secs), S.fn(() => { state.done = true; }), S.wait(0.8));
      A.push(partner, S.until(() => state.done, 28));
      A.home(partner, () => end(partner));
      A.home(ch, () => end(ch));
      return true;
    },
  };

  function choose(ch) {
    const habits = HABITS[ch.key] || [[1, 'thought']];
    let roll = Math.random() * habits.reduce((n, [w]) => n + w, 0);
    for (const [w, name] of habits) {
      roll -= w;
      if (roll <= 0) return name;
    }
    return 'thought';
  }

  function slowChecks() {
    const hour = new Date().getHours();
    const stanley = cast.stanley;
    // Keep every character visible in the office at all hours; after 5 PM Stanley grumbles about overtime at his desk.
    if (stanley && stanley.gone) {
      A.setGone(stanley, false);
      A.home(stanley, () => A.setStatus(stanley, 'idle', 'At his desk'));
    } else if (hour >= 17 && stanley && A.free(stanley) && Math.random() < 0.04) {
      A.say(stanley, 'It is past five o’clock. Why are we still here?', 3.4, 'thought');
    }
    // Erin greets anyone who walks past reception.
    const erin = cast.erin;
    if (A.free(erin) && A.now() - lastGreet > 14) {
      const passer = Object.values(cast).find((c) => c !== erin && c.path && Math.hypot(c.x - 2.9, c.y - 7.3) < 1.85);
      if (passer) {
        lastGreet = A.now();
        A.lookAt(erin, passer, 2);
        A.act(erin, 'wave', 1.6);
        A.say(erin, pickLine('erin', 'greet').replace('Hi!', `Hi, ${firstName(passer.key)}!`), 2.4);
      }
    }
    // Michael peeks out when someone walks past his office door.
    const michael = cast.michael;
    if (A.free(michael) && A.now() - lastMichaelPeek > 18) {
      const passer = Object.values(cast).find((c) => c !== michael && c.path && Math.hypot(c.x - 6.5, c.y - 5.0) < 1.3);
      if (passer) {
        lastMichaelPeek = A.now();
        A.lookAt(michael, passer, 2.2);
        A.act(michael, 'wave', 1.5);
        A.say(michael, pick([`Hey ${firstName(passer.key)}! Looking busy!`, 'Carry on, team!', 'That is what she said.']), 2.6);
      }
    }
    // Two wandering coworkers crossing paths exchange a quick greeting.
    if (A.now() - lastCross > 9) {
      const walkers = Object.values(cast).filter((c) => c.path && !c.bubble && !c.gone);
      for (let i = 0; i < walkers.length; i++) {
        for (let j = i + 1; j < walkers.length; j++) {
          const a = walkers[i];
          const b = walkers[j];
          if (Math.hypot(a.x - b.x, a.y - b.y) < 0.95) {
            lastCross = A.now();
            A.say(a, pick(HALL_GREETINGS), 1.8);
            A.later(0.7, () => A.say(b, pick(HALL_GREETINGS), 1.8));
            return;
          }
        }
      }
    }
  }

  return {
    tick() {
      const now = A.now();
      if (now >= nextSlowCheck) {
        nextSlowCheck = now + 0.6;
        slowChecks();
      }
      if (now < nextAmbient) return;
      nextAmbient = now + 0.9 + Math.random() * 1.7;
      const seated = Object.values(cast).filter((c) => A.atDesk(c) && !c.gone && !c.routine);
      if (!seated.length) return;
      const ch = pick(seated);
      if (ch.status === 'working') {
        A.say(ch, pickLine(ch.key, 'working'), 4, 'thought');
        return;
      }
      if (ch.status !== 'idle') return;
      const name = choose(ch);
      if (!R[name] || !R[name](ch)) R.thought(ch);
    },
    run: (name, key) => R[name] && R[name](cast[key]),
  };
}
