import { useCallback, useEffect, useRef, useState } from 'react';
import { Gauge } from 'lucide-react';
import { homeCall } from '../../lib/homeClient';

const left = (t) => { const m = Math.max(1, Math.round((t - Date.now()) / 60000)); return m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`; };

// How much of the free allowance is used. It refills every few hours; after that, G coins keep it going (only when the person agrees).
export default function UsageBar({ refreshKey }) {
  const [u, setU] = useState(null); const [open, setOpen] = useState(false); const [top, setTop] = useState(64); const box = useRef(null);
  const load = useCallback(() => homeCall('usage_get').then(setU).catch(() => {}), []);
  useEffect(() => { load(); const t = setInterval(load, refreshKey ? 4000 : 30000); return () => clearInterval(t); }, [load, refreshKey]); // quicker while a task is running
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close); return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  if (!u || u.unlimited) return null;
  const pct = Math.min(100, Math.round(((u.limit - u.freeLeft) / u.limit) * 100));
  const color = pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-amber-400' : 'bg-violet-500';
  const toggleAuto = async () => { const next = !u.autoCoins; setU({ ...u, autoCoins: next }); try { await homeCall('usage_set', { autoCoins: next }); } catch { load(); } };
  return (
    <div ref={box} className="relative shrink-0">
      <button type="button" onClick={() => { if (box.current) setTop(Math.round(box.current.getBoundingClientRect().bottom) + 8); setOpen((o) => !o); load(); }} aria-label={`Usage, ${pct}% used`} title="Usage" className="flex items-center gap-2 rounded-full border border-white/10 bg-slate-800/70 px-3 py-1.5 hover:border-violet-500/50">
        <Gauge size={14} className="text-slate-300" />
        <span className="block h-2 w-10 overflow-hidden rounded-full bg-slate-700 sm:w-16"><span className={`block h-full rounded-full transition-[width] duration-500 ${color}`} style={{ width: `${Math.max(pct, 3)}%` }} /></span>
      </button>
      {open && (
        <div style={{ top }} className="fixed inset-x-3 z-50 max-h-[80dvh] overflow-y-auto rounded-2xl border border-white/10 bg-[#17171f] p-3 text-xs text-slate-300 shadow-2xl sm:inset-x-auto sm:right-4 sm:w-72">
          <p className="mb-1 text-sm font-semibold text-white">{pct}% of your free allowance used</p>
          <p>{pct >= 100 ? 'Used up. ' : ''}Refills in {left(u.resetsAt)}.</p>
          <p className="mt-1">You have <b className="text-white">{u.coins}</b> G coins{u.credit > 0 ? ` and a little left over from coins you already used` : ''}.</p>
          <button type="button" onClick={toggleAuto} className="mt-2 flex w-full items-center justify-between gap-2 text-left">
            <span>Use G coins automatically when the allowance runs out</span>
            <span className={`relative h-5 w-9 shrink-0 rounded-full ${u.autoCoins ? 'bg-emerald-500' : 'bg-slate-600'}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${u.autoCoins ? 'left-[18px]' : 'left-0.5'}`} /></span>
          </button>
          <div className="mt-2 rounded-lg bg-slate-900/80 p-2 font-mono text-[11px] text-slate-200">
            <p>G coins used today: <b>{Number(u.coinsUsedToday || 0).toFixed(2)}</b></p>
            <p>G coins used in total: <b>{Number(u.coinsUsedTotal || 0).toFixed(2)}</b></p>
            <p className="text-slate-400">Coins taken from your balance: {u.coinsTaken || 0}</p>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Off means it asks you first. Free time never uses coins.</p>
          <a href="https://www.dwenlite.space/buy-coins" target="_blank" rel="noreferrer" className="mt-2 inline-block text-violet-300 hover:underline">Get more coins</a>
        </div>
      )}
    </div>
  );
}
