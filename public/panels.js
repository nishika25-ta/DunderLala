// Side-panel tabs other than chat: the video pipeline, the file browser and memory.
import { $, api, getJson, toast, escapeHtml, fmtTokens, fmtBytes, showTab } from './ui.js';
import { firstName } from './cast.js';

export function createPanels({ onSend, onMention }) {
  // ------------------------------------------------------------------ pipeline (studio)
  function renderPipeline(p) {
    const root = $('#pipeline');
    if (!p || !p.videos.length) {
      root.innerHTML = `<div class="empty"><h3>No videos yet</h3><p>Each video gets a row here as the team works through it, read straight from the <code>videos/</code> folder.</p><button class="btn primary" id="startFirst">Start video 1</button></div>`;
      $('#startFirst').addEventListener('click', () => {
        showTab('chat');
        onSend('Start video 1. Write the brief, then send Dwight to research.');
      });
      return;
    }
    root.innerHTML = p.videos.map((v) => {
      const done = p.stages.filter((s) => v.done[s.key]).length;
      const cells = p.stages.map((s) => {
        const fail = s.key === 'qa' && v.qa === 'fail';
        return `<div class="step ${v.done[s.key] ? 'done' : ''} ${fail ? 'fail' : ''}" title="${escapeHtml(s.label)} · ${escapeHtml(firstName(s.owner))}"><i></i><span>${escapeHtml(s.label)}</span></div>`;
      }).join('');
      const badge = v.qa ? `<span class="badge ${v.qa}">QA ${v.qa}</span>` : `<span class="badge">${done}/${p.stages.length}</span>`;
      return `<div class="video"><div class="video-head"><h3>${escapeHtml(v.title)}</h3>${badge}</div><div class="steps">${cells}</div></div>`;
    }).join('');
  }

  // ------------------------------------------------------------------ memory
  function updateMemStats() {
    const v = $('#memory').value;
    const words = (v.match(/\S+/g) || []).length;
    $('#memStats').textContent = `${words} words · about ${fmtTokens(Math.ceil(v.length / 4))} tokens at the start of each new session`;
  }
  function setMemory(text) {
    const el = $('#memory');
    if (document.activeElement !== el) el.value = text;
    updateMemStats();
  }
  $('#memory').addEventListener('input', updateMemStats);
  $('#btnSaveMemory').addEventListener('click', () => api('/api/memory', { text: $('#memory').value }).then(() => toast('Memory saved')).catch((err) => toast(err.message)));

  // ------------------------------------------------------------------ files
  let dir = '';
  const join = (a, b) => (a ? `${a}/${b}` : b);

  async function loadDir(next = dir) {
    const list = $('#fileList');
    $('#fileView').hidden = true;
    list.hidden = false;
    try {
      const data = await getJson(`/api/files?dir=${encodeURIComponent(next || '.')}`);
      dir = data.path;
      const parts = dir ? dir.split('/') : [];
      $('#crumbs').innerHTML = [`<button data-dir="">Home</button>`, ...parts.map((p, i) => `<button data-dir="${escapeHtml(parts.slice(0, i + 1).join('/'))}">${escapeHtml(p)}</button>`)].join('<span>/</span>');
      if (!data.entries.length) {
        list.innerHTML = '<div class="empty"><p>This folder is empty.</p></div>';
        return;
      }
      list.innerHTML = data.entries.map((e) => `<button class="file ${e.dir ? 'folder' : ''}" data-name="${escapeHtml(e.name)}" data-dir="${e.dir ? 1 : ''}" data-media="${escapeHtml(e.media || '')}">
          <i></i><span class="name">${escapeHtml(e.name)}</span><span class="size">${e.dir ? '' : fmtBytes(e.size)}</span></button>`).join('');
    } catch (err) {
      list.innerHTML = `<div class="empty"><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  async function openFile(name, media) {
    const path = join(dir, name);
    const view = $('#fileView');
    const body = $('#fileBody');
    $('#fileName').textContent = path;
    view.dataset.path = path;
    $('#fileList').hidden = true;
    view.hidden = false;
    const src = `/api/raw?path=${encodeURIComponent(path)}`;
    if (media.startsWith('image/')) {
      body.innerHTML = `<img src="${src}" alt="">`;
    } else if (media.startsWith('video/')) {
      body.innerHTML = `<video src="${src}" controls></video>`;
    } else if (media.startsWith('audio/')) {
      body.innerHTML = `<audio src="${src}" controls></audio>`;
    } else {
      body.innerHTML = '<p class="muted">Loading…</p>';
      try {
        const data = await getJson(`/api/file?path=${encodeURIComponent(path)}`);
        if (data.binary) {
          body.innerHTML = `<p class="muted">This file is not text (${fmtBytes(data.size)}), so it cannot be shown here.</p>`;
        } else {
          body.innerHTML = `<pre></pre>${data.truncated ? `<p class="muted">Showing the first part of a ${fmtBytes(data.size)} file.</p>` : ''}`;
          body.querySelector('pre').textContent = data.text;
        }
      } catch (err) {
        body.innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
      }
    }
  }

  $('#fileList').addEventListener('click', (e) => {
    const row = e.target.closest('.file');
    if (!row) return;
    if (row.dataset.dir) loadDir(join(dir, row.dataset.name));
    else openFile(row.dataset.name, row.dataset.media);
  });
  $('#crumbs').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) loadDir(b.dataset.dir);
  });
  $('#btnFileBack').addEventListener('click', () => loadDir());
  $('#btnRefreshFiles').addEventListener('click', () => loadDir());
  $('#btnMention').addEventListener('click', () => {
    showTab('chat');
    onMention(`\`${$('#fileView').dataset.path}\``);
  });

  return {
    renderPipeline,
    setMemory,
    /** Called when the mode or its folder changes. */
    resetFiles() {
      dir = '';
      if ($('#tab-files').classList.contains('active')) loadDir('');
      else $('#fileList').innerHTML = '';
    },
    openFiles: () => loadDir(dir),
  };
}
