import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

// The Teacher's chalkboard. The AI sends a short list of items ([BOARD]{"items":[...]}[/BOARD]); each one is
// drawn on the board while the matching sentence is spoken. Items are plain data (never code or images), so a
// bad reply can only ever produce a plainer board.

const COLORS = { white: '#f4f1e8', yellow: '#fde68a', green: '#86efac', red: '#fca5a5', blue: '#93c5fd', pink: '#f9a8d4' };
const col = (c) => COLORS[c] || COLORS.white;
const str = (v, n = 90) => String(v == null ? '' : v).replace(/[<>]/g, '').slice(0, n);
const list = (v, n = 6) => (Array.isArray(v) ? v.slice(0, n).map((x) => str(x, 60)).filter(Boolean) : []);
const icon = (v, d) => { const x = String(v || '').trim().slice(0, 4); return /\p{Extended_Pictographic}/u.test(x) ? x : d; };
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
      case 'cycle': { const l = list(it.steps, 6); if (l.length >= 3) items.push({ ...base, t: 'cycle', steps: l, icon: icon(it.icon, '●') }); break; }
      case 'process': { const l = list(it.steps, 5); if (l.length >= 2) items.push({ ...base, t: 'process', steps: l, icon: icon(it.icon, '⚪') }); break; }
      case 'fill': { const v = Number(it.v); if (isFinite(v)) items.push({ ...base, t: 'fill', v: Math.max(0, Math.min(100, v)), l: str(it.l, 30) }); break; }
      case 'balance': items.push({ ...base, t: 'balance', l: str(it.l, 20) || 'A', r: str(it.r, 20) || 'B', tip: ['left', 'right'].includes(it.tip) ? it.tip : 'equal' }); break;
      case 'grow': {
        const from = Math.max(0, Math.min(10, Math.round(Number(it.from)) || 1)); const to = Math.max(0, Math.min(10, Math.round(Number(it.to)) || 0));
        items.push({ ...base, t: 'grow', from, to, l: str(it.l, 30), icon: icon(it.icon, '🌱') }); break;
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
    case 'cycle': {
      const n = it.steps.length; const R = 78; const cx = 170; const cy = 100;
      const pos = it.steps.map((_, i) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
      const K = 48; // the traveller follows the circle, not the straight lines between the stages
      const xs = Array.from({ length: K + 1 }, (_, i) => cx + R * Math.cos(-Math.PI / 2 + (i / K) * Math.PI * 2));
      const ys = Array.from({ length: K + 1 }, (_, i) => cy + R * Math.sin(-Math.PI / 2 + (i / K) * Math.PI * 2));
      return (
        <svg viewBox="0 0 340 200" className="w-full max-w-md mx-auto">
          <motion.circle cx={cx} cy={cy} r={R} fill="none" stroke={COLORS.white} strokeWidth="2.5" strokeDasharray="6 7" {...draw(0, 1.2)} />
          {pos.map((p, i) => (
            <motion.g key={i} {...write(0.3 + i * 0.35)}>
              <circle cx={p[0]} cy={p[1]} r="5" fill={COLORS.yellow} />
              <text x={p[0] + (p[0] > cx + 5 ? 10 : p[0] < cx - 5 ? -10 : 0)} y={p[1] + (p[1] < cy - 5 ? -12 : p[1] > cy + 5 ? 22 : 5)} textAnchor={p[0] > cx + 5 ? 'start' : p[0] < cx - 5 ? 'end' : 'middle'} fontSize="17" fill={color} style={{ fontFamily: FONT }}>{it.steps[i]}</text>
            </motion.g>
          ))}
          <motion.text fontSize="22" textAnchor="middle" dominantBaseline="central" initial={{ x: xs[0], y: ys[0], opacity: 0 }} animate={{ x: xs, y: ys, opacity: 1 }}
            transition={{ x: { duration: 2 * n, repeat: Infinity, ease: 'linear', delay: 0.8 }, y: { duration: 2 * n, repeat: Infinity, ease: 'linear', delay: 0.8 }, opacity: { delay: 0.8 } }}>{it.icon}</motion.text>
        </svg>
      );
    }
    case 'process': {
      const n = it.steps.length; const W = 520; const xs = it.steps.map((_, i) => 50 + (i * (W - 100)) / (n - 1));
      return (
        <svg viewBox={`0 0 ${W} 90`} className="w-full max-w-xl mx-auto">
          <motion.path d={`M${xs[0]} 40 H${xs[n - 1]}`} stroke={COLORS.white} strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" {...draw(0, 0.9)} />
          {xs.map((x, i) => (
            <motion.g key={i} {...write(0.3 + i * 0.3)}>
              <circle cx={x} cy="40" r="7" fill={COLORS.yellow} />
              <text x={x} y="78" textAnchor="middle" fontSize="18" fill={color} style={{ fontFamily: FONT }}>{it.steps[i]}</text>
            </motion.g>
          ))}
          <motion.text fontSize="26" textAnchor="middle" dominantBaseline="central" y="22" initial={{ x: xs[0], opacity: 0 }} animate={{ x: xs, opacity: [0, 1, 1, 1, 0] }} transition={{ duration: 1.6 * n, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}>{it.icon}</motion.text>
        </svg>
      );
    }
    case 'fill': {
      const H = 110; const level = (it.v / 100) * H; const id = `fc${it.s}${Math.round(it.v)}`;
      return (
        <div className="flex items-center justify-center gap-4">
          <svg viewBox="0 0 90 130" className="h-32 md:h-40">
            <defs><clipPath id={id}><path d="M12 10 H78 L70 120 H20 Z" /></clipPath></defs>
            <g clipPath={`url(#${id})`}>
              <motion.rect x="0" width="90" fill={COLORS.blue} initial={{ y: 120, height: 0 }} animate={{ y: 120 - level, height: level }} transition={{ duration: 1.6, delay: 0.3, ease: 'easeOut' }} />
              <motion.path d="M-10 0 Q 5 -6 20 0 T 50 0 T 80 0 T 110 0 V 12 H -10 Z" fill={COLORS.blue} opacity="0.7" initial={{ y: 120 }} animate={{ y: [120 - level - 4, 120 - level + 2, 120 - level - 4], x: [0, -12, 0] }} transition={{ y: { duration: 2, repeat: Infinity, delay: 1.9 }, x: { duration: 2, repeat: Infinity, delay: 1.9 } }} />
            </g>
            <path d="M12 10 H78 L70 120 H20 Z" fill="none" stroke={COLORS.white} strokeWidth="3" strokeLinejoin="round" />
          </svg>
          <div><motion.div {...write(1.2)} className="text-4xl md:text-6xl font-bold" style={{ ...text, color: COLORS.yellow }}>{Math.round(it.v)}%</motion.div>{it.l && <div className="text-xl md:text-2xl" style={text}>{it.l}</div>}</div>
        </div>
      );
    }
    case 'balance': {
      const ang = it.tip === 'left' ? -12 : it.tip === 'right' ? 12 : 0;
      return (
        <svg viewBox="0 0 300 150" className="w-full max-w-sm mx-auto">
          <motion.path d="M150 140 V60 M120 140 H180" stroke={COLORS.white} strokeWidth="4" strokeLinecap="round" {...draw(0, 0.6)} />
          <motion.g style={{ transformOrigin: '150px 60px' }} initial={{ rotate: -ang * 2 || 10 }} animate={{ rotate: [(-ang * 2) || 10, ang, ang * 1.2, ang] }} transition={{ duration: 2, delay: 0.5, ease: 'easeOut' }}>
            <path d="M40 60 H260" stroke={COLORS.yellow} strokeWidth="5" strokeLinecap="round" />
            {[[40, it.l, COLORS.blue], [260, it.r, COLORS.pink]].map(([x, l, c]) => (
              <g key={x}><path d={`M${x} 60 L${x - 22} 100 H${x + 22} Z`} fill="none" stroke={c} strokeWidth="3" /><text x={x} y="122" textAnchor="middle" fontSize="19" fill={c} style={{ fontFamily: FONT }}>{l}</text></g>
            ))}
          </motion.g>
          <circle cx="150" cy="60" r="6" fill={COLORS.white} />
        </svg>
      );
    }
    case 'grow': {
      const n = Math.max(it.from, it.to, 1);
      return (
        <div className="flex flex-col items-center gap-1">
          <div className="flex items-end justify-center gap-1.5 h-14 md:h-20">
            {Array.from({ length: n }).map((_, i) => {
              const early = i < it.from; const lives = i < it.to;
              return <motion.span key={i} className="text-3xl md:text-5xl" initial={{ scale: 0, opacity: 0 }} animate={{ scale: lives ? 1 : 0.5, opacity: lives ? 1 : 0.25 }} transition={{ type: 'spring', delay: early ? i * 0.1 : 1.2 + (i - it.from) * 0.35 }}>{it.icon}</motion.span>;
            })}
          </div>
          <motion.div {...write(0.4)} className="text-xl md:text-2xl" style={text}>{it.l} {it.from} → {it.to}</motion.div>
        </div>
      );
    }
    default: return null;
  }
}

// The board fades in, the items appear as the Teacher gets to them, and the stick taps the newest one.
export default function Chalkboard({ items, show, spoken, speaking, boardId = 0 }) {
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
          {/* The writing stays until the Teacher moves on; then an eraser wipes it away and the next lesson is written */}
          <AnimatePresence>
            <motion.div
              key={boardId}
              className="absolute inset-0 pl-[22%] md:pl-[18%] pr-4 md:pr-8 py-4 md:py-6 flex flex-col justify-start gap-3 md:gap-4 overflow-hidden"
              initial={{ opacity: boardId ? 0 : 1 }} animate={{ opacity: 1, transition: { delay: boardId ? 0.9 : 0, duration: 0.3 } }}
              exit={{ clipPath: 'inset(0% 0% 0% 100%)', transition: { duration: 0.8, ease: 'easeInOut' } }}
            >
              {visible.map((it, i) => {
                const cur = speaking && i === visible.length - 1 && visible.length > 1; // the item being talked about glows
                return (
                  <motion.div key={i} animate={{ filter: cur ? ['drop-shadow(0 0 0px rgba(253,230,138,0))', 'drop-shadow(0 0 9px rgba(253,230,138,0.95))', 'drop-shadow(0 0 0px rgba(253,230,138,0))'] : 'drop-shadow(0 0 0px rgba(253,230,138,0))' }} transition={cur ? { duration: 1.8, repeat: Infinity, delay: 1 } : { duration: 0.4 }}>
                    <Item it={it} />
                  </motion.div>
                );
              })}
            </motion.div>
            {boardId > 0 && (
              <motion.div key={`eraser${boardId}`} className="absolute top-0 bottom-0 w-10 z-10"
                style={{ background: 'linear-gradient(90deg, rgba(220,215,200,0.0), rgba(220,215,200,0.55))', borderRight: '8px solid #cfc8b4' }}
                initial={{ left: '-4%', opacity: 1 }} animate={{ left: '-4%', opacity: 0 }}
                exit={{ left: '104%', opacity: [1, 1, 0], transition: { duration: 0.8, ease: 'easeInOut' } }} />
            )}
          </AnimatePresence>
          <div className="absolute bottom-0 inset-x-0 h-3 bg-[#7c5a36]" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
