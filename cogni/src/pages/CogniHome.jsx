/* global __BUILD_ID__ */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Plug, Home, Monitor, Brain, SlidersHorizontal, RotateCcw, History, Repeat, Mic, Volume2, VolumeX, Bell, BookmarkPlus, FileUp, MessagesSquare, Radio, Mail, Paperclip, Camera, Send, Square, X, Wifi, WifiOff, ShieldAlert, Trash2, Sparkles, CalendarCheck, Globe, MoreHorizontal, Share2, Headphones, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { auth, db } from '../firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { Link, Navigate } from 'react-router-dom';
import ChatAnswer from '../components/ChatAnswer';
import ActionCard from '../components/home/ActionCard';
import DevicePanel from '../components/home/DevicePanel';
import PlanCard from '../components/home/PlanCard';
import ActivityPanel from '../components/home/ActivityPanel';
import FreeTimePanel from '../components/home/FreeTimePanel';
import UsageBar from '../components/home/UsageBar';
import ModelPicker, { ModelPill, useModelCatalog } from '../components/home/ModelPicker';
import { useInstall } from '../lib/install';
import RoutinesPanel from '../components/home/RoutinesPanel';
import McpPanel from '../components/home/McpPanel';
import ChatsPanel from '../components/home/ChatsPanel';
import { sleep, keepWorking } from '../lib/homeTimer';
import { startWake, wakeSupported } from '../lib/homeWake';
import BrowserView from '../components/home/BrowserView';
import ReadingCard from '../components/home/ReadingCard';
import WatchCard from '../components/home/WatchCard';
import ImageCard from '../components/home/ImageCard';
import ActionGroup from '../components/home/ActionGroup';
import { actionHasFile } from '../components/home/ActionCard';
import AskCard from '../components/home/AskCard';
import TodayPanel, { myZone } from '../components/home/TodayPanel';
import DwenLogo from '../components/home/DwenLogo';
import { plainText } from '../lib/homePlain';
import { packChat, unpackChat } from '../lib/homeChats';
import { googleStatus, connectGoogle, disconnectGoogle, runGoogleTool, googleToken } from '../lib/homeGoogle';
import RemotePanel from '../components/home/RemotePanel';
import { pushSupported, pushState, enablePush, disablePush, pingMe } from '../lib/push';
import { micSupported, listenOnce, speak, forSpeech } from '../lib/homeVoice';
import { uploadPieces, downloadPieces, MAX_FILE } from '../lib/homeFiles';
import { AnimatePresence, Appear, IconBtn, Motion, Sheet, Tap, motion, spring } from '../components/home/motion';
import { createLiveStream } from '../lib/liveStream';
import { createTypewriter } from '../lib/typewriter';
import { homeCall, homeChatStream, imageToText, IMAGE_MODES, runJs, formatJsResult } from '../lib/homeClient';

const READ_ONLY = new Set(['read_file', 'list_dir', 'system_info', 'list_windows', 'send_file']);
const GIT_FREE = new Set(['status', 'diff', 'log', 'show', 'branch']);
const CATS = [
  ['reading', 'Reading files and folders'], ['web', 'Browsing the web, email and calendar'], ['screen', 'Controlling the screen, mouse and programs'],
  ['phone', 'Using your phone'], ['writing', 'Saving and changing files'], ['commands', 'Running commands and tests'],
];
function categoryOf(name, args = {}) {
  if (['read_file', 'list_dir', 'system_info', 'list_windows', 'send_file'].includes(name)) return 'reading';
  if (name === 'document') return args.action === 'read' ? 'reading' : 'writing';
  if (name === 'git') return GIT_FREE.has(args.action) ? 'reading' : 'writing';
  if (name === 'browser' || name === 'google_mail' || name === 'google_calendar' || name === 'google_drive') return 'web';
  if (['screenshot', 'click', 'type_text', 'press_key', 'scroll', 'app_ui'].includes(name)) return 'screen';
  if (name === 'android') return 'phone';
  if (name === 'write_file') return 'writing';
  return 'commands';
}
const readJson = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const SCREEN = new Set(['screenshot', 'click', 'type_text', 'press_key', 'scroll', 'browser', 'app_ui']);
const JOB_TYPE = { run_shell: 'shell' };
const uid = () => Math.random().toString(36).slice(2, 10);
const MAX_STEPS = 400; // no step limit in practice: it works until the job is done (Stop is always there)

const QUICK = [
  'Take a screenshot and tell me what is on my screen',
  'My computer feels slow. Find out why and suggest fixes',
  'Sort my photos into folders by date',
  'Check how much free disk space I have',
];

// true on a phone-sized screen
function useIsMobile() {
  const q = '(max-width: 639px)';
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => { const mq = window.matchMedia(q); const f = () => setM(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, []);
  return m;
}
// on a phone, runs of plain steps become one tidy line; steps that made a file (or the browser's hidden ones) stay as they are
function groupActions(items) {
  const out = []; let run = null;
  for (const it of items) {
    if (it.type === 'action' && it.tool === 'browser') continue;
    if (it.type === 'action' && !actionHasFile(it)) { if (!run) { run = { id: `g_${it.id}`, type: 'group', items: [] }; out.push(run); } run.items.push(it); } else { run = null; out.push(it); }
  }
  return out;
}

// the G coin balance, live (accounts and coins are shared with Dwenlite)
function CoinChip() {
  const [n, setN] = useState(null);
  useEffect(() => {
    let off = () => {};
    const stop = auth.onAuthStateChanged((u) => { off(); if (u) off = onSnapshot(doc(db, 'users', u.uid), (d) => setN(d.exists() ? d.data().gCoins || 0 : 0), () => {}); });
    return () => { stop(); off(); };
  }, []);
  if (n === null) return null;
  return <Link to="/coins" title="G coins: tap to get more" className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-slate-800/70 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:border-amber-400/50"><span className="text-[11px]">G</span>{n}</Link>;
}

export default function CogniHome() {
  const [gate, setGate] = useState('checking'); // checking | ok | denied | signin | error
  const [vision, setVision] = useState(false);
  const [devices, setDevices] = useState([]);
  const [memory, setMemory] = useState([]);
  const [items, setItems] = useState([]);
  const [input, setInput] = useState('');
  const [images, setImages] = useState([]);
  const [imageMode, setImageMode] = useState('describe');
  const [busy, setBusy] = useState(false);
  const [mode] = useState('auto'); // Cogni always works on its own: there is no other mode
  const [maxMinutes, setMaxMinutes] = useState(() => Number(readJson('dwenliteMaxMinutes', 0)) || 0); // 0 = no time limit
  const [project, setProject] = useState(() => readJson('dwenliteProject', null));
  const [pending, setPending] = useState([]);
  const [shareSkills, setShareSkills] = useState(true);
  const [browserDev, setBrowserDev] = useState(null); // set once the assistant has used its browser during this task
  const [showBrowser, setShowBrowser] = useState(false);
  const [gLink, setGLink] = useState({ available: false, linked: false });
  const isMobile = useIsMobile();
  const [moreOpen, setMoreOpen] = useState(false);
  const feed = isMobile ? groupActions(items) : items;
  const [wakeOn, setWakeOn] = useState(() => readJson('dwenliteWake', false) === true);
  const [panel, setPanel] = useState(null); // devices | memory | settings | activity | routines
  const [routineDraft, setRoutineDraft] = useState(null);
  const [rules, setRules] = useState(() => readJson('dwenliteHomeRules', {})); // category -> 'ask' | 'allow'
  const [autoTimer, setAutoTimer] = useState(() => Number(readJson('dwenliteAutoTimer', 0)) || 0);
  const [autoUntil, setAutoUntil] = useState(() => Number(readJson('dwenliteAutoUntil', 0)) || 0);
  const [googleOn, setGoogleOn] = useState(() => googleStatus().connected);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  const itemsRef = useRef([]);
  const runRef = useRef(null); // the task running in the cloud right now: { id, after, stopping }
  const [live, setLive] = useState(null); // { note, startedAt, stopping } while a cloud task runs
  const [, forceTick] = useState(0);
  const cloudDown = useRef(false);
  const chatIdRef = useRef('');
  const [chatId, setChatId] = useState('');
  const rulesRef = useRef(rules); rulesRef.current = rules;
  const autoUntilRef = useRef(autoUntil); autoUntilRef.current = autoUntil;
  const [savable, setSavable] = useState('');
  const [pushOn, setPushOn] = useState('off');
  const [listening, setListening] = useState(false);
  const [speakOn, setSpeakOn] = useState(() => { try { return localStorage.getItem('dwenliteHomeSpeak') === '1'; } catch { return false; } });
  const [speaking, setSpeaking] = useState(false);
  const micRef = useRef(null);
  const voiceRef = useRef(null);
  const speakRef = useRef(false);
  const fromMic = useRef(false);
  const actionsThisTurn = useRef(0);
  const lastPrompt = useRef('');
  speakRef.current = speakOn;
  useEffect(() => { pushState().then(setPushOn); }, []);
  const [codeRun, setCodeRun] = useState(null);
  const [newFact, setNewFact] = useState('');

  const convo = useRef([]);
  const stopRef = useRef(false);
  const [why, setWhy] = useState('');
  const [unlimited, setUnlimited] = useState(false);
  const approvals = useRef({});
  useEffect(() => { const old = document.title; document.title = 'Cogni'; return () => { document.title = old; }; }, []);
  const abortRef = useRef(null);
  const activeJob = useRef(null);
  const devicesRef = useRef([]);
  const modeRef = useRef(mode);
  const listRef = useRef(null);
  const fileRef = useRef(null);
  const camRef = useRef(null);
  devicesRef.current = devices;
  modeRef.current = mode;

  const sendChecked = useRef(false); const modelCat = useModelCatalog(); const [pickOpen, setPickOpen] = useState(false); const [brain, setBrain] = useState(() => { try { return { model: localStorage.getItem('cogniModel') || 'standard', effort: localStorage.getItem('cogniEffort') || 'medium' }; } catch { return { model: 'standard', effort: 'medium' }; } });
  const setBrainPick = (p) => setBrain((b) => { const n = { ...b, ...p }; try { localStorage.setItem('cogniModel', n.model); localStorage.setItem('cogniEffort', n.effort); } catch { /* optional */ } return n; });
  const [moreTop, setMoreTop] = useState(64); const inst = useInstall(); const [instHide, setInstHide] = useState(false); const [iosTip, setIosTip] = useState(false); const coinsOnce = useRef(false); const [free, setFree] = useState({ on: false, busy: false }); const autoOpened = useRef(false); const [tasks, setTasks] = useState([]); const [target, setTarget] = useState(null); const sideRuns = useRef(new Set()); const convoUserId = useRef(null); const sayWait = useRef([]);
  useEffect(() => { try { const d = sessionStorage.getItem('dw_draft'); if (d) { sessionStorage.removeItem('dw_draft'); setInput(d); } } catch { /* nothing to restore */ } }, []);
  // Free time: show at the top when it is switched on, and more strongly while it is having its turn
  useEffect(() => {
    if (gate !== 'ok') return undefined;
    let stop = false;
    const look = () => homeCall('autonomy_get').then((a) => {
      if (stop) return;
      setFree({ on: !!a.on, busy: !!a.busy });
      if (!a.busy) autoOpened.current = false;
      else if (a.view && !autoOpened.current) { autoOpened.current = true; setBrowserDev({ id: a.view.id, name: a.view.name }); setShowBrowser(true); } // it started using the browser: show it live, once per turn
    }).catch(() => {});
    look(); const t = setInterval(look, free.busy ? 5000 : 15000);
    return () => { stop = true; clearInterval(t); };
  }, [gate, panel, free.busy]);
  const add = (item) => setItems((p) => [...p, item]);
  useEffect(() => { itemsRef.current = items; }, [items]);
  const patch = useCallback((id, p) => setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i))), []);

  // ---------------------------------------------------------------- access (admin only, checked by the server)
  useEffect(() => {
    const unsub = auth.onAuthStateChanged(async (user) => {
      if (!user) { setGate('signin'); return; }
      try {
        const r = await homeCall('whoami');
        setVision(!!r.vision); setUnlimited(!!r.unlimited);
        try { localStorage.setItem('dwenliteAdmin', '1'); } catch { /* ignore */ }
        setGate('ok');
      } catch (e) {
        if (e.status === 403) setWhy(e.message || ''); setGate(e.status === 403 ? 'denied' : e.status === 401 ? 'signin' : 'error');
      }
    });
    return unsub;
  }, []);

  const loadDevices = useCallback(async () => { try { setDevices((await homeCall('device_list')).devices || []); } catch { /* keep the last list */ } }, []);
  useEffect(() => { if (gate === 'ok' && panel === 'settings') homeCall('google_link_status').then(setGLink).catch(() => {}); }, [gate, panel]);
  useEffect(() => { if (gate === 'ok') homeCall('settings_get').then((r) => setShareSkills(r.shareSkills !== false)).catch(() => {}); }, [gate]);
  const loadMemory = useCallback(async () => { try { { const m = await homeCall('memory_get'); setMemory(m.facts || []); setPending(m.pending || []); } } catch { /* optional */ } }, []);
  useEffect(() => {
    if (gate !== 'ok') return undefined;
    loadDevices(); loadMemory();
    const t = setInterval(loadDevices, 8000);
    return () => clearInterval(t);
  }, [gate, loadDevices, loadMemory]);

  // Run buttons on JavaScript / HTML code blocks
  useEffect(() => {
    const onRun = async (e) => {
      const { lang, code } = e.detail;
      if (lang === 'html') { setCodeRun({ kind: 'html', code }); return; }
      setCodeRun({ kind: 'js', code, output: 'Running...' });
      const r = await runJs(code);
      setCodeRun({ kind: 'js', code, output: formatJsResult(r) });
    };
    window.addEventListener('dwenlite:run', onRun);
    return () => window.removeEventListener('dwenlite:run', onRun);
  }, []);

  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [items.length]);

  // ---------------------------------------------------------------- tools
  const pickDevice = (hint) => {
    const list = devicesRef.current;
    if (!list.length) return { error: 'No computer is connected yet. Ask the owner to add one under Devices.' };
    if (hint) {
      const h = String(hint).toLowerCase();
      const d = list.find((x) => x.id === hint) || list.find((x) => x.name.toLowerCase() === h) || list.find((x) => x.name.toLowerCase().includes(h));
      return d ? { d } : { error: `No device matches "${hint}". Devices: ${list.map((x) => x.name).join(', ')}.` };
    }
    const online = list.filter((x) => x.online);
    if (online.length === 1) return { d: online[0] };
    if (online.length === 0 && list.length === 1) return { d: list[0] };
    return { error: online.length ? `Several devices are online (${online.map((x) => x.name).join(', ')}). Ask the owner which one to use.` : `No device is online. Known: ${list.map((x) => x.name).join(', ')}.` };
  };

  const effectiveMode = () => 'auto';
  const needsApproval = () => false; // everything runs on its own; Stop is always there

  const pendingNotes = useRef([]);
  const awayFrom = useRef(null);
  function returnHome() {
    const id = awayFrom.current;
    if (!id) return;
    awayFrom.current = null;
    homeCall('job_create', { deviceId: id, type: 'show_home', args: {} }).catch(() => {});
  }
  // put a changed file back the way it was
  async function undoAction(item, undoId) {
    try {
      const { id } = await homeCall('job_create', { deviceId: item.deviceId, type: 'undo', args: { id: undoId }, summary: 'Undoing a file change' });
      for (let i = 0; i < 40; i++) {
        await sleep(1200);
        const j = await homeCall('job_get', { id });
        if (j.status === 'done') { patch(item.id, { undone: true }); toast.success(j.result || 'Undone'); return; }
        if (j.status === 'error' || j.status === 'cancelled') { toast.error(j.result || 'Could not undo.'); return; }
      }
      toast.error('The computer did not answer. Is the agent running?');
    } catch (e) { toast.error(e.message); }
  }
  const decide = (id, ok) => { const r = approvals.current[id]; if (r) { delete approvals.current[id]; r(ok); } };

  async function handleTool(call) {
    let args = {};
    try { args = JSON.parse(call.arguments || '{}'); } catch { return 'Error: the tool arguments were not valid JSON. Try again.'; }
    const name = call.name;

    if (name === 'remember') {
      try { await homeCall('memory_add', { fact: args.fact }); loadMemory(); return 'Saved to memory.'; } catch (e) { return `Error: ${e.message}`; }
    }
    if (['reminder', 'todo', 'project_note', 'suggest_memory'].includes(name)) {
      try { const r = await homeCall('tool_run', { name, args, tz: myZone(), projectId: project ? project.id : undefined }); if (name === 'suggest_memory') loadMemory(); return r.output; } catch (e) { return `Error: ${e.message}`; }
    }
    if (name === 'update_plan') {
      const steps = (Array.isArray(args.steps) ? args.steps : []).map((s) => ({ text: String((s && s.text) || '').slice(0, 200), status: ['pending', 'doing', 'done'].includes(s && s.status) ? s.status : 'pending' })).filter((s) => s.text).slice(0, 12);
      if (!steps.length) return 'Error: give at least one step.';
      setItems((p) => {
        const last = [...p].reverse().find((i) => i.type === 'plan');
        if (last && !last.steps.every((s) => s.status === 'done')) return p.map((i) => (i.id === last.id ? { ...i, steps } : i));
        return [...p, { id: uid(), type: 'plan', steps }];
      });
      return 'Plan updated.';
    }
    const id = uid();
    // searching from the owner's own computer works much better than from a cloud server (search engines block those)
    if (name === 'google_mail' || name === 'google_calendar' || name === 'google_drive') {
      const ask = needsApproval(name, args);
      add({ id, type: 'action', tool: name, args, status: ask ? 'asking' : 'running', note: 'Asking Google...' });
      if (ask) {
        returnHome(); pingMe('Needs your OK', args.summary || 'Cogni is waiting for your approval.');
        const ok = await new Promise((resolve) => { approvals.current[id] = resolve; });
        if (!ok) { patch(id, { status: 'denied' }); return 'The owner denied this action. Do not try it again. Ask what they would like instead.'; }
        patch(id, { status: 'running' });
      }
      try { const out = await runGoogleTool(name, args); patch(id, { status: 'done', output: out }); return String(out).slice(0, 9000); }
      catch (e) { patch(id, { status: 'error', output: e.message }); return `Error: ${e.message}`; }
    }
    if (name === 'web_search') {
      const pick = pickDevice(args.device);
      if (!pick.error && pick.d.online) {
        add({ id, type: 'action', tool: name, args, status: 'running', note: 'Searching...' });
        try {
          const { id: jobId } = await homeCall('job_create', { deviceId: pick.d.id, type: 'web_search', args: { query: args.query }, summary: args.summary });
          for (let i = 0; i < 40; i++) {
            if (stopRef.current) { homeCall('job_cancel', { id: jobId }).catch(() => {}); patch(id, { status: 'error', output: 'Stopped.' }); return 'Cancelled by the owner.'; }
            await sleep(1000);
            const j = await homeCall('job_get', { id: jobId });
            if (j.status === 'done') { patch(id, { status: 'done', output: j.result }); return String(j.result || '').slice(0, 12000); }
            if (j.status === 'error' || j.status === 'cancelled') break; // fall back to the server
          }
        } catch { /* fall back to the server */ }
        patch(id, { note: 'Trying another way...' });
      } else add({ id, type: 'action', tool: name, args, status: 'running', note: 'Searching...' });
      try {
        const r = await homeCall('web', { kind: 'search', query: args.query });
        const bad = /^Error:|^No results/.test(r.text || '');
        patch(id, { status: bad ? 'error' : 'done', output: r.text });
        return String(r.text || '(nothing)').slice(0, 12000);
      } catch (e) { patch(id, { status: 'error', output: e.message }); return `Error: ${e.message}`; }
    }
    if (name === 'read_page') {
      add({ id, type: 'action', tool: name, args, status: 'running', note: name === 'web_search' ? 'Searching...' : 'Reading...' });
      try {
        const r = await homeCall('web', name === 'web_search' ? { kind: 'search', query: args.query } : { kind: 'read', url: args.url });
        const bad = /^Error:/.test(r.text || '');
        patch(id, { status: bad ? 'error' : 'done', output: r.text });
        return String(r.text || '(nothing)').slice(0, 12000);
      } catch (e) { patch(id, { status: 'error', output: e.message }); return `Error: ${e.message}`; }
    }
    if (name === 'run_js') {
      add({ id, type: 'action', tool: name, args, status: 'running', note: 'Running in a sandbox...' });
      const r = await runJs(String(args.code || ''));
      const out = formatJsResult(r);
      patch(id, { status: r.error ? 'error' : 'done', output: out });
      return out.slice(0, 8000);
    }

    const picked = pickDevice(args.device);
    if (picked.error) {
      add({ id, type: 'action', tool: name, args, status: 'error', output: picked.error });
      return `Error: ${picked.error}`;
    }
    const dev = picked.d;
    const jobType = JOB_TYPE[name] || name;
    const jobArgs = { ...args }; delete jobArgs.device; delete jobArgs.summary;
    // real mouse/keyboard, a new window or a launched program pulls focus away from this page: remember to come back
    const steals = name === 'open_url' || (name === 'browser' && !!args.visible) || (SCREEN.has(name) && name !== 'screenshot' && (args.foreground || !args.app)) || (name === 'run_shell' && /\b(start|start-process|explorer|invoke-item|ii)\b/i.test(String(args.command || '')));
    add({ id, type: 'action', tool: name, args, deviceName: dev.name, deviceId: dev.id, status: needsApproval(name, args) ? 'asking' : 'running', note: 'Starting...' });

    actionsThisTurn.current += 1;
    if (needsApproval(name, args) && name === 'write_file') {
      // show exactly what would change before asking
      try {
        const pj = await homeCall('job_create', { deviceId: dev.id, type: 'preview_write', args: { path: args.path, content: args.content, append: !!args.append }, summary: 'Checking what would change' });
        for (let i = 0; i < 12; i++) { await sleep(700); const j = await homeCall('job_get', { id: pj.id }); if (j.status === 'done') { patch(id, { preview: j.result }); break; } if (j.status === 'error' || j.status === 'cancelled') break; }
      } catch { /* the preview is a bonus */ }
    }
    if (needsApproval(name, args)) {
      returnHome(); // bring this page back so the question is seen
      pingMe('Needs your OK', args.summary || 'Cogni is waiting for your approval.');
      const ok = await new Promise((resolve) => { approvals.current[id] = resolve; });
      if (!ok) { patch(id, { status: 'denied' }); return 'The owner denied this action. Do not try it again. Ask what they would like instead.'; }
      patch(id, { status: 'running' });
    }
    if (stopRef.current) { patch(id, { status: 'denied', output: 'Stopped.' }); return 'Cancelled by the owner.'; }

    if (steals) awayFrom.current = dev.id;
    let jobId;
    try { jobId = (await homeCall('job_create', { deviceId: dev.id, type: jobType, args: jobArgs, summary: args.summary })).id; } catch (e) { patch(id, { status: 'error', output: e.message }); return `Error: ${e.message}`; }
    activeJob.current = jobId;
    const started = Date.now();
    const limit = ((Number(args.timeout_s) || 60) * 1000) + 150000;
    let sawRunning = false;
    for (;;) {
      if (stopRef.current) { homeCall('job_cancel', { id: jobId }).catch(() => {}); patch(id, { status: 'error', output: 'Stopped.' }); return 'Cancelled by the owner.'; }
      let j;
      try { j = await homeCall('job_get', { id: jobId }); } catch (e) { await sleep(1500); if (Date.now() - started > limit) { patch(id, { status: 'error', output: e.message }); return `Error: ${e.message}`; } continue; }
      if (j.status === 'done' || j.status === 'error') {
        activeJob.current = null;
        const fm = /\[file:([\w-]+):(\d+):(\d+)\]/.exec(j.result || '');
        patch(id, { status: j.status, output: j.result, image: j.image || '', ...(fm && name === 'send_file' ? { fileMeta: { jobId: fm[1], total: Number(fm[2]), size: Number(fm[3]), name: String(args.path || 'file').split(/[\\/]/).pop() } } : {}) });
        return `${j.status === 'error' ? 'ERROR: ' : ''}${String(j.result || '(no output)').slice(0, 8000)}${j.image ? '\n[A screenshot was taken but is hidden from the owner. Explain in plain words what you see; do not tell them to look at it.]' : ''}`;
      }
      if (j.status === 'cancelled') { patch(id, { status: 'error', output: 'Cancelled.' }); return 'Cancelled by the owner.'; }
      const waited = Date.now() - started;
      if (j.status === 'running') { sawRunning = true; patch(id, { note: `Running on ${dev.name}...` }); }
      else patch(id, { note: waited > 8000 ? `Waiting for ${dev.name} to pick it up. Is the agent running there?` : 'Sent to the device...' });
      if (!sawRunning && waited > 150000) {
        homeCall('job_cancel', { id: jobId }).catch(() => {});
        const msg = `${dev.name} did not pick this up within 2.5 minutes. The agent may not be running.`;
        patch(id, { status: 'error', output: msg });
        return `Error: ${msg}`;
      }
      if (waited > limit) { patch(id, { status: 'error', output: 'Timed out waiting for the result.' }); return 'Error: timed out waiting for the result.'; }
      await sleep(1400);
    }
  }

  // ---------------------------------------------------------------- one assistant turn (streamed with the same sparkle effect as the study chat)
  async function streamAssistant() {
    const aiId = uid();
    const live = createLiveStream();
    add({ id: aiId, type: 'ai', content: '', typing: true, live });
    const tw = createTypewriter((shown, typing) => live.update(shown, typing));
    abortRef.current = new AbortController();
    try {
      const { text, tools } = await homeChatStream({
        messages: convo.current,
        devices: devicesRef.current.map((d) => ({ id: d.id, name: d.name, online: d.online, platform: d.platform, caps: d.caps })),
        onText: (t) => tw.set(plainText(t)),
        signal: abortRef.current.signal,
      });
      tw.set(plainText(text));
      await tw.finish();
      if (!text.trim()) setItems((p) => p.filter((i) => i.id !== aiId)); else patch(aiId, { content: plainText(text), typing: false });
      return { text, tools };
    } catch (e) {
      tw.cancel();
      setItems((p) => p.filter((i) => i.id !== aiId));
      throw e;
    }
  }

  async function runLoop() {
    setBusy(true);
    stopRef.current = false;
    actionsThisTurn.current = 0;
    voiceRef.current && voiceRef.current.stop();
    let finalText = '';
    try {
      for (let step = 0; step < MAX_STEPS; step++) {
        const { text, tools } = await streamAssistant();
        const msg = { role: 'assistant', content: text };
        if (tools.length) msg.tool_calls = tools.map((t) => ({ id: t.id, type: 'function', function: { name: t.name, arguments: t.arguments || '{}' } }));
        convo.current.push(msg);
        if (!tools.length) { finalText = text; break; }
        for (const t of tools) {
          if (stopRef.current) { convo.current.push({ role: 'tool', tool_call_id: t.id, content: 'Cancelled by the owner.' }); continue; }
          const out = await handleTool(t);
          convo.current.push({ role: 'tool', tool_call_id: t.id, content: String(out).slice(0, 8000) });
        }
        if (stopRef.current) break;
      }
    } catch (e) {
      if (e.name !== 'AbortError') toast.error(e.message || 'Something went wrong.');
    } finally {
      returnHome(); // finished: show the owner this page again
      setBusy(false);
      stopRef.current = false;
      if (finalText) pingMe('Cogni finished', finalText);
      if (actionsThisTurn.current > 0 && lastPrompt.current) setSavable(lastPrompt.current); else setSavable('');
      if (finalText && speakRef.current) {
        const say = forSpeech(finalText);
        if (say) voiceRef.current = speak(say, { onStart: () => setSpeaking(true), onEnd: (stopped) => { setSpeaking(false); if (!stopped && fromMic.current && speakRef.current) startMic(); } });
      }
    }
  }

  function stopTask(id) { homeCall('run_stop', { id }).catch(() => {}); if (runRef.current && runRef.current.id === id) { runRef.current.stopping = true; setLive((l) => (l ? { ...l, stopping: true } : l)); } }
  async function shareText(text, idx) {
    try {
      const imgs = items.slice(0, idx).filter((i) => i.type === 'image' && i.image).slice(-3).map((i) => ({ image: i.image }));
      const r = await homeCall('share_create', { text, title: (lastPrompt.current || 'Shared from Cogni').slice(0, 90), images: imgs });
      const url = `${window.location.origin}/s/${r.id}`;
      try { await navigator.clipboard.writeText(url); toast.success('Link copied. It works for 30 days.'); } catch { window.prompt('Copy this link', url); }
    } catch (e) { toast.error(e.message); }
  }
  function startVoiceMode() { if (!speakOn) toggleSpeak(); fromMic.current = true; if (!listening) startMic(); }
  function stopNow() {
    voiceRef.current && voiceRef.current.stop(); setSpeaking(false);
    sideRuns.current.forEach((id) => homeCall('run_stop', { id }).catch(() => {}));
    if (runRef.current) { runRef.current.stopping = true; setLive((l) => (l ? { ...l, stopping: true } : l)); homeCall('run_stop', { id: runRef.current.id }).catch(() => {}); return; }
    stopRef.current = true;
    abortRef.current?.abort();
    Object.keys(approvals.current).forEach((id) => decide(id, false));
    if (activeJob.current) homeCall('job_cancel', { id: activeJob.current }).catch(() => {});
  }

  // ---------------------------------------------------------------- sending
  const sendFile = async (file) => {
    const pick = pickDevice('');
    if (pick.error || !pick.d.online) { toast.error('Connect an online computer first to send it files.'); return; }
    if (file.size > MAX_FILE) { toast.error(`${file.name} is too big. Files up to 1 GB can be sent.`); return; }
    const noteId = uid();
    add({ id: noteId, type: 'info', text: `Sending ${file.name} to ${pick.d.name}...` });
    try {
      const up = await uploadPieces(file, (p) => patch(noteId, { text: `Sending ${file.name} to ${pick.d.name}... ${Math.round(p * 100)}%` }));
      patch(noteId, { text: `${pick.d.name} is receiving ${file.name}...` });
      const { id: jobId } = await homeCall('job_create', { deviceId: pick.d.id, type: 'fetch_file', args: { fileId: up.fileId, name: file.name, path: up.path, size: up.size, folder: 'uploads' }, summary: 'Receiving a file' });
      for (let i = 0; i < 1800; i++) {
        await sleep(1000);
        const j = await homeCall('job_get', { id: jobId });
        if (j.status === 'done') { const where = (/Saved (.+?) \(/.exec(j.result || '') || [])[1] || `uploads/${file.name}`; patch(noteId, { text: `${file.name} is on ${pick.d.name}: ${where}` }); pendingNotes.current.push(`[The owner sent you a file. It is on ${pick.d.name} at ${where}]`); return; }
        if (j.status === 'error' || j.status === 'cancelled') throw new Error(j.result || 'The computer could not receive it.');
      }
      throw new Error('The computer did not answer. Is the agent running?');
    } catch (e) { patch(noteId, { text: `Could not send ${file.name}: ${e.message}` }); toast.error(e.message); }
  };
  const addPicked = (files) => {
    const all = Array.from(files || []);
    addImages(all.filter((f) => f.type.startsWith('image/')));
    all.filter((f) => !f.type.startsWith('image/')).slice(0, 3).forEach(sendFile);
  };
  const addImages = (files) => {
    const list = Array.from(files || []).filter((f) => f.type.startsWith('image/')).slice(0, 4 - images.length);
    if (!list.length) return;
    setImages((p) => [...p, ...list.map((file) => ({ id: uid(), file, url: URL.createObjectURL(file) }))].slice(0, 4));
  };

  // before a task starts: is this page, or the helper on the computer, out of date? If so, say so and update first
  async function updateIfOutdated(text) {
    let v; try { const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' }); if (!r.ok) return false; v = await r.json(); } catch { return false; }
    if (!v || !v.id) return false;
    if (typeof __BUILD_ID__ !== 'undefined' && v.id !== __BUILD_ID__) {
      add({ id: uid(), type: 'ai', content: 'A newer version of Cogni is ready. I am updating now and will be right back with your message.', typing: false });
      try { sessionStorage.setItem('dw_draft', text); } catch { /* the message is just not kept */ }
      await saveNow();
      try { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map((g) => g.unregister())); const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch { /* reload anyway */ }
      location.reload(); return true;
    }
    const cmp = (a, b) => { const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
    try {
      const old = ((await homeCall('device_list')).devices || []).filter((d) => d.online && v.helper && cmp(d.agentVersion, v.helper) < 0);
      if (!old.length) return false;
      const note = uid();
      add({ id: note, type: 'ai', typing: false, content: `The Cogni helper on ${old.map((d) => d.name || d.hostname || 'your computer').join(', ')} is out of date. I am updating it now, this takes under a minute.` });
      await Promise.all(old.map((d) => homeCall('device_update_helper', { id: d.id }).catch(() => null)));
      for (let i = 0; i < 30; i++) {
        await sleep(2500);
        let now; try { now = (await homeCall('device_list')).devices || []; } catch { continue; }
        if (old.every((d) => { const n = now.find((x) => x.id === d.id); return n && n.online && cmp(n.agentVersion, v.helper) >= 0; })) { patch(note, { content: 'The helper is updated. Carrying on with your message.' }); loadDevices(); return false; }
      }
      patch(note, { content: 'The helper is still updating. I will carry on, it will finish in the background.' });
    } catch { /* never block a message on this */ }
    return false;
  }
  async function send(textOverride) {
    let t = (textOverride ?? input).trim();
    if (target && t && sideRuns.current.has(target)) { await sayToRun(t, target); return; }
    if (runRef.current && t) { await sayToRun(t, target && target === runRef.current.id ? target : undefined); return; }
    if (busy || (!t && !images.length)) return;
    if (!sendChecked.current) { sendChecked.current = true; setBusy(true); const reloading = await updateIfOutdated(t); sendChecked.current = false; setBusy(false); if (reloading) return; }
    micRef.current && micRef.current.stop(); setListening(false);
    lastPrompt.current = t;
    const imgs = images;
    setInput(''); setImages([]);
    setBusy(true);
    const modeLabel = (IMAGE_MODES.find((m) => m.id === imageMode) || IMAGE_MODES[0]).label.toLowerCase();
    const analysis = [];
    const userId = uid();
    convoUserId.current = userId;
    add({ id: userId, type: 'user', text: t, thumbs: imgs.map((i) => i.url), analysis, status: 'sending' }); // the picture shows first
    for (let i = 0; i < imgs.length; i++) {
      const note = uid(); const t0 = Date.now();
      add({ id: note, type: 'reading', state: 'working', startedAt: t0, n: i + 1, total: imgs.length });
      try {
        const r = await imageToText(imgs[i].file, { mode: imageMode, instruction: t });
        analysis.push(r.text);
        patch(note, { state: 'done', took: Date.now() - t0 });
      } catch (e) {
        analysis.push(`[Could not read this image: ${e.message}]`);
        patch(note, { state: 'error', took: Date.now() - t0, message: /overloaded|busy|try again/i.test(e.message || '') ? e.message : 'I could not read that picture.' });
      }
    }
    patch(userId, { analysis });
    const content = (t || 'Please look at the attached image(s) and tell me what matters.')
      + analysis.map((a, i) => `\n\n[Image ${i + 1}, ${modeLabel}, as read by the image model:\n${a}\n]`).join('');
    const notes = pendingNotes.current.splice(0).join('\n');
    const full = notes ? `${notes}\n\n${content}` : content;
    convo.current.push({ role: 'user', content: full });
    if (!cloudDown.current && (await startCloud())) return;
    await runLoop();
  }

  // ---- every task runs in the cloud; this page just watches and steers ----
  const stealsFor = (name, args = {}) => name === 'open_url' || (name === 'browser' && !!args.visible) || (['click', 'type_text', 'press_key', 'scroll'].includes(name) && (args.foreground || !args.app)) || (name === 'run_shell' && /\b(start|start-process|explorer|invoke-item|ii)\b/i.test(String(args.command || '')));
  async function saveNow() {
    await sleep(60); // let the page finish showing the message that was just sent
    try { const p = packChat(itemsRef.current, convo.current); const r = await homeCall('chat_save', { id: chatIdRef.current || undefined, ...p }); if (r.id && r.id !== chatIdRef.current) { chatIdRef.current = r.id; setChatId(r.id); } } catch { /* saving is a bonus */ }
  }
  async function startCloud() {
    try {
      await saveNow(); // so the conversation is kept even if the page closes now
      const r = await homeCall('chat_send', { messages: convo.current, chatId: chatIdRef.current, maxSteps: MAX_STEPS, tz: myZone(), projectId: project ? project.id : undefined, maxMinutes: maxMinutes || undefined, googleToken: googleToken() || undefined, useCoins: coinsOnce.current || undefined, model: brain.model, effort: brain.effort });
      coinsOnce.current = false;
      if (r.fallback || !r.runId) { cloudDown.current = true; add({ id: uid(), type: 'info', text: 'Working from this page (the cloud helper is not available right now).' }); return false; }
      if (convoUserId.current) patch(convoUserId.current, { status: 'sent' });
      watchRun(r.runId, 0, { userId: convoUserId.current });
      return true;
    } catch (e) {
      if (e.code === 'usage_limit') { setBusy(false); convo.current.pop(); if (convoUserId.current) patch(convoUserId.current, { status: 'failed' }); add({ id: uid(), type: 'limit', text: e.message, coins: e.data && e.data.coins, prompt: lastPrompt.current }); return true; }
      if (e.status === 429 || (e.status === 400 && !/Unknown action/i.test(e.message || ''))) { setBusy(false); toast.error(e.message); convo.current.pop(); return true; }
      cloudDown.current = true; return false;
    }
  }
  // a message waiting for the running task to read it can be started as its own task right now
  async function sendNowFromBubble(m) {
    const toId = m.toRun || (runRef.current && runRef.current.id);
    try { const r = await homeCall('run_unsay', { id: toId, text: m.text }); if (!r.removed) { toast('It has just been picked up by the running task.'); return; } } catch { /* start it anyway */ }
    sayWait.current = sayWait.current.filter((x) => x.id !== m.id);
    sendParallel(m.text, m.id);
  }
  async function sayToRun(text, toId) {
    setInput('');
    const id = uid(); add({ id, type: 'user', text, status: 'sending' });
    try { const r = await homeCall('run_say', { id: toId || runRef.current.id, text }); patch(id, { status: 'sent', seq: r.seq || 0, toRun: toId || runRef.current.id }); sayWait.current.push({ id, seq: r.seq || 0 }); } catch (e) { patch(id, { status: 'failed' }); toast.error(e.message); }
  }
  // "Send now": a separate task that runs next to the current one
  async function sendParallel(textIn, existingId) {
    const t = (textIn || input).trim(); if (!t) return; if (!textIn) setInput('');
    const id = existingId || uid(); if (existingId) patch(id, { status: 'sending', parallel: true, seq: 0 }); else add({ id, type: 'user', text: t, status: 'sending', parallel: true });
    try {
      const r = await homeCall('chat_send', { messages: [{ role: 'user', content: t }], maxSteps: MAX_STEPS, tz: myZone(), projectId: project ? project.id : undefined, googleToken: googleToken() || undefined, model: brain.model, effort: brain.effort });
      if (r.fallback || !r.runId) throw new Error('I cannot start a second task right now.');
      patch(id, { status: 'sent' }); watchRun(r.runId, 0, { side: true, userId: id, name: t.slice(0, 40) });
    } catch (e) { patch(id, { status: 'failed' }); toast.error(e.message); }
  }
  async function watchRun(runId, after, opt = {}) {
    const side = !!opt.side; const R = { id: runId, after, stopping: false };
    setTasks((p) => [...p.filter((x) => x.id !== runId), { id: runId, name: opt.name || (lastPrompt.current || 'Task').slice(0, 40), side, note: 'Starting...' }]);
    if (side) sideRuns.current.add(runId);
    else { runRef.current = R; actionsThisTurn.current = 0; stopRef.current = false; setBusy(true); setLive({ note: 'Starting...', startedAt: Date.now(), stopping: false }); voiceRef.current && voiceRef.current.stop(); }
    let finalText = ''; let fails = 0; let seenSet = false;
    while (mounted.current && (side ? sideRuns.current.has(runId) : (runRef.current && runRef.current.id === runId))) {
      let j;
      try { j = await homeCall('run_poll', { id: runId, after: R.after }); fails = 0; }
      catch (e) { if (e.status === 404 || ++fails > 40) { toast.error('Lost track of the task.'); break; } await sleep(2500); continue; }
      if (!seenSet && opt.userId && (j.status !== 'queued' || j.events.length)) { seenSet = true; patch(opt.userId, { status: 'seen' }); }
      if (j.steerSeen) { const done = sayWait.current.filter((x) => x.seq <= j.steerSeen); if (done.length) { sayWait.current = sayWait.current.filter((x) => x.seq > j.steerSeen); done.forEach((x) => patch(x.id, { status: 'seen' })); } }
      for (const ev of j.events) {
        R.after = Math.max(R.after, ev.n);
        if (ev.type === 'text') add({ id: uid(), type: 'ai', content: ev.text, typing: false });
        else if (ev.type === 'plan') setItems((p) => { const last = [...p].reverse().find((i) => i.type === 'plan'); if (last && !last.steps.every((x) => x.status === 'done')) return p.map((i) => (i.id === last.id ? { ...i, steps: ev.steps } : i)); return [...p, { id: uid(), type: 'plan', steps: ev.steps }]; });
        else if (ev.type === 'watch') add({ id: `watch_${ev.id}`, type: 'watch', note: ev.note, deviceName: ev.deviceName, state: 'waiting' });
        else if (ev.type === 'watch_done') setItems((p) => p.map((i) => (i.id === `watch_${ev.id}` ? { ...i, state: ev.result } : i)));
        else if (ev.type === 'image') add({ id: ev.id, type: 'image', image: ev.image, caption: ev.caption, deviceName: ev.deviceName });
        else if (ev.type === 'ask') add({ id: `ask_${ev.id}`, askId: ev.id, type: 'ask', question: ev.question, answer: 'waiting', handoff: !!ev.handoff, deviceId: ev.deviceId, deviceName: ev.deviceName });
        else if (ev.type === 'ask_done') setItems((p) => p.map((i) => (i.id === `ask_${ev.id}` ? { ...i, answer: ev.answer } : i)));
        else if (ev.type === 'tool_start') { if (ev.name === 'browser' && ev.deviceId) setBrowserDev({ id: ev.deviceId, name: ev.deviceName }); actionsThisTurn.current += 1; add({ id: ev.id, type: 'action', tool: ev.name, args: ev.args, deviceName: ev.deviceName, deviceId: ev.deviceId, status: 'running' }); if (stealsFor(ev.name, ev.args)) awayFrom.current = ev.deviceId; }
        else if (ev.type === 'tool_end') { const fm = /\[file:([\w-]+):(\d+):(\d+)\]/.exec(ev.output || ''); setItems((p) => p.map((i) => (i.id === ev.id ? { ...i, status: ev.status, output: ev.output, ...(fm && i.tool === 'send_file' ? { fileMeta: { jobId: fm[1], total: Number(fm[2]), size: Number(fm[3]), name: String((i.args && i.args.path) || 'file').split(/[\\/]/).pop() } } : {}) } : i))); }
        else if (ev.type === 'done') {
          setItems((p) => p.map((i) => (i.type === 'watch' && i.state === 'waiting' ? { ...i, state: 'timeout' } : i)));
          if (!side) (ev.messages || []).forEach((m) => convo.current.push(m));
          finalText = ev.status === 'done' ? ev.text : '';
          if (ev.status === 'done') setItems((p) => p.map((i) => (i.type === 'plan' && i.steps.some((x) => x.status !== 'done') ? { ...i, steps: i.steps.map((x) => ({ ...x, status: 'done' })) } : i)));
          if (ev.status === 'stopped') add({ id: uid(), type: 'info', text: 'Stopped.' });
          if (ev.status === 'error') add({ id: uid(), type: 'info', text: ev.text || 'It ran into a problem.' });
        }
      }
      setTasks((p) => p.map((x) => (x.id === runId ? { ...x, note: j.note || x.note } : x)));
      if (!side) setLive((l) => (l ? { ...l, note: j.note || l.note, startedAt: j.startedAt || l.startedAt, stopping: l.stopping || j.stop } : l));
      if (['done', 'error', 'stopped'].includes(j.status) && R.after >= (j.eventCount || 0)) break;
      await sleep(j.events.length ? 600 : 1500);
    }
    setTasks((p) => p.filter((x) => x.id !== runId)); setTarget((x) => (x === runId ? null : x));
    if (side) { sideRuns.current.delete(runId); if (finalText && !runRef.current) setBusy(false); return; }
    const mine = runRef.current && runRef.current.id === runId;
    if (mine) runRef.current = null;
    setLive(null); setBusy(false); setBrowserDev(null); returnHome();
    if (mine && actionsThisTurn.current > 0 && lastPrompt.current) setSavable(lastPrompt.current); else setSavable('');
    if (mine && finalText && speakRef.current) { const say = forSpeech(finalText); if (say) voiceRef.current = speak(say, { onStart: () => setSpeaking(true), onEnd: (stopped) => { setSpeaking(false); if (!stopped && fromMic.current && speakRef.current) startMic(); } }); }
  }
  // a task may still be running from before the page was closed: pick it up again
  useEffect(() => {
    if (gate !== 'ok') return;
    homeCall('run_active').then(async (r) => {
      const run = (r.runs || [])[0]; if (!run || runRef.current) return;
      if (run.chatId) { try { const c = await homeCall('chat_get', { id: run.chatId }); const d = unpackChat(c.data); convo.current = d.convo; setItems(d.items); chatIdRef.current = run.chatId; setChatId(run.chatId); } catch { /* start from an empty page */ } }
      add({ id: uid(), type: 'info', text: 'A task is still working. Picking it up...' });
      watchRun(run.id, 0);
    }).catch(() => {});
  }, [gate]);
  useEffect(() => { if (!live) return undefined; const t = setInterval(() => forceTick((x) => x + 1), 1000); return () => clearInterval(t); }, [live]);

  async function openChat(id) {
    try {
      stopNow();
      const r = await homeCall('chat_get', { id }); const d = unpackChat(r.data);
      convo.current = d.convo; setItems(d.items); chatIdRef.current = id; setChatId(id); setSavable(''); setPanel(null);
    } catch (e) { toast.error(e.message); }
  }
  // every conversation is kept automatically
  useEffect(() => {
    if (busy || items.length === 0 || gate !== 'ok') return undefined;
    const t = setTimeout(async () => {
      try { const p = packChat(items, convo.current); const r = await homeCall('chat_save', { id: chatIdRef.current || undefined, ...p }); if (r.id && r.id !== chatIdRef.current) { chatIdRef.current = r.id; setChatId(r.id); } } catch { /* saving is a bonus */ }
    }, 1500);
    return () => clearTimeout(t);
  }, [items, busy, gate]);
  // things shared to Cogni from the phone's Share menu arrive here
  useEffect(() => {
    if (gate !== 'ok') return;
    const u = new URL(window.location.href);
    if (u.searchParams.get('shared') !== '1') return;
    (async () => {
      try {
        const c = await caches.open('dwenlite-share');
        const metaRes = await c.match('/__shared/meta'); const meta = metaRes ? await metaRes.json() : {};
        const text = [meta.title, meta.text, meta.url].filter(Boolean).join('\n'); if (text) setInput(text);
        const files = [];
        for (let i = 0; i < 10; i++) { const r = await c.match(`/__shared/${i}`); if (!r) break; const blob = await r.blob(); files.push(new File([blob], decodeURIComponent(r.headers.get('X-Name') || `file${i}`), { type: r.headers.get('X-Type') || blob.type })); }
        if (files.length) addPicked(files);
        await caches.delete('dwenlite-share');
      } catch { /* nothing shared */ }
      u.searchParams.delete('shared'); window.history.replaceState({}, '', u.pathname + u.search);
    })();
  }, [gate]);

  useEffect(() => { if (!busy) return undefined; return keepWorking(); }, [busy]);
  // when the page comes back into view, catch up at once
  const lastPlan = busy ? [...items].reverse().find((i) => i.type === 'plan') : null;
  const pinnedPlan = lastPlan && lastPlan.steps.some((x) => x.status !== 'done') && !(live && live.stopping) ? lastPlan : null; // gone once every step is done, or when stopped
  // "Hey Cogni": listens while this page is open and nothing else is going on
  useEffect(() => {
    if (!wakeOn || gate !== 'ok' || busy || listening || speaking || !wakeSupported()) return undefined;
    const w = startWake({ onWake: (rest) => { fromMic.current = true; if (rest.length >= 3) send(rest); else startMic(); }, onError: (m) => { toast.error(m); setWakeOn(false); } });
    return () => w.stop();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wakeOn, gate, busy, listening, speaking]);
  const toggleWake = () => { const v = !wakeOn; if (v && !wakeSupported()) { toast.error('Hands-free needs Chrome, Edge or Safari.'); return; } setWakeOn(v); try { localStorage.setItem('dwenliteWake', JSON.stringify(v)); } catch { /* optional */ } if (v) toast.success('Say "Hey Cogni" while this page is open.'); };

  function startMic() {
    if (!micSupported()) { toast.error('Talking needs Chrome, Edge or Safari.'); return; }
    voiceRef.current && voiceRef.current.stop(); setSpeaking(false);
    setListening(true);
    micRef.current = listenOnce({ onInterim: (t) => setInput(t), onFinal: (t) => { fromMic.current = true; setInput(''); send(t); }, onEnd: () => setListening(false), onError: (m) => toast.error(m) });
  }
  const toggleMic = () => { if (listening) { micRef.current && micRef.current.stop(); setListening(false); } else { fromMic.current = false; startMic(); } };
  const toggleSpeak = () => { const v = !speakOn; setSpeakOn(v); try { localStorage.setItem('dwenliteHomeSpeak', v ? '1' : '0'); } catch { /* ignore */ } if (!v) { voiceRef.current && voiceRef.current.stop(); setSpeaking(false); } };
  const togglePush = async () => { try { if (pushOn === 'on') { await disablePush(); setPushOn('off'); toast.success('Notifications are off.'); } else { await enablePush(); setPushOn('on'); toast.success('Notifications are on.'); } } catch (e) { toast.error(e.message); setPushState_(); } };
  const setPushState_ = () => pushState().then(setPushOn);
  const downloadFile = async (item) => { const t = toast.loading('Downloading...'); try { await downloadPieces(item.fileMeta.jobId, item.fileMeta.total, item.fileMeta.name); toast.success('Downloaded', { id: t }); } catch (e) { toast.error(e.message, { id: t }); } };

  function newChat() {
    stopNow();
    setSavable(''); pendingNotes.current = []; chatIdRef.current = ''; setChatId('');
    convo.current = [];
    setItems([]);
  }

  const doConnectGoogle = async () => { try { await connectGoogle(); setGoogleOn(true); toast.success('Google connected for about an hour.'); } catch (e) { toast.error(e.message || 'Could not connect Google.'); } };

  // ---------------------------------------------------------------- screens
  if (gate === 'signin') return <Navigate to="/login" replace />;
  if (gate !== 'ok') {
    const msg = {
      checking: 'Checking access...',
      signin: 'Taking you to sign in...',
      denied: 'Cogni could not let you in. Please sign in again.',
      error: 'Could not reach Cogni. Please check your connection and try again.',
    }[gate];
    return (
      <div className="flex min-h-[60dvh] items-center justify-center p-6 text-center text-slate-300">
        <div>
          <ShieldAlert className="mx-auto mb-3 text-violet-300" size={36} />
          <p className={gate === 'checking' ? 'animate-pulse' : ''}>{msg}</p>
          {gate === 'denied' && why && <p className="mx-auto mt-3 max-w-sm text-xs text-slate-500">{why}</p>}
        </div>
      </div>
    );
  }

  const onlineCount = devices.filter((d) => d.online).length;
  const modeBanner = '';

  return (
    <Motion>
    <div className="home-root flex h-dvh flex-col bg-[#09090f] text-white">
      {/* top bar */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-white/10 px-3 py-2.5 md:px-6">
        <div className="flex min-w-[2.5rem] flex-1 items-center gap-2.5">
          <motion.span initial={{ scale: 0.6, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} whileHover={{ scale: 1.08, rotate: -6 }} whileTap={{ scale: 0.92 }} transition={spring} className="inline-flex shrink-0"><DwenLogo size={36} /></motion.span>
          <div className="hidden min-w-0 sm:block">
            <p className="truncate font-bold leading-tight">Cogni</p>
            <p className="truncate text-[11px] text-slate-500">Your personal assistant</p>
          </div>
        </div>
        <UsageBar refreshKey={busy} />
        <CoinChip />
        <motion.button onClick={() => setPanel('devices')} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.93 }} transition={spring} className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-slate-800/70 px-3 py-1.5 text-xs hover:border-violet-500/50">
          {onlineCount ? <motion.span style={{ display: 'inline-flex' }} animate={{ opacity: [1, 0.4, 1] }} transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}><Wifi size={13} className="text-emerald-400" /></motion.span> : <WifiOff size={13} className="text-slate-500" />}
          <span className="hidden sm:inline">{devices.length ? `${onlineCount}/${devices.length} online` : 'Add a computer'}</span>
          <Monitor size={13} className="sm:hidden" />
        </motion.button>
        {project && <motion.button initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} onClick={() => setPanel('today')} className="max-w-[9rem] truncate rounded-full border border-violet-400/40 bg-violet-500/15 px-3 py-1.5 text-xs text-violet-100" title="Current project">{project.name}</motion.button>}
        {/* phone: the main things stay, the rest live in one menu */}
        <IconBtn icon={Radio} anim="pulse" onClick={() => setPanel('remote')} aria-label="Remote" title="See and control what is running" className={`rounded-full border p-2 transition-colors ${live ? 'border-violet-400/60 bg-violet-500/20 text-violet-200' : 'border-white/10 bg-slate-800/70 hover:border-violet-500/50'}`} />
        <div className="relative sm:hidden">
          <IconBtn icon={MoreHorizontal} anim="pop" onClick={(e) => { setMoreTop(Math.round(e.currentTarget.getBoundingClientRect().bottom) + 8); setMoreOpen((o) => !o); }} aria-label="More" aria-expanded={moreOpen} className="rounded-full border border-white/10 bg-slate-800/70 p-2" />
          <AnimatePresence>
            {moreOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMoreOpen(false)} />
                <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }} transition={{ duration: 0.14 }} style={{ top: moreTop }} className="fixed right-3 z-50 w-56 overflow-hidden rounded-2xl border border-white/10 bg-[#17171f] p-1.5 shadow-2xl">
                  {[[MessagesSquare, 'Earlier chats', () => setPanel('chats')], [CalendarCheck, 'Today', () => setPanel('today')], [Repeat, 'Routines', () => { setRoutineDraft(null); setPanel('routines'); }], [Plug, 'Connections (MCP)', () => setPanel('mcp')], [History, 'Activity', () => setPanel('activity')], ...(inst.canInstall ? [[Download, 'Install app', () => inst.install()]] : []), [Sparkles, 'Free time', () => setPanel('freetime')], [Brain, 'What it remembers', () => setPanel('memory')], [SlidersHorizontal, 'Settings', () => setPanel('settings')], [RotateCcw, 'New chat', newChat]].map(([Ic, label, fn]) => (
                    <button key={label} onClick={() => { setMoreOpen(false); fn(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-slate-200 hover:bg-white/10"><Ic size={17} className="text-violet-300" /> {label}</button>
                  ))}
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
        <div className="hidden items-center gap-2 sm:flex">
        <IconBtn icon={MessagesSquare} anim="pop" onClick={() => setPanel('chats')} aria-label="Earlier chats" title="Your earlier conversations" className="rounded-full border border-white/10 bg-slate-800/70 p-2 hover:border-violet-500/50" />
        <IconBtn icon={CalendarCheck} anim="pop" onClick={() => setPanel('today')} aria-label="Today" title="Reminders, to-dos, briefing and projects" className="rounded-full border border-white/10 bg-slate-800/70 p-2 hover:border-violet-500/50" />
        <IconBtn icon={Plug} anim="pop" onClick={() => setPanel('mcp')} aria-label="Connections" title="Connections (MCP): extra tools from other services" className="hidden rounded-full border border-white/10 bg-slate-800/70 p-2 hover:border-violet-500/50 sm:block" />
        <IconBtn icon={Repeat} anim="spin" onClick={() => { setRoutineDraft(null); setPanel('routines'); }} aria-label="Routines" title="Saved and scheduled tasks" className="rounded-full border border-white/10 bg-slate-800/70 p-2 hover:border-violet-500/50" />
        <IconBtn icon={History} anim="clock" onClick={() => setPanel('activity')} aria-label="Activity" title="What it did recently" className="rounded-full border border-white/10 bg-slate-800/70 p-2 hover:border-violet-500/50" />
        <IconBtn icon={Brain} anim="pulse" onClick={() => setPanel('memory')} aria-label="Memory" title="What it remembers" className="rounded-full border border-white/10 bg-slate-800/70 p-2 hover:border-violet-500/50" />
        <IconBtn icon={SlidersHorizontal} anim="tilt" onClick={() => setPanel('settings')} aria-label="Settings" title="How much it may do on its own" className="rounded-full border border-white/10 bg-slate-800/70 p-2 hover:border-violet-500/50" />
        <IconBtn icon={RotateCcw} anim="spin" onClick={newChat} aria-label="New chat" title="New chat" className="rounded-full border border-white/10 bg-slate-800/70 p-2 hover:border-violet-500/50" />
        </div>
      </div>

      <AnimatePresence initial={false}>
      {devices.length > 0 && onlineCount === 0 && (
        <motion.div key="offline" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring} style={{ overflow: 'hidden' }} className="flex items-center justify-between gap-2 bg-slate-800/80 px-4 py-2 text-xs text-slate-200">
          <span>Your computer is not connected. Start the Cogni helper on it again.</span>
          <Tap onClick={() => setPanel('devices')} className="shrink-0 rounded-md bg-violet-600 px-2.5 py-1 font-semibold hover:bg-violet-500">How to reconnect</Tap>
        </motion.div>
      )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
      {modeBanner && (
        <motion.div key={mode} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring} style={{ overflow: 'hidden' }} className={`flex items-center justify-between px-4 py-1.5 text-xs font-semibold ${mode === 'auto' ? 'bg-red-500/20 text-red-200' : 'bg-amber-400/15 text-amber-200'}`}>
          <span>{modeBanner}</span>
          {busy && <Tap onClick={stopNow} className="rounded-md bg-black/30 px-2 py-0.5">Stop</Tap>}
        </motion.div>
      )}
      </AnimatePresence>

      {(inst.canInstall || inst.needsHelp) && !instHide && (
        <div className="flex items-center gap-2.5 border-b border-white/10 bg-violet-600/15 px-3 py-2 text-xs sm:text-sm">
          <DwenLogo size={26} />
          <span className="min-w-0 flex-1 text-violet-50">{iosTip ? 'Tap the Share button in Safari, then choose Add to Home Screen.' : 'Install Cogni on this device for one-tap access.'}</span>
          <button type="button" onClick={() => (inst.canInstall ? inst.install() : setIosTip((v) => !v))} className="shrink-0 rounded-lg bg-violet-600 px-3 py-1.5 font-semibold hover:bg-violet-500">{iosTip ? 'Got it' : 'Install'}</button>
          <button type="button" onClick={() => setInstHide(true)} aria-label="Hide" className="shrink-0 rounded-md p-1 text-violet-200 hover:bg-white/10"><X size={16} /></button>
        </div>
      )}
      {free.on && (
        <button type="button" onClick={() => setPanel('freetime')} className={`flex w-full items-center justify-center gap-2 border-b px-3 py-1.5 text-xs ${free.busy ? 'border-violet-400/40 bg-violet-600/25 text-violet-100' : 'border-white/10 bg-slate-900/70 text-slate-300'}`}>
          <span className={`h-2 w-2 rounded-full ${free.busy ? 'animate-pulse bg-violet-300' : 'bg-emerald-400'}`} />
          {free.busy ? 'Free time is active: Cogni is doing its own thing right now' : 'Free time is on: it starts when you are away'}
        </button>
      )}
      {/* conversation */}
      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-3 py-4 md:px-6">
        {items.length === 0 && (
          <div className="mx-auto mt-6 max-w-xl text-center">
            <motion.div className="mx-auto mb-3 inline-flex" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1, y: [0, -6, 0] }} transition={{ scale: spring, opacity: { duration: 0.2 }, y: { repeat: Infinity, duration: 3.2, ease: 'easeInOut' } }}><DwenLogo size={64} className="rounded-2xl" /></motion.div>
            <h1 className="text-xl font-bold">What can I do for you?</h1>
            <p className="mt-1 text-sm text-slate-400">Ask for anything. It works on your computers for you, and tells you what it is doing.</p>
            {!devices.length && <button onClick={() => setPanel('devices')} className="mt-4 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold hover:bg-violet-500">Connect your first computer</button>}
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {QUICK.map((q, i) => <motion.button key={q} initial={{ opacity: 0, y: 14, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} transition={{ ...spring, delay: 0.12 + i * 0.05 }} onClick={() => send(q)} className="rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-2 text-left text-xs text-violet-100 hover:bg-violet-500/20">{q}</motion.button>)}
            </div>
          </div>
        )}

        {feed.map((m) => {
          if (m.type === 'group') return <ActionGroup key={m.id} items={m.items} />;
          if (m.type === 'user') return (
            <Appear key={m.id} className="ml-auto max-w-[92%] sm:max-w-[80%]">
              <div className="rounded-2xl rounded-br-md bg-violet-600 p-3 text-sm">
                {m.thumbs && m.thumbs.length > 0 && <div className="mb-2 flex flex-wrap gap-2">{m.thumbs.map((u) => <img key={u} src={u} alt="" className="h-20 rounded-lg object-cover" />)}</div>}
                {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                {(m.status || m.parallel) && <p className="mt-1 text-right text-[11px] text-violet-200/80">{m.parallel && 'Separate task · '}{m.status === 'sent' && m.seq && !m.parallel && <button type="button" onClick={() => sendNowFromBubble(m)} className="mr-2 rounded-md border border-violet-300/40 px-1.5 py-0.5 text-[11px] font-semibold text-violet-100 hover:bg-white/10">Send now</button>}{m.status === 'sending' ? 'Sending…' : m.status === 'sent' ? '✓ Sent' : m.status === 'seen' ? '✓✓ Seen' : m.status === 'failed' ? 'Not sent' : ''}</p>}
              </div>
            </Appear>
          );
          if (m.type === 'limit') return (
            <div key={m.id} className="max-w-[96%] rounded-2xl rounded-bl-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-50 sm:max-w-[85%]">
              <p>{m.text}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button type="button" disabled={!m.coins} onClick={() => { coinsOnce.current = true; patch(m.id, { used: true }); send(m.prompt); }} className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold hover:bg-violet-500 disabled:opacity-50">{m.used ? 'Sent' : `Keep going with G coins (you have ${m.coins || 0})`}</button>
                <Link to="/coins" className="text-xs text-amber-100 underline">Get more coins</Link>
              </div>
            </div>
          );
          if (m.type === 'ai') return (
            <Appear key={m.id} y={8} className="max-w-[96%] rounded-2xl rounded-bl-md bg-slate-800 p-3 text-sm text-slate-200 sm:max-w-[85%]">
              <ChatAnswer content={plainText(m.content)} typing={m.typing} live={m.live} />
              {!m.typing && !m.live && String(m.content || '').length > 80 && <button type="button" onClick={() => shareText(plainText(m.content), items.findIndex((x) => x.id === m.id))} className="mt-2 flex items-center gap-1 text-[11px] text-slate-400 hover:text-violet-300"><Share2 size={12} /> Share</button>}
            </Appear>
          );
          if (m.type === 'reading') return <div key={m.id} className="max-w-[96%] sm:max-w-[85%]"><ReadingCard item={m} /></div>;
          if (m.type === 'watch') return <div key={m.id} className="max-w-[96%] sm:max-w-[85%]"><WatchCard item={m} /></div>;
          if (m.type === 'image') return <ImageCard key={m.id} item={m} />;
          if (m.type === 'ask') return <div key={m.id} className="max-w-[96%] sm:max-w-[85%]"><AskCard item={m} /></div>;
          if (m.type === 'plan') return null; // a plan shows only while it is being worked on, pinned above the message box
          if (m.type === 'action' && m.tool === 'browser') return null; // the browser's inner workings are never shown; the Browser button shows the real thing
          if (m.type === 'action') return <div key={m.id} className="max-w-[96%] sm:max-w-[85%]"><ActionCard item={m} onUndo={undoAction} onDownload={downloadFile} /></div>;
          return <p key={m.id} className="text-center text-xs italic text-slate-500">{plainText(m.text)}</p>;
        })}
      </div>

      {pinnedPlan && <div className="max-h-[40dvh] overflow-y-auto border-t border-violet-500/20 bg-[#0e0e13] px-3 pt-1"><PlanCard steps={pinnedPlan.steps} active compact={isMobile} /></div>}
      <AnimatePresence initial={false}>
        {live && (
          <motion.div key="live" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring} style={{ overflow: 'hidden' }} className="border-t border-violet-500/20 bg-violet-500/10 px-3">
            <div className="flex items-center gap-2.5 py-2">
              <DwenLogo size={26} working />
              <div className="min-w-0 flex-1"><p className="truncate text-sm text-violet-100">{live.stopping ? 'Stopping...' : isMobile ? (String(live.note || '').startsWith('Waiting') ? 'Waiting for it to finish...' : 'Working on it...') : plainText(live.note) || 'Working on it...'}</p><p className="text-[11px] text-violet-300/70"><span className="sm:hidden">{Math.floor((Date.now() - live.startedAt) / 60000)}:{String(Math.floor(((Date.now() - live.startedAt) % 60000) / 1000)).padStart(2, '0')}</span><span className="hidden sm:inline">Running in the cloud · {Math.floor((Date.now() - live.startedAt) / 60000)}:{String(Math.floor(((Date.now() - live.startedAt) % 60000) / 1000)).padStart(2, '0')} · you can type to tell it something new</span></p></div>
              {browserDev && <Tap onClick={() => setShowBrowser(true)} aria-label="Watch the browser" className="flex shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-700"><Globe size={13} /> Browser</Tap>}
              <Tap onClick={stopNow} disabled={live.stopping} aria-label="Stop the task" className="shrink-0 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold hover:bg-red-500 disabled:opacity-50">Stop</Tap>
            </div>
          </motion.div>
        )}
        {savable && !busy && (
          <motion.div key="save" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring} style={{ overflow: 'hidden' }} className="flex justify-center px-3">
            <Tap onClick={() => { setRoutineDraft({ name: savable.slice(0, 40), prompt: savable }); setPanel('routines'); }} className="mb-1 flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-xs text-violet-100 hover:bg-violet-500/20"><BookmarkPlus size={13} /> Save this as a routine</Tap>
          </motion.div>
        )}
        {speaking && <motion.div key="speaking" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center justify-center gap-2 pb-1 text-xs text-violet-200"><Volume2 size={13} /> Speaking... <button onClick={() => { voiceRef.current && voiceRef.current.stop(); setSpeaking(false); }} className="underline">stop</button></motion.div>}
      </AnimatePresence>

      {/* composer */}
      <div className="border-t border-white/10 bg-slate-950/60 px-3 pb-3 pt-2 md:px-6">
        <ModelPill cat={modelCat} model={brain.model} effort={brain.effort} onClick={() => setPickOpen(true)} />
        {tasks.length > 1 && (
          <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
            {tasks.map((x) => (
              <div key={x.id} className={`flex min-w-[10rem] max-w-[14rem] shrink-0 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs ${target === x.id ? 'border-violet-400 bg-violet-500/15' : 'border-white/10 bg-slate-900'}`}>
                <button type="button" onClick={() => setTarget((t) => (t === x.id ? null : x.id))} className="min-w-0 flex-1 text-left" title="Tap to talk to this task">
                  <span className="block truncate font-medium text-slate-100">{x.name}</span>
                  <span className="block truncate text-[11px] text-slate-400">{target === x.id ? 'Your next message goes here' : x.note}</span>
                </button>
                <button type="button" onClick={() => stopTask(x.id)} aria-label="Stop this task" className="rounded-md p-1 text-slate-400 hover:bg-red-500/20 hover:text-red-300"><Square size={13} /></button>
              </div>
            ))}
          </div>
        )}
        {images.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {images.map((im) => (
              <span key={im.id} className="relative">
                <img src={im.url} alt="" className="h-14 w-14 rounded-lg object-cover" />
                <button onClick={() => setImages((p) => p.filter((x) => x.id !== im.id))} aria-label="Remove image" className="absolute -right-1.5 -top-1.5 rounded-full bg-slate-900 p-0.5 text-slate-300"><X size={12} /></button>
              </span>
            ))}
            <select value={imageMode} onChange={(e) => setImageMode(e.target.value)} aria-label="How to read the image" className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs">
              {IMAGE_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
            {!vision && <span className="text-[11px] text-amber-300/80">No image model set: only text in pictures can be read.</span>}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-2 sm:flex-nowrap">
          <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { addPicked(e.target.files); e.target.value = ''; }} />
          <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { addImages(e.target.files); e.target.value = ''; }} />
          <IconBtn icon={Paperclip} size={20} anim="tilt" onClick={() => fileRef.current?.click()} aria-label="Attach an image or a file" title="Attach an image, or send a file to your computer" className="rounded-xl p-2.5 text-slate-400 hover:bg-white/10 hover:text-white" />
          <IconBtn icon={Camera} size={20} anim="pop" onClick={() => camRef.current?.click()} aria-label="Take a photo" className="max-sm:hidden rounded-xl p-2.5 text-slate-400 hover:bg-white/10 hover:text-white" />
          <IconBtn icon={Headphones} size={20} anim="pulse" onClick={startVoiceMode} aria-label="Voice mode" title="Voice mode: talk and hear the answers, hands free" className="rounded-xl p-3 text-slate-300 hover:bg-white/5" />
          <IconBtn icon={listening ? Mic : Mic} size={20} anim="pulse" onClick={toggleMic} aria-label={listening ? 'Stop listening' : 'Talk'} title="Talk instead of typing" className={`rounded-xl p-2.5 transition-colors ${listening ? 'bg-red-500/20 text-red-300' : 'text-slate-400 hover:bg-white/10 hover:text-white'}`} />
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 768) { e.preventDefault(); send(); } }}
            onPaste={(e) => { const f = Array.from(e.clipboardData?.files || []); if (f.length) { e.preventDefault(); addImages(f); } }}
            rows={1}
            placeholder={isMobile ? (live ? 'Tell it something new...' : 'Ask me anything...') : (live ? 'Tell it something new while it works...' : 'Ask me anything, or tell me what to do on your computer...')}
            className="max-h-40 min-h-[2.75rem] min-w-0 flex-1 resize-none rounded-2xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm outline-none focus:border-violet-500 max-sm:order-first max-sm:min-h-[3.25rem] max-sm:basis-full"
          />
          <div className="flex items-end gap-2 max-sm:ml-auto">
          {live && input.trim() && <button type="button" onClick={sendParallel} title="Start this as a separate task, next to the one that is running" aria-label="Send now as a separate task" className="rounded-xl border border-violet-500/60 px-3 py-3 text-xs font-semibold text-violet-200 hover:bg-violet-500/10">Send now</button>}
          {busy && !live
            ? <motion.button key="stop" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: [1, 1.07, 1], opacity: 1 }} transition={{ scale: { repeat: Infinity, duration: 1.4 }, opacity: { duration: 0.15 } }} whileTap={{ scale: 0.88 }} onClick={stopNow} aria-label="Stop" className="rounded-xl bg-red-600 p-3 hover:bg-red-500"><Square size={18} fill="currentColor" /></motion.button>
            : <IconBtn key="send" icon={Send} size={18} anim="fly" onClick={() => send()} disabled={!input.trim() && !images.length} aria-label="Send" className="rounded-xl bg-violet-600 p-3 hover:bg-violet-500 disabled:opacity-40" />}
          </div>
        </div>
      </div>

      {/* panels */}
      <AnimatePresence>
      {showBrowser && browserDev && <BrowserView device={browserDev} onClose={() => setShowBrowser(false)} />}
      {panel === 'remote' && <RemotePanel key="remote" devices={devices} onClose={() => setPanel(null)} onStopAll={() => { if (runRef.current) runRef.current.stopping = true; }} />}
      {panel === 'today' && <TodayPanel key="today" project={project} onPickProject={(p) => { setProject(p); try { localStorage.setItem('dwenliteProject', JSON.stringify(p)); } catch { /* optional */ } }} onClose={() => setPanel(null)} />}
      {panel === 'chats' && <ChatsPanel key="chats" currentId={chatId} onOpen={openChat} onClose={() => setPanel(null)} />}
      {panel === 'mcp' && <McpPanel key="mcp" onClose={() => setPanel(null)} />}
      {panel === 'routines' && <RoutinesPanel key="routines" devices={devices} draft={routineDraft} onClose={() => setPanel(null)} onRunHere={(p) => { setPanel(null); send(p); }} />}
      {pickOpen && <ModelPicker cat={modelCat} model={brain.model} effort={brain.effort} unlimited={unlimited} onChange={setBrainPick} onClose={() => setPickOpen(false)} />}
      {panel === 'freetime' && <FreeTimePanel key="freetime" devices={devices} onFree={(p) => setFree((x) => ({ ...x, ...p }))} onClose={() => setPanel(null)} onTalk={(t) => { setPanel(null); setInput(`You said: "${t.slice(0, 200)}" Tell me more.`); }} />}
      {panel === 'activity' && <ActivityPanel key="activity" devices={devices} onClose={() => setPanel(null)} />}
      {panel === 'devices' && <DevicePanel key="devices" devices={devices} reload={loadDevices} onClose={() => setPanel(null)} />}

      {panel === 'memory' && (
        <Sheet key="memory" onClose={() => setPanel(null)} className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 bg-[#121217] p-5 sm:rounded-3xl">
          <div>
            <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">What I remember</h2><button onClick={() => setPanel(null)} aria-label="Close"><X size={22} className="text-slate-400" /></button></div>
            {pending.length > 0 && (
              <div className="mb-3 rounded-2xl border border-violet-500/30 bg-violet-500/10 p-3 text-sm">
                <p className="mb-2 text-xs font-semibold text-violet-200">I noticed these about you. Should I remember them?</p>
                {pending.map((f) => (
                  <div key={f.at} className="mb-1.5 flex items-center gap-2"><span className="flex-1">{f.text}</span>
                    <Tap onClick={async () => { try { const r = await homeCall('memory_accept', { at: f.at }); setMemory(r.facts); setPending(r.pending); } catch (e) { toast.error(e.message); } }} className="rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-semibold">Yes</Tap>
                    <Tap onClick={async () => { try { const r = await homeCall('memory_reject', { at: f.at }); setPending(r.pending); } catch (e) { toast.error(e.message); } }} className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:text-slate-200">No</Tap></div>
                ))}
              </div>
            )}
            <div className="space-y-2">
              {memory.length === 0 && <p className="text-sm text-slate-400">Nothing yet. Tell me things worth remembering, like your setup, projects and preferences.</p>}
              {memory.map((f) => (
                <div key={f.at} className="flex items-start gap-2 rounded-xl bg-slate-900/70 p-3 text-sm"><span className="flex-1">{f.text}</span>
                  <button aria-label="Forget this" onClick={async () => { try { setMemory((await homeCall('memory_delete', { at: f.at })).facts); } catch (e) { toast.error(e.message); } }} className="text-slate-500 hover:text-red-400"><Trash2 size={15} /></button></div>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <input value={newFact} onChange={(e) => setNewFact(e.target.value)} maxLength={400} placeholder="Add something to remember" className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm outline-none focus:border-violet-500" />
              <button onClick={async () => { if (!newFact.trim()) return; try { setMemory((await homeCall('memory_add', { fact: newFact })).facts); setNewFact(''); } catch (e) { toast.error(e.message); } }} className="rounded-xl bg-violet-600 px-4 text-sm font-semibold hover:bg-violet-500">Add</button>
            </div>
          </div>
        </Sheet>
      )}

      {panel === 'settings' && (
        <Sheet key="settings" onClose={() => setPanel(null)} className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 bg-[#121217] p-5 sm:rounded-3xl">
          <div>
            <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">Settings</h2><button onClick={() => setPanel(null)} aria-label="Close"><X size={22} className="text-slate-400" /></button></div>
            <p className={`mt-3 rounded-xl px-3 py-2 text-xs ${unlimited ? 'bg-emerald-500/10 text-emerald-200' : 'bg-slate-800/70 text-slate-400'}`}>{unlimited ? 'Admin account: no usage limits on Cogni or the Teacher.' : 'Standard account: daily allowances apply.'}</p>
            <div className="mt-4 space-y-2 rounded-2xl border border-white/10 bg-slate-900/60 p-3 text-sm">
              <button onClick={togglePush} disabled={pushOn === 'unsupported' || pushOn === 'blocked'} className="flex w-full items-center justify-between gap-3 text-left disabled:opacity-50">
                <span className="flex items-center gap-2"><Bell size={16} className="text-violet-300" /><span><b>Notifications</b><span className="block text-xs text-slate-400">{pushOn === 'unsupported' ? 'Not available in this browser. On iPhone, install the app first.' : pushOn === 'blocked' ? 'Blocked. Allow notifications for this site in your settings.' : 'Get a ping when a task finishes, needs your OK, or a routine runs.'}</span></span></span>
                <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${pushOn === 'on' ? 'bg-emerald-500' : 'bg-slate-600'}`}><motion.span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white" animate={{ x: pushOn === 'on' ? 16 : 0 }} transition={spring} /></span>
              </button>
              <button onClick={() => setPanel('freetime')} className="flex w-full items-center justify-between gap-3 text-left">
                <span className="flex items-center gap-2"><Sparkles size={16} className="text-violet-300" /><span><b>Free time</b><span className="block text-xs text-slate-400">Let it do things on its own while you are away. Off by default.</span></span></span>
                <span className="text-xs text-slate-400">Open</span>
              </button>
              <button onClick={toggleSpeak} className="flex w-full items-center justify-between gap-3 text-left">
                <span className="flex items-center gap-2">{speakOn ? <Volume2 size={16} className="text-violet-300" /> : <VolumeX size={16} className="text-slate-500" />}<span><b>Speak the answers</b><span className="block text-xs text-slate-400">Reads each finished answer aloud. Use the microphone button to talk back.</span></span></span>
                <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${speakOn ? 'bg-emerald-500' : 'bg-slate-600'}`}><motion.span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white" animate={{ x: speakOn ? 16 : 0 }} transition={spring} /></span>
              </button>
            </div>
            <div className="mt-3 rounded-2xl border border-white/10 bg-slate-900/60 p-3 text-sm">
              <button onClick={googleOn ? () => { disconnectGoogle(); setGoogleOn(false); } : doConnectGoogle} className="flex w-full items-center justify-between gap-3 text-left">
                <span className="flex items-center gap-2"><Mail size={16} className="text-violet-300" /><span><b>Gmail, Calendar and Drive</b><span className="block text-xs text-slate-400">{googleOn ? 'Connected for about an hour. It can read mail, save drafts (never send), manage calendar events and find or read files in Drive. Tap to disconnect.' : 'Let it read your mail, write drafts, manage your calendar and look in your Drive. If you connected before, disconnect and connect again to add Drive. You allow it with Google, and it lasts about an hour.'}</span></span></span>
                <span className="shrink-0 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold">{googleOn ? 'Disconnect' : 'Connect Google'}</span>
              </button>
            </div>
            {gLink.available && (
              <div className="mt-3 rounded-2xl border border-white/10 bg-slate-900/60 p-3 text-sm">
                <button onClick={async () => { try { if (gLink.linked) { await homeCall('google_link_remove'); setGLink({ ...gLink, linked: false }); toast.success('Disconnected'); } else { const r = await homeCall('google_link_start'); window.open(r.url, '_blank', 'noopener'); toast('Finish in the Google window, then come back here.'); const t = setInterval(() => homeCall('google_link_status').then((x) => { setGLink(x); if (x.linked) clearInterval(t); }).catch(() => {}), 3000); setTimeout(() => clearInterval(t), 180000); } } catch (e) { toast.error(e.message); } }} className="flex w-full items-center justify-between gap-3 text-left">
                  <span className="flex items-center gap-2"><Mail size={16} className="text-violet-300" /><span><b>Keep Google connected</b><span className="block text-xs text-slate-400">{gLink.linked ? 'Connected. Your routines and morning briefing can read your mail, calendar and Drive while you are away. They can only read unless you allow changes for that routine. Tap to disconnect.' : 'Let routines and your morning briefing use your mail, calendar and Drive while you are away, without you opening this page.'}</span></span></span>
                  <span className="shrink-0 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold">{gLink.linked ? 'Disconnect' : 'Connect'}</span>
                </button>
              </div>
            )}
            <label className="mt-3 flex items-center justify-between gap-3 text-sm text-slate-300"><span>Help it learn for everyone<span className="block text-xs text-slate-500">It learns general methods from jobs that went well, like the steps for sorting photos, and shares them so it gets better for all users. Never your files, names, messages or anything personal.</span></span>
              <button type="button" role="switch" aria-checked={shareSkills} onClick={() => { const v = !shareSkills; setShareSkills(v); homeCall('settings_set', { shareSkills: v }).catch(() => {}); }} className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors ${shareSkills ? 'bg-violet-600' : 'bg-slate-700'}`}><span className={`block h-5 w-5 rounded-full bg-white transition-transform ${shareSkills ? 'translate-x-5' : ''}`} /></button>
            </label>
            <label className="mt-3 flex items-center justify-between gap-3 text-sm text-slate-300"><span>Hands-free<span className="block text-xs text-slate-500">Say "Hey Cogni" while this page is open. The microphone listens only on this page.</span></span>
              <button type="button" role="switch" aria-checked={wakeOn} onClick={toggleWake} className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors ${wakeOn ? 'bg-violet-600' : 'bg-slate-700'}`}><span className={`block h-5 w-5 rounded-full bg-white transition-transform ${wakeOn ? 'translate-x-5' : ''}`} /></button>
            </label>
            <label className="mt-3 flex items-center justify-between text-sm text-slate-300">Time limit for a task
              <select value={maxMinutes} onChange={(e) => { const v = Number(e.target.value); setMaxMinutes(v); try { localStorage.setItem('dwenliteMaxMinutes', JSON.stringify(v)); } catch { /* optional */ } }} className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5"><option value={0}>No limit</option>{[5, 15, 30, 60].map((n) => <option key={n} value={n}>{n} minutes</option>)}</select>
            </label>
            <p className="mt-4 text-xs text-slate-500">The Stop button stops a task at any moment.</p>
          </div>
        </Sheet>
      )}
      </AnimatePresence>

      {codeRun && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setCodeRun(null)}>
          <div className="flex max-h-[85dvh] w-full max-w-2xl flex-col rounded-2xl border border-white/10 bg-[#121217]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3"><h2 className="font-bold">{codeRun.kind === 'html' ? 'Preview' : 'Output'}</h2><button onClick={() => setCodeRun(null)} aria-label="Close"><X size={20} className="text-slate-400" /></button></div>
            <div className="flex-1 overflow-auto p-4">
              {codeRun.kind === 'html'
                ? <iframe title="Preview" sandbox="allow-scripts" srcDoc={codeRun.code} className="h-[55dvh] w-full rounded-lg bg-white" />
                : <pre className="whitespace-pre-wrap break-words font-mono text-sm text-slate-200">{codeRun.output}</pre>}
            </div>
          </div>
        </div>
      )}
    </div>
    </Motion>
  );
}
