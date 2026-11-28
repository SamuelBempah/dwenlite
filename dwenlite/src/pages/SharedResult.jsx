import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import ChatAnswer from '../components/ChatAnswer';
import { HOME_URL } from '../lib/homeClient';

// A result somebody chose to share from Dwenlite Home. Anyone with the link can read it.
export default function SharedResult() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    fetch(HOME_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'share_get', id }) })
      .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'This link is not available.'); setData(j); })
      .catch((e) => setErr(e.message));
  }, [id]);
  return (
    <div className="min-h-dvh bg-[#0b0b10] px-4 py-8 text-slate-100">
      <div className="mx-auto max-w-2xl">
        {err && <p className="rounded-2xl border border-white/10 bg-slate-900 p-4 text-sm text-slate-300">{err}</p>}
        {!err && !data && <p className="text-sm text-slate-400">Loading...</p>}
        {data && (
          <>
            <h1 className="mb-4 text-xl font-semibold">{data.title}</h1>
            {(data.images || []).map((b, i) => <img key={i} src={`data:image/jpeg;base64,${b}`} alt="" className="mb-3 w-full rounded-xl border border-white/10" />)}
            <div className="rounded-2xl bg-slate-800 p-4 text-sm text-slate-200"><ChatAnswer content={data.text} /></div>
            <p className="mt-4 text-center text-xs text-slate-500">Shared from Dwenlite</p>
          </>
        )}
      </div>
    </div>
  );
}
