import { useEffect, useState } from 'react';
import { homeCall } from '../lib/homeClient';

const when = (t) => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// Admin only (the server checks): find a person by email, then add, remove or set their G coins. Every change is logged.
export default function AdminCoins() {
  const [email, setEmail] = useState(''); const [user, setUser] = useState(null); const [amount, setAmount] = useState(''); const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState({ type: '', text: '' }); const [rows, setRows] = useState([]);
  const loadLog = () => homeCall('admin_coin_log').then((r) => setRows(r.rows || [])).catch(() => {});
  useEffect(() => { loadLog(); }, []);
  const find = async (ev) => {
    ev && ev.preventDefault(); setBusy(true); setMsg({ type: '', text: '' }); setUser(null);
    try { setUser(await homeCall('admin_coin_find', { email })); } catch (e) { setMsg({ type: 'err', text: e.message }); } finally { setBusy(false); }
  };
  const change = async (mode, sign = 1) => {
    const n = Math.trunc(Number(amount)); if (!Number.isFinite(n) || n === 0 && mode !== 'set') { setMsg({ type: 'err', text: 'Enter a whole number of coins.' }); return; }
    setBusy(true); setMsg({ type: '', text: '' });
    try { const r = await homeCall('admin_coin_change', { uid: user.uid, mode, amount: mode === 'set' ? n : sign * Math.abs(n), note }); setUser({ ...user, gCoins: r.after }); setAmount(''); setNote(''); setMsg({ type: 'ok', text: `Done. ${r.before} → ${r.after} G coins.` }); loadLog(); }
    catch (e) { setMsg({ type: 'err', text: e.message }); } finally { setBusy(false); }
  };
  return (
    <section className="mb-8 rounded-2xl border border-white/10 bg-slate-900/50 p-4">
      <h2 className="text-lg font-bold">G coins</h2>
      <p className="mt-1 text-sm text-slate-400">Look up a person by email, then add, remove or set their coins. Every change is written to a log.</p>
      <form onSubmit={find} className="mt-3 flex gap-2">
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="person@email.com" className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-violet-500" />
        <button disabled={busy || !email.trim()} className="shrink-0 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold hover:bg-violet-500 disabled:opacity-50">Look up</button>
      </form>
      {msg.text && <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-200' : 'bg-red-500/10 text-red-200'}`}>{msg.text}</p>}
      {user && (
        <div className="mt-4 rounded-xl border border-white/10 bg-slate-950/60 p-3">
          <p className="text-sm text-slate-300"><b className="text-white">{user.name || 'No name'}</b> · {user.email}</p>
          <p className="mt-1 text-3xl font-extrabold text-amber-200">{user.gCoins} <span className="text-sm font-medium text-slate-400">G coins{user.purchased ? ` · ${user.purchased} bought` : ''}</span></p>
          {!user.hasDoc && <p className="mt-1 text-xs text-amber-300">This person has no profile yet. Changing the coins creates one.</p>}
          <div className="mt-3 grid gap-2 sm:grid-cols-[8rem_1fr]">
            <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 7))} placeholder="Coins" className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-violet-500" />
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Reason (optional, kept in the log)" className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-violet-500" />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button disabled={busy || !amount} onClick={() => change('add', 1)} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold hover:bg-emerald-500 disabled:opacity-40">Add</button>
            <button disabled={busy || !amount} onClick={() => change('add', -1)} className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold hover:bg-rose-500 disabled:opacity-40">Remove</button>
            <button disabled={busy || amount === ''} onClick={() => change('set')} className="rounded-xl border border-white/20 px-4 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-40">Set to this</button>
          </div>
        </div>
      )}
      {rows.length > 0 && (
        <div className="mt-4">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">Recent changes</p>
          <ul className="space-y-1 text-xs text-slate-300">
            {rows.slice(0, 10).map((r, i) => <li key={i} className="flex flex-wrap justify-between gap-x-3 rounded-lg bg-slate-950/50 px-3 py-1.5"><span>{when(r.at)} · {r.by}</span><span className="font-mono">{r.before} → {r.after}{r.note ? ` · ${r.note}` : ''}</span></li>)}
          </ul>
        </div>
      )}
    </section>
  );
}
