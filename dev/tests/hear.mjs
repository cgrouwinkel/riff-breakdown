import { load, truth, match, SOLO, COMP } from './lib.mjs'; import * as S from '../public/js/sound.js';
const f1 = (m) => (2 * m.p * m.r) / (m.p + m.r);
for (const [k, l] of [['solo', SOLO], ['chords', COMP]]) { let P = 0, R = 0, W = 0, G = 0; const dt = [];
  for (const n of l) { const d = load(n), tr = S.attackTrack(d.x), got = S.hear(d, 40).map((g) => { const r = S.refine(tr, g.t); return { ...g, t: r.t, rise: r.rise }; }), want = truth(n), m = match(got, want);
    P += m.pairs.length; G += got.length; W += want.length; for (const [a, b] of m.pairs) dt.push((a.t - b.t) * 1000);
    console.log(k, n.padEnd(28), 'heard', got.length, 'true', want.length, 'right', (m.p * 100).toFixed(0) + '%', 'found', (m.r * 100).toFixed(0) + '%', 'median ms', S.median(m.pairs.map(([a, b]) => (a.t - b.t) * 1000)).toFixed(0)); }
  const md = S.median(dt); console.log(k, 'ALL precision', (P / G * 100).toFixed(1), 'recall', (P / W * 100).toFixed(1), 'offset', md.toFixed(1), 'ms, spread (median abs)', S.median(dt.map((x) => Math.abs(x - md))).toFixed(1), 'ms'); }
