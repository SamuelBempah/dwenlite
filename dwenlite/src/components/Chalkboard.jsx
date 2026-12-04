import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

// The Teacher's chalkboard. The AI sends a short list of items ([BOARD]{"items":[...]}[/BOARD]); each one is
// drawn on the board while the matching sentence is spoken. Items are plain data (never code or images), so a
// bad reply can only ever produce a plainer board.

const COLORS = { white: '#f4f1e8', yellow: '#fde68a', green: '#86efac', red: '#fca5a5', blue: '#93c5fd', pink: '#f9a8d4' };
const col = (c) => COLORS[c] || COLORS.white;
const str = (v, n = 90) => String(v == null ? '' : v).replace(/[<>]/g, '').slice(0, n);
const list = (v, n = 6) => (Array.isArray(v) ? v.slice(0, n).map((x) => str(x, 60)).filter(Boolean) : []);
const FONT = "'Caveat','Segoe Print','Comic Sans MS','Bradley Hand',cursive";

export function parseBoard(raw) {
  const m = String(raw || '').match(/\[BOARD\]([\s\S]*?)\[\/BOARD\]/);
  if (!m) return null;
  let j;
  try { j = JSON.parse(m[1].replace(/```(?:json)?/g, '').trim()); } catch { return null; }
  const src = Array.isArray(j) ? j : j && j.items;
  if (!Array.isArray(src)) return null;
  const items = [];
  src.slice(0, 8).forEach((it, i) => {
    if (!it || typeof it !== 'object') return;
    const s = Math.max(1, Math.min(30, Math.round(Number(it.s)) || i + 1));
    const base = { s, c: str(it.c, 8) };
    switch (it.t) {
      case 'title': case 'line': case 'formula': case 'takeaway':
        if (str(it.x)) items.push({ ...base, t: it.t, x: str(it.x) });
        break;
      case 'list': { const l = list(it.items); if (l.length) items.push({ ...base, t: 'list', items: l }); break; }
      case 'flow': { const l = list(it.steps, 5); if (l.length >= 2) items.push({ ...base, t: 'flow', steps: l }); break; }
      case 'bars': {
        const rows = (Array.isArray(it.rows) ? it.rows : []).slice(0, 6).map((r) => ({ l: str(r && r.l, 18), v: Number(r && r.v) })).filter((r) => r.l && isFinite(r.v) && r.v >= 0);
        if (rows.length >= 2) items.push({ ...base, t: 'bars', rows });
        break;
      }
      case 'numline': {
        const from = Number(it.from); const to = Number(it.to);
        if (isFinite(from) && isFinite(to) && to > from && to - from <= 40) items.push({ ...base, t: 'numline', from, to, mark: (Array.isArray(it.mark) ? it.mark : []).map(Number).filter((n) => isFinite(n) && n >= from && n <= to).slice(0, 5) });
        break;
      }
      case 'compare': {
        const a = it.a || {}; const b = it.b || {};
        if (str(a.h) && str(b.h)) items.push({ ...base, t: 'compare', a: { h: str(a.h, 30), items: list(a.items, 4) }, b: { h: str(b.h, 30), items: list(b.items, 4) } });
        break;
      }
      default: break;
    }
  });
  return items.length ? items : null;
}

const write = (delay = 0) => ({ initial: { opacity: 0, y: 8, filter: 'blur(4px)' }, animate: { opacity: 1, y: 0, filter: 'blur(0px)' }, transition: { duration: 0.6, delay, ease: 'easeOut' } });
const draw = (delay = 0, d = 0.7) => ({ initial: { pathLength: 0, opacity: 0 }, animate: { pathLength: 1, opacity: 1 }, transition: { duration: d, delay, ease: 'easeInOut' } });

function Item({ it }) {
  const color = col(it.c);
  const text = { fontFamily: FONT, color };
  switch (it.t) {
    case 'title':
      return <motion.div {...write()} className="text-center text-3xl md:text-5xl font-bold" style={{ ...text, color: it.c ? color : COLORS.yellow, textDecoration: 'underline', textDecorationStyle: 'wavy', textUnderlineOffset: 8, textDecorationThickness: 2 }}>{it.x}</motion.div>;
    case 'line':
      return <motion.div {...write()} className="text-xl md:text-3xl leading-tight" style={text}>{it.x}</motion.div>;
    case 'formula':
      return <motion.div {...write()} className="mx-auto text-2xl md:text-4xl font-bold px-5 py-2 rounded-xl border-2 border-dashed" style={{ ...text, color: it.c ? color : COLORS.yellow, borderColor: it.c ? color : COLORS.yellow }}>{it.x}</motion.div>;
    case 'takeaway':
      return <motion.div {...write()} className="mx-auto text-xl md:text-3xl px-5 py-2 rounded-xl" style={{ ...text, color: '#14201a', background: COLORS.green }}>⭐ {it.x}</motion.div>;
    case 'list':
      return (
        <ul className="space-y-1">
          {it.items.map((x, i) => (
            <motion.li key={i} {...write(i * 0.45)} className="text-xl md:text-3xl flex gap-2" style={text}><span style={{ color: COLORS.yellow }}>•</span>{x}</motion.li>
          ))}
        </ul>
      );
    case 'flow':
      return (
        <div className="flex flex-wrap items-center justify-center gap-y-3">
          {it.steps.map((x, i) => (
            <React.Fragment key={i}>
              <motion.div {...write(i * 0.5)} className="px-3 py-1.5 rounded-lg border-2 text-lg md:text-2xl text-center max-w-[9rem]" style={{ ...text, borderColor: color }}>{x}</motion.div>
              {i < it.steps.length - 1 && (
                <svg width="46" height="24" viewBox="0 0 46 24" className="shrink-0">
                  <motion.path d="M2 12 H38 M30 4 L40 12 L30 20" fill="none" stroke={COLORS.yellow} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" {...draw(i * 0.5 + 0.3, 0.5)} />
                </svg>
              )}
            </React.Fragment>
          ))}
        </div>
      );
    case 'bars': {
      const max = Math.max(...it.rows.map((r) => r.v), 1);
      return (
        <div className="flex items-end justify-center gap-4 h-36 md:h-44">
          {it.rows.map((r, i) => (
            <div key={i} className="flex flex-col items-center justify-end h-full">
              <motion.span {...write(i * 0.35 + 0.5)} className="text-lg md:text-2xl" style={{ ...text, color: COLORS.yellow }}>{r.v}</motion.span>
              <motion.div initial={{ height: 0 }} animate={{ height: `${Math.max(6, (r.v / max) * 78)}%` }} transition={{ duration: 0.7, delay: i * 0.35, ease: 'easeOut' }}
                className="w-9 md:w-12 rounded-t-md" style={{ background: [COLORS.blue, COLORS.pink, COLORS.green, COLORS.yellow, COLORS.red, COLORS.white][i % 6], opacity: 0.9 }} />
              <span className="text-base md:text-xl mt-1 max-w-[5rem] text-center leading-tight" style={text}>{r.l}</span>
            </div>
          ))}
        </div>
      );
    }
    case 'numline': {
      const W = 520; const pad = 24; const n = it.to - it.from;
      const x = (v) => pad + ((v - it.from) / n) * (W - pad * 2);
      const step = n > 12 ? Math.ceil(n / 12) : 1;
      const ticks = []; for (let v = it.from; v <= it.to; v += step) ticks.push(v);
      return (
        <svg viewBox={`0 0 ${W} 80`} className="w-full max-w-xl mx-auto">
          <motion.path d={`M${pad - 10} 40 H${W - pad + 10}`} stroke={COLORS.white} strokeWidth="3" strokeLinecap="round" {...draw(0, 0.8)} />
          {ticks.map((v, i) => (
            <g key={v}>
              <motion.path d={`M${x(v)} 32 V48`} stroke={COLORS.white} strokeWidth="2.5" {...draw(0.4 + i * 0.05, 0.3)} />
              <motion.text x={x(v)} y="72" textAnchor="middle" fontSize="20" fill={COLORS.white} style={{ fontFamily: FONT }} {...write(0.6 + i * 0.05)}>{v}</motion.text>
            </g>
          ))}
          {it.mark.map((v, i) => (
            <motion.circle key={`m${v}`} cx={x(v)} cy="40" r="9" fill={COLORS.yellow} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', delay: 1 + i * 0.5 }} style={{ transformOrigin: `${x(v)}px 40px` }} />
          ))}
        </svg>
      );
    }
    case 'compare':
      return (
        <div className="grid grid-cols-2 gap-6">
          {[it.a, it.b].map((side, k) => (
            <motion.div key={k} {...write(k * 0.6)} className="rounded-xl border-2 p-3" style={{ borderColor: k ? COLORS.pink : COLORS.blue }}>
              <div className="text-xl md:text-3xl font-bold mb-1" style={{ ...text, color: k ? COLORS.pink : COLORS.blue }}>{side.h}</div>
              {side.items.map((x, i) => <div key={i} className="text-lg md:text-2xl leading-tight" style={text}>• {x}</div>)}
            </motion.div>
          ))}
        </div>
      );
    default: return null;
  }
}

// The board fades in, the items appear as the Teacher gets to them, and the stick taps the newest one.
export default function Chalkboard({ items, show, spoken, speaking }) {
  useEffect(() => { // chalk handwriting font, loaded once
    if (document.getElementById('chalk-font')) return;
    const l = document.createElement('link'); l.id = 'chalk-font'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&display=swap';
    document.head.appendChild(l);
  }, []);
  let k = 0; // items appear in order, as far as the Teacher has got
  if (items) { if (!speaking) k = items.length; else while (k < items.length && items[k].s <= spoken) k++; }
  const visible = items ? items.slice(0, k) : [];
  return (
    <AnimatePresence>
      {show && items && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.6 }}
          className="absolute inset-x-2 md:inset-x-6 top-2 bottom-20 z-0 rounded-2xl overflow-hidden pointer-events-none"
          style={{ background: 'radial-gradient(ellipse at 30% 20%, #2f4a3d 0%, #1f3329 70%, #182820 100%)', border: '10px solid #6b4a2b', boxShadow: 'inset 0 0 60px rgba(0,0,0,0.55), 0 10px 40px rgba(0,0,0,0.6)' }}
        >
          <div className="absolute inset-0 opacity-[0.08]" style={{ background: 'repeating-linear-gradient(115deg, #fff 0 1px, transparent 1px 7px)' }} />
          <div className="relative h-full overflow-hidden pl-[22%] md:pl-[18%] pr-4 md:pr-8 py-4 md:py-6 flex flex-col justify-start gap-3 md:gap-4">
            {visible.map((it, i) => <Item key={i} it={it} />)}
          </div>
          <div className="absolute bottom-0 inset-x-0 h-3 bg-[#7c5a36]" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
