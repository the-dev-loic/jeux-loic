// La sauvegarde : un seul objet dans le navigateur, écrit à chaque tour. Une copie texte permet de changer d'appareil.
const CLE = 'tour-a-tour';
const vide = () => ({ v: 1, xp: 0, partie: null, enigmes: {}, jours: {}, vus: {}, vents: {}, tuto: 0, essais: 0, records: { rayon: 0, nuits: 0, gagnees: 0, tues: 0, parties: 0, large: 0, temps: 0 }, reglages: { effets: .8, musique: .5, vitesse: 1, encre: -1 }, gardien: 'nine', vent: 0 });
export let S = vide();
/** Une sauvegarde ne contient que des nombres, des oui/non et des mots simples : tout le reste est refusé, elle peut venir d'un texte collé. */
const MOT = /^[\p{L}\p{N} _:.,+×%'’!?()#-]{0,80}$/u;
export function saine(d, n = 0) {
  if (d === null || typeof d === 'boolean') return true; if (typeof d === 'number') return Number.isFinite(d); if (typeof d === 'string') return MOT.test(d); if (typeof d !== 'object' || n > 12) return false;
  if (Array.isArray(d)) return d.length < 5000 && d.every((x) => saine(x, n + 1)); return Object.keys(d).every((k) => MOT.test(k) && k !== '__proto__' && k !== 'constructor' && saine(d[k], n + 1));
}
const joindre = (d) => { const b = vide(); return { ...b, ...d, records: { ...b.records, ...d.records }, reglages: { ...b.reglages, ...d.reglages } }; };
export function charger() {
  try { const t = localStorage.getItem(CLE); if (t) { const d = JSON.parse(t); if (saine(d)) S = joindre(d); } } catch { /* stockage coupé : on joue sans mémoire */ }
  try { navigator.storage?.persist?.(); } catch { /* facultatif */ } return S;
}
export function sauver() { try { localStorage.setItem(CLE, JSON.stringify(S)); return true; } catch { return false; } }
export const vu = (k) => { if (!S.vus[k]) { S.vus[k] = 1; return true; } return false; };
/** Copie texte, courte et vérifiable : « TAT1. » + contenu + contrôle. */
const controle = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
export function exporter() { const s = btoa(unescape(encodeURIComponent(JSON.stringify(S)))); return `TAT1.${s}.${controle(s)}`; }
export function importer(t) {
  const m = /^\s*TAT1\.([A-Za-z0-9+/=]+)\.([a-z0-9]+)\s*$/.exec(t); if (!m || controle(m[1]) !== m[2]) return false;
  try { const d = JSON.parse(decodeURIComponent(escape(atob(m[1])))); if (!d || d.v !== 1 || typeof d.xp !== 'number' || !saine(d)) return false; S = joindre(d); return sauver(); } catch { return false; }
}
