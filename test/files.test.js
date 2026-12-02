'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const files = require('../lib/files');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dunderlala-'));
fs.mkdirSync(path.join(root, 'sub'));
fs.writeFileSync(path.join(root, 'sub', 'note.md'), '# hello');
fs.writeFileSync(path.join(root, 'bin.dat'), Buffer.from([1, 0, 2]));
test.after(() => fs.rmSync(root, { recursive: true, force: true }));

test('paths cannot escape the working folder', () => {
  assert.throws(() => files.resolveInside(root, '..'), /outside/);
  assert.throws(() => files.resolveInside(root, 'sub/../../x'), /outside/);
  assert.throws(() => files.resolveInside(root, path.resolve(root, '..', 'x')), /outside/);
  assert.strictEqual(files.resolveInside(root, 'sub/note.md'), path.join(root, 'sub', 'note.md'));
  assert.strictEqual(files.resolveInside(root, ''), path.resolve(root));
});

test('lists folders first and reads text, flags binary', () => {
  const list = files.listDir(root, '.');
  assert.deepStrictEqual(list.entries.map((e) => e.name), ['sub', 'bin.dat']);
  assert.strictEqual(files.listDir(root, 'sub').path, 'sub');
  assert.strictEqual(files.readText(root, 'sub/note.md').text, '# hello');
  assert.strictEqual(files.readText(root, 'bin.dat').binary, true);
});
