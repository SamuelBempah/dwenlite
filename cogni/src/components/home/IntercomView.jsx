import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Mic, MicOff, Volume2, VolumeX, Ear, Radio } from 'lucide-react';
import toast from 'react-hot-toast';
import { openIntercom } from '../../lib/homeIntercom';
import { Spinner, Tap } from './motion';

const Bar = ({ v, color }) => <div className="h-2 w-full overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full transition-[width] duration-100" style={{ width: `${Math.round(Math.min(1, v) * 100)}%`, background: color }} /></div>;

// Speak through this phone and it comes out of the computer; switch on Listen to hear what the computer's microphone picks up.
export default function IntercomView({ device, onClose }) {
  const [state, setState] = useState('connecting'); // connecting | open | reconnecting
  const [peer, setPeer] = useState(false);          // the computer's voice link is up
  const [err, setErr] = useState('');
  const [talking, setTalking] = useState(false);
  const [locked, setLocked] = useState(false);      // keep the line open
  const [listen, setListen] = useState(false);
  const [pcMic, setPcMic] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [lv, setLv] = useState({ mic: 0, spk: 0 });
  const [codec, setCodec] = useState('');
  const h = useRef(null); const lvRef = useRef({ mic: 0, spk: 0 }); const listenRef = useRef(false);

  useEffect(() => {
    let dead = false;
    openIntercom(device.id, {
      onState: (s, x) => { if (s === 'open' || s === 'connecting' || s === 'reconnecting') setState(s); if (s === 'peer') { setPeer(!!x); if (x && listenRef.current && h.current) h.current.link.send({ t: 'cfg', listen: true }); } },
      onLevel: (k, v) => { lvRef.current[k] = Math.max(v, lvRef.current[k] * 0.8); },
      onPeer: (m) => { if (m.t === 'pc') { setPcMic(!!m.mic); if (m.error) toast.error(`That computer's microphone could not be opened: ${m.error}`); } },
    }).then((x) => { if (dead) x.close(); else h.current = x; }).catch((e) => setErr(e.message || 'Could not start voice.'));
    const t = setInterval(() => { setLv({ ...lvRef.current }); lvRef.current = { mic: lvRef.current.mic * 0.6, spk: lvRef.current.spk * 0.6 }; if (h.current) setCodec(h.current.link.codec); }, 120);
    return () => { dead = true; clearInterval(t); if (h.current) h.current.close(); };
  }, [device.id]);

  const startTalk = async () => { const x = h.current; if (!x) return; try { await x.link.unlock(); await x.link.startMic(); setTalking(true); } catch (e) { toast.error(/denied|permission/i.test(e.message) ? 'Allow the microphone for this page to talk.' : `Microphone: ${e.message}`); } };
  const stopTalk = () => { const x = h.current; if (!x) return; x.link.stopMic(); setTalking(false); };
  const toggleListen = async () => {
    const x = h.current; if (!x) return; const on = !listen; setListen(on); listenRef.current = on;
    try { await x.link.unlock(); } catch { /* ignore */ }
    x.link.send({ t: 'cfg', listen: on }); if (!on) setPcMic(false);
  };
  const toggleSpeaker = () => { const on = !speaker; setSpeaker(on); h.current && h.current.link.setSpeaker(on); };

  const status = err ? err
    : state === 'reconnecting' ? 'Weak signal. Reconnecting...'
      : state !== 'open' ? 'Connecting...'
        : !peer ? `Waiting for ${device.name} to start its voice link (about 10 seconds the first time)...`
          : `Connected to ${device.name}${codec ? ` · ${codec === 'opus' ? 'HD voice' : 'standard voice (this browser cannot do HD)'}` : ''}`;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex flex-col bg-[#0d0d12] text-white" role="dialog" aria-label="Voice">
      <div className="flex items-center gap-2 border-b border-white/10 bg-[#1a1a22] px-3 py-2">
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{device.name}</p><p className="truncate text-[11px] text-slate-400">Voice</p></div>
        <button onClick={onClose} aria-label="Close"><X size={22} className="text-slate-300" /></button>
      </div>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 px-6 pb-8">
        <p className={`flex items-center gap-2 text-center text-sm ${err ? 'text-red-300' : peer && state === 'open' ? 'text-emerald-300' : 'text-slate-300'}`}>{!err && !(peer && state === 'open') && <Spinner size={14} />}{status}</p>

        <div className="w-full space-y-1"><p className="flex items-center gap-1.5 text-xs text-slate-400"><Mic size={12} /> You</p><Bar v={lv.mic} color="#34d399" /></div>

        <button
          disabled={!!err || state !== 'open'}
          onPointerDown={(e) => { if (!locked) { e.currentTarget.setPointerCapture?.(e.pointerId); startTalk(); } }}
          onPointerUp={() => { if (!locked) stopTalk(); }}
          onPointerCancel={() => { if (!locked) stopTalk(); }}
          onClick={() => { if (locked) { if (talking) stopTalk(); else startTalk(); } }}
          className={`flex h-36 w-36 select-none flex-col items-center justify-center gap-1 rounded-full border-4 text-sm font-bold transition ${talking ? 'scale-105 border-emerald-300 bg-emerald-600 shadow-[0_0_40px_rgba(52,211,153,0.6)]' : 'border-white/20 bg-white/10 hover:bg-white/15'} disabled:opacity-40`}
          style={{ touchAction: 'none' }}
        >
          {talking ? <Radio size={34} /> : <MicOff size={34} />}
          {locked ? (talking ? 'Tap to stop' : 'Tap to talk') : (talking ? 'Talking...' : 'Hold to talk')}
        </button>
        <label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={locked} onChange={(e) => { setLocked(e.target.checked); if (!e.target.checked) stopTalk(); }} /> Keep the line open (tap to start and stop)</label>

        <div className="w-full space-y-1"><p className="flex items-center gap-1.5 text-xs text-slate-400"><Volume2 size={12} /> {device.name}</p><Bar v={lv.spk} color="#60a5fa" /></div>

        <div className="flex w-full gap-2">
          <Tap onClick={toggleListen} disabled={!!err || state !== 'open'} className={`flex flex-1 items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold disabled:opacity-40 ${listen ? 'border-sky-400 bg-sky-600/30 text-sky-100' : 'border-white/15 bg-white/5 text-slate-200'}`}><Ear size={16} /> {listen ? (pcMic ? 'Listening to the room' : 'Starting...') : 'Listen to the room'}</Tap>
          <Tap onClick={toggleSpeaker} aria-label={speaker ? 'Mute what you hear' : 'Unmute'} className="flex w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/5">{speaker ? <Volume2 size={18} /> : <VolumeX size={18} className="text-red-300" />}</Tap>
        </div>
        <p className="text-center text-[11px] leading-relaxed text-slate-500">Your voice plays out of {device.name}'s speakers. "Listen to the room" turns on that computer's microphone only while it is on, so you can hear the other person. Use headphones on the phone to avoid echo. Needs Chrome or Edge on the computer. Nothing is recorded.</p>
      </div>
    </div>, document.body);
}
