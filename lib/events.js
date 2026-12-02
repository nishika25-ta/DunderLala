'use strict';
// Turns Claude CLI stream-json messages into small UI events.
// Pure functions: no I/O, so they are easy to test.

const STUDIO_AGENTS = ['dwight', 'jim', 'oscar', 'pam', 'kelly', 'darryl', 'angela'];
// General mode has no named team: built-in helpers get an office face.
const GENERAL_HELPERS = { explore: 'creed', plan: 'oscar' };

/**
 * Which office character plays a subagent.
 * Studio: "dwight-researcher" -> "dwight". General: Explore -> Creed, Plan -> Oscar.
 * Anything else is Ryan the temp.
 */
function agentKeyFor(subagentType, mode = 'studio') {
  const first = String(subagentType || '').toLowerCase().split(/[-_\s]/)[0];
  if (mode === 'general') return GENERAL_HELPERS[first] || 'ryan';
  return STUDIO_AGENTS.includes(first) ? first : 'ryan';
}

function shorten(text, max = 140) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** One-line human summary of a tool call, without dumping its input. */
function toolSummary(name, input = {}) {
  const file = input.file_path || input.path || input.notebook_path;
  if (file) return `${name} ${String(file).split(/[\\/]/).slice(-2).join('/')}`;
  if (input.query) return `${name}: ${shorten(input.query, 60)}`;
  if (input.url) return `${name}: ${shorten(input.url, 60)}`;
  if (input.pattern) return `${name}: ${shorten(input.pattern, 60)}`;
  if (input.command) return `${name}: ${shorten(input.command, 60)}`;
  if (input.skill) return `${name}: ${input.skill}`;
  return name;
}

function contextFromUsage(u = {}) {
  return (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
}

/**
 * @param {object} msg  one parsed stream-json line
 * @param {Map} delegations  tool_use_id -> agent key (mutated: tracks open delegations)
 * @param {string} mode  'studio' | 'general'
 * @returns {object[]} UI events
 */
function toEvents(msg, delegations, mode = 'studio', mainSpeaker = 'michael') {
  if (!msg || typeof msg !== 'object') return [];
  const who = msg.parent_tool_use_id ? delegations.get(msg.parent_tool_use_id) || 'ryan' : mainSpeaker;

  switch (msg.type) {
    case 'system':
      return msg.subtype === 'init'
        ? [{ kind: 'session', id: msg.session_id, model: msg.model, agents: msg.agents || [] }]
        : [];

    case 'rate_limit_event': {
      const w = (msg.rate_limit_info && msg.rate_limit_info.unifiedWindows) || {};
      const pick = (k) => (w[k] ? { used: w[k].utilization, resetsAt: w[k].resetsAt } : null);
      return [{ kind: 'limits', fiveHour: pick('five_hour'), sevenDay: pick('seven_day') }];
    }

    case 'assistant': {
      const out = [];
      const content = (msg.message && msg.message.content) || [];
      for (const block of content) {
        if (block.type === 'text' && block.text.trim()) {
          out.push({ kind: 'text', who, text: block.text });
        } else if (block.type === 'tool_use') {
          const isDelegation = (block.name === 'Agent' || block.name === 'Task') && block.input;
          if (isDelegation) {
            const agent = agentKeyFor(block.input.subagent_type, mode);
            delegations.set(block.id, agent);
            out.push({
              kind: 'delegate',
              agent,
              from: who,
              task: shorten(block.input.description || block.input.prompt, 90),
              toolUseId: block.id,
            });
          } else {
            out.push({ kind: 'tool', who, name: block.name, summary: toolSummary(block.name, block.input) });
          }
        }
      }
      if (!msg.parent_tool_use_id && msg.message && msg.message.usage) {
        out.push({ kind: 'context', tokens: contextFromUsage(msg.message.usage) });
      }
      return out;
    }

    case 'user': {
      const content = (msg.message && msg.message.content) || [];
      const out = [];
      for (const block of Array.isArray(content) ? content : []) {
        if (block.type === 'tool_result' && delegations.has(block.tool_use_id)) {
          out.push({ kind: 'agentDone', agent: delegations.get(block.tool_use_id), toolUseId: block.tool_use_id, isError: !!block.is_error });
          delegations.delete(block.tool_use_id);
        }
      }
      return out;
    }

    case 'result': {
      const u = msg.usage || {};
      return [{
        kind: 'result',
        isError: !!msg.is_error,
        text: typeof msg.result === 'string' ? msg.result : '',
        costUsd: msg.total_cost_usd || 0,
        durationMs: msg.duration_ms || 0,
        numTurns: msg.num_turns || 0,
        inputTokens: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0),
        cacheReadTokens: u.cache_read_input_tokens || 0,
        outputTokens: u.output_tokens || 0,
        sessionId: msg.session_id,
      }];
    }

    default:
      return [];
  }
}

/** Finds "CEO GATE <n>: question" in Michael's reply. */
function findGate(text) {
  const m = /CEO GATE\s*([123])\s*[:\-–]\s*(.+)/i.exec(String(text || ''));
  return m ? { gate: Number(m[1]), question: shorten(m[2], 200) } : null;
}

/** Pulls the memory body out of a compaction reply. */
function extractMemory(text) {
  const m = /<memory>([\s\S]*?)<\/memory>/i.exec(String(text || ''));
  return m ? m[1].trim() : null;
}

module.exports = { toEvents, agentKeyFor, toolSummary, findGate, extractMemory, shorten };
