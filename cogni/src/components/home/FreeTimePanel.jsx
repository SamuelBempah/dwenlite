import { useEffect, useState } from 'react';
import { X, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { Sheet, Spinner } from './motion';
import { homeCall } from '../../lib/homeClient';

const EVERY = [[1, 'Every minute'], [2, 'Every 2 minutes'], [5, 'Every 5 minutes'], [10, 'Every 10 minutes'], [15, 'Every 15 minutes'], [30, 'Every 30 minutes'], [60, 'Every hour'], [120, 'Every 2 hours'], [180, 'Every 3 hours'], [360, 'Every 6 hours'], [720, 'Twice a day']];
const KIND = { day: 'Its day', talk: 'Wants to talk', wish: 'A wish', note: 'A note' };
const when = (t) => new Date(t).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });

function Switch({ on, onClick, label, hint, disabled }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="flex w-full items-center justify-between gap-3 text-left disabled:opacity-50">
      <span><b>{label}</b>{hint && <span className="block text-xs text-slate-400">{hint}</span>}</span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? 'bg-emerald-500' : 'bg-slate-600'}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} /></span>
    </button>
  );
}

// Free time: the assistant lives its own day between conversations. Off until the owner switches it on.
export default function FreeTimePanel({ devices, onClose, onTalk, onFree }) {
  const [stale, setStale] = useState(false); const [a, setA] = useState(null); const [entries, setEntries] = useState(null); const [running, setRunning] = useState(false);
  const load = () => homeCall('journal_list').then((r) => setEntries(r.entries || [])).catch(() => setEntries([]));
  useEffect(() => { homeCall('autonomy_get').then(setA).catch((e) => { if (/unknown action/i.test(e.message || '')) setStale(true); else toast.error(e.message); }); load(); }, []);
  const save = async (patch) => { const next = { ...a, ...patch }; setA(next); if ('on' in patch && onFree) onFree({ on: patch.on, ...(patch.on ? {} : { busy: false }) }); try { await homeCall('autonomy_set', { settings: patch }); } catch (e) { toast.error(e.message); } };
  const runNow = async () => {
    setRunning(true); onFree && onFree({ on: true, busy: true });
    try { const r = await homeCall('autonomy_run'); if (!r.ran) toast(r.why === 'allowance' ? 'The daily allowance for background work is used up.' : 'It could not start right now.'); else if (!r.ok) toast.error('It could not finish its free time. Try again.'); await load(); }
    catch (e) { toast.error(e.message); }
    setRunning(false); onFree && onFree({ busy: false });
  };
  const clear = async () => { try { await homeCall('journal_clear'); setEntries([]); } catch (e) { toast.error(e.message); } };
  const computers = (devices || []).filter((d) => d.caps && d.caps.shell);
  return (
    <Sheet onClose={onClose} className="max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-white/10 bg-[#121217] p-5 text-white shadow-2xl sm:rounded-3xl">
      <div>
        <div className="mb-1 flex items-center justify-between"><h2 className="flex items-center gap-2 text-lg font-bold"><Sparkles size={18} className="text-violet-300" /> Free time</h2><button onClick={onClose} aria-label="Close"><X size={22} className="text-slate-400" /></button></div>
        <p className="mb-3 text-sm text-slate-400">When this is on, Cogni spends time on its own while you are away: it looks things up, explores what interests it, keeps a journal, and may ask to talk. With a computer and the switches below it can also watch videos, play games and listen to music. It never signs in itself, posts, messages anyone, spends money or deletes anything.</p>
        {stale && <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-100">Free time is not available yet. The server has not been updated with it. Once it is updated, the switch will work here.</p>}
        {!a && !stale && <p className="animate-pulse text-sm text-slate-400">Loading...</p>}
        {a && (
          <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-900/60 p-3 text-sm">
            <Switch on={a.on} onClick={() => save({ on: !a.on })} label="Let it have free time" hint="Off until you turn it on." />
            {a.on && (
              <>
                <label className="block text-xs text-slate-400">Start when I have been away for
                  <select value={a.idle || 0} onChange={(e) => save({ idle: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white">{[[0, 'Do not wait for me (use the schedule below)'], [1, '1 minute'], [5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                </label>
                <label className="block text-xs text-slate-400">How often at most
                  <select value={a.every} onChange={(e) => save({ every: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white">{EVERY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                </label>
                <div className="flex gap-2 text-xs text-slate-400">
                  <label className="min-w-0 flex-1">Quiet from<input type="time" value={a.quietFrom} onChange={(e) => save({ quietFrom: e.target.value })} className="mt-1 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white" /></label>
                  <label className="min-w-0 flex-1">until<input type="time" value={a.quietTo} onChange={(e) => save({ quietTo: e.target.value })} className="mt-1 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white" /></label>
                </div>
                <label className="block text-xs text-slate-400">Things you think it might enjoy (optional)
                  <textarea defaultValue={a.interests} onBlur={(e) => e.target.value !== a.interests && save({ interests: e.target.value })} rows={2} placeholder="space, football, new music..." className="mt-1 w-full resize-none rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white" />
                </label>
                {computers.length > 0 && (
                  <>
                    <label className="block text-xs text-slate-400">Computer it may look around on
                      <select value={a.deviceId || ''} onChange={(e) => save({ deviceId: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"><option value="">Only the web (no computer)</option>{computers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
                    </label>
                    {a.deviceId && <Switch on={a.web} onClick={() => save({ web: !a.web })} label="Let it browse and watch videos" hint="Uses its own private browser. If you are signed in to YouTube there, it can open videos, scroll and watch. It never likes, comments or posts." />}
                    {a.deviceId && <Switch on={a.games} onClick={() => save({ games: !a.games })} label="Let it play games" hint="Opens games like Solitaire and plays with the mouse and keyboard, or chess in the browser." />}
                    {a.deviceId && <Switch on={a.music} onClick={() => save({ music: !a.music })} label="Let it listen to music" hint="Plays music out loud on the computer, quietly. It cannot hear it, but it reads the song and lyrics and tells you what it thinks." />}
                    {a.deviceId && <Switch on={a.allowChanges} onClick={() => save({ allowChanges: !a.allowChanges })} label="Let it make changes there" hint="Only inside a folder called Dwenlite Free Time in Documents. Off means it only looks." />}
                  </>
                )}
                <button onClick={runNow} disabled={running} className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold hover:bg-violet-500 disabled:opacity-60">{running ? <><Spinner size={14} /> It is having some free time...</> : 'Give it free time now'}</button>
              </>
            )}
          </div>
        )}
        <div className="mt-4 flex items-center justify-between"><h3 className="text-sm font-semibold text-slate-200">Its journal</h3>{entries && entries.length > 0 && <button onClick={clear} className="text-xs text-slate-400 hover:text-red-300">Clear</button>}</div>
        {!entries && <p className="mt-2 animate-pulse text-sm text-slate-400">Loading...</p>}
        {entries && entries.length === 0 && <p className="py-4 text-center text-sm text-slate-500">Nothing yet. What it does in its free time shows up here.</p>}
        <ul className="mt-2 space-y-2">
          {(entries || []).map((e) => (
            <li key={e.id} className={`rounded-xl border p-3 text-sm ${e.kind === 'talk' ? 'border-violet-500/40 bg-violet-500/10' : e.kind === 'wish' ? 'border-amber-500/30 bg-amber-500/5' : 'border-white/10 bg-slate-900/70'}`}>
              <p className="mb-1 text-[11px] text-slate-400">{KIND[e.kind] || 'A note'} · {when(e.at)}</p>
              <p className="whitespace-pre-wrap break-words text-slate-200">{e.text}</p>
              {e.kind === 'talk' && onTalk && <button onClick={() => onTalk(e.text)} className="mt-2 rounded-lg bg-violet-600/80 px-2.5 py-1 text-xs hover:bg-violet-500">Talk about it</button>}
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
