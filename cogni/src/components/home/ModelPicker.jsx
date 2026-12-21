import { useEffect, useState } from 'react';
import { ChevronUp, X, Zap, Brain, Gauge, Sparkles, Crown } from 'lucide-react';
import { Sheet } from './motion';
import { homeCall } from '../../lib/homeClient';

const FALLBACK = {
  models: [{ id: 'quick', name: 'Cogni Quick', under: "Dwenlite's fast model", blurb: 'Fast answers for simple jobs', mult: 0.6 }, { id: 'standard', name: 'Cogni Standard', under: "Dwenlite's everyday model", blurb: 'A good balance for most things', mult: 1 }, { id: 'auto', name: 'Cogni Auto', under: 'Picks the right brain for each job', blurb: 'Everyday model for simple things, Claude Sonnet for code, games and apps. Best value', mult: 1.8 }, { id: 'pro', name: 'Cogni Pro', under: 'Claude Sonnet', blurb: 'Claude Sonnet all the way. Strongest for game and app development', mult: 9 }, { id: 'deep', name: 'Cogni Deep', under: "Dwenlite's reasoning model", blurb: 'Thinks before it acts. Best for hard, many-step jobs', mult: 3 }],
  efforts: [{ id: 'low', name: 'Low', blurb: 'Quickest. Fewest steps and checks', mult: 0.7 }, { id: 'medium', name: 'Medium', blurb: 'Normal care', mult: 1 }, { id: 'high', name: 'High', blurb: 'Checks its work and tries alternatives', mult: 1.8 }],
};
const ICON = { quick: Zap, standard: Gauge, auto: Sparkles, pro: Crown, deep: Brain };
export const costOf = (cat, model, effort) => { const m = cat.models.find((x) => x.id === model) || cat.models[1]; const e = cat.efforts.find((x) => x.id === effort) || cat.efforts[1]; return m.mult * e.mult; };
const fmtCost = (x) => (x < 0.95 ? `${x.toFixed(1)}×` : x < 1.05 ? '1×' : `${x.toFixed(1).replace(/\.0$/, '')}×`);

// Which brain does the work, and how hard it tries. Bigger choices use up the free allowance faster.
export function useModelCatalog() {
  const [cat, setCat] = useState(FALLBACK);
  useEffect(() => { homeCall('models_get').then((r) => { if (r && r.models && r.efforts) setCat(r); }).catch(() => {}); }, []);
  return cat;
}

export function ModelPill({ cat, model, effort, onClick }) {
  const m = cat.models.find((x) => x.id === model) || cat.models[1]; const e = cat.efforts.find((x) => x.id === effort) || cat.efforts[1];
  const c = costOf(cat, model, effort);
  return (
    <button type="button" onClick={onClick} aria-label="Choose the model and effort" className="mb-2 flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-slate-800/70 px-3 py-1.5 text-xs hover:border-violet-500/50">
      <span className="truncate font-semibold text-slate-100">{m.name}</span><span className="text-slate-500">·</span><span className="shrink-0 text-slate-300">{e.name} effort</span>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${c > 2 ? 'bg-amber-500/20 text-amber-200' : c < 0.95 ? 'bg-emerald-500/20 text-emerald-200' : 'bg-slate-700 text-slate-300'}`}>{fmtCost(c)} usage</span>
      <ChevronUp size={14} className="shrink-0 text-slate-400" />
    </button>
  );
}

export default function ModelPicker({ cat, model, effort, onChange, onClose, unlimited }) {
  const c = costOf(cat, model, effort);
  return (
    <Sheet onClose={onClose} className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 bg-[#121217] p-5 text-white shadow-2xl sm:rounded-3xl">
      <div>
        <div className="mb-1 flex items-center justify-between"><h2 className="text-lg font-bold">Model and effort</h2><button onClick={onClose} aria-label="Close"><X size={22} className="text-slate-400" /></button></div>
        <p className="mb-4 text-sm text-slate-400">Pick how it thinks and how hard it tries. Bigger choices are more capable and use your allowance faster.</p>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Model</p>
        <div className="space-y-2">
          {cat.models.map((m) => { const Ic = ICON[m.id] || Gauge; const on = m.id === model; return (
            <button key={m.id} type="button" onClick={() => onChange({ model: m.id })} className={`flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition ${on ? 'border-violet-400 bg-violet-500/15' : 'border-white/10 bg-slate-900/70 hover:border-white/25'}`}>
              <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${on ? 'bg-violet-600' : 'bg-slate-800'}`}><Ic size={18} /></span>
              <span className="min-w-0 flex-1"><span className="flex items-center gap-2"><b>{m.name}</b><span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">{fmtCost(m.mult)}</span></span><span className="block text-sm text-slate-300">{m.blurb}</span><span className="block text-xs text-slate-500">Runs on {m.under}</span></span>
            </button>); })}
        </div>
        <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-slate-500">Effort</p>
        <div className="grid grid-cols-3 gap-2">
          {cat.efforts.map((e) => { const on = e.id === effort; return (
            <button key={e.id} type="button" onClick={() => onChange({ effort: e.id })} className={`rounded-2xl border p-3 text-left transition ${on ? 'border-violet-400 bg-violet-500/15' : 'border-white/10 bg-slate-900/70 hover:border-white/25'}`}>
              <b className="block text-sm">{e.name}</b><span className="mt-0.5 block text-[11px] leading-snug text-slate-400">{e.blurb}</span><span className="mt-1 inline-block rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">{fmtCost(e.mult)}</span>
            </button>); })}
        </div>
        <div className={`mt-5 rounded-2xl border p-3 text-sm ${c > 2 ? 'border-amber-500/30 bg-amber-500/10 text-amber-100' : 'border-white/10 bg-slate-900/70 text-slate-300'}`}>
          This choice uses about <b>{fmtCost(c)}</b> of the usual allowance{c > 2 ? ', so your free allowance will go down much faster' : c < 0.95 ? ', so it will last longer' : ''}.{unlimited ? ' (You have no limit, so nothing is taken from you.)' : ''}
        </div>
      </div>
    </Sheet>
  );
}
