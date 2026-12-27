// Terrain d'un col : une piste déroulée en (s, l, y) — s = avancée, l = latéral (+ = côté vallée/caméra), y = altitude.
// La physique vit dans cet espace droit ; le rendu l'enroule dans le monde via le cap A(s) (voir toWorld).
import { clamp, lerp, smooth, bell, noise1, noise2, fbm } from './math.js';

export const DS = 0.5;                       // pas longitudinal de la grille (m)
const HALF = [];
for (let x = 0; x <= 12.001; x += 0.75) HALF.push(x);
HALF.push(13.5, 16, 20, 26, 34, 45, 60, 80, 105, 140);
export const COLS = Float64Array.from([...HALF.slice(1).reverse().map((x) => -x), ...HALF]);
export const NC = COLS.length;
const CORE = 16, MID = HALF.length - 1;      // 16 colonnes de 0.75 m de chaque côté, MID = colonne l=0

// Formes des bords : d = distance au-delà du bord de piste → Δh
const EDGE = {
  mont: (d, s) => 0.8 * Math.min(d, 2.6) + 0.34 * clamp(d - 2.6, 0, 16) + 0.05 * Math.max(d - 18.6, 0) + noise2(s * 0.045, d * 0.07, 5) * Math.min(d, 20) * 0.2 - 0.0016 * Math.max(d - 40, 0) ** 2,
  paroi: (d, s) => 1.5 * Math.min(d, 5) + 2.6 * clamp(d - 5, 0, 9) + 0.5 * Math.max(d - 14, 0) + noise2(s * 0.07, d * 0.13, 6) * Math.min(d, 12) * 0.35,
  vide: (d, s) => (d < 0.4 ? -0.1 * d : -0.04 - 1.75 * Math.min(d - 0.4, 16) - 0.62 * Math.max(d - 16.4, 0)) - Math.max(0, noise2(s * 0.06, d * 0.08, 9)) * Math.min(d, 14) * 0.35,
  talus: (d, s) => (d < 2.4 ? 1.15 * bell(d / 2.4 * 0.75) : 1.15 * bell(0.75) * Math.max(0, 1 - (d - 2.4)) - 1.6 * Math.min(Math.max(d - 2.4, 0), 14) - 0.6 * Math.max(d - 16.4, 0)),
  plat: (d, s) => noise2(s * 0.09, d * 0.09, 13) * Math.min(d, 6) * 0.12 - 0.04 * d,
};
EDGE.rail = EDGE.vide;                       // même forme que « vide » + glissière solide à l=±W

export class Terrain {
  constructor({ seed = 1, W = 5.25, mu = 1, roll = 0.012, edgeFns = {} } = {}) {
    this.seed = seed; this.n = 0; this.cap = 0; this.baked = 0;
    this.edgeFns = { ...EDGE, ...edgeFns }; this.edgeNames = Object.keys(this.edgeFns);
    this.mu = mu; this.roll = roll;
    this._w = W; this._wT = W; this._g = 0; this._a = 0; this._bends = [];
    this._eT = ['mont', 'vide']; const K = this.edgeNames.length;
    this._eW = [new Float64Array(K), new Float64Array(K)];
    this._eT.forEach((e, k) => { this._eW[k][this.edgeNames.indexOf(e)] = 1; });
    this.feats = []; this.surfaces = []; this.paintFn = null;
    // contenu de jeu (listes triées par s à la fin de la construction)
    this.solids = []; this.pickups = []; this.triggers = []; this.hazards = []; this.fields = [];
    this.spots = []; this.camps = []; this.gates = []; this.marks = []; this.deco = []; this.col = null;
    this._ids = {};
    this._grow(4096); this._row(0);
  }
  _grow(cap) {
    const g = (o, w = 1) => { const a = new Float32Array(cap * w); if (o) a.set(o); return a; };
    const K = this.edgeNames.length;
    this.H = (() => { const a = new Float64Array(cap); if (this.H) a.set(this.H); return a; })();
    for (const k of ['A', 'KP', 'CX', 'CZ', 'WD']) { const a = new Float64Array(cap); if (this[k]) a.set(this[k]); this[k] = a; }
    this.EW = g(this.EW, 2 * K); this.grid = g(this.grid, NC); this.paint = g(this.paint, NC * 4); this.cap = cap;
  }
  _row(g) { // ajoute une ligne de grille avec la pente g (fraction)
    if (this.n >= this.cap) this._grow(this.cap * 2);
    const i = this.n++, s = i * DS, K = this.edgeNames.length;
    let a = this._a; for (const b of this._bends) a += b.da * smooth(b.s, b.s + b.len, s);
    while (this._bends.length && s > this._bends[0].s + this._bends[0].len) this._a += this._bends.shift().da;
    this.A[i] = a;
    if (!i) { this.H[0] = 0; this.CX[0] = 0; this.CZ[0] = 0; } else {
      this.H[i] = this.H[i - 1] + g * DS;
      const m = (a + this.A[i - 1]) / 2;
      this.CX[i] = this.CX[i - 1] + Math.cos(m) * DS; this.CZ[i] = this.CZ[i - 1] + Math.sin(m) * DS;
      this.KP[i] = (a - this.A[i - 1]) / DS;
    }
    this._w += clamp(this._wT - this._w, -0.07, 0.07); this.WD[i] = this._w;
    for (let side = 0; side < 2; side++) for (let k = 0; k < K; k++) {
      const w = this._eW[side], to = this.edgeNames[k] === this._eT[side] ? 1 : 0;
      w[k] += clamp(to - w[k], -DS / 7, DS / 7); this.EW[(i * 2 + side) * K + k] = w[k];
    }
  }
  /* ---------- DSL : tracer le profil ---------- */
  get s() { return (this.n - 1) * DS; }      // position du curseur
  get y() { return this.H[this.n - 1]; }
  /** Avance de `len` m à `pct` % de pente ; `ease` = longueur de raccord avec la pente précédente. */
  go(len, pct = 0, { ease = 8 } = {}) {
    const g0 = this._g, g1 = pct / 100, N = Math.max(1, Math.round(len / DS)), e = Math.min(ease, len);
    for (let i = 1; i <= N; i++) this._row(e > 0 ? lerp(g0, g1, smooth(0, e, i * DS)) : g1);
    this._g = g1; return this;
  }
  flat(len, o) { return this.go(len, 0, o); }
  /** Marche franche de h mètres (+ monte, − descend) sur une seule maille. */
  step(h) { this._row(h / DS); return this; }
  /** Virage : le cap change de `deg` degrés sur les `len` prochains mètres (+ = vers la vallée). */
  bend(deg, len = 60) { this._bends.push({ s: this.s, len, da: deg * Math.PI / 180 }); return this; }
  /** Demi-largeur de piste (m). */
  width(W) { this._wT = W; return this; }
  /** Types de bord : gauche (montagne, l<0) et droite (vallée, l>0). mont|paroi|vide|talus|plat|rail|perso */
  edges(L, R) { if (L) this._eT[0] = L; if (R) this._eT[1] = R; return this; }
  /** Relief ajouté : fn(s, l, u) → Δh sur [s0,s1], u∈[0,1]. wide = vaut aussi pour le paysage (ravins). */
  add(s0, s1, fn, { wide = false } = {}) { this.feats.push({ s0, s1, fn, wide }); return this; }
  // Raccourcis de relief (s0 par défaut = curseur ; n'avancent pas le curseur)
  hump(len, h, { s = this.s } = {}) { return this.add(s, s + len, (_, __, u) => h * bell(u)); }
  bumps(len, { amp = 0.5, wave = 8, s = this.s } = {}) { return this.add(s, s + len, (x, l, u) => amp * (0.5 - 0.5 * Math.cos((x - s) / wave * 2 * Math.PI)) * smooth(0, 0.06, u) * smooth(1, 0.94, u)); }
  moguls(len, { amp = 0.6, ws = 9, wl = 5, s = this.s } = {}) { return this.add(s, s + len, (x, l, u) => amp * Math.sin((x - s) / ws * 2 * Math.PI) * Math.sin(l / wl * 2 * Math.PI + Math.floor((x - s) / ws) * 1.7) * smooth(0, 0.08, u) * smooth(1, 0.92, u)); }
  rough(len, { amp = 0.25, scale = 1.6, s = this.s } = {}) { return this.add(s, s + len, (x, l, u) => amp * noise2(x / scale, l / scale, this.seed + 31) * smooth(0, 0.05, u) * smooth(1, 0.95, u)); }
  /** Tremplin : monte de h sur len puis retombe net. l0/l1 = couloir latéral optionnel. */
  ramp(len, h, { s = this.s, l0 = -99, l1 = 99 } = {}) { return this.add(s, s + len, (x, l, u) => (l < l0 || l > l1 ? 0 : h * (0.65 * u + 0.35 * u * u))); }
  /** Trou franc de len m et depth de profondeur (traverse le paysage si wide). */
  gap(len, { depth = 26, s = this.s, wide = true } = {}) { return this.add(s, s + len, () => -depth, { wide }); }
  /** Dévers : pente latérale en % (+ = penche vers la vallée). */
  cross(len, pct, { s = this.s } = {}) { return this.add(s, s + len, (x, l, u) => -l * pct / 100 * smooth(0, 0.18, u) * smooth(1, 0.82, u)); }
  /** Couloir surélevé/creusé de h entre l0 et l1. */
  lane(len, h, { s = this.s, l0 = -99, l1 = 0, soft = 0.8, ends = 5 } = {}) { return this.add(s, s + len, (x, l) => h * smooth(l0 - soft, l0, l) * smooth(l1 + soft, l1, l) * smooth(s, s + ends, x) * smooth(s + len, s + len - ends, x)); }
  /* ---------- DSL : contenu ---------- */
  id(k) { this._ids[k] = (this._ids[k] || 0) + 1; return k + this._ids[k]; }
  /** Sol particulier. mu = adhérence, roll = résistance (sable), push = tapis roulant m/s, paint = 'a'|'b'|'c'. */
  surface(s0, s1, o) { this.surfaces.push({ s0, s1, l0: -99, l1: 99, mu: this.mu, roll: this.roll, push: 0, paint: null, name: '', ...o }); return this; }
  /** Solide : box {hx,hy,hz} | ball {r} | log {r,hz}. dy = hauteur au-dessus du profil H(s). move(t,o,w) modifie o.{s,y,l,pitch,yaw,roll}. */
  solid(o) {
    const y = o.y ?? this.baseH(o.s) + (o.dy || 0);
    const S = { type: 'box',  hx: 1, hy: 0.2, hz: 1, r: 1, l: 0, pitch: 0, yaw: 0, roll: 0, mu: 0.9, crr: 0.012, push: 0, move: null, crush: false, kind: '', ...o, y };
    S.id = o.id || this.id('sol'); if (!S.range) { const e = (S.type === 'box' ? Math.hypot(S.hx, S.hy) : S.r) + 1 + (S.move ? 6 : 0); S.range = [S.s - e, S.s + e]; }
    this.solids.push(S); return S;
  }
  /** Déclencheur : se note world.fired[id]=t quand un véhicule passe dans la boîte. */
  trigger(o) { const T = { l0: -99, l1: 99, y0: -99, y1: 99, hold: false, on: null, ...o }; T.base = this.baseH((T.s0 + T.s1) / 2); this.triggers.push(T); return T; }
  /** Porte à deux : deux plaques (moitié gauche / moitié droite) 14 m avant la herse. En cordée il faut les deux en même temps, en solo une seule suffit. */
  gate(s, { id = this.id('porte'), hx = 0.35, h = 3.4, kind = 'porte', plate = 14, len = 6 } = {}) {
    const W = this.halfW(s) || this._w; this.trigger({ id: id + 'g', s0: s - plate - len / 2, s1: s - plate + len / 2, l1: 0.001, hold: true }); this.trigger({ id: id + 'd', s0: s - plate - len / 2, s1: s - plate + len / 2, l0: 0, hold: true });
    const y = this.baseH(s) + h / 2; this.solid({ id: id + 'h', kind, s, y, hx, hy: h / 2, hz: W + 0.6, mu: 0.3, range: [s - 3, s + 3], move: (t, o, w) => { const u = w.since(id); if (u >= 0) o.y = y - Math.min(u * 5.5, h + 0.2); } });
    this.gates.push({ id, s, plate, len, W, kind }); return this;
  }
  /** Fluide/danger : depth(t,s,y,l,w)>0 = immergé. ko = secondes avant KO (0 = immédiat), drag, buoy. */
  hazard(o) { this.hazards.push({ s0: -1e9, s1: 1e9, ko: null, drag: 0, buoy: 0, kind: 'eau', why: 'noye', ...o, id: o.id || this.id('hz') }); return this; }
  /** Champ de force : f(t,s,y,l,out,w) écrit out.x/y/z (accélérations m/s²). */
  field(o) { this.fields.push({ s0: -1e9, s1: 1e9, ...o }); return this; }
  /** Emplacement possible de bidon (le calibrage choisit lesquels servent). */
  spot(s = this.s, l = 0) { this.spots.push({ s, l }); return this; }
  /** Guirlande d'edelweiss de s0 à s1. arc = hauteur de la cloche (saut). */
  edel(s0, s1, n, { l = 0, l2 = l, arc = 0, dy = 1.1, v = 1 } = {}) { for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) : 0.5; this.pickups.push({ id: this.id('e'), kind: 'edel', s: lerp(s0, s1, u), l: lerp(l, l2, u), dy: dy + arc * bell(0.12 + u * 0.76), v }); } return this; }
  mark(name) { this.marks.push({ s: this.s, name }); return this; }
  /** Le col (arrivée) : au-delà commence la zone hors catégorie. */
  summit() { this.col = this.s; this.camps.push({ s: this.s, l: 0 }); return this; }
  /* ---------- Cuisson de la grille ---------- */
  bake(until = this.n) {
    until = Math.min(until, this.n); if (this.baked >= until) return;
    const K = this.edgeNames.length, fns = this.edgeNames.map((n) => this.edgeFns[n]), G = this.grid, P = this.paint;
    for (let i = this.baked; i < until; i++) {
      const s = i * DS, H = this.H[i], W = this.WD[i];
      const F = this.feats.filter((f) => s >= f.s0 && s <= f.s1), Fw = F.filter((f) => f.wide), Z = this.surfaces.filter((z) => s > z.s0 - 3 && s < z.s1 + 3);
      const track = (l) => { let h = H; for (const f of F) h += f.fn(s, l, (s - f.s0) / (f.s1 - f.s0)); return h; };
      let wide = H; for (const f of Fw) wide += f.fn(s, 0, (s - f.s0) / (f.s1 - f.s0));
      const eL = track(-W), eR = track(W);
      for (let j = 0; j < NC; j++) {
        const l = COLS[j], d = Math.abs(l) - W; let h;
        if (d <= 0) h = track(l); else {
          const side = l < 0 ? 0 : 1, o = (i * 2 + side) * K; h = lerp(side ? eR : eL, wide, smooth(0, 14, d));
          for (let k = 0; k < K; k++) { const w = this.EW[o + k]; if (w > 0.001) h += w * fns[k](d, s, l); }
        }
        G[i * NC + j] = h;
        const q = (i * NC + j) * 4; P[q] = clamp(0.5 - d, 0, 1); P[q + 1] = P[q + 2] = P[q + 3] = 0;
        for (const z of Z) if (z.paint) { const m = Math.min(s - z.s0, z.s1 - s, l - z.l0, z.l1 - l, 0.35 - d); const c = z.paint === 'a' ? 1 : z.paint === 'b' ? 2 : 3; P[q + c] = Math.max(P[q + c], clamp(0.5 + m, 0, 1)); }
        if (this.paintFn) this.paintFn(s, l, h, P, q, d);
      }
    }
    this.baked = until;
  }
  /* ---------- Lecture ---------- */
  row(s) { return clamp(Math.round(s / DS), 0, this.n - 1); }
  at(arr, s) { const x = clamp(s / DS, 0, this.n - 1.001), i = x | 0; return lerp(arr[i], arr[i + 1], x - i); }
  baseH(s) { return this.at(this.H, s); }
  halfW(s) { return this.at(this.WD, s); }
  slope(s, d = 2) { return (this.baseH(s + d) - this.baseH(s - d)) / (2 * d); }
  col_(l) { // indice de colonne à gauche de l
    const a = Math.abs(l); let k; if (a < 12) k = (a / 0.75) | 0; else { k = CORE; while (k < HALF.length - 2 && HALF[k + 1] <= a) k++; }
    return l >= 0 ? MID + k : MID - k - 1;
  }
  height(s, l) {
    const x = clamp(s / DS, 0, this.baked - 1.001), i = x | 0, u = x - i, j = clamp(this.col_(l), 0, NC - 2), v = clamp((l - COLS[j]) / (COLS[j + 1] - COLS[j]), 0, 1), G = this.grid, o = i * NC + j;
    return lerp(lerp(G[o], G[o + 1], v), lerp(G[o + NC], G[o + NC + 1], v), u);
  }
  /** Hauteur + normale de la maille. out = {h,nx,ny,nz} */
  sample(s, l, out) {
    const x = clamp(s / DS, 0, this.baked - 1.001), i = x | 0, u = x - i, j = clamp(this.col_(l), 0, NC - 2), dl = COLS[j + 1] - COLS[j], v = clamp((l - COLS[j]) / dl, 0, 1), G = this.grid, o = i * NC + j;
    const a = G[o], b = G[o + 1], c = G[o + NC], d = G[o + NC + 1];
    out.h = lerp(lerp(a, b, v), lerp(c, d, v), u);
    const gs = lerp(c - a, d - b, v) / DS, gl = lerp(b - a, d - c, u) / dl, m = 1 / Math.sqrt(1 + gs * gs + gl * gl);
    out.nx = -gs * m; out.ny = m; out.nz = -gl * m; return out;
  }
  surfaceAt(s, l) { // dernière surface déclarée gagnante
    const Z = this._surfB ? this._surfB[(s / 16) | 0] : this.surfaces; if (Z) for (let i = Z.length - 1; i >= 0; i--) { const z = Z[i]; if (s >= z.s0 && s <= z.s1 && l >= z.l0 && l <= z.l1) return z; }
    return this;
  }
  isRail(s, side) { const K = this.edgeNames.length, k = this.edgeNames.indexOf('rail'); return this.EW[(this.row(s) * 2 + side) * K + k] > 0.5; }
  /** (s,l,y) → monde. out {x,y,z} ; renvoie le cap. Les colonnes lointaines utilisent un cap lissé (pas de repli dans les virages). */
  toWorld(s, l, y, out) {
    const x = clamp(s / DS, 0, this.n - 1.001), i = x | 0, u = x - i, a = lerp(this.A[i], this.A[i + 1], u); let cx = lerp(this.CX[i], this.CX[i + 1], u), cz = lerp(this.CZ[i], this.CZ[i + 1], u);
    if (s < 0) { cx += s * Math.cos(a); cz += s * Math.sin(a); }
    const n = clamp(l, -24, 24), f = l - n;
    out.x = cx - Math.sin(a) * n; out.z = cz + Math.cos(a) * n; out.y = y;
    if (f) { const b = this.smoothA(s); out.x -= Math.sin(b) * f; out.z += Math.cos(b) * f; }
    return a;
  }
  smoothA(s) { // cap moyen sur ±120 m
    let m = 0; for (let k = -4; k <= 4; k++) m += this.at(this.A, s + k * 30); return m / 9;
  }
  /** Fin de construction d'un morceau : range les surfaces par cases, trie. */
  seal() {
    this._surfB = []; for (const z of this.surfaces) for (let b = Math.max(0, (z.s0 / 16) | 0); b <= (z.s1 / 16 | 0); b++) (this._surfB[b] ||= []).push(z);
    this.pickups.sort((a, b) => a.s - b.s); this.spots.sort((a, b) => a.s - b.s); return this;
  }
  /** Bilan du relief entre a et b : D+, D−, pente max (sur 6 m), moyenne en montée. */
  stats(a = 0, b = this.col ?? this.s) {
    let up = 0, dn = 0, mx = 0, lenUp = 0; for (let s = a; s < b; s += 2) { const d = this.baseH(s + 2) - this.baseH(s); if (d > 0) { up += d; lenUp += 2; } else dn -= d; mx = Math.max(mx, (this.baseH(s + 6) - this.baseH(s)) / 6 * 100); }
    return { longueur: Math.round(b - a), dplus: Math.round(up), dmoins: Math.round(dn), penteMax: Math.round(mx), penteMoy: Math.round(up / Math.max(lenUp, 1) * 100) };
  }
}
