// run the note model in Chrome on wav files, save the raw answer for fast tuning in Node
import { createRequire } from 'module'; const require = createRequire('/home/claude/.npm-global/lib/node_modules/');
const { chromium } = require('playwright'); import fs from 'fs'; import path from 'path';
const files = process.argv.slice(2); const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage(); p.on('console', m => console.log('  page:', m.text())); await p.goto('http://localhost:8720/blank.html');
for (const f of files) {
  const wav = fs.readFileSync(f).toString('base64');
  const r = await p.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const ac = new OfflineAudioContext(1, 22050, 22050); const buf = await ac.decodeAudioData(bin.buffer);
    let mono = new Float32Array(buf.length); for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) mono[i] += d[i] / buf.numberOfChannels; }
    const w = new Worker('/ear/ear.js', { type: 'module' }); const t0 = performance.now();
    const out = await new Promise((ok, no) => { w.onmessage = ({ data }) => { if (data.failed) no(data.failed); if (data.on) ok(data); }; w.onerror = e => no(e.message); w.postMessage({ raw: mono, sr: buf.sampleRate, base: '/ear/' }); });
    const enc = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
    return { on: enc(out.on), hold: enc(out.hold), mono: enc(mono), frames: out.frames, ms: performance.now() - t0, sec: mono.length / buf.sampleRate };
  }, wav);
  const o = path.join('./data/ear', path.basename(f).replace(/\.\w+$/, '')); fs.mkdirSync(path.dirname(o), { recursive: true });
  for (const k of ['on', 'hold', 'mono']) fs.writeFileSync(o + '.' + k, Buffer.from(r[k], 'base64'));
  console.log(path.basename(f), r.frames, 'frames', r.sec.toFixed(1) + 's audio in', (r.ms / 1000).toFixed(1) + 's');
}
await b.close();
