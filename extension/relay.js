'use strict';
/* Isolated world: forwards page.js snapshots to the service worker, only when
   something meaningful changed (plus a heartbeat in case the worker restarted). */
(() => {
  let last = null, lastSentAt = 0;

  const changed = (a, b) => {
    if (!a || !b) return a !== b;
    if (['title', 'artist', 'artwork', 'url', 'joinUrl', 'playing', 'durationMs', 'listeners']
      .some(k => a[k] !== b[k])) return true;
    // A seek shows up as the track's start time moving.
    return b.playing && Math.abs((a.at - a.positionMs) - (b.at - b.positionMs)) > 2500;
  };

  const send = state => {
    try { chrome.runtime.sendMessage({ type: 'state', state }).catch(() => {}); }
    catch (_) { /* extension was reloaded; this old script is orphaned */ }
  };

  let seen = false;   // stays false on every site that isn't noobplayer
  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || e.data.__noobRpc !== true) return;
    seen = true;
    const state = e.data.state;
    if (!changed(last, state) && Date.now() - lastSentAt < 10000) return;
    last = state; lastSentAt = Date.now();
    send(state);
  });
  window.addEventListener('pagehide', () => { if (seen) { last = null; send(null); } });
})();