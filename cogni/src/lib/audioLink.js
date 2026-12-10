// Two-way voice between the owner's phone and a computer, through the relay. The same code runs on both ends (on the computer inside a small hidden page).
// Voice is cut into 20 ms pieces and sent as Opus (about 3 KB a second) when both ends can, otherwise as plain 16-bit sound (32 KB a second).
// First byte of every piece: 0 = plain sound, 1 = Opus. Nothing is recorded or kept anywhere; pieces that cannot be sent in time are dropped, never queued.
export function createAudioLink(o) {
  const RATE = 48000; const FRAME = 960; const PCM_RATE = 16000; // full-band voice (20 ms pieces at 48 kHz); the no-Opus fallback sends 16 kHz plain sound to keep data low
  const opusHere = typeof AudioEncoder !== 'undefined' && typeof AudioDecoder !== 'undefined' && o.opus !== false;
  let encPlain = false; let ws = null; let alive = true; let fails = 0; let ctx = null; let nextT = 0; let enc = null; let dec = null; let mic = null; let peerOpus = false; let tsOut = 0; let tsIn = 0; let speakerOn = true; let peerHere = false;
  const emit = (s, x) => { try { o.onState && o.onState(s, x); } catch { /* ignore */ } };
  const level = (kind, f32) => { let sum = 0; for (let i = 0; i < f32.length; i++) sum += f32[i] * f32[i]; try { o.onLevel && o.onLevel(kind, Math.min(1, Math.sqrt(sum / f32.length) * 4)); } catch { /* ignore */ } };
  const useOpus = () => opusHere && peerOpus;
  const ensureCtx = () => { if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; ctx = new AC({ sampleRate: RATE, latencyHint: 'interactive' }); } return ctx; };
  const sendJson = (m) => { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); } catch { /* ignore */ } };
  const hello = (reply) => sendJson({ t: 'hello', role: o.role, opus: opusHere, reply: !!reply });

  // ---- playing what the other end sends ----
  function play(f32, rate) {
    level('spk', f32); if (!speakerOn) return;
    const c = ensureCtx(); if (c.state === 'suspended') c.resume().catch(() => {});
    const now = c.currentTime;
    if (nextT < now + 0.02) nextT = now + 0.12;       // (re)start with a small cushion against uneven arrival
    if (nextT - now > 0.6) return;                      // too far behind: skip this piece so the voice catches up instead of lagging
    const sr = rate || RATE; const b = c.createBuffer(1, f32.length, sr); b.copyToChannel(f32, 0);
    const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(nextT); nextT += f32.length / sr;
  }
  const getDecoder = () => {
    if (dec) return dec;
    dec = new AudioDecoder({ output: (ad) => { const f = new Float32Array(ad.numberOfFrames); try { ad.copyTo(f, { planeIndex: 0, format: 'f32-planar' }); } catch { ad.copyTo(f, { planeIndex: 0 }); } ad.close(); play(f); }, error: () => { dec = null; } });
    dec.configure({ codec: 'opus', sampleRate: RATE, numberOfChannels: 1 }); return dec;
  };
  function onPiece(buf) {
    const a = new Uint8Array(buf); if (a.length < 2) return;
    if (a[0] === 0) { const i16 = new Int16Array(a.buffer.slice(a.byteOffset + 1, a.byteOffset + 1 + ((a.length - 1) & ~1))); const f = new Float32Array(i16.length); for (let i = 0; i < i16.length; i++) f[i] = i16[i] / 32768; play(f, PCM_RATE); }
    else if (a[0] === 1 && opusHere) { try { getDecoder().decode(new EncodedAudioChunk({ type: 'key', timestamp: (tsIn += 20000), data: a.subarray(1) })); } catch { dec = null; } }
  }

  // ---- sending this end's microphone ----
  const getEncoder = () => {
    if (enc) return enc;
    enc = new AudioEncoder({ output: (ch) => { const p = new Uint8Array(ch.byteLength + 1); p[0] = 1; ch.copyTo(p.subarray(1)); if (ws && ws.readyState === 1 && ws.bufferedAmount < 60000) ws.send(p); }, error: () => { enc = null; encPlain = true; } });
    const base = { codec: 'opus', sampleRate: RATE, numberOfChannels: 1, bitrate: 64000 };
    try { if (encPlain) throw 0; enc.configure({ ...base, opus: { application: 'voip', signal: 'voice', frameDuration: 20000, complexity: 10, useinbandfec: true, packetlossperc: 5 } }); } catch { enc.configure(base); } // (high quality voice; the extra settings are skipped where a browser does not know them)
    return enc;
  };
  function sendFrame(f32) {
    level('mic', f32);
    if (!ws || ws.readyState !== 1 || ws.bufferedAmount > 60000) return; // a weak connection: drop this piece
    if (useOpus()) { try { getEncoder().encode(new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: f32.length, numberOfChannels: 1, timestamp: (tsOut += 20000), data: f32 })); } catch { enc = null; } return; }
    const n = Math.floor(f32.length / 3); const p = new Uint8Array(1 + n * 2); const dv = new DataView(p.buffer); p[0] = 0;
    for (let i = 0; i < n; i++) { const v = (f32[i * 3] + f32[i * 3 + 1] + f32[i * 3 + 2]) / 3; dv.setInt16(1 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true); }
    ws.send(p);
  }
  const WORKLET = `class Cap extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(${FRAME});this.n=0}process(i){const c=i[0]&&i[0][0];if(c){for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===${FRAME}){this.port.postMessage(this.b.slice(0));this.n=0}}}return true}}registerProcessor('dw-cap',Cap)`;
  async function startMic() {
    if (mic) return true;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    const c = ensureCtx(); await c.resume();
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    try { await c.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
    const src = c.createMediaStreamSource(stream); const node = new AudioWorkletNode(c, 'dw-cap'); const mute = c.createGain(); mute.gain.value = 0;
    node.port.onmessage = (e) => sendFrame(e.data); src.connect(node); node.connect(mute); mute.connect(c.destination);
    mic = { stream, src, node, mute }; emit('mic', true); return true;
  }
  function stopMic() {
    if (!mic) return; try { mic.src.disconnect(); mic.node.disconnect(); mic.mute.disconnect(); } catch { /* gone */ }
    try { mic.stream.getTracks().forEach((t) => t.stop()); } catch { /* gone */ }
    mic = null; emit('mic', false);
  }

  // ---- the connection ----
  async function open() {
    if (!alive) return;
    let url; try { url = await o.getUrl(); } catch { url = ''; }
    if (!alive) return;
    if (!url) { fails++; emit('reconnecting', fails); setTimeout(open, Math.min(5000, 700 * fails)); return; }
    const sock = new WebSocket(url); sock.binaryType = 'arraybuffer'; ws = sock;
    sock.onopen = () => { fails = 0; emit('open'); hello(false); if (o.onOpen) o.onOpen(api); };
    sock.onmessage = (e) => {
      if (typeof e.data !== 'string') { onPiece(e.data); return; }
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'hello') { peerOpus = !!m.opus; peerHere = true; emit('peer', true); if (!m.reply) hello(true); }
      else if (m.t === 'helper') { peerHere = !!m.on; emit('peer', !!m.on); if (m.on) hello(false); }
      else if (m.t === 'viewers') { try { o.onViewers && o.onViewers(Number(m.n) || 0, api); } catch { /* ignore */ } }
      else if (o.onPeer) o.onPeer(m, api);
    };
    sock.onclose = () => { if (ws === sock) ws = null; if (!alive) return; fails++; emit('reconnecting', fails); setTimeout(open, Math.min(5000, 500 * fails)); };
    sock.onerror = () => {};
  }
  const api = {
    open, send: sendJson, startMic, stopMic, get micOn() { return !!mic; }, get peer() { return peerHere; }, get codec() { return useOpus() ? 'opus' : 'pcm'; },
    setSpeaker(on) { speakerOn = !!on; }, unlock() { const c = ensureCtx(); return c.resume(); },
    close() { alive = false; stopMic(); try { ws && ws.close(); } catch { /* gone */ } try { ctx && ctx.close(); } catch { /* gone */ } },
  };
  return api;
}
