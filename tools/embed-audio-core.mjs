// Puts the voice code (cogni/src/lib/audioLink.js) into the helper, which serves it to its hidden audio page. Run after changing audioLink.js.
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const core = fs.readFileSync(new URL('cogni/src/lib/audioLink.js', root), 'utf8').replace('export function createAudioLink', 'function createAudioLink');
const lit = 'const AUDIO_CORE = ' + JSON.stringify(core) + ';';
for (const f of ['dwenlite/public/dwenlite-agent.mjs', 'cogni/public/dwenlite-agent.mjs']) {
  const p = new URL(f, root); let s = fs.readFileSync(p, 'utf8');
  const a = s.indexOf('/*AUDIO_CORE_START*/'); const b = s.indexOf('/*AUDIO_CORE_END*/');
  if (a < 0 || b < 0) throw new Error('markers missing in ' + f);
  s = s.slice(0, a) + '/*AUDIO_CORE_START*/\n' + lit + '\n' + s.slice(b); fs.writeFileSync(p, s);
}
console.log('voice code embedded');
