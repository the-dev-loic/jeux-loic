// Hasard à graine : tout ce qui change une partie passe par ici, pour qu'une nuit soit rejouable à l'identique.
export const empreinte = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

/** Nombre entre 0 et 1 ; o.alea avance d'un cran. */
export function hasard(o) {
  let t = (o.alea = (o.alea + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const entier = (o, a, b) => a + Math.floor(hasard(o) * (b - a + 1));
export const parmi = (o, l) => l[Math.floor(hasard(o) * l.length)];
export function melange(o, l) { const r = [...l]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(hasard(o) * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; }
/** Tire un élément selon son poids. */
export function pese(o, l, poids) { let s = 0; for (const x of l) s += poids(x); let r = hasard(o) * s; for (const x of l) { r -= poids(x); if (r < 0) return x; } return l.at(-1); }
