'use strict';
// Read-only file browsing for the Files tab. Every path is confined to the mode's folder.
const fs = require('fs');
const path = require('path');
const cfg = require('./config');

const MEDIA = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
};
const HIDDEN = new Set(['node_modules', '.git']);

/** Resolves a relative path inside root, refusing anything that escapes it. */
function resolveInside(root, rel) {
  const base = path.resolve(root);
  const full = path.resolve(base, String(rel || '.'));
  if (full !== base && !full.startsWith(base + path.sep)) throw new Error('That path is outside the working folder.');
  return full;
}

function listDir(root, rel) {
  const dir = resolveInside(root, rel);
  const entries = fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => !HIDDEN.has(e.name))
    .slice(0, cfg.MAX_DIR_ENTRIES)
    .map((e) => {
      const isDir = e.isDirectory();
      let size = 0;
      if (!isDir) {
        try {
          size = fs.statSync(path.join(dir, e.name)).size;
        } catch {
          /* unreadable entry: list it with size 0 */
        }
      }
      return { name: e.name, dir: isDir, size, media: MEDIA[path.extname(e.name).toLowerCase()] || null };
    })
    .sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1));
  return { path: path.relative(path.resolve(root), dir).split(path.sep).join('/'), entries };
}

function readText(root, rel) {
  const file = resolveInside(root, rel);
  const stat = fs.statSync(file);
  if (stat.isDirectory()) throw new Error('That is a folder.');
  const fd = fs.openSync(file, 'r');
  try {
    const len = Math.min(stat.size, cfg.MAX_TEXT_FILE_BYTES);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, 0);
    if (buf.includes(0)) return { binary: true, size: stat.size };
    return { text: buf.toString('utf8'), truncated: stat.size > len, size: stat.size };
  } finally {
    fs.closeSync(fd);
  }
}

/** Streams an image, video or audio file, with Range support so video can seek. */
function sendMedia(root, rel, req, res) {
  const file = resolveInside(root, rel);
  const type = MEDIA[path.extname(file).toLowerCase()];
  if (!type) throw new Error('That file type cannot be previewed.');
  const { size } = fs.statSync(file);
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start > end || start >= size) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}` });
      res.end();
      return;
    }
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
    fs.createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(file).pipe(res);
}

module.exports = { resolveInside, listDir, readText, sendMedia };
