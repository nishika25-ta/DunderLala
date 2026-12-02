'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { toEvents, agentKeyFor, findGate, extractMemory, toolSummary } = require('../lib/events');
const { buildArgs } = require('../lib/runner');

test('maps subagent types to Office characters, unknown ones to Ryan', () => {
  assert.strictEqual(agentKeyFor('dwight-researcher'), 'dwight');
  assert.strictEqual(agentKeyFor('angela-qa-reviewer'), 'angela');
  assert.strictEqual(agentKeyFor('general-purpose'), 'ryan');
  assert.strictEqual(agentKeyFor(undefined), 'ryan');
});

test('general mode gives built-in helpers an office face', () => {
  assert.strictEqual(agentKeyFor('Explore', 'general'), 'creed');
  assert.strictEqual(agentKeyFor('Plan', 'general'), 'oscar');
  assert.strictEqual(agentKeyFor('general-purpose', 'general'), 'ryan');
  assert.strictEqual(agentKeyFor('dwight-researcher', 'general'), 'ryan');
});

test('delegation, sub-agent tool use and completion become UI events', () => {
  const delegations = new Map();
  const [delegate] = toEvents({
    type: 'assistant',
    parent_tool_use_id: null,
    message: { content: [{ type: 'tool_use', id: 't1', name: 'Agent', input: { subagent_type: 'jim-scriptwriter', description: 'Write script' } }] },
  }, delegations);
  assert.deepStrictEqual(delegate, { kind: 'delegate', agent: 'jim', from: 'michael', task: 'Write script', toolUseId: 't1' });

  const [tool] = toEvents({
    type: 'assistant',
    parent_tool_use_id: 't1',
    message: { content: [{ type: 'tool_use', id: 't2', name: 'Write', input: { file_path: 'C:/x/videos/01/02-script.md' } }] },
  }, delegations);
  assert.strictEqual(tool.who, 'jim');
  assert.strictEqual(tool.summary, 'Write 01/02-script.md');

  const [done] = toEvents({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1' }] } }, delegations);
  assert.deepStrictEqual(done, { kind: 'agentDone', agent: 'jim', toolUseId: 't1', isError: false });
  assert.strictEqual(delegations.size, 0);
});

test('main-thread usage reports context size; results report tokens', () => {
  const evs = toEvents({
    type: 'assistant',
    parent_tool_use_id: null,
    message: { content: [{ type: 'text', text: 'hi' }], usage: { input_tokens: 2, cache_read_input_tokens: 30000, cache_creation_input_tokens: 500 } },
  }, new Map());
  assert.deepStrictEqual(evs.map((e) => e.kind), ['text', 'context']);
  assert.strictEqual(evs[1].tokens, 30502);

  const [r] = toEvents({ type: 'result', is_error: false, result: 'ok', total_cost_usd: 0.01, usage: { input_tokens: 3, output_tokens: 9, cache_read_input_tokens: 100 } }, new Map());
  assert.strictEqual(r.outputTokens, 9);
  assert.strictEqual(r.cacheReadTokens, 100);
});

test('rate limit events expose the 5-hour and weekly windows', () => {
  const [ev] = toEvents({
    type: 'rate_limit_event',
    rate_limit_info: { unifiedWindows: { five_hour: { utilization: 0.14, resetsAt: 1 }, seven_day: { utilization: 0.38, resetsAt: 2 } } },
  }, new Map());
  assert.deepStrictEqual(ev, { kind: 'limits', fiveHour: { used: 0.14, resetsAt: 1 }, sevenDay: { used: 0.38, resetsAt: 2 } });
});

test('finds gate requests and memory blocks', () => {
  assert.deepStrictEqual(findGate('Outline ready.\nCEO GATE 1: Approve the angle?'), { gate: 1, question: 'Approve the angle?' });
  assert.strictEqual(findGate('no gate here'), null);
  assert.strictEqual(extractMemory('x <memory>\n- a\n</memory> y'), '- a');
  assert.strictEqual(extractMemory('nothing'), null);
});

test('tool summaries never dump whole inputs', () => {
  assert.strictEqual(toolSummary('WebSearch', { query: 'Glazer takeover' }), 'WebSearch: Glazer takeover');
  assert.strictEqual(toolSummary('TodoWrite', { todos: [1, 2, 3] }), 'TodoWrite');
});

test('CLI args: lean flags, whitelist fallback, and session id validation', () => {
  const args = buildArgs({ model: 'sonnet', lean: true, permissionMode: 'acceptEdits' }, null);
  assert.ok(args.includes('--strict-mcp-config'));
  assert.ok(!args.includes('--resume'));
  assert.strictEqual(args[args.indexOf('--model') + 1], 'sonnet');

  const evil = buildArgs({ model: 'sonnet; rm -rf /', lean: false, permissionMode: 'bypassPermissions' }, null);
  assert.strictEqual(evil[evil.indexOf('--model') + 1], 'sonnet');
  assert.strictEqual(evil[evil.indexOf('--permission-mode') + 1], 'acceptEdits');
  assert.ok(!evil.includes('--strict-mcp-config'));

  assert.throws(() => buildArgs({ model: 'haiku' }, '../../etc'), /Invalid session id/);
  const resumed = buildArgs({ model: 'haiku' }, '3d5ebb00-1111-2222-3333-444455556666');
  assert.strictEqual(resumed[resumed.indexOf('--resume') + 1], '3d5ebb00-1111-2222-3333-444455556666');
});

test('general mode access levels decide the tools', () => {
  const toolsOf = (args) => args.slice(args.indexOf('--tools') + 1, args.indexOf('--allowedTools'));
  const allowedOf = (args) => args.slice(args.indexOf('--allowedTools') + 1);

  const read = buildArgs({ model: 'sonnet', lean: false, generalAccess: 'read' }, null, 'general');
  assert.ok(read.includes('--tools'), 'read-only passes a tool list even when lean mode is off');
  assert.ok(!toolsOf(read).includes('Write') && !toolsOf(read).includes('Bash'));
  assert.strictEqual(read[read.indexOf('--permission-mode') + 1], 'default');

  const edit = buildArgs({ model: 'sonnet', lean: true, generalAccess: 'edit' }, null, 'general');
  assert.ok(allowedOf(edit).includes('Write'));
  assert.ok(!allowedOf(edit).includes('Bash'), 'edit level only allows listed safe commands');
  assert.ok(allowedOf(edit).includes('Bash(git status:*)'));

  const full = buildArgs({ model: 'sonnet', lean: true, generalAccess: 'full' }, null, 'general');
  assert.ok(allowedOf(full).includes('Bash'));
  assert.strictEqual(full[full.indexOf('--permission-mode') + 1], 'bypassPermissions');

  const bogus = buildArgs({ model: 'sonnet', lean: true, generalAccess: 'root' }, null, 'general');
  assert.ok(!allowedOf(bogus).includes('Bash'), 'unknown level falls back to edit');
});
