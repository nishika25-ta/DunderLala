'use strict';
const test = require('node:test');
const assert = require('node:assert');
const cfg = require('../lib/config');
const { buildHistory, speakerFor, normalizeEndpoint } = require('../lib/byok');
const { CHARACTER_VOICES, turnPrompt } = require('../lib/prompts');
const { buildGeminiArgs, buildCodexArgs, parseGeminiEvent, parseCodexEvent } = require('../lib/runner');

test('speakerFor routes @name mentions and direct name addressing to the matching Office character', () => {
  assert.strictEqual(speakerFor('@dwight check the perimeter'), 'dwight');
  assert.strictEqual(speakerFor('  @Oscar verify this'), 'oscar');
  assert.strictEqual(speakerFor('hey @andy sing a song'), 'andy');
  assert.strictEqual(speakerFor('Dwight, what is our status?'), 'dwight');
  assert.strictEqual(speakerFor('Hey Pam, how is the gallery?'), 'pam');
  assert.strictEqual(speakerFor('@unknown hello'), 'michael');
  assert.strictEqual(speakerFor('regular message'), 'michael');
});

test('turnPrompt reinforces character persona on both new and resumed turns', () => {
  assert.strictEqual(Object.keys(CHARACTER_VOICES).length, 17);
  const fresh = turnPrompt('How is Scranton?', 'michael', { isNewSession: true, memory: '- Ready' });
  assert.ok(fresh.includes('MICHAEL SCOTT') && fresh.includes('NEVER sound like an AI assistant'));
  const resumed = turnPrompt('Sing something!', 'andy', { isNewSession: false });
  assert.ok(resumed.includes('ANDY BERNARD') && resumed.includes('IN-CHARACTER REMINDER'));
});

test('buildHistory caps message count and trims long entries to save tokens', () => {
  const longText = 'x'.repeat(2500);
  const log = Array.from({ length: 20 }, (_, i) => ({
    type: 'say',
    who: i % 2 === 0 ? 'ceo' : 'michael',
    text: i === 19 ? longText : `msg ${i}`,
  }));
  const hist = buildHistory(log);
  assert.strictEqual(hist.length, cfg.BYOK_MAX_HISTORY);
  assert.strictEqual(hist[0].text, 'msg 8');
  assert.strictEqual(hist[hist.length - 1].role, 'assistant');
  assert.strictEqual(hist[hist.length - 1].text.length, 1200);
});

test('normalizeEndpoint accepts DeepSeek / OpenAI-compatible URLs and rejects invalid schemes', () => {
  assert.strictEqual(normalizeEndpoint('https://api.deepseek.com/v1/'), 'https://api.deepseek.com/v1/chat/completions');
  assert.strictEqual(normalizeEndpoint('http://localhost:11434/v1/chat/completions'), 'http://localhost:11434/v1/chat/completions');
  assert.throws(() => normalizeEndpoint('file:///etc/passwd'), /http or https/);
});

test('Gemini and Codex CLI args + stream event parsers', () => {
  const gArgs = buildGeminiArgs({ geminiModel: 'gemini-2.5-flash' }, 'sess-1');
  assert.deepStrictEqual(gArgs, ['--output-format', 'stream-json', '-m', 'gemini-2.5-flash', '--resume', 'sess-1']);

  const cArgs = buildCodexArgs({ codexModel: 'gpt-5.4-mini', generalAccess: 'read' }, null, '/repo');
  assert.ok(cArgs.includes('exec') && cArgs.includes('--json') && cArgs.includes('read-only'));

  const gState = { buf: '' };
  assert.deepStrictEqual(parseGeminiEvent({ type: 'init', sessionId: 'g1' }, 'michael', gState), [{ kind: 'session', id: 'g1' }]);
  parseGeminiEvent({ type: 'message', role: 'assistant', content: 'Hello David!' }, 'michael', gState);
  const gRes = parseGeminiEvent({ type: 'result', stats: { input_tokens: 10, output_tokens: 5 } }, 'michael', gState);
  assert.strictEqual(gRes[0].text, 'Hello David!');
  assert.strictEqual(gRes[2].outputTokens, 5);

  const cEvs = parseCodexEvent({ type: 'item.completed', item: { type: 'agent_message', text: 'Bears.' } }, 'dwight');
  assert.deepStrictEqual(cEvs, [{ kind: 'text', who: 'dwight', text: 'Bears.' }]);
});
