// Petites maths partagées. Aucune dépendance, déterministe (pas de Math.random).
export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const bell = (u) => (u <= 0 || u >= 1 ? 0 : 0.5 - 0.5 * Math.cos(TAU * u)); // 0→1→0 sur u∈[0,1]
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrapPi = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

// Hachage entier → [0,1), identique sur tous les navigateurs (utile en ligne).
export function hash(i, j = 0, k = 0) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 2147483647 - 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519 | 0); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
export function rng(seed = 1) { let i = 0; return () => hash(seed, ++i, 77); }
export const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];

const fade = (t) => t * t * (3 - 2 * t);
export function noise1(x, seed = 0) { const i = Math.floor(x), f = fade(x - i); return lerp(hash(i, seed), hash(i + 1, seed), f) * 2 - 1; }
export function noise2(x, y, seed = 0) {
  const i = Math.floor(x), j = Math.floor(y), u = fade(x - i), v = fade(y - j);
  return lerp(lerp(hash(i, j, seed), hash(i + 1, j, seed), u), lerp(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), u), v) * 2 - 1;
}
export function fbm(x, y, oct = 3, seed = 0) { let a = 0.5, s = 0; for (let o = 0; o < oct; o++) { s += a * noise2(x, y, seed + o); x = x * 2.03 + 11.7; y = y * 2.03 - 5.3; a *= 0.5; } return s; }
export function ridged(x, y, oct = 4, seed = 0) { let a = 0.5, s = 0; for (let o = 0; o < oct; o++) { const n = 1 - Math.abs(noise2(x, y, seed + o)); s += a * n * n; x = x * 2.07 + 3.1; y = y * 2.07 + 7.9; a *= 0.5; } return s; }
