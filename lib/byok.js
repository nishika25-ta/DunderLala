'use strict';
// Zero-dependency BYOK runner for DeepSeek and any OpenAI-compatible API, tuned for low token usage.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cfg = require('./config');

const CAST_KEYS = [
  'michael', 'dwight', 'jim', 'pam', 'oscar', 'angela', 'kelly', 'darryl',
  'ryan', 'kevin', 'stanley', 'phyllis', 'andy', 'meredith', 'creed', 'toby', 'erin',
];

function speakerFor(prompt) {
  const s = String(prompt || '');
  const atStart = /^\s*@([a-z]+)/i.exec(s);
  if (atStart) {
    const k = atStart[1].toLowerCase();
    return CAST_KEYS.includes(k) ? k : 'michael';
  }
  const atAny = /(?:^|\s)@([a-z]+)\b/i.exec(s);
  if (atAny) {
    const k = atAny[1].toLowerCase();
    if (CAST_KEYS.includes(k)) return k;
  }
  const direct = /^\s*(?:hey\s+|hi\s+|yo\s+)?([a-z]+)\s*[,:!]/i.exec(s);
  if (direct) {
    const k = direct[1].toLowerCase();
    if (CAST_KEYS.includes(k)) return k;
  }
  return 'michael';
}

function compactDirHint(cwd) {
  try {
    const names = fs.readdirSync(cwd, { withFileTypes: true })
      .filter((d) => !d.name.startsWith('.'))
      .slice(0, 25)
      .map((d) => (d.isDirectory() ? `${d.name}/` : d.name));
    return `Workspace (${path.basename(cwd)}): ${names.join(', ') || '(empty)'}`;
  } catch {
    return `Workspace: ${cwd}`;
  }
}

/** Keeps only the last N chat turns, trimmed so old turns do not eat tokens. */
function buildHistory(log) {
  const recent = (log || [])
    .filter((e) => e.type === 'say' && e.text)
    .slice(-cfg.BYOK_MAX_HISTORY);
  return recent.map((e) => ({
    role: e.who === 'ceo' ? 'user' : 'assistant',
    text: String(e.text).slice(0, 1200),
  }));
}

function normalizeEndpoint(baseUrl) {
  const clean = String(baseUrl || cfg.DEFAULT_SETTINGS.byokBaseUrl).trim().replace(/\/+$/, '');
  if (!clean) throw new Error('BYOK Base URL is empty. Set it in Settings.');
  const u = new URL(clean);
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('BYOK Base URL must be http or https.');
  return clean.endsWith('/chat/completions') ? clean : `${clean}/chat/completions`;
}

async function runByok({ apiKey, baseUrl, model, system, history, prompt, cwd, sessionId, signal, onEvent }) {
  const endpoint = normalizeEndpoint(baseUrl);
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(endpoint);
  if (!apiKey && !isLocal) {
    throw new Error('No BYOK API key set. Add your DeepSeek / provider API key in Settings.');
  }
  const sid = sessionId || crypto.randomUUID();
  onEvent({ kind: 'session', id: sid });

  const safeModel = String(model || cfg.DEFAULT_SETTINGS.byokModel).trim() || cfg.DEFAULT_SETTINGS.byokModel;
  const messages = [
    { role: 'system', content: `${system}\n${compactDirHint(cwd)}` },
    ...history.map((m) => ({ role: m.role, content: m.text })),
    { role: 'user', content: prompt },
  ];

  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    signal,
    headers,
    body: JSON.stringify({
      model: safeModel,
      messages,
      max_tokens: cfg.BYOK_MAX_OUTPUT_TOKENS,
      temperature: 0.7,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || `BYOK HTTP ${res.status}`);

  const text = data.choices?.[0]?.message?.content?.trim() || '(No response)';
  const u = data.usage || {};
  const inputTokens = u.prompt_tokens || 0;
  const outputTokens = u.completion_tokens || 0;
  const cacheReadTokens = u.prompt_tokens_details?.cached_tokens || u.prompt_cache_hit_tokens || 0;

  const who = speakerFor(prompt);
  onEvent({ kind: 'text', who, text });
  if (inputTokens) onEvent({ kind: 'context', tokens: inputTokens });
  const result = { kind: 'result', isError: false, text, costUsd: 0, inputTokens, outputTokens, cacheReadTokens };
  onEvent(result);
  return { result, sessionId: sid, stderr: '', code: 0 };
}

module.exports = { runByok, buildHistory, speakerFor, normalizeEndpoint };
