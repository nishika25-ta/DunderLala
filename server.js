'use strict';
// The Dunderlala: local web dashboard that drives the Claude Code CLI.
// Two modes, each with its own session, chat log and memory:
//   studio  = the studio team (Michael and the team, in the studio folder)
//   general = a general assistant in any folder, like the CLI
// No dependencies. Binds to 127.0.0.1 only.
const http = require('http');
const fs = require('fs');
const path = require('path');
const cfg = require('./lib/config');
const { createStore } = require('./lib/store');
const { createRunner } = require('./lib/runner');
const { extractMemory, shorten } = require('./lib/events');
const files = require('./lib/files');
const prompts = require('./lib/prompts');
const { buildHistory, speakerFor } = require('./lib/byok');

const store = createStore();
const runner = createRunner();
const clients = new Set();
let runningMode = null; // mode of the turn in flight

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

const cwdFor = () => store.get().settings.generalDir;

// ---------- broadcasting ----------

function broadcast(ev) {
  const data = `data: ${JSON.stringify(ev)}\n\n`;
  for (const res of clients) res.write(data);
}

function logTo(mode, entry) {
  const full = { ...entry, at: Date.now() };
  store.appendLog(mode, full);
  broadcast({ kind: 'log', mode, entry: full });
}

function publicState() {
  const s = store.get();
  const mode = s.settings.mode;
  return {
    settings: s.settings,
    session: s.sessions[mode],
    totals: s.totals,
    limits: s.limits,
    keys: store.keyHints(),
    busy: runner.isBusy(),
    cwd: cwdFor(mode),
  };
}

function snapshot() {
  const mode = store.mode();
  return {
    kind: 'snapshot',
    state: publicState(),
    log: store.getLog(mode),
    memory: store.readMemory(mode),
  };
}

const pushState = () => broadcast({ kind: 'state', state: publicState() });

// ---------- running Claude ----------

function handleEvent(mode, ev) {
  switch (ev.kind) {
    case 'session':
      if (ev.id && ev.id !== store.session(mode).id) {
        store.setSession(mode, { id: ev.id, startedAt: Date.now() });
        pushState();
      }
      return;
    case 'context':
      store.setSession(mode, { contextTokens: ev.tokens }); // shown when the turn ends
      return;
    case 'limits':
      store.update({ limits: { fiveHour: ev.fiveHour, sevenDay: ev.sevenDay, at: Date.now() } });
      pushState();
      return;
    case 'text':
      if (/<memory>/i.test(ev.text)) return; // compaction output goes to the Memory tab
      logTo(mode, {
        type: 'say',
        who: ev.who,
        text: ev.text,
        gate: null,
      });
      break;
    case 'delegate':
      logTo(mode, { type: 'delegate', who: ev.from, agent: ev.agent, text: ev.task });
      break;
    case 'agentDone':
      logTo(mode, { type: 'done', who: ev.agent, isError: ev.isError });
      break;
    default:
      break;
  }
  broadcast({ ...ev, mode }); // drives the office animation
}

/**
 * Sends one prompt in a mode. A new session gets that mode's memory first.
 * @param {string} mode
 * @param {string} prompt
 * @param {{silent?: boolean}} opts silent: do not echo the prompt into the chat log
 */
async function askClaude(mode, prompt, { silent = false, raw = false } = {}) {
  const { settings } = store.get();
  const session = store.session(mode);
  const cwd = cwdFor(mode);
  const provider = cfg.PROVIDERS.includes(settings.provider) ? settings.provider : 'claude';
  const isByok = provider === 'byok';
  const who = speakerFor(prompt);
  const memory = store.readMemory(mode);
  const history = isByok ? buildHistory(store.getLog(mode)) : [];
  const fullPrompt = isByok || raw
    ? prompt
    : prompts.turnPrompt(prompt, who, { isNewSession: !session.id, mode, memory });

  if (!silent) logTo(mode, { type: 'say', who: 'ceo', text: prompt });
  if (!fs.existsSync(cwd)) {
    logTo(mode, { type: 'error', who: 'system', text: `The working folder does not exist: ${cwd}. Change it in Settings.` });
    return null;
  }
  runningMode = mode;
  broadcast({ kind: 'busy', busy: true, mode });

  try {
    const out = await runner.run(fullPrompt, {
      settings,
      sessionId: session.id,
      mode,
      cwd,
      provider,
      who,
      apiKey: isByok ? store.getKey() : '',
      baseUrl: isByok ? settings.byokBaseUrl : '',
      model: isByok ? settings.byokModel : '',
      system: isByok ? prompts.sessionPreamble(mode, memory, who) : '',
      history,
      onEvent: (ev) => handleEvent(mode, ev),
    });
    if (out.result) {
      const r = out.result;
      store.addUsage({ costUsd: r.costUsd, inputTokens: r.inputTokens, outputTokens: r.outputTokens, cacheReadTokens: r.cacheReadTokens });
      store.setSession(mode, { turns: store.session(mode).turns + 1 });
      if (r.isError) logTo(mode, { type: 'error', who: 'system', text: shorten(r.text || 'Claude reported an error.', 400) });
    } else if (out.code !== 0) {
      const label = provider === 'gemini' ? 'Gemini CLI' : provider === 'codex' ? 'Codex CLI' : provider === 'byok' ? 'BYOK' : 'Claude';
      const reason = out.code === null ? 'Stopped.' : `${label} exited (code ${out.code}). ${shorten(out.stderr, 300)}`;
      logTo(mode, { type: 'error', who: 'system', text: reason });
    }
    return out.result;
  } catch (err) {
    logTo(mode, { type: 'error', who: 'system', text: err.message });
    return null;
  } finally {
    runningMode = null;
    broadcast({ kind: 'busy', busy: false, mode });
    pushState();
  }
}

// ---------- commands ----------

async function cmdInit(mode) {
  store.clearSession(mode);
  logTo(mode, { type: 'system', who: 'system', text: 'New session started with memory loaded.' });
  pushState();
  return askClaude(mode, prompts.initPrompt(mode), { silent: true });
}

function cmdClear(mode) {
  store.clearSession(mode);
  logTo(mode, { type: 'system', who: 'system', text: 'Session cleared. Memory kept; your next message starts fresh.' });
  pushState();
}

async function cmdCompact(mode) {
  if (!store.session(mode).id) {
    logTo(mode, { type: 'system', who: 'system', text: 'Nothing to compact yet: no active session.' });
    return;
  }
  logTo(mode, { type: 'system', who: 'system', text: 'Compacting: writing this session into memory…' });
  const result = await askClaude(mode, prompts.compactPrompt(), { silent: true, raw: true });
  const memory = result && extractMemory(result.text);
  if (!memory) {
    logTo(mode, { type: 'error', who: 'system', text: 'Compact failed: no memory block came back. Session kept.' });
    return;
  }
  store.writeMemory(mode, `${memory}\n`);
  store.clearSession(mode);
  if (store.mode() === mode) broadcast({ kind: 'memory', text: store.readMemory(mode) });
  logTo(mode, { type: 'system', who: 'system', text: 'Compacted. Memory saved and session cleared, so the next message starts lean.' });
  pushState();
}

// ---------- HTTP ----------

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > cfg.MAX_BODY_BYTES) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

/** Blocks other websites (CSRF / DNS rebinding) from driving Claude through this server. */
function isTrustedRequest(req) {
  const allowedHosts = [`127.0.0.1:${cfg.PORT}`, `localhost:${cfg.PORT}`];
  if (!allowedHosts.includes(req.headers.host)) return false;
  if (req.method === 'GET') return true;
  const origin = req.headers.origin;
  if (origin && !allowedHosts.map((h) => `http://${h}`).includes(origin)) return false;
  return req.headers['x-dunderlala'] === '1';
}

function serveStatic(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const file = path.resolve(cfg.PUBLIC_DIR, rel);
  if (!file.startsWith(cfg.PUBLIC_DIR + path.sep)) return sendJson(res, 403, { error: 'Forbidden' });
  fs.readFile(file, (err, buf) => {
    if (err) return sendJson(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

function openEventStream(req, res) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
  res.write(`data: ${JSON.stringify(snapshot())}\n\n`);
  clients.add(res);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => {
    clearInterval(ping);
    clients.delete(res);
  });
}

function validSettingsPatch(body) {
  const patch = {};
  if (cfg.PROVIDERS.includes(body.provider)) patch.provider = body.provider;
  if (cfg.PROVIDER_MODELS.claude.includes(body.model)) patch.model = body.model;
  if (cfg.PROVIDER_MODELS.gemini.includes(body.geminiModel)) patch.geminiModel = body.geminiModel;
  if (cfg.PROVIDER_MODELS.codex.includes(body.codexModel)) patch.codexModel = body.codexModel;
  if (typeof body.byokPreset === 'string' && cfg.BYOK_PRESETS[body.byokPreset]) patch.byokPreset = body.byokPreset;
  if (typeof body.byokBaseUrl === 'string' && body.byokBaseUrl.trim()) {
    const u = new URL(body.byokBaseUrl.trim());
    if (!['http:', 'https:'].includes(u.protocol)) throw new Error('BYOK Base URL must be http or https');
    patch.byokBaseUrl = body.byokBaseUrl.trim();
  }
  if (typeof body.byokModel === 'string' && /^[a-zA-Z0-9._:/-]{1,80}$/.test(body.byokModel.trim())) {
    patch.byokModel = body.byokModel.trim();
  }
  if (typeof body.lean === 'boolean') patch.lean = body.lean;
  if (cfg.PERMISSION_MODES.includes(body.permissionMode)) patch.permissionMode = body.permissionMode;
  if (cfg.ACCESS_LEVELS.includes(body.generalAccess)) patch.generalAccess = body.generalAccess;
  const n = Number(body.compactAtTokens);
  if (Number.isFinite(n) && n >= 20000 && n <= 900000) patch.compactAtTokens = Math.round(n);
  if (typeof body.generalDir === 'string' && body.generalDir.trim()) {
    const dir = path.resolve(body.generalDir.trim());
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Error(`Not a folder: ${dir}`);
    patch.generalDir = dir;
  }
  return patch;
}

const busyReply = () => [409, { error: 'Still working. Wait or press Stop.' }];

const postRoutes = {
  '/api/send': async (body) => {
    const text = String(body.text || '').trim().slice(0, cfg.MAX_MESSAGE_CHARS);
    if (!text) return [400, { error: 'Empty message' }];
    if (runner.isBusy()) return busyReply();
    askClaude(store.mode(), text);
    return [202, { ok: true }];
  },
  '/api/stop': async () => [200, { stopped: runner.stop() }],
  '/api/init': async () => {
    if (runner.isBusy()) return busyReply();
    cmdInit(store.mode());
    return [202, { ok: true }];
  },
  '/api/clear': async () => {
    if (runner.isBusy()) return busyReply();
    cmdClear(store.mode());
    return [200, { ok: true }];
  },
  '/api/compact': async () => {
    if (runner.isBusy()) return busyReply();
    cmdCompact(store.mode());
    return [202, { ok: true }];
  },
  '/api/memory': async (body) => {
    if (typeof body.text !== 'string') return [400, { error: 'text required' }];
    store.writeMemory(store.mode(), body.text);
    broadcast({ kind: 'memory', text: store.readMemory(store.mode()) });
    return [200, { ok: true }];
  },
  '/api/settings': async (body) => {
    const prev = store.get().settings;
    const patch = validSettingsPatch(body);
    const dirChanged = patch.generalDir && patch.generalDir !== prev.generalDir;
    const providerChanged = patch.provider && patch.provider !== prev.provider;
    if ((dirChanged || providerChanged) && runner.isBusy()) return busyReply();
    const keyPatch = {};
    if (typeof body.byokKey === 'string' && body.byokKey.trim()) keyPatch.byokKey = body.byokKey.trim();
    if (body.clearByokKey) keyPatch.byokKey = '';
    if (Object.keys(keyPatch).length) store.setKeys(keyPatch);
    store.setSettings(patch);
    if (dirChanged || providerChanged) store.clearSession(store.mode());
    pushState();
    return [200, { settings: store.get().settings }];
  },
  '/api/mode': async (body) => {
    if (!cfg.MODES.includes(body.mode)) return [400, { error: 'Unknown mode' }];
    if (runner.isBusy()) return busyReply();
    store.setSettings({ mode: body.mode });
    broadcast(snapshot());
    return [200, { ok: true }];
  },
};

const getRoutes = {
  '/api/files': (q) => [200, files.listDir(cwdFor(store.mode()), q.get('dir') || '.')],
  '/api/file': (q) => [200, files.readText(cwdFor(store.mode()), q.get('path'))],
};

const server = http.createServer(async (req, res) => {
  if (!isTrustedRequest(req)) return sendJson(res, 403, { error: 'Forbidden' });
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET') {
      if (url.pathname === '/events') return openEventStream(req, res);
      if (url.pathname === '/api/raw') return files.sendMedia(cwdFor(store.mode()), url.searchParams.get('path'), req, res);
      const route = getRoutes[url.pathname];
      if (route) return sendJson(res, ...route(url.searchParams));
      return serveStatic(req, res);
    }
    if (req.method === 'POST' && postRoutes[url.pathname]) {
      const [status, payload] = await postRoutes[url.pathname](await readBody(req));
      return sendJson(res, status, payload);
    }
    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('[dunderlala]', err.message);
    return sendJson(res, err.code === 'ENOENT' ? 404 : 400, { error: err.code === 'ENOENT' ? 'Not found' : err.message });
  }
});

server.listen(cfg.PORT, cfg.HOST, () => {
  console.log(`\n  The Dunderlala is open:  http://localhost:${cfg.PORT}`);
  console.log(`  Workspace folder:        ${store.get().settings.generalDir}\n`);
});

module.exports = { runningMode: () => runningMode };
