'use strict';
const HOST = 'com.gdjkhp.noobplayer_discord_rpc';
const DEFAULTS = { clientId: '', showPaused: true, showButton: true, statusDisplay: 0 };
const MIN_GAP_MS = 4000;    // Discord rate-limits presence updates
const RETRY_MS = 15000;     // Discord closed, host missing, etc.

const tabs = new Map();     // tabId -> { state, changedAt }
let port = null, timer = null, retry = null;
let lastPayload = 'null', lastSentAt = 0;
let status = { ok: false, text: 'Waiting for noobplayer' };

const settings = () => chrome.storage.local.get(DEFAULTS);

// Prefer a tab that's actually playing; among equals, the most recent change.
function activeState() {
  return [...tabs.values()].sort((a, b) =>
    (b.state.playing - a.state.playing) || (b.changedAt - a.changedAt))[0]?.state || null;
}

const clip = s => {
  s = String(s);
  if (s.length > 128) return s.slice(0, 127) + '…';
  return s.length < 2 ? s + '\u2800' : s;   // Discord requires 2+ characters
};
const link = u => (typeof u === 'string' && /^https?:\/\//.test(u) && u.length <= 256) ? u : null;

function buildActivity(st, cfg) {
  if (!st || (!st.playing && !cfg.showPaused)) return null;
  const a = {
    type: 2,   // "Listening to"
    details: clip(st.title),
    state: clip(st.playing ? st.artist : `⏸ Paused · ${st.artist}`),
    status_display_type: Number(cfg.statusDisplay),
    instance: false,
  };
  const join = link(st.joinUrl);   // only set for public lobbies
  const url = join || link(st.url);
  if (url) a.details_url = url;
  const assets = {};
  if (link(st.artwork)) {
    assets.large_image = st.artwork;
    if (url) assets.large_url = url;
  }
  if (st.listeners > 1) assets.large_text = `In a lobby · ${st.listeners} listening`;
  else if (st.stream) assets.large_text = 'Live stream';
  if (Object.keys(assets).length) a.assets = assets;
  if (st.playing) {
    const start = st.at - st.positionMs;
    a.timestamps = { start: Math.round(start) };
    if (st.durationMs > 0) a.timestamps.end = Math.round(start + st.durationMs);
  }
  if (url && cfg.showButton) a.buttons = [{ label: join ? 'Join lobby' : 'Open track', url }];
  return a;
}

function connect() {
  if (port) return port;
  port = chrome.runtime.connectNative(HOST);
  port.onMessage.addListener(msg => {
    status = { ok: !!msg.ok, text: msg.ok ? 'Connected to Discord' : msg.error };
    if (!msg.ok) scheduleRetry();
  });
  port.onDisconnect.addListener(() => {
    status = { ok: false, text: `Helper not running: ${chrome.runtime.lastError?.message || 'disconnected'}` };
    port = null;
    scheduleRetry();
  });
  return port;
}

function scheduleRetry() {
  if (retry) return;
  retry = setTimeout(() => { retry = null; lastPayload = null; update(); }, RETRY_MS);
}

async function update() {
  const cfg = await settings();
  if (!cfg.clientId) { status = { ok: false, text: 'Enter your Discord Application ID' }; return; }
  const activity = buildActivity(activeState(), cfg);
  const payload = JSON.stringify(activity);
  if (payload === lastPayload) return;
  if (!activity && !port) { lastPayload = payload; return; }

  const wait = lastSentAt + MIN_GAP_MS - Date.now();
  if (wait > 0) {   // trailing edge: rebuild from the newest state when the gap is up
    if (!timer) timer = setTimeout(() => { timer = null; update(); }, wait);
    return;
  }
  lastPayload = payload; lastSentAt = Date.now();
  try { connect().postMessage({ clientId: cfg.clientId, activity }); }
  catch (e) { status = { ok: false, text: e.message }; port = null; scheduleRetry(); }
}

function setTab(tabId, state) {
  if (!state) tabs.delete(tabId);
  else {
    const prev = tabs.get(tabId);
    const same = prev && prev.state.title === state.title && prev.state.playing === state.playing;
    tabs.set(tabId, { state, changedAt: same ? prev.changedAt : Date.now() });
    // Heartbeats and normal progress must not count as a new presence.
    if (same && state.playing) {
      const drift = (state.at - state.positionMs) - (prev.state.at - prev.state.positionMs);
      if (Math.abs(drift) <= 2500) { state.at = prev.state.at; state.positionMs = prev.state.positionMs; }
    }
  }
  update();
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type === 'state' && sender.tab) setTab(sender.tab.id, msg.state);
  else if (msg.type === 'popup') reply({ status, state: activeState() });
});
chrome.tabs.onRemoved.addListener(id => setTab(id, null));
chrome.storage.onChanged.addListener(() => { lastPayload = null; update(); });