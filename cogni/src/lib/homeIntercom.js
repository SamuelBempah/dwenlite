import { homeCall } from './homeClient';
import { createAudioLink } from './audioLink';

// Talk through the phone and hear it come out of a connected computer, and (when asked) hear that computer's microphone.
// The computer's helper opens a small hidden page that plays your voice; both ends talk through the relay.
export async function openIntercom(deviceId, cb = {}) {
  const ask = async () => {
    const r = await homeCall('live_start', { deviceId, kind: 'audio', ws: true });
    if (!r || !r.relay) throw new Error('Voice needs the live-view relay. It is not set up yet.');
    return `${String(r.relay.url).replace(/^http/, 'ws')}/ws?ticket=${encodeURIComponent(r.relay.ticket)}`;
  };
  await ask(); // fails early if the relay is not set up
  let closed = false;
  const link = createAudioLink({ role: 'phone', getUrl: ask, onState: cb.onState, onLevel: cb.onLevel, onPeer: cb.onPeer });
  const ka = setInterval(() => { if (!closed) ask().catch(() => {}); }, 15000); // keeps the computer's voice link open while this is on screen
  link.open();
  return { link, close: () => { closed = true; clearInterval(ka); link.close(); } };
}
