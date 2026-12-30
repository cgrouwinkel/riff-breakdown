import fs from 'fs';
export const load = (name) => { const f = (k) => { const b = fs.readFileSync(`./data/ear/${name}.${k}`); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }; const on = f('on'); return { on, hold: f('hold'), frames: on.length / 88, x: f('mono') }; };
export const truth = (name) => { // GuitarSet: one list of notes for each string
  const j = JSON.parse(fs.readFileSync(`./data/ann/${name.replace('_mic', '')}.jams`)); const open = [40, 45, 50, 55, 59, 64], out = []; let s = 0;
  for (const a of j.annotations) if (a.namespace === 'note_midi') { const d = Array.isArray(a.data) ? a.data : a.data.time.map((t, i) => ({ time: t, duration: a.data.duration[i], value: a.data.value[i] })); for (const n of d) out.push({ t: n.time, end: n.time + n.duration, midi: n.value, string: 6 - s, fret: Math.round(n.value) - open[s] }); s++; }
  return out.sort((a, b) => a.t - b.t);
};
export function match(got, want, tol = 0.05) { const used = new Set(), pairs = []; for (const g of got) { let b = null; want.forEach((w, i) => { if (!used.has(i) && Math.abs(w.t - g.t) < tol && Math.abs(w.midi - g.midi) < 0.6 && (!b || Math.abs(w.t - g.t) < Math.abs(want[b.i].t - g.t))) b = { i }; }); if (b) { used.add(b.i); pairs.push([g, want[b.i]]); } } return { pairs, p: pairs.length / got.length, r: pairs.length / want.length, missed: want.filter((_, i) => !used.has(i)), extra: got.filter((g) => !pairs.some(([a]) => a === g)) }; }
export const SOLO = ['00_Rock1-130-A_solo_mic', '01_Rock2-142-D_solo_mic', '02_Funk1-97-C_solo_mic', '03_Rock3-117-Bb_solo_mic', '04_SS1-100-C#_solo_mic', '05_Funk2-119-G_solo_mic'], COMP = ['00_Rock1-130-A_comp_mic', '02_Rock2-142-D_comp_mic', '03_Rock3-148-C_comp_mic'];
