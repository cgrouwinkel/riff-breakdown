// The whole chain for one clip: sound, notes, hand, tab, critique. Nothing leaves this device.
import { SR, findTicks, median, pitchTrack } from './sound.js';
import { gestures, readRiff, noteName } from './notes.js';
import { findProblems, makePlan } from './coach.js';
import { Neck } from './neck.js';
import { audio } from './ui.js';
const toBuffer = (buf) => new Promise((ok, no) => { const C = window.OfflineAudioContext || window.webkitOfflineAudioContext, c = new C(1, SR, SR), p = c.decodeAudioData(buf, ok, (e) => no(e ?? new Error('not readable'))); p?.then?.(ok, no); setTimeout(() => no(new Error('no answer')), 25000); });
const flat = (a, skip = 0) => { const x = new Float32Array(a.length); for (let k = 0; k < a.numberOfChannels; k++) { const d = a.getChannelData(k); for (let i = 0; i < d.length; i++) x[i] += d[i] / a.numberOfChannels; } const y = a.sampleRate === SR ? x : shrink(x, a.sampleRate); return skip ? y.slice(Math.round(skip * SR)) : y; };
/** The clip's sound as one channel. Three ways, because phones differ: decode the clip, pull the sound out of it first, or play it through once and listen. */
export async function decode(blob, step = () => {}) {
  try { return flat(await toBuffer(await blob.arrayBuffer())); } catch { /* next way */ }
  try { const { aacFrom } = await import('./demux.js'), t = aacFrom(await blob.arrayBuffer()); if (t) return flat(await toBuffer(t.bytes), t.skip); } catch { /* next way */ }
  return playThrough(blob, step);
}
async function playThrough(blob, step) {
  const v = await loadVideo(blob), ac = audio(); await ac.resume().catch(() => {}); if (ac.state !== 'running') throw new Error('the sound is asleep. Tap the screen and try again'); v.muted = false; const src = ac.createMediaElementSource(v), node = ac.createScriptProcessor(4096, 1, 1), parts = [], mute = ac.createGain(); mute.gain.value = 0; let on = false; node.onaudioprocess = (e) => { if (on) parts.push(new Float32Array(e.inputBuffer.getChannelData(0))); }; src.connect(node); node.connect(mute).connect(ac.destination);
  v.currentTime = 0; await v.play(); on = true; await new Promise((r) => { v.onended = r; v.ontimeupdate = () => step(v.currentTime / (v.duration || 1)); }); on = false; node.disconnect(); src.disconnect(); letGo(v); const x = new Float32Array(parts.length * 4096); parts.forEach((p, i) => x.set(p, i * 4096)); return shrink(x, ac.sampleRate);
}
function shrink(x, sr) { const r = sr / SR, o = new Float32Array(Math.floor(x.length / r)); for (let i = 0; i < o.length; i++) { const a = Math.floor(i * r), b = Math.min(x.length, Math.max(a + 1, Math.floor((i + 1) * r))); let s = 0; for (let j = a; j < b; j++) s += x[j]; o[i] = s / (b - a); } return o; }
let ear = null; export function listenTo(x, step = () => {}) { return new Promise((ok, no) => { ear ??= new Worker(new URL('../ear/ear.js', import.meta.url), { type: 'module' }); ear.onmessage = ({ data }) => { if (data.failed) no(new Error(data.failed)); else if (data.on) ok(data); else if (data.step >= 0) step(data.step); }; ear.onerror = (e) => { ear = null; no(new Error(e.message || 'the listener did not start')); }; ear.postMessage({ raw: x, sr: SR, base: new URL('../ear/', import.meta.url).href }); }); }
/** Opens a clip out of sight. Safari only shows frames of a video that is on the page and has played for a moment. */
export async function loadVideo(blob) {
  const v = document.createElement('video'); v.muted = true; v.defaultMuted = true; v.playsInline = true; for (const a of ['muted', 'playsinline']) v.setAttribute(a, ''); v.preload = 'auto'; v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1'; v.src = URL.createObjectURL(blob); document.body.append(v);
  await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('This clip cannot be opened here.')); v.load(); v.play().then(() => v.pause(), () => {}); setTimeout(() => (v.readyState >= 1 ? ok() : no(new Error('The clip took too long to open.'))), 12000); }); v.pause();
  if (!isFinite(v.duration)) { v.currentTime = 1e7; await new Promise((r) => { v.ondurationchange = () => isFinite(v.duration) && r(); setTimeout(r, 2500); }); v.currentTime = 0; } return v; // clips recorded in a browser may not know their length yet
}
export const letGo = (v) => { v.pause(); URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.load(); v.remove(); };
/** How each open string sits against its target, in cents, from the part before the count-in. */
export function checkStrings(x, until, tuning) { const out = []; tuning.forEach((m, i) => { const l = []; for (const p of pitchTrack(x, 0.2, until - 0.1, m, 0.6, 0.6)) if (p.st !== null && p.c > 0.955 && Math.abs(p.st) < 0.5) l.push(p.st); if (l.length > 18) out.push({ string: 6 - i, name: noteName(m), cents: Math.round(median(l) * 100) }); }); return out; }

/** L: the saved lesson so far. step(name, share) reports progress. */
export async function analyse(L, blob, step, stopped = () => false) {
  step('sound', 0); const x = await decode(blob, (s) => step('sound', s * 0.3)); L.length = x.length / SR; step('sound', 0.3); const p = await listenTo(x, (s) => step('sound', 0.3 + s * 0.7)); if (stopped()) return null;
  const ticks = findTicks(x, SR, Math.min(L.length, 20)); L.start = null; if (ticks.length >= 3) { const gap = median(ticks.slice(1).map((t, i) => t - ticks[i])); if (gap > 0.25 && gap < 1.2) { L.start = ticks.at(-1) + gap; L.asked ??= Math.round(60 / gap); } }
  const from = L.start !== null ? L.start - 0.12 : (L.from ?? 0), to = L.to ?? L.length; if (L.start !== null && L.start > 3) L.strings = checkStrings(x, ticks[0], L.tuning);
  L.play = [Math.max(0, from - (L.start !== null ? 0.5 : 0)), to]; let look = null, area = L.area ?? null;
  if (L.corners) {
    step('hand', 0); const { watch, lookup } = await import('./hand.js'), v = await loadVideo(blob), first = gestures(p, x, { from, to, low: Math.min(...L.tuning), hand: handOf(L) }).events, times = []; first.forEach((e, i) => { const len = Math.min(e.end, first[i + 1]?.t ?? 1e9) - e.t; times.push(e.t + Math.min(0.05, len * 0.35)); if (len > 0.13) times.push(e.t + Math.min(0.15, len * 0.7)); }); for (let t = from; t < Math.min(to, L.length - 0.1); t += 0.3) times.push(t); times.sort((a, b) => a - b); const few = times.filter((t, i) => t < L.length - 0.05 && (!i || t - times[i - 1] > 0.045));
    const neck = new Neck(L.corners, L.fret), w = await watch(v, few, neck, L.markAt, { step: (s) => step('hand', s), stopped, clear: L.clear }); letGo(v); if (!w) return null; L.frames = w.frames; L.moves = neck.moves.map((m) => ({ t: +m.t.toFixed(3), m: m.m.map((q) => +q.toFixed(4)) })); L.lost = w.lost; look = lookup(w.frames);
    const f = w.frames.flatMap((q) => q.reach ? q.reach.map((r, c) => (r > 1.5 ? (c + 0.5) / 4 : null)).filter((c) => c !== null) : []); if (f.length > 20) area = median(f); L.seen = w.frames.filter((q) => q.tips && q.agree !== false).length / w.frames.length; for (const q of w.frames) if (q.agree === false) { q.tips = null; q.off = true; } L.area = area;
  }
  step('tab', 0.2); await new Promise((r) => setTimeout(r, 20)); L.riff = readRiff(p, x, { tuning: L.tuning, bpm: L.asked, start: L.start, from, to, look, area, hand: handOf(L) }); if (L.frames && !L.debug) for (const f of L.frames) delete f.reach;
  judge(L); step('tab', 1); return L;
}
export const handOf = (L) => L.hand ?? 'fingers';
export function judge(L) { L.problems = findProblems(L.riff, L.frames ?? null, L.asked ?? null, handOf(L)); L.plan = makePlan(L.riff, L.problems, L.asked ?? null, handOf(L)); return L; }
export const neckOf = (L) => { if (!L.corners) return null; const n = new Neck(L.corners, L.fret); n.moves = L.moves ?? []; return n; };
