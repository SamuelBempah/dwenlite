import { Check, Clock, X } from 'lucide-react';
import DwenLogo from './DwenLogo';
import { Appear, Spinner } from './motion';
import { plainText } from '../../lib/homePlain';

// Waiting for something slow (a download, an install, a build). The computer watches it, and the task carries on by itself.
export default function WatchCard({ item }) {
  const waiting = item.state === 'waiting';
  return (
    <Appear className={`my-1.5 max-w-full rounded-2xl border px-3 py-2 text-sm ${waiting ? 'border-sky-400/30 bg-sky-500/10' : 'border-white/10 bg-slate-900/70'}`}>
      <div className="flex items-center gap-2.5">
        <DwenLogo size={26} working={waiting} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-slate-100">{waiting ? 'Waiting: ' : item.state === 'met' ? 'Done waiting: ' : item.state === 'error' ? 'Could not wait: ' : 'Stopped waiting: '}{plainText(item.note)}</p>
          <p className="truncate text-[11px] text-slate-500">{waiting ? `${item.deviceName ? item.deviceName + ' is watching it. ' : ''}It carries on when it is finished.` : item.state === 'timeout' ? 'It took longer than expected.' : item.deviceName || ''}</p>
        </div>
        {waiting ? <Clock size={15} className="shrink-0 text-sky-300" /> : item.state === 'met' ? <Check size={15} className="shrink-0 text-emerald-400" /> : <X size={15} className="shrink-0 text-amber-300" />}
        {waiting && <Spinner size={15} className="shrink-0 text-sky-300" />}
      </div>
    </Appear>
  );
}
