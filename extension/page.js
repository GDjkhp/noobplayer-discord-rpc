'use strict';
/* Runs in the page's own JS world, so it can read noobplayer's S and UI
   globals directly. Read-only: nothing here changes playback. */
(() => {
  // S and UI are top-level `const`s, so they're visible by name but not on window.
  const isNoobplayer = () =>
    typeof S !== 'undefined' && typeof UI !== 'undefined' &&
    !!document.getElementById('player-panel');
  if (!isNoobplayer()) return;

  // Join link for a PUBLIC lobby, otherwise null. Not Lobby.inviteLink(): that
  // one carries the password, which must never end up on a Discord profile.
  function joinLink() {
    if (!S.lobby.code || !S.lobby.lastServerState || !S.lobby.lastServerState.isPublic) return null;
    // ?lobby=CODE is looked up on the page's own server, so it would be a dead
    // link for a lobby hosted on a custom one.
    try {
      if (new URL(Backend.serverUrl || location.origin, location.href).origin !== location.origin) return null;
    } catch (_) { return null; }
    const u = new URL(location.href);
    u.search = ''; u.hash = '';
    u.searchParams.set('lobby', S.lobby.code);
    return u.toString();
  }

  function snapshot() {
    const t = S.current;
    if (!t || !t.info) return null;
    const i = t.info;
    const playing = !!(S.player && !S.player.isPaused);
    const pos = S.player && S.player.getPositionMs ? S.player.getPositionMs() : 0;
    const lobby = S.mode === 'server' && S.lobby && S.lobby.active;
    // All of this ends up visible on your Discord profile: no passwords or
    // participant names, and the lobby code only for public lobbies.
    return {
      title: i.title || 'Unknown title',
      artist: i.author || 'Unknown artist',
      artwork: i.artworkUrl || null,
      url: i.uri || null,
      joinUrl: lobby ? joinLink() : null,
      source: i.sourceName || null,
      durationMs: i.isStream ? 0 : (i.length || 0),
      positionMs: Math.max(0, Math.round(pos)),
      stream: !!i.isStream,
      playing,
      listeners: lobby ? (S.lobby.participants || []).length : 0,
      at: Date.now(),
    };
  }

  function publish() {
    let state = null;
    try { state = snapshot(); } catch (_) { return; }
    window.postMessage({ __noobRpc: true, state }, location.origin);
  }

  // noobplayer calls this on every track change and play/pause, so hooking it
  // gives instant updates even when background-tab timers are throttled.
  const original = UI.updateMediaSession;
  if (typeof original === 'function') {
    UI.updateMediaSession = function (...args) {
      const result = original.apply(this, args);
      publish();
      return result;
    };
  }
  setInterval(publish, 1000);   // catches seeks, and anything the hook misses
  publish();
})();