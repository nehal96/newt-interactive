/* Projection, easing, seeded noise and the procedural ground textures shared by both maps. */
const S = 24, C45 = 0.70711, C30 = 0.35355, UP = 0.86603;
const ISO = (x, z, h = 0) => [(x - z) * C45 * S, (x + z) * C30 * S - h * UP * S];
const UNISO = (sx, sy) => { const a = sx / (C45 * S), b = sy / (C30 * S); return [(a + b) / 2, (b - a) / 2]; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = t => t < .5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2;
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const mr = Math.random;
const RM = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const dirOf = (vx, vz) => { const a = Math.atan2(vx, vz) * 180 / Math.PI; return ((Math.round((a - 45) / 45) % 8) + 8) % 8; };
const SUNV = (() => { const v = [-5, 14, 1.2], l = Math.hypot(...v); return v.map(x => x / l); })();
const setSeed = (v) => { seed = v; };
function cr(p, n = 16) { const o = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(i - 1, 0)], b = p[i], c = p[i + 1], d = p[Math.min(i + 2, p.length - 1)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(j => .5 * (2 * b[j] + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3))); } } o.push(p[p.length - 1]); return o; }
function segDist(pts, x, z) { let m = 1e9; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1; const t = clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1); const ex = ax + dx * t - x, ez = az + dz * t - z; const d = ex * ex + ez * ez; if (d < m) m = d; } return Math.sqrt(m); }
function vnoise(sd, P) { const hash = (i, j) => { if (P) { i = ((i % P) + P) % P; j = ((j % P) + P) % P; } let h = (i * 374761393 + j * 668265263 + sd * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }; return (x, y) => { const i = Math.floor(x), j = Math.floor(y); let fx = x - i, fy = y - j; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; }; }
function fbm(n, x, y, o) { let s = 0, a = .5, f = 1, t = 0; for (let k = 0; k < o; k++) { s += a * n(x * f, y * f); t += a; a *= .5; f *= 2; } return s / t; }
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function texture(sd, c0, c1, o = {}) {
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d');
  const id = g.createImageData(N, N), d = id.data, n1 = vnoise(sd, 8), n2 = vnoise(sd + 9, 32), A = hex(c0), B = hex(c1); seed = sd * 31 + 7;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const t = fbm(n1, x / N * 8, y / N * 8, 3), u = fbm(n2, x / N * 32, y / N * 32, 2); const k = clamp((t - .3) * 2.2, 0, 1), cl = o.clump ? (u < .38 ? 1 - o.clump : 1) : 1, j = 1 + (rnd() - .5) * (o.grain ?? .12), i = (y * N + x) * 4; for (let c = 0; c < 3; c++) d[i + c] = clamp((A[c] + (B[c] - A[c]) * k) * cl * j * (1 + (u - .5) * .12), 0, 255); d[i + 3] = 255; }
  g.putImageData(id, 0, 0);
  if (o.blades) for (let i = 0; i < o.blades; i++) { const x = rnd() * N, y = rnd() * N; g.strokeStyle = rnd() < .5 ? 'rgba(40,62,18,.55)' : 'rgba(170,190,90,.45)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 3, y - 2 - rnd() * 3); g.stroke(); }
  if (o.pebbles) for (let i = 0; i < o.pebbles; i++) { g.fillStyle = rnd() < .5 ? 'rgba(70,50,28,.5)' : 'rgba(230,210,170,.5)'; g.beginPath(); g.arc(rnd() * N, rnd() * N, .6 + rnd() * 1.4, 0, 7); g.fill(); }
  if (o.litter) for (let i = 0; i < o.litter; i++) { g.fillStyle = `rgba(${90 + rnd() * 40 | 0},${70 + rnd() * 20 | 0},30,.5)`; g.fillRect(rnd() * N, rnd() * N, 2, 1.5); }
  if (o.ripple) { g.strokeStyle = 'rgba(255,245,215,.18)'; g.lineWidth = 1.2; for (let y = 6; y < N; y += 11) { g.beginPath(); for (let x = 0; x <= N; x += 8) g.lineTo(x, y + Math.sin(x / 19 + y) * 2.5); g.stroke(); } }
  return cv;
}

export { S, C45, C30, UP, ISO, UNISO, clamp, lerp, sstep, ease, rnd, setSeed, mr, RM, dirOf, SUNV, cr, segDist, vnoise, fbm, hex, texture };
