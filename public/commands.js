// Office orders: turns plain sentences like "Michael, call Dwight" or "everyone go to the
// conference room" into a small plan the office can act out. Runs in the browser only.
// Nothing here calls Claude or costs tokens. Anything it does not fully understand returns
// null, and the message goes to Michael (Claude) as usual.
import { CAST } from './cast.js';

const EVERYONE_WORDS = ['everyone', 'everybody', 'all of you', 'all', 'the team', 'team', 'them', 'you all', 'yall', "y'all", 'guys', 'you guys', 'the office', 'whole office', 'the whole office'];

const NICKNAMES = {
  michael: ['michael', 'scott', 'mike', 'boss', 'michael scott', 'prison mike'],
  dwight: ['dwight', 'schrute', 'dwight schrute'],
  jim: ['jim', 'halpert', 'jim halpert', 'big tuna', 'tuna'],
  pam: ['pam', 'beesly', 'pam beesly', 'pammy'],
  oscar: ['oscar', 'oscar martinez'],
  kelly: ['kelly', 'kapoor', 'kelly kapoor'],
  darryl: ['darryl', 'daryl', 'darryl philbin'],
  angela: ['angela', 'angela martin'],
  ryan: ['ryan', 'ryan howard', 'the temp', 'temp'],
  kevin: ['kevin', 'kevin malone'],
  stanley: ['stanley', 'stanley hudson'],
  phyllis: ['phyllis', 'phyllis vance'],
  andy: ['andy', 'andy bernard', 'nard dog', 'the nard dog'],
  meredith: ['meredith', 'meredith palmer'],
  creed: ['creed', 'creed bratton'],
  toby: ['toby', 'toby flenderson', 'hr'],
  erin: ['erin', 'erin hannon'],
};

// phrases -> place key used by orders.js
const PLACE_WORDS = [
  ['conference', ['conference room', 'conference', 'conf room', 'meeting room', 'boardroom', 'board room']],
  ['michaelOffice', ["michael's office", 'michaels office', 'my office', 'your office', 'his office', "boss's office", 'office']],
  ['window', ['window']],
  ['breakroom', ['break room', 'breakroom', 'lunch room', 'lunchroom', 'vending machine', 'vending machines', 'vending', 'lunch']],
  ['kitchen', ['kitchen', 'coffee', 'coffee machine', 'coffee maker']],
  ['cooler', ['water cooler', 'cooler', 'water']],
  ['copier', ['copier', 'copy machine', 'printer']],
  ['restroom', ['bathroom', 'restroom', 'toilet', 'loo', "men's room", "women's room", 'washroom']],
  ['reception', ['reception', 'front desk', "erin's desk"]],
  ['bullpen', ['bullpen', 'floor', 'sales floor', 'middle of the office']],
  ['accounting', ['accounting', 'accountants', 'accounts']],
  ['annex', ['annex', "toby's desk", 'hr desk']],
  ['entrance', ['entrance', 'door', 'exit', 'elevator', 'lobby', 'front door']],
  ['warehouse', ["darryl's office", 'warehouse']],
  ['gallery', ["pam's gallery", 'pams gallery', 'art gallery', 'gallery']],
];

const ACTIONS = {
  dance: 'dance', wave: 'wave', cheer: 'cheer', clap: 'clap', salute: 'salute', karate: 'karate',
  'do karate': 'karate', 'karate chop': 'karate', parkour: 'cheer', 'do parkour': 'cheer',
  sleep: 'sleep', nap: 'sleep', 'take a nap': 'sleep', think: 'think', facepalm: 'facepalm',
  shrug: 'shrug', sing: 'sing', 'sing a song': 'sing', nod: 'nod', 'shake your head': 'shake',
  'get angry': 'angry', 'be angry': 'angry', 'cross your arms': 'crossarms', 'make a call': 'phone',
  'play the keyboard': 'keys', 'play keys': 'keys', knit: 'knit', type: 'type', 'get to work': 'type',
  'look around': 'look', drink: 'drink', 'look at camera': 'camera', 'stare at camera': 'camera',
};

const FILLER = /\b(please|pls|plz|right now|now|quickly|asap|immediately|hey|ok|okay|go ahead and|real quick|for me)\b/g;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const byLength = (a, b) => b.length - a.length;

/** "dwight" / "big tuna" / "dwight's" -> cast key, or null. */
export function personKey(word) {
  const w = word.trim().replace(/'s$/, '');
  for (const [key, names] of Object.entries(NICKNAMES)) {
    if (names.includes(w)) return key;
  }
  return CAST[w] ? w : null;
}

/** "the conference room" -> 'conference', or null. */
export function placeKey(phrase) {
  const w = phrase.trim().replace(/^(the|a)\s+/, '');
  for (const [key, words] of PLACE_WORDS) {
    if (words.includes(w)) return key;
  }
  return null;
}

const ALL_NAMES = [...Object.values(NICKNAMES).flat(), ...EVERYONE_WORDS].sort(byLength).map(esc).join('|');
const ACTORS_RE = `((?:${ALL_NAMES})(?:\\s*(?:,|&|and)\\s*(?:${ALL_NAMES}))*)\\b`;

function actorsFrom(group) {
  const parts = group.split(/\s*(?:,|&|\band\b)\s*/).filter(Boolean);
  if (parts.some((p) => EVERYONE_WORDS.includes(p))) return 'all';
  const keys = parts.map(personKey);
  return keys.every(Boolean) ? [...new Set(keys)] : null;
}

function clean(text) {
  return text
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[!?.;]+/g, ' ')
    .replace(FILLER, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(can|could|would|will) you\s+/, '')
    .replace(/^(michael|mike|boss)\s*,?\s+(?=(gather|assemble|round up|send|bring)\b)/, '');
}

const HOME_RE = /^((go|get|head|walk|come) )?back( to (your|his|her|their|the) (desks?|seats?|work)| to work)?$|^(go|get|head) to (your|his|her|their) (desks?|seats?)$|^(sit down|return|back to work|get back to work|go home|dismissed|as you were)$/;
const MEETING_RE = /^((call|have|hold|start|run|host|do) )?(a |an )?(emergency |team |quick |staff )?meeting( in the conference room)?$|^(conference room meeting|meeting time)$/;

/** The part after "who": what they should do. Returns a partial order or null. */
function parseVerb(rest) {
  let m;
  if (!rest) return null;
  if (HOME_RE.test(rest)) return { verb: 'home' };
  if (MEETING_RE.test(rest)) return { verb: 'meeting' };
  if (/^(party|celebrate|throw a party|have a party|celebration)$/.test(rest)) return { verb: 'party' };
  if ((m = rest.match(/^prank (.+)$/)) && personKey(m[1])) return { verb: 'prank', target: personKey(m[1]) };
  if (/^((take|have|go on) a )?(coffee )?break$|^(get|grab|make|have) (a |some )?coffee$/.test(rest)) return { verb: 'go', place: 'kitchen' };
  if (/^((get|grab|have|eat|go to) )?(some )?lunch$|^(get|grab) (a )?snacks?$/.test(rest)) return { verb: 'go', place: 'breakroom' };
  if ((m = rest.match(/^(say|says|shout|yell|announce)\s+(.+)$/))) return { verb: 'say', text: m[2] };
  // call someone over (optionally with a follow-up request: "call andy and ask him to sing" or "ask andy to sing")
  if ((m = rest.match(/^(?:call|get|fetch|bring|summon|page|grab|find|ring|ask|tell)\s+(?:for\s+)?(.+?)(?:\s+(?:in here|in|over here|over|here|to (?:my|his|her|your|the) office|into (?:my|his|her|your) office))?(?:\s+(?:and\s+(?:ask|tell|have|make|get)\s+(?:him|her|them|[a-z]+)\s+(?:to\s+)?|and\s+|to\s+)(.+))?$/))) {
    const key = personKey(m[1]);
    if (key) {
      const followUp = m[2] ? parseVerb(m[2].trim()) : null;
      if (!m[2] || followUp) return { verb: 'call', target: key, ...(followUp ? { followUp } : {}) };
    }
  }
  // go talk to someone
  if ((m = rest.match(/^(?:go\s+)?(?:visit|see|talk to|speak to|speak with|talk with|check on|bother|annoy|chat with)\s+(.+)$/))) {
    const key = personKey(m[1]);
    if (key) return { verb: 'visit', target: key };
  }
  // go somewhere: a place, or a person / their desk
  if ((m = rest.match(/^(?:go|walk|head|move|run|come|get|hurry|wander|step|sit|stand)(?:\s+(?:over|down|up|back))?(?:\s+(?:to|into|in|inside|at|by|towards?))?\s+(.+)$/))) {
    const place = placeKey(m[1]);
    if (place) return { verb: 'go', place };
    const key = personKey(m[1].replace(/^the\s+/, '').replace(/\s+desk$/, ''));
    if (key) return { verb: 'visit', target: key };
  }
  const act = ACTIONS[rest.replace(/^(do a |do the |do some |start to |start |go )/, '')];
  if (act) return { verb: 'act', action: act };
  return null;
}

/**
 * Reads an order like "Michael, call Dwight", "tell everyone to go to the conference room",
 * "dwight and jim dance", "have kevin say I like cookies", "meeting".
 * @returns {{actors: string[]|'all', verb: string, place?: string, target?: string, action?: string, text?: string}|null}
 */
export function parseCommand(raw) {
  if (typeof raw !== 'string') return null;
  const original = raw.trim().replace(/^!\s*/, '');
  if (!original || original.length > 160 || original.includes('\n')) return null;
  const text = clean(original);
  if (!text) return null;

  // "gather all in conference", "send dwight to the kitchen", "bring everyone to the break room"
  const moved = text.match(new RegExp(`^(?:gather|assemble|round up|bring|send|move|get|call|take)(?:\\s+${ACTORS_RE})?\\s+(?:in|into|to|over to|inside|at)\\s+(.+)$`));
  if (moved && placeKey(moved[2])) {
    const group = moved[1] ? actorsFrom(moved[1]) : 'all';
    if (group) return { actors: group, verb: 'go', place: placeKey(moved[2]) };
  }

  let actors = null;
  let rest = text;
  const lead =new RegExp(`^(?:(?:tell|ask|have|get|make|let|order|i want|i need)\\s+)?${ACTORS_RE}\\s*[,:]?\\s*(?:(?:to|should|will|can|could|must|go and)\\s+)?(.*)$`);
  const m = text.match(lead);
  if (m) {
    const group = actorsFrom(m[1]);
    if (group) {
      actors = group;
      rest = m[2].trim();
    }
  }
  // "everyone to the conference room" -> the leftover is a destination
  if (actors && placeKey(rest)) rest = `go to ${rest}`;

  let order = parseVerb(rest);
  if (!order && actors) return null;
  if (!order) order = parseVerb(text);
  if (!order) return null;

  // "say" keeps the original casing of what is said
  if (order.verb === 'say') {
    const said = original.match(/\b(?:say|says|shout|yell|announce)\s+(.+)$/i);
    order.text = (said ? said[1] : order.text).replace(/^["“']+|["”'.!]+$/g, '').trim().slice(0, 120);
    if (!order.text) return null;
  }
  if (!actors) actors = order.verb === 'meeting' || order.verb === 'party' ? 'all' : ['michael'];
  if (order.verb === 'call' && Array.isArray(actors) && actors.includes(order.target)) return null;
  return { actors, ...order };
}

/** True when the user started the message with "!" (always an office order, never Claude). */
export const isForced = (raw) => typeof raw === 'string' && raw.trim().startsWith('!');

/** Example orders shown in the composer help. */
export const EXAMPLES = [
  'Michael, call Dwight',
  'Everyone go to the conference room',
  'Jim, prank Dwight',
  'Kevin, get some coffee',
  'Dwight and Angela dance',
  'Have Andy say Rit dit dit di doo',
  'Michael, start a meeting',
  'Everyone back to your desks',
];
