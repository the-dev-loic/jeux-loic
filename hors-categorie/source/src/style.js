// Style d'un véhicule : couleurs, enjoliveurs, accessoires. Purement visuel, et valable pour n'importe quel véhicule :
// les points de pose sont cherchés sur la carrosserie elle-même. Un style s'écrit en 6 signes (base 36), un par rubrique ; 0 = d'origine.
export const TEINTES = [['Coquelicot', '#d8382f'], ['Abricot', '#ee8434'], ['Genêt', '#f3bf2f'], ['Pré', '#6aa544'], ['Sapin', '#1f6e58'], ['Lagon', '#2fa8a5'], ['Ciel', '#6fbfe3'], ['Gentiane', '#2b5cc4'], ['Myrtille', '#59399c'], ['Bruyère', '#cf4f8d'], ['Noisette', '#8a5638'], ['Neige', '#f6f0e2']].map(([nom, c]) => ({ nom, c, prix: 0 }));
const objet = (nom, prix) => ({ nom, prix });
export const RUBRIQUES = [
  { id: 'main', nom: 'Peinture', vide: 'De la robe', L: TEINTES }, { id: 'accent', nom: 'Accent', vide: 'De la robe', L: TEINTES },
  { id: 'roues', nom: 'Roues', vide: 'D’origine', L: [objet('Cible', 15), objet('Rose des vents', 25), objet('Edelweiss', 40), objet('Pointe', 60)] },
  { id: 'toit', nom: 'Toit', vide: 'Rien', L: [objet('Fanion', 10), objet('Antenne à pompon', 20), objet('Girouette', 45)] },
  { id: 'arriere', nom: 'Arrière', vide: 'Rien', L: [objet('Grelots', 20), objet('Skis', 30), objet('Malles', 40)] },
  { id: 'avant', nom: 'Avant', vide: 'Rien', L: [objet('Plaque fleurie', 15), objet('Corne', 50)] },
];
export const NU = '0'.repeat(RUBRIQUES.length);
/** Texte quelconque (sauvegarde, réseau) → un index sûr par rubrique. Le moindre signe douteux rend le style d'origine. */
export function lireStyle(s) { if (typeof s !== 'string' || !/^[0-9a-z]{6}$/.test(s)) return RUBRIQUES.map(() => 0); const I = [...s].map((c) => parseInt(c, 36)); return I.every((n, k) => n <= RUBRIQUES[k].L.length) ? I : RUBRIQUES.map(() => 0); }
export const ecrireStyle = (I) => I.map((n) => n.toString(36)).join('');
export const styleSur = (s) => ecrireStyle(lireStyle(s));
export const change = (s, k, n) => { const I = lireStyle(s); I[k] = n; return ecrireStyle(I); };
/** Look complet passé à `build` : la robe (avec ses clés propres), les couleurs choisies par-dessus, et le style. */
export function look(car, color = 0, style = NU) { const R = car?.colors?.[color | 0] || car?.colors?.[0] || {}, I = lireStyle(style), l = { ...R }; if (I[0]) l.main = TEINTES[I[0] - 1].c; if (I[1]) l.accent = TEINTES[I[1] - 1].c; if (I.some((n, k) => k > 1 && n)) l.pose = I; return l; }

/* ---------- pose ---------- */
const SOMBRE = '#2b2438', CLAIR = '#fbf3df', OR = '#f0b52f', BOIS = '#9c6236';
/** Éventail de facettes autour d'une pointe (enjoliveurs) : n rayons, r(i) = rayon, c(i) = couleur. ≤ n triangles. */
function eventail(THREE, n, z0, z1, r, c, sens) {
  const p = [], q = [], C = new THREE.Color(), at = (i) => { const a = i / n * Math.PI * 2; return [Math.cos(a) * r(i % n), Math.sin(a) * r(i % n), z0 * sens]; };
  for (let i = 0; i < n; i++) { const A = at(i), B = at(i + 1); p.push(0, 0, z1 * sens, ...(sens > 0 ? [...A, ...B] : [...B, ...A])); C.set(c(i)); for (let k = 0; k < 3; k++) q.push(C.r, C.g, C.b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(q, 3)); g.computeVertexNormals(); return g;
}
function enjoliveur(THREE, k, R, z, sens, l) {
  const E = (n, a, b, r, c) => eventail(THREE, n, z + a, z + b, r, c, sens), plat = (r, c, a) => E(10, a, a + 0.012, () => r, () => c);
  if (k === 1) return [plat(R, l.main, 0.005), plat(R * 0.68, CLAIR, 0.02), plat(R * 0.34, l.accent, 0.035)];
  if (k === 2) return [plat(R, SOMBRE, 0.005), E(16, 0.012, 0.06, (i) => R * (i % 2 ? 0.3 : i % 4 ? 0.66 : 0.98), (i) => (i % 2 ? l.accent : CLAIR))];
  if (k === 3) return [plat(R, l.main, 0.005), E(14, 0.012, 0.045, (i) => R * (i % 2 ? 0.94 : 0.36), () => CLAIR), E(6, 0.05, 0.065, () => R * 0.26, () => OR)];
  return [plat(R, SOMBRE, 0.005), E(8, 0.01, 0.17, () => R * 0.72, (i) => (i % 2 ? l.main : l.accent))];
}
/** Ajoute des facettes à un maillage à couleurs de sommets : aucun appel de dessin en plus. */
function greffer(THREE, mesh, G) {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry, n = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const A = [g, ...G].map((x) => x.attributes[k].array), o = new Float32Array(A.reduce((s, x) => s + x.length, 0)); let i = 0; for (const a of A) { o.set(a, i); i += a.length; } n.setAttribute(k, new THREE.BufferAttribute(o, 3)); } n.computeBoundingSphere(); mesh.geometry = n;
}
const sommets = (o) => o.geometry?.attributes?.position?.count || 0;
const plusGros = (racine, sauf) => { let m = null; const f = (o) => { if (sauf.has(o)) return; if (o.isMesh && o.geometry.attributes.color && sommets(o) > sommets(m || {})) m = o; o.children.forEach(f); }; f(racine); return m; };

/** Pose roues et accessoires sur un modèle fraîchement construit (m = {body, wheels}). */
export function appliquer(kit, m, spec, l) {
  if (!l.pose) return; const { THREE } = kit, [, , roues, toit, arriere, avant] = l.pose, L = { main: l.main || '#d8382f', accent: l.accent || OR }, W = m.wheels || [], sauf = new Set(W);
  if (roues) W.forEach((w, i) => {
    const q = plusGros(w, new Set()), s = spec.wheels[i]; if (!q || !s) return; w.updateMatrixWorld(true); const P = q.geometry.attributes.position, R = s.r * 0.56;
    for (const sens of Math.abs(s.pos[2]) < 0.05 ? [1, -1] : [Math.sign(s.pos[2])]) { let z = 0; for (let k = 0; k < P.count; k++) if (Math.hypot(P.getX(k), P.getY(k)) < R) z = Math.max(z, P.getZ(k) * sens); greffer(THREE, q, enjoliveur(THREE, roues, R, z || s.w / 2, sens, L)); }
  });
  if (!toit && !arriere && !avant) return; m.body.updateMatrixWorld(true); const caisse = plusGros(m.body, sauf); if (!caisse) return;
  const ray = new THREE.Raycaster(), inv = m.body.matrixWorld.clone().invert(), tire = (x, y, z, dx, dy) => { ray.set(new THREE.Vector3(x, y, z).applyMatrix4(m.body.matrixWorld), new THREE.Vector3(dx, dy, 0)); const t = ray.intersectObject(caisse, false)[0]; return t ? t.point.applyMatrix4(inv) : null; };
  const B = new THREE.Box3().setFromObject(caisse), T = spec.head?.c || [0, 1, 0], ar = spec.hitch?.rear || [B.min.x, 0, 0], av = spec.hitch?.front || [B.max.x, 0, 0], dessus = (x, z = 0) => tire(x, 6, z, 0, -1), b = kit.sculpt();
  if (toit) { // le point le plus haut derrière la tête
    let p = null; for (let x = T[0] - 0.4; x > Math.max(B.min.x + 0.12, T[0] - 1.5); x -= 0.1) { const q = dessus(x); if (q && (!p || q.y > p.y + 0.04)) p = q; } p ||= new THREE.Vector3(T[0] - 0.5, T[1], 0);
    b.at([p.x, p.y - 0.04, 0], null, () => {
      if (toit === 1) { b.cyl(0.022, 0.016, 1.05, [0, 0.52, 0], CLAIR, { seg: 5 }); b.plate([[0, 0], [-0.62, -0.17], [0, -0.36]], 0.025, [0, 1.03, 0], L.accent); b.ball(0.05, [0, 1.07, 0], OR, { detail: 0 }); }
      else if (toit === 2) { b.cyl(0.05, 0.05, 0.07, [0, 0.03, 0], SOMBRE, { seg: 6 }); b.tube([[0, 0, 0], [-0.1, 0.55, 0], [-0.34, 1.02, 0]], 0.014, SOMBRE, { steps: 5, seg: 4 }); b.ball(0.12, [-0.36, 1.06, 0], L.accent, { detail: 1 }); }
      else { b.cyl(0.024, 0.018, 0.72, [0, 0.36, 0], SOMBRE, { seg: 5 }); b.box([0.66, 0.03, 0.03], [0, 0.56, 0], SOMBRE); b.plate([[0, 0.07], [0.15, 0], [0, -0.07]], 0.03, [0.32, 0.56, 0], OR); b.plate([[-0.1, -0.14], [0.1, -0.14], [0.22, 0.02], [0.24, 0.2], [0.36, 0.25], [0.22, 0.34], [0.12, 0.28], [0.06, 0.08], [-0.12, 0.08], [-0.24, 0.32], [-0.36, 0.16], [-0.26, 0]], 0.035, [0.02, 0.76, 0], L.accent); } // oiseau au vent
    });
  }
  if (arriere) {
    let p = null; for (let y = ar[1] + 0.22; y < ar[1] + 0.75; y += 0.08) { const q = tire(-9, y, 0.02, 1, 0); if (q && q.x < T[0] && (!p || q.x < p.x - 0.02)) p = q; } p ||= new THREE.Vector3(B.min.x, ar[1] + 0.3, 0);
    if (arriere === 1) { const n = 5; b.at([p.x - 0.05, p.y, 0], null, () => { b.box([0.035, 0.035, 0.98], [0, 0.08, 0], L.accent); for (let i = 0; i < n; i++) { const z = (i - 2) * 0.22; b.ball(0.085, [-0.02, -0.03, z], i % 2 ? CLAIR : OR, { detail: 0 }); b.box([0.05, 0.02, 0.09], [-0.075, -0.06, z], SOMBRE); } }); }
    else if (arriere === 2) b.at([p.x - 0.05, p.y - 0.1, 0], [0, 0, 0.1], () => { b.both((k) => { b.plate([[-0.025, 0], [0.025, 0], [0.025, 1.34], [-0.05, 1.56], [-0.09, 1.55], [-0.025, 1.32]], 0.12, [0, 0, k * 0.15], k > 0 ? L.accent : CLAIR); b.box([0.06, 0.12, 0.13], [-0.02, 0.62, k * 0.15], SOMBRE); }); b.box([0.07, 0.05, 0.5], [0, 0.3, 0], SOMBRE); b.box([0.07, 0.05, 0.5], [0, 0.95, 0], SOMBRE); });
    else { const x0 = Math.min(p.x + 0.34, T[0] - 0.55); let x = x0, H = []; // un plateau de chaque côté de l'axe : à cheval sur une dérive, pas dessus
      for (let a = x0; a <= T[0] - 0.5 && H.length < 2; a += 0.12) { H = [0.22, -0.22].map((z) => dessus(a, z)?.y).filter((v) => v !== undefined); if (H.length > 1) { x = a; H.push(...[0.22, -0.22].map((z) => dessus(a - 0.2, z)?.y ?? -9)); } }
      const y = H.length > 1 ? Math.max(...H) : dessus(x0)?.y ?? p.y; b.at([x, y - 0.02, 0], null, () => { b.box([0.5, 0.28, 0.76], [0, 0.14, 0], BOIS); b.both((k) => b.box([0.52, 0.3, 0.06], [0, 0.145, k * 0.24], OR)); b.box([0.4, 0.2, 0.54], [0.02, 0.38, 0.03], L.accent, { rot: [0, 0.14, 0] }); b.box([0.42, 0.03, 0.56], [0.02, 0.38, 0.03], CLAIR, { rot: [0, 0.14, 0] }); b.cyl(0.1, 0.1, 0.62, [0, 0.57, 0], L.main, { axis: 'z', seg: 7 }); }); }
  }
  if (avant) {
    if (avant === 1) { let p = null; for (const y of [0.16, 0.26, 0.06, 0.36]) if ((p = tire(9, av[1] + y, 0.02, -1, 0)) && p.x > av[0] - 0.7) break; p ||= new THREE.Vector3(av[0], av[1] + 0.2, 0); b.at([p.x + 0.04, p.y + 0.04, 0], null, () => { b.box([0.05, 0.24, 0.62], [0, 0, 0], CLAIR); b.box([0.045, 0.3, 0.68], [-0.012, 0, 0], L.accent); for (const [z, c] of [[-0.2, '#d8382f'], [0, OR], [0.2, '#2b5cc4']]) { b.box([0.03, 0.15, 0.05], [0.03, 0, z], c); b.box([0.03, 0.05, 0.15], [0.03, 0, z], c); } }); }
    else { let p = null; for (let x = av[0] - 0.25; x > Math.max(T[0] + 0.35, av[0] - 1); x -= 0.1) { const q = dessus(x); if (q && (!p || q.y > p.y + 0.05)) p = q; } p ||= new THREE.Vector3(av[0] - 0.4, av[1] + 0.4, 0); b.at([p.x, p.y, 0.24], [0, 0, 0.12], () => { b.box([0.06, 0.16, 0.06], [0, 0.05, 0], SOMBRE); b.cyl(0.035, 0.055, 0.42, [0.02, 0.15, 0], OR, { axis: 'x', seg: 7 }); b.cyl(0.055, 0.17, 0.17, [0.31, 0.15, 0], OR, { axis: 'x', seg: 8, open: true }); b.cyl(0.15, 0.02, 0.02, [0.36, 0.15, 0], SOMBRE, { axis: 'x', seg: 8 }); b.ball(0.095, [-0.25, 0.15, 0], L.main, { detail: 0 }); }); }
  }
  const pose = b.mesh(); pose.name = 'accessoires'; m.body.add(pose);
}
