'use strict';
const $ = id => document.getElementById(id);

chrome.storage.local.get({ clientId: '', showPaused: true, showButton: true, statusDisplay: 0 }).then(cfg => {
  $('clientId').value = cfg.clientId;
  $('statusDisplay').value = cfg.statusDisplay;
  $('showPaused').checked = cfg.showPaused;
  $('showButton').checked = cfg.showButton;
});
$('clientId').addEventListener('change', e => chrome.storage.local.set({ clientId: e.target.value.trim() }));
$('statusDisplay').addEventListener('change', e => chrome.storage.local.set({ statusDisplay: Number(e.target.value) }));
for (const id of ['showPaused', 'showButton']) {
  $(id).addEventListener('change', e => chrome.storage.local.set({ [id]: e.target.checked }));
}

async function refresh() {
  const res = await chrome.runtime.sendMessage({ type: 'popup' });
  if (!res) return;
  $('status').textContent = (res.status.ok ? '🟢 ' : '⚪ ') + res.status.text;
  $('now').textContent = res.state
    ? `${res.state.playing ? '▶' : '⏸'} ${res.state.title} — ${res.state.artist}`
    : 'No track detected. Reload the noobplayer tab after installing.';
}
refresh();
setInterval(refresh, 1000);
