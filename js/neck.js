// Where the strings and frets are in the picture, and how they move from frame to frame. Plain maths.
export const fretAt = (f) => 1 - 2 ** (-f / 12); // distance from the nut, as a share of the string length
const solve = (A, b) => { const n = b.length; A = A.map((r, i) => [...r, b[i]]); for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; if (Math.abs(A[c][c]) < 1e-12) return null; for (let r = 0; r < n; r++) if (r !== c) { const k = A[r][c] / A[c][c]; for (let j = c; j <= n; j++) A[r][j] -= k * A[c][j]; } } return A.map((r, i) => r[n] / r[i]); };
export function homography(from, to) { const A = [], b = []; from.forEach(([x, y], i) => { const [u, v] = to[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); }); const h = solve(A, b); return h && [...h, 1]; }
export const apply = (h, x, y) => { const w = h[6] * x + h[7] * y + h[8]; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
const mul = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]); return o; };
const inv = (m) => { const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C; return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v / D); };

/** corners: the outer strings at the nut and at a marked fret, in picture pixels: [nut thick, nut thin, fret thin, fret thick]. */
export class Neck {
  constructor(corners, fret = 12) { this.corners = corners; this.fret = fret; const u = fretAt(fret); this.base = homography([[0, 0], [0, 1], [u, 1], [u, 0]], corners); this.moves = []; }
  /** The board-to-picture map at time t (between two measured frames: the nearer one, blended). */
  at(t) { const m = this.moves; if (!m.length) return this.base; let i = 0, j = m.length - 1; while (j - i > 1) { const k = (i + j) >> 1; if (m[k].t <= t) i = k; else j = k; } const a = m[i], b = m[j]; if (t <= a.t) return this.with(a.m); if (t >= b.t) return this.with(b.m); const w = (t - a.t) / (b.t - a.t); return this.with(a.m.map((v, k) => v * (1 - w) + b.m[k] * w)); }
  with(m) { return m ? mul([m[0], m[1], m[2], m[3], m[4], m[5], 0, 0, 1], this.base) : this.base; }
  spot(string, fret, t, h = this.at(t)) { return apply(h, fretAt(fret), (6 - string) / 5); }
  read(x, y, t, h = this.at(t)) { const [u, v] = apply(inv(h), x, y); return { fret: u < 0.995 ? -12 * Math.log2(1 - u) : 40, string: 6 - v * 5 }; }
}

const third = (g, w, h) => { const W = Math.floor(w / 3), H = Math.floor(h / 3), o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) s += g[(y * 3 + j) * w + x * 3 + i]; o[y * W + x] = s / 9; } return { g: o, w: W, h: H }; };
/** Follows the guitar through the clip by matching small patches of the first frame, coarse picture first, then fine. All in small-picture pixels. */
export class Follower {
  constructor(gray, w, h, quad, avoid = [], coarse = true) { // quad: neck corners; avoid: circles [x, y, r] where a hand is
    this.w = w; this.h = h; this.ref = gray; this.m = [1, 0, 0, 0, 1, 0]; const R = (this.R = coarse ? 6 : 4), pts = [];
    const [a, b, c, d] = quad, side = Math.hypot((a[0] + b[0] - c[0] - d[0]) / 2, (a[1] + b[1] - c[1] - d[1]) / 2), wide = Math.hypot(a[0] - b[0], a[1] - b[1]), step = Math.max(coarse ? 6 : 3, wide * 0.28);
    const ax = [(c[0] + d[0] - a[0] - b[0]) / 2 / side, (c[1] + d[1] - a[1] - b[1]) / 2 / side], o = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ny = [-ax[1], ax[0]];
    for (let s = -side * 0.22; s < side * 1.5; s += step) for (let q = -wide * 0.95; q <= wide * 0.95; q += step * 0.7) { let best = null; for (let i = -2; i <= 2; i += 2) for (let j = -2; j <= 2; j += 2) { const x = Math.round(o[0] + ax[0] * s + ny[0] * q + i), y = Math.round(o[1] + ax[1] * s + ny[1] * q + j); if (x < R + 5 || y < R + 5 || x >= w - R - 5 || y >= h - R - 5) continue; const k = this.corner(x, y); if (!best || k > best.k) best = { x, y, k }; } if (best && !avoid.some(([ax, ay, ar]) => Math.hypot(best.x - ax, best.y - ay) < ar)) pts.push(best); }
    pts.sort((p, q) => q.k - p.k); this.pts = []; for (const p of pts) { if (this.pts.length >= (coarse ? 90 : 50) || p.k < 25) break; if (this.pts.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > (coarse ? 5 : 3))) this.pts.push(p); }
    this.turn(); if (coarse) { const t = third(gray, w, h); this.far = new Follower(t.g, t.w, t.h, quad.map((p) => [p[0] / 3, p[1] / 3]), avoid.map((p) => p.map((v) => v / 3)), false); }
  }
  corner(x, y) { let a = 0, b = 0, c = 0; const g = this.ref, w = this.w; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const p = (y + j) * w + x + i, dx = g[p + 1] - g[p - 1], dy = g[p + w] - g[p - w]; a += dx * dx; b += dy * dy; c += dx * dy; } return ((a + b) / 2 - Math.sqrt(((a - b) / 2) ** 2 + c * c)) / 81; }
  /** Cuts the patches again, turned and sized the way the guitar is held now. */
  turn() { const [a, b, , c, d] = this.m; if (this.cut && Math.abs(this.cut[0] - a) + Math.abs(this.cut[1] - b) + Math.abs(this.cut[2] - c) + Math.abs(this.cut[3] - d) < 0.08) return; this.cut = [a, b, c, d]; const D = a * d - b * c, ia = d / D, ib = -b / D, ic = -c / D, id = a / D, R = this.R, g = this.ref, w = this.w, h = this.h;
    for (const p of this.pts) { const o = new Float32Array((2 * R + 1) ** 2); let k = 0, s = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const x = Math.min(w - 2, Math.max(0, p.x + ia * i + ib * j)), y = Math.min(h - 2, Math.max(0, p.y + ic * i + id * j)), x0 = x | 0, y0 = y | 0, u = x - x0, v = y - y0, q = y0 * w + x0; s += o[k++] = (g[q] * (1 - u) + g[q + 1] * u) * (1 - v) + (g[q + w] * (1 - u) + g[q + w + 1] * u) * v; } s /= o.length; let e = 0; for (k = 0; k < o.length; k++) { o[k] -= s; e += o[k] * o[k]; } e = Math.sqrt(e) || 1; for (k = 0; k < o.length; k++) o[k] /= e; p.tpl = o; } }
  match(g, tpl, x, y) { const R = this.R, w = this.w; if (x < R || y < R || x >= w - R || y >= this.h - R) return -1; let s = 0, e = 0, d = 0, k = 0; for (let j = -R; j <= R; j++) { let p = (y + j) * w + x - R; for (let i = -R; i <= R; i++, p++, k++) { const v = g[p]; s += v; e += v * v; d += v * tpl[k]; } } const v = e - (s * s) / k; return v > 1 ? d / Math.sqrt(v) : -1; }
  /** Gives the new move (small affine: a b c / d e f) and how many patches agree. */
  next(gray, reach = 9) {
    let from = this.m; if (this.far) { const t = third(gray, this.w, this.h), f = this.far; f.m = [from[0], from[1], from[2] / 3, from[3], from[4], from[5] / 3]; const r = f.next(t.g, reach > 9 ? 22 : 11); if (r.ok) { from = [r.m[0], r.m[1], r.m[2] * 3, r.m[3], r.m[4], r.m[5] * 3]; reach = 5; } }
    const keep = this.m; this.m = from; this.turn(); const hits = [];
    for (const p of this.pts) { const m = from, px = Math.round(m[0] * p.x + m[1] * p.y + m[2]), py = Math.round(m[3] * p.x + m[4] * p.y + m[5]); let b = 0.7, bx = null, by = 0; for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) { if ((i + j) & 1) continue; const c = this.match(gray, p.tpl, px + i, py + j) - (Math.abs(i) + Math.abs(j)) * 0.003; if (c > b) { b = c; bx = px + i; by = py + j; } } if (bx === null) continue; b = this.match(gray, p.tpl, bx, by);
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = this.match(gray, p.tpl, bx + i, by + j); if (c > b) { b = c; bx += i; by += j; } } const c0 = b, f = (u, v) => { const d = u - 2 * c0 + v; return Math.abs(d) > 1e-6 ? Math.max(-0.6, Math.min(0.6, (0.5 * (u - v)) / d)) : 0; };
      hits.push([p.x, p.y, bx + f(this.match(gray, p.tpl, bx - 1, by), this.match(gray, p.tpl, bx + 1, by)), by + f(this.match(gray, p.tpl, bx, by - 1), this.match(gray, p.tpl, bx, by + 1)), b]); }
    const no = (n = 0) => { this.m = keep; return { m: keep, n, ok: false }; }; const n = hits.length; if (n < 8) return no();
    const far = this.far ? 400 : 60, slack = this.far ? 2.2 : 1.3; let best = null, seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let r = 0; r < 240; r++) { const a = hits[(rnd() * n) | 0], b = hits[(rnd() * n) | 0], dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy; if (q < far) continue; const ux = b[2] - a[2], uy = b[3] - a[3], c = (dx * ux + dy * uy) / q, s = (dx * uy - dy * ux) / q; if (Math.abs(Math.hypot(c, s) - 1) > 0.35) continue; const m = [c, -s, a[2] - c * a[0] + s * a[1], s, c, a[3] - s * a[0] - c * a[1]]; const inl = hits.filter((h) => Math.hypot(m[0] * h[0] + m[1] * h[1] + m[2] - h[2], m[3] * h[0] + m[4] * h[1] + m[5] - h[3]) < slack); if (!best || inl.length > best.length) best = inl; }
    if (!best || best.length < 8 || best.length < n * 0.3) return no(best?.length);
    const fit = (l) => { const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], X = [0, 0, 0], Y = [0, 0, 0]; for (const [x, y, u, v] of l) { const p = [x, y, 1]; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i][j] += p[i] * p[j]; X[i] += p[i] * u; Y[i] += p[i] * v; } } const a = solve(A, X), b = solve(A, Y); return a && b ? [...a, ...b] : null; };
    const sim = (l) => { let mx = 0, my = 0, ux = 0, uy = 0; for (const h of l) { mx += h[0]; my += h[1]; ux += h[2]; uy += h[3]; } const k = l.length; mx /= k; my /= k; ux /= k; uy /= k; let q = 0, c = 0, s = 0; for (const h of l) { const x = h[0] - mx, y = h[1] - my, u = h[2] - ux, v = h[3] - uy; q += x * x + y * y; c += x * u + y * v; s += x * v - y * u; } c /= q; s /= q; return [c, -s, ux - c * mx + s * my, s, c, uy - s * mx - c * my]; };
    let m = sim(best); if (best.length >= 28) { const f = fit(best); if (f && Math.abs(m[0] - f[0]) + Math.abs(m[4] - f[4]) + Math.abs(m[1] - f[1]) + Math.abs(m[3] - f[3]) < 0.2) m = f; }
    this.m = m; return { m, n: best.length, ok: true };
  }
}
