import { useEffect, useState } from 'react';

// "Add to home screen": the browser offers it once, early, so it is kept here and used when the person taps Install.
let saved = null; const listeners = new Set();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); saved = e; listeners.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { saved = null; listeners.forEach((f) => f()); });
}
const standalone = () => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true);
const iOS = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;

export function useInstall() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((x) => x + 1); listeners.add(f); return () => listeners.delete(f); }, []);
  const installed = standalone();
  return {
    installed,
    canInstall: !installed && !!saved,          // Chrome, Edge, Android: one tap
    needsHelp: !installed && !saved && iOS(),    // iPhone and iPad: Share, then Add to Home Screen
    install: async () => { if (!saved) return false; saved.prompt(); const r = await saved.userChoice.catch(() => null); saved = null; listeners.forEach((f) => f()); return !!(r && r.outcome === 'accepted'); },
  };
}
