import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import DwenLogo from './DwenLogo';
import { Appear, Spinner } from './motion';

const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// "Looking at your picture..." with a spinner and a timer that counts the seconds while it works.
export default function ReadingCard({ item }) {
  const working = item.state === 'working';
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!working) return undefined; const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, [working]);
  const took = working ? now - item.startedAt : (item.took || 0);
  return (
    <Appear className={`my-1.5 max-w-full rounded-2xl border px-3 py-2 text-sm ${item.state === 'error' ? 'border-red-500/30' : working ? 'border-violet-500/30' : 'border-emerald-500/20'} bg-slate-900/70`}>
      <div className="flex items-center gap-2.5">
        <DwenLogo size={26} working={working} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-slate-100">{working ? (item.total > 1 ? `Looking at picture ${item.n} of ${item.total}...` : 'Looking at your picture...') : item.state === 'error' ? (item.message || 'I could not read that picture.') : (item.total > 1 ? `Looked at picture ${item.n} of ${item.total}` : 'Looked at your picture')}</p>
          {working && <p className="text-[11px] text-slate-500">This can take a little while. You can keep waiting, or press Stop.</p>}
        </div>
        <span className="shrink-0 font-mono text-xs tabular-nums text-slate-400">{clock(took)}</span>
        {working ? <Spinner size={15} className="shrink-0 text-violet-300" /> : item.state === 'error' ? <X size={15} className="shrink-0 text-red-400" /> : <Check size={15} className="shrink-0 text-emerald-400" />}
      </div>
    </Appear>
  );
}
