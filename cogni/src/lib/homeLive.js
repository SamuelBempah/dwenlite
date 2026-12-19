import { homeCall } from './homeClient';
import { sleep } from './homeTimer';

const PORTS = [47821, 47822, 47823, 47824, 47825];

// A live picture of the computer's browser or screen.
// On the same computer (or the same home network) the page connects straight to the helper: smooth and instant.
// Anywhere else it is relayed through the cloud, which works from anywhere but is slower.
function direct({ deviceId, kind, onFrame, onError, key, directMs: opts_directMs }) {
  let alive = true; let base = ''; const ac = new AbortController();
  const handle = {
    mode: 'direct',
    stop: () => { alive = false; ac.abort(); },
    input: (op) => (base ? fetch(`${base}/input?key=${encodeURIComponent(key)}&kind=${kind}`, { method: 'POST', body: JSON.stringify(op), headers: { 'Content-Type': 'text/plain' } }).catch(() => {}) : Promise.resolve()),
  };
  const ready = new Promise((resolve) => {
    (async () => {
      const t0 = Date.now(); let got = false;
      // find the helper's port, then keep asking until it accepts the key (it learns the key within a second or two)
      while (alive && !got && Date.now() - t0 < (opts_directMs || 12000)) {
        if (!base) for (const p of PORTS) { try { const r = await fetch(`http://127.0.0.1:${p}/hello`, { signal: AbortSignal.timeout(900) }); const j = await r.json(); if (j && j.app === 'dwenlite' && j.device === deviceId) { base = `http://127.0.0.1:${p}`; break; } } catch { /* not this one */ } }
        if (!base) { await sleep(500); continue; }
        try {
          const r = await fetch(`${base}/live?kind=${kind}&key=${encodeURIComponent(key)}`, { signal: ac.signal });
          if (r.status === 401) { await sleep(400); continue; }
          if (!r.ok) throw new Error(`status ${r.status}`);
          got = true; resolve(true);
          const rd = r.body.getReader(); const dec = new TextDecoder(); let buf = '';
          while (alive) {
            const { value, done } = await rd.read(); if (done) break;
            buf += dec.decode(value, { stream: true }); let i; let last = null;
            while ((i = buf.indexOf('\n\n')) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i + 2); if (ev.startsWith('data:')) { try { last = JSON.parse(ev.slice(5)); } catch { /* skip */ } } }
            if (last) onFrame(last); // if several arrived together, only the newest is drawn
          }
          if (alive) onError && onError('The connection to the computer ended.');
          return;
        } catch { if (!alive) return; if (got) { onError && onError('The connection to the computer ended.'); return; } await sleep(500); }
      }
      if (!got) resolve(false);
    })();
  });
  handle.ready = ready;
  return handle;
}

function relay({ deviceId, kind, onFrame, onWaiting, onError, onStatus }) {
  let alive = true; let after = 0; let empty = 0; const started = Date.now();
  (async () => {
    try { await homeCall('live_start', { deviceId, kind }); } catch (e) { onError && onError(e.message); return; }
    let fails = 0;
    while (alive) {
      try {
        const r = await homeCall('live_frame', { deviceId, kind, after });
        if (!alive) return; if (fails) { fails = 0; onStatus && onStatus('ok'); }
        if (r.none) { empty++; onWaiting && onWaiting(Date.now() - started, empty); } else { after = r.seq; empty = 0; onFrame(r); }
      } catch (e) {
        if (e.status === 404) { onError && onError('That computer is not available.'); return; }
        if (++fails > 30) { onError && onError('Lost the connection to the computer.'); return; } // on a weak signal (a train, a hotel) it keeps trying for a couple of minutes, with the last picture still on screen
        if (fails >= 2) onStatus && onStatus('reconnecting', fails);
        await sleep(Math.min(5000, 600 * fails));
      }
    }
  })();
  return { mode: 'relay', stop: () => { alive = false; }, input: (op) => homeCall('live_input', { deviceId, kind, op }).catch(() => {}) };
}

// The steady connection through the relay (works from anywhere, and is smooth): one WebSocket carries the pictures in and the taps out.
// Pictures are decoded one at a time and only the newest is shown, so a slow moment never builds a queue.
function wsRelay({ deviceId, kind, onFrame, onError, onStatus, onStats, relay }) {
  let alive = true; let ws = null; let fails = 0; let meta = { open: true }; let prevUrl = ''; let busy = false; let next = null; let ever = false; let rel = relay; let ka = null; let pingT = null;
  const handle = { mode: 'ws', stop: () => { alive = false; clearInterval(ka); clearInterval(pingT); try { ws && ws.close(); } catch { /* gone */ } }, input: (op) => { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(op)); } catch { /* ignore */ } return Promise.resolve(); } };
  const pump = async () => {
    if (busy || !next) return; busy = true; const blob = next; next = null;
    const url = URL.createObjectURL(blob);
    try { const im = new Image(); im.src = url; await im.decode(); } catch { /* show it anyway */ }
    const old = prevUrl; prevUrl = url;
    onFrame({ seq: Date.now(), image: '', src: url, meta });
    if (old) setTimeout(() => URL.revokeObjectURL(old), 1500);
    busy = false; pump();
  };
  let resolveReady; handle.ready = new Promise((r) => { resolveReady = r; });
  const open = () => {
    if (!alive) return;
    let sock; try { sock = new WebSocket(`${rel.url.replace(/^http/, 'ws')}/ws?ticket=${encodeURIComponent(rel.ticket)}`); } catch { resolveReady(false); return; }
    sock.binaryType = 'blob'; ws = sock; let opened = false;
    sock.onopen = () => { opened = true; ever = true; fails = 0; onStatus && onStatus('ok'); }; // (it counts as working once the first picture arrives: an older helper that is not on the relay sends none, and then the other route is used)
    sock.onmessage = (e) => {
      if (typeof e.data === 'string') {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.t === 'meta') meta = { ...m.meta };
        else if (m.t === 'stats') onStats && onStats(m);
        else if (m.t === 'pong') onStats && onStats({ t: 'rtt', ms: Date.now() - m.ts });
        else if (m.t === 'helper') onStatus && onStatus(m.on ? 'ok' : 'waiting');
      } else { resolveReady(true); next = e.data; pump(); }
    };
    sock.onclose = async () => {
      if (!alive) return; if (ws === sock) ws = null;
      if (!ever) { resolveReady(false); return; } // never worked: let the caller fall back
      fails++; if (fails > 40) { onError && onError('Lost the connection to the computer.'); return; }
      onStatus && onStatus('reconnecting', fails);
      await sleep(Math.min(4000, 400 * fails));
      if (!alive) return;
      try { const r = await homeCall('live_start', { deviceId, kind, ws: true }); if (r && r.relay) rel = r.relay; } catch { /* try with the old ticket */ }
      open();
    };
    sock.onerror = () => { if (!opened && !ever) resolveReady(false); };
  };
  open();
  setTimeout(() => resolveReady(false), 8000); // no picture in eight seconds: use the other route
  ka = setInterval(async () => { try { const r = await homeCall('live_start', { deviceId, kind, ws: true }); if (r && r.relay) rel = r.relay; } catch { /* next time */ } }, 15000);
  pingT = setInterval(() => { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'ping', ts: Date.now() })); } catch { /* ignore */ } }, 3000);
  return handle;
}

// How sharp the picture is: 0 saver, 1 low, 2 balanced, 3 sharp. "Auto" follows the connection: when pictures start arriving late it
// steps down (smaller, calmer pictures that still play smoothly) and it steps back up when the connection recovers.
export const QUALITY_NAMES = ['Data saver', 'Low', 'Balanced', 'Sharp'];
const startLevel = () => {
  const c = typeof navigator !== 'undefined' && (navigator.connection || navigator.mozConnection);
  if (!c) return 2;
  if (c.saveData) return 0;
  const t = String(c.effectiveType || '');
  if (t === 'slow-2g' || t === '2g') return 0;
  if (t === '3g') return 1;
  return 2;
};

export function watchLive(opts) {
  let stopped = false; let inner = null; let size = null; const pending = [];
  const fixedQ = opts.quality != null && opts.quality !== 'auto' && Number(opts.quality) >= 0 && Number(opts.quality) <= 3 ? Math.round(Number(opts.quality)) : null; // a quality picked by hand is kept for the whole time
  let mode = fixedQ != null ? 'manual' : 'auto'; let level = fixedQ != null ? fixedQ : 2; let sentLevel = -1; let lastChange = 0; let good = 0;
  const lags = [];
  const setLevel = (l, why) => {
    l = Math.max(0, Math.min(3, l)); if (l === level && sentLevel === l) return;
    level = l; lastChange = Date.now(); good = 0; lags.length = 0;
    opts.onLevel && opts.onLevel(level, mode === 'auto', why);
    if (inner && ['relay', 'direct', 'ws'].includes(inner.mode)) { sentLevel = l; inner.input({ op: 'quality', level: l, fixed: mode !== 'auto' }); }
  };
  const judge = (r) => { // is the connection keeping up?
    if (mode !== 'auto' || !r || !r.seq || (inner && inner.mode === 'ws')) return;
    const lag = Date.now() - r.seq; lags.push(lag); if (lags.length > 40) lags.shift();
    if (lags.length < 6) return;
    const base = Math.min(...lags); const recent = lags.slice(-4); const extra = recent.reduce((a, b) => a + b, 0) / recent.length - base; // how much later than its best time a picture arrives (clock differences cancel out)
    const now = Date.now();
    if (extra > 1400 && now - lastChange > 5000) setLevel(level - 1, 'slow');
    else if (extra < 350) { good++; if (good >= 14 && now - lastChange > 12000 && level < (inner && inner.mode === 'direct' ? 3 : 2)) setLevel(level + 1, 'good'); }
    else good = 0;
  };
  let lastResend = 0;
  let calm = 0;
  const stats = (m) => { // the relay says how many pictures the phone could not take in the last two seconds
    if (mode !== 'auto' || !m) return;
    if (m.t === 'rtt') { opts.onRtt && opts.onRtt(m.ms); return; }
    const tot = (m.sent || 0) + (m.dropped || 0); if (!tot) return; const lost = (m.dropped || 0) / tot; const now = Date.now();
    if (lost > 0.35 && now - lastChange > 3000) { calm = 0; setLevel(level - 1, 'slow'); }
    else if (lost < 0.05) { calm++; if (calm >= 5 && now - lastChange > 8000 && level < 3) { calm = 0; setLevel(level + 1, 'good'); } }
    else calm = 0;
  };
  const wrapped = { ...opts, onFrame: (r) => {
    judge(r);
    const ml = r && r.meta && Number.isInteger(r.meta.level) ? r.meta.level : null; // the computer restarted its picture at another step than asked: ask again
    if (ml != null && ml !== level && Date.now() - lastResend > 3000 && inner && ['relay', 'direct', 'ws'].includes(inner.mode)) { lastResend = Date.now(); inner.input({ op: 'quality', level, fixed: mode !== 'auto' }); }
    opts.onFrame && opts.onFrame(r);
  } };
  const apply = (h) => {
    inner = h; level = mode === 'auto' ? (h.mode === 'direct' ? 3 : startLevel()) : level; sentLevel = level;
    opts.onLevel && opts.onLevel(level, mode === 'auto', 'start');
    h.input({ op: 'quality', level, fixed: mode !== 'auto' });
    if (size) h.input({ op: 'resize', ...size });
    while (pending.length) h.input(pending.shift());
  };
  (async () => {
    let key = '';
    let relayOffer = null;
    try { const r = await homeCall('live_start', { deviceId: opts.deviceId, kind: opts.kind, local: true }); key = r.key || ''; relayOffer = r.relay || null; } catch (e) { if (!stopped) opts.onError && opts.onError(e.message); return; }
    if (stopped) return;
    if (key && typeof fetch === 'function') {
      const d = direct({ ...wrapped, key, directMs: relayOffer ? 2500 : 12000 }); // (away from home there is nothing to find on this device, so move on quickly when the relay is there)
      inner = d; // so input is not lost while connecting
      if (await d.ready) { if (stopped) { d.stop(); return; } apply(d); return; }
      d.stop();
    }
    if (stopped) return;
    if (relayOffer && typeof WebSocket !== 'undefined') {
      const w = wsRelay({ ...wrapped, relay: relayOffer, onStats: (m) => stats(m) });
      inner = w; // input is not lost while connecting
      if (await w.ready) { if (stopped) { w.stop(); return; } apply(w); return; }
      w.stop();
    }
    if (stopped) return;
    apply(relay(wrapped));
  })();
  return {
    get mode() { return inner ? inner.mode : 'connecting'; },
    get level() { return level; },
    setQuality: (q) => { if (q === 'auto') { mode = 'auto'; setLevel(inner && inner.mode === 'direct' ? 3 : startLevel(), 'auto'); } else { mode = 'manual'; setLevel(Number(q), 'manual'); } },
    stop: () => { stopped = true; inner && inner.stop(); },
    input: (op) => { if (op && op.op === 'resize') size = { w: op.w, h: op.h }; if (inner && ['relay', 'direct', 'ws'].includes(inner.mode)) return inner.input(op); pending.push(op); return Promise.resolve(); },
  };
}
