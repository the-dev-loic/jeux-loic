// Salle commune par WebSocket, servie par serveur.mjs. Même interface que ce qu'attend coop.js :
// presence(patch) fusionne et partage mon état, peers() rend tout le monde, onPeers(fn) prévient des changements.
const gele = (o) => Object.freeze(o);
/** Ouvre la liaison ; null si la page est ouverte depuis le disque ou si le serveur ne répond pas. */
export function relais(adresse = typeof location === 'undefined' || !/^https?:$/.test(location.protocol) ? null : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/cordee`) {
  if (!adresse || typeof WebSocket === 'undefined') return Promise.resolve(null);
  const moi = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 8); return new Promise((ok) => { const S = new Salle(adresse, moi, () => ok(S), () => ok(null)); });
}
class Salle {
  constructor(adresse, moi, ouvert, rate) { Object.assign(this, { adresse, moi, ouvert, rate }); this.P = new Map(); this.etat = {}; this.fns = new Set(); this.liens = new Set(); this.ws = null; this.essais = 0; this.poser(moi, {}); this.relier(); }
  relier() {
    let ws; try { ws = new WebSocket(`${this.adresse}?id=${this.moi}`); } catch { return this.echec(); } this.ws = ws; const garde = setTimeout(() => ws.readyState !== 1 && ws.close(), 4000);
    ws.onopen = () => { clearTimeout(garde); this.essais = 0; this.ouvert?.(); this.ouvert = this.rate = null; this.sale = true; this.pousser(); this.dire(true); };
    ws.onmessage = ({ data }) => { let m; try { m = JSON.parse(data); } catch { return; } if (m.adieu) { if (this.P.delete(m.adieu)) this.change(); } else if (typeof m.de === 'string' && m.de !== this.moi && m.p && typeof m.p === 'object') this.poser(m.de, m.p); };
    ws.onclose = () => { clearTimeout(garde); if (this.ws !== ws) return; this.ws = null; this.dire(false); this.echec(); };
  }
  echec() { if (this.rate) { this.rate(); this.rate = this.ouvert = null; return; } setTimeout(() => this.relier(), Math.min(4000, 400 * 2 ** this.essais++)); }   // premier essai manqué = pas de serveur ; ensuite on se reconnecte
  dire(b) { for (const f of this.liens) f(b); }
  poser(id, presence) { this.P.set(id, gele({ peer: id, by: null, isMe: id === this.moi, sameTab: id === this.moi, kind: 'viewer', guest: false, presence: gele({ ...presence }), updatedAt: Date.now() })); this.change(); }
  change() { this.L = null; if (this.attend || !this.fns.size) return; this.attend = true; setTimeout(() => { this.attend = false; for (const f of [...this.fns]) f({ peers: this.peers() }); }, 8); }
  /** Envoi groupé : mon état entier, au plus toutes les 33 ms ; les états intermédiaires peuvent sauter. */
  pousser() { if (this.dort) return; const go = () => { this.dort = null; if (!this.sale || this.ws?.readyState !== 1) return; if (this.ws.bufferedAmount < 16384) { this.sale = false; this.ws.send(JSON.stringify(this.etat)); } this.dort = setTimeout(go, 33); }; this.dort = setTimeout(go, 1); }
  /* --- interface --- */
  async presence(o) { const n = { ...this.etat }; for (const k in o) if (o[k] === null) delete n[k]; else n[k] = o[k]; this.etat = n; this.poser(this.moi, n); this.sale = true; this.pousser(); }
  peers() { return (this.L ||= gele([...this.P.values()])); }
  onPeers(f) { this.fns.add(f); this.change(); return () => this.fns.delete(f); }
  connected() { return this.ws?.readyState === 1; }
  onConnection(f) { this.liens.add(f); setTimeout(() => f(this.connected()), 0); return () => this.liens.delete(f); }
}
