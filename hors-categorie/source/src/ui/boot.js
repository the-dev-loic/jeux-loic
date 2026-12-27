// Avant le jeu : les colonnes du titre se remplissent au rythme des modules réellement chargés. Aucune dépendance.
const LOURDS = { 'three.core.min.js': 9, 'three.module.min.js': 9, 'jeu.js': 55 }, ATTENDU = 9 + 9 + 42;       // poids total : trois gros fichiers, une quarantaine de petits
const charge = document.getElementById('charge'), depart = document.getElementById('depart'), vus = new Set(), lettres = [...document.querySelectorAll('.lettrage')].flatMap((s) => [[...s.querySelectorAll('.col')], [...s.querySelectorAll('.let')]]);
let poids = 0, fini = false;
export function avance(k) { for (const C of lettres) C.forEach((c, i) => c.classList.toggle('on', i < k * C.length)); if (!fini) charge.querySelector('b').textContent = Math.round(k * 100) + '\u00a0%'; }
function compte(L) { for (const e of L) { const n = e.name.split('/').pop().split('?')[0]; if (!/\.(js|woff2|css)$/.test(n) || vus.has(e.name)) continue; vus.add(e.name); poids += LOURDS[n] || 1; } if (!fini) avance(Math.min(0.96, poids / ATTENDU)); }
export function termine() { fini = true; avance(1); charge.hidden = true; }
/** Le jeu ne peut pas démarrer : dire pourquoi et quoi faire, à la place de la progression. */
function echec(txt) { fini = true; const b = document.createElement('button'); b.type = 'button'; b.className = 'carre long'; b.textContent = 'Recharger la page'; b.onclick = () => location.reload(); charge.hidden = false; charge.className = 'ouverture echec'; charge.replaceChildren(txt, b); }
try { compte(performance.getEntriesByType('resource')); new PerformanceObserver((l) => compte(l.getEntries())).observe({ type: 'resource', buffered: true }); } catch { /* pas de mesure : le titre reste affiché */ }
const raison = (e) => (/webgl|context/i.test(String(e?.message || e)) ? 'La 3D ne démarre pas. Active l’accélération graphique du navigateur, ou essaie une version récente de Chrome, Firefox ou Safari.' : 'Le jeu n’a pas pu démarrer. Recharge la page ; si rien ne change, essaie un autre navigateur.');
addEventListener('unhandledrejection', (e) => { if (!fini) { console.error(e.reason); echec(raison(e.reason)); } });
addEventListener('error', (e) => { if (!fini && (e.target === window || e.target?.tagName === 'SCRIPT')) echec(raison(e.error || e.message)); }, true);
