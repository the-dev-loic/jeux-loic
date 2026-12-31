// Les règles d'une nuit, sans affichage. Tout l'état est dans l'objet (JSON), les méthodes sont à côté : on peut l'enregistrer à chaque tour,
// le copier pour prévoir un coup, ou le faire jouer par un robot. Les fonctions qui jouent remplissent ev, la liste de ce qu'il faut montrer.
import { entier, parmi } from './alea.js';
import { CASES, estArt } from './cases.js';
import { MONSTRES } from './monstres.js';
import { TROUVAILLES } from './trouvailles.js';
import { GARDIENS } from './gardiens.js';
import { maree } from './mers.js';

export const VOIES = 5, NB = 7, LOIN = 5;
const MULTI = new Set(['fois', 'couronne', 'digue', 'rempart', 'pair', 'arc', 'foyer', 'fusee']);
const TROP = 9e14;

export class Nuit {
  constructor(d) {
    Object.assign(this, { alea: 1, tour: 0, unite: 6, n: 1, lampe: 3, cransBase: 3, crans: 3, vitres: 20, vitresMax: 20, gagnes: 0, tues: 0, cassees: 0, record: 0,
      bandes: [], r0: [], monstres: [], file: [], trouvailles: [], gardien: null, charge: 0, actif: 0, ids: 0, bonus: 0,
      eteintes: {}, taches: {}, piles: {}, fusees: {}, des: {}, tetes: [], corne: 0, secours: 0, enigme: 0, limite: 0, fini: null }, d);
  }
  static depuis(d) { return new Nuit(typeof d === 'string' ? JSON.parse(d) : JSON.parse(JSON.stringify(d))); }
  copie() { return Nuit.depuis(this); }
  a(k) { return this.trouvailles.includes(k); }

  // ---------- la tour
  /** Rang, dans la bande i, de la case qui est devant la voie v (-1 et 5 : les deux bouts qui dépassent). */
  vue(i, v) { return (v + 1 - this.bandes[i].r + 14) % NB; }
  cle(i, j) { return i + ':' + j; }
  vive(i, j) { const c = i + ':' + j; return !(this.eteintes[c] >= this.tour) && !this.taches[c]; }
  tenue(i) { return this.monstres.some((m) => m.tient === i); }
  /** Ce que coûte la position actuelle de la bande i : l'écart avec le début du tour, dans le sens le plus court. */
  cout(i) {
    let d = (this.bandes[i].r - this.r0[i] + 14) % NB; d = Math.min(d, NB - d);
    if (!d || this.actif && this.gardien === 'ugo' || i === 0 && this.a('huile')) return 0;
    if (i === this.bandes.length - 1 && this.a('girouette')) d--;
    if (this.bandes[i].c.some((t) => t && t.k === 'ancre')) d *= 2;
    return this.a('ecluse') ? Math.min(d, 2) : d;
  }
  depense() { let s = 0; for (let i = 0; i < this.bandes.length; i++) s += this.cout(i); return s; }
  reste() { return this.crans - this.depense(); }
  /** Place la bande i à la rotation r si les crans suffisent. */
  tourner(i, r) {
    r = ((r % NB) + NB) % NB; const b = this.bandes[i], avant = b.r;
    if (r === avant) return true;
    if (this.tenue(i)) return false;
    b.r = r; if (this.reste() < 0) { b.r = avant; return false; }
    return true;
  }
  remettre() { this.bandes.forEach((b, i) => { b.r = this.r0[i]; }); }

  // ---------- la mer
  largeur(m) { return MONSTRES[m.k].l || 1; }
  dans(m, v) { return v >= m.voie && v < m.voie + this.largeur(m); }
  file_(v) { return this.monstres.filter((m) => this.dans(m, v)).sort((a, b) => a.pas - b.pas); }
  premier(v) { let r = null; for (const m of this.monstres) if (this.dans(m, v) && (!r || m.pas < r.pas)) r = m; return r; }
  /** Une place est libre si aucun monstre ne l'occupe ; un chef large tient aussi le rang derrière lui. */
  libre(v, pas, sauf) { return v >= 0 && v < VOIES && !this.monstres.some((m) => m !== sauf && (m.pas === pas || m.pas + 1 === pas && MONSTRES[m.k].l > 1) && this.dans(m, v)); }
  voiesPrises() { let s = 0; for (let v = 0; v < VOIES; v++) if (this.premier(v)) s++; return s; }

  // ---------- la lumière
  /** Puissance de chaque voie, étape par étape, sans rien changer à la partie. */
  calcul() {
    const T = this.trouvailles.map((k) => TROUVAILLES[k]), G = GARDIENS[this.gardien], poli = this.a('poli'), presse = this.a('presse'), L = [], n = this.bandes.length;
    if (G) T.push(G);
    let vues = null; const e = this;
    const visibles = () => vues ||= this.bandes.flatMap((b, i) => [0, 1, 2, 3, 4].map((v) => { const j = this.vue(i, v), t = b.c[j]; return t && this.vive(i, j) ? t : null; }));
    for (let v = 0; v < VOIES; v++) {
      const vise = this.premier(v), m = {}, pile = this.bandes.map((b, i) => { const j = this.vue(i, v), t = b.c[j]; return t && this.vive(i, j) ? { i, j, t, art: estArt(t) } : null; });
      const nf = presse ? pile.filter((c) => c && c.t.k === 'fois').length : 0;
      let base = this.lampe; for (const t of T) if (t.base) base += t.base(this, v);
      let p = base, somme = base, loupe = 1, prec = { k: 'plus', v: this.lampe }; const etapes = [];
      const c = { e, voie: v, i: 0, j: 0, distance: () => vise ? vise.pas : 0, vues: (k) => visibles().filter((t) => t && t.k === k).length, vides: () => visibles().filter((t) => !t).length,
        sortes: () => new Set(pile.filter(Boolean).map((x) => x.t.k)).size, de: (max) => this.valeurDe(c.i, c.j, max),
        voisines: () => { const b = this.bandes[c.i].c; return [b[(c.j + 1) % NB], b[(c.j + NB - 1) % NB]].reduce((s, t) => s + (t && t.k === 'plus' ? t.v + (poli ? 1 : 0) : 0), 0); } };
      const faire = (k, val) => { if (k === 'loupe') { loupe = val; return; } const avant = p; p = Math.min(TROP, Math.floor(CASES[k].op(p, val, c, m))); if (!MULTI.has(k)) somme += p - avant; };
      for (let i = 0; i < n; i++) {
        const q = pile[i]; if (!q) { etapes.push({ i, p, vide: 1 }); prec = null; continue; }
        c.i = q.i; c.j = q.j; const avant = p; let k = q.t.k, val = q.t.v;
        if (k === 'plus' && poli) val++; if (k === 'fois' && nf >= 2) val++;
        if (loupe > 1) { val *= loupe; loupe = 1; }
        if (k === 'miroir') { if (prec) faire(prec.k, prec.v); if (val) { p += val; somme += val; } if (prec) { k = prec.k; val = prec.v; } else k = val ? 'plus' : ''; } else faire(k, val);
        prec = k ? { k, v: val } : null; etapes.push({ i, j: q.j, k: q.t.k, p, avant, fois: MULTI.has(k) });
      }
      const x = { pile, m, vise }, haut = p; for (const t of T) if (t.fin) p = Math.min(TROP, Math.floor(t.fin(p, this, v, x)));
      if (this.actif && this.gardien === 'nine') p *= 2;
      L.push({ v, base, etapes, haut, p, somme, m, vise: vise ? vise.id : 0 });
    }
    const brut = L.map((l) => l.p);
    L.forEach((l, v) => { if (l.m.prisme) for (const w of [v - 1, v + 1]) if (L[w]) L[w].p += Math.floor(brut[v] * l.m.prisme / 100); });
    if (this.actif && this.gardien === 'iris') { const max = Math.max(...L.map((l) => l.p)); for (const l of L) l.p = max; }
    for (const m of this.monstres) if (m.ombre >= 0) { L[m.ombre].p = 0; L[m.ombre].ombre = 1; }
    return L;
  }
  valeurDe(i, j, max) { const c = this.cle(i, j), f = this.des[c] ??= entier(this, 0, 999) / 1000; const min = this.a('fetiche') ? Math.ceil(max / 2) : 1; return min + Math.floor(f * (max - min + 1)); }

  /** Les rayons partent. Renvoie ce qui s'est passé. */
  tirer(ev = []) {
    const L = this.calcul(); ev.push({ t: 'charge', L });
    const attires = this.monstres.filter((m) => m.k === 'nautile');
    for (const l of L) {
      this.record = Math.max(this.record, l.p); if (l.p <= 0) { ev.push({ t: 'rayon', v: l.v, p: 0, fin: null }); this.piles_(l.m, false); continue; }
      const n = attires.find((m) => m.pv > 0 && m.voie === l.v) ? null : attires.find((m) => m.pv > 0 && Math.abs(m.voie - l.v) === 1);
      const e1 = []; const touche = this.frapper(l.v, l.p, l, e1, n ? [n] : null);
      ev.push({ t: 'rayon', v: l.v, p: l.p, vers: n ? n.id : 0 }, ...e1);
      if (touche) { for (const [i, j] of l.m.dynamos || []) this.bandes[i].c[j].v++; for (const [i, j] of l.m.fusees || []) { this.fusees[this.cle(i, j)] = 1; ev.push({ t: 'fusee', i, j }); } }
      this.piles_(l.m, touche);
    }
    return ev;
  }
  piles_(m, touche) { for (const [i, j] of m.piles || []) { const c = this.cle(i, j); if (touche) delete this.piles[c]; else this.piles[c] = (this.piles[c] || 0) + 1; } }

  frapper(v, p, l, ev, cibles, rebond) {
    const M = l.m; let reste = p, touche = 0, tue = 0;
    for (const m of cibles || this.file_(v)) {
      if (m.pv <= 0) continue; if (reste <= 0) break;
      if (m.k === 'raie' && touche) continue;
      touche++;
      if (m.coque) { m.coque = 0; ev.push({ t: 'coque', id: m.id, v }); reste = 0; break; }
      if (m.faible !== undefined && v - m.voie !== m.faible) { ev.push({ t: 'carapace', id: m.id, v }); reste = 0; break; }
      const arm = !m.arm || M.perce ? 0 : this.a('marteau') ? Math.ceil(m.arm / 2) : m.arm, mult = this.a('glacier') && m.gele === this.tour - 1 ? 2 : 1;
      const d = ((m.k === 'homard' ? Math.min(reste, l.somme) : reste) - arm) * mult;
      if (d <= 0) { ev.push({ t: 'carapace', id: m.id, v }); reste = 0; break; }
      if (d >= m.pv) {
        reste = this.gardien === 'solveig' ? reste : Math.floor((d - m.pv) / mult); if (m.k === 'homard') reste = Math.max(reste, 0);
        this.tuer(m, ev, v, M); tue++;
      } else {
        m.pv -= d; reste = 0; ev.push({ t: 'touche', id: m.id, v, d, pv: m.pv }); const chef = MONSTRES[m.k].chef;
        if (M.feu) { m.feu = Math.max(m.feu || 0, Math.max(1, Math.ceil(d * (this.a('pelle') ? .5 : .25)))); ev.push({ t: 'feu', id: m.id, f: m.feu }); }
        if (M.gel && !chef) this.geler(m, ev);
        const pousse = (M.pousse || 0) + (this.actif && this.gardien === 'solveig' ? 2 : 0); if (pousse && !chef) this.pousser(m, pousse, ev);
        if (m.pv > 0) MONSTRES[m.k].touche?.(this, m, ev);
        if (m.pv <= 0 && this.monstres.includes(m)) this.tuer(m, ev, v, M);
      }
    }
    if (tue && reste > 0 && !rebond && this.a('ricochet')) for (const w of [v - 1, v + 1]) if (w >= 0 && w < VOIES && this.premier(w)) { ev.push({ t: 'ricochet', v, w, p: reste }); this.frapper(w, reste, l, ev, null, true); }
    return touche;
  }
  geler(m, ev) { m.gel = 1; m.gele = this.tour; ev.push({ t: 'gel', id: m.id }); if (this.gardien === 'yuna') { m.pv -= Math.max(1, Math.ceil(m.max / 4)); if (m.pv <= 0) this.tuer(m, ev, m.voie, {}); else ev.push({ t: 'touche', id: m.id, v: m.voie, d: 0, pv: m.pv }); } }
  pousser(m, n, ev) {
    let f = 0; while (n-- > 0 && m.pas < LOIN && this.libre(m.voie, m.pas + 1, m)) { m.pas++; f++; } if (!f) return;
    ev.push({ t: 'pousse', id: m.id, pas: m.pas });
    if (this.a('debout')) { m.pv -= Math.max(1, Math.ceil(m.max / 4)); if (m.pv <= 0) this.tuer(m, ev, m.voie, {}); else ev.push({ t: 'touche', id: m.id, v: m.voie, d: 0, pv: m.pv }); }
  }
  tuer(m, ev, v, M) {
    m.pv = 0; const i = this.monstres.indexOf(m); if (i < 0) return; this.monstres.splice(i, 1); this.tues++; const d = MONSTRES[m.k], pv = GARDIENS[this.gardien]?.pouvoir;
    ev.push({ t: 'mort', id: m.id, k: m.k, v, chef: d.chef || 0 }); if (this.infini) { const pts = 10 + 2 * this.tour; this.score = (this.score || 0) + pts; ev.push({ t: 'points', n: pts, id: m.id, voie: m.voie, pas: m.pas }); } if (pv && !this.enigme) this.charge = Math.min(pv.charge, this.charge + (d.chef ? 3 : 1));
    if (!this.enigme && !this.infini) { const or = (d.or ?? (d.chef ? 0 : 1)) + (M.or || 0) + (this.actif && this.gardien === 'mouette' ? 4 : 0); if (or) this.gagner(or, ev, m); }
    if (M.soin) this.reparer(M.soin, ev); if (M.cran) this.bonus += M.cran;
    d.mort?.(this, m, ev); for (const k of this.trouvailles) TROUVAILLES[k].mort?.(this, m, ev); GARDIENS[this.gardien]?.mort?.(this, m, ev);
    if (m.k === 'tete' && this.monstres.some((x) => x.k === 'tete')) this.tetes.push({ voie: m.voie, pas: m.pas, t: this.tour + 2, pv: Math.ceil(m.max / 2), max: m.max });
  }
  gagner(n, ev, m) { if (this.enigme || this.infini) return; this.gagnes += n; ev.push({ t: 'eclat', n, id: m ? m.id : 0, voie: m ? m.voie : 2, pas: m ? m.pas : 1 }); }
  reparer(n, ev) { const a = Math.min(n, this.vitresMax - this.vitres); if (a > 0) { this.vitres += a; ev.push({ t: 'repare', n: a }); } }
  casser(n, ev, m) {
    if (this.actif && this.gardien === 'basile') { ev.push({ t: 'pare', id: m.id }); return; }
    if (this.a('briselames')) n = Math.max(1, n - 1); this.vitres -= n; this.cassees += n;
    if (this.vitres <= 0 && this.a('secours') && !this.secours) { this.secours = 1; this.vitres = 1; ev.push({ t: 'secours' }); }
    ev.push({ t: 'vitre', n, id: m.id, vitres: Math.max(0, this.vitres) });
  }

  // ---------- les monstres répondent
  repondre(ev = []) {
    ev.push({ t: 'reponse' });
    if (!this.monstres.length && !this.file.length) { this.fini = 'gagne'; return ev; }
    for (const m of [...this.monstres]) if (m.feu) { m.pv -= m.feu; ev.push({ t: 'brule', id: m.id, d: m.feu, pv: Math.max(0, m.pv) }); if (m.pv <= 0) this.tuer(m, ev, m.voie, {}); }
    for (const m of [...this.monstres]) if (m.pv > 0) MONSTRES[m.k].tour?.(this, m, ev);
    if (this.actif && this.gardien === 'marcel') for (const m of [...this.monstres].sort((a, b) => b.pas - a.pas)) if (!MONSTRES[m.k].chef) this.pousser(m, 1, ev);
    const fige = this.actif && this.gardien === 'yuna' || this.a('retard') && this.tour % 4 === 0;
    const l = [...this.monstres].sort((a, b) => a.pas - b.pas || a.voie - b.voie), bouge = [];
    for (const m of l) {
      if (m.pv <= 0) continue; m.age = (m.age || 0) + 1; if (m.gel) { m.gel = 0; continue; } if (fige) continue;
      const d = MONSTRES[m.k]; if (m.age % (m.tous || d.tous || 1)) continue;
      const de = [m.voie, m.pas]; for (let s = d.pas || 1; s-- && this.monstres.includes(m) && !this.avancer(m, d, ev, bouge);); if (this.monstres.includes(m) && (m.pas !== de[1] || m.voie !== de[0])) bouge.push([m.id, m.voie, m.pas]);
      if (this.vitres <= 0) break;
    }
    if (bouge.length) ev.push({ t: 'avance', l: bouge });
    if (this.vitres <= 0) { this.fini = 'perdu'; return ev; }
    if (!this.monstres.length && !this.file.length) { this.fini = 'gagne'; return ev; }
    if (this.enigme && (this.tour >= this.limite || this.cassees)) { this.fini = 'perdu'; return ev; }
    this.nouveauTour(ev); return ev;
  }
  /** Un pas. Renvoie vrai si le monstre doit s'arrêter là. */
  avancer(m, d, ev) {
    if (d.fuite) { if (m.pas >= LOIN) { this.monstres.splice(this.monstres.indexOf(m), 1); ev.push({ t: 'fuit', id: m.id }); return true; } if (!this.libre(m.voie, m.pas + 1, m)) return true; m.pas++; return false; }
    if (d.arret && m.pas <= d.arret || d.chef && m.pas === 1) { ev.push({ t: 'frappe', id: m.id }); this.casser(d.atq, ev, m); return true; }
    let v = m.voie; if (d.sens) { if (v + m.sens < 0 || v + m.sens >= VOIES) m.sens = -m.sens; if (m.pas > 1 && this.libre(v + m.sens, m.pas - 1, m)) v += m.sens; }
    if (m.pas === 1) {
      if (this.a('corne') && !this.corne) { this.corne = 1; let c = 3; while (c > 1 && !this.libre(m.voie, c, m)) c--; m.pas = c; ev.push({ t: 'pousse', id: m.id, pas: c, corne: 1 }); return true; }
      this.monstres.splice(this.monstres.indexOf(m), 1); ev.push({ t: 'choc', id: m.id, voie: m.voie }); if (d.atq) this.casser(d.atq, ev, m); d.mort?.(this, m, ev); return true;
    }
    for (let w = v; w < v + (d.l || 1); w++) if (!this.libre(w, m.pas - 1, m)) return true;
    m.voie = v; m.pas--; return false;
  }

  // ---------- un nouveau tour
  naitre(k, voie, pas, ev, plus = {}) {
    const d = MONSTRES[k], pv = Math.max(1, Math.round(d.pv * this.unite)), m = { id: ++this.ids, k, voie, pas, pv, max: pv, age: 0 };
    if (d.arm) m.arm = Math.max(1, Math.round(d.arm * this.unite)); if (d.sens) m.sens = voie === 0 ? 1 : voie === 4 ? -1 : entier(this, 0, 1) ? 1 : -1;
    Object.assign(m, plus); if (plus.pv && !plus.max) m.max = plus.pv; this.monstres.push(m); d.naitre?.(this, m); ev.push({ t: 'naissance', id: m.id, m: { ...m } }); return m;
  }
  pondre(k, ev, de) { const l = []; for (let p = Math.max(1, de.pas - 1); p >= 1 && !l.length; p--) for (let v = 0; v < VOIES; v++) if (this.libre(v, p)) l.push([v, p]); if (l.length) { const [v, p] = parmi(this, l); this.naitre(k, v, p, ev); } }
  /** Où faire entrer un monstre prévu dans la voie v : au large, sinon juste devant, sinon à côté. */
  place(v, l = 1) {
    if (l > 1) return Array.from({ length: l }, (_, i) => v + i).every((w) => this.libre(w, LOIN)) ? [v, LOIN] : null;
    for (const [w, p] of [[v, LOIN], [v - 1, LOIN], [v + 1, LOIN], [v, LOIN - 1], [v - 1, LOIN - 1], [v + 1, LOIN - 1], [v - 2, LOIN], [v + 2, LOIN]]) if (this.libre(w, p)) return [w, p];
    return null;
  }
  /** La place voulue si elle est libre, sinon la plus proche au même rang, puis plus au large. */
  pres(v, pas) { for (let p = pas; p <= LOIN; p++) for (const w of [0, -1, 1, -2, 2, -3, 3, -4, 4]) if (this.libre(v + w, p)) return [v + w, p]; return null; }
  nouveauTour(ev = []) {
    this.tour++; const suite = [];
    if (this.infini) { const I = this.infini; while ((I.fait || 0) < this.tour + 1) { I.fait = (I.fait || 0) + 1; this.file.push(...maree(this, { mer: I.mer, t: I.fait, force: I.force })); } if (this.tour > 1) this.unite = Math.round(I.base * (1 + I.pente * this.tour) ** 1.35); }
    for (const f of this.file) {
      if (f.t > this.tour) { suite.push(f); continue; }
      const d = MONSTRES[f.k], p = f.pas ? this.pres(f.v, f.pas) : this.place(f.v, d.l); if (!p) { suite.push({ ...f, t: this.tour + 1 }); continue; }
      this.naitre(f.k, p[0], p[1], ev, f.plus || {});
    }
    this.file = suite;
    this.tetes = this.tetes.filter((r) => { if (!this.monstres.some((m) => m.k === 'tete')) return false; if (r.t > this.tour || !this.libre(r.voie, r.pas)) return true; this.naitre('tete', r.voie, r.pas, ev, { pv: r.pv, max: r.max }); return false; });
    for (const k in this.eteintes) if (this.eteintes[k] < this.tour) delete this.eteintes[k];
    this.des = {}; this.actif = 0; this.r0 = this.bandes.map((b) => b.r);
    this.crans = this.cransBase + this.bonus; this.bonus = 0; for (const k of this.trouvailles) this.crans += TROUVAILLES[k].crans?.(this) || 0;
    this.bandes.forEach((b, i) => b.c.forEach((t, j) => { if (t && t.k === 'de') this.valeurDe(i, j, 1); }));
    ev.push({ t: 'tour', n: this.tour }); return ev;
  }
  /** Active la manœuvre du gardien pour ce tour (ou l'annule tant que rien n'est tiré). */
  manoeuvre() {
    const p = GARDIENS[this.gardien]?.pouvoir; if (!p) return false;
    if (this.actif) { this.actif = 0; if (this.gardien === 'ugo' && this.reste() < 0) this.remettre(); return true; }
    if (this.charge < p.charge) return false; this.actif = 1; return true;
  }
  /** Un tour complet. */
  jouer(ev = []) { if (this.actif) this.charge = 0; this.tirer(ev); this.repondre(ev); return ev; }
  /** Ce qui se passerait si on allumait maintenant : vies restantes de chaque monstre touché, vitres perdues. */
  prevoir() {
    const c = this.copie(), ev = [], vies = {}; const L = c.tirer(ev)[0].L; for (const m of this.monstres) { const x = c.monstres.find((y) => y.id === m.id); vies[m.id] = x ? x.pv : 0; }
    const avant = c.vitres, e2 = []; if (!c.fini) c.repondre(e2); return { L, vies, vitres: c.vitres - this.vitres, coups: e2.filter((x) => x.t === 'vitre').map((x) => x.id), avant };
  }
}
/** Commence une nuit : premier tour, premiers monstres. */
export function commencer(d) { const e = new Nuit(d); e.bandes = JSON.parse(JSON.stringify(e.bandes)); e.r0 = e.bandes.map((b) => b.r); const ev = []; e.nouveauTour(ev); return e; }
