// What the recording holds: which notes start when, how hard they were picked, and how their pitch moves. Plain maths, no sound output.
export const SR = 22050, HOP = 256 / SR;
const LOW = 38, HIGH = 88; // drop D up to the 24th fret
const at = (p, f, m) => p[f * 88 + m - 21];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const median = (l) => { if (!l.length) return 0; const s = [...l].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
export const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export const TUNE = { on: 0.55, mate: 0.3, over: 0.7, overBody: 0.3, was: 0.3, wasV: 0.6, reV: 0.45, weak: 0.5, weakV: 0 };
export const SINGLE = { ...TUNE, mate: 0.5, over: 0.95, overBody: 0.75, weak: 0.7, was: 0.3, wasV: 0.7 }; // for riffs played one note at a time
/** Every note the model heard start. on / hold: 88 keys for each step of HOP seconds. */
export function hear({ on, hold, frames }, low = LOW, K = TUNE) {
  const out = [];
  for (let m = low; m <= HIGH; m++) {
    let last = null;
    for (let f = 1; f < frames - 1; f++) {
      const v = at(on, f, m); if (v < K.mate || v < at(on, f - 1, m) || v <= at(on, f + 1, m)) continue;
      let e = f + 1, gap = 0, sum = 0, n = 0;
      while (e < frames && gap < 8) { const h = at(hold, e, m); if (n < 20) { sum += h; n++; } gap = h < 0.3 ? gap + 1 : 0; e++; }
      e -= gap; if (e - f < 3 || (last && f - last.f < 5 && last.v >= v)) continue;
      let was = 0; for (let i = Math.max(0, f - 6); i < f - 2; i++) was += at(hold, i, m) / 4; // was it ringing already
      if (last && f - last.f < 5) out.splice(out.indexOf(last), 1); else if (last && last.e > f) last.e = f;
      out.push((last = { f, e, t: f * HOP, midi: m, v, body: sum / n, was: f > 6 ? was : 0 }));
    }
  }
  out.sort((a, b) => a.t - b.t || a.midi - b.midi);
  const strong = out.filter((n) => n.v >= K.on);
  return out.filter((n) => {
    const mates = strong.filter((b) => b !== n && Math.abs(b.t - n.t) < 0.06);
    if (n.v < K.on && !mates.length) return false; // a faint start only counts inside a chord
    const top = Math.max(n.v, ...mates.map((b) => b.v)), body = Math.max(n.body, ...mates.map((b) => b.body));
    if (mates.some((b) => [12, 19, 24, 28, 31, 34, 36].includes(n.midi - b.midi) && n.body < b.body * K.over && n.body < K.overBody)) return false; // overtone of a lower string
    if (strong.some((b) => b !== n && b.t < n.t - 0.05 && b.e > n.f + 6 && [12, 19, 24, 28].includes(n.midi - b.midi) && n.body < 0.5 && n.v < 0.6)) return false; // overtone swelling on a ringing string
    if (mates.some((b) => Math.abs(b.midi - n.midi) <= 2 && n.body < b.body * 0.7 && n.v < b.v)) return false; // smear beside the real note
    if (n.was > K.was && n.v < (mates.length ? K.reV : K.wasV)) return false; // still ringing, not played again
    return !(n.body < body * K.weak && n.v < top - K.weakV);
  }).map((n) => ({ ...n, end: n.e * HOP }));
}

/** Picks the stricter listener when the playing is mostly single notes. */
export function listen(p, low) {
  const loose = hear(p, low), g = []; for (const n of loose) { const l = g.at(-1); if (l && n.t - l[0].t < 0.045) l.push(n); else g.push([n]); }
  const real = (l) => l.some((a) => l.some((b) => { const d = b.midi - a.midi; return [3, 4, 5, 7, 8, 9].includes(d) && Math.min(a.body, b.body) > 0.35; }));
  if (g.filter(real).length / Math.max(1, g.length) >= 0.3) return loose;
  const strict = hear(p, low, SINGLE), out = []; for (const l of g) out.push(...(real(l) ? l : strict.filter((n) => l.some((m) => m.midi === n.midi && Math.abs(m.t - n.t) < 0.03)))); // keep whole chords, thin out the rest
  for (const n of strict) if (!out.some((m) => m.midi === n.midi && Math.abs(m.t - n.t) < 0.03)) out.push(n); return out.sort((a, b) => a.t - b.t || a.midi - b.midi);
}
/** Loudness of the sharp part of the sound (the pick), every 64 samples (2.9 ms), in dB. */
export function attackTrack(x) {
  const hop = 64, n = Math.floor(x.length / hop), hi = new Float32Array(n), all = new Float32Array(n); let p1 = 0, p2 = 0;
  for (let i = 0; i < n; i++) { let a = 0, b = 0; for (let j = i * hop; j < (i + 1) * hop; j++) { const d = x[j] - 1.6 * p1 + 0.64 * p2; p2 = p1; p1 = x[j]; a += d * d; b += x[j] * x[j]; } hi[i] = 10 * Math.log10(a / hop + 1e-10); all[i] = 10 * Math.log10(b / hop + 1e-10); }
  return { hop: hop / SR, hi, all, n };
}
const mean = (a, i, j) => { i = Math.max(0, i); j = Math.min(a.length, j); let s = 0; for (let k = i; k < j; k++) s += a[k]; return j > i ? s / (j - i) : -100; };
const peak = (a, i, j) => { let m = -100; for (let k = Math.max(0, i); k < Math.min(a.length, j); k++) if (a[k] > m) m = a[k]; return m; };
/** Moves a start time to the moment the pick lets go, and says how sharp that moment was (dB jump). */
export function refine(tr, t) {
  const c = Math.round(t / tr.hop); let best = -1, bi = c;
  for (let i = c - 14; i <= c + 12; i++) { const rise = peak(tr.hi, i, i + 4) - mean(tr.hi, i - 7, i - 1), s = rise - Math.abs(i - c) * 0.25; if (s > best) { best = s; bi = i; } }
  const rise = peak(tr.hi, bi, bi + 4) - mean(tr.hi, bi - 7, bi - 1); let s = bi;
  const top = peak(tr.hi, bi, bi + 4), base = mean(tr.hi, bi - 7, bi - 1); for (let i = bi - 3; i <= bi + 4; i++) if (tr.hi[i] > base + (top - base) * 0.5) { s = i; break; } // half-way up
  return { t: rise > 5 ? s * tr.hop : t, rise };
}
export const loudness = (tr, t) => peak(tr.all, Math.round(t / tr.hop), Math.round((t + 0.06) / tr.hop));

/** The pitch of one sounding note every 10 ms, in semitones above `midi`. null where nothing steady is heard. */
export function pitchTrack(x, t0, t1, midi, down = 1.6, up = 4.6) {
  const out = [], T = SR / hz(midi), l0 = Math.max(4, Math.floor(T / 2 ** (up / 12))), l1 = Math.ceil(T * 2 ** (down / 12)) + 1, W = Math.round(clamp(T * 3.2, 420, 1100));
  const corr = (c, lag) => { let a = 0, b = 0, s = 0; const i0 = c - (W >> 1) - (lag >> 1); if (i0 < 0 || i0 + W + lag >= x.length) return 0; for (let i = i0; i < i0 + W; i++) { const u = x[i], v = x[i + lag]; s += u * v; a += u * u; b += v * v; } return a * b > 1e-14 ? s / Math.sqrt(a * b) : 0; };
  let prev = null;
  for (let t = t0; t < t1; t += 0.01) {
    const c = Math.round(t * SR); let best = 0, bl = 0; const r = [];
    for (let l = l0; l <= l1; l++) { const v = corr(c, l); r[l] = v; const near = prev === null ? v : v - 0.012 * Math.abs(12 * Math.log2(prev / l)); if (near > best) { best = near; bl = l; } }
    if (!bl || r[bl] < 0.72) { out.push({ t, st: null, c: bl ? r[bl] : 0 }); prev = null; continue; }
    const fine = (l, f) => { const a = f(l - 1), b = f(l), d = f(l + 1), q = a - 2 * b + d; return Math.abs(q) > 1e-9 ? l + clamp((a - d) / (2 * q), -1, 1) : l; };
    let lag = fine(bl, (l) => r[l] ?? corr(c, l)); const k = Math.max(1, Math.round(110 / lag)); // short waves: measure several at once
    if (k > 1) { const m0 = Math.round(lag * k); let b2 = -1, m = m0; for (let l = m0 - 3; l <= m0 + 3; l++) { const v = corr(c, l); if (v > b2) { b2 = v; m = l; } } lag = fine(m, (l) => corr(c, l)) / k; }
    prev = lag; out.push({ t, st: 12 * Math.log2(SR / lag / hz(midi)), c: r[bl] });
  }
  return out;
}

/** How far the guitar sits from concert pitch, in semitones, from the steady notes. */
export function tuningOffset(tracks) { const v = []; for (const tr of tracks) for (const p of tr) if (p.st !== null && p.c > 0.93 && Math.abs(p.st) < 0.45) v.push(p.st); return v.length > 30 ? median(v) : 0; }

/** Count-in ticks the app plays while filming: 6.2 kHz, far above the guitar. Returns their times. */
export function findTicks(x, sr, until = 14) {
  const w = (2 * Math.PI * 6200) / sr, hop = Math.round(sr * 0.004), n = Math.min(Math.floor((sr * until) / hop), Math.floor(x.length / hop)), e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let a = 0, b = 0, all = 0; for (let j = 0; j < hop; j++) { const v = x[i * hop + j]; a += v * Math.cos(w * j); b += v * Math.sin(w * j); all += v * v; } e[i] = (2 * (a * a + b * b)) / hop / (all + 1e-7 * hop); }
  const hits = []; for (let i = 2; i < n - 2; i++) { if (e[i] > 0.35 && e[i + 1] + e[i] > 0.6 && (!hits.length || i * hop / sr - hits.at(-1) > 0.15)) hits.push((i * hop) / sr); }
  return hits;
}
