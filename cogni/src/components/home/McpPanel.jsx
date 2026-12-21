import { useEffect, useState } from 'react';
import { X, Plus, Trash2, Plug, CheckCircle2, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { homeCall } from '../../lib/homeClient';
import { Sheet, Spinner, Tap } from './motion';

const inp = 'w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm outline-none focus:border-violet-500';

// Connections (MCP): extra tools from outside services, the way Claude's connectors work. Servers on the computer itself are set up in its mcp.json.
export default function McpPanel({ onClose }) {
  const [list, setList] = useState(null);
  const [f, setF] = useState(null); // the form: null = closed
  const [busy, setBusy] = useState('');
  const [tests, setTests] = useState({});
  const load = () => homeCall('mcp_list').then((r) => setList(r.servers)).catch((e) => toast.error(e.message));
  useEffect(() => { load(); }, []);
  const save = async () => {
    setBusy('save');
    try { const body = { id: f.id, name: f.name, url: f.url, header: f.header || '', enabled: f.enabled !== false }; if (f.token) body.token = f.token; await homeCall('mcp_save', body); toast.success('Saved'); setF(null); load(); }
    catch (e) { toast.error(e.message); } finally { setBusy(''); }
  };
  const del = async (s) => { if (!window.confirm(`Disconnect ${s.name}?`)) return; try { await homeCall('mcp_delete', { id: s.id }); load(); } catch (e) { toast.error(e.message); } };
  const test = async (s) => {
    setBusy(s.id);
    try { const r = await homeCall('mcp_test', { id: s.id }); setTests((t) => ({ ...t, [s.id]: r.ok ? { ok: true, text: `${r.count} tools: ${r.tools.slice(0, 6).join(', ')}${r.count > 6 ? '...' : ''}` } : { ok: false, text: r.error } })); }
    catch (e) { setTests((t) => ({ ...t, [s.id]: { ok: false, text: e.message } })); } finally { setBusy(''); }
  };
  const toggle = async (s) => { try { await homeCall('mcp_save', { id: s.id, name: s.name, url: s.url, header: s.header, enabled: !s.enabled }); load(); } catch (e) { toast.error(e.message); } };

  return (
    <Sheet onClose={onClose} className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-white/10 bg-[#121217] p-5 text-white shadow-2xl sm:rounded-3xl">
      <div>
        <div className="mb-3 flex items-center justify-between"><h2 className="flex items-center gap-2 text-lg font-bold"><Plug size={18} className="text-violet-300" /> Connections (MCP)</h2><button onClick={onClose} aria-label="Close"><X size={22} className="text-slate-400" /></button></div>
        {f ? (
          <div className="space-y-3 text-sm">
            <label className="block"><span className="mb-1 block text-xs text-slate-400">Name</span><input className={inp} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="github" /></label>
            <label className="block"><span className="mb-1 block text-xs text-slate-400">Server address (https)</span><input className={inp} value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://example.com/mcp" inputMode="url" autoCapitalize="none" /></label>
            <label className="block"><span className="mb-1 block text-xs text-slate-400">Access token {f.id ? '(leave empty to keep the saved one)' : '(if the server needs one)'}</span><input className={inp} type="password" value={f.token || ''} onChange={(e) => setF({ ...f, token: e.target.value })} autoComplete="off" /></label>
            <label className="block"><span className="mb-1 block text-xs text-slate-400">Token header (only if it is not the normal "Authorization")</span><input className={inp} value={f.header || ''} onChange={(e) => setF({ ...f, header: e.target.value })} placeholder="Authorization" autoCapitalize="none" /></label>
            <div className="flex gap-2">
              <Tap onClick={save} disabled={busy === 'save' || !f.name.trim() || !f.url.trim()} className="flex-1 rounded-xl bg-violet-600 py-2.5 font-semibold hover:bg-violet-500 disabled:opacity-40">{busy === 'save' ? 'Saving...' : 'Save'}</Tap>
              <Tap onClick={() => setF(null)} className="rounded-xl bg-slate-800 px-4 py-2.5 hover:bg-slate-700">Cancel</Tap>
            </div>
          </div>
        ) : (
          <>
            <p className="mb-3 text-xs text-slate-400">Connect extra tools from other services (a code host, a database, a design file, a game engine) and Cogni can use them in its work. Add the address of an MCP server that runs on the web. Tokens stay on the server and are never shown again.</p>
            {!list && <p className="animate-pulse text-sm text-slate-400">Loading...</p>}
            {list && list.length === 0 && <p className="py-3 text-center text-sm text-slate-500">Nothing connected yet.</p>}
            <ul className="space-y-2">
              {(list || []).map((s) => (
                <li key={s.id} className="rounded-2xl border border-white/10 bg-slate-900/60 p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1"><p className="truncate font-semibold">{s.name}</p><p className="truncate text-xs text-slate-400">{s.url}{s.hasToken ? ' · token saved' : ''}</p></div>
                    <button onClick={() => toggle(s)} role="switch" aria-checked={s.enabled} aria-label={`${s.enabled ? 'Turn off' : 'Turn on'} ${s.name}`} className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition ${s.enabled ? 'bg-violet-600' : 'bg-slate-700'}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${s.enabled ? 'left-[18px]' : 'left-0.5'}`} /></button>
                  </div>
                  {tests[s.id] && <p className={`mt-2 flex items-start gap-1.5 text-xs ${tests[s.id].ok ? 'text-emerald-300' : 'text-red-300'}`}>{tests[s.id].ok ? <CheckCircle2 size={13} className="mt-0.5 shrink-0" /> : <AlertCircle size={13} className="mt-0.5 shrink-0" />}<span className="break-words">{tests[s.id].text}</span></p>}
                  <div className="mt-2 flex items-center gap-1.5">
                    <Tap onClick={() => test(s)} disabled={!!busy} className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs hover:bg-slate-700 disabled:opacity-50">{busy === s.id ? <Spinner size={12} /> : <Plug size={12} />} Test</Tap>
                    <Tap onClick={() => setF({ id: s.id, name: s.name, url: s.url, header: s.header, token: '', enabled: s.enabled })} className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs hover:bg-slate-700">Edit</Tap>
                    <button onClick={() => del(s)} aria-label={`Disconnect ${s.name}`} className="ml-auto rounded-lg p-1.5 text-slate-500 hover:bg-red-500/10 hover:text-red-400"><Trash2 size={14} /></button>
                  </div>
                </li>
              ))}
            </ul>
            <Tap onClick={() => setF({ name: '', url: '', token: '', header: '', enabled: true })} className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-violet-600 py-2.5 text-sm font-semibold hover:bg-violet-500"><Plus size={15} /> Connect a server</Tap>
            <p className="mt-3 rounded-xl bg-slate-900/70 p-3 text-xs text-slate-400"><b className="text-slate-300">Servers on your computer</b> (file systems, Unity, Godot, Blender...) are set up on the computer itself, in the same <code>mcp.json</code> format Claude Desktop uses. If Claude Desktop is installed there, Cogni finds its servers automatically. Then just ask Cogni to use them.</p>
          </>
        )}
      </div>
    </Sheet>
  );
}
