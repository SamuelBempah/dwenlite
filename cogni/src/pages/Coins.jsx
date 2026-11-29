import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { ArrowLeft, Check, Coins as CoinsIcon, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { auth, db } from '../firebase';
import { homeCall } from '../lib/homeClient';
import DwenLogo from '../components/home/DwenLogo';

const PACKS = [
  { coins: 5, price: 5 },
  { coins: 10, price: 10, popular: true },
  { coins: 25, price: 25 },
  { coins: 50, price: 50 },
];

// Buy G coins inside Cogni. Coins keep Cogni going once the free allowance is used up. (Payments are in Ghana cedis, 1 G coin = 1 cedi.)
export default function Coins() {
  const nav = useNavigate();
  const [user, setUser] = useState(null); const [balance, setBalance] = useState(null);
  const [busy, setBusy] = useState(false); const [custom, setCustom] = useState('');

  useEffect(() => {
    let off = () => {};
    const stop = auth.onAuthStateChanged((u) => {
      off();
      if (!u) { nav('/login', { replace: true }); return; }
      setUser(u);
      off = onSnapshot(doc(db, 'users', u.uid), (d) => setBalance(d.exists() ? d.data().gCoins || 0 : 0), () => {});
    });
    return () => { stop(); off(); };
  }, [nav]);

  // coming back from the payment page: the server asks Paystack, and only then adds the coins
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get('reference');
    if (!ref || !user) return undefined;
    let dead = false;
    (async () => {
      const t = toast.loading('Checking your payment...');
      for (let i = 0; i < 6 && !dead; i++) {
        try {
          const r = await homeCall('pay_verify', { reference: ref });
          if (r.ok) { toast.success(`Payment confirmed. ${r.coins} G coins added.`, { id: t }); window.history.replaceState({}, '', '/coins'); return; }
          if (r.status === 'abandoned' || r.status === 'failed') { toast.error(r.error || 'The payment was not completed.', { id: t }); window.history.replaceState({}, '', '/coins'); return; }
        } catch (e) { if (e.status === 404) { toast.error('We could not find that payment.', { id: t }); return; } }
        await new Promise((x) => setTimeout(x, 2500));
      }
      toast.error('The payment has not been confirmed yet. If you were charged, the coins will appear within a few minutes.', { id: t, duration: 8000 });
    })();
    return () => { dead = true; };
  }, [user]);

  const pay = async (coins) => {
    setBusy(true);
    try { const r = await homeCall('pay_start', { coins, returnUrl: `${window.location.origin}/coins` }); window.location.href = r.url; }
    catch (e) { toast.error(e.message || 'Could not open the payment.'); setBusy(false); }
  };
  const c = Math.floor(Number(custom)); const customOk = c >= 5 && c <= 1000;

  return (
    <div className="min-h-dvh bg-[#09090f] px-4 py-6 text-white">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/app" className="flex items-center gap-2 text-sm text-slate-300 hover:text-white"><ArrowLeft size={18} /> Back to Cogni</Link>
          <DwenLogo size={32} />
        </div>
        <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-violet-600/25 to-slate-900/70 p-5 text-center">
          <span className="mx-auto mb-2 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300"><CoinsIcon size={24} /></span>
          <p className="text-sm text-slate-300">Your G coins</p>
          <p className="text-4xl font-extrabold text-amber-200">{balance === null ? '...' : balance}</p>
          <p className="mt-2 text-xs text-slate-400">Coins keep Cogni going once your free allowance is used up. Nothing is spent unless you say yes.</p>
        </div>

        <h2 className="mb-3 mt-6 text-lg font-bold">Get more coins</h2>
        <div className="grid grid-cols-2 gap-3">
          {PACKS.map((p) => (
            <button key={p.coins} disabled={busy} onClick={() => pay(p.coins)} className={`relative rounded-2xl border p-4 text-left transition hover:border-violet-400 disabled:opacity-60 ${p.popular ? 'border-violet-500/60 bg-violet-500/10' : 'border-white/10 bg-slate-900/70'}`}>
              {p.popular && <span className="absolute -top-2 right-3 rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-semibold">Popular</span>}
              <p className="text-2xl font-extrabold text-amber-200">{p.coins}</p><p className="text-xs text-slate-400">G coins</p>
              <p className="mt-2 text-sm font-semibold">₵{p.price}</p>
            </button>
          ))}
        </div>
        <div className="mt-3 rounded-2xl border border-white/10 bg-slate-900/70 p-4">
          <label className="block text-xs text-slate-400">Or choose your own amount (5 to 1000 coins)
            <div className="mt-1 flex gap-2">
              <input inputMode="numeric" value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="e.g. 15" className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm text-white outline-none focus:border-violet-500" />
              <button disabled={busy || !customOk} onClick={() => pay(c)} className="shrink-0 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold hover:bg-violet-500 disabled:opacity-40">{customOk ? `Pay ₵${c}` : 'Pay'}</button>
            </div>
          </label>
        </div>
        <ul className="mt-5 space-y-2 text-xs text-slate-400">
          <li className="flex items-start gap-2"><Check size={14} className="mt-0.5 shrink-0 text-emerald-400" /> 1 G coin costs ₵1. Pay by card or mobile money through Paystack. You'll be taken to their secure page and brought back.</li>
          <li className="flex items-start gap-2"><Check size={14} className="mt-0.5 shrink-0 text-emerald-400" /> Your Dwenlite coins and Cogni coins are the same balance.</li>
          <li className="flex items-start gap-2"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-400" /> Your card details go straight to Paystack. Cogni never sees them, and coins are only added after Paystack confirms the payment.</li>
        </ul>
      </div>
    </div>
  );
}
