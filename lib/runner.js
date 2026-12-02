'use strict';
// Runs one headless Claude CLI turn at a time and streams parsed events.
const { spawn, spawnSync } = require('child_process');
const readline = require('readline');
const cfg = require('./config');
const { toEvents } = require('./events');
const { runByok, speakerFor } = require('./byok');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** CLI arguments. Only whitelisted values reach here; the prompt goes over stdin. */
function buildArgs(settings, sessionId, mode = 'studio') {
  const model = cfg.MODELS.includes(settings.model) ? settings.model : cfg.DEFAULT_SETTINGS.model;
  const access = cfg.ACCESS[settings.generalAccess] || cfg.ACCESS.edit;
  const studioMode = cfg.PERMISSION_MODES.includes(settings.permissionMode)
    ? settings.permissionMode
    : cfg.DEFAULT_SETTINGS.permissionMode;
  const general = mode === 'general';
  const permissionMode = general ? access.permissionMode : studioMode;
  const tools = general ? access.tools : cfg.CORE_TOOLS;
  const allowed = general ? access.allowed : cfg.STUDIO_ALLOWED;
  const readOnly = general && settings.generalAccess === 'read';

  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--model', model, '--permission-mode', permissionMode];
  if (settings.lean) args.push('--strict-mcp-config', '--setting-sources', 'project,local');
  // Read-only must hold even with lean mode off, so the tool list is always passed for it.
  if (settings.lean || readOnly) args.push('--tools', ...tools);
  if (sessionId) {
    if (!UUID_RE.test(sessionId)) throw new Error('Invalid session id');
    args.push('--resume', sessionId);
  }
  args.push('--allowedTools', ...allowed);
  return args;
}

function hasCommand(cmd) {
  const probe = process.platform === 'win32' ? 'where' : 'which';
  return spawnSync(probe, [cmd], { stdio: 'ignore', windowsHide: true }).status === 0;
}

/** Gemini CLI arguments (uses user's signed-in Gemini subscription). Prompt goes over stdin. */
function buildGeminiArgs(settings, sessionId) {
  const model = cfg.PROVIDER_MODELS.gemini.includes(settings.geminiModel)
    ? settings.geminiModel
    : cfg.DEFAULT_SETTINGS.geminiModel;
  const args = ['--output-format', 'stream-json'];
  if (settings.generalAccess === 'full') args.push('--approval-mode', 'yolo');
  else if (settings.generalAccess === 'edit') args.push('--approval-mode', 'auto_edit');
  if (model && model !== 'auto') args.push('-m', model);
  if (sessionId) args.push('--resume', sessionId);
  return args;
}

/** Codex CLI arguments (uses user's signed-in ChatGPT subscription). Prompt goes over stdin. */
function buildCodexArgs(settings, sessionId, cwd) {
  const model = cfg.PROVIDER_MODELS.codex.includes(settings.codexModel)
    ? settings.codexModel
    : cfg.DEFAULT_SETTINGS.codexModel;
  const access = settings.generalAccess || 'edit';
  const sandbox = access === 'read' ? 'read-only' : access === 'full' ? 'danger-full-access' : 'workspace-write';
  const approvalArgs = access === 'full'
    ? ['--dangerously-bypass-approvals-and-sandbox']
    : access === 'edit'
      ? ['--full-auto']
      : [];
  const modelArgs = model && model !== 'auto' ? ['-m', model] : [];
  if (sessionId) {
    return ['exec', 'resume', sessionId, '--json', '--skip-git-repo-check', ...approvalArgs, ...modelArgs, '-'];
  }
  return ['exec', '--json', '--skip-git-repo-check', '-C', cwd, ...approvalArgs, ...modelArgs, '-s', sandbox, '-'];
}

function parseGeminiEvent(msg, who, state) {
  const out = [];
  if (msg.type === 'init' && (msg.sessionId || msg.session_id)) {
    out.push({ kind: 'session', id: msg.sessionId || msg.session_id });
  } else if (msg.type === 'message' && msg.role === 'assistant') {
    const chunk = typeof msg.content === 'string' ? msg.content : (msg.text || '');
    if (chunk) state.buf += chunk;
  } else if (msg.type === 'tool_use') {
    const name = msg.name || msg.tool_name || 'Tool';
    out.push({ kind: 'tool', who, summary: name });
  } else if (msg.type === 'result') {
    if (state.buf.trim()) out.push({ kind: 'text', who, text: state.buf.trim() });
    const stats = msg.stats || msg.usage || {};
    const inputTokens = stats.input_tokens || stats.promptTokenCount || 0;
    const outputTokens = stats.output_tokens || stats.candidatesTokenCount || 0;
    const cacheReadTokens = stats.cached || stats.cachedContentTokenCount || 0;
    if (inputTokens) out.push({ kind: 'context', tokens: inputTokens });
    out.push({ kind: 'result', isError: !!msg.is_error, text: state.buf.trim(), costUsd: 0, inputTokens, outputTokens, cacheReadTokens });
  }
  return out;
}

function parseCodexEvent(msg, who) {
  const out = [];
  if (msg.type === 'thread.started' && msg.thread_id) {
    out.push({ kind: 'session', id: msg.thread_id });
  } else if (msg.type === 'item.completed' && msg.item) {
    const it = msg.item;
    if (it.type === 'agent_message' && it.text) {
      out.push({ kind: 'text', who, text: it.text });
    } else if (it.type === 'command_execution' && it.command) {
      out.push({ kind: 'tool', who, summary: `Bash: ${String(it.command).slice(0, 60)}` });
    } else if (it.type === 'file_change') {
      out.push({ kind: 'tool', who, summary: 'Edit files' });
    } else if (it.type === 'mcp_tool_call' && it.tool) {
      out.push({ kind: 'tool', who, summary: it.tool });
    }
  } else if (msg.type === 'turn.completed') {
    const u = msg.usage || {};
    const inputTokens = u.input_tokens || 0;
    const outputTokens = u.output_tokens || 0;
    const cacheReadTokens = u.cached_input_tokens || 0;
    if (inputTokens) out.push({ kind: 'context', tokens: inputTokens });
    out.push({ kind: 'result', isError: false, text: '', costUsd: 0, inputTokens, outputTokens, cacheReadTokens });
  }
  return out;
}

function createRunner() {
  let child = null;
  let aborter = null;

  /**
   * @param {string} prompt
   * @param {{settings: object, sessionId: string|null, mode: string, cwd: string, onEvent: Function, provider?: string, apiKey?: string, baseUrl?: string, model?: string, system?: string, history?: Array}} opts
   * @returns {Promise<{result: object|null, sessionId: string|null, stderr: string, code: number}>}
   */
  function run(prompt, { settings, sessionId, mode, cwd, onEvent, provider = 'claude', apiKey, baseUrl, model, system, history, who: explicitWho }) {
    if (child || aborter) return Promise.reject(new Error('Still working on the last request.'));

    if (provider === 'byok') {
      const ctrl = new AbortController();
      aborter = ctrl;
      return runByok({
        apiKey,
        baseUrl,
        model,
        system,
        history,
        prompt,
        cwd,
        sessionId,
        signal: ctrl.signal,
        onEvent,
      }).catch((err) => {
        if (err.name === 'AbortError') return { result: null, sessionId, stderr: '', code: null };
        throw err;
      }).finally(() => {
        aborter = null;
      });
    }

    return new Promise((resolve, reject) => {
      let bin = cfg.CLAUDE_BIN;
      let args;
      try {
        if (provider === 'gemini') {
          const gArgs = buildGeminiArgs(settings, sessionId);
          if (hasCommand(cfg.GEMINI_BIN)) {
            bin = cfg.GEMINI_BIN;
            args = gArgs;
          } else {
            bin = 'npx';
            args = ['-y', '@google/gemini-cli', ...gArgs];
          }
        } else if (provider === 'codex') {
          bin = cfg.CODEX_BIN;
          args = buildCodexArgs(settings, sessionId, cwd);
        } else {
          args = buildArgs(settings, sessionId, mode);
        }
      } catch (err) {
        reject(err);
        return;
      }

      const useShell = provider !== 'claude' && process.platform === 'win32';
      const proc = spawn(bin, args, { cwd, windowsHide: true, env: process.env, shell: useShell });
      child = proc;

      const delegations = new Map();
      const who = explicitWho || speakerFor(prompt);
      const geminiState = { buf: '' };
      let result = null;
      let newSessionId = sessionId || null;
      let stderr = '';

      readline.createInterface({ input: proc.stdout }).on('line', (line) => {
        if (!line.trim()) return;
        let msg;
        try {
          msg = JSON.parse(line);
        } catch {
          return; // non-JSON noise from hooks; ignore
        }
        const evs = provider === 'gemini'
          ? parseGeminiEvent(msg, who, geminiState)
          : provider === 'codex'
            ? parseCodexEvent(msg, who)
            : toEvents(msg, delegations, mode, who);
        for (const ev of evs) {
          if (ev.kind === 'session' && ev.id) newSessionId = ev.id;
          if (ev.kind === 'result') result = ev;
          onEvent(ev);
        }
      });

      proc.stderr.on('data', (d) => {
        stderr = (stderr + d.toString()).slice(-4000);
      });

      proc.on('error', (err) => {
        child = null;
        const label = provider === 'gemini' ? 'Gemini CLI' : provider === 'codex' ? 'Codex CLI' : 'Claude';
        reject(new Error(
          err.code === 'ENOENT'
            ? `Could not start ${label} in "${cwd}". Check that "${bin}" is installed and on your PATH.`
            : `Could not start ${label}: ${err.message}`,
        ));
      });

      proc.on('close', (code) => {
        child = null;
        if (provider === 'gemini' && !result && geminiState.buf.trim()) {
          onEvent({ kind: 'text', who, text: geminiState.buf.trim() });
        }
        // Any delegation still open when the process ends is finished from the UI's view.
        for (const [toolUseId, agent] of delegations) onEvent({ kind: 'agentDone', agent, toolUseId, isError: true });
        resolve({ result, sessionId: newSessionId, stderr, code });
      });

      proc.stdin.on('error', () => {}); // process may exit before reading stdin
      proc.stdin.end(prompt);
    });
  }

  return {
    run,
    isBusy: () => child !== null || aborter !== null,
    stop() {
      if (aborter) {
        aborter.abort();
        return true;
      }
      if (!child) return false;
      child.kill();
      return true;
    },
  };
}

module.exports = { createRunner, buildArgs, buildGeminiArgs, buildCodexArgs, parseGeminiEvent, parseCodexEvent, UUID_RE };
