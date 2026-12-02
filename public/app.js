// Dashboard entry point: connects to the local server and wires the office, chat and panels.
import { createOffice } from './office.js';
import { CAST, TEAMS, roleFor, firstName } from './cast.js';
import { renderPortraits } from './portraits.js';
import { createChat } from './chat.js';
import { parseCommand, isForced, EXAMPLES } from './commands.js';
import { createPanels } from './panels.js';
import { $, api, toast, escapeHtml, fmtTokens, showTab } from './ui.js';

const STATUS_LABEL = { idle: 'Idle', working: 'Working', called: 'Called in', delivering: 'Delivering', break: 'Away', meeting: 'In a meeting' };
const MODE_NAME = { general: 'Workspace' };
const ACCESS_NAME = { read: 'Read only', edit: 'Can edit files', full: 'Full access' };
const PROVIDER_MODELS = {
  claude: [
    ['haiku', 'Haiku · cheapest'],
    ['sonnet', 'Sonnet · balanced'],
    ['opus', 'Opus · strongest'],
  ],
  gemini: [
    ['auto', 'Default (subscription)'],
    ['gemini-2.5-flash', '2.5 Flash · fast'],
    ['gemini-2.5-flash-lite', '2.5 Flash Lite · cheapest'],
    ['gemini-2.5-pro', '2.5 Pro · strongest'],
  ],
  codex: [
    ['auto', 'Default (subscription)'],
    ['gpt-5.4-mini', 'GPT-5.4 mini · fast'],
    ['gpt-5.4', 'GPT-5.4 · balanced'],
    ['o4-mini', 'o4-mini · reasoning'],
  ],
  byok: [
    ['deepseek-chat', 'deepseek-chat · cheapest'],
    ['deepseek-reasoner', 'deepseek-reasoner · reasoning'],
  ],
};
const BYOK_PRESETS = {
  deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'deepseek/deepseek-chat' },
  groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  ollama: { baseUrl: 'http://localhost:11434/v1', model: 'llama3.2' },
};

const portraits = renderPortraits();
const statuses = {};
let state = null;
let mode = 'general';
let cardKey = null;

const post = (path, body) => api(path, body).catch((err) => toast(err.message));
const send = (text) => post('/api/send', { text });

/** Office orders ("Michael, call Dwight") play out locally for free; anything else goes to Claude. */
function sendOrOrder(text) {
  const order = parseCommand(text);
  if (order) {
    chat.note(text, office.order(order), order);
    return;
  }
  if (isForced(text)) {
    toast(`Not an office order I know. Try "${EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)]}".`);
    return;
  }
  send(text);
}

const ORDER_BUTTONS = (key) => (key === 'michael'
  ? [['Start a meeting', 'michael, start a meeting'], ['Call Dwight', 'michael, call dwight'], ['Window', 'michael go to the window'], ['Dance', 'michael dance']]
  : [['Call to Michael', `michael, call ${key}`], ['Conference room', `${key} go to the conference room`], ['Coffee', `${key} get coffee`], ['Dance', `${key} dance`], ['Back to desk', `${key} back to your desk`]]);

const office = createOffice($('#stage'), {
  onStatus: (key, s) => {
    statuses[key] = s;
    renderDockCard(key);
    if (cardKey === key) fillCard(key);
  },
  onSelect: (key, point) => openCard(key, point),
});

const chat = createChat({
  portraits,
  onSend: sendOrOrder,
  onStop: () => post('/api/stop'),
  onGate: {
    waiting: (on) => office.setGateWaiting(on),
    answer: (gate, approved, note) => post('/api/gate', { gate, approved, note }),
  },
});
const panels = createPanels({ onSend: send, onMention: (text) => chat.mention(text) });

// ------------------------------------------------------------------ team dock

function buildDock() {
  const root = $('#dock');
  root.innerHTML = '';
  for (const key of TEAMS[mode]) {
    const card = document.createElement('button');
    card.className = 'member';
    card.id = `member-${key}`;
    card.innerHTML = `<img class="avatar" alt="" ${portraits[key] ? `src="${portraits[key]}"` : ''}>
      <span class="who"><span class="name">${escapeHtml(firstName(key))}</span><span class="role">${escapeHtml(roleFor(key, mode))}</span><span class="state"></span></span>`;
    card.addEventListener('click', () => {
      office.focus(key);
      const r = card.getBoundingClientRect();
      openCard(key, { x: r.left + r.width / 2, y: r.top });
    });
    root.append(card);
    renderDockCard(key);
  }
}

function renderDockCard(key) {
  const card = document.getElementById(`member-${key}`);
  if (!card) return;
  const s = statuses[key] || office.statusOf(key);
  card.dataset.status = s.status;
  card.querySelector('.state').textContent = STATUS_LABEL[s.status] || s.status;
  card.title = s.activity || '';
}

// ------------------------------------------------------------------ person card

function fillCard(key) {
  const el = $('#personCard');
  const look = CAST[key];
  const s = office.statusOf(key);
  const onTeam = TEAMS[mode].includes(key);
  const canAssign = mode === 'studio' && onTeam && key !== 'michael';
  el.dataset.status = s.status;
  el.innerHTML = `<div class="top">
      <img class="avatar big" alt="" ${portraits[key] ? `src="${portraits[key]}"` : ''}>
      <div><h3>${escapeHtml(look.name)}</h3><div class="muted">${escapeHtml(onTeam ? roleFor(key, mode) : look.role)}</div></div>
      <button class="x" aria-label="Close">×</button>
    </div>
    <div class="status-line"><i></i><b>${escapeHtml(STATUS_LABEL[s.status] || s.status)}</b><span>${escapeHtml(s.activity || '')}</span></div>
    ${canAssign ? `<form class="assign"><input placeholder="Give ${escapeHtml(firstName(key))} a task…" maxlength="2000"><button class="btn primary">Assign</button></form>` : ''}
    ${!onTeam ? '<p class="muted small">Not on this team. Just works here.</p>' : ''}
    <div class="orders"><div class="orders-head">Office orders <span>free, no tokens</span></div>
      ${ORDER_BUTTONS(key).map(([label, text]) => `<button type="button" data-order="${escapeHtml(text)}">${escapeHtml(label)}</button>`).join('')}
    </div>`;
  el.querySelector('.x').addEventListener('click', closeCard);
  el.querySelectorAll('[data-order]').forEach((b) => b.addEventListener('click', () => sendOrOrder(b.dataset.order)));
  const form = el.querySelector('form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = form.querySelector('input').value.trim();
      if (!v) return;
      send(`@${key} ${v}`);
      closeCard();
      showTab('chat');
    });
  }
}

function openCard(key, point) {
  const el = $('#personCard');
  const typing = cardKey === key && el.querySelector('input') && el.querySelector('input').value;
  cardKey = key;
  if (!typing) fillCard(key);
  el.hidden = false;
  el.style.left = `${Math.min(window.innerWidth - 316, Math.max(12, point.x - 150))}px`;
  el.style.top = `${Math.max(70, point.y - el.offsetHeight - 26)}px`;
}

function closeCard() {
  cardKey = null;
  $('#personCard').hidden = true;
}

document.addEventListener('pointerdown', (e) => {
  if (cardKey && !e.target.closest('#personCard') && !e.target.closest('.member') && !e.target.closest('.world-canvas')) closeCard();
});

// ------------------------------------------------------------------ header + state

function setMeter(id, frac, text) {
  const m = document.getElementById(id);
  const pct = Math.max(0, Math.min(1, frac || 0));
  m.querySelector('.bar i').style.width = `${pct * 100}%`;
  m.querySelector('.val').textContent = text;
  m.classList.toggle('warn', pct >= 0.6 && pct < 0.85);
  m.classList.toggle('hot', pct >= 0.85);
}

function resetText(epochSec) {
  if (!epochSec) return '';
  const mins = Math.max(0, Math.round((epochSec * 1000 - Date.now()) / 60000));
  return mins >= 120 ? `resets in ${Math.round(mins / 60)} h` : `resets in ${mins} min`;
}

function renderState() {
  if (!state) return;
  const { session, settings, limits, totals, busy, cwd } = state;
  const ctxFrac = session.contextTokens / settings.compactAtTokens;
  setMeter('mCtx', ctxFrac, session.id ? fmtTokens(session.contextTokens) : '—');
  $('#btnCompact').classList.toggle('glow', !!session.id && ctxFrac >= 1);
  if (limits && limits.fiveHour) {
    setMeter('m5h', limits.fiveHour.used, `${Math.round(limits.fiveHour.used * 100)}%`);
    $('#m5h').title = `Your plan's 5-hour window, ${resetText(limits.fiveHour.resetsAt)}`;
  }
  if (limits && limits.sevenDay) {
    setMeter('m7d', limits.sevenDay.used, `${Math.round(limits.sevenDay.used * 100)}%`);
    $('#m7d').title = `Your plan's weekly window, ${resetText(limits.sevenDay.resetsAt)}`;
  }

  const provider = settings.provider || 'claude';
  const activeModel = provider === 'gemini'
    ? settings.geminiModel
    : provider === 'codex'
      ? settings.codexModel
      : provider === 'byok'
        ? settings.byokModel
        : settings.model;
  $('#provider').value = provider;
  $('#provider').disabled = busy;
  const opts = [...(PROVIDER_MODELS[provider] || PROVIDER_MODELS.claude)];
  if (provider === 'byok' && activeModel && !opts.some(([v]) => v === activeModel)) {
    opts.unshift([activeModel, activeModel]);
  }
  $('#model').innerHTML = opts.map(([val, label]) => `<option value="${escapeHtml(val)}">${escapeHtml(label)}</option>`).join('');
  $('#model').value = activeModel;
  $('#model').disabled = busy;
  $('#sessionChip').textContent = session.id
    ? `Session ${session.id.slice(0, 6)} · ${session.turns} turn${session.turns === 1 ? '' : 's'}`
    : 'No session yet';
  $('#busyChip').hidden = !busy;
  $('#busyChip').lastChild.textContent = 'Working';
  $('#cwdChip').textContent = cwd;
  $('#cwdChip').title = `${MODE_NAME[mode] || 'Workspace'} works in this folder`;
  $('#accessChip').hidden = mode !== 'general';
  $('#accessChip').textContent = ACCESS_NAME[settings.generalAccess];
  for (const id of ['#btnInit', '#btnCompact', '#btnClear']) $(id).disabled = busy;
  $('#statline').innerHTML = [
    provider === 'claude' ? (settings.lean ? 'Lean' : 'Full') : `${provider.toUpperCase()} BYOK`,
    `<b>${escapeHtml(activeModel)}</b>`,
    `<b>${totals.turns}</b> turns all-time`,
    `<b>${fmtTokens(totals.outputTokens)}</b> written`,
    `<b>${fmtTokens(totals.cacheReadTokens)}</b> cached`,
  ].join('<span>·</span>');
  chat.setBusy(busy);
}

function applySnapshot(ev) {
  const modeChanged = mode !== ev.state.settings.mode || !state;
  state = ev.state;
  mode = state.settings.mode;
  document.body.dataset.mode = mode;
  office.setMode(mode);
  chat.load(ev.log, mode);
  panels.setMemory(ev.memory);
  if (modeChanged) {
    closeCard();
    buildDock();
    panels.resetFiles();
  }
  renderState();
}

$('#provider').addEventListener('change', (e) => post('/api/settings', { provider: e.target.value }).then(() => toast(`Provider: ${e.target.value}`)));
$('#model').addEventListener('change', (e) => {
  const provider = state?.settings?.provider || 'claude';
  const patch = provider === 'gemini'
    ? { geminiModel: e.target.value }
    : provider === 'codex'
      ? { codexModel: e.target.value }
      : provider === 'byok'
        ? { byokModel: e.target.value }
        : { model: e.target.value };
  post('/api/settings', patch).then(() => toast(`Model: ${e.target.value}`));
});
$('#btnInit').addEventListener('click', () => post('/api/init'));
$('#btnCompact').addEventListener('click', () => post('/api/compact'));
$('#btnClear').addEventListener('click', () => {
  if (!state || !state.session.id) return toast('There is no session to clear.');
  if (confirm('Clear this session? Memory is kept, but anything not compacted into memory is forgotten.')) post('/api/clear');
  return null;
});

// settings
$('#btnSettings').addEventListener('click', () => {
  const s = state.settings;
  $('#setLean').checked = s.lean;
  $('#setCompactAt').value = s.compactAtTokens;
  $('#setDir').value = s.generalDir;
  $('#setAccess').value = s.generalAccess;
  $('#setByokPreset').value = s.byokPreset || 'deepseek';
  $('#setByokBaseUrl').value = s.byokBaseUrl || 'https://api.deepseek.com/v1';
  $('#setByokModel').value = s.byokModel || 'deepseek-chat';
  $('#setByokKey').value = '';
  $('#setByokKey').placeholder = state.keys?.byok ? `Saved (${state.keys.byok})` : 'sk-...';
  $('#settings').showModal();
});
$('#setByokPreset').addEventListener('change', (e) => {
  const p = BYOK_PRESETS[e.target.value];
  if (!p) return;
  $('#setByokBaseUrl').value = p.baseUrl;
  $('#setByokModel').value = p.model;
});
$('#settingsForm').addEventListener('submit', (e) => {
  if (e.submitter && e.submitter.value !== 'save') return;
  e.preventDefault();
  const payload = {
    lean: $('#setLean').checked,
    compactAtTokens: Number($('#setCompactAt').value),
    generalDir: $('#setDir').value,
    generalAccess: $('#setAccess').value,
    byokPreset: $('#setByokPreset').value,
    byokBaseUrl: $('#setByokBaseUrl').value.trim(),
    byokModel: $('#setByokModel').value.trim(),
  };
  const bKey = $('#setByokKey').value.trim();
  if (bKey) payload.byokKey = bKey;
  api('/api/settings', payload).then(() => {
    $('#settings').close();
    toast('Settings saved');
    panels.resetFiles();
  }).catch((err) => toast(err.message));
});

// tabs + camera
document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => {
  showTab(tab.dataset.tab);
  if (tab.dataset.tab === 'files') panels.openFiles();
}));
$('#camera').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const [name, arg] = b.dataset.cam.split(':');
  office.camera[name](Number(arg) || 0);
});

// ------------------------------------------------------------------ live events

function connect() {
  const es = new EventSource('/events');
  es.onopen = () => $('#conn').classList.add('on');
  es.onerror = () => $('#conn').classList.remove('on');
  es.onmessage = (m) => {
    const ev = JSON.parse(m.data);
    switch (ev.kind) {
      case 'snapshot':
        applySnapshot(ev);
        office.onEvent({ kind: 'busy', busy: ev.state.busy });
        break;
      case 'state':
        state = ev.state;
        renderState();
        break;
      case 'log':
        if (ev.mode === mode) chat.append(ev.entry);
        break;
      case 'busy':
        if (state) state = { ...state, busy: ev.busy };
        renderState();
        office.onEvent(ev);
        break;
      case 'pipeline':
        panels.renderPipeline(ev.pipeline);
        break;
      case 'memory':
        panels.setMemory(ev.text);
        break;
      case 'tool':
        chat.activity(ev);
        office.onEvent(ev);
        break;
      default:
        office.onEvent(ev);
    }
  };
}

connect();
window.dunderlala = { office }; // handy for poking the scene from devtools
