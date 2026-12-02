// The chat panel: messages, live activity lines (like the CLI shows), the gate card and composer.
import { $, escapeHtml, renderText, toast } from './ui.js';
import { CAST, firstName } from './cast.js';
import { pickLine, pick, MEETING } from './lines.js';

const ORDER_REPLIES = {
  michael: [
    "You got it, David! I am on it—that's what they call proactive management.",
    'Consider it done! Nobody runs a tighter ship than Scranton.',
    'Boom! Watch and learn, David. Leadership in motion.',
  ],
  dwight: [
    'Understood. Executing your order with maximum efficiency and zero hesitation.',
    'Affirmative! I have been training for this exact directive since birth.',
  ],
  jim: [
    'On it. Anything to avoid five minutes of eye contact with Dwight.',
    'Sure thing. Let me grab my coffee and head right over.',
  ],
  pam: [
    'Of course! Heading right over now.',
    'Got it! Always happy to step away from my desk for a bit.',
  ],
  andy: [
    'Nard Dog is on the move! Rit-dit-dit-do-doo!',
    'You got it! Wait till you hear the harmonies I warmed up at Cornell.',
  ],
  angela: [
    'Fine. Though I expect everyone to maintain proper office decorum.',
    'If I must. Kevin, do not touch my calculator while I am up.',
  ],
  kevin: [
    'Oh, nice! Wait… are there going to be snacks there?',
    'Cool, cool, cool. Moving fast. Well, Kevin-fast.',
  ],
  stanley: [
    'Fine. As long as I am back in my chair before five o’clock.',
    'I heard you the first time. I am going.',
  ],
  oscar: [
    'Actually, that makes sense. I will head over right now.',
    'On my way. Somebody has to keep things rational around here.',
  ],
  kelly: [
    'Oh my god, yes! I needed a break anyway, you will not believe what Ryan just texted me.',
    'Coming! Wait, let me fix my lip gloss first.',
  ],
  darryl: [
    'Alright, cool. I am on it.',
    'Say less, boss. Moving now.',
  ],
  ryan: [
    'Yeah, sure, totally. Very agile workflow.',
    'On it. I was just brainstorming my next venture anyway.',
  ],
  phyllis: [
    'Oh, wonderful. Let me just set my knitting down.',
    'Of course, dear. Bob Vance always says a little movement is good for the soul.',
  ],
  meredith: [
    'Sure, why not! Beats staring at supplier spreadsheets.',
  ],
  creed: [
    'Already on it, chief. If the cops ask, I was here the whole time.',
  ],
  toby: [
    'Oh… okay. It’s just nice to be included in something.',
  ],
  erin: [
    'Yay! Right away! Who should answer the phones while I do that? Just kidding, I got it!',
  ],
};

function buildOrderChatReplies(order) {
  if (!order) return [];
  const primary = Array.isArray(order.actors) && order.actors.length ? order.actors[0] : 'michael';
  if (order.verb === 'meeting') {
    return [{ who: 'michael', text: `${pick(MEETING.call)} Everybody into the conference room right now—David Wallace is watching and we are going to blow his mind!` }];
  }
  if (order.verb === 'party') {
    return [{ who: 'michael', text: 'Attention Scranton! Party time! Pizza by Alfredo—Wait, no, Alfredo’s Pizza Cafe! Everybody dance!' }];
  }
  if (order.verb === 'call' && order.target) {
    const caller = primary;
    const target = order.target;
    const out = [{
      who: caller,
      text: caller === 'michael'
        ? `Hey ${firstName(target)}! Front and center, buddy! David Wallace and I need you right now!`
        : `${firstName(target)}, get over here for a second.`,
    }];
    if (order.followUp?.verb === 'act' && order.followUp.action === 'sing') {
      out.push({ who: target, text: pickLine(target, 'sing') || '♪ Rit-dit-dit-do-doo! Here Comes Treble, class of ’95, take it away! ♫' });
    } else if (order.followUp?.verb === 'say' && order.followUp.text) {
      out.push({ who: target, text: order.followUp.text });
    } else {
      out.push({ who: target, text: pick(ORDER_REPLIES[target] || ORDER_REPLIES.michael) });
    }
    return out;
  }
  if (order.verb === 'prank' && order.target) {
    return [
      { who: primary, text: primary === 'jim' ? `Operation Jello Stapler is a go. Don't tell ${firstName(order.target)}.` : `Hold on, I’m about to mess with ${firstName(order.target)}.` },
      { who: order.target, text: `MICHAEL! ${firstName(primary).toUpperCase()} IS TAMPERING WITH MY WORKSTATION AGAIN!` },
    ];
  }
  if (order.verb === 'say' && order.text) {
    return [{ who: primary, text: order.text }];
  }
  if (order.verb === 'act' && order.action === 'sing') {
    return [{ who: primary, text: pickLine(primary, 'sing') || '♪ Roo-doo-doo-da-doo! ♫' }];
  }
  return [{ who: primary, text: pick(ORDER_REPLIES[primary] || ORDER_REPLIES.michael) }];
}

const QUICK = {
  general: [
    ["What's in this folder?", 'Give me a short overview of this folder: what it is and the main files.'],
    ['Recent changes', 'Summarise what changed recently in this folder. Use git log and diff if it is a repository.'],
    ['Find TODOs', 'Find TODO and FIXME comments and list them by file.'],
  ],
};

const EMPTY = {
  general: `<h3>Welcome to Dunder Mifflin, David.</h3>
    <p>Ask Michael (or address anyone with <b>@name</b> like <i>@dwight</i>, <i>@jim</i>, <i>@oscar</i>) to read, search, edit files, or run commands in the folder above — all answered in character.</p>
    <p><b>Free office orders</b> (no tokens): type things like <i>“Michael, call Dwight”</i>, <i>“everyone go to the conference room”</i>, <i>“Jim, prank Dwight”</i>, or <i>“meeting”</i>.</p>
    <p>Change the folder and access level in <b>Settings</b>. Browse files in the <b>Files</b> tab.</p>`,
};

const nameOf = (who) => (who === 'ceo' ? 'You' : CAST[who] ? firstName(who) : who);
const timeOf = (at) => (at ? new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');

// "Clear chat" only hides messages on this screen; the session and memory are untouched.
const CLEARED_KEY = 'dunderlala.chatClearedAt';
function readCleared() {
  try {
    return JSON.parse(localStorage.getItem(CLEARED_KEY) || '{}');
  } catch {
    return {};
  }
}
function writeCleared(value) {
  try {
    localStorage.setItem(CLEARED_KEY, JSON.stringify(value));
  } catch {
    /* storage blocked: the clear still works until the page reloads */
  }
}

export function createChat({ portraits, onSend, onGate, onStop }) {
  const root = $('#messages');
  const gateCard = $('#gateCard');
  const input = $('#input');
  let log = [];
  let mode = 'general';
  let busy = false;
  let answeredGateAt = 0;
  let group = null; // the open activity block for the current turn

  function avatar(who) {
    const img = document.createElement('img');
    img.className = 'avatar';
    img.alt = '';
    if (portraits[who]) img.src = portraits[who];
    return img;
  }

  function node(entry) {
    if (entry.type === 'say') {
      const me = entry.who === 'ceo';
      const row = document.createElement('div');
      row.className = `msg ${me ? 'me' : ''}`;
      if (!me) row.append(avatar(entry.who));
      const body = document.createElement('div');
      body.className = 'body';
      const role = !me && CAST[entry.who] ? `<span class="role">${escapeHtml(CAST[entry.who].role)}</span>` : '';
      body.innerHTML = `<div class="who"><b>${escapeHtml(me ? 'You' : nameOf(entry.who))}</b>${role}<time>${timeOf(entry.at)}</time></div><div class="text">${renderText(entry.text)}</div>`;
      row.append(body);
      return row;
    }
    const ev = document.createElement('div');
    if (entry.type === 'delegate') {
      ev.className = 'event';
      ev.innerHTML = `<i class="dot gold"></i><span><b>${escapeHtml(nameOf(entry.who))}</b> gave <b>${escapeHtml(nameOf(entry.agent))}</b> a job: ${escapeHtml(entry.text || '')}</span>`;
    } else if (entry.type === 'done') {
      ev.className = `event ${entry.isError ? 'error' : ''}`;
      ev.innerHTML = `<i class="dot ${entry.isError ? 'red' : 'green'}"></i><span><b>${escapeHtml(nameOf(entry.who))}</b> ${entry.isError ? 'stopped early' : 'delivered'}</span>`;
    } else if (entry.type === 'order') {
      ev.className = 'event order';
      ev.innerHTML = `<i class="dot blue"></i><span><b>You</b> “${escapeHtml(entry.text)}” → ${escapeHtml(entry.result)} <em>free</em></span>`;
    } else if (entry.type === 'error') {
      ev.className = 'event error';
      ev.innerHTML = `<i class="dot red"></i><span>${escapeHtml(entry.text)}</span>`;
    } else {
      ev.className = 'event';
      ev.innerHTML = `<i class="dot"></i><span>${escapeHtml(entry.text)}</span>`;
    }
    return ev;
  }

  const nearBottom = () => root.scrollHeight - root.scrollTop - root.clientHeight < 140;
  const toBottom = () => { root.scrollTop = root.scrollHeight; };

  let cleared = readCleared();
  const visible = () => log.filter((e) => !e.at || e.at > (cleared[mode] || 0));

  function renderAll() {
    root.innerHTML = '';
    group = null;
    const shown = visible();
    if (!shown.length) {
      root.innerHTML = `<div class="empty">${EMPTY[mode]}</div>`;
      return;
    }
    const frag = document.createDocumentFragment();
    for (const entry of shown.slice(-150)) frag.append(node(entry));
    root.append(frag);
    toBottom();
  }

  function append(entry) {
    log = [...log, entry].slice(-400);
    if (root.querySelector('.empty')) root.innerHTML = '';
    const stick = nearBottom();
    root.append(node(entry));
    group = null; // activity after a message starts a new block
    if (stick) toBottom();
    renderGate();
  }

  /** A live tool call, shown as a compact line inside the turn's activity block. */
  function activity(ev) {
    if (root.querySelector('.empty')) root.innerHTML = '';
    const stick = nearBottom();
    if (!group) {
      group = document.createElement('details');
      group.className = 'activity';
      group.open = true;
      group.innerHTML = '<summary></summary><div class="lines"></div>';
      group.count = 0;
      root.append(group);
    }
    group.count += 1;
    group.querySelector('summary').textContent = `${group.count} action${group.count === 1 ? '' : 's'}`;
    const line = document.createElement('div');
    line.innerHTML = `<b>${escapeHtml(nameOf(ev.who))}</b> ${escapeHtml(ev.summary)}`;
    group.querySelector('.lines').append(line);
    if (stick) toBottom();
  }

  function renderGate() {
    gateCard.hidden = true;
    onGate.waiting(false);
  }

  function renderQuick() {
    $('#quick').innerHTML = QUICK[mode].map(([label, text]) => `<button data-q="${escapeHtml(text)}">${escapeHtml(label)}</button>`).join('');
  }

  function autosize() {
    input.style.height = 'auto';
    input.style.height = `${Math.min(170, input.scrollHeight + 2)}px`;
  }

  $('#composer').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    autosize();
    onSend(text);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      $('#composer').requestSubmit();
    }
  });
  input.addEventListener('input', autosize);
  $('#quick').addEventListener('click', (e) => {
    const q = e.target.closest('button');
    if (q) onSend(q.dataset.q);
  });
  $('#btnStop').addEventListener('click', onStop);
  $('#btnClearChat').addEventListener('click', () => {
    cleared = { ...cleared, [mode]: Date.now() };
    writeCleared(cleared);
    renderAll();
    toast('Chat cleared. The session and memory are kept.');
  });

  return {
    load(entries, nextMode) {
      log = entries;
      mode = nextMode;
      gateCard.dataset.at = '';
      input.placeholder = mode === 'studio'
        ? 'Message Michael…  (@dwight to assign · "Michael, call Dwight" acts it out free)'
        : 'Ask about this folder…  ("everyone go to the conference room" acts it out free)';
      renderQuick();
      renderAll();
      renderGate();
    },
    append,
    activity,
    /** A local office order: shown in the chat with in-character dialogue, never sent to Claude or saved. */
    note(text, result, order) {
      append({ type: 'say', who: 'ceo', text, at: Date.now() });
      append({ type: 'order', text, result, at: Date.now() });
      const replies = buildOrderChatReplies(order);
      replies.forEach((r, idx) => {
        setTimeout(() => {
          append({ type: 'say', who: r.who, text: r.text, at: Date.now() });
        }, 350 + idx * 750);
      });
    },
    setBusy(next) {
      busy = next;
      if (!busy && group) {
        group.open = false;
        group = null;
      }
      $('#btnStop').hidden = !busy;
      $('#btnSend').disabled = busy;
      renderGate();
    },
    mention(text) {
      input.value = `${input.value}${input.value && !input.value.endsWith(' ') ? ' ' : ''}${text} `;
      autosize();
      input.focus();
    },
  };
}
