import assert from 'node:assert';
import crypto from 'node:crypto';
import WebSocket from 'ws';
import { createRelay, verify } from './server.js';
import { wsClient } from '../dwenlite/public/dwenlite-agent.mjs';

const secret = 's3cret';
const mk = (d, k, r, exp = Date.now() + 60000, sec = secret) => { const b = Buffer.from(JSON.stringify({ d, k, r, exp })).toString('base64url'); return `${b}.${crypto.createHmac('sha256', sec).update(b).digest('base64url')}`; };
assert(verify(mk('d1', 'screen', 'viewer'), secret)); assert(!verify(mk('d1', 'screen', 'viewer', Date.now() - 1), secret), 'expired'); assert(!verify(mk('d1', 'screen', 'viewer', undefined, 'wrong'), secret), 'wrong key'); assert(!verify(mk('d1', 'x', 'viewer'), secret), 'bad kind');
const { server } = createRelay({ secret }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const port = server.address().port; const base = `ws://127.0.0.1:${port}`;

// a bad ticket is refused
await new Promise((res) => { const w = new WebSocket(`${base}/ws?ticket=nope`); w.on('error', () => res()); w.on('unexpected-response', () => res()); w.on('open', () => assert.fail('should not open')); });

const gotInput = []; let helperOpen = false; const big = Buffer.alloc(300000, 7); // a picture bigger than 64 KB, to test the long frame form
const helper = wsClient(`${base}/ws?ticket=${mk('d1', 'screen', 'helper')}`, { onOpen: () => { helperOpen = true; }, onMessage: (d, bin) => { if (!bin) gotInput.push(JSON.parse(d)); } });
await new Promise((r) => setTimeout(r, 300)); assert(helperOpen && helper.open, 'helper connected');
const viewer = new WebSocket(`${base}/ws?ticket=${mk('d1', 'screen', 'viewer')}`); viewer.binaryType = 'arraybuffer';
const texts = []; const bins = []; viewer.on('message', (d, isBin) => { if (isBin) bins.push(Buffer.from(d)); else texts.push(JSON.parse(d.toString())); });
await new Promise((r) => viewer.on('open', r)); await new Promise((r) => setTimeout(r, 200));
assert(texts.some((t) => t.t === 'helper' && t.on), 'viewer told the computer is there');
helper.send(JSON.stringify({ t: 'meta', meta: { open: true, level: 2 } })); helper.send(Buffer.from([1, 2, 3, 4])); helper.send(big);
await new Promise((r) => setTimeout(r, 300));
assert(texts.some((t) => t.t === 'meta' && t.meta.level === 2), 'meta arrives'); assert.strictEqual(bins.length, 2); assert.deepStrictEqual([...bins[0]], [1, 2, 3, 4]); assert.strictEqual(bins[1].length, 300000); assert(bins[1].equals(big), 'big picture intact');
viewer.send(JSON.stringify({ op: 'ptr', u: 0.5, v: 0.5 })); viewer.send(JSON.stringify({ op: 'key', key: 'enter' }));
await new Promise((r) => setTimeout(r, 200)); assert.deepStrictEqual(gotInput.filter((o) => o.op).map((o) => o.op), ['ptr', 'key'], 'taps reach the computer, in order');
viewer.send(JSON.stringify({ t: 'ping', ts: 5 })); await new Promise((r) => setTimeout(r, 100)); assert(texts.some((t) => t.t === 'pong' && t.ts === 5));
// another computer's viewer never sees these pictures
const other = new WebSocket(`${base}/ws?ticket=${mk('d2', 'screen', 'viewer')}`); other.binaryType = 'arraybuffer'; let leaked = 0; other.on('message', (d, b) => { if (b) leaked++; }); await new Promise((r) => other.on('open', r));
helper.send(Buffer.from([9])); await new Promise((r) => setTimeout(r, 200)); assert.strictEqual(leaked, 0, 'rooms are separate');
// the computer leaving is announced
helper.close(); await new Promise((r) => setTimeout(r, 200)); assert(texts.filter((t) => t.t === 'helper').pop().on === false);
// voice rooms carry sound both ways; other rooms never take sound from the viewer
const aHelperGot = []; const aHelper = new WebSocket(`${base}/ws?ticket=${mk('d3', 'audio', 'helper')}`); aHelper.binaryType = 'arraybuffer'; aHelper.on('message', (d, b) => { if (b) aHelperGot.push(Buffer.from(d)); });
await new Promise((r) => aHelper.on('open', r));
const aViewer = new WebSocket(`${base}/ws?ticket=${mk('d3', 'audio', 'viewer')}`); aViewer.binaryType = 'arraybuffer'; const aViewerGot = []; aViewer.on('message', (d, b) => { if (b) aViewerGot.push(Buffer.from(d)); });
await new Promise((r) => aViewer.on('open', r)); await new Promise((r) => setTimeout(r, 150));
aViewer.send(Buffer.from([1, 9, 9])); aHelper.send(Buffer.from([0, 7, 7])); await new Promise((r) => setTimeout(r, 200));
assert.deepStrictEqual([...aHelperGot[0]], [1, 9, 9], 'voice reaches the computer'); assert.deepStrictEqual([...aViewerGot[0]], [0, 7, 7], 'voice reaches the phone');
const before = gotInput.length; viewer.send(Buffer.from([5, 5, 5])); await new Promise((r) => setTimeout(r, 150)); assert.strictEqual(gotInput.length, before, 'no sound passes in a screen room');
aHelper.close(); aViewer.close();
viewer.close(); other.close(); server.close(); console.log('RELAY TESTS PASSED'); process.exit(0);
