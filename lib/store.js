'use strict';
// Persistent state. Each mode (studio, general) has its own session, chat log and memory.
const fs = require('fs');
const path = require('path');
const cfg = require('./config');

const STATE_FILE = path.join(cfg.DATA_DIR, 'state.json');
const SECRETS_FILE = path.join(cfg.DATA_DIR, 'secrets.json');
const logFile = (mode) => path.join(cfg.DATA_DIR, mode === 'studio' ? 'log.json' : `log-${mode}.json`);
const memoryFile = (mode) => path.join(cfg.DATA_DIR, mode === 'studio' ? 'memory.md' : `memory-${mode}.md`);

const DEFAULT_MEMORY = {
  general: `# General memory
- Nothing saved yet. Compact a session to keep what matters here.
`,
};

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn(`[store] could not read ${path.basename(file)}: ${err.message}`);
    return fallback;
  }
}

function writeJson(file, value) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

const freshSession = () => ({ id: null, turns: 0, contextTokens: 0, startedAt: null });

function createStore() {
  fs.mkdirSync(cfg.DATA_DIR, { recursive: true });

  const saved = readJson(STATE_FILE, {});
  const savedSessions = saved.sessions || (saved.session ? { studio: saved.session } : {}); // v1 had one session
  let state = {
    settings: { ...cfg.DEFAULT_SETTINGS, ...(saved.settings || {}) },
    sessions: Object.fromEntries(cfg.MODES.map((m) => [m, { ...freshSession(), ...(savedSessions[m] || {}) }])),
    totals: { costUsd: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, turns: 0, ...(saved.totals || {}) },
    limits: saved.limits || null,
  };
  if (!cfg.MODES.includes(state.settings.mode)) state.settings.mode = cfg.MODES[0];
  let logs = Object.fromEntries(cfg.MODES.map((m) => [m, readJson(logFile(m), [])]));
  let secrets = readJson(SECRETS_FILE, {});

  const persist = () => writeJson(STATE_FILE, state);
  const mask = (k) => (k && k.length > 4 ? `••••${k.slice(-4)}` : k ? '••••' : null);

  return {
    get: () => state,
    mode: () => state.settings.mode,
    update(patch) {
      state = { ...state, ...patch };
      persist();
    },
    session: (mode) => state.sessions[mode],
    setSession(mode, patch) {
      state = { ...state, sessions: { ...state.sessions, [mode]: { ...state.sessions[mode], ...patch } } };
      persist();
    },
    clearSession(mode) {
      state = { ...state, sessions: { ...state.sessions, [mode]: freshSession() } };
      persist();
    },
    setSettings(patch) {
      state = { ...state, settings: { ...state.settings, ...patch } };
      persist();
      return state.settings;
    },
    addUsage(u) {
      const t = state.totals;
      state = {
        ...state,
        totals: {
          costUsd: t.costUsd + (u.costUsd || 0),
          inputTokens: t.inputTokens + (u.inputTokens || 0),
          outputTokens: t.outputTokens + (u.outputTokens || 0),
          cacheReadTokens: t.cacheReadTokens + (u.cacheReadTokens || 0),
          turns: t.turns + 1,
        },
      };
      persist();
    },

    getLog: (mode) => logs[mode],
    appendLog(mode, entry) {
      logs = { ...logs, [mode]: [...logs[mode], entry].slice(-cfg.LOG_LIMIT) };
      writeJson(logFile(mode), logs[mode]);
    },

    readMemory(mode) {
      try {
        return fs.readFileSync(memoryFile(mode), 'utf8');
      } catch {
        fs.writeFileSync(memoryFile(mode), DEFAULT_MEMORY[mode]);
        return DEFAULT_MEMORY[mode];
      }
    },
    writeMemory(mode, text) {
      fs.writeFileSync(memoryFile(mode), String(text).slice(0, 20000));
    },
    getKey() {
      return secrets.byokKey || process.env.DEEPSEEK_API_KEY || process.env.BYOK_API_KEY || '';
    },
    setKeys(patch) {
      secrets = { ...secrets, ...patch };
      writeJson(SECRETS_FILE, secrets);
    },
    keyHints() {
      return {
        byok: mask(this.getKey()),
      };
    },
  };
}

module.exports = { createStore };
