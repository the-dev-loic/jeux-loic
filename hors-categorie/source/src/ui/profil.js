// Le profil d'étape : découpe d'un col en colonnes teintées par la pente, pour les affiches (SVG) et le HUD (canvas).
import { Terrain } from '../core/terrain.js'; import { Course } from '../core/course.js'; import { hash } from '../core/math.js';
import { PAL } from '../render/stage.js'; import { slopeColor } from '../render/show.js';
import { BLANC, ENCRE, clamp, lisible, melange } from './dom.js';

const RELIEFS = new Map();
/** Relief d'un col sans cuire la grille (quelques ms) : profil, bilan, bidons. null si la map ne se construit pas. */
export function relief(map) {
  if (RELIEFS.has(map.id)) return RELIEFS.get(map.id); let r = null;
  try {
    const t = new Terrain(map.terrain || {}); t.flat(24, { ease: 0 }); map.build(t); if (t.col === null) t.summit(); if (t.s < t.col + 40) t.flat(40);
    const c = Object.assign(Object.create(Course.prototype), { map, t, k: 0, pieces: [], fuelDone: 0 }); try { c.fuel(); } catch { /* bidons non calibrés */ }
    r = { t, col: t.col, bilan: t.stats(12, t.col), raide: raideur(t), altCol: Math.round((map.alt || 0) + t.baseH(t.col)), profil: c.profile(10), bidons: t.pickups.filter((p) => p.kind === 'bidon' && p.s < t.col).map((p) => p.s) };
  } catch (e) { console.warn('Relief indisponible :', map.id, e); } RELIEFS.set(map.id, r); return r;
}
/** Pente la plus forte à rouler (sur 6 m), sans compter les marches et monte-charges, qui ne se grimpent pas. */
function raideur(t) { let m = 0, marche = -99; for (let s = 12; s < t.col - 6; s += 0.5) { if (Math.abs(t.baseH(s + 6) - t.baseH(s + 5.5)) > 0.6) marche = s + 6; if (s < marche + 1) continue; m = Math.max(m, (t.baseH(s + 6) - t.baseH(s)) / 6 * 100); } return Math.round(m); }
const pente = (t, a, b) => (t.baseH(b) - t.baseH(a)) / (b - a) * 100;
/** Longueur de colonne (m) pour qu'elle fasse au moins `min` pixels. */
const pasPour = (long, larg, min) => [25, 50, 100, 200, 250, 500].find((p) => p / long * larg >= min) || 500;
const bornesY = (t, a, b) => { let lo = 1e9, hi = -1e9; for (let s = a; s <= b; s += 5) { const y = t.baseH(s); if (y < lo) lo = y; if (y > hi) hi = y; } return [lo, Math.max(hi, lo + 20)]; };
export const encreSur = (p) => (Math.abs(p) >= 30 ? BLANC : ENCRE);              // chiffres posés sur une colonne

/**
 * Profil complet en SVG. o : { W, H, crete: y du point haut, base: y du point bas, bande: épaisseur colorée, fond: couleur du corps sous la bande (null = colonnes jusqu'en bas),
 *   avance: abscisse atteinte (au-delà : clair), chiffres: min px pour écrire les %, bidons, record, arrivee }
 */
export function profilSVG(rel, o) {
  const { t, col } = rel, { W, H, crete, base, bande = 34, fond = null, avance = Infinity, chiffres = 34, bidons = true, record = 0, arrivee = 0, vide = BLANC } = o, fin = o.fin || col, [lo, hi] = bornesY(t, 0, fin), X = (s) => s / fin * W, Y = (s) => base - (t.baseH(s) - lo) / (hi - lo) * (base - crete), pas = pasPour(fin, W, chiffres), f = (v) => v.toFixed(1);
  const ligne = (a, b, d = 0) => { const n = Math.max(1, Math.ceil((X(b) - X(a)) / 4)); let p = ''; for (let i = 0; i <= n; i++) { const s = a + (b - a) * i / n; p += `${i ? 'L' : ''}${f(X(s))} ${f(Y(s) + d)}`; } return p; };
  const rev = (a, b, d) => { const n = Math.max(1, Math.ceil((X(b) - X(a)) / 4)); let p = ''; for (let i = n; i >= 0; i--) { const s = a + (b - a) * i / n; p += `L${f(X(s))} ${f(Y(s) + d)}`; } return p; };
  const bloc = (a, b, c) => (fond ? `<path d="M${ligne(a, b)}${rev(a, b, bande + 1)}z" fill="${c}"/>` : `<path d="M${f(X(a))} ${H}L${ligne(a, b)}L${f(X(b) + 0.6)} ${H}z" fill="${c}"/>`);
  let g = fond ? `<path d="M0 ${H}L${ligne(0, fin, bande / 2)}L${W} ${H}z" fill="${fond}"/>` : '', txt = '';
  for (let a = 0; a < fin; a += pas) {
    const b = Math.min(a + pas, fin), p = pente(t, a, b), c = slopeColor(p), clair = melange(c, vide, 0.68); if (a < avance) g += bloc(a, Math.min(b, avance), c); if (b > avance) g += bloc(Math.max(a, avance), b, clair);
    const w = X(b) - X(a), m = (a + b) / 2; if (w >= chiffres * 0.9) { const k = clamp((Y(b) - Y(a)) / w, -0.32, 0.32), corps = clamp(w * 0.42, 13, 17); txt += `<text transform="matrix(1 ${k.toFixed(3)} 0 1 ${f(X(m))} ${f(Math.max(Y(m), (Y(a) + Y(b)) / 2) + bande * 0.5 + corps * 0.36)})" font-size="${f(corps)}" fill="${m > avance ? ENCRE : encreSur(p)}">${String(Math.round(p)).replace('-', '−')}${w > corps * 2.1 ? '\u00a0%' : ''}</text>`; }
  }
  if (bidons) for (const s of rel.bidons) if (s < fin) txt += goutte(X(s), Y(s) - 5);
  const bord = (s) => clamp(X(s), 4, W - 4); if (record > 0) txt += fanion(bord(Math.min(record, fin)), Y(Math.min(record, fin)), BLANC, ENCRE, ''); if (arrivee > 0) txt += fanion(bord(Math.min(arrivee, fin)), Y(Math.min(arrivee, fin)), '#e8c33c', ENCRE, o.motArrivee || '');
  return `<svg class="profil" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">${g}${txt}</svg>`;
}
const goutte = (x, y) => `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" d="M0-15C0-15-5.600-7.900-5.600-4.900a5.600 5.600 0 0 0 11.200 0C5.600-7.900 0-15 0-15z" fill="#d8382c" stroke="#fff" stroke-width="1.800" stroke-linejoin="round"/>`;
const fanion = (x, y, c, e, mot) => { const d = x > 90 ? -1 : 1; return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><path d="M-1.500 0v-46h3V0z" fill="${e}"/><path d="M${d * 1.5}-46L${d * 34}-36.500 ${d * 1.5}-27z" fill="${c}" stroke="${e}" stroke-width="2" stroke-linejoin="round"/>${mot ? `<text x="${d * 40}" y="-31" text-anchor="${d < 0 ? 'end' : 'start'}" font-size="15" fill="${e}">${mot}</text>` : ''}</g>`; };

/** L'affiche imprimée à plat d'un col : ciel en aplats, soleil, massif à deux faces, premier plan. Visible pendant que la scène 3D se monte. */
export function plate(map) {
  const P = { ...PAL, ...(map.pal || {}) }, W = 1600, H = 900, S = P.sky, graine = [...(map.id || 'x')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) & 0xffff, 7), f = (v) => v.toFixed(0), trait = (d, c, o = '') => `<path d="${d}" fill="${c}"${o}/>`; let x = '';
  [melange(S[0], S[1], 0.05), melange(S[0], S[1], 0.5), S[1], melange(S[1], S[2], 0.5), S[2]].forEach((c, i) => { const y = [0, 125, 240, 340, 425][i]; x += trait(i ? `M0 ${y}Q800 ${y - 36} 1600 ${y + 12}V900H0z` : 'M0 0H1600V900H0z', c); });
  if (P.stars) { let d = ''; for (let i = 0; i < 46; i++) { const r = 1.6 + 2.6 * hash(i, 3, graine); d += `M${f(hash(i, 1, graine) * W)} ${f(hash(i, 2, graine) * 330)}m${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`; } x += trait(d, P.sun); }
  const sx = 640 + 320 * hash(5, 0, graine); for (const [r, o] of [[170, 0.22], [118, 0.36]]) x += `<circle cx="${f(sx)}" cy="235" r="${r}" fill="${P.halo}" opacity="${o}"/>`; x += `<circle cx="${f(sx)}" cy="235" r="64" fill="${P.sun}"/>`;
  const massif = (n, y0, amp, pas, clair, ombre) => { // chaque sommet a une face éclairée et une face d'ombre ; les plus hauts sont coiffés
    let d = `M0 ${H}V${y0}`, o = '', c = ''; for (let i = 0, a = -60; a < W; i++) { const r = (k) => hash(i, k, graine + n * 99), l = pas * (0.7 + 0.7 * r(1)), px = a + l * (0.36 + 0.3 * r(2)), h = amp * (0.4 + 0.6 * r(3)), py = y0 - h, v = a + l, vy = y0 - amp * 0.14 * r(4); d += `L${f(px)} ${f(py)}L${f(v)} ${f(vy)}`; o += `M${f(px)} ${f(py)}L${f(v)} ${f(vy)}V${y0 + 90}H${f(px + l * 0.1)}L${f(px + l * 0.03)} ${f(py + h * 0.62)}L${f(px - l * 0.05)} ${f(py + h * 0.4)}z`; if (h > amp * 0.72) { const g = (y, k) => `${f(px + (k < 0 ? px - a : v - px) * k * 0.9)} ${f(py + h * y)}`; c += `M${f(px)} ${f(py)}L${g(0.3, -0.27)} ${g(0.22, -0.1)} ${g(0.36, 0.02)} ${g(0.24, 0.12)} ${g(0.32, 0.28)}z`; } a = v; }
    return trait(d + `L${W} ${y0}V${H}z`, clair) + trait(o, ombre) + (c ? trait(c, P.cap) : '');
  };
  if (map.far !== null) x += massif(1, 560, 430, 330, P.far2, P.far) + trait('M0 575Q420 500 900 560T1600 515V900H0z', melange(P.far, P.ground, 0.5));
  x += trait('M0 600Q330 500 760 575T1600 530V900H0z', P.ground) + trait('M0 700Q380 580 850 655T1600 625V900H0z', P.ground2) + trait('M560 900Q760 750 960 700T1080 600L1118 604Q1130 690 1060 730T900 900z', P.track) + trait('M560 900Q760 750 960 700T1080 600L1088 601Q1080 690 980 710T600 900z', P.edge);
  return `<svg class="plate" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${x}</svg>`;
}

/* ---------- bande de profil du HUD ---------- */
/** Colonnes fines pleines jusqu'au point atteint, claires ensuite ; après le col, la fenêtre défile avec la cordée. */
export class Bande {
  constructor(toile) { this.c = toile; this.g = toile.getContext('2d'); this.w = 0; this.h = 0; this.cle = ''; this.defile = 0; }
  taille(w, h) { const d = Math.min(devicePixelRatio || 1, 2); if (w === this.w && h === this.h && d === this.d) return; this.w = w; this.h = h; this.d = d; this.c.width = Math.round(w * d); this.c.height = Math.round(h * d); this.cle = ''; this.pas = 0; }
  regler(t, bidons) { this.t = t; this.bidons = bidons; this.defile = 0; this.teintes = new Map(); this.cle = ''; this.pas = 0; this.fixe = null; }
  /** S = abscisses des joueurs, max = point atteint, J = [{couleur, encre, n, ko}], pris(p) = bidon déjà pris */
  dessine(S, max, J, pris, dt) {
    const { t, w, h, g, d } = this; if (!w || !t) return; const col = t.col, m = 8, apres = max > col ? 1 : 0; this.defile = clamp(this.defile + (apres ? dt : -dt) / 1.2, 0, 1); const u = this.defile * this.defile * (3 - 2 * this.defile), large = Math.min(1000, col), A = u * (max - large * 0.4), B = col + u * (max + large * 0.6 - col), k = (w - 2 * m) / (B - A), X = (s) => m + (s - A) * k;
    let cle = Math.round(X(max) * 2) + '|' + Math.round(A * k * 2); for (let i = 0; i < S.length; i++) cle += '|' + Math.round(X(S[i])) + (J[i].ko ? 'k' : ''); for (const p of this.bidons) if (p.s > A && p.s < B) cle += pris(p) ? 1 : 0; if (cle === this.cle) return; this.cle = cle;
    if (!this.pas || u) this.pas = pasPour(B - A, w, 6); const pas = this.pas, tete = h > 50 ? 25 : 20, pied = h > 50 ? 13 : 9; if (this.fixe !== !u || u) { [this.lo, this.hi] = bornesY(t, Math.max(0, A), Math.min(B, t.s)); this.fixe = !u; } const { lo, hi } = this, amp = h - tete - pied, Y = (s) => h - pied - (t.baseH(clamp(s, 0, t.s)) - lo) / (hi - lo) * amp;
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    const bloc = (a, b, c) => { const xa = X(a), xb = X(b); g.fillStyle = c; g.beginPath(); g.moveTo(xa, h); g.lineTo(xa, Y(a)); for (let x = xa + 3; x < xb; x += 3) g.lineTo(x, Y(a + (x - xa) / k)); g.lineTo(xb + 0.4, Y(b)); g.lineTo(xb + 0.4, h); g.fill(); };
    for (let i = Math.floor(Math.max(0, A) / pas); i * pas < B; i++) { const a = Math.max(i * pas, A, 0), b = Math.min((i + 1) * pas, B); if (b <= a) continue; let c = this.teintes.get(i * 1000 + pas); if (!c) { const p = slopeColor(pente(t, i * pas, Math.min((i + 1) * pas, t.s))); this.teintes.set(i * 1000 + pas, c = [p, melange(p, BLANC, 0.55)]); } if (a < max) bloc(a, Math.min(b, max), c[0]); if (b > max) bloc(Math.max(a, max), b, c[1]); }
    // crête : trait d'encre qui détache le profil du ciel
    g.strokeStyle = ENCRE; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); for (let x = X(Math.max(A, 0)); x <= w - m; x += 3) g.lineTo(x, Y(A + (x - m) / k)); g.stroke();
    if (col > A && col < B + 1) { const x = Math.min(X(col), w - m - 5), y = Y(col); g.fillStyle = BLANC; g.strokeStyle = ENCRE; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 5.500, y); g.lineTo(x - 5.500, y - 8); g.arc(x, y - 8, 5.500, Math.PI, 0); g.lineTo(x + 5.500, y); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#e8c33c'; g.beginPath(); g.arc(x, y - 8, 4.500, Math.PI, 0); g.fill(); }
    for (const p of this.bidons) if (p.s > A && p.s < B) { const x = X(p.s), y = Y(p.s) - 3, z = pris(p); g.beginPath(); g.moveTo(x, y - 12); g.bezierCurveTo(x, y - 12, x - 4.600, y - 6.400, x - 4.600, y - 3.900); g.arc(x, y - 3.900, 4.600, Math.PI, 0, true); g.bezierCurveTo(x + 4.600, y - 6.400, x, y - 12, x, y - 12); g.closePath(); g.lineWidth = 2.400; g.strokeStyle = z ? ENCRE : BLANC; g.fillStyle = z ? BLANC : '#d8382c'; if (z) { g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1; } else { g.stroke(); g.fill(); } }
    if (S.length > 1 && Math.abs(S[0] - S[1]) > 2) this.tete = S[0] > S[1] ? 0 : 1; for (let i = S.length - 1; i >= 0; i--) { // fanions : celui de tête flotte vers l'avant, l'autre vers l'arrière
      const x = clamp(X(S[i]), m, w - m), y = Y(S[i]), D = i === (this.tete ?? 1) ? 1 : -1, j = J[i], haut = y - tete + 1; g.globalAlpha = j.ko ? 0.55 : 1; g.fillStyle = ENCRE; g.fillRect(x - 1.250, haut, 2.500, tete - 1); g.beginPath(); if (S.length > 1) { const L = 17 * D, z = D < 0 && x < 20 ? -L : D > 0 && x > w - 20 ? -L : L; g.moveTo(x, haut); g.lineTo(x + z, haut); g.lineTo(x + z, haut + 15); g.lineTo(x, haut + 15); g.closePath(); g.fillStyle = j.couleur; g.strokeStyle = ENCRE; g.lineWidth = 2; g.fill(); g.stroke(); g.fillStyle = j.encre; g.font = '700 14px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.fillText(j.n, x + z / 2, haut + 12.400); } else { const z = x < 22 ? 1 : -1; g.moveTo(x, haut); g.lineTo(x + 19 * z, haut + 7); g.lineTo(x, haut + 14); g.closePath(); g.fillStyle = j.couleur; g.strokeStyle = ENCRE; g.lineWidth = 2; g.stroke(); g.fill(); } g.globalAlpha = 1;
    }
  }
}
