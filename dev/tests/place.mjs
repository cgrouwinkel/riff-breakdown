import { load, truth, match, SOLO, COMP } from './lib.mjs'; import * as N from '../public/js/notes.js'; import * as S from '../public/js/sound.js';
let P = 0, G = 0, W = 0, ok = 0, okF = 0, sure = 0, sureOk = 0; const tech = {}; const t0 = Date.now();
for (const n of SOLO) { const d = load(n), bpm = +n.split('-')[1], r = N.readRiff(d, d.x, { tuning: N.TUNINGS.Standard, bpm: null }), want = truth(n);
  const got = r.notes.flatMap((e) => e.at.map((c) => ({ t: e.t, midi: c.midi, string: c.string, fret: c.fret, e }))).filter((g, i, l) => { const nx = l[i + 1]; return !(nx && nx.t - g.t < 0.1 && ['slide', 'hammer', 'pull'].some((k) => nx.e.tech.includes(k))); });
  const m = match(got, want, 0.09); P += m.pairs.length; G += got.length; W += want.length; for (const [a, b] of m.pairs) { const good = a.string === b.string; ok += good; if (!a.e.doubt.includes('string')) { sure++; sureOk += good; } }
  for (const e of r.notes) for (const k of e.tech) tech[k] = (tech[k] || 0) + 1;
  console.log(n.slice(0, 22).padEnd(24), 'true bpm', bpm, 'found', r.bpm, '| right', (m.p * 100).toFixed(0) + '%', 'found', (m.r * 100).toFixed(0) + '%', '| string right', (100 * m.pairs.filter(([a, b]) => a.string === b.string).length / m.pairs.length).toFixed(0) + '%', '| off pitch', r.offset, 'cents'); }
console.log('ALL precision', (P / G * 100).toFixed(1), 'recall', (P / W * 100).toFixed(1), 'string+fret right from sound alone', (ok / P * 100).toFixed(1) + '%', 'when it says it is sure', (sureOk / sure * 100).toFixed(1) + '% of', sure, tech, Date.now() - t0, 'ms');
