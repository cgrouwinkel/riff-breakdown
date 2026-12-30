// From what was heard to what was played: slides, bends and hammer-ons, then string, fret and finger, then bars.
import { listen, attackTrack, refine, loudness, pitchTrack, tuningOffset, median } from './sound.js';

export const TUNINGS = { 'Drop D': [38, 45, 50, 55, 59, 64], Standard: [40, 45, 50, 55, 59, 64], 'Drop C': [36, 43, 48, 53, 57, 62], 'Half step down': [39, 44, 49, 54, 58, 63] }; // low string first
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const noteName = (m) => NAMES[((m % 12) + 12) % 12];
/** A root and its fifth are named as a power chord. */
export function called(n) { const m = n.at.map((c) => c.midi).sort((a, b) => a - b), k = new Set(m.map((v) => (v - m[0]) % 12)); return m.length > 1 && k.size === 2 && k.has(7) ? `${noteName(m[0])}5` : [...new Set(m.map(noteName))].join(' '); }
export const FINGERS = ['open', 'index', 'middle', 'ring', 'pinky'];
export const openOf = (tuning, string) => tuning[6 - string]; // string 6 = the thickest
const sum = (l) => l.reduce((a, b) => a + b, 0);

/* ---------- 1. gestures ---------- */
/** One entry for each pluck or strum, with how it was played. x: mono sound at 22050 Hz. */
export function gestures(p, x, { from = 0, to = 1e9, low = 38, look = null, hand = 'pick' } = {}) {
  const fingers = hand === 'fingers'; // a fingertip starts a note more softly than a pick, and rolls its chords
  const tr = attackTrack(x), raw = listen(p, low).map((n) => { const r = refine(tr, n.t); return { ...n, t: r.t, rise: r.rise }; }).filter((n) => n.t >= from && n.t < to && n.end - n.t > 0.03).sort((a, b) => a.t - b.t || a.midi - b.midi);
  // plucks: notes that start together
  let ev = []; for (const n of raw) { const g = ev.at(-1); if (g && n.t - g.t < (fingers ? 0.065 : 0.045) && !g.notes.some((m) => m.midi === n.midi)) { g.notes.push(n); g.rise = Math.max(g.rise, n.rise); } else ev.push({ t: n.t, rise: n.rise, notes: [n] }); }
  for (const g of ev) { // two neighbours a semitone or two apart in one pluck are one note sliding in
    if (g.notes.length === 2 && Math.abs(g.notes[0].midi - g.notes[1].midi) <= 2) { const [a, b] = g.notes; g.notes = [a.end - a.t > b.end - b.t ? a : b]; }
  }
  if (fingers) ev = ev.filter((g, i) => { const n = ev[i + 1]; return !(n && n.t - g.t < 0.09 && g.notes.every((q) => n.notes.some((r) => r.midi === q.midi))); }); // one soft start heard twice
  const clear = ev.filter((g) => g.rise > (fingers ? 5 : 9)).map((g) => g.rise), picks = median(clear) || (fingers ? 12 : 20);
  const one = (g) => g.notes.length === 1, top1 = (g) => g.notes[0].midi, weak = (g) => g.rise < (fingers ? Math.max(3, picks * 0.35) : Math.max(6, picks * 0.5)); const out = [];
  for (let i = 1; i < ev.length - 1; i++) { const a = ev[i - 1], b = ev[i], c = ev[i + 1]; if (![a, b, c].every(one)) continue; const u = top1(b) - top1(a), w = top1(c) - top1(b); if (u && w && Math.sign(u) === Math.sign(w) && Math.abs(u + w) <= 12 && weak(b) && weak(c) && c.t - b.t < 0.13 && c.t - a.t < 0.6) { ev.splice(i, 1); i--; } } // steps on the way of one slide or bend
  ev = ev.filter((g, i) => { const n = ev[i + 1], a = ev[i - 1]; return !(g.rise < 4 && ((n && n.t - g.t < 0.2 && g.notes.every((q) => n.notes.some((r) => r.midi === q.midi))) || !a || !one(g) || Math.abs(top1(g) - Math.max(...a.notes.map((q) => q.midi))) > 12)); }); // heard before it was plucked
  const moved = (t1, t2) => { const p = look?.(t1, t1 + 0.12), q = look?.(t2, t2 + 0.1); if (!p || !q) return null; if (p.tips && q.tips) return median(q.tips.map((c, i) => c.fret - p.tips[i].fret)); if (p.reach && q.reach) { const f = (r) => { const l = r.map((v, c) => (v > 1.5 ? c / 4 : null)).filter((v) => v !== null); return l.length ? median(l) : null; }, a = f(p.reach), b = f(q.reach); return a === null || b === null ? null : b - a; } return null; };
  for (const g of ev) {
    const m = g.notes.map((n) => n.midi).sort((a, b) => a - b), e = { t: g.t, end: Math.max(...g.notes.map((n) => n.end)), midi: m, power: Object.fromEntries(g.notes.map((n) => [n.midi, n.v + n.body])), tech: [], rise: g.rise, heard: Math.min(...g.notes.map((n) => 0.5 * n.v + 0.5 * n.body)), picked: true }, a = out.at(-1);
    if (a && one(g) && a.midi.length === 1 && e.t - a.end < 0.05 && e.t - a.t > 0.02) {
      const d = m[0] - a.top, soft = weak(g), maybe = fingers && !soft && g.rise < picks * 0.75; // with fingers, a middling start only counts as a slide if the pitch is seen gliding
      if (d && Math.abs(d) <= 12 && (soft || maybe || (e.t - a.t < 0.09 && Math.abs(d) <= 3 && g.rise < picks * 0.8))) {
        const line = pitchTrack(x, Math.max(a.t + 0.01, e.t - 0.25), Math.min(e.end, e.t + 0.2), a.top, d < 0 ? -d + 1.6 : 1.6, d > 0 ? d + 1.6 : 1.6), s = Math.sign(d);
        const leave = line.findLast?.((q) => q.st !== null && q.t < e.t + 0.12 && Math.abs(q.st) < 0.3), reach = line.find((q) => q.st !== null && q.t > (leave?.t ?? 0) && Math.abs(q.st - d) < 0.3), gap = leave && reach ? reach.t - leave.t : 0;
        const inside = line.filter((q) => q.st !== null && leave && reach && q.t > leave.t && q.t < reach.t), steps = inside.length ? inside.filter((q) => Math.abs(q.st - Math.round(q.st)) < 0.16).length / inside.length : 0;
        const glide = gap > 0.035 && inside.length >= 3;
        const went = glide ? moved(a.t, e.t + 0.08) : null, pushed = went !== null ? went < d * 0.45 : a.top >= 59 || gap > 0.1;
        const joined = !maybe || (glide && steps < 0.6 && Math.abs(d) <= 7);
        if (joined && glide && s > 0 && d <= 3 && a.top >= 50 && steps < 0.6 && pushed && !a.tech.includes('slide')) { a.tech.push('bend'); a.bendTo = d; a.end = e.end; a.peakAt = e.t; continue; }
        if (a.tech.includes('bend') && s < 0 && soft && a.bendTo && Math.abs(a.top - m[0]) <= a.bendTo) { a.end = e.end; a.release = true; continue; } // let the bend back down
        if (joined) e.picked = false, e.tech.push(glide || Math.abs(d) > 5 ? 'slide' : d > 0 ? 'hammer' : 'pull');
      } else if (d === 0 && soft) { a.end = Math.max(a.end, e.end); continue; } // the same note still ringing
    }
    if (a && a.end > e.t && a.midi.length === 1 && one(g)) a.end = Math.min(a.end, Math.max(e.t, a.t + 0.03));
    e.top = m.at(-1); out.push(e);
  }
  // a bend that was heard as one step: a.top stays the fretted note
  for (const [i, e] of out.entries()) { // level, pitch line, decay
    const next = out[i + 1]?.t ?? e.end + 1; e.level = loudness(tr, e.t); const single = e.midi.length === 1, stop = Math.min(single ? Math.min(next - 0.01, e.t + 4) : e.end, Math.max(next - 0.01, e.t + 0.05), x.length / 22050 - 0.06);
    e.line = pitchTrack(x, e.t + 0.02, stop, single ? e.top : e.midi[0], 1.4, single ? 4.4 : 1.4);
    if (single) { let gap = 0, z = e.line.length; for (let q = 0; q < e.line.length; q++) { gap = e.line[q].st === null ? gap + 1 : 0; if (gap > 6) { z = q - 6; break; } } e.line.length = z; const w = e.line.findLast?.((q) => q.st !== null); if (w && w.t > e.end - 0.1) e.end = Math.max(e.t + 0.05, w.t + 0.01); }
    const k = Math.round(e.t / tr.hop), l = (s) => { let v = 0, c = 0; for (let j = k + Math.round((s - 0.015) / tr.hop); j < k + Math.round((s + 0.015) / tr.hop); j++) if (j < tr.n) { v += tr.all[j]; c++; } return c ? v / c : -100; };
    e.room = next - e.t; e.fall = e.room > 0.14 ? l(0.03) - l(Math.min(0.13, e.room - 0.02)) : null; // dB lost in the first tenth of a second
    const good = e.line.filter((q) => q.st !== null); e.clear = e.line.length ? good.length / e.line.length : 0; e.purity = good.length ? sum(good.map((q) => q.c)) / good.length : 0;
  }
  const off = tuningOffset(out.map((e) => e.line)); for (const e of out) { for (const q of e.line) if (q.st !== null) q.st -= off; shape(e); }
  const falls = out.filter((e) => e.fall !== null).map((e) => e.fall); const muteAll = median(falls) > 11;
  for (const e of out) { if (e.fall !== null && e.fall > 8 && e.top <= 57) { e.tech.push('mute'); if (fingers && !e.picked && e.tech.some((t) => t === 'hammer' || t === 'pull')) { e.tech = e.tech.filter((t) => t !== 'hammer' && t !== 'pull'); e.picked = true; } } if (e.clear < 0.25 && e.purity < 0.8 && e.end - e.t < 0.12) e.dead = true; }
  return { events: out, offset: off, attack: tr, picks, muteAll };
}
/** Bends and vibrato from the pitch line of one note. */
function shape(e) {
  if (e.midi.length > 1) return; const q = e.line.filter((p) => p.st !== null && p.c > 0.8); if (q.length < 8) return;
  const st = q.map((p) => p.st), hi = [...st].sort((a, b) => b - a).slice(0, Math.max(4, Math.round(st.length * 0.3))), top = median(hi), start = median(st.slice(0, 3));
  if (top > 0.4 && (top - Math.min(start, 0.2) > 0.35 || e.tech.includes('bend')) && !e.tech.includes('slide') && e.top >= 50) { // the string was pushed
    const held = q.filter((p) => p.st > top - 0.25).length * 0.01; if (held >= 0.05 || e.tech.includes('bend')) { const goal = top < 0.65 ? 0.5 : [1, 2, 3, 4].map((g) => [Math.abs(top - g) - (top < g ? 0.1 : 0) + [0, 0, 0.35, 0.6][g - 1], g]).sort((a, b) => a[0] - b[0])[0][1]; if (!e.tech.includes('bend')) e.tech.push('bend'); e.bend = { goal, got: +top.toFixed(2), cents: Math.round((top - goal) * 100), at: q.reduce((a, b) => (b.st > a.st ? b : a)).t }; }
  } else if (e.tech.includes('bend')) { e.tech = e.tech.filter((t) => t !== 'bend'); }
  const tail = q.filter((p) => p.t > e.t + 0.12); if (tail.length > 22) { // vibrato: 3.5 to 8 waves a second, at least 15 cents each way
    const n = 9, flat = tail.map((p, i) => { const q = Math.min(n, i, tail.length - 1 - i), w = tail.slice(i - q, i + q + 1).map((z) => z.st); return q < 5 ? 0 : p.st - sum(w) / w.length; }); let turns = 0, last = 0, t1 = null, t2 = null; const size = Math.sqrt(sum(flat.map((v) => v * v)) / flat.length); for (const v of flat) { const s = v > size * 0.35 ? 1 : v < -size * 0.35 ? -1 : 0; if (s && s !== last) { if (last) { turns++; t1 ??= tail[flat.indexOf(v)].t; t2 = tail[flat.indexOf(v)].t; } last = s; } }
    const rate = turns > 2 ? (turns - 1) / 2 / Math.max(0.01, t2 - t1) : 0; if (rate > 3.3 && rate < 8.5 && size > 0.075 && turns > 2 && t2 - t1 > 0.15) { e.tech.push('vibrato'); e.vib = { rate: +rate.toFixed(1), wide: Math.round(size * 1.41 * 100) }; }
  }
}

/* ---------- 2. string, fret, finger ---------- */
const FRETS = 22;
function waysToPlay(e, tuning, pins) { // every sensible way to hold these notes
  const places = e.midi.map((m) => tuning.map((o, i) => ({ s: 6 - i, f: m - o, m })).filter((c) => c.f >= 0 && c.f <= FRETS)); let sets = [[]];
  for (const l of places) { const next = []; for (const s of sets) for (const c of l) if (!s.some((d) => d.s === c.s)) next.push([...s, c]); sets = next.length ? next.slice(0, 400) : sets; }
  const out = [];
  for (const s of sets) {
    if (pins && !s.every((c, i) => !pins[i] || (pins[i].string === c.s && pins[i].fret === c.f))) continue;
    const held = s.filter((c) => c.f > 0), lo = Math.min(...held.map((c) => c.f)), hi = Math.max(...held.map((c) => c.f)); if (held.length && hi - lo > 4) continue;
    if (!held.length) { out.push({ set: s.map((c) => ({ ...c, g: 0 })), pos: null, base: 0 }); continue; }
    if (s.length === 1) { for (let g = 1; g <= 4; g++) out.push({ set: [{ ...s[0], g }], pos: s[0].f - (g - 1), base: [0, 0, 0.06, 0.03, 0.3][g] }); continue; }
    for (let shift = 0; shift <= 2; shift++) { const pos = lo - shift, order = [...held].sort((a, b) => a.f - b.f || b.s - a.s), used = new Map(); let g = shift, lastF = null, ok = true; const fingers = new Map();
      for (const c of order) { if (c.f === lastF) { fingers.set(c, g); continue; } g = Math.max(g + 1, Math.min(4, c.f - pos + 1)); if (g > 4) { ok = false; break; } lastF = c.f; fingers.set(c, g); } // same fret: one finger lies across
      if (ok) out.push({ set: s.map((c) => ({ ...c, g: c.f ? fingers.get(c) : 0 })), pos, base: shift * 0.25 + (hi - lo) * 0.12 - (hi === lo && held.length === s.length ? 0.3 : 0) + s.filter((c, i) => i && Math.abs(c.s - s[i - 1].s) > 1).length * 0.25 }); }
  }
  return out;
}
/** look(t): fingertips on the neck at that moment, [{finger, fret, string, sure}] or null. */
export function placeNotes(events, tuning, look = () => null, pins = {}, area = null) {
  for (const e of events) while (e.midi.length > 1 && !waysToPlay(e, tuning).length) e.midi = e.midi.filter((m) => m !== e.midi.reduce((a, b) => (e.power[b] < e.power[a] ? b : a))); // no hand can hold that: the faintest note was not really there
  const cols = events.map((e, i) => {
    const ways = waysToPlay(e, tuning, pins[i]), tips = look(e.t, Math.min(e.t + 0.17, (events[i + 1]?.t ?? 1e9) - 0.03));
    for (const w of ways) {
      let c = w.base; if (w.set.length === 1 && !w.set[0].f) c += (e.tech.includes('bend') ? 5 : 0) + (e.tech.includes('hammer') ? 4 : 0) + (e.tech.includes('vibrato') ? 1.5 : 0); // an open string cannot be bent or hammered for (const n of w.set) c += n.f === 0 ? (n.m <= 50 ? 0 : 0.35) : (area === null ? 0.028 * n.f + (n.f > 12 ? 0.05 * (n.f - 12) : 0) : 0.12 * Math.max(0, Math.abs(n.f - area) - 2));
      const hand = tips?.tips, reach = tips?.reach; w.cam = null;
      if (hand || reach) { let cam = 0, k = 0; for (const n of w.set) { let a = null, b = null;
          if (hand) { if (!n.f) a = hand.some((q) => Math.abs(q.string - n.s) < 0.6 && q.fret > 0.3) ? 0.12 : 0; else { const q = hand.find((q) => q.finger === n.g); a = q ? Math.min(3.2, Math.hypot((q.fret - (n.f - 0.45)) / (0.75 + 0.03 * n.f), (q.string - n.s) / 1.15)) : 1.2; } }
          if (reach) { if (!n.f) b = 0; else { b = 3; for (let c = Math.max(0, (n.f - 1) * 4 - 1); c <= n.f * 4; c++) { const r = reach[c] ?? 0, d = r - n.s - 0.2, edge = c < (n.f - 1) * 4 || c === n.f * 4 ? 0.45 : 0; b = Math.min(b, !r ? 2.6 : edge + (d < -0.4 ? 0.4 + -d * 0.9 : Math.max(0, d - 0.6) * 0.45)); } } }
          cam += a === null ? b * 1.1 : b === null ? a : 0.8 * b + 0.45 * Math.min(a, 1.4); k++; } w.cam = cam / Math.max(1, k); c += w.cam * 2.1; }
      w.c = c;
    }
    if (e.midi.length > 1) { const held = Math.min(9, ...ways.filter((w) => w.cam !== null && w.set.every((c) => c.f)).map((w) => w.cam)); if (held < 1) for (const w of ways) if (w.set.some((c) => !c.f)) w.c += (1.5 - held) * 2; }
    if (e.midi.length === 1) { const held = Math.min(9, ...ways.filter((w) => w.cam !== null && w.set[0].f).map((w) => w.cam)); if (held < 1) for (const w of ways) if (!w.set[0].f) { w.cam = 1.4 - held; w.c += w.cam * 2.1; } }
    return ways.length ? ways : [{ set: [], pos: null, base: 0, c: 0 }];
  });
  const move = (a, b, i) => { // cost of getting from one way to the next
    const dt = Math.max(0.05, events[i].t - events[i - 1].t), e = events[i]; let c = 0;
    if (a.hand != null && b.pos != null) { const d = Math.abs(b.pos - a.hand); c += d ? 0.12 + d * (0.13 + 0.02 / dt) : 0; }
    if (a.set.length === 1 && b.set.length === 1) { const p = a.set[0], n = b.set[0]; c += Math.abs(p.s - n.s) * 0.05; if (['hammer', 'pull', 'slide'].some((t) => e.tech.includes(t))) { if (p.s !== n.s) c += 4; if (e.tech.includes('slide') && p.g !== n.g) c += 1; if (!e.tech.includes('slide') && p.g === n.g && p.f !== n.f) c += 1.5; } if (p.f && n.f && p.g === n.g && p.f !== n.f && !e.tech.includes('slide')) c += 0.35; if (p.s === n.s && p.f === n.f && p.g !== n.g) c += 0.8; if (p.g && n.g && p.f !== n.f && Math.sign(p.g - n.g) !== Math.sign(p.f - n.f) && Math.abs(p.f - n.f) <= 4) c += 0.3; }
    return c;
  };
  // shortest path through all the ways, forwards and backwards, so each choice also knows how close the runner-up was
  const F = [], back = []; cols.forEach((col, i) => { F[i] = []; back[i] = []; col.forEach((w, j) => { if (!i) { F[i][j] = w.c; w.hand = w.pos; return; } let b = Infinity, bk = 0; cols[i - 1].forEach((v, k) => { const c = F[i - 1][k] + move(v, w, i); if (c < b) { b = c; bk = k; } }); F[i][j] = b + w.c; back[i][j] = bk; w.hand = w.pos ?? cols[i - 1][bk].hand ?? null; }); });
  const n = cols.length; if (!n) return []; const B = []; for (let i = n - 1; i >= 0; i--) B[i] = cols[i].map((w) => (i === n - 1 ? 0 : Math.min(...cols[i + 1].map((v, k) => move(w, v, i + 1) + v.c + B[i + 1][k]))));
  let j = F[n - 1].indexOf(Math.min(...F[n - 1])); const path = []; for (let i = n - 1; i >= 0; i--) { path[i] = j; j = back[i][j]; }
  const key = (w) => w.set.map((c) => c.s + ':' + c.f).join(), fing = (w) => w.set.map((c) => c.g).join();
  return cols.map((col, i) => { const w = col[path[i]], me = F[i][path[i]] + B[i][path[i]]; let alt = 9, altF = 9; col.forEach((v, k) => { const d = F[i][k] + B[i][k] - me; if (key(v) !== key(w)) alt = Math.min(alt, d); else if (fing(v) !== fing(w)) altF = Math.min(altF, d); }); return { set: w.set, place: alt, finger: altF, cam: w.cam ?? null }; });
}

/* ---------- 3. bars ---------- */
/** Best speed and starting point for the beats. known: the speed the player set, or null. start: moment of the first beat if a count-in was heard. */
export function findBeat(events, known, start = null) {
  const h = events.filter((e) => e.picked), w = h.map((e) => 1 + (e.midi.length > 1 ? 0.5 : 0)); if (!h.length) return { bpm: known || 100, zero: 0 };
  const t0 = h[0].t, score = (bpm) => { let s = 0, ph = 0; const beat = 60 / bpm; for (const [len, k] of [[beat, 0.8], [beat / 2, 0.8], [beat / 4, 0.55], [beat / 3, 0.35]]) { let a = 0, b = 0; h.forEach((e, i) => { const q = (2 * Math.PI * (e.t - t0)) / len; a += w[i] * Math.cos(q); b += w[i] * Math.sin(q); }); s += (k * Math.hypot(a, b)) / sum(w); } return s; };
  let bpm = known; if (known) { let top = -1; for (let b = known * 0.92; b <= known * 1.08; b += 0.05) { const v = score(b) - 14 * Math.log2(b / known) ** 2; if (v > top) { top = v; bpm = b; } } bpm = Math.abs(bpm / known - 1) < 0.006 ? known : Math.round(bpm * 10) / 10; } else { let top = -1; for (let b = 60; b <= 190; b += 0.5) { const s = score(b) - 0.22 * Math.log2(b / 110) ** 2; if (s > top) { top = s; bpm = b; } } let fine = bpm; for (let b = bpm - 0.6; b <= bpm + 0.6; b += 0.05) if (score(b) > score(fine)) fine = b; bpm = Math.round(fine * 10) / 10; }
  let zero = start; if (zero === null) { const beat = 60 / bpm; let top = -1e9; zero = t0; for (let d = -0.06; d <= 0.06; d += 0.002) { let s = 0; for (const [i, e] of h.entries()) { const x = (e.t - t0 - d) / (beat / 4), r = Math.abs(x - Math.round(x)) * (beat / 4); s += w[i] * Math.exp(-((r / 0.03) ** 2)); } s -= Math.abs(d) * 2; if (s > top) { top = s; zero = t0 + d; } } }
  return { bpm, zero };
}
/** Puts each event on the nearest step: sixteenths, or triplets where a whole beat fits them clearly better. */
export function snap(events, bpm, zero) {
  const beat = 60 / bpm, by = new Map(); events.forEach((e) => { const b = Math.floor((e.t - zero) / beat + 0.1); (by.get(b) ?? by.set(b, []).get(b)).push(e); });
  for (const [b, l] of by) { const err = (div) => sum(l.map((e) => { const x = ((e.t - zero) / beat - b) * div; return Math.abs(x - Math.round(x)) / div; })) / l.length; const tri = l.length >= 3 && err(3) < err(4) * 0.55 && l.length <= 4, div = tri ? 3 : 4; for (const e of l) { const k = Math.round(((e.t - zero) / beat - b) * div); e.beat = b + k / div; e.div = div; e.late = (e.t - zero - e.beat * beat) * 1000; } }
  return events;
}
export const place = (e, per = 4) => { const bar = Math.floor(e.beat / per + 1e-6); return { bar, at: e.beat - bar * per }; };

/** All of it: sound in, tab out. */
export function readRiff(p, x, { tuning = TUNINGS['Drop D'], bpm = null, start = null, from = 0, to = 1e9, look, per = 4, area = null, hand = 'pick' } = {}) {
  const g = gestures(p, x, { from, to, low: Math.min(...tuning), look, hand }), at = placeNotes(g.events, tuning, look ?? undefined, {}, area), beat = findBeat(g.events, bpm, start); snap(g.events, beat.bpm, beat.zero);
  const notes = g.events.map((e, i) => [e, i]).filter(([, i]) => at[i].set.length).map(([e, i], id) => ({ id, t: +e.t.toFixed(3), end: +e.end.toFixed(3), beat: e.beat, late: Math.round(e.late), tech: [...new Set(e.tech)], picked: e.picked, level: +e.level.toFixed(1), fall: e.fall === null ? null : +e.fall.toFixed(1), clear: +e.clear.toFixed(2), purity: +e.purity.toFixed(3), dead: !!e.dead, bend: e.bend ?? null, vib: e.vib ?? null, line: e.line.map((q) => [+q.t.toFixed(2), q.st === null ? null : +q.st.toFixed(2)]),
    at: at[i].set.map((c) => ({ string: c.s, fret: c.f, finger: c.g, midi: c.m })), doubt: doubts(e, at[i], !!look) }));
  return { notes, bpm: beat.bpm, zero: +beat.zero.toFixed(3), per, tuning, offset: +(g.offset * 100).toFixed(0), picks: g.picks };
}
function doubts(e, a, seen) { const d = []; if (e.heard < 0.5) d.push('note'); if (a.place < 0.8) d.push('string'); if (a.set.some((c) => c.f) && (a.cam === null || a.cam > 1.1 || a.finger < 0.3)) d.push('finger'); return d; }
