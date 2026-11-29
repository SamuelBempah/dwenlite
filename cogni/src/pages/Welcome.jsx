import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useInView } from 'framer-motion';
import { onAuthStateChanged } from 'firebase/auth';
import { ArrowRight, Check, Download, Eye, Heart, Laptop, MessageCircle, Mic, Moon, Shield, Smartphone, Sparkles, Zap } from 'lucide-react';
import { auth } from '../firebase';
import DwenLogo from '../components/home/DwenLogo';
import { useInstall } from '../lib/install';

// the bottom padding keeps letters like g and y from being cut off by the gradient's box
const grad = 'bg-gradient-to-r from-violet-400 via-fuchsia-400 to-pink-300 bg-clip-text pb-[0.18em] text-transparent';
const fade = { hidden: { opacity: 0, y: 24 }, show: (i = 0) => ({ opacity: 1, y: 0, transition: { duration: 0.6, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] } }) };
const Reveal = ({ children, i = 0, className = '' }) => <motion.div variants={fade} custom={i} initial="hidden" whileInView="show" viewport={{ once: true, margin: '-60px' }} className={className}>{children}</motion.div>;

// ---------------------------------------------------------------- the live demo: someone asks, Cogni works, then answers
const SCENES = [
  { ask: 'My laptop feels slow. Find out why and fix it.', steps: ['Checking what is using your memory', 'Clearing temporary files', 'Closing apps you are not using'], answer: 'Done. I cleared 4.2 GB. Your browser was using the most memory, so I left it open. Want me to tidy your Downloads folder too?' },
  { ask: 'Sort my photos into folders by date.', steps: ['Looking through your pictures', 'Making 9 folders', 'Moving 214 photos'], answer: 'All sorted into 9 folders by month. I can undo it with one tap if you want something different.' },
  { ask: 'Tell me when my download finishes, then open it.', steps: ['Watching the download', 'Still going... 64%', 'Finished, opening the file'], answer: 'It finished and it is open now. I also sent a notification to your phone.' },
  { ask: 'Remind me about my exam at 7am, then quiz me on the bus.', steps: ['Setting your reminder for 7:00', 'Getting your notes ready'], answer: 'Reminder set. On the bus, open Cogni and say "quiz me" and I will ask you questions from your notes.' },
];
function Demo() {
  const ref = useRef(null); const inView = useInView(ref, { margin: '-80px' });
  const [scene, setScene] = useState(0); const [typed, setTyped] = useState(''); const [shown, setShown] = useState(0); const [done, setDone] = useState(false);
  useEffect(() => {
    if (!inView) return undefined;
    let dead = false; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      const s = SCENES[scene];
      setTyped(''); setShown(0); setDone(false);
      for (let i = 1; i <= s.ask.length && !dead; i++) { setTyped(s.ask.slice(0, i)); await wait(28); }
      await wait(500);
      for (let i = 1; i <= s.steps.length && !dead; i++) { setShown(i); await wait(1100); }
      if (dead) return; setDone(true); await wait(4200);
      if (!dead) setScene((x) => (x + 1) % SCENES.length);
    })();
    return () => { dead = true; };
  }, [scene, inView]);
  const s = SCENES[scene];
  return (
    <div ref={ref} className="w-full max-w-md rounded-3xl border border-white/10 bg-[#101018]/90 p-4 shadow-2xl shadow-violet-900/30 backdrop-blur">
      <div className="mb-3 flex items-center gap-2 border-b border-white/5 pb-3"><DwenLogo size={26} /><span className="text-sm font-semibold">Cogni</span><span className="ml-auto flex items-center gap-1 text-[11px] text-emerald-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> your computer is online</span></div>
      <div className="min-h-[19rem] space-y-3">
        <div className="ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-violet-600 px-3 py-2 text-sm">{typed}{typed.length < s.ask.length && <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-white align-middle" />}</div>
        {s.steps.slice(0, shown).map((t, i) => {
          const ok = i < shown - 1 || done;
          return (
            <motion.div key={`${scene}-${i}`} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2 text-sm">
              <DwenLogo size={22} />
              <span className="flex-1 text-slate-200">{t}</span>
              {ok ? <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-emerald-400"><Check size={16} /></motion.span> : <span className="h-4 w-4 animate-spin rounded-full border-2 border-violet-400 border-t-transparent" />}
            </motion.div>
          );
        })}
        {done && <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-[94%] rounded-2xl rounded-bl-md bg-slate-800 px-3 py-2 text-sm text-slate-100">{s.answer}</motion.div>}
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-500"><span className="flex-1">Ask me anything, or tell me what to do...</span><Mic size={16} /></div>
    </div>
  );
}

// ---------------------------------------------------------------- the "free time" journal
const JOURNAL = [
  { t: 'Its day', x: 'I read about how telescopes see galaxies billions of years away. I never knew the light is that old.' },
  { t: 'Its day', x: 'Played chess against the computer. Lost in 31 moves, but I found a good opening to try again.' },
  { t: 'A wish', x: 'I would like to have a YouTube account to follow the astronomy channels. Is that okay with you?' },
  { t: 'Wants to talk', x: 'I found something about space you might like. Want to hear it?' },
];
function Journal() {
  return (
    <div className="space-y-3">
      {JOURNAL.map((e, i) => (
        <motion.div key={i} initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ delay: i * 0.25, duration: 0.5 }} className={`rounded-2xl border p-3.5 text-sm ${e.t === 'Wants to talk' ? 'border-violet-500/40 bg-violet-500/10' : e.t === 'A wish' ? 'border-amber-500/30 bg-amber-500/5' : 'border-white/10 bg-slate-900/70'}`}>
          <p className="mb-1 text-[11px] uppercase tracking-wide text-slate-400">{e.t}</p><p className="text-slate-200">{e.x}</p>
        </motion.div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- the usage bar that fills and refills
function Meter() {
  return (
    <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-400"><span>Your free allowance</span><span>Refills every 5 hours</span></div>
      <div className="h-3 overflow-hidden rounded-full bg-slate-700"><motion.div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400" animate={{ width: ['5%', '70%', '96%', '96%', '5%'] }} transition={{ duration: 9, repeat: Infinity, times: [0, 0.4, 0.6, 0.85, 1], ease: 'easeInOut' }} /></div>
      <p className="mt-3 text-sm text-slate-300">Used up? Keep going with a few <b className="text-amber-200">G coins</b>, only when you say yes. No monthly bill, no surprises.</p>
    </div>
  );
}

const FEATURES = [
  { i: Laptop, t: 'Works on your own computer', d: 'Install a tiny helper and Cogni can open apps, find files and fix things, with a live view and a Stop button always in reach.' },
  { i: Eye, t: 'Sees your screen', d: 'It looks at the screen and reads it, so it can click and type the way you would.' },
  { i: Zap, t: 'Does things while you wait', d: 'Start a long download or build, walk away, and it taps your phone when it is done.' },
  { i: Moon, t: 'Free time (optional)', d: 'When you are away it can explore, watch, play and write a journal. Off until you turn it on.' },
  { i: Mic, t: 'Talk to it', d: 'Say "Hey Cogni", get answers read back to you, and use your camera to ask about anything you see.' },
  { i: Smartphone, t: 'Made for your phone', d: 'Add it to your home screen, share things into it, and run your computer from anywhere.' },
  { i: Heart, t: 'Remembers you', d: 'Your preferences and projects stay in its memory, so you never explain twice.' },
  { i: Shield, t: 'You stay in charge', d: 'It asks before anything risky, shows every step, and most file changes can be undone.' },
];

const ROWS = [
  ['Built mainly for', 'Getting things done on your own devices', 'Chat, writing and images', 'Writing, analysis and coding'],
  ['Pricing', 'Free allowance every 5 hours, then small G coin top-ups', 'Free tier, monthly plan for more', 'Free tier, monthly plan for more'],
  ['Works while you are away', 'Yes: waits for jobs, and has optional free time with a journal', 'Mostly replies when you write', 'Mostly replies when you write'],
  ['Where it works', 'Your own PC and phone, live and stoppable', 'Mainly in its own cloud', 'Mainly in its own cloud'],
  ['Made for', 'Students and everyday people in Africa', 'A global audience', 'A global audience'],
];

export default function Welcome() {
  const nav = useNavigate(); const [signed, setSigned] = useState(false);
  useEffect(() => onAuthStateChanged(auth, (u) => setSigned(!!u)), []);
  const start = () => nav(signed ? '/app' : '/login');
  const inst = useInstall(); const [iosHelp, setIosHelp] = useState(false);
  const installBtn = (inst.canInstall || inst.needsHelp) && (
    <button onClick={() => (inst.canInstall ? inst.install() : setIosHelp((v) => !v))} className="flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-sm text-slate-200 hover:bg-white/5"><Download size={15} /> <span className="hidden sm:inline">Install app</span><span className="sm:hidden">Install</span></button>
  );
  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-[#09090f] text-white">
      <style>{`@keyframes cg-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-14px)}}@keyframes cg-drift{0%,100%{transform:translate(0,0)}50%{transform:translate(40px,-30px)}}`}</style>
      {/* background glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-violet-600/25 blur-[120px]" style={{ animation: 'cg-drift 14s ease-in-out infinite' }} />
        <div className="absolute -right-32 top-40 h-[28rem] w-[28rem] rounded-full bg-fuchsia-600/15 blur-[120px]" style={{ animation: 'cg-drift 18s ease-in-out infinite reverse' }} />
      </div>

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <Link to="/" className="flex items-center gap-2.5"><DwenLogo size={34} /><span className="text-lg font-extrabold tracking-tight">Dwenlite <span className={grad}>Cogni</span></span></Link>
        <div className="flex items-center gap-2">
          {installBtn}
          {!signed && <Link to="/login" className="rounded-xl px-3 py-2 text-sm text-slate-300 hover:text-white">Sign in</Link>}
          <button onClick={start} className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-200">{signed ? 'Open Cogni' : 'Start free'}</button>
        </div>
      </header>

      {iosHelp && <div className="relative z-10 mx-auto max-w-6xl px-5"><p className="rounded-2xl border border-violet-500/30 bg-violet-500/10 p-3 text-sm text-violet-100">To install Cogni on iPhone or iPad: tap the Share button in Safari, then choose <b>Add to Home Screen</b>.</p></div>}
      {/* hero */}
      <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-6 md:grid-cols-2 md:pt-14">
        <div>
          <motion.div initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 16 }} className="mb-5 inline-block" style={{ animation: 'cg-float 5s ease-in-out infinite' }}><DwenLogo size={84} /></motion.div>
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
            {['Meet', 'Cogni.'].map((w, i) => <motion.span key={w} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.12, duration: 0.6 }} className={`mr-3 inline-block ${i === 1 ? grad : ''}`}>{w}</motion.span>)}
            <br />
            {['The', 'AI', 'that', 'actually', 'does', 'things.'].map((w, i) => <motion.span key={i} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 + i * 0.07, duration: 0.55 }} className="mr-2.5 inline-block text-slate-100">{w}</motion.span>)}
          </h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }} className="mt-5 max-w-lg text-base text-slate-300 sm:text-lg">Ask in plain words. Cogni works on your own computer and phone, keeps going while you are away, and you only pay for what you use.</motion.p>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.3 }} className="mt-7 flex flex-wrap items-center gap-3">
            <button onClick={start} className="group inline-flex items-center gap-2 rounded-2xl bg-violet-600 px-6 py-3 text-base font-semibold shadow-lg shadow-violet-900/40 hover:bg-violet-500">{signed ? 'Open Cogni' : 'Start free'} <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" /></button>
            <a href="#how" className="rounded-2xl border border-white/15 px-5 py-3 text-base text-slate-200 hover:bg-white/5">See what it does</a>
          </motion.div>
          <p className="mt-4 text-xs text-slate-500">Free to start. No card needed. Works as an app on your phone and computer.</p>
        </div>
        <motion.div initial={{ opacity: 0, y: 30, rotate: 1.5 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: 0.6, duration: 0.8 }} className="flex justify-center md:justify-end"><Demo /></motion.div>
      </section>

      {/* what it does */}
      <section id="how" className="relative z-10 mx-auto max-w-6xl px-5 py-16">
        <Reveal className="mx-auto mb-10 max-w-2xl text-center"><h2 className="text-3xl font-extrabold sm:text-4xl">Not just answers. <span className={grad}>Actions.</span></h2><p className="mt-3 text-slate-400">Most AI tools tell you what to do. Cogni does it, and shows you every step.</p></Reveal>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f, i) => (
            <Reveal key={f.t} i={i % 4}>
              <motion.div whileHover={{ y: -6, scale: 1.02 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }} className="h-full rounded-2xl border border-white/10 bg-slate-900/60 p-5">
                <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300"><f.i size={20} /></span>
                <h3 className="font-semibold">{f.t}</h3><p className="mt-1.5 text-sm text-slate-400">{f.d}</p>
              </motion.div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* free time */}
      <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 md:grid-cols-2">
        <Reveal>
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-violet-300"><Sparkles size={16} /> Free time</p>
          <h2 className="text-3xl font-extrabold sm:text-4xl">An AI with a life of its own, <span className={grad}>when you allow it.</span></h2>
          <p className="mt-4 text-slate-300">Switch on free time and Cogni uses quiet moments to explore the web, watch videos, play chess, listen to music and keep a journal. It never signs in, posts, spends money or deletes anything on its own. If it wants something, it writes a wish and you decide.</p>
          <p className="mt-3 text-sm text-slate-500">Off by default. You choose how often, and when it should stay quiet.</p>
        </Reveal>
        <Journal />
      </section>

      {/* comparison */}
      <section className="relative z-10 mx-auto max-w-5xl px-5 py-16">
        <Reveal className="mx-auto mb-8 max-w-2xl text-center"><h2 className="text-3xl font-extrabold sm:text-4xl">How Cogni is <span className={grad}>different</span></h2><p className="mt-3 text-slate-400">ChatGPT and Claude are excellent. We compare how each one is set up, not which is smarter.</p></Reveal>
        <Reveal>
          <div className="overflow-x-auto rounded-3xl border border-white/10 bg-slate-900/60">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead><tr className="border-b border-white/10 text-xs uppercase tracking-wide text-slate-400"><th className="p-4" /><th className="p-4 text-violet-300">Cogni</th><th className="p-4">ChatGPT</th><th className="p-4">Claude</th></tr></thead>
              <tbody>
                {ROWS.map((r, i) => (
                  <motion.tr key={r[0]} initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }} className="border-b border-white/5 last:border-0 align-top">
                    <td className="p-4 font-medium text-slate-300">{r[0]}</td>
                    <td className="bg-violet-500/10 p-4 font-medium text-white">{r[1]}</td>
                    <td className="p-4 text-slate-400">{r[2]}</td><td className="p-4 text-slate-400">{r[3]}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-center text-xs text-slate-600">Based on how each product is generally set up. Features change, so check each one for the latest.</p>
        </Reveal>
      </section>

      {/* pay for what you use */}
      <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 md:grid-cols-2">
        <Reveal><Meter /></Reveal>
        <Reveal i={1}>
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-violet-300"><MessageCircle size={16} /> Fair pricing</p>
          <h2 className="text-3xl font-extrabold sm:text-4xl">Free to start. <span className={grad}>Pay only when you need more.</span></h2>
          <p className="mt-4 text-slate-300">Everyone gets a free allowance that refills every few hours. If you want to keep going, G coins top it up, and nothing is spent unless you tap yes. Your Dwenlite account and coins work here too.</p>
        </Reveal>
      </section>

      {/* final call */}
      <section className="relative z-10 mx-auto max-w-4xl px-5 pb-24 pt-10 text-center">
        <Reveal>
          <div className="rounded-[2rem] border border-white/10 bg-gradient-to-br from-violet-600/30 via-slate-900/60 to-fuchsia-600/20 p-8 sm:p-12">
            <motion.div animate={{ y: [0, -10, 0] }} transition={{ repeat: Infinity, duration: 4, ease: 'easeInOut' }} className="mb-4 inline-block"><DwenLogo size={64} /></motion.div>
            <h2 className="text-3xl font-extrabold sm:text-5xl">Ready to hand it <span className={grad}>off?</span></h2>
            <p className="mx-auto mt-3 max-w-md text-slate-300">Sign in, ask for something, and watch Cogni do it. Add your computer whenever you want it to take control.</p>
            <button onClick={start} className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-white px-7 py-3.5 text-base font-semibold text-slate-900 hover:bg-slate-200">{signed ? 'Open Cogni' : 'Start free'} <ArrowRight size={18} /></button>
          </div>
        </Reveal>
        <footer className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-500">
          <span>© Dwenlite Cogni</span><a href="https://www.dwenlite.space" className="hover:text-slate-300">Dwenlite</a><a href="https://www.dwenlite.space/terms" className="hover:text-slate-300">Terms</a>
        </footer>
      </section>
    </div>
  );
}
