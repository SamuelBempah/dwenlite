import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, sendPasswordResetEmail } from 'firebase/auth';
import toast from 'react-hot-toast';
import { auth, googleProvider } from '../firebase';
import DwenLogo from '../components/home/DwenLogo';

const nice = (e) => {
  const c = String((e && e.code) || '');
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return 'That email or password is not right.';
  if (/email-already-in-use/.test(c)) return 'That email already has an account. Sign in instead.';
  if (/weak-password/.test(c)) return 'Use a password with at least 6 characters.';
  if (/invalid-email/.test(c)) return 'That does not look like an email address.';
  if (/popup-closed|cancelled-popup/.test(c)) return '';
  if (/network/.test(c)) return 'No connection. Check your internet and try again.';
  return 'Could not sign you in. Please try again.';
};

export default function SignIn() {
  const nav = useNavigate();
  const [mode, setMode] = useState('in'); const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => onAuthStateChanged(auth, (u) => { if (u) nav('/app', { replace: true }); }), [nav]);
  const fail = (e) => { const m = nice(e); if (m) toast.error(m); };
  const google = async () => { setBusy(true); try { await signInWithPopup(auth, googleProvider); } catch (e) { fail(e); } setBusy(false); };
  const submit = async (ev) => {
    ev.preventDefault(); if (!email || !pw) return; setBusy(true);
    try { if (mode === 'in') await signInWithEmailAndPassword(auth, email.trim(), pw); else await createUserWithEmailAndPassword(auth, email.trim(), pw); } catch (e) { fail(e); }
    setBusy(false);
  };
  const reset = async () => { if (!email) { toast('Type your email first.'); return; } try { await sendPasswordResetEmail(auth, email.trim()); toast.success('Check your email for a reset link.'); } catch (e) { fail(e); } };
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#09090f] px-4 py-10">
      <div className="w-full max-w-sm">
        <Link to="/" className="mb-6 flex flex-col items-center gap-3 text-center"><DwenLogo size={72} /><span className="text-2xl font-extrabold tracking-tight">Dwenlite <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">Cogni</span></span></Link>
        <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 shadow-2xl">
          <h1 className="mb-4 text-center text-lg font-bold">{mode === 'in' ? 'Welcome back' : 'Create your account'}</h1>
          <button onClick={google} disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60">
            <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.1 5.3-4.6 7l7.1 5.5c4.2-3.8 6.5-9.5 6.5-17z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-2.9-.8-4.7s.3-3.3.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.1-5.5c-2 1.4-4.7 2.3-8.8 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
            Continue with Google
          </button>
          <div className="my-4 flex items-center gap-3 text-xs text-slate-500"><span className="h-px flex-1 bg-white/10" />or<span className="h-px flex-1 bg-white/10" /></div>
          <form onSubmit={submit} className="space-y-3">
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm outline-none focus:border-violet-500" />
            <input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm outline-none focus:border-violet-500" />
            <button disabled={busy} className="w-full rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold hover:bg-violet-500 disabled:opacity-60">{mode === 'in' ? 'Sign in' : 'Create account'}</button>
          </form>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
            <button onClick={() => setMode(mode === 'in' ? 'up' : 'in')} className="hover:text-white">{mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}</button>
            {mode === 'in' && <button onClick={reset} className="hover:text-white">Forgot password?</button>}
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">Your Dwenlite account works here too.</p>
      </div>
    </div>
  );
}
