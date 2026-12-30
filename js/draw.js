// Everything drawn on top of the video. One function, used both on screen and when the finished video is saved.
import { fretAt } from './neck.js';
import { noteName, place, called } from './notes.js';
export const YELLOW = '#FFD21F'; const FONT = 'Archivo, "Helvetica Neue", Arial, sans-serif';
const lerp = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const mark = (n, c) => (n.dead ? 'x' : String(c.fret)) + '';
export const howPlayed = (n) => [n.tech.includes('hammer') && 'hammer-on', n.tech.includes('pull') && 'pull-off', n.tech.includes('slide') && 'slide', n.bend && (n.bend.goal === 0.5 ? 'slight bend' : n.bend.goal === 1 ? 'half-step bend' : n.bend.goal === 2 ? 'full bend' : `${n.bend.goal / 2}-step bend`), n.tech.includes('vibrato') && 'vibrato', n.tech.includes('mute') && 'palm mute', n.dead && 'dead note'].filter(Boolean);
export function nowIndex(notes, t) { let a = 0, b = notes.length - 1, r = -1; while (a <= b) { const m = (a + b) >> 1; if (notes[m].t <= t + 0.012) { r = m; a = m + 1; } else b = m - 1; } return r; }
export const sounding = (notes, i, t) => i >= 0 && t < Math.max(notes[i].end + 0.12, notes[i].t + 0.18);

/** neck: Neck or null. L: {riff, frames}. */
export function overlay(g, W, H, L, t, video, neck, show = {}) {
  const N = L.riff.notes, i = nowIndex(N, t), n = i >= 0 ? N[i] : null, on = sounding(N, i, t), u = Math.min(W / 100, H / 56); // one unit: a hundredth of the width
  g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.lineJoin = g.lineCap = 'round'; g.textBaseline = 'middle';
  const stripH = 15.5 * u, stripY = H - stripH; strip(g, W, stripY, stripH, L, t, i, on, u); if (show.pitch !== false) pitch(g, W, stripY - 9 * u, 8 * u, L, t, u);
  if (show.label !== false && n && on) label(g, W, H, L, t, n, neck, u, stripY); if (show.loupe !== false) loupe(g, L, t, i, on, video, neck, u, W, H); g.restore();
}
function halo(g, s, x, y, size, weight, color, align = 'left', wide = 100) { g.font = `${weight} ${size}px ${FONT}`; try { g.fontStretch = wide < 90 ? 'condensed' : wide > 110 ? 'expanded' : 'normal'; } catch { /* older browsers */ } g.textAlign = align; g.lineWidth = size * 0.16; g.strokeStyle = 'rgba(0,0,0,.72)'; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y); }

/** The scrolling tab: used on the video and, in larger form, under it. */
export function strip(g, W, y, h, L, t, i, on, u, bare = false) {
  const { notes: N, zero, bpm, per } = L.riff, beat = 60 / bpm, pps = 15.5 * u * Math.max(1, bpm / 110), x0 = W * 0.36, X = (s) => x0 + (s - t) * pps, top = y + h * 0.24, gap = (h * 0.62) / 5, S = (s) => top + (s - 1) * gap;
  if (!bare) { const f = g.createLinearGradient(0, y - h * 0.35, 0, y + h * 0.2); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,.78)'); g.fillStyle = f; g.fillRect(0, y - h * 0.35, W, h * 0.56); g.fillStyle = 'rgba(0,0,0,.78)'; g.fillRect(0, y + h * 0.2, W, h * 0.81); }
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, 0.12 * u); g.beginPath(); for (let s = 1; s <= 6; s++) { g.moveTo(0, S(s)); g.lineTo(W, S(s)); } g.stroke();
  const b0 = Math.floor((t - x0 / pps - zero) / beat / per), b1 = Math.min(Math.ceil((t + (W - x0) / pps - zero) / beat / per), place(N.at(-1), per).bar + 1), names = b1 - (b1 > place(N.at(-1), per).bar ? 1 : 0); g.beginPath(); for (let b = Math.max(0, b0); b <= b1; b++) { const x = X(zero + b * per * beat) - 1.3 * u; g.moveTo(x, S(1)); g.lineTo(x, S(6)); } g.stroke(); for (let b = Math.max(0, b0); b <= names; b++) halo(g, String(b + 1), X(zero + b * per * beat) - 0.8 * u, top - gap * 1.05, 1.9 * u, 500, 'rgba(255,255,255,.75)');
  g.strokeStyle = YELLOW; g.lineWidth = 0.16 * u; g.beginPath(); g.moveTo(x0, S(1) - gap * 0.5); g.lineTo(x0, S(6) + gap * 0.5); g.stroke();
  const size = Math.min(gap * 1.12, 2.9 * u); for (let k = Math.max(0, i - 40); k < N.length; k++) { const n = N[k], x = X(n.t); if (x > W + 4 * u) break; if (x < -4 * u && X(n.end) < 0) continue; const now = k === i && on, prev = N[k - 1];
    for (const c of n.at) { const yy = S(c.string), s = mark(n, c); g.font = `650 ${size}px ${FONT}`; g.textAlign = 'center'; const w = g.measureText(s).width + size * 0.34;
      if (prev && ['hammer', 'pull', 'slide'].some((q) => n.tech.includes(q))) { const a = X(prev.t) + w / 2, b = x - w / 2; g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 0.15 * u; g.beginPath(); if (n.tech.includes('slide')) { const up = (n.at[0]?.fret ?? 0) > (prev.at[0]?.fret ?? 0) ? 1 : -1; g.moveTo(b - size * 0.6, yy + up * gap * 0.28); g.lineTo(b, yy - up * gap * 0.28); } else { g.moveTo(a, yy - gap * 0.5); g.quadraticCurveTo((a + b) / 2, yy - gap * 1.05, b, yy - gap * 0.5); } g.stroke(); }
      g.fillStyle = now ? YELLOW : 'rgba(0,0,0,.92)'; g.beginPath(); g.roundRect ? g.roundRect(x - w / 2, yy - gap * 0.5, w, gap, gap * 0.28) : g.rect(x - w / 2, yy - gap * 0.5, w, gap); g.fill(); g.fillStyle = now ? '#000' : x < x0 - u ? 'rgba(255,255,255,.6)' : '#fff'; g.fillText(s, x, yy + size * 0.04);
      if (n.bend) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 0.15 * u; g.beginPath(); const bx = x + w / 2 + 0.2 * u; g.moveTo(bx, yy); g.quadraticCurveTo(bx + 1.5 * u, yy, bx + 1.5 * u, yy - gap * 1.1); g.stroke(); halo(g, n.bend.goal === 0.5 ? '¼' : n.bend.goal === 1 ? '½' : n.bend.goal === 2 ? 'full' : `${n.bend.goal / 2}`, bx + 1.5 * u, yy - gap * 1.65, size * 0.62, 600, '#fff', 'center'); }
      if (n.tech.includes('vibrato')) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 0.15 * u; g.beginPath(); for (let q = 0; q <= 24; q++) { const vx = x + w / 2 + 0.4 * u + q * 0.16 * u, vy = yy - gap * 0.55 + Math.sin(q * 1.3) * gap * 0.14; q ? g.lineTo(vx, vy) : g.moveTo(vx, vy); } g.stroke(); } }
    if (n.tech.includes('mute')) halo(g, 'PM', x, S(6) + gap * 0.95, size * 0.58, 600, 'rgba(255,255,255,.8)', 'center'); }
}
/** The pitch of what is sounding, moving right to left, the newest point in yellow. */
function pitch(g, W, y, h, L, t, u) {
  const N = L.riff.notes, span = 2.6, xr = W * 0.62, xl = W * 0.36 - 0, w = xr - xl; let lo = Infinity, hi = -Infinity; for (const n of N) { const m = n.at[0]?.midi; if (m === undefined) continue; lo = Math.min(lo, m); hi = Math.max(hi, m + (n.bend?.goal ?? 0)); } if (!isFinite(lo)) return; if (hi - lo < 5) { hi += 3; lo -= 2; } const Y = (m) => y + h - ((m - lo + 1) / (hi - lo + 2)) * h;
  let end = null; const pts = []; for (const n of N) { if (n.t > t || n.end < t - span) continue; const m = n.at.length > 1 ? Math.min(...n.at.map((c) => c.midi)) : n.at[0]?.midi; if (m === undefined) continue; const run = []; for (const [s, v] of n.line) { if (s > t || s < t - span || v === null) { if (run.length > 1) pts.push([...run]); run.length = 0; continue; } run.push([xr - ((t - s) / span) * w, Y(m + v)]); if (t - s < 0.05) end = [xr, Y(m + v), m, v, n]; } if (run.length > 1) pts.push(run); }
  if (!pts.length) return; for (const pass of [0, 1]) { g.strokeStyle = pass ? '#fff' : 'rgba(0,0,0,.55)'; g.lineWidth = (pass ? 0.24 : 0.7) * u; for (const r of pts) { g.globalAlpha = pass ? clamp((r.at(-1)[0] - xl) / (w * 0.25), 0.15, 1) : 0.6; g.beginPath(); r.forEach(([a, b], k) => (k ? g.lineTo(a, b) : g.moveTo(a, b))); g.stroke(); } } g.globalAlpha = 1;
  if (end) { const [a, b, m, , n] = end; if (n.bend) { g.setLineDash([0.6 * u, 0.6 * u]); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 0.12 * u; g.beginPath(); g.moveTo(a - w * 0.4, Y(m + n.bend.goal)); g.lineTo(a + 2 * u, Y(m + n.bend.goal)); g.stroke(); g.setLineDash([]); } g.fillStyle = YELLOW; g.beginPath(); g.arc(a, b, 0.62 * u, 0, 7); g.fill(); }
}
const spotOf = (n) => { const c = n.at.find((q) => q.fret) ?? n.at[0]; return c ? { s: c.string, f: c.fret } : null; };
/** Note name and fret beside the hand. */
function label(g, W, H, L, t, n, neck, u, floor) {
  const names = called(n), frets = n.dead ? 'muted' : n.at.every((c) => !c.fret) ? 'open' : `fret ${[...new Set(n.at.map((c) => c.fret))].join(', ')}`, how = howPlayed(n)[0]; let x, y, from = null;
  if (neck) { const p = spotOf(n); if (!p) return; const h = neck.at(t), a = neck.spot(p.s, p.f ? p.f - 0.45 : 0.2, t, h), e = neck.spot(6, p.f ? p.f - 0.45 : 0.6, t, h), b = neck.spot(1, p.f ? p.f - 0.45 : 0.6, t, h); const d = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1, nx = (e[0] - b[0]) / d, ny = (e[1] - b[1]) / d, r = Math.max(7.5 * u, d * 0.6); from = a; x = e[0] + nx * r; y = e[1] + ny * r; } else { x = W * 0.5; y = H * 0.32; }
  const big = 5.4 * u, small = 2.7 * u; g.font = `750 ${big}px ${FONT}`; const w1 = g.measureText(names).width; g.font = `550 ${small}px ${FONT}`; const line2 = how ? `${frets}, ${how}` : frets, w = Math.max(w1, g.measureText(line2).width); x = clamp(x - w / 2, 2 * u, W - w - 2 * u); y = clamp(y, 5 * u, floor - 14 * u); if (x < 25 * u && y < 26 * u) x = 25 * u; // clear of the round close-up
  if (from) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 0.16 * u; g.beginPath(); g.moveTo(...from); g.lineTo(clamp(from[0], x, x + w), y + small * 1.5); g.stroke(); g.strokeStyle = YELLOW; g.lineWidth = 0.35 * u; for (const c of n.at) { g.beginPath(); g.arc(...neck.spot(c.string, c.fret ? c.fret - 0.45 : 0, t), 0.95 * u, 0, 7); g.stroke(); } }
  halo(g, names, x, y - big * 0.32, big, 750, YELLOW); halo(g, line2, x, y + small * 0.75, small, 550, '#fff');
}
/** Round close-up of the neck with the string and fret lit up. */
function loupe(g, L, t, i, on, video, neck, u, W) {
  const N = L.riff.notes, R = 10.2 * u, cx = 3 * u + R, cy = 3 * u + R, cur = i >= 0 ? N[i] : N[0]; if (!cur) return; const mid = (n) => { const p = spotOf(n); return p ? clamp((p.f || lastFret(N, N.indexOf(n))) - 0.5, 1.6, 18) : 3; };
  const prev = i > 0 ? N[i - 1] : cur, k = ease(clamp((t - cur.t) / 0.16, 0, 1)), f = lerp(mid(prev), mid(cur), k), c = (cur.at.find((q) => q.fret) ?? cur.at[0])?.string ?? 3;
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.fillStyle = '#000'; g.fillRect(cx - R, cy - R, 2 * R, 2 * R); let S;
  if (neck) { const h = neck.at(t), a = neck.spot(3.5, f, t, h), b = neck.spot(3.5, f + 0.8, t, h), e6 = neck.spot(6, f, t, h), e1 = neck.spot(1, f, t, h), across = Math.hypot(e6[0] - e1[0], e6[1] - e1[1]), z = (R * 1.12) / across; let ang = Math.atan2(b[1] - a[1], b[0] - a[0]); if (Math.abs(ang) > Math.PI / 2) ang -= Math.sign(ang) * Math.PI; // keep it the right way up
    const co = Math.cos(-ang), si = Math.sin(-ang); S = (s, q) => { const [x, y] = neck.spot(s, q, t, h), dx = x - a[0], dy = y - a[1]; return [cx + z * (co * dx - si * dy), cy + z * (si * dx + co * dy)]; };
    if (video) { g.save(); g.translate(cx, cy); g.rotate(-ang); g.scale(z, z); g.translate(-a[0], -a[1]); try { g.drawImage(video, 0, 0, W, W * (video.videoHeight / video.videoWidth || 0.5625)); } catch { /* no picture yet */ } g.restore(); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(cx - R, cy - R, 2 * R, 2 * R); }
  } else { const x0 = fretAt(f), z = (R * 1.05) / (fretAt(f + 2.4) - x0); S = (s, q) => [cx + (fretAt(q) - x0) * z, cy + (s - 3.5) * R * 0.23]; }
  g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 0.14 * u; const lo = Math.max(0, Math.floor(f) - 5), hi = Math.min(22, Math.ceil(f) + 6); g.beginPath(); for (let s = 1; s <= 6; s++) { g.moveTo(...S(s, lo)); g.lineTo(...S(s, hi)); } g.stroke(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.beginPath(); for (let q = lo; q <= hi; q++) { g.moveTo(...S(0.7, q)); g.lineTo(...S(6.3, q)); } g.stroke();
  if (on && i >= 0) for (const q of cur.at) { g.strokeStyle = YELLOW; g.lineWidth = 0.42 * u; g.beginPath(); g.moveTo(...S(q.string, q.fret)); g.lineTo(...S(q.string, hi)); g.stroke(); if (q.fret) { const p = [S(q.string + 0.44, q.fret - 0.9), S(q.string - 0.44, q.fret - 0.9), S(q.string - 0.44, q.fret - 0.08), S(q.string + 0.44, q.fret - 0.08)]; g.fillStyle = YELLOW; g.globalAlpha = 0.9; g.beginPath(); p.forEach((v, j) => (j ? g.lineTo(...v) : g.moveTo(...v))); g.closePath(); g.fill(); g.globalAlpha = 1; const m = S(q.string, q.fret - 0.48); g.font = `800 ${2.3 * u}px ${FONT}`; g.textAlign = 'center'; g.fillStyle = '#000'; g.fillText(String(q.fret), m[0], m[1]); } }
  g.restore(); g.strokeStyle = '#fff'; g.lineWidth = 0.22 * u; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke(); void c;
}
function lastFret(N, i) { for (let k = i; k >= 0; k--) { const f = N[k].at.find((c) => c.fret); if (f) return f.fret; } for (let k = i; k < N.length; k++) { const f = N[k].at.find((c) => c.fret); if (f) return f.fret; } return 3; }
export { place };
