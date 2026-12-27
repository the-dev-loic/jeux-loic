// Boîte à outils de synthèse : calcul pur (ni DOM, ni Web Audio), utilisable dans un worker comme dans node.
// Tout le jeu est « joué » à partir de sons calculés ici une fois, puis lus par de simples lecteurs : riche en timbre, léger en nœuds.
export const TAU = Math.PI * 2, SR = 32000, SRB = 22050;    // fréquences des sons de la banque : attaques brillantes, et sons tenus (plus légers)
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const hz = (m) => 440 * 2 ** ((m - 69) / 12);
export const cents = (c) => 2 ** (c / 1200);

/** Hasard reproductible (mulberry32). */
export function alea(graine = 1) {
  let a = (graine * 2654435761) >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.entre = (x, y) => x + (y - x) * r(); r.dans = (l) => l[Math.floor(r() * l.length)]; r.signe = () => (r() < 0.5 ? -1 : 1); r.gauss = () => r() + r() + r() + r() - 2;
  return r;
}
export const graineDe = (s) => { let h = 7; for (const c of String(s)) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return h >>> 0; };

/* ---------- Fourier ---------- */
const TW = new Map();
export function fft(re, im, inverse = false) { // sur place, n = puissance de 2, sans normalisation
  const n = re.length; let tw = TW.get(n);
  if (!tw) { const c = new Float64Array(n / 2), s = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(TAU * i / n); s[i] = Math.sin(TAU * i / n); } TW.set(n, tw = [c, s]); }
  const [C, S] = tw, sg = inverse ? 1 : -1;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, st = n / len;
    for (let i = 0; i < n; i += len) for (let k = i, t = 0; k < i + h; k++, t += st) { const wr = C[t], wi = sg * S[t], q = k + h, xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr; re[q] = re[k] - xr; im[q] = im[k] - xi; re[k] += xr; im[k] += xi; }
  }
}
/** Signal réel périodique (donc bouclable sans couture) à partir d'un module de spectre. m(f, k) → amplitude. */
export function spectre(N, sr, m, r, rayleigh = true) {
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let k = 1; k < N / 2; k++) { const a = typeof m === 'function' ? m(k * sr / N, k) : m[k]; if (!a) continue; const g = a * (rayleigh ? Math.sqrt(-Math.log(1 - r() * 0.9999)) : 1), p = r() * TAU; re[k] = re[N - k] = g * Math.cos(p); im[k] = g * Math.sin(p); im[N - k] = -im[k]; }
  fft(re, im, true); return Float32Array.from(re);
}
/** PADsynth : chaque partiel est étalé en une bosse de spectre, phases au hasard → nappe vivante et sans couture. partiels : [[rapport, amplitude], …] */
export function nappe(N, sr, f0, partiels, largeur, r, { etale = 1, air = null } = {}) {
  const m = new Float64Array(N / 2), pas = sr / N;
  for (const [q, a] of partiels) { const f = f0 * q; if (f > sr * 0.46 || !a) continue; const bw = Math.max((cents(largeur) - 1) * f0 * q ** etale, pas * 0.8), k0 = Math.max(1, Math.floor((f - 3 * bw) / pas)), k1 = Math.min(N / 2 - 1, Math.ceil((f + 3 * bw) / pas)), g = a / Math.sqrt(bw / pas); for (let k = k0; k <= k1; k++) { const x = (k * pas - f) / bw; m[k] += g * Math.exp(-x * x); } }
  if (air) for (let k = 1; k < N / 2; k++) m[k] += air(k * pas) * Math.sqrt(pas);
  return spectre(N, sr, m, r, false);
}

/* ---------- filtres ---------- */
/** Filtre à variable d'état (stable même balayé), sur place. type : bas | haut | bande ; f nombre ou fonction du temps ; tour = régime établi d'une boucle. */
export function filtre(x, sr, type, f, q = 0.7, tour = false) {
  let a = 0, b = 0, g, a1, a2, a3; const k = 1 / q, F = typeof f === 'function' ? f : null, regle = (h) => { g = Math.tan(Math.PI * clamp(h, 10, sr * 0.45) / sr); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }; if (!F) regle(f);
  for (let p = tour ? 0 : 1; p < 2; p++) for (let i = 0; i < x.length; i++) {
    if (F && !(i & 31)) regle(F(i / sr)); const v0 = x[i], v3 = v0 - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b;
    if (p) x[i] = type === 'bas' ? v2 : type === 'haut' ? v0 - k * v1 - v2 : k * v1;
  }
  return x;
}
/** Pondération K (UIT-R BS.1770) : ce que l'oreille retient du niveau. */
export function ponderationK(x, sr) {
  const y = Float64Array.from(x), bq = (b0, b1, b2, a1, a2) => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < y.length; i++) { const v = y[i], o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; } };
  let K = Math.tan(Math.PI * 1681.974 / sr), Q = 0.70718, Vh = 10 ** (3.99984 / 20), Vb = Vh ** 0.49967, d = 1 + K / Q + K * K; bq((Vh + Vb * K / Q + K * K) / d, 2 * (K * K - Vh) / d, (Vh - Vb * K / Q + K * K) / d, 2 * (K * K - 1) / d, (1 - K / Q + K * K) / d);
  K = Math.tan(Math.PI * 38.1355 / sr); Q = 0.50033; d = 1 + K / Q + K * K; bq(1, -2, 1, 2 * (K * K - 1) / d, (1 - K / Q + K * K) / d); return y;
}
/** Règle un son au même niveau perçu que les autres : la fenêtre de 80 ms la plus forte vaut `cible` (efficace, pondérée K). */
export function norme(x, sr, cible = 0.16) {
  const y = ponderationK(x, sr), w = Math.round(sr * 0.08); let s = 0, m = 1e-12; for (let i = 0; i < y.length; i++) { s += y[i] * y[i]; if (i >= w) s -= y[i - w] * y[i - w]; if (s > m) m = s; }
  const g = cible / Math.sqrt(m / w); for (let i = 0; i < x.length; i++) x[i] *= g; return x;
}

/* ---------- sources ---------- */
export const vide = (d, sr = SR) => new Float32Array(Math.ceil(d * sr));
/** Modes amortis : [[Hz, amplitude, T60 s, phase?], …] ajoutés à partir de t0. Résonateurs récursifs, 2 multiplications par échantillon. */
export function modes(x, sr, t0, liste, k = 1) {
  const i0 = Math.max(0, Math.round(t0 * sr));
  for (const [f, a, t, ph = 0] of liste) { if (f >= sr * 0.46 || f <= 0 || !a) continue; const w = TAU * f / sr, r = 10 ** (-3 / (t * sr)), c = 2 * r * Math.cos(w), d = r * r, n = Math.min(x.length, i0 + Math.ceil(t * sr * 1.25)); let u = k * a * Math.sin(ph), v = k * a * Math.sin(ph - w) / r; for (let i = i0; i < n; i++) { x[i] += u; const y = c * u - d * v; v = u; u = y; } }
  return x;
}
/** Bouffée de bruit filtré : attaque a, déclin T60 d. f peut aller de f à f1. */
export function bruit(x, sr, t0, d, g, { a = 0.002, type = 'bande', f = 1000, f1 = f, q = 0.8, tenue = 0 }, r) {
  const n = Math.min(Math.ceil((a + tenue + d * 1.2) * sr), x.length - Math.round(t0 * sr)); if (n <= 0) return x; const y = new Float32Array(n), i0 = Math.round(t0 * sr), T = a + tenue + d; for (let i = 0; i < n; i++) y[i] = r() * 2 - 1;
  filtre(y, sr, type, f1 === f ? f : (t) => f * (f1 / f) ** Math.min(1, t / T), q); for (let i = 0; i < n; i++) { const t = i / sr; x[i0 + i] += g * y[i] * (t < a ? t / a : t < a + tenue ? 1 : 10 ** (-3 * (t - a - tenue) / d)); } return x;
}
/** Sinus glissant de f0 à f1 (constante de temps tau), pour peaux, bulles, sifflets. */
export function glisse(x, sr, t0, d, g, f0, f1, tau, { a = 0.003, h2 = 0, forme = 'exp' } = {}) {
  let p = 0; const i0 = Math.round(t0 * sr), n = Math.min(Math.ceil(d * 1.2 * sr), x.length - i0); for (let i = 0; i < n; i++) { const t = i / sr, f = forme === 'exp' ? f1 + (f0 - f1) * Math.exp(-t / tau) : f0 * (f1 / f0) ** Math.min(1, t / tau), e = (t < a ? t / a : 1) * 10 ** (-3 * Math.max(0, t - a) / d); p += TAU * f / sr; x[i0 + i] += g * e * (Math.sin(p) + h2 * Math.sin(2 * p)); } return x;
}
/** Fondu de fin, contre les clics. */
export function fin(x, sr, d = 0.02) { const n = Math.min(x.length, Math.round(d * sr)); for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n; return x; }
/** Écrêtage doux d'un son (chaleur, grain), à niveau conservé. */
export function sature(x, k) { let m = 1e-9; for (const v of x) m = Math.max(m, Math.abs(v)); const g = k / m, n = Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * g) / n * m; return x; }
/** Ajoute y dans la boucle x en repliant la fin au début. */
export function replie(x, y, i0) { const N = x.length; for (let i = 0, j = ((i0 % N) + N) % N; i < y.length; i++, j++) { if (j >= N) j -= N; x[j] += y[i]; } return x; }

const NS = 8192, SIN = new Float32Array(NS + 1); for (let i = 0; i <= NS; i++) SIN[i] = Math.sin(TAU * i / NS);
/**
 * Instrument soutenu (cuivre, flûte, anches) : partiels dont l'éclat suit la nuance, plusieurs exécutants à peine désaccordés, puis partie bouclable.
 * o { voix: [décalages en cents], timbre: (k, f) => amplitude, clair: [Hz piano, Hz forte], raide, att, chute, glisse (cents), vib: [Hz, cents, retard], trem, souffle, chiff }
 */
export function soutenu(midi, o, r) {
  const sr = SRB, B = 2, A = o.avant || 1, N = Math.round((A + B) * sr), x = new Float32Array(N), f0 = Math.round(hz(midi) * B) / B, { voix = [0], att = 0.05, chute = 0.8, raide = 4, vib = [5, 0, 0.3], trem = 0, clair = [900, 1800] } = o;
  const env = (t) => (t < att ? Math.sin(Math.PI / 2 * t / att) : chute + (1 - chute) * Math.exp(-(t - att) / 0.22));
  voix.forEach((c, j) => { // fréquences arrondies à un nombre entier de tours par boucle
    const fv = Math.max(1 / B, Math.round(f0 * cents(c) * B) / B), K = Math.min(24, Math.floor(sr * 0.44 / fv)), ph = new Float64Array(N); let p = r(); const dt = j * 0.011 + r() * 0.006, vf = Math.round(vib[0] * B + j) / B;
    for (let i = 0; i < N; i++) { const t = i / sr - dt, u = clamp((t - vib[2]) / 0.35, 0, 1), sc = o.glisse ? o.glisse * Math.exp(-Math.max(t, 0) / 0.035) : 0; p += fv * cents(vib[1] * u * Math.sin(TAU * vf * (i / sr)) + sc) / sr; ph[i] = p; }
    const der = (ph[N - 1] - ph[N - 1 - B * sr] - fv * B) / (B * sr); for (let i = 0; i < N; i++) ph[i] -= der * i; // boucle exacte
    for (let k = 1; k <= K; k++) { const f = fv * k, a0 = [1, 0.5, 0.32][j] * o.timbre(k, f) * (1 + 0.12 * (r() - 0.5)); if (a0 / (1 + (f / clair[1]) ** raide) < 6e-4) continue; const f1 = r(); let g0 = 0; for (let b = 0; b < N; b += 64) { const t = Math.max(0, (b + 64) / sr - dt), e = env(t) * (t > 0 ? 1 : 0), cut = clair[0] + (clair[1] - clair[0]) * e, tr = trem ? 1 + trem * clamp((t - 0.3) / 0.3, 0, 1) * Math.sin(TAU * vf * (b + 64) / sr + j) : 1, g1 = a0 * e * tr / (1 + (f / cut) ** raide), n = Math.min(64, N - b); for (let i = 0; i < n; i++) { const q = ph[b + i] * k + f1; x[b + i] += (g0 + (g1 - g0) * i / 64) * SIN[((q - Math.floor(q)) * NS) | 0]; } g0 = g1; } }
  });
  if (o.souffle) { const L = B * sr, y = new Float32Array(L); for (let i = 0; i < L; i++) y[i] = r() * 2 - 1; const z = Float32Array.from(y); filtre(y, sr, 'bande', f0 * (o.soufflePos || 1.5), 1.2, true); filtre(z, sr, 'haut', 3500, 0.7, true); for (let i = 0; i < N; i++) { const t = i / sr, e = env(t) * (1 + (o.chiff || 0) * Math.exp(-t / 0.03)); x[i] += o.souffle * e * (y[(i + L - Math.round(A * sr) % L) % L] + 0.12 * z[(i + L - Math.round(A * sr) % L) % L]); } }
  return { x, base: f0, boucle: [A, A + B] };
}

/* ---------- moteur ---------- */
/**
 * Boucle de moteur à combustion : trains de bouffées d'échappement (une par cylindre, jamais tout à fait égales), passés dans un pot, un silencieux et une caisse.
 * f = Hz d'allumage, charge 0 (lâché) ou 1 (plein gaz). La boucle contient un nombre entier de cycles : aucune couture.
 */
export function boucleMoteur({ cyl = 4, bas = 42, rauque = 0.4, f = 80, charge = 1, diesel = 0, graine = 1 }) {
  const sr = SRB, N = 32768, r = alea(graine * 97 + Math.round(f)), fixe = alea(graine + 5), n = clamp(Math.round(cyl), 1, 12), M = Math.max(2, Math.round(N / sr * f / n)), T = N / M, Ta = T / n, re = new Float64Array(N), im = new Float64Array(N);
  const banc = [1, 0.72, 1, 1, 0.72, 1, 0.72, 0.72], dec = Array.from({ length: n }, (_, i) => (n === 2 && i ? -0.25 * rauque : (fixe() - 0.5) * 0.1 * rauque)), force = Array.from({ length: n }, (_, i) => (n >= 6 ? banc[i % 8] : 1) * (1 + (fixe() - 0.5) * (0.16 + 0.4 * rauque)));
  const t1 = sr * (0.0005 + 0.0004 * (1 - rauque)), t2 = Math.max(sr * 0.0014, Ta * (charge ? 0.13 : 0.2)), tn = sr * 0.002 + Ta * 0.22, t4 = t2 * 2.4, L = Math.min(N, Math.ceil(t2 * 9 + tn * 3)), nb = (charge ? 0.1 : 0.16) + 0.55 * rauque, d1 = Math.exp(-1 / t1), d2 = Math.exp(-1 / t2), d3 = Math.exp(-1 / tn), d4 = Math.exp(-1 / t4), d5 = Math.exp(-1 / (sr * 0.0011));
  for (let c = 0; c < M; c++) for (let i = 0; i < n; i++) {
    let a = force[i] * (1 + r.gauss() * (0.06 + 0.22 * rauque)) * (charge ? 1 : 0.8); if (!charge && r() < 0.07 * rauque) a *= 2.2; // petites pétarades au lâcher
    const t0 = (c + (i + dec[i]) / n) * T + r.gauss() * Ta * (0.004 + 0.02 * rauque), i0 = Math.ceil(t0), u = i0 - t0, cog = diesel * r.entre(0.3, 0.7), wc = 0.42 + 0.2 * r(); let e1 = Math.exp(-u / t1), e2 = Math.exp(-u / t2), e3 = nb * Math.exp(-u / tn), e4 = 0.32 * Math.exp(1 - u / t4), e5 = cog;
    for (let j = 0, q = ((i0 % N) + N) % N, t = u; j < L; j++, t++) { re[q] += a * ((e2 - e1) * 1.25 - e4 * t / t4 + e3 * (r() - 0.5) + (cog ? e5 * Math.sin(t * wc) : 0)); e1 *= d1; e2 *= d2; e3 *= d3; e4 *= d4; e5 *= d5; if (++q === N) q = 0; }
  }
  fft(re, im); const fp = 1.9 * bas + 28, D = 1 / (2 * fp), fm = charge ? 1750 + 2700 * rauque : 600 + 900 * rauque, caisse = [[2.35 * fp, 0.95, 2.2], [460 + 90 * fixe(), 1.7, 2.4], [1150 + 500 * rauque, 1.1 + 1.3 * rauque, 2]]; let E = 0; re[0] = im[0] = 0;
  for (let k = 1; k <= N / 2; k++) {
    const h = k * sr / N, rho = 0.62 * Math.exp(-h / 1400), a = -TAU * h * D, cr = 1 + rho * Math.cos(a), ci = rho * Math.sin(a), q = 1 / (cr * cr + ci * ci); let g = 1 / (1 + (h / fm) ** 2) / Math.sqrt(1 + (40 / h) ** 6), b = 0.55; for (const [c, v, Q] of caisse) { const u = Q * (h / c - c / h); b += v / Math.sqrt(1 + u * u); } g *= b;
    const xr = re[k], xi = im[k], hr = cr * q * g, hi = -ci * q * g; re[k] = xr * hr - xi * hi; im[k] = xr * hi + xi * hr; if (k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; } const w = (h > 1600 ? 1.45 : 1) / (1 + (55 / h) ** 2); E += (re[k] ** 2 + im[k] ** 2) * w * w;
  }
  fft(re, im, true); const g = 0.16 / Math.sqrt(2 * E), x = new Float32Array(N), k = charge ? 1.6 + 2.4 * rauque : 1.2; for (let i = 0; i < N; i++) x[i] = Math.tanh(re[i] * g * k) / k; return { x: norme(x, sr, 0.17), sr, base: M * n * sr / N }; // léger grain : l'échappement sature un peu en charge
}
/** Turbine : sifflement d'aubes (raies fines + bandes latérales) sur un souffle. */
export function boucleTurbine(graine = 1) {
  const sr = 32000, N = 65536, r = alea(graine), f = 1180, P = [[1, 1], [0.5, 0.25], [1.06, 0.18], [0.94, 0.18], [1.5, 0.35], [2, 0.42], [2.98, 0.2], [4, 0.1]];
  return { x: norme(nappe(N, sr, f, P, 7, r, { etale: 0.6, air: (h) => 0.012 / (1 + ((h - 2600) / 2200) ** 2) + 0.01 / (1 + (h / 500) ** 2) }), sr, 0.12), sr, base: f };
}
/** Réponse impulsionnelle : échos francs puis traîne dont l'aigu s'éteint plus vite. { d (s), aigu 0-1, echos: [[s, niveau], …] } → [gauche, droite] */
export function espace(sr, { d = 1.6, aigu = 0.5, echos = [], pre = 0.012 }, graine = 3) {
  return [0, 1].map((c) => { const r = alea(graine + c * 11), n = Math.ceil((d * 1.05 + pre) * sr), x = new Float32Array(n), i0 = Math.round(pre * sr); for (let i = i0; i < n; i++) { const t = (i - i0) / sr; x[i] = (r() * 2 - 1) * 10 ** (-3 * t / d) * Math.min(1, t / 0.006); }
    filtre(x, sr, 'bas', (t) => 420 + (2600 + 11000 * aigu) * Math.exp(-Math.max(0, t - pre) / (d * (0.13 + 0.24 * aigu))), 0.6); for (const [t, g] of echos) { const e = Math.round((t * (1 + (c ? 0.06 : 0)) + pre) * sr), m = Math.round(sr * 0.01), y = new Float32Array(m); for (let i = 0; i < m; i++) y[i] = g * 1.6 * (r() * 2 - 1) * Math.exp(-i / (m * 0.25)); filtre(y, sr, 'bas', 1800 + 3500 * aigu, 0.7); for (let i = 0; i < m && e + i < n; i++) x[e + i] += y[i]; } filtre(x, sr, 'haut', 130, 0.7); return fin(x, sr, 0.05); });
}

/* ---------- briques de recettes ---------- */
export const rang = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));
export const formants = (L, fond = 0.35) => (f) => L.reduce((a, [c, g, q]) => a + g / Math.sqrt(1 + (q * (f / c - c / f)) ** 2), fond);
/** Partiels d'une corde pincée au point `pince` (0-0,5) : pente du spectre, extinction plus rapide en haut (ecart), timbre C(Hz), raideur B. */
export const corde = (f, n, T, pince, pente, ecart, C, B = 2.5e-4) => rang(n, (k) => [f * k * Math.sqrt(1 + B * k * k), Math.abs(Math.sin(Math.PI * k * pince)) / k ** pente * C(f * k), T / (1 + ecart * (k - 1))]);
/**
 * Ampli de guitare : saturation calculée à cadence double (2·sr) pour ne pas replier l'aigu, puis baffle.
 * serre : coupe-bas avant saturation (attaque nette) ; grave, haut : bande du baffle ; presence, eclat : bosse d'aigu. Rend un son à la cadence sr.
 */
export function ampli(x, sr, gain, { serre = 95, grave = 80, haut = 4600, presence = 2500, eclat = 0.7, biais = 0.1 } = {}) {
  const s2 = sr * 2, b = Math.tanh(biais); let m = 1e-9; filtre(x, s2, 'haut', serre, 0.6); for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(gain * x[i] / m + biais) - b;
  const y = filtre(Float32Array.from(x), s2, 'bande', presence, 1.1); for (let i = 0; i < x.length; i++) x[i] += eclat * y[i]; filtre(x, s2, 'haut', grave, 0.7); filtre(x, s2, 'bas', haut, 0.9); filtre(x, s2, 'bas', haut * 1.1, 0.6);
  return Float32Array.from({ length: x.length >> 1 }, (_, i) => x[2 * i]);
}
