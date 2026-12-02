'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');

const load = () => import(pathToFileURL(path.join(__dirname, '..', 'public', 'commands.js')).href);

test('Michael calls Dwight', async () => {
  const { parseCommand } = await load();
  assert.deepStrictEqual(parseCommand('Michael, call Dwight'), { actors: ['michael'], verb: 'call', target: 'dwight' });
  assert.deepStrictEqual(parseCommand('ask michael to call dwight in here please'), { actors: ['michael'], verb: 'call', target: 'dwight' });
  assert.deepStrictEqual(parseCommand('call Jim'), { actors: ['michael'], verb: 'call', target: 'jim' });
  assert.deepStrictEqual(parseCommand('call andy and ask him to sing'), {
    actors: ['michael'],
    verb: 'call',
    target: 'andy',
    followUp: { verb: 'act', action: 'sing' },
  });
  assert.deepStrictEqual(parseCommand('Michael, ask Andy to sing'), {
    actors: ['michael'],
    verb: 'call',
    target: 'andy',
    followUp: { verb: 'act', action: 'sing' },
  });
  assert.deepStrictEqual(parseCommand("pam go to pam's gallery"), { actors: ['pam'], verb: 'go', place: 'gallery' });
});

test('everyone goes to the conference room', async () => {
  const { parseCommand } = await load();
  const want = { actors: 'all', verb: 'go', place: 'conference' };
  assert.deepStrictEqual(parseCommand('Everyone go to the conference room'), want);
  assert.deepStrictEqual(parseCommand('tell them to go to the conference room!'), want);
  assert.deepStrictEqual(parseCommand('everyone to the conference room'), want);
  assert.deepStrictEqual(parseCommand('can you gather all in conference'), want);
  assert.deepStrictEqual(parseCommand('Michael, gather everyone in the conference room'), want);
  assert.deepStrictEqual(parseCommand('send dwight to the kitchen'), { actors: ['dwight'], verb: 'go', place: 'kitchen' });
  assert.deepStrictEqual(parseCommand('bring jim and pam to the break room'), { actors: ['jim', 'pam'], verb: 'go', place: 'breakroom' });
});

test('several people, places, actions and speech', async () => {
  const { parseCommand } = await load();
  assert.deepStrictEqual(parseCommand('Dwight and Angela dance'), { actors: ['dwight', 'angela'], verb: 'act', action: 'dance' });
  assert.deepStrictEqual(parseCommand('Kevin, get some coffee'), { actors: ['kevin'], verb: 'go', place: 'kitchen' });
  assert.deepStrictEqual(parseCommand('Have Andy say Rit dit dit di doo!'), { actors: ['andy'], verb: 'say', text: 'Rit dit dit di doo' });
  assert.deepStrictEqual(parseCommand('jim, prank dwight'), { actors: ['jim'], verb: 'prank', target: 'dwight' });
  assert.deepStrictEqual(parseCommand('pam go to jim'), { actors: ['pam'], verb: 'visit', target: 'jim' });
  assert.deepStrictEqual(parseCommand("pam go to jim's desk"), { actors: ['pam'], verb: 'visit', target: 'jim' });
  assert.deepStrictEqual(parseCommand('everyone back to your desks'), { actors: 'all', verb: 'home' });
  assert.deepStrictEqual(parseCommand('meeting'), { actors: 'all', verb: 'meeting' });
  assert.deepStrictEqual(parseCommand('Michael, start a meeting'), { actors: ['michael'], verb: 'meeting' });
});

test('real work is left for Claude', async () => {
  const { parseCommand } = await load();
  assert.strictEqual(parseCommand('Start the next video. Write the brief first, then send Dwight to research.'), null);
  assert.strictEqual(parseCommand('Michael, call Dwight and research the 1999 treble'), null);
  assert.strictEqual(parseCommand('Status update: where are we?'), null);
  assert.strictEqual(parseCommand('@dwight research Ferguson'), null);
  assert.strictEqual(parseCommand('Dwight, call Dwight'), null);
  assert.strictEqual(parseCommand(''), null);
});
