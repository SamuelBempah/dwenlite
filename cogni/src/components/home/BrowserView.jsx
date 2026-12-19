import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ArrowLeft, ArrowRight, RotateCw, Lock, Globe, Check, MousePointerClick, Keyboard, Signal, WifiOff, Monitor, Mouse, Move } from 'lucide-react';
import toast from 'react-hot-toast';
import { watchLive, QUALITY_NAMES } from '../../lib/homeLive';
import { homeCall } from '../../lib/homeClient';
import { Spinner, Tap } from './motion';

const SENT = '​​'; // the hidden typing box always holds two invisible marks, so a Backspace on any keyboard is noticed
const SPECIAL = { Enter: 'enter', Backspace: 'backspace', Tab: 'tab', Escape: 'escape', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Home: 'home', End: 'end', Delete: 'delete', PageDown: 'pagedown', PageUp: 'pageup' };

// The assistant's private browser (or the computer's screen) live on this screen, used like a normal browser:
// tap to click, drag to scroll, and type on your keyboard. What you type goes straight to the browser and is never kept.
export default function BrowserView({ device, kind = 'browser', reason, onClose, onDone }) {
  const isScreen = kind === 'screen';
  const [frame, setFrame] = useState(null); // { image, w, h, title, url, open, editable }
  const [err, setErr] = useState('');
  const [slow, setSlow] = useState(false);
  const [addr, setAddr] = useState('');
  const [editing, setEditing] = useState(false);
  const [dev, setDev] = useState(null); // what the computer reports, to explain a stall
  const [updating, setUpdating] = useState(false);
  const editingRef = useRef(false); const live = useRef(null); const imgRef = useRef(null); const metaRef = useRef(null); const typeRef = useRef(null);
  const stageRef = useRef(null);
  const drag = useRef(null); const composing = useRef(false);
  const [control, setControl] = useState(false); // screen only: taps become real clicks and typing goes to the computer
  const [quality, setQuality] = useState(() => { try { const q = localStorage.getItem('dw-quality'); return q === 'auto' ? 'auto' : q != null && q !== '' && Number(q) >= 0 && Number(q) <= 3 ? Number(q) : 3; } catch { return 3; } }); const [level, setLevel] = useState(2); const [link, setLink] = useState('ok'); const [ping, setPing] = useState(null);
  const [diag, setDiag] = useState(''); const framesRef = useRef(0); const rttRef = useRef(null); const last = useRef({ t: Date.now(), n: 0 });
  const [pad, setPad] = useState(() => { try { return localStorage.getItem('dw-pad') !== '0' && window.matchMedia('(pointer: coarse)').matches; } catch { return true; } }); // touchpad mode: a finger moves a small pointer instead of tapping on the tiny picture
  const [cur, setCur] = useState({ u: 0.5, v: 0.5 }); const curRef = useRef({ u: 0.5, v: 0.5 }); const pads = useRef(new Map()); const padT = useRef(null); const padMove = useRef(0);
  const [dragLock, setDragLock] = useState(false); const dragLockRef = useRef(false); const [, forceTick] = useState(0);
  const [lowNote, setLowNote] = useState(''); const lastTap = useRef({ t: 0, x: 0, y: 0 }); const hold = useRef(null);

  useEffect(() => {
    const w = watchLive({
      deviceId: device.id, kind, quality,
      onFrame: (r) => { framesRef.current++; metaRef.current = r.meta; if (r.meta && r.meta.url) setAddr((a0) => (editingRef.current ? a0 : r.meta.url)); setSlow(false); setErr(''); setFrame({ ...r.meta, image: r.image || '', src: r.src || '' }); },
      onWaiting: (ms, n) => { if (n >= 2) setSlow(true); },
      onError: (m) => setErr(m),
      onStatus: (s) => setLink(s),
      onRtt: (ms) => { rttRef.current = ms; },
      onLevel: (l, auto, why) => { setLevel(l); if (auto && why === 'slow') { setLowNote('Slow connection: picture made smaller so it keeps playing.'); setTimeout(() => setLowNote(''), 4000); } },
    });
    live.current = w;
    // like a real browser: the page uses all the room on this screen (and follows it if it changes)
    let t = null;
    const fit = () => { const r = stageRef.current && stageRef.current.getBoundingClientRect(); if (!isScreen && r && r.width > 100 && r.height > 100) w.input({ op: 'resize', w: Math.round(r.width), h: Math.round(r.height) }); };
    fit(); const onResize = () => { clearTimeout(t); t = setTimeout(fit, 350); };
    window.addEventListener('resize', onResize);
    const dt = setInterval(() => { // what route the picture takes, how many pictures a second, and how long a tap takes to get there and back
      const now = Date.now(); const n = framesRef.current; const fps = Math.round(((n - last.current.n) * 1000) / Math.max(1, now - last.current.t)); last.current = { t: now, n };
      const m = live.current && live.current.mode; const route = m === 'direct' ? 'Direct' : m === 'ws' ? 'Relay' : m === 'relay' ? 'Cloud (slow route)' : 'Connecting';
      setDiag(`${route} · ${fps} fps${rttRef.current != null ? ` · ${rttRef.current} ms` : ''}`);
    }, 1000);
    return () => { clearTimeout(t); clearInterval(dt); window.removeEventListener('resize', onResize); w.stop(); };
  }, [device.id, kind]);

  // if no picture arrives, find out why (an old helper is by far the most common reason)
  const NEEDS = '2.8.0';
  const older = (a, b) => { const x = String(a || '0').split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); } return false; };
  const loadDev = () => homeCall('device_list').then((r) => setDev((r.devices || []).find((d) => d.id === device.id) || null)).catch(() => {});
  useEffect(() => { if (slow && !frame) loadDev(); }, [slow]); // eslint-disable-line react-hooks/exhaustive-deps
  const updateNow = async () => {
    setUpdating(true);
    try { await homeCall('device_update_helper', { id: device.id }); toast.success('Updating. This takes about half a minute.'); } catch (e) { toast.error(e.message); setUpdating(false); return; }
    for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 3000)); await loadDev(); }
    setUpdating(false);
  };
  // the on-screen keyboard only stays up while the page has a box to type in
  useEffect(() => { if (frame && frame.open && frame.editable === false && typeRef.current && document.activeElement === typeRef.current) typeRef.current.blur(); }, [frame]);

  const send = (op) => live.current && live.current.input(op);
  const toUV = (e) => { // the picture is fitted inside its box with empty bars at the sides or top, so work out where the picture itself is
    const el = imgRef.current; const r = el && el.getBoundingClientRect(); if (!r || !r.width) return null;
    const iw = el.naturalWidth || el.videoWidth || 0; const ih = el.naturalHeight || el.videoHeight || 0;
    let x = r.left; let y = r.top; let w = r.width; let h = r.height;
    if (iw && ih) { const k = Math.min(r.width / iw, r.height / ih); w = iw * k; h = ih * k; x = r.left + (r.width - w) / 2; y = r.top + (r.height - h) / 2; }
    return { u: Math.max(0, Math.min(1, (e.clientX - x) / w)), v: Math.max(0, Math.min(1, (e.clientY - y) / h)) };
  };
  const toPage = (e) => { const m = metaRef.current; const r = imgRef.current && imgRef.current.getBoundingClientRect(); if (!m || !m.w || !r || !r.width) return null; return { x: Math.round(((e.clientX - r.left) / r.width) * m.w), y: Math.round(((e.clientY - r.top) / r.height) * m.h), scale: m.w / r.width }; };
  const resetTyper = () => { const t = typeRef.current; if (t) { t.value = SENT; try { t.setSelectionRange(SENT.length, SENT.length); } catch { /* ignore */ } } };

  // one finger or the mouse: a short touch is a click, a drag scrolls the page
  const turnControl = () => {
    if (!control && !sessionStorage.getItem('dw-ctl-ok')) { if (!window.confirm(`Control ${device.name} from here? Your taps become real clicks and what you type goes to that computer.`)) return; try { sessionStorage.setItem('dw-ctl-ok', '1'); } catch { /* ignore */ } }
    setControl((c) => !c);
  };
  const usePad = (isScreen ? control : true) && pad;
  const setCursor = (u, v) => { const c = { u: Math.max(0, Math.min(1, u)), v: Math.max(0, Math.min(1, v)) }; curRef.current = c; setCur(c); };
  const pic = () => { const el = imgRef.current; const r = el && el.getBoundingClientRect(); if (!r || !r.width) return null; const iw = el.naturalWidth || el.videoWidth || 0; const ih = el.naturalHeight || el.videoHeight || 0; let x = r.left, y = r.top, w = r.width, h = r.height; if (iw && ih) { const k = Math.min(r.width / iw, r.height / ih); w = iw * k; h = ih * k; x = r.left + (r.width - w) / 2; y = r.top + (r.height - h) / 2; } return { x, y, w, h }; };
  const sendMove = () => { if (padT.current) return; padT.current = setTimeout(() => { padT.current = null; send({ op: 'move', ...curRef.current }); }, 40); }; // a steady trickle of positions, only the newest matters
  const clickAt = (button, n) => { send({ op: 'ptr', ...curRef.current, button, n }); const p = pic(); if (p) setPing({ x: p.x + curRef.current.u * p.w, y: p.y + curRef.current.v * p.h, k: Date.now(), right: button === 'right' }); if (typeRef.current) { resetTyper(); typeRef.current.focus({ preventScroll: true }); } };
  const padDown = (e) => {
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    pads.current.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: Date.now(), moved: false });
    const lt = lastTap.current; const one = pads.current.size === 1;
    const g = { fromTap: one && Date.now() - lt.t < 320, started: false, scrolled: false, right: false };
    if (one || !padMove.current) padMove.current = g;
    if (one) { const me = pads.current.get(e.pointerId); hold.current = setTimeout(() => { if (padMove.current === g && !me.moved && pads.current.size === 1) { g.right = true; try { navigator.vibrate && navigator.vibrate(15); } catch { /* ignore */ } } }, 550); }
  };
  const padMoveEv = (e) => {
    const me = pads.current.get(e.pointerId); if (!me) return; const p = pic(); if (!p) return;
    const dx = e.clientX - me.x; const dy = e.clientY - me.y; me.x = e.clientX; me.y = e.clientY;
    if (!me.moved && Math.hypot(e.clientX - me.sx, e.clientY - me.sy) > 7) { me.moved = true; clearTimeout(hold.current); }
    if (!me.moved) return; const g = padMove.current || {};
    if (pads.current.size >= 2) { // two fingers: scroll
      g.scrolled = true; g.sy = (g.sy || 0) + dy / pads.current.size; if (Math.abs(g.sy) >= 10) { send({ op: 'wheel', dy: Math.round(-g.sy * 1.6) }); g.sy = 0; } return;
    }
    if (g.scrolled) return;
    const speed = 1.7 + Math.min(1.8, Math.hypot(dx, dy) / 18); // slow movement is precise, a fast flick covers the screen
    if ((g.fromTap || dragLockRef.current) && !g.started) { g.started = true; send({ op: 'down', ...curRef.current, button: 'left' }); }
    setCursor(curRef.current.u + (dx * speed) / p.w, curRef.current.v + (dy * speed) / p.h); sendMove();
  };
  const padUp = (e) => {
    const me = pads.current.get(e.pointerId); pads.current.delete(e.pointerId); clearTimeout(hold.current); if (!me) return;
    const g = padMove.current || {}; const now = Date.now();
    if (g.started) { send({ op: 'move', ...curRef.current }); send({ op: 'up', ...curRef.current, button: 'left' }); if (!pads.current.size) lastTap.current = { t: 0, x: 0, y: 0 }; return; } // finished a drag
    if (pads.current.size === 0 && !me.moved && !g.scrolled) { // a tap clicks where the pointer is; a second quick tap double-clicks; a long press right-clicks
      if (g.right) { clickAt('right', 1); lastTap.current = { t: 0, x: 0, y: 0 }; return; }
      const dbl = g.fromTap; clickAt('left', dbl ? 2 : 1); lastTap.current = { t: dbl ? 0 : now, x: 0, y: 0 };
    } else if (me.moved && pads.current.size === 0) { send({ op: 'move', ...curRef.current }); }
  };
  const down = (e) => { if (usePad) { padDown(e); return; } if (isScreen && !control) return; drag.current = { x: e.clientX, y: e.clientY, last: e.clientY, moved: false, right: false }; if (isScreen) { const dd = drag.current; hold.current = setTimeout(() => { if (drag.current === dd && !dd.moved) dd.right = true; }, 550); } try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ } };
  const move = (e) => {
    if (usePad) { padMoveEv(e); return; }
    const d = drag.current; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) d.moved = true;
    if (d.moved) clearTimeout(hold.current);
    if (isScreen) { if (d.moved) { const dy = Math.round((d.last - e.clientY) * 1.4); if (Math.abs(dy) >= 14) { send({ op: 'wheel', dy }); d.last = e.clientY; } } return; }
    if (d.moved) { const p = toPage(e); const dy = Math.round((d.last - e.clientY) * (p ? p.scale : 1)); if (Math.abs(dy) >= 12) { send({ op: 'scroll', dy }); d.last = e.clientY; } }
  };
  const up = (e) => {
    if (usePad) { padUp(e); return; }
    const d = drag.current; drag.current = null; clearTimeout(hold.current); if (!d || d.moved) return;
    if (isScreen) { // a tap clicks, a second quick tap double-clicks, a long press right-clicks
      const uv = toUV(e); if (!uv) return; const now = Date.now(); const lt = lastTap.current;
      const dbl = now - lt.t < 380 && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 28; const right = d.right;
      lastTap.current = { t: dbl ? 0 : now, x: e.clientX, y: e.clientY };
      send({ op: 'ptr', ...uv, button: right ? 'right' : 'left', n: dbl ? 2 : 1 });
      setPing({ x: e.clientX, y: e.clientY, k: now, right });
      if (typeRef.current) { resetTyper(); typeRef.current.focus({ preventScroll: true }); }
      return;
    }
    const p = toPage(e); if (p) send({ op: 'tap', x: p.x, y: p.y });
    if (typeRef.current) { resetTyper(); typeRef.current.focus({ preventScroll: true }); }
  };
  const wheel = (e) => { if (isScreen && !control) return; if (isScreen) { send({ op: 'wheel', dy: Math.round(e.deltaY) }); return; } send({ op: 'scroll', dy: Math.round(e.deltaY) }); };

  const onKeyDown = (e) => {
    if (e.nativeEvent.isComposing || composing.current) return;
    const special = SPECIAL[e.key];
    if (special) { e.preventDefault(); send({ op: 'key', key: (e.shiftKey && special === 'tab') ? 'shift+tab' : special }); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.length === 1 && 'acxzy'.includes(e.key.toLowerCase())) { e.preventDefault(); send({ op: 'key', key: `ctrl+${e.key.toLowerCase()}` }); }
  };
  const onPaste = (e) => { const t = e.clipboardData && e.clipboardData.getData('text'); if (t) { e.preventDefault(); send({ op: 'text', text: t }); } };
  const onInput = (e) => {
    if (composing.current) return;
    const v = e.target.value; const marks = (v.match(/​/g) || []).length;
    const typed = v.replace(/​/g, '');
    for (let i = marks; i < SENT.length; i++) send({ op: 'key', key: 'backspace' });
    if (typed) send({ op: 'text', text: typed });
    resetTyper();
  };
  const onCompEnd = (e) => { composing.current = false; if (e.data) send({ op: 'text', text: e.data }); resetTyper(); };

  const mons = frame && Array.isArray(frame.mons) && frame.mons.length > 1 ? frame.mons : null;
  const monNow = frame && Number.isInteger(frame.mon) ? frame.mon : 0;
  const nextMon = () => { if (!mons) return; const i = (monNow + 1) % mons.length; send({ op: 'monitor', i }); setCursor(0.5, 0.5); toast(`Showing screen ${i + 1} of ${mons.length}`, { duration: 1500 }); };
  useEffect(() => { dragLockRef.current = dragLock; }, [dragLock]);
  const ackErr = frame && frame.ack && frame.ack.err ? frame.ack.err : '';
  const ackN = frame && frame.ack ? frame.ack.n : 0;
  const showing = frame && frame.open && (frame.image || frame.src);
  const pp = usePad && showing ? pic() : null;
  return createPortal(
    <div className="fixed inset-0 z-[120] flex flex-col bg-black" role="dialog" aria-label={isScreen ? 'Screen' : 'Browser'}>
      {isScreen ? (
        <div className="flex flex-nowrap items-center gap-2 overflow-x-auto overscroll-x-contain border-b border-white/10 bg-[#1a1a22] px-3 py-2 text-white [&>*]:shrink-0" style={{ touchAction: 'pan-x' }}>
          <div className="min-w-[5.5rem] max-w-[9rem]"><p className="truncate text-sm font-semibold">{device.name}</p><p className="truncate text-[11px] text-slate-400">Screen{diag ? ` · ${diag}` : ''}{control ? (ackErr ? ' · ⚠ ' + ackErr : ackN ? ` · PC got ${ackN} inputs` : ' · PC has not received any input yet') : ''}</p></div>
          {control && <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold tracking-wide">CONTROL</span>}
          {showing && <span className="flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold tracking-wide"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> LIVE</span>}
          <Tap onClick={turnControl} aria-label="Control this computer" className={`flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold ${control ? 'bg-emerald-600 text-white' : 'bg-white/10 text-slate-200 hover:bg-white/20'}`}><MousePointerClick size={14} /> {control ? 'Controlling' : 'Control'}</Tap>
          {mons && <Tap onClick={nextMon} aria-label="Switch screen" className="flex h-8 items-center gap-1 rounded-full bg-sky-600 px-2.5 text-xs font-semibold text-white hover:bg-sky-500"><Monitor size={14} /> {monNow + 1}/{mons.length}</Tap>}
          {control && <Tap onClick={() => { const n = !pad; setPad(n); try { localStorage.setItem('dw-pad', n ? '1' : '0'); } catch { /* ignore */ } }} aria-label={pad ? 'Switch to tap mode' : 'Switch to touchpad mode'} className={`flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold ${pad ? 'bg-violet-600 text-white' : 'bg-white/10 text-slate-200 hover:bg-white/20'}`}>{pad ? <Mouse size={14} /> : <MousePointerClick size={14} />} {pad ? 'Touchpad' : 'Tap'}</Tap>}
          {control && <Tap onClick={() => { resetTyper(); typeRef.current && typeRef.current.focus(); }} aria-label="Keyboard" className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><Keyboard size={15} /></Tap>}
          <Tap onClick={() => { const order = ['auto', 0, 1, 2, 3]; const next = order[(order.indexOf(quality) + 1) % order.length]; setQuality(next); try { localStorage.setItem('dw-quality', String(next)); } catch { /* ignore */ } live.current && live.current.setQuality(next); }} aria-label="Picture quality" className="flex h-8 items-center gap-1 rounded-full bg-white/10 px-2.5 text-xs font-semibold text-slate-200 hover:bg-white/20"><Signal size={13} /> {quality === 'auto' ? `Auto · ${QUALITY_NAMES[level]}` : QUALITY_NAMES[quality]}</Tap>
          <button onClick={onClose} aria-label="Close"><X size={22} className="text-slate-300" /></button>
        </div>
      ) : (
        <div className="flex items-center gap-1 border-b border-white/10 bg-[#1a1a22] px-2 py-1.5 text-white">
          <Tap onClick={() => send({ op: 'back' })} aria-label="Back" className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10"><ArrowLeft size={16} /></Tap>
          <Tap onClick={() => send({ op: 'forward' })} aria-label="Forward" className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10"><ArrowRight size={16} /></Tap>
          <Tap onClick={() => send({ op: 'reload' })} aria-label="Reload" className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10"><RotateCw size={15} /></Tap>
          <form className="min-w-0 flex-1" onSubmit={(e) => { e.preventDefault(); if (addr.trim()) { send({ op: 'go', url: addr.trim() }); editingRef.current = false; setEditing(false); e.target.querySelector('input').blur(); } }}>
            <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-950 px-3 py-1.5">
              {frame && frame.url && /^https:/i.test(frame.url) ? <Lock size={12} className="shrink-0 text-emerald-400" /> : <Globe size={12} className="shrink-0 text-slate-500" />}
              <input value={editing ? addr : (frame && frame.open ? (frame.url || '') : '')} onFocus={(e) => { editingRef.current = true; setEditing(true); e.target.select(); }} onBlur={() => { editingRef.current = false; setEditing(false); if (frame && frame.url) setAddr(frame.url); }} onChange={(e) => setAddr(e.target.value)} placeholder="Search or type a web address" autoCapitalize="off" autoCorrect="off" spellCheck={false} className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-slate-600" />
            </div>
          </form>
          <Tap onClick={() => { const n = !pad; setPad(n); try { localStorage.setItem('dw-pad', n ? '1' : '0'); } catch { /* ignore */ } }} aria-label={pad ? 'Switch to tap mode' : 'Switch to mouse mode'} className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold ${pad ? 'bg-violet-600 text-white' : 'bg-white/10 text-slate-200 hover:bg-white/20'}`}>{pad ? <Mouse size={14} /> : <MousePointerClick size={14} />} {pad ? 'Mouse' : 'Tap'}</Tap>
          <Tap onClick={() => { const order = ['auto', 0, 1, 2, 3]; const next = order[(order.indexOf(quality) + 1) % order.length]; setQuality(next); try { localStorage.setItem('dw-quality', String(next)); } catch { /* ignore */ } live.current && live.current.setQuality(next); }} aria-label="Picture quality" className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-white/10 px-2 text-[11px] font-semibold text-slate-200 hover:bg-white/20"><Signal size={12} /> {quality === 'auto' ? 'Auto' : QUALITY_NAMES[quality]}</Tap>
          {onDone && <Tap onClick={onDone} className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-500"><Check size={14} /> Done</Tap>}
          <button onClick={onClose} aria-label="Close" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-white/10"><X size={18} className="text-slate-300" /></button>
        </div>
      )}
      {reason && <p className="border-b border-amber-400/20 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-100">{reason}</p>}
      <div ref={stageRef} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black text-white">
        {!frame && !err && <div className="flex flex-col items-center gap-2 px-6 text-center text-sm text-slate-300"><span className="flex items-center gap-2"><Spinner size={18} /> {isScreen ? 'Connecting to the screen...' : 'Opening the browser...'}</span>{slow && (
          <div className="mt-1 max-w-xs space-y-2 text-xs text-slate-400">
            {!dev && <p>Taking longer than usual. Checking the computer...</p>}
            {dev && !dev.online && <p>{dev.name} looks switched off or disconnected. Turn it on, make sure the Cogni helper is running, then open this again.</p>}
            {dev && dev.online && older(dev.agentVersion, NEEDS) && (<><p>The Cogni helper on {dev.name} is out of date{dev.agentVersion ? ` (version ${dev.agentVersion})` : ''}. The live view needs version {NEEDS} or newer.</p>{dev.caps && dev.caps.shell ? <Tap onClick={updateNow} disabled={updating} className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{updating ? 'Updating...' : 'Update it now'}</Tap> : <p>Restart Dwenlite on that computer and it will update itself within a minute.</p>}</>)}
            {dev && dev.online && !older(dev.agentVersion, NEEDS) && !(dev.caps && dev.caps.gui) && <p>This computer is not allowed to share its screen and browser. Turn on screen and keyboard control for it in Your computers, then open this again.</p>}
            {dev && dev.online && !older(dev.agentVersion, NEEDS) && dev.caps && dev.caps.gui && <p>The computer is up to date and online, but no pictures are coming. Close this and open it again in a moment.</p>}
          </div>)}</div>}
        {err && <p className="max-w-xs p-6 text-center text-sm text-slate-300">{err}</p>}
        {frame && !frame.open && !err && <p className="max-w-xs p-6 text-center text-sm text-slate-300">{isScreen ? (frame.error ? 'The screen could not be shown.' : 'The screen is not available right now.') : 'Nothing is open in the browser right now. Type a web address above, or wait for the assistant to open a page.'}</p>}
        {showing && <img ref={imgRef} src={frame.src || `data:image/jpeg;base64,${frame.image}`} alt={isScreen ? 'The screen' : 'The browser'} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e) => { drag.current = null; pads.current.delete(e.pointerId); }} onWheel={wheel} className="h-full w-full select-none object-contain" style={{ touchAction: 'none', cursor: isScreen ? 'default' : 'pointer' }} draggable={false} />}
        {link === 'reconnecting' && <div className="pointer-events-none absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full bg-amber-500/90 px-3 py-1 text-xs font-semibold text-black"><WifiOff size={13} /> Weak signal. Reconnecting...</div>}
        {lowNote && link !== 'reconnecting' && <div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-[11px] text-slate-200">{lowNote}</div>}
        {ping && <span key={ping.k} className="pointer-events-none fixed z-30 h-9 w-9 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full border-2" style={{ left: ping.x, top: ping.y, borderColor: ping.right ? '#f59e0b' : '#34d399' }} />}
        {pp && <svg className="pointer-events-none fixed z-30" width="26" height="26" viewBox="0 0 26 26" style={{ left: pp.x + cur.u * pp.w - 13, top: pp.y + cur.v * pp.h - 13 }}><circle cx="13" cy="13" r="9" fill="none" stroke="#000" strokeOpacity=".55" strokeWidth="4" /><circle cx="13" cy="13" r="9" fill="none" stroke={dragLock ? '#f59e0b' : '#a78bfa'} strokeWidth="2" /><circle cx="13" cy="13" r="1.8" fill={dragLock ? '#f59e0b' : '#a78bfa'} /></svg>}
        {(!isScreen || control) && <textarea ref={typeRef} defaultValue={SENT} onKeyDown={onKeyDown} onInput={onInput} onPaste={onPaste} onCompositionStart={() => { composing.current = true; }} onCompositionEnd={onCompEnd} aria-label="Type into the page" autoCapitalize="off" autoCorrect="off" spellCheck={false} className="pointer-events-none absolute bottom-0 left-0 h-6 w-6 opacity-0" />}
      </div>
      {usePad && (
        <div className="flex flex-nowrap gap-1.5 overflow-x-auto overscroll-x-contain border-t border-white/10 bg-[#1a1a22] px-2 pt-1.5 text-xs text-white [&>*]:shrink-0" style={{ touchAction: 'pan-x' }}>
          <Tap onClick={() => clickAt('left', 1)} className="shrink-0 rounded-lg bg-violet-600 px-4 py-2 font-semibold">Left click</Tap>
          <Tap onClick={() => clickAt('right', 1)} className="shrink-0 rounded-lg bg-white/15 px-4 py-2 font-semibold">Right click</Tap>
          <Tap onClick={() => clickAt('left', 2)} className="shrink-0 rounded-lg bg-white/15 px-3 py-2 font-semibold">Double</Tap>
          <Tap onClick={() => { setDragLock((d) => !d); toast(dragLock ? 'Drag off' : 'Drag on: moving your finger now drags or selects', { duration: 1600 }); }} className={`flex shrink-0 items-center gap-1 rounded-lg px-3 py-2 font-semibold ${dragLock ? 'bg-amber-500 text-black' : 'bg-white/15'}`}><Move size={13} /> Drag</Tap>
          <Tap onClick={() => send({ op: 'wheel', dy: -420 })} className="shrink-0 rounded-lg bg-white/15 px-3 py-2 font-semibold">Scroll ↑</Tap>
          <Tap onClick={() => send({ op: 'wheel', dy: 420 })} className="shrink-0 rounded-lg bg-white/15 px-3 py-2 font-semibold">Scroll ↓</Tap>
        </div>
      )}
      {isScreen && control && (
        <div className="flex flex-nowrap gap-1.5 overflow-x-auto overscroll-x-contain border-t border-white/10 bg-[#1a1a22] px-2 py-1.5 text-xs text-white [&>*]:shrink-0" style={{ touchAction: 'pan-x' }}>
          {[['Esc', 'escape'], ['Tab', 'tab'], ['Enter', 'enter'], ['⌫', 'backspace'], ['Del', 'delete'], ['←', 'left'], ['↑', 'up'], ['↓', 'down'], ['→', 'right'], ['Ctrl+A', 'ctrl+a'], ['Ctrl+C', 'ctrl+c'], ['Ctrl+V', 'ctrl+v'], ['Ctrl+Z', 'ctrl+z'], ['Ctrl+S', 'ctrl+s'], ['F5', 'f5']].map(([l, k]) => (
            <Tap key={k} onClick={() => send({ op: 'key', key: k })} className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1.5 font-semibold hover:bg-white/20">{l}</Tap>
          ))}
          <span className="ml-1 shrink-0 self-center text-[10px] text-slate-500">{pad ? 'Slide = move the pointer · tap = click · tap and slide = drag · two fingers = scroll · hold = right-click' : 'Tap = click · tap twice = double-click · hold = right-click · drag = scroll'}</span>
        </div>
      )}
    </div>, document.body);
}
