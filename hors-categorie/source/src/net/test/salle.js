// Fausse salle pour les essais : même interface que la capacité « room » (salons nommés, présence fusionnée et groupée
// à ~30 Hz, onPeers au plus une fois par image), avec latence, gigue et pertes d'états intermédiaires.
// Sert en node (temps virtuel) et dans Chrome (BroadcastChannel) : le transport et l'horloge sont fournis par l'appelant.
const NOM = /^[a-z0-9][a-z0-9_.-]{0,47}$/, CLE = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/;
const err = (code, message = code) => Object.assign(new Error(message), { code });
const gel = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(gel); Object.freeze(o); } return o; };

/** Retard d'un trajet : fond qui dérive et revient vers son plancher (~10 s), gigue, pics de 2 % ; borné ; livraison dans l'ordre. */
export class Trajet {
  constructor({ lat = [40, 200], perte = 0.05, hasard = Math.random, uniforme = false } = {}) { Object.assign(this, { lat, perte, hasard, uniforme }); this.base = 0.3; this.dernier = -1e9; }
  retard() {
    const [a, b] = this.lat, h = this.hasard; if (this.uniforme) return a + (b - a) * h();
    this.base = Math.min(0.8, Math.max(0, this.base * 0.99 + (h() - 0.5) * 0.1)); const pic = h() < 0.02 ? 0.4 : 0; return Math.min(b, a + (b - a) * (this.base + h() * 0.2 + pic));
  }
  /** Instant de livraison d'un message parti à t, ou null s'il est perdu. */
  arrivee(t, sacrifiable) { if (sacrifiable && this.hasard() < this.perte) return null; return (this.dernier = Math.max(this.dernier + 0.01, t + this.retard())); }
}

export class FausseSalle {
  /** o : { peer, mur() ms (Date.now), plus(fn, ms), image(fn), poster(msg), delaiJoin } */
  constructor(o) { this.o = { image: (f) => o.plus(f, 16), delaiJoin: 60, ...o }; this.S = new Map(); this.interdit = null; this.octets = { n: 0, max: 0, tot: 0 }; }
  async join(nom) {
    if (!NOM.test(nom)) throw err('invalid_argument'); await new Promise((r) => this.o.plus(r, this.o.delaiJoin)); if (this.interdit) throw err(this.interdit);
    let s = this.S.get(nom); if (!s) { s = new Salon(this, nom); this.S.set(nom, s); this.o.poster({ k: 'bonjour', nom, de: this.o.peer }); } return s.api;
  }
  // salle commune : tout le monde y est, avec les mêmes appels qu'un salon
  get commune() { let s = this.S.get('commune'); if (!s) { s = new Salon(this, 'commune'); this.S.set('commune', s); this.o.poster({ k: 'bonjour', nom: 'commune', de: this.o.peer }); } return s.api; }
  presence(p) { return this.commune.presence(p); }
  peers() { return this.commune.peers(); }
  onPeers(f, e) { return this.commune.onPeers(f, e); }
  connected() { return true; }
  onConnection(f) { this.o.plus(() => f(true), 1); return () => {}; }
  recevoir(m) { this.S.get(m.nom)?.recevoir(m); }
}
class Salon {
  constructor(salle, nom) {
    this.salle = salle; this.o = salle.o; this.nom = nom; this.moi = {}; this.P = new Map(); this.fns = []; this.vieux = new Map(); this.sale = false; this.dort = 0; this.fin = false; this.coupe = false;
    this.poser(this.o.peer, {}, true); const moi = this;
    this.api = {
      name: nom, connected: () => !this.fin && !this.coupe, onConnection: (f) => { this.o.plus(() => f(true), 1); return () => {}; }, on: () => () => {}, emit: async () => { throw err('not_permitted'); },
      async presence(p) {
        if (moi.fin) throw err('invalid_argument'); const n = { ...moi.moi }; for (const [k, v] of Object.entries(p)) { if (!CLE.test(k)) throw err('invalid_argument', 'clé ' + k); if (v === null) delete n[k]; else n[k] = v; }
        const j = JSON.stringify(n), t = new TextEncoder().encode(j).length; if (t > 4096) throw err('invalid_argument', 'trop gros'); const O = moi.salle.octets; O.n++; O.tot += t; O.max = Math.max(O.max, t); moi.moi = JSON.parse(j); moi.poser(moi.o.peer, moi.moi, true); moi.sale = true; moi.pousser();
      },
      peers: () => this.liste(), onPeers: (f) => { const e = { f }; this.fns.push(e); this.neuf = true; this.prevenir(); return () => { this.fns = this.fns.filter((x) => x !== e); }; },
      leave: async () => { if (this.fin) return; this.fin = true; this.fns = []; this.salle.S.delete(nom); this.o.poster({ k: 'adieu', nom, de: this.o.peer }); },
    };
  }
  poser(peer, presence, moi) { this.P.set(peer, Object.freeze({ peer, by: null, isMe: moi, sameTab: moi, kind: 'viewer', guest: false, presence: gel(presence), updatedAt: this.o.mur() })); this.cache = null; this.neuf = true; this.prevenir(); }
  liste() { return (this.cache ||= Object.freeze([...this.P.values()])); }
  prevenir() { if (this.tot || !this.fns.length) return; this.tot = true; this.o.image(() => { this.tot = false; if (!this.neuf || this.fin) return; this.neuf = false; const L = this.liste(), V = this.vieux; this.vieux = new Map(this.P); const d = { peers: L, joined: L.filter((p) => !V.has(p.peer)), left: [...V.values()].filter((p) => !this.P.has(p.peer)), updated: L.filter((p) => V.has(p.peer) && V.get(p.peer) !== p) }; for (const e of [...this.fns]) e.f(d); }); }
  pousser() { // envoi groupé : l'état entier, au plus toutes les 33 ms
    if (this.dort || this.fin) return; this.dort = 1; const go = () => { if (this.fin) return; if (!this.sale) { this.dort = 0; return; } this.sale = false; if (!this.coupe) this.o.poster({ k: 'etat', nom: this.nom, de: this.o.peer, p: this.moi }); this.o.plus(go, 33); }; this.o.plus(go, 1);
  }
  recevoir(m) {
    if (this.fin || this.coupe || m.de === this.o.peer) return; if (m.k === 'adieu') { this.P.delete(m.de); this.cache = null; this.neuf = true; this.prevenir(); return; }
    if (m.k === 'bonjour') { if (!this.P.has(m.de)) this.poser(m.de, {}, false); this.o.poster({ k: 'etat', nom: this.nom, de: this.o.peer, p: this.moi }); return; }
    if (m.k === 'etat') this.poser(m.de, m.p, false);
  }
}
