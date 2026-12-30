// Watches the fretting hand: Google's MediaPipe hand model, run on this device, plus the neck follower.
import { Neck, Follower, apply, fretAt } from './neck.js';
const COLS = 80, ROWS = 34, rowString = (r) => 7 - r * 0.25; // quarter frets up to fret 20; quarter strings from past the thick string to past the thin one
const mid = (l) => { l.sort((a, b) => a - b); return l[l.length >> 1]; };
let model = null, base = new URL('../hand/', import.meta.url).href;
export async function loadHand() {
  if (model) return model; const { HandLandmarker, FilesetResolver } = await import('../hand/vision.mjs');
  const files = await FilesetResolver.forVisionTasks(base.replace(/\/$/, ''));
  model = await HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: base + 'hand_landmarker.task', delegate: 'CPU' }, runningMode: 'IMAGE', numHands: 2, minHandDetectionConfidence: 0.3, minHandPresenceConfidence: 0.3 }); return model;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Moves a paused video to a moment and waits until that picture is really there. */
export async function seek(v, t) {
  if (Math.abs(v.currentTime - t) < 0.001 && v.readyState >= 2) return; const done = new Promise((r) => { v.onseeked = r; }); v.currentTime = t; await Promise.race([done, wait(2500)]);
  if (v.requestVideoFrameCallback) await Promise.race([new Promise((r) => v.requestVideoFrameCallback(r)), wait(60)]);
}
const TIPS = [8, 12, 16, 20];
/** Goes through the clip at the given times. Fills neck.moves and returns the fingertips on the neck for each time. */
export async function watch(video, times, neck, refTime, { step = () => {}, stopped = () => false, clear = false } = {}) {
  const hand = await loadHand(), vw = video.videoWidth, vh = video.videoHeight, k = Math.min(1, 640 / Math.max(vw, vh)), sw = Math.round(vw * k), sh = Math.round(vh * k);
  const small = Object.assign(document.createElement('canvas'), { width: sw, height: sh }), sc = small.getContext('2d', { willReadFrequently: true }), big = Object.assign(document.createElement('canvas'), { width: 512, height: 512 }), bc = big.getContext('2d');
  let rgb = null; const gray = () => { sc.drawImage(video, 0, 0, sw, sh); const d = (rgb = sc.getImageData(0, 0, sw, sh).data), g = new Float32Array(sw * sh); for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; return g; };
  const flat = (h) => { // the neck laid out flat: brightness and redness for each small cell
    const o = new Float32Array(COLS * ROWS * 2); for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) { const [x, y] = apply(h, fretAt((c + 0.5) / 4), (6 - rowString(r)) / 5), X = Math.round(x * k), Y = Math.round(y * k), i = (r * COLS + c) * 2; if (X < 1 || Y < 1 || X >= sw - 1 || Y >= sh - 1) { o[i] = NaN; continue; } let a = 0, b = 0; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) { const p = ((Y + v) * sw + X + u) * 4; a += 0.3 * rgb[p] + 0.59 * rgb[p + 1] + 0.11 * rgb[p + 2]; b += rgb[p] - rgb[p + 1]; } o[i] = a / 5; o[i + 1] = b / 5; } return o; };
  const up = (m) => [m[0], m[1], m[2] / k, m[3], m[4], m[5] / k]; // small-picture move to full-picture move
  const length = Math.hypot(...[0, 1].map((i) => neck.corners[0][i] - neck.corners[3][i])) * (1 / (1 - 2 ** (-neck.fret / 12))) * 0.5; // half the string length in pixels
  const detect = (cx, cy, size) => { const x0 = cx - size / 2, y0 = cy - size / 2; bc.fillStyle = '#000'; bc.fillRect(0, 0, 512, 512); bc.drawImage(video, x0, y0, size, size, 0, 0, 512, 512); const r = hand.detect(big); return r.landmarks.map((l, i) => ({ sure: r.handedness[i]?.[0]?.score ?? 0.5, px: l.map((p) => [x0 + p.x * size, y0 + p.y * size]) })); };
  const find = (t, near) => { // the fretting hand, in full-picture pixels. The model wants the hand to fill about a third of its picture, so look through windows of that size
    const h = neck.at(t); if (near) { for (const z of [0.78, 0.95]) { const g = pick(detect(near[0], near[1], length * z), t); if (g) return g; } return null; }
    let best = null; for (const z of [0.78, 1.05]) { for (const f of [2, 5, 8.5, 12.5]) { const c = neck.spot(1.2, f, t, h), g = pick(detect(c[0], c[1], length * z), t); if (g && (!best || g.c < best.c)) best = g; } if (best) return best; } return best;
  };
  // the index finger is always the one nearest the nut, whatever the model calls it
  const pick = (hands, t) => { let best = null; for (const q of hands) { const raw = TIPS.map((i) => ({ ...neck.read(...q.px[i], t), i })), tips = [...raw].sort((a, b) => a.fret - b.fret), f = tips.reduce((s, p) => s + p.fret, 0) / 4, st = tips.reduce((s, p) => s + p.string, 0) / 4; if (f < -1.5 || f > 21 || st < -4.5 || st > 9) continue; const c = Math.abs(st - 3) + (1 - q.sure) * 2; if (!best || c < best.c) best = { c, q, tips, f }; } return best; };
  await seek(video, refTime); neck.moves = []; const first = gray(); const empty = clear ? flat(neck.base) : null, sheets = []; const h0 = clear ? null : find(refTime), avoid = h0 ? h0.q.px.map(([x, y]) => [x * k, y * k, Math.max(8, length * k * 0.075)]) : [];
  const quad = neck.corners.map(([x, y]) => [x * k, y * k]), order = [...times.map((t, i) => ({ t, i }))], after = order.filter((o) => o.t >= refTime), before = order.filter((o) => o.t < refTime).reverse(), out = []; let n = 0, lost = 0; const moves = [{ t: refTime, m: [1, 0, 0, 0, 1, 0] }];
  for (const part of [after, before]) { const fol = new Follower(first, sw, sh, quad, avoid); let near = null, miss = 0, blind = 0;
    for (const { t, i } of part) { if (stopped()) return null; await seek(video, t); const mv = fol.next(gray(), miss > 2 ? 16 : 9); miss = mv.ok ? 0 : miss + 1; if (!mv.ok) lost++; const m = up(mv.m); if (mv.ok) moves.push({ t, m }); neck.moves = [{ t, m }];
      sheets[i] = flat(neck.at(t)); blind = near ? 0 : blind + 1; let got = near ? find(t, near) : null; if (!got && blind % 3 !== 2) got = find(t, null); near = got ? [0, 1].map((a) => (got.q.px[9][a] + got.q.px[0][a] + got.q.px[12][a]) / 3) : null;
      out[i] = got ? { t, sure: got.q.sure, tips: got.tips.map((p, j) => ({ finger: j + 1, fret: +p.fret.toFixed(2), string: +p.string.toFixed(2), sure: got.q.sure })), at: got.q.px[9].map(Math.round), wrist: got.q.px[0].map(Math.round), px: got.tips.map((p) => got.q.px[p.i].map(Math.round)) } : { t, tips: null };
      step(++n / times.length); await wait(0); } }
  const cover = reaches(sheets, empty); out.forEach((f, i) => { f.reach = cover[i]; if (f.tips) { let far = null; cover[i].forEach((r, c) => { if (r >= 1 && (!far || r > far.r)) far = { r, c: (c + 0.5) / 4 }; }); f.agree = far ? f.tips.some((q) => Math.abs(q.fret - far.c) < 1.1 && Math.abs(q.string - far.r) < 1.8) : f.tips.every((q) => q.string < 1.5); } });
  neck.moves = moves.sort((a, b) => a.t - b.t); return { frames: out, lost: lost / Math.max(1, times.length) };
}
/** For every frame and quarter fret: how far a finger reaches in from the thin-string side (a string number, 0 = nothing there). */
function reaches(sheets, empty) {
  const n = COLS * ROWS, bg = empty ?? new Float32Array(n * 2); if (!empty) { const some = sheets.filter((_, i) => i % Math.max(1, Math.floor(sheets.length / 41)) === 0); for (let i = 0; i < n * 2; i++) { const l = some.map((s) => s[i]).filter((v) => !Number.isNaN(v)); bg[i] = l.length ? mid(l) : NaN; } }
  return sheets.map((s) => {
    const d = new Float32Array(n), all = []; let gain = []; for (let i = 0; i < n; i++) if (s[i * 2] > 8 && bg[i * 2] > 8) gain.push(s[i * 2] / bg[i * 2]); gain = gain.length ? Math.min(1.6, Math.max(0.6, mid(gain))) : 1; // the room got lighter or darker
    for (let i = 0; i < n; i++) { const a = Math.abs(s[i * 2] - bg[i * 2] * gain), b = Math.abs(s[i * 2 + 1] - bg[i * 2 + 1] * gain); d[i] = Number.isNaN(a) ? NaN : a * 0.6 + b; if (!Number.isNaN(a)) all.push(d[i]); }
    const cut = Math.max(16, mid(all) * 2.6), out = []; for (let c = 0; c < COLS; c++) { let top = 0, hole = 0, on = 0, seen = 0; for (let r = ROWS - 1; r >= 0; r--) { const v = d[r * COLS + c]; if (Number.isNaN(v)) continue; const st = rowString(r); if (st < 0) { if (v > cut) on++; continue; } seen++; if (v > cut) { on++; hole = 0; top = st; } else if (++hole > 2) break; } out.push(seen && on > 2 ? top : 0); }
    return out.map((v, c) => (v && (out[c - 1] || out[c + 1]) ? v : 0));
  });
}
/** Fingertips at a moment, from the nearest looked-at frame. */
export const lookup = (frames) => { const l = frames.filter((f) => f?.reach || f?.tips); return (t, end = t + 0.1) => { // everything seen while the finger should be down
  let in_ = l.filter((f) => f.t >= t - 0.03 && f.t <= Math.max(t + 0.02, end)); if (!in_.length) { const b = l.reduce((a, f) => (!a || Math.abs(f.t - t) < Math.abs(a.t - t) ? f : a), null); if (!b || Math.abs(b.t - t) > 0.13) return null; in_ = [b]; }
  const r = in_.filter((f) => f.reach), h = in_.filter((f) => f.tips && f.agree !== false); return { tips: h.length ? h[h.length >> 1].tips : null, reach: r.length ? r[0].reach.map((_, c) => Math.max(...r.map((f) => f.reach[c]))) : null }; }; };
export { Neck };
