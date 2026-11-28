import { useState } from 'react';
import { X, Wifi, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { Sheet, Spinner } from './motion';
import { homeCall } from '../../lib/homeClient';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// one line of the scan: "192.168.1.5  name  aa:bb:..  [Type]  open: 80 (web), 22 (ssh)"
function parse(text) {
  return String(text || '').split('\n').map((l) => {
    const m = /^(\d+\.\d+\.\d+\.\d+)\s*(.*)$/.exec(l.trim()); if (!m) return null;
    const rest = m[2]; const kind = (/\[([^\]]+)\]/.exec(rest) || [])[1] || 'Unknown device';
    const mac = (/([0-9a-f]{2}(?::[0-9a-f]{2}){5})/i.exec(rest) || [])[1] || '';
    const open = ((/open:\s*(.*)$/.exec(rest) || [])[1] || '').split(',').map((x) => parseInt(x, 10)).filter(Boolean);
    const name = rest.replace(/\[[^\]]+\]/, '').replace(/open:.*$/, '').replace(mac, '').trim();
    return { ip: m[1], name, mac, kind, open };
  }).filter(Boolean);
}

// Finds the devices on the same Wi-Fi as one of your computers, and lets you connect to them.
export default function NearbyPanel({ devices, onClose, onAsk }) {
  const computers = (devices || []).filter((d) => d.online && d.caps && d.caps.shell);
  const [dev, setDev] = useState(computers[0] ? computers[0].id : '');
  const [state, setState] = useState('idle'); const [list, setList] = useState([]); const [msg, setMsg] = useState('');
  const [busyIp, setBusyIp] = useState('');

  async function job(type, args, summary, waitMs = 90000) {
    const { id } = await homeCall('job_create', { deviceId: dev, type, args, summary });
    const t0 = Date.now();
    for (;;) {
      await sleep(1800); const j = await homeCall('job_get', { id });
      if (j.status === 'done') return j.result || '';
      if (j.status === 'error' || j.status === 'cancelled') throw new Error(j.result || 'That did not work.');
      if (Date.now() - t0 > waitMs) throw new Error('That took too long.');
    }
  }
  async function scan() {
    setState('scanning'); setMsg(''); setList([]);
    try { const out = await job('network_scan', {}, 'Looking for devices on your Wi-Fi', 120000); const rows = parse(out); setList(rows); setMsg(rows.length ? '' : 'Nothing answered. Make sure the devices are awake and on the same Wi-Fi.'); setState('done'); }
    catch (e) { setMsg(e.message); setState('done'); }
  }
  async function connectPhone(ip) {
    setBusyIp(ip);
    try { const out = await job('android', { action: 'connect', host: `${ip}:5555` }, 'Connecting to the phone'); toast.success(String(out).slice(0, 120) || 'Connected'); }
    catch (e) { toast.error(e.message); }
    setBusyIp('');
  }
  const web = (r) => r.open.includes(443) ? `https://${r.ip}` : r.open.includes(8080) ? `http://${r.ip}:8080` : r.open.includes(80) ? `http://${r.ip}` : '';
  return (
    <Sheet onClose={onClose} className="max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-white/10 bg-[#121217] p-5 text-white shadow-2xl sm:rounded-3xl">
      <div>
        <div className="mb-1 flex items-center justify-between"><h2 className="flex items-center gap-2 text-lg font-bold"><Wifi size={18} className="text-violet-300" /> Nearby devices</h2><button onClick={onClose} aria-label="Close"><X size={22} className="text-slate-400" /></button></div>
        <p className="mb-3 text-sm text-slate-400">Finds phones, TVs, printers, cameras and other devices on the same Wi-Fi as your computer, so you can connect to them.</p>
        {computers.length === 0 && <p className="rounded-xl border border-white/10 bg-slate-900 p-3 text-sm text-slate-300">None of your computers are online with commands switched on, so I cannot look around yet.</p>}
        {computers.length > 0 && (
          <div className="mb-3 flex items-center gap-2">
            {computers.length > 1 && <select value={dev} onChange={(e) => setDev(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm">{computers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}
            <button onClick={scan} disabled={state === 'scanning'} className="ml-auto flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold hover:bg-violet-500 disabled:opacity-60">{state === 'scanning' ? <><Spinner size={14} /> Looking...</> : <><RefreshCw size={14} /> {state === 'idle' ? 'Look around' : 'Look again'}</>}</button>
          </div>
        )}
        {state === 'scanning' && <p className="animate-pulse text-sm text-slate-400">This takes up to a minute.</p>}
        {msg && <p className="text-sm text-slate-300">{msg}</p>}
        <ul className="space-y-2">
          {list.map((r) => (
            <li key={r.ip} className="rounded-xl border border-white/10 bg-slate-900/70 p-3 text-sm">
              <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="font-medium">{r.kind}</p><p className="truncate text-xs text-slate-400">{r.ip}{r.name ? ` · ${r.name}` : ''}</p></div></div>
              <div className="mt-2 flex flex-wrap gap-2">
                {web(r) && <a href={web(r)} target="_blank" rel="noreferrer" className="rounded-lg border border-white/15 px-2.5 py-1 text-xs hover:bg-white/10">Open its page</a>}
                {r.open.includes(5555) && <button onClick={() => connectPhone(r.ip)} disabled={busyIp === r.ip} className="rounded-lg border border-white/15 px-2.5 py-1 text-xs hover:bg-white/10 disabled:opacity-50">{busyIp === r.ip ? 'Connecting...' : 'Connect to this phone'}</button>}
                <button onClick={() => onAsk(`There is a device on my network at ${r.ip}${r.name ? ` called ${r.name}` : ''} that looks like: ${r.kind}. Find out what it is and tell me the best way to connect to it.`)} className="rounded-lg bg-violet-600/80 px-2.5 py-1 text-xs hover:bg-violet-500">Ask Dwenlite about it</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
