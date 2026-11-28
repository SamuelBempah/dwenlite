// Dwenlite vision gateway: puts a password, a queue and speed-ups in front of a local Ollama, so Dwenlite's servers (and nobody else)
// can use the vision model on this computer. No dependencies; needs Node 18 or newer.
//
//   GATEWAY_KEY=<a long secret>  node vision-gateway.mjs
//
// Settings (environment variables):
//   GATEWAY_KEY    required. The same value goes into functions/.env as OWN_VISION_KEY.
//   MODEL          the only model that can be used. Default qwen2.5vl:3b
//   PORT           default 8787 (listens on this computer only; a tunnel makes it reachable)
//   OLLAMA         default http://127.0.0.1:11434
//   MAX_WAITING    how many pictures may wait for their turn before new ones are turned away (default 3)
//   IMAGE_WIDTH    pictures are shrunk to this width before the model sees them (default 640). Fewer pixels = much faster.
//   MAX_TOKENS     the longest answer (default 300). On a computer without a graphics card, writing the answer is the slowest part.
//   KEEP_ALIVE     how long the model stays in memory after a picture (default 24h, so there is no loading wait)
//   THREADS        processor threads for the model (default: let Ollama choose)
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const IS_WIN = process.platform === 'win32';
const run = (cmd, args, timeout = 20000) => new Promise((resolve, reject) => execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (e, so, se) => (e ? reject(Object.assign(e, { stderr: se })) : resolve(String(so)))));

// ---- Windows can shrink a picture and read its text by itself, with nothing to install ----
const PS_SHRINK = `param([string]$In,[string]$Out,[int]$MaxW)
Add-Type -AssemblyName System.Drawing
$img=[System.Drawing.Image]::FromFile($In)
$w=$img.Width; $h=$img.Height
if ($w -gt $MaxW) { $h=[int]($h*$MaxW/$w); $w=$MaxW }
$bmp=New-Object System.Drawing.Bitmap $w,$h
$g=[System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.DrawImage($img,0,0,$w,$h)
$enc=[System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$ep=New-Object System.Drawing.Imaging.EncoderParameters 1
$ep.Param[0]=New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality),([int64]82)
$bmp.Save($Out,$enc,$ep)
$img.Dispose(); $bmp.Dispose(); $g.Dispose()
`;
const PS_OCR = `param([string]$Path)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Await($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Path)) ([Windows.Storage.StorageFile])
$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bmp = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if (-not $engine) { exit 3 }
$res = Await ($engine.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
$res.Lines | ForEach-Object { $_.Text }
`;
const psFile = (name, content) => { const f = path.join(os.tmpdir(), `dwenlite-gw-${name}.ps1`); fs.writeFileSync(f, content); return f; };
const ps = (file, args) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file, ...args], 30000);

export async function shrinkImage(b64, maxW) { // returns the new picture, or the original if it cannot be shrunk
  const id = crypto.randomBytes(5).toString('hex'); const inF = path.join(os.tmpdir(), `dwgw-${id}.img`); const outF = path.join(os.tmpdir(), `dwgw-${id}-s.jpg`);
  try {
    fs.writeFileSync(inF, Buffer.from(b64, 'base64'));
    if (IS_WIN) await ps(psFile('shrink', PS_SHRINK), ['-In', inF, '-Out', outF, '-MaxW', String(maxW)]);
    else if (process.platform === 'darwin') await run('sips', ['-Z', String(maxW), '-s', 'format', 'jpeg', inF, '--out', outF]);
    else await run('convert', [inF, '-resize', `${maxW}x`, '-quality', '82', outF]);
    return { b64: fs.readFileSync(outF).toString('base64'), file: inF };
  } catch { return { b64, file: inF }; } finally { try { fs.unlinkSync(outF); } catch { /* none */ } }
}
export async function readText(b64) { // Windows' own text reader (instant); empty elsewhere
  if (!IS_WIN) return '';
  const f = path.join(os.tmpdir(), `dwgw-${crypto.randomBytes(5).toString('hex')}.img`);
  try { fs.writeFileSync(f, Buffer.from(b64, 'base64')); return (await ps(psFile('ocr', PS_OCR), ['-Path', f])).replace(/\r/g, '').trim().slice(0, 700); } catch { return ''; } finally { try { fs.unlinkSync(f); } catch { /* none */ } }
}

// OpenAI-style request in, Ollama's own request out (it lets us set the speed options), with the picture prepared for a small computer
export async function toOllama(body, cfg, deps = { shrink: shrinkImage, ocr: readText }) {
  const msgs = Array.isArray(body.messages) ? body.messages : [];
  const out = [];
  for (const m of msgs.slice(-4)) {
    if (!m || !['system', 'user', 'assistant'].includes(m.role)) continue;
    if (typeof m.content === 'string') { out.push({ role: m.role, content: m.content.slice(0, 6000) }); continue; }
    let text = ''; const images = [];
    for (const part of Array.isArray(m.content) ? m.content : []) {
      if (part && part.type === 'text') text += (text ? '\n' : '') + String(part.text || '').slice(0, 6000);
      else if (part && part.type === 'image_url' && part.image_url && typeof part.image_url.url === 'string') { const mm = /^data:image\/[\w+.-]+;base64,(.+)$/.exec(part.image_url.url); if (mm && images.length < 1) images.push(mm[1]); }
    }
    if (images.length) {
      const [small, words] = await Promise.all([deps.shrink(images[0], cfg.imageWidth), deps.ocr(images[0])]); // the model gets a small picture, plus the text already read from the big one
      images[0] = small.b64;
      if (words) text += `\n\nText read from the picture by a text reader (it can contain small mistakes; trust it for exact words):\n${words}`;
    }
    out.push({ role: m.role, content: text, ...(images.length ? { images } : {}) });
  }
  const options = { temperature: Math.min(1, Number(body.temperature) || 0.2), num_ctx: 4096, num_predict: Math.min(cfg.maxTokens, Number(body.max_tokens) || cfg.maxTokens) };
  if (cfg.threads) options.num_thread = cfg.threads;
  return { model: cfg.model, stream: false, keep_alive: cfg.keepAlive, options, messages: out };
}
export const toOpenAi = (j, model) => ({ id: `gw-${Date.now()}`, object: 'chat.completion', model, choices: [{ index: 0, message: { role: 'assistant', content: String((j.message && j.message.content) || '') }, finish_reason: j.done_reason || 'stop' }], usage: { prompt_tokens: j.prompt_eval_count || 0, completion_tokens: j.eval_count || 0, total_tokens: (j.prompt_eval_count || 0) + (j.eval_count || 0) } });

export function createServer(cfg, deps) {
  const same = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
  const authed = (req) => same(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''), cfg.key);
  let running = false; const queue = []; // one picture at a time: this computer is small, and two at once would run it out of memory
  const turn = () => new Promise((resolve) => { const go = () => { running = true; resolve(() => { running = false; const next = queue.shift(); if (next) next(); }); }; if (!running) go(); else queue.push(go); });
  const MAX_BODY = 9 * 1024 * 1024;
  const server = http.createServer(async (req, res) => {
    const send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    try {
      if (!authed(req)) return send(401, { error: 'No.' });
      if (req.method === 'GET' && req.url === '/health') {
        try { const r = await fetch(`${cfg.ollama}/api/tags`, { signal: AbortSignal.timeout(3000) }); const j = await r.json(); const has = (j.models || []).some((m) => String(m.name || m.model).startsWith(cfg.model.split(':')[0])); return send(has ? 200 : 503, { ok: has, model: cfg.model, waiting: queue.length, busy: running }); }
        catch { return send(503, { ok: false, error: 'The model server is not running.' }); }
      }
      if (req.method === 'POST' && req.url === '/v1/chat/completions') {
        let size = 0; const chunks = [];
        for await (const c of req) { size += c.length; if (size > MAX_BODY) return send(413, { error: 'Too large.' }); chunks.push(c); }
        let body; try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return send(400, { error: 'Bad request.' }); }
        if (queue.length >= cfg.maxWaiting) return send(429, { error: 'Busy.' });
        const release = await turn();
        try {
          const t0 = Date.now();
          console.log(`${new Date().toISOString()} picture received (${Math.round(size / 1024)} KB), preparing it...`);
          const payload = await toOllama(body, cfg, deps); const prepared = Date.now() - t0;
          console.log(`${new Date().toISOString()} prepared in ${prepared}ms, asking the model...`);
          const r = await fetch(`${cfg.ollama}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(180000) });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) { console.log(`${new Date().toISOString()} the model answered ${r.status}`); return send(r.status === 404 ? 503 : 502, { error: 'The model did not answer.' }); }
          console.log(`${new Date().toISOString()} picture read in ${Math.round((Date.now() - t0) / 1000)}s (prepared in ${prepared}ms, ${j.prompt_eval_count || 0} in / ${j.eval_count || 0} out tokens, ${queue.length} waiting)`); // never the picture or the answer
          send(200, toOpenAi(j, cfg.model));
        } catch (e) { console.log(`${new Date().toISOString()} failed: ${String((e && e.message) || e).slice(0, 200)}`); send(502, { error: 'The model did not answer.' }); } finally { release(); }
        return;
      }
      send(404, { error: 'No.' });
    } catch { try { send(500, { error: 'Something went wrong.' }); } catch { /* gone */ } }
  });
  server.requestTimeout = 200000; server.headersTimeout = 20000;
  return server;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const cfg = {
    key: process.env.GATEWAY_KEY || '', model: process.env.MODEL || 'qwen2.5vl:3b', port: Number(process.env.PORT) || 8787,
    ollama: (process.env.OLLAMA || 'http://127.0.0.1:11434').replace(/\/$/, ''), maxWaiting: Number(process.env.MAX_WAITING) || 3,
    imageWidth: Number(process.env.IMAGE_WIDTH) || 640, maxTokens: Number(process.env.MAX_TOKENS) || 300, keepAlive: process.env.KEEP_ALIVE || '24h', threads: Number(process.env.THREADS) || 0,
  };
  if (cfg.key.length < 16) { console.error('Set GATEWAY_KEY to a secret of at least 16 characters.'); process.exit(1); }
  const server = createServer(cfg, { shrink: shrinkImage, ocr: readText });
  server.listen(cfg.port, '127.0.0.1', async () => {
    console.log(`Dwenlite vision gateway ready on 127.0.0.1:${cfg.port}, model ${cfg.model}, pictures shrunk to ${cfg.imageWidth}px, answers up to ${cfg.maxTokens} tokens`);
    try { // load the model now, so the first real picture does not wait for it
      const t0 = Date.now(); await fetch(`${cfg.ollama}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: cfg.model, stream: false, keep_alive: cfg.keepAlive, messages: [{ role: 'user', content: 'hi' }], options: { num_predict: 1, num_ctx: 4096 } }), signal: AbortSignal.timeout(300000) });
      console.log(`Model loaded and warm (${Math.round((Date.now() - t0) / 1000)}s).`);
    } catch { console.log('Could not warm up the model yet (is Ollama running, and is the model downloaded?). It will load on the first picture.'); }
  });
}
