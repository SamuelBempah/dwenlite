// Dwenlite live-view relay. Carries the picture of a computer's screen or browser to the owner's phone, and the owner's taps and typing back,
// over one steady connection each way (WebSocket), so the picture is smooth and a tap arrives at once.
// It only passes bytes along: nothing is stored, and a picture is dropped (never queued) when the phone cannot keep up.
// Both sides prove who they are with a short-lived ticket signed by Dwenlite's server (RELAY_SECRET).
import http from 'node:http';
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';

const SECRET = process.env.RELAY_SECRET || '';
const PORT = Number(process.env.PORT) || 8080;
const MAX_FRAME = 1_500_000; // bytes
const BACKLOG = 350_000;      // a viewer with more than this waiting gets no new picture until it catches up

export function verify(ticket, secret = SECRET) {
  const [body, sig] = String(ticket || '').split('.');
  if (!body || !sig || !secret) return null;
  const want = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(sig); const b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let t; try { t = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return null; }
  if (!t || !t.d || !['browser', 'screen', 'audio'].includes(t.k) || !['helper', 'viewer'].includes(t.r) || !(t.exp > Date.now())) return null;
  return t;
}

export function createRelay({ secret = SECRET } = {}) {
  const rooms = new Map(); // "device:kind" -> { helper, viewers:Set }
  const room = (id) => { let r = rooms.get(id); if (!r) { r = { helper: null, viewers: new Set() }; rooms.set(id, r); } return r; };
  const server = http.createServer((req, res) => {
    if (req.url === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
    res.writeHead(404); res.end();
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME, perMessageDeflate: false });
  server.on('upgrade', (req, socket, head) => {
    const u = new URL(req.url, 'http://x'); const t = verify(u.searchParams.get('ticket'), secret);
    if (!t || u.pathname !== '/ws') {
      let why = 'bad signature (the relay secret here differs from the one the cloud signs with)'; // (no ticket contents are logged)
      try { const [b, sg] = String(u.searchParams.get('ticket') || '').split('.'); if (!b) why = 'no ticket'; else { const want = crypto.createHmac('sha256', secret).update(b).digest('base64url'); if (sg === want) { const x = JSON.parse(Buffer.from(b, 'base64url').toString('utf8')); why = x.exp > Date.now() ? 'bad ticket fields' : `expired ${Math.round((Date.now() - x.exp) / 1000)} s ago (the clocks differ, or the ticket was old)`; } } } catch { why = 'unreadable ticket'; }
      if (u.pathname !== '/ws') why = 'wrong path'; if (!secret) why = 'RELAY_SECRET is not set on the relay';
      console.log(`refused connection: ${why}`);
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => attach(ws, t));
  });
  const send = (ws, data, opts) => { try { if (ws.readyState === 1) ws.send(data, opts); } catch { /* gone */ } };
  function attach(ws, t) {
    const id = `${t.d}:${t.k}`; const r = room(id);
    const tag = `${String(t.d).slice(0, 6)}:${t.k}:${t.r}`; console.log(`connected ${tag}`); ws.on('close', (c) => console.log(`closed ${tag} (${c})`));
    ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
    if (t.r === 'helper') {
      if (r.helper && r.helper !== ws) { try { r.helper.close(4000, 'replaced'); } catch { /* gone */ } }
      r.helper = ws;
      for (const v of r.viewers) send(v, JSON.stringify({ t: 'helper', on: true }));
      send(ws, JSON.stringify({ t: 'viewers', n: r.viewers.size }));
      ws.on('message', (data, isBinary) => { // pictures and notes from the computer go to every viewer
        if (isBinary) {
          for (const v of r.viewers) {
            if (v.bufferedAmount > BACKLOG) { v.dropped = (v.dropped || 0) + 1; continue; } // too far behind: skip, the next picture is newer anyway
            v.sent = (v.sent || 0) + 1; send(v, data, { binary: true });
          }
        } else for (const v of r.viewers) send(v, data.toString());
      });
      ws.on('close', () => { if (r.helper === ws) { r.helper = null; for (const v of r.viewers) send(v, JSON.stringify({ t: 'helper', on: false })); } });
    } else {
      r.viewers.add(ws); ws.sent = 0; ws.dropped = 0;
      send(ws, JSON.stringify({ t: 'helper', on: !!r.helper }));
      if (r.helper) send(r.helper, JSON.stringify({ t: 'viewers', n: r.viewers.size }));
      // tell the phone when it is falling behind (or recovered), so it can ask the computer for a lighter picture
      ws.report = setInterval(() => { const tot = ws.sent + ws.dropped; if (tot >= 4) send(ws, JSON.stringify({ t: 'stats', sent: ws.sent, dropped: ws.dropped })); ws.sent = 0; ws.dropped = 0; }, 2000);
      ws.on('message', (data, isBinary) => { // the owner's taps and typing go to the computer, at once
        if (isBinary) { // voice from the phone to the computer (only in a voice room): small pieces, dropped when the computer's side is busy
          if (t.k === 'audio' && data.length <= 6000 && r.helper && r.helper.bufferedAmount < 120_000) send(r.helper, data, { binary: true });
          return;
        }
        if (data.length > 6000) return;
        let m; try { m = JSON.parse(data.toString()); } catch { return; }
        if (m && m.t === 'ping') return send(ws, JSON.stringify({ t: 'pong', ts: m.ts }));
        if (r.helper) send(r.helper, data.toString());
      });
      ws.on('close', () => { clearInterval(ws.report); r.viewers.delete(ws); if (r.helper) send(r.helper, JSON.stringify({ t: 'viewers', n: r.viewers.size })); if (!r.helper && !r.viewers.size) rooms.delete(id); });
    }
    ws.on('error', () => {});
  }
  const beat = setInterval(() => { for (const ws of wss.clients) { if (ws.isAlive === false) { ws.terminate(); continue; } ws.isAlive = false; try { ws.ping(); } catch { /* gone */ } } }, 20000);
  server.on('close', () => { clearInterval(beat); });
  return { server, rooms, wss };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  if (!SECRET) { console.error('RELAY_SECRET is not set'); process.exit(1); }
  createRelay().server.listen(PORT, '0.0.0.0', () => console.log(`relay listening on ${PORT}`));
}
