import { Fragment, useEffect, useState } from 'react';
import { Activity, Monitor, Smartphone, Plus, Trash2, Copy, Check, Download, X, Wifi, WifiOff, FolderOpen } from 'lucide-react';
import { HOME_URL, homeCall } from '../../lib/homeClient';
import toast from 'react-hot-toast';
import { Sheet, Tap } from './motion';
import { sleep } from '../../lib/homeTimer';

// Pair a computer: create it here, then run the small agent on that computer with the shown command.
const winOneLine = () => `& ([scriptblock]::Create((irm ${window.location.origin}/get.ps1)))`; // it asks for the code
const unixOneLine = () => `curl -fsSL ${window.location.origin}/install.sh | sh`; // it asks for the code
const phoneOneLine = () => `curl -fsL ${window.location.host}/p | sh`; // for Termux on an Android phone; it asks for the code (/p is a short address for phone.sh)
const TERMUX_APK = 'https://f-droid.org/repo/com.termux_1002.apk';

// A small copy icon: tap it and the text is on the clipboard (the icon turns into a tick for a moment)
function CopyIcon({ text, label = 'Copy' }) {
  const [done, setDone] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { toast.error('Press and hold the text to copy it.'); } };
  return <button type="button" onClick={copy} aria-label={label} title={label} className={`flex shrink-0 items-center justify-center rounded-lg p-2 transition-colors ${done ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-200 hover:bg-white/20'}`}>{done ? <Check size={16} /> : <Copy size={16} />}</button>;
}

const AV_COMMAND = 'Add-MpPreference -ExclusionPath "$env:LOCALAPPDATA\\Dwenlite"';

// Windows Security can mistake the Cogni helper's screen tools for a screen-capture program. This says what to do about it.
function AntivirusNote() {
  return (
    <details className="rounded-xl border border-amber-400/30 bg-amber-500/5 p-3 text-xs text-slate-300" data-testid="antivirus-note">
      <summary className="cursor-pointer font-semibold text-amber-200">If your antivirus blocks something</summary>
      <p className="mt-2">Windows Security can mistake the Cogni helper's screen tools (screenshots especially) for a screen-capture program, and block them. You will see an action fail, or Windows Security show an alert. To allow Dwenlite:</p>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5">
        <li>Press the Windows key, type <b>PowerShell</b>, right-click it and choose <b>Run as administrator</b>.</li>
        <li>Paste this line and press Enter:
          <span className="mt-1 flex items-center gap-2 rounded-lg bg-black/50 p-2"><span className="min-w-0 flex-1 select-all break-all font-mono text-[11px] text-slate-200">{AV_COMMAND}</span><CopyIcon text={AV_COMMAND} label="Copy the command" /></span>
        </li>
        <li>If something was already blocked: open <b>Windows Security</b>, then <b>Virus and threat protection</b>, then <b>Protection history</b>. Find the Dwenlite item and choose <b>Actions</b>, then <b>Allow on device</b>.</li>
      </ol>
      <p className="mt-2 text-slate-400">This tells Windows not to scan Dwenlite's own folder, so only do it if you trust this copy of Dwenlite.</p>
    </details>
  );
}


// A command on ONE line that never wraps: it scrolls sideways if the screen is narrow, and a big Copy button sits under it
function CommandBox({ text, label = 'Copy the command' }) {
  const [done, setDone] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800); } catch { toast.error('Press and hold the command to copy it.'); } };
  return (
    <div className="mt-2">
      <div className="overflow-x-auto rounded-lg bg-black/60 px-3 py-3"><code className="block select-all whitespace-nowrap font-mono text-[11px] text-slate-100 sm:text-[12px]">{text}</code></div>
      <button type="button" onClick={copy} className={`mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-colors ${done ? 'bg-emerald-600 text-white' : 'bg-violet-600 text-white hover:bg-violet-500'}`}>{done ? <><Check size={16} /> Copied</> : <><Copy size={16} /> {label}</>}</button>
    </div>
  );
}

// A phone that runs the helper (in Termux) can control ITSELF through its own Wireless debugging. This walks through pairing it.
function PhoneSelf({ device }) {
  const [pairPort, setPairPort] = useState(''); const [code, setCode] = useState(''); const [connPort, setConnPort] = useState('');
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState({ type: '', text: '' });
  const job = async (type, args, summary) => {
    const { id } = await homeCall('job_create', { deviceId: device.id, type, args, summary });
    for (let i = 0; i < 40; i++) { await sleep(1500); const j = await homeCall('job_get', { id }); if (j.status === 'done') return j.result || ''; if (j.status === 'error' || j.status === 'cancelled') throw new Error(String(j.result || 'That did not work.').replace(/^Error:\s*/, '')); }
    throw new Error('The phone did not answer. Is Termux still open?');
  };
  const go = (key, fn) => async () => { setBusy(key); setMsg({ type: '', text: '' }); try { const out = await fn(); setMsg({ type: 'ok', text: String(out).slice(0, 300) }); } catch (e) { setMsg({ type: 'err', text: e.message }); } finally { setBusy(''); } };
  // nothing is cut off while typing: a pasted address like 192.168.1.5:37123 gives its port, and spaces in the code are ignored
  const portOf = (v) => { const m = /:(\d{2,5})\s*$/.exec(String(v).trim()); return m ? m[1] : String(v).replace(/\D/g, ''); };
  const pp = portOf(pairPort); const cp = portOf(connPort); const cd = String(code).replace(/\D/g, '');
  const portOk = (x) => x.length >= 2 && x.length <= 5 && Number(x) <= 65535;
  const pair = go('pair', () => job('android', { action: 'pair', host: `127.0.0.1:${pp}`, code: cd }, 'Pairing this phone with itself'));
  const connect = go('connect', () => job('android', { action: 'connect', host: `127.0.0.1:${cp}` }, 'Connecting this phone to itself'));
  const test = go('test', async () => { const out = await job('android', { action: 'devices' }, 'Checking the phone'); return /\bdevice\b/.test(out) ? `Connected. ${out.trim()}` : `Not connected yet. ${out.trim()}`; });
  const box = 'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-violet-500';
  return (
    <div className="-mt-1 rounded-xl border border-violet-500/30 bg-violet-500/5 p-3 text-xs text-slate-300">
      <p className="mb-1 text-sm font-semibold text-white">Let Cogni control this phone</p>
      <p className="mb-2 text-slate-400">Your phone talks to itself over its own Wireless debugging. The phone must be connected to Wi-Fi while you do this. Do these once:</p>
      <ol className="list-decimal space-y-2 pl-5">
        <li>Open <b>Settings → About phone</b> and tap <b>Build number</b> 7 times. That turns on Developer options.</li>
        <li>Open <b>Settings → Developer options</b> and turn on <b>Wireless debugging</b>. Tap <b>Allow</b> when it asks about this Wi-Fi network.</li>
        <li>Tap <b>Pair device with pairing code</b>. A 6 digit code and an address like <span className="font-mono">192.168.1.5:37123</span> appear. <b>The code disappears if you leave that screen</b>, so show Cogni next to it with <b>split screen</b>: swipe up and hold to open recent apps, tap the small <b>Settings</b> icon above its card and choose <b>Split screen</b> (on Samsung: <b>Open in pop-up view</b>), then pick your browser for the other half and open Cogni there. Type the code and the number after the colon here:
          <div className="mt-1.5 grid grid-cols-2 gap-2"><input inputMode="numeric" value={pairPort} onChange={(e) => setPairPort(e.target.value)} placeholder="Pairing port, e.g. 37123" className={box} /><input inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="6 digit code" className={box} /></div>
          {(pairPort || code) && <p className="mt-1 text-[11px] text-slate-400">{!portOk(pp) ? 'The pairing port is the number after the colon, usually 5 digits.' : cd.length < 6 ? `The code has 6 digits, you have typed ${cd.length}.` : cd.length > 6 ? `That is ${cd.length} digits. The code has exactly 6, check what you typed.` : 'Looks good.'}</p>}
          <button onClick={pair} disabled={!!busy || !portOk(pp) || cd.length !== 6} className="mt-1.5 rounded-lg bg-violet-600 px-3 py-1.5 font-semibold hover:bg-violet-500 disabled:opacity-40">{busy === 'pair' ? 'Pairing...' : 'Pair'}</button>
        </li>
        <li>Go back to the main <b>Wireless debugging</b> screen. Under <b>IP address &amp; Port</b> you will see something like <span className="font-mono">192.168.1.5:41234</span>. This number is different from the pairing one. Type the number after the colon:
          <div className="mt-1.5 flex gap-2"><input inputMode="numeric" value={connPort} onChange={(e) => setConnPort(e.target.value)} placeholder="Port, e.g. 41234" className={box} /><button onClick={connect} disabled={!!busy || !portOk(cp)} className="shrink-0 rounded-lg bg-violet-600 px-3 py-1.5 font-semibold hover:bg-violet-500 disabled:opacity-40">{busy === 'connect' ? 'Connecting...' : 'Connect'}</button></div>
        </li>
        <li>Check that it worked: <button onClick={test} disabled={!!busy} className="rounded-lg border border-white/20 px-3 py-1 font-semibold hover:bg-white/10 disabled:opacity-40">{busy === 'test' ? 'Checking...' : 'Test'}</button></li>
      </ol>
      {msg.text && <p className={`mt-2 rounded-lg px-3 py-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-200' : 'bg-red-500/10 text-red-200'}`}>{msg.text}</p>}
      <details className="mt-3 rounded-lg border border-white/10 bg-slate-950/50 p-2.5">
        <summary className="cursor-pointer font-semibold text-slate-200">Split screen is hard? There is an easier way if you have a computer</summary>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5">
          <li>Have a computer that is already connected to Cogni. Plug this phone into it with a USB cable.</li>
          <li>On the phone, turn on <b>USB debugging</b> (Developer options) and tap <b>Allow</b> on the prompt.</li>
          <li>In Cogni, tell the assistant: <i>"Switch my phone to wireless mode on port 5555."</i> It runs one command on the computer. You can then unplug the cable.</li>
          <li>Here in step 4, type <b>5555</b> as the port and tap <b>Connect</b>. There is no pairing code to type, and it works without Wi-Fi until the phone restarts.</li>
        </ol>
      </details>
      <p className="mt-2 text-slate-500">After you restart the phone or change Wi-Fi, turn Wireless debugging on again and repeat step 4 only (no need to pair again). Pairing is needed only the first time.</p>
    </div>
  );
}

export default function DevicePanel({ devices, reload, onClose }) {
  const [name, setName] = useState('');
  const [shell, setShell] = useState(true);
  const [gui, setGui] = useState(true);
  const [made, setMade] = useState(null); // { deviceId, token, name } shown once
  const [busy, setBusy] = useState(false);
  const [pair, setPair] = useState(null); // { code, until }
  const [how, setHow] = useState(null); // null (choosing) | 'code' | 'manual'
  const [osPick, setOsPick] = useState(() => { try { if (/android|iphone|ipad/i.test(navigator.userAgent)) return null; const p = String(navigator.userAgentData && navigator.userAgentData.platform || navigator.platform || ''); return /win/i.test(p) ? 'windows' : /mac/i.test(p) ? 'mac' : /linux|x11/i.test(p) ? 'linux' : null; } catch { return null; } });
  const [now, setNow] = useState(Date.now());
  const [phoneFor, setPhoneFor] = useState(null);
  const [tests, setTests] = useState({});
  // keeps a 40 second command running on the computer and checks that it stays shown as online the whole time
  const runTest = async (d) => {
    const say = (o) => setTests((t) => ({ ...t, [d.id]: o }));
    say({ running: true, text: 'Starting a 40 second command...' });
    try {
      const command = d.platform === 'win32' ? 'Start-Sleep -Seconds 40; "ok"' : 'sleep 40; echo ok';
      const { id } = await homeCall('job_create', { deviceId: d.id, type: 'shell', args: { command, timeout_s: 90 }, summary: 'Testing the connection' });
      const t0 = Date.now(); let drops = 0; let status = 'running';
      while (status === 'running' || status === 'pending') {
        await sleep(2500);
        const [j, list] = await Promise.all([homeCall('job_get', { id }), homeCall('device_list')]);
        const me = (list.devices || []).find((x) => x.id === d.id); if (!me || !me.online) drops++;
        status = j.status; const secs = Math.round((Date.now() - t0) / 1000);
        say({ running: true, text: `Running for ${secs}s... ${drops ? `it showed offline ${drops} time${drops > 1 ? 's' : ''}` : 'still online'}` });
        if (Date.now() - t0 > 130000) { status = 'timeout'; }
      }
      if (status === 'done' && !drops) say({ ok: true, text: 'Passed: it stayed online for the whole command.' });
      else if (status === 'done') say({ ok: false, text: `The command finished, but the computer showed offline ${drops} time${drops > 1 ? 's' : ''} while it ran. Check that Dwenlite is up to date, and the sleep and Wi-Fi power settings.` });
      else say({ ok: false, text: status === 'timeout' ? 'The command did not finish in time.' : 'The command did not run. Is shell access switched on for this computer?' });
    } catch (e) { say({ ok: false, text: e.message }); }
    reload();
  };
  const [foldersFor, setFoldersFor] = useState(null);
  const [folderText, setFolderText] = useState('');
  const saveFolders = async (d) => {
    try { await homeCall('device_update', { id: d.id, folders: folderText.split('\n') }); toast.success('Saved. The computer picks it up within seconds.'); setFoldersFor(null); reload(); } catch (e) { toast.error(e.message); }
  };

  const create = async () => {
    setBusy(true);
    try {
      const r = await homeCall('device_create', { name: name.trim() || 'My computer' });
      setMade(r);
      setName('');
      reload();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const getCode = async () => {
    setBusy(true);
    try { const r = await homeCall('pair_code_create', { name: name.trim() || (osPick === 'phone' ? 'My phone' : 'My computer'), shell: true, gui: osPick === 'phone' ? false : gui }); setPair({ code: r.code, until: Date.now() + r.expiresInMinutes * 60000 }); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  useEffect(() => { if (!pair) return undefined; const t = setInterval(() => setNow(Date.now()), 20000); return () => clearInterval(t); }, [pair]);
  const reconnect = async (d) => {
    setBusy(true);
    try { const r = await homeCall('device_rotate', { id: d.id }); setMade(r); reload(); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const remove = async (d) => {
    if (!window.confirm(`Remove "${d.name}"? Its agent will stop working immediately.`)) return;
    try { await homeCall('device_delete', { id: d.id }); reload(); } catch (e) { toast.error(e.message); }
  };
  const command = made
    ? `node dwenlite-agent.mjs --url ${HOME_URL} --device ${made.deviceId} --token ${made.token}${shell ? ' --allow-shell' : ''}${gui ? ' --allow-gui' : ''}`
    : '';
  const winCommand = made
    ? `Invoke-WebRequest -UseBasicParsing ${window.location.origin}/dwenlite-start.ps1 -OutFile $HOME\\dwenlite-start.ps1; powershell -ExecutionPolicy Bypass -File $HOME\\dwenlite-start.ps1 -Device ${made.deviceId} -Token ${made.token} -Install${shell ? '' : ' -NoShell'}${gui ? '' : ' -NoGui'}`
    : '';
  const copy = async (t) => { try { await navigator.clipboard.writeText(t); toast.success('Copied'); } catch { toast.error('Copy failed'); } };

  return (
    <Sheet onClose={onClose} className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-white/10 bg-[#121217] p-5 text-white shadow-2xl sm:rounded-3xl">
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Your devices</h2>
          <button onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-white"><X size={22} /></button>
        </div>

        <div className="space-y-2">
          {devices.length === 0 && <p className="text-sm text-slate-400">No devices yet. Add one below, then run the agent on that computer.</p>}
          {devices.map((d) => (
            <Fragment key={d.id}>
            <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-slate-900/70 p-3">
              {d.platform === 'android' ? <Smartphone size={20} className="shrink-0 text-violet-300" /> : <Monitor size={20} className="shrink-0 text-violet-300" />}
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{d.name}</p>
                <p className="truncate text-xs text-slate-500">
                  {d.online ? <span className="text-emerald-400"><Wifi size={11} className="mr-1 inline" />online{d.locked ? ' (screen locked)' : ''}</span> : <span><WifiOff size={11} className="mr-1 inline" />offline</span>}
                  {d.platform ? ` · ${d.platform}` : ''}{d.agentVersion ? ` · v${d.agentVersion}` : ''}{d.hostname ? ` · ${d.hostname}` : ''}
                  {d.online ? ` · shell ${d.caps && d.caps.shell ? 'on' : 'off'} · screen ${d.caps && d.caps.gui ? 'on' : 'off'}` : ''}
                </p>
              </div>
              {d.online && d.caps && d.caps.shell && <button onClick={() => runTest(d)} disabled={!!(tests[d.id] && tests[d.id].running)} aria-label={`Test the connection to ${d.name}`} title="Test that it stays online during a long command" className="rounded-lg p-2 text-slate-500 hover:bg-white/10 hover:text-slate-200 disabled:opacity-40"><Activity size={16} /></button>}
              {d.platform === 'android' && d.online && <button onClick={() => setPhoneFor(phoneFor === d.id ? null : d.id)} className="shrink-0 rounded-lg bg-violet-600 px-2.5 py-1.5 text-xs font-semibold hover:bg-violet-500">Control</button>}
              {!d.online && <button onClick={() => reconnect(d)} disabled={busy} className="shrink-0 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold hover:bg-violet-500 disabled:opacity-50">Reconnect</button>}
              <button onClick={() => { setFoldersFor(foldersFor === d.id ? null : d.id); setFolderText((d.folders || []).join('\n')); }} aria-label={`Folders and picture reading for ${d.name}`} title="Folders it may use, and picture reading" className="rounded-lg p-2 text-slate-500 hover:bg-white/10 hover:text-slate-200"><FolderOpen size={16} /></button>
              <button onClick={() => remove(d)} aria-label={`Remove ${d.name}`} className="rounded-lg p-2 text-slate-500 hover:bg-red-500/10 hover:text-red-400"><Trash2 size={16} /></button>
            </div>
            {phoneFor === d.id && <PhoneSelf device={d} />}
            {tests[d.id] && <p className={`-mt-1 rounded-xl border px-3 py-2 text-xs ${tests[d.id].running ? 'border-violet-500/30 bg-violet-500/10 text-violet-100' : tests[d.id].ok ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100' : 'border-red-500/30 bg-red-500/10 text-red-100'}`}>{tests[d.id].text}</p>}
            {foldersFor === d.id && (
              <div className="-mt-1 rounded-xl border border-white/10 bg-slate-900/50 p-3 text-xs">
                <p className="mb-1.5 font-semibold text-slate-200">Folders it may read and change</p>
                <p className="mb-2 text-slate-400">It always has its own work folder. Add full paths here (one per line) to let it use other folders too, for example C:\Users\you\Documents\Projects. File actions are limited to these. Commands run through the shell cannot be fully fenced, but dangerous ones (wiping disks, shutting down, running downloaded code) are always blocked.</p>
                <div className="mb-2 flex flex-wrap gap-1.5">{['Documents', 'Desktop', 'Downloads', 'Pictures'].map((n) => <button key={n} type="button" onClick={() => setFolderText((t) => (t.split('\n').includes('~' + n) ? t : (t.trim() ? t.trim() + '\n' : '') + '~' + n))} className="rounded-full border border-white/10 bg-slate-800 px-2.5 py-1 text-slate-200 hover:border-violet-500/50">+ {n}</button>)}</div>
                <textarea value={folderText} onChange={(e) => setFolderText(e.target.value)} rows={3} placeholder="C:\\Users\\you\\Documents\\Projects" className="w-full resize-none rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono outline-none focus:border-violet-500" />
                <button onClick={() => saveFolders(d)} className="mt-2 rounded-lg bg-violet-600 px-3 py-1.5 font-semibold hover:bg-violet-500">Save</button>
                <div className="mt-4 border-t border-white/10 pt-3">
                  <p className="mb-1 font-semibold text-slate-200">Reading pictures on this computer</p>
                  <p className="mb-2 text-slate-400">Pictures are read by the online image model. This computer can also read them with its own small model (if one is installed): free with no daily limit, but slow without a graphics card. It is off unless you choose it here. Windows also reads the text on the screen instantly.</p>
                  <select value={d.localVision || 'off'} onChange={async (e) => { try { await homeCall('device_update', { id: d.id, localVision: e.target.value }); toast.success('Saved'); reload(); } catch (er) { toast.error(er.message); } }} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs outline-none focus:border-violet-500">
                    <option value="off">Only the online image model (recommended)</option>
                    <option value="fallback">The online model first, this computer as backup</option>
                    <option value="first">This computer first (free, slow), the online model as backup</option>
                  </select>
                  <details className="mt-2 text-slate-400">
                    <summary className="cursor-pointer text-slate-300">How to set it up</summary>
                    <ol className="mt-1.5 list-decimal space-y-1 pl-5">
                      <li>Install Ollama from ollama.com (or in PowerShell: <span className="font-mono">winget install Ollama.Ollama</span>).</li>
                      <li>Download a picture model: <span className="font-mono">ollama pull qwen2.5vl:3b</span> (about 3 GB). On a small computer with 8 GB of memory, <span className="font-mono">moondream</span> is lighter and faster.</li>
                      <li>That is all. Cogni finds it by itself, loads it only when needed, and frees the memory a couple of minutes later.</li>
                    </ol>
                  </details>
                </div>
              </div>
            )}
            </Fragment>
          ))}
        </div>

        {devices.some((d) => d.platform === 'win32') && <div className="mt-4"><AntivirusNote /></div>}

        <div className="mt-5 rounded-2xl border border-violet-500/30 bg-violet-500/5 p-4" data-testid="add-computer">
          <p className="mb-1 text-sm font-semibold">Add a computer</p>
          {!how && (
            <>
              <p className="mb-3 text-xs text-slate-400">Choose how you want to connect it. You only need one.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <button onClick={() => setHow('code')} data-testid="choose-code" className="rounded-xl border border-violet-400/50 bg-violet-500/10 p-3.5 text-left hover:bg-violet-500/20">
                  <p className="text-sm font-semibold text-white">Quick setup with a code <span className="ml-1 rounded-full bg-violet-500 px-2 py-0.5 text-[10px] font-bold align-middle">Recommended</span></p>
                  <p className="mt-1 text-xs text-slate-300">Install the Cogni helper on the computer and type a short code. About two minutes, nothing to copy.</p>
                </button>
                <button onClick={() => setHow('manual')} data-testid="choose-manual" className="rounded-xl border border-white/10 bg-slate-900/60 p-3.5 text-left hover:bg-slate-800/70">
                  <p className="text-sm font-semibold text-white">Manual setup</p>
                  <p className="mt-1 text-xs text-slate-400">For advanced users, or when you cannot install the app. You run the helper yourself from a command.</p>
                </button>
              </div>
            </>
          )}

          {how === 'code' && (
            <div className="space-y-3 text-sm">
              <button onClick={() => { setHow(null); setPair(null); }} className="text-xs text-slate-400 hover:text-slate-200">&larr; Choose a different way</button>
              {(!pair || pair.until < now) ? (
                <>
                  <p className="text-xs text-slate-400">What kind of computer are you connecting?</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[['windows', 'Windows'], ['mac', 'Mac'], ['linux', 'Linux'], ['phone', 'Android phone']].map(([k, label]) => <button key={k} onClick={() => setOsPick(k)} aria-pressed={osPick === k} data-testid={`os-${k}`} className={`rounded-xl border px-2 py-2.5 text-sm font-semibold ${osPick === k ? 'border-violet-400 bg-violet-500/20 text-white' : 'border-white/10 bg-slate-900/60 text-slate-300 hover:bg-slate-800'}`}>{label}</button>)}
                  </div>
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Name for this computer, e.g. Work laptop" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm outline-none focus:border-violet-500" />
                  <button onClick={getCode} disabled={busy || !osPick} className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-2.5 text-sm font-semibold hover:bg-violet-500 disabled:opacity-50"><Plus size={16} /> {pair ? 'That code expired. Get a new one' : 'Get my code'}</button>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 rounded-xl bg-black/40 px-3 py-3">
                    <div className="min-w-0 flex-1 text-center"><p className="font-mono text-3xl font-bold tracking-[0.25em] text-white" data-testid="pair-code">{pair.code.slice(0, 4)}-{pair.code.slice(4)}</p><p className="mt-1 text-xs text-slate-400">Your code. It works once and runs out in {Math.max(1, Math.ceil((pair.until - now) / 60000))} min.</p></div>
                    <CopyIcon text={`${pair.code.slice(0, 4)}-${pair.code.slice(4)}`} label="Copy the code" />
                  </div>
                  {osPick === 'windows' && (
                    <>
                      <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                        <ol className="list-decimal space-y-1.5 pl-5 text-xs text-slate-300">
                          <li>Copy your code above with its copy icon.</li>
                          <li>On that computer, press the <b>Windows key</b>, type <b>PowerShell</b> and open it.</li>
                          <li>Copy the line below, paste it into PowerShell (right-click pastes) and press Enter.</li>
                          <li>When it asks for the code, paste it and press Enter. That is all. Nothing is downloaded to double-click, so Windows shows no warning.</li>
                        </ol>
                        <CommandBox text={winOneLine()} />
                      </div>
                      <p className="text-xs text-slate-500">It runs quietly in the background, starts when you sign in, keeps itself up to date, and shows a small icon near the clock. Press Ctrl+Alt+D there to ask Dwenlite something from anywhere. To remove it later: Settings, Apps, Dwenlite.</p>
                      <details className="text-xs text-slate-400"><summary className="cursor-pointer text-slate-300">Prefer a normal installer?</summary>
                        <p className="mt-1.5"><a href="/Dwenlite-Setup.exe" download className="inline-flex items-center gap-1 font-semibold text-violet-300 underline"><Download size={13} /> Download Dwenlite for Windows</a>, open it, and type the code at the end. Windows may say "Windows protected your PC" because the app is new: tap <b>More info</b>, then <b>Run anyway</b>.</p>
                      </details>
                      <AntivirusNote />
                    </>
                  )}
                  {osPick === 'phone' && (
                    <div className="space-y-3 rounded-xl border border-white/10 bg-slate-950/60 p-3 text-sm">
                      <div>
                        <p className="text-xs font-semibold text-white">Step 1. Install Termux on the phone</p>
                        <a href={TERMUX_APK} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-semibold text-slate-900 hover:bg-slate-200" data-testid="termux-apk"><Download size={16} /> Download Termux (APK)</a>
                        <p className="mt-1.5 text-xs text-slate-400">Open the downloaded file to install it. If Android says it is blocked, tap <b>Settings</b>, allow your browser to install apps, then open the file again. The Play Store copy of Termux is out of date, so use this one. Link not working? Get it from <a className="text-violet-300 underline" href="https://f-droid.org/packages/com.termux/" target="_blank" rel="noreferrer">f-droid.org/packages/com.termux</a>.</p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-white">Step 2. Paste this in Termux</p>
                        <p className="mt-1 text-xs text-slate-400">Open Termux, paste the line, press Enter. It installs what it needs (about a minute). When it asks for the code, paste the code from above.</p>
                        <CommandBox text={phoneOneLine()} />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-white">Step 3. Let Cogni control the screen</p>
                        <p className="mt-1 text-xs text-slate-400">Come back here, tap <b>Control</b> next to the phone in your devices list, and follow the Wireless debugging steps. That lets Cogni tap, type and read the screen.</p>
                      </div>
                      <p className="text-xs text-slate-500">If you see an error like "cannot locate symbol" or "CANNOT LINK EXECUTABLE", Termux's programs are out of step. In Termux run <span className="font-mono">pkg update -y &amp;&amp; pkg upgrade -y</span> (press Enter or Y if it asks about files), then paste the command again. Good to know: it works while the phone is on Wi-Fi with Termux running. In Android's battery settings set Termux to Unrestricted. Install the Termux:Boot app too if you want it to start again after a restart.</p>
                    </div>
                  )}
                  {osPick !== 'windows' && osPick !== 'phone' && (
                    <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                      <ol className="list-decimal space-y-1.5 pl-5 text-xs text-slate-300">
                        <li>Open the <b>Terminal</b> on that {osPick === 'mac' ? 'Mac' : 'Linux computer'}.</li>
                        <li>Copy the line below, paste it into the Terminal and press Enter. It installs for you only, starts when you log in, and keeps itself up to date. It needs Node.js 22 or newer.</li>
                      </ol>
                      <CommandBox text={unixOneLine()} />
                      <p className="mt-2 text-xs text-slate-400">When it asks for the code, paste it (the copy icon above copies it) and press Enter.</p>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {how === 'manual' && (
            <div className="space-y-3">
              <button onClick={() => setHow(null)} className="text-xs text-slate-400 hover:text-slate-200">&larr; Choose a different way</button>
              <p className="text-xs text-slate-400">Manual setup: you get a device key and a command to run on the computer. Most people should use the code instead.</p>
        <div>
          <div className="flex gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Name, e.g. Desk PC" className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm outline-none focus:border-violet-500" />
            <button onClick={create} disabled={busy} className="flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-sm font-semibold hover:bg-violet-500 disabled:opacity-50"><Plus size={16} /> Add</button>
          </div>
          <div className="mt-3 space-y-2 text-sm text-slate-300">
            <label className="flex items-start gap-2"><input type="checkbox" checked={shell} onChange={(e) => setShell(e.target.checked)} className="mt-1 accent-violet-500" /><span>Allow it to run tasks on this computer</span></label>
            <label className="flex items-start gap-2"><input type="checkbox" checked={gui} onChange={(e) => setGui(e.target.checked)} className="mt-1 accent-violet-500" /><span>Allow it to see and use the screen</span></label>
          </div>
        </div>
            </div>
          )}
        </div>

        {made && (
          <div className="mt-4 rounded-2xl border border-amber-400/40 bg-amber-400/5 p-4 text-sm">
            <p className="font-semibold text-amber-200">"{made.name}" is ready. On that computer:</p>
            <ol className="mt-2 list-decimal space-y-2 pl-5 text-slate-300">
              <li>Already installed Node.js and downloaded the agent before? Skip to the last step.</li>
              <li>Install <a className="text-violet-300 underline" href="https://nodejs.org" target="_blank" rel="noreferrer">Node.js</a> (version 18 or newer).</li>
              <li><a className="inline-flex items-center gap-1 text-violet-300 underline" href="/dwenlite-agent.mjs" download="dwenlite-agent.mjs"><Download size={13} /> Download dwenlite-agent.mjs</a> into a folder.</li>
              <li><b>Windows, easiest:</b> open PowerShell and paste this. It downloads the newest agent, restarts it if it stops, and (with the last line) starts it by itself when you sign in:
                <pre className="mt-1 whitespace-pre-wrap break-all rounded-lg bg-black/50 p-2.5 font-mono text-xs text-slate-200">{winCommand}</pre>
                <button onClick={() => copy(winCommand)} className="mt-1 flex items-center gap-1.5 text-xs text-violet-300 hover:text-violet-200"><Copy size={13} /> Copy Windows command</button>
              </li>
              <li>Mac or Linux: open a terminal in the folder that holds dwenlite-agent.mjs and run:
                <pre className="mt-1 whitespace-pre-wrap break-all rounded-lg bg-black/50 p-2.5 font-mono text-xs text-slate-200">{command}</pre>
                <button onClick={() => copy(command)} className="mt-1 flex items-center gap-1.5 text-xs text-violet-300 hover:text-violet-200"><Copy size={13} /> Copy command</button>
              </li>
            </ol>
            <p className="mt-3 text-xs text-amber-200/80">To let Home sign in to websites for you without ever seeing your passwords, save a login on that computer: run <span className="font-mono">node dwenlite-agent.mjs vault add</span> there. The password stays encrypted on that computer. </p>
            <p className="mt-2 text-xs text-amber-200/80">The key in that command is shown only once and replaces the old one (the old command stops working). If the agent disconnects later, open Your devices and press Reconnect. Keep the agent running while you want Dwenlite Home to use this computer. It works inside a folder called "dwenlite-home" in your user folder, and logs everything it does there.</p>
          </div>
        )}
      </div>
    </Sheet>
  );
}
