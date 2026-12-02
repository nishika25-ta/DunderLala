'use strict';
// Reads each video folder's files to show where it stands. Free: no Claude call.
const fs = require('fs');
const path = require('path');
const cfg = require('./config');

const STAGES = [
  { key: 'brief', label: 'Brief', file: '00-brief.md', owner: 'michael' },
  { key: 'research', label: 'Research', file: '01-research.md', owner: 'dwight' },
  { key: 'script', label: 'Script', file: '02-script.md', owner: 'jim' },
  { key: 'factcheck', label: 'Fact-check', file: '02b-factcheck.md', owner: 'oscar' },
  { key: 'storyboard', label: 'Storyboard', file: '03-storyboard.md', owner: 'pam' },
  { key: 'package', label: 'Package', file: '04-package.md', owner: 'kelly' },
  { key: 'render', label: 'Render', file: null, owner: 'darryl' },
  { key: 'qa', label: 'QA', file: '05-qa.md', owner: 'angela' },
];

function hasRender(dir) {
  const renders = path.join(dir, 'project', 'renders');
  try {
    return fs.readdirSync(renders).some((f) => f.toLowerCase().endsWith('.mp4'));
  } catch {
    return false;
  }
}

function qaVerdict(dir) {
  try {
    const head = fs.readFileSync(path.join(dir, '05-qa.md'), 'utf8').slice(0, 600);
    if (/\bFAIL\b/.test(head)) return 'fail';
    if (/\bPASS\b/.test(head)) return 'pass';
  } catch {
    /* no QA yet */
  }
  return null;
}

function scanVideos() {
  const videosDir = path.join(cfg.STUDIO_DIR, 'videos');
  let entries = [];
  try {
    entries = fs.readdirSync(videosDir, { withFileTypes: true }).filter((e) => e.isDirectory());
  } catch {
    return { stages: STAGES, videos: [] };
  }

  const videos = entries
    .map((e) => {
      const dir = path.join(videosDir, e.name);
      const done = {};
      for (const s of STAGES) {
        done[s.key] = s.file ? fs.existsSync(path.join(dir, s.file)) : hasRender(dir);
      }
      return { id: e.name, title: e.name.replace(/^\d+-/, '').replace(/-/g, ' '), done, qa: qaVerdict(dir) };
    })
    .sort((a, b) => a.id.localeCompare(b.id));

  return { stages: STAGES, videos };
}

module.exports = { scanVideos, STAGES };
