// Col du Mélèze — un escalier d'alpages en automne. Piège propre : le bois (planches qui lâchent, troncs qui dévalent).
import { clamp, lerp, smooth, hash, noise2 } from '../core/math.js';

/* ================= bords ================= */
const BORDS = {
  /** Alpage qui remonte doucement : petit talus, puis pré ondulé. */
  alpage: (d, s) => 0.4 * Math.min(d, 1.5) + 0.13 * clamp(d - 1.5, 0, 42) + noise2(s * 0.022, d * 0.03, 8) * Math.min(d * 0.14, 3) - 0.0016 * Math.max(d - 60, 0) ** 2,
  /** Falaise basse de la galerie : laisse voir le ciel au-dessus du toit. */
  falaise: (d, s) => 2.3 * Math.min(d, 2.9) + 0.13 * clamp(d - 2.9, 0, 40) + noise2(s * 0.05, d * 0.08, 6) * Math.min(d * 0.3, 1.6) - 0.0016 * Math.max(d - 60, 0) ** 2,
  /** Crête du col : un replat d'herbe, puis le versant plonge vers la brume. */
  crete: (d, s) => 0.1 * Math.min(d, 2) - 0.02 * d - 0.82 * Math.max(d - 17, 0) + noise2(s * 0.04, d * 0.05, 14) * Math.min(d * 0.08, 0.8),
  /** Pré côté vallée : descend à peine, puis bascule vers la vallée. */
  pre: (d, s) => 0.12 * Math.min(d, 1.2) - 0.07 * Math.max(d - 1.2, 0) + noise2(s * 0.03, d * 0.05, 12) * Math.min(d * 0.1, 1) - 0.55 * Math.max(d - 26, 0) ** 1.08,
};

/* ================= pièces de parcours (communes au col et au hors catégorie) ================= */

/** Ravin en travers du paysage, à partir du curseur : bords ronds, parois raides. */
const ravin = (t, len, prof, bord = 8) => { const a = t.s; t.add(a, a + len, (s) => -prof * smooth(0, bord, Math.min(s - a, a + len - s)), { wide: true }); };

/** Edelweiss au-dessus d'un creux de `prof` m (les ramassages se comptent depuis le terrain, pas depuis le tablier). */
const fleur = (t, s, prof, haut = 1.3, l = 0) => t.edel(s, s, 1, { l, dy: prof + haut });

/** Planche de s0 à s1 (dessus de y0 à y1) : elle lâche `lache` s après le premier passage et tombe de `fond` m. */
function planche(t, s0, s1, y0, y1, { hz = 3.3, l = 0, lache = 0.9, fond = 28 } = {}) {
  const id = t.id('planche'), g = hash(t.solids.length, 3) - 0.5, tf = Math.sqrt(fond / 5.5);
  t.trigger({ id, s0: s0 + 0.2, s1, l0: l - hz - 0.4, l1: l + hz + 0.4, y0: -2, y1: 5 });
  t.solid({
    kind: 'planche', s: (s0 + s1) / 2, y: (y0 + y1) / 2 - 0.15, l, hx: (s1 - s0) / 2 - 0.03, hy: 0.15, hz, pitch: Math.atan2(y1 - y0, s1 - s0), mu: 1, range: [s0 - 1.5, s1 + 1.5],
    move: (T, o, w) => {
      const u = w.since(id); if (u < 0) return; const c = Math.min(u - lache, tf); o.y -= 0.05 * Math.min(1, u / lache); if (c <= 0) return;
      o.y -= 5.5 * c * c; o.pitch += c * g * 2.6; o.roll += c * (g > 0 ? 0.5 - g : -0.5 - g) * 1.6; if (fond > 8 && c >= tf) o.off = true;
    },
  });
  return [id, lache];
}

/**
 * Passerelle en dos d'âne : têtes de chevalet fixes en tremplin, travées de planches qui lâchent derrière le premier.
 * La berge et chaque tête finissent par une lèvre de `bosse` m : le second de cordée suit vite, ou saute de tête en tête.
 * plan, un signe par travée : « = » deux planches, « - » trou à sauter, « g »/« d » moitié gauche ou droite seulement.
 */
function passerelle(t, plan, { pente = 4, prof = 28, lache = 0.9, hz = 3.3, tete = 3.4, pl = 2.1, bosse = 0.42 } = {}) {
  const a = t.s, n = plan.length, L = Math.round((n * pl * 2 + (n - 1) * tete) * 2) / 2; ravin(t, L, prof); const ids = []; t.deco.push({ type: 'ravin', s: a, b: a + L, ids }); t.ramp(3.5, bosse, { s: a - 3.5 }).go(L, pente, { ease: 6 });
  const H = (x) => t.baseH(a + x); let x = 0;
  for (let i = 0; i < n; i++) {
    const c = plan[i], K = c === 'g' ? { hz: hz / 2, l: -hz / 2 } : c === 'd' ? { hz: hz / 2, l: hz / 2 } : { hz, l: 0 };
    if (c !== '-') for (let j = 0; j < 2; j++) ids.push(planche(t, a + x + j * pl, a + x + (j + 1) * pl, H(x + j * pl) + bosse * (1 - j / 2), H(x + (j + 1) * pl) + bosse * (0.5 - j / 2), { ...K, lache, fond: prof }));
    x += 2 * pl; if (i === n - 1) break;
    const y0 = H(x), y1 = H(x + tete) + bosse; t.solid({ kind: 'chevalet', s: a + x + tete / 2, y: (y0 + y1) / 2 - 0.2, hx: tete / 2, hy: 0.2, hz: hz + 0.1, pitch: Math.atan2(y1 - y0, tete), mu: 1 }); x += tete;
  }
  for (let s = a + 10; s < t.s - 9; s += 5) fleur(t, s, prof, 1.5);
}

/**
 * Coulée : des troncs lâchés d'une potence en `haut` roulent jusqu'en `bas`, puis filent tout droit dans le virage et tombent côté vallée.
 * `voies` = position latérale de chaque tronc, à tour de rôle ; un tronc toutes les `tous` secondes.
 */
function coulee(t, { haut, bas, tous = 7, v = 7.5, r = 0.6, hz = 3.2, voies = [0], garde = 4.2, R = 75, ph = 0 }) {
  const dur = 1.4 + (haut - bas + 46) / v, n = Math.ceil(Math.ceil(dur / tous) / voies.length) * voies.length, P = n * tous, y0 = t.baseH(haut) + garde + r;
  for (let i = 0; i < n; i++) {
    const l0 = voies[i % voies.length];
    t.solid({
      type: 'log', kind: 'tronc', r, hz, s: haut, l: l0, y: y0, mu: 0.6, range: [bas - 48, haut + 2],
      move: (T, o, w) => {
        const u = (T + ph + i * tous) % P; if (u < 1.4) { o.l = lerp(-12, l0, smooth(0, 1.25, u)); return; }
        const c = u - 1.4, x = v * (c - 0.6 * (1 - Math.exp(-c / 0.6))); o.s = haut - x; const e = bas - o.s; if (e > 0) { o.l = l0 + e * e / (2 * R); o.yaw = e / R; }
        if (e > 46 || o.l > 22) { o.off = true; return; }
        const sol = w.terrain.height(o.s, o.l); o.y = Math.max(y0 - 5.5 * c * c, (o.l < 6 ? Math.max(sol, w.terrain.baseH(o.s)) : sol) + r); o.spin = x / r; // il roule sur les tranchées, pas dedans
      },
    });
  }
  t.deco.push({ type: 'potence', s: haut, h: garde, z1: Math.max(...voies) + hz + r, tous, ph });
}

/** Caissons de rondins côté montagne le long d'une coulée : entre deux caissons, un abri ; pour les doubler il faut s'exposer. */
function caissons(t, a, n, { pas = 27, len = 6, l0 = -7.6, l1 = -2.5 } = {}) {
  for (let i = 0; i < n; i++) { const s = a + i * pas + len / 2; t.solid({ kind: 'caisson', s, l: (l0 + l1) / 2, dy: 0.6, hx: len / 2, hy: 0.75, hz: (l1 - l0) / 2, pitch: Math.atan(t.slope(s, len / 2)), mu: 0.4 }); t.spot(s + len / 2 + (pas - len) / 2, -4.9); }
}

/** Galerie boisée : plafond continu à `h` m au-dessus du profil, porté par la paroi côté montagne. */
function galerie(t, a, b, h = 3.5) {
  const n = Math.round((b - a) / 6), d = (b - a) / n;
  for (let i = 0; i < n; i++) { const s = a + (i + 0.5) * d, y0 = t.baseH(s - d / 2), y1 = t.baseH(s + d / 2); t.solid({ kind: 'plafond', s, y: (y0 + y1) / 2 + h + 0.2, hx: d / 2 + 0.05, hy: 0.2, hz: t.halfW(s) + 0.5, pitch: Math.atan2(y1 - y0, d), mu: 0.2 }); }
  t.deco.push({ type: 'galerie', s: (a + b) / 2, a, b });
}

/** Suite de petites collines : n ondes de L m et d'environ h m, dans le profil même. Au-delà de 10 m/s, on décolle de la crête. */
function collines(t, n, L, h, pente = 0) {
  const e = Math.min(9, L * 0.27), p = h / (L / 2 - e) * 100;
  for (let i = 0; i < n; i++) { const a = t.s; t.go(L / 2, pente + p, { ease: e }).go(L / 2, pente - p, { ease: e }); fleur(t, a + L / 2 + 5, 0, 2); if (i < n - 1) t.spot(t.s); }
  t.deco.push({ type: 'collines', s: t.s - n * L, b: t.s }); return t;
}

/** Fossé de drainage couvert de trois planches : sans danger, on retombe dans un creux d'un mètre et on en ressort. */
function fosse(t, pente = 0) {
  const f = t.s; t.add(f, f + 7.5, (s) => -1.1 * smooth(0, 2.6, Math.min(s - f, f + 7.5 - s))); t.go(7.5, pente, { ease: 3 });
  for (let i = 0; i < 3; i++) planche(t, f + i * 2.5, f + (i + 1) * 2.5, t.baseH(f + i * 2.5), t.baseH(f + (i + 1) * 2.5), { hz: t.halfW(f) - 0.8, lache: 0.7, fond: 0.95 });
}

/** Grand mur à deux couloirs : à gauche des rondins réguliers, à droite une dalle plate puis très raide. */
function couloirs(t, { L = 57, p = 38, elan = 17, bas = 10, l = 1.6 } = {}) {
  const a = t.s; t.go(L, p, { ease: 5 }); const b = t.s, y0 = t.baseH(a), H = t.baseH(b) - y0, raide = (H - elan * bas / 100) / (L - elan);
  const droite = (x) => (x < elan ? x * bas / 100 : elan * bas / 100 + (x - elan) * raide);
  t.add(a, b, (s, lat) => { const k = smooth(l, l + 0.7, lat); if (!k) return 0; const x = s - a, d = (droite(clamp(x - 2.5, 0, L)) + droite(clamp(x, 0, L)) + droite(clamp(x + 2.5, 0, L))) / 3; return (y0 + d - t.baseH(s)) * k * smooth(0, 4, x) * smooth(L, L - 4, x); });
  t.surface(a + 3, b - 2, { l1: l, mu: 1, roll: 0.075, paint: 'c', name: 'rondins' }); t.surface(a + 6, b, { l0: l + 0.6, mu: 0.8, paint: 'b', name: 'dalle' });
  const pas = 9, n = Math.floor((L - 5) / pas); for (let i = 0; i < n; i++) { const s = a + 5 + (i + 0.5) * pas; const haut = Math.max(1, t.baseH(s) - y0 - droite(s - a)) + 0.8; t.solid({ kind: 'lisse', s, l: l - 0.12, dy: 0.42, haut, hx: pas / 2, hy: 0.3, hz: 0.14, pitch: Math.atan(t.slope(s, pas / 2)), mu: 0.25 }); }
  t.deco.push({ type: 'rondins', s: a + 3.5, b: b - 2, l }); return [a, b];
}

/* ================= obstacles posés sur le tracé (abscisse explicite, à appeler une fois le profil tracé) ================= */

/** Barrière à défoncer : lancé (> 11 m/s entre deux déclencheurs), elle vole en éclats ; trop lent, elle résiste 1,6 s puis cède. Passage libre côté montagne. */
function barriere(t, s, { v = 11 } = {}) {
  const W = t.halfW(s), a = t.id('elan'), b = t.id('barriere'), l0 = -W + 3.6, l = (l0 + W) / 2, hz = (W - l0) / 2; // passage libre : 3,6 m
  t.trigger({ id: a, s0: s - 16, s1: s - 14 }); t.trigger({ id: b, s0: s - 3.4, s1: s - 0.5, l0: l0 - 0.8 });
  const lance = (w) => w.fired[b] - w.fired[a] < 12.6 / v, casse = (w) => { const u = w.since(b); return u < 0 ? -1 : lance(w) ? u : u - 1.6; };
  t.solid({ kind: 'barriere', s, l, dy: 0.62, hx: 0.16, hy: 0.6, hz, mu: 0.3, casse, move: (T, o, w) => { const u = casse(w); if (u >= 0) o.off = true; else if (w.since(b) > 0) o.pitch = -0.05 * w.since(b); } });
  t.field({ s0: s - 6, s1: s + 6, f: (T, x, y, z, out, w) => { const u = w.since(b); if (u >= 0 && u < 0.18 && lance(w)) out.x = -13; } }); // le bois coûte un peu d'élan
  t.deco.push({ type: 'barriere', s, l, hz, casse });
}

/** Troupeau qui traverse en file, d'un pré à l'autre et retour : on passe entre deux vaches, ou on attend. */
function troupeau(t, s, { n = 3, v = 1.7, d = 1.1, ph = 0 } = {}) {
  const W = t.halfW(s), a = -W - 3.6, b = W + d, L = (b - a) / v, ecart = 3.1, P = 2 * (L + n * ecart + 3.5);
  for (let i = 0; i < n; i++) t.solid({ kind: 'vache', s: s + i * 2.7, l: a, dy: 0.7, hx: 0.95, hy: 0.68, hz: 0.36, yaw: -Math.PI / 2, mu: 0.3, range: [s + i * 2.7 - 2, s + i * 2.7 + 2], move: (T, o, w) => {
    const u = (T + ph) % P, x = u - i * ecart, y = u - P / 2 - i * ecart, k = y > 0 ? 1 - clamp(y / L, 0, 1) : clamp(x / L, 0, 1), marche = k > 0 && k < 1;
    o.l = lerp(a, b, k); o.yaw = -Math.PI / 2 + Math.PI * (y > -1.6 ? smooth(-1.6, -0.4, y) : 1 - smooth(-1.6, -0.4, x)); o.y = w.terrain.height(o.s, o.l) + 0.7 + (marche ? 0.06 * Math.abs(Math.sin(u * 5 + i)) : 0);
  } });
  t.deco.push({ type: 'troupeau', s, l: 0 });
}

/** Bélier : grume pendue à un portique, qui balaie la piste. Rapide au centre, suspendue un instant (et haute) sur les côtés. */
function belier(t, s, { A = 3.9, T0 = 4.6, ph = 0 } = {}) {
  const L = 5.6, y0 = t.baseH(s) + 1 + L, m = Math.asin(A / L), w0 = Math.PI * 2 / T0;
  t.solid({ kind: 'belier', s, l: 0, dy: 1, hx: 1.7, hy: 0.4, hz: 0.4, mu: 0.3, range: [s - 2.4, s + 2.4], move: (T, o) => { const a = m * Math.sin((T + ph) * w0); o.l = L * Math.sin(a); o.y = y0 - L * Math.cos(a); o.roll = -a; } });
  t.deco.push({ type: 'portique', s, h: 1 + L, T0, ph });
}

/** Bascule à contrepoids, côté vallée : elle verse quand on passe son axe, puis revient. On la contourne à gauche. */
function bascule(t, s, { l = 2.9, hz = 1.9 } = {}) {
  const id = t.id('bascule'), hx = 3.8, h = 0.72, a = Math.asin((h - 0.05) / hx), p = Math.atan(t.slope(s, hx)); t.trigger({ id, s0: s + 0.5, s1: s + hx, l0: l - hz - 0.3, l1: l + hz + 0.3, y0: 0, y1: 5 });
  t.solid({ kind: 'bascule', s, l, dy: h, hx, hy: 0.13, hz, pitch: p + a, mu: 1, range: [s - hx - 1, s + hx + 1], move: (T, o, w) => { const u = w.since(id); if (u > 0) o.pitch = p + a - 2 * a * (smooth(0, 0.8, u) - smooth(2.4, 3.5, u)); } });
  t.deco.push({ type: 'pivot', s, l, hz, h, id }); t.edel(s - 1.6, s + 5, 3, { l, dy: 1.9, arc: 0.7 });
}

/* ================= décor : outils ================= */
const BOIS = { ecorce: '#7a4630', fonce: '#8d4f30', moyen: '#b36e3c', clair: '#e0a35c', coupe: '#f6d295', pierre: '#8d93a3', pierre2: '#a9acb5', toit: '#27616a', toit2: '#33757c', creme: '#fff0d2', corail: '#e2563f', sarcelle: '#1f6b73' };

/** Petit décor fusionné par tronçons de 80 m : un seul appel de dessin par tronçon. `pose` place un dessin local (x avant, y haut, z vallée). */
function lots(ctx, pas = 80) {
  const L = new Map(), T = ctx.terrain;
  return {
    pose(s, l, fn, { dy = 0, y, yaw = 0, pitch = 0, roll = 0 } = {}) {
      const c = Math.floor(s / pas); let q = L.get(c); if (!q) { const m = (c + 0.5) * pas; L.set(c, (q = { o: ctx.toWorld(m, 0, T.baseH(m)), b: ctx.kit.sculpt() })); }
      const p = ctx.toWorld(s, l, y ?? T.height(s, l) + dy); q.b.at([p.x - q.o.x, p.y - q.o.y, p.z - q.o.z], [roll, -p.h + yaw, pitch], fn); return this;
    },
    fin() { for (const [c, q] of L) { const m = q.b.mesh(); m.position.set(q.o.x, q.o.y, q.o.z); m.userData.c = (c + 0.5) * pas; ctx.scene.add(m); ctx.scatter.items.push(m); } },
  };
}
/** Semis instancié à partir d'une liste [{s,l,yaw,k:[x,y,z],c}] : un appel de dessin par tranche de 100 m. */
function semer(ctx, sculpt, L) {
  const { THREE, kit, terrain: T } = ctx, g = sculpt.geometry(), B = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
  for (const o of L) { const c = Math.floor(o.s / 100); (B.get(c) || B.set(c, []).get(c)).push(o); }
  for (const [c, A] of B) {
    const m = new THREE.InstancedMesh(g, kit.mat('#fff', { vertex: true }), A.length);
    A.forEach((o, i) => { const p = ctx.toWorld(o.s, o.l, T.height(o.s, o.l) - 0.25); m.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, p.y, p.z), Q.setFromAxisAngle(U, o.yaw), new THREE.Vector3(...o.k))); m.setColorAt(i, C.set(o.c)); });
    m.computeBoundingSphere(); m.userData.c = c * 100 + 50; ctx.scene.add(m); ctx.scatter.items.push(m);
  }
}

/* ================= décor : modèles ================= */
const mod = {
  meleze(kit) { // 66 triangles, 8,6 m
    const b = kit.sculpt().cyl(0.2, 0.12, 2, [0, 0.9, 0], '#6d4136', { seg: 5, open: true }), C = ['#d98423', '#ea9f2b', '#f6b838', '#fdd462'];
    for (let i = 0; i < 4; i++) b.cone(1.72 - i * 0.38, 3.05 - i * 0.26, [((i * 7) % 3 - 1) * 0.08, 2.4 + i * 1.7, ((i * 5) % 3 - 1) * 0.08], C[i], { seg: 7, rot: [0, i * 0.8, 0] }); return b;
  },
  arolle(kit) { // pin sombre et rond : le contrepoint bleu-vert
    const b = kit.sculpt().cyl(0.22, 0.14, 2, [0, 0.8, 0], '#5b3a3a', { seg: 5, open: true });
    b.ball(1, [0, 2.7, 0], '#1d5a5c', { detail: 0, scale: [1.75, 1.5, 1.75] }).ball(1, [0.12, 4.5, 0.05], '#276b67', { detail: 0, scale: [1.4, 1.55, 1.4], rot: [0, 0.9, 0] }).ball(1, [-0.05, 6.3, 0], '#348077', { detail: 0, scale: [0.92, 1.5, 0.92], rot: [0, 0.4, 0] }); return b;
  },
  rocher: (b, k, i) => { b.ball(k, [0, k * 0.2, 0], i % 2 ? BOIS.pierre : BOIS.pierre2, { detail: 0, scale: [1.25, 0.85, 1], rot: [0.3, i, 0.2] }); if (i % 3 === 0) b.ball(k * 0.5, [k * 1.1, 0.05, k * 0.5], BOIS.pierre2, { detail: 0, rot: [i, 0.4, 0] }); },
  touffe: (b, i) => { for (let j = 0; j < 3; j++) b.cone(0.11, 0.5 + 0.12 * j, [j * 0.16 - 0.16, 0.24, (j % 2) * 0.14], i % 3 ? '#e2a53f' : '#c77f2e', { seg: 3, rot: [0.2 * (j - 1), 0, 0.28 * (1 - j)] }); },
  souche: (b, i) => { b.cyl(0.42, 0.33, 0.5, [0, 0.2, 0], BOIS.ecorce, { seg: 7, open: true }).cyl(0.33, 0.33, 0.04, [0, 0.45, 0], BOIS.coupe, { seg: 7, rot: [0, i, 0] }); },
  grumes: (b, n = 3, L = 4.4) => { let k = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n - j; i++, k++) { const z = (i - (n - j - 1) / 2) * 0.82, y = 0.36 + j * 0.7; b.cyl(0.4, 0.4, L, [(k % 3) * 0.12, y, z], k % 2 ? BOIS.ecorce : BOIS.fonce, { axis: 'x', seg: 7, open: true }).cyl(0.4, 0.4, L + 0.02, [(k % 3) * 0.12, y, z], BOIS.coupe, { axis: 'x', seg: 7, scale: [1, 0.86, 0.86] }); } b.both((s) => b.box([0.14, n * 0.75, 0.14], [s * L * 0.3, n * 0.3, n * 0.44], BOIS.moyen)); },
  cloture: (b, L, i) => { b.box([0.15, 1.05, 0.15], [-L / 2, 0.42, 0], BOIS.fonce, { rot: [0, 0, (i % 3 - 1) * 0.05] }).box([L + 0.15, 0.13, 0.07], [0, 0.78, 0.06], BOIS.moyen).box([L + 0.1, 0.13, 0.07], [0, 0.4, 0.06], BOIS.moyen); },
  muret: (b, L, i) => { b.box([L + 0.05, 0.62, 0.6], [0, 0.18, 0], BOIS.pierre, { taper: [1, 0.72] }); for (let j = 0; j < 3; j++) b.box([L / 3 - 0.08, 0.2, 0.5], [(j - 1) * L / 3, 0.55 + ((i + j) % 2) * 0.05, 0], (i + j) % 2 ? BOIS.pierre2 : '#c2c0bd'); },
  vache: (b, i) => { const R = i % 2 ? '#a5512c' : '#f3e4cb', Q = i % 2 ? '#f3e4cb' : '#a5512c'; b.box([1.5, 0.72, 0.66], [0, 1.02, 0], R, { bevel: 0.12 }).box([0.62, 0.5, 0.7], [0.12, 1.08, 0], Q).box([0.5, 0.4, 0.36], [1.02, 1.12, 0], R).box([0.16, 0.24, 0.3], [1.3, 1.04, 0], '#f2c6a4').box([0.1, 0.1, 0.8], [0.92, 1.36, 0], BOIS.creme).ball(0.11, [0.86, 0.82, 0], '#f0b833', { detail: 0 }); for (const x of [-0.55, 0.52]) b.both((k) => b.box([0.16, 0.72, 0.16], [x, 0.36, k * 0.22], R)); },
  /** Chalet d'alpage : socle de pierre, madriers, grand toit à deux pans, volets colorés. Façade vers +z. */
  chalet: (b, k = 1, vol = BOIS.corail) => {
    const L = 7.4 * k, P = 5.6 * k, H = 2.5 * k; b.box([L, 2, P], [0, 0, 0], BOIS.pierre2).box([L + 0.3, 0.3, P + 0.3], [0, 1.05, 0], BOIS.pierre).box([L, H, P], [0, 1.1 + H / 2, 0], BOIS.fonce);
    b.at([0, 1.1 + H, 0], [0, Math.PI / 2, 0], () => b.plate([[-P / 2, 0], [P / 2, 0], [0, P * 0.36]], L, [0, 0, 0], BOIS.moyen)); const a = Math.atan(0.72), w = P * 0.78;
    b.both((s) => b.box([L + 1.7, 0.26, w], [0, 1.1 + H + P * 0.17, s * P * 0.29], s > 0 ? BOIS.toit2 : BOIS.toit, { rot: [s * a, 0, 0] })); b.box([L + 1.8, 0.22, 0.4], [0, 1.16 + H + P * 0.385, 0], BOIS.toit);
    for (const x of [-0.3, 0.02, 0.34]) { b.box([0.85 * k, 0.95 * k, 0.1], [x * L, 1.2 + H * 0.55, P / 2 + 0.02], '#ffe2a0', { unlit: true }); b.both((s) => b.box([0.34 * k, 1.05 * k, 0.12], [x * L + s * 0.62 * k, 1.2 + H * 0.55, P / 2 + 0.05], vol)); }
    b.box([L * 0.96, 0.16, 0.9], [0, 1.2, P / 2 + 0.45], BOIS.clair).box([L * 0.96, 0.1, 0.1], [0, 1.95, P / 2 + 0.85], BOIS.clair).box([0.8, 1.7, 0.8], [L * 0.24, 1.5 + H + P * 0.3, -P * 0.12], BOIS.pierre2).box([1, 0.2, 1], [L * 0.24, 2.4 + H + P * 0.3, -P * 0.12], BOIS.pierre);
  },
  /** Grande scierie : halle à trois redans, roue à eau, cheminée, parc à grumes. */
  scierie: (b) => {
    b.box([30, 3, 13], [0, 0, 0], BOIS.pierre2).box([29, 5.2, 12], [0, 4, 0], BOIS.fonce).box([29.3, 0.5, 12.3], [0, 1.7, 0], BOIS.moyen); for (let i = -4; i <= 4; i++) b.box([0.5, 5, 0.4], [i * 3.2, 4, 6.05], BOIS.clair);
    for (let i = 0; i < 4; i++) { const x = -10.8 + i * 7.2; b.plate([[-3.6, 0], [3.6, 0], [3.6, 0.4], [-2.6, 4.4], [-3.6, 4.4]], 12.8, [x, 6.6, 0], i % 2 ? BOIS.toit2 : BOIS.toit); b.plate([[-3.3, 0.2], [2.4, 0.2], [-2.7, 3.7], [-3.3, 3.7]], 0.3, [x, 6.6, 6.35], '#ffdf9a', { unlit: true }); }
    b.box([5.4, 4.2, 0.4], [-6.4, 2.6, 6.2], '#5a2f2a').box([5.4, 4.2, 0.4], [6.4, 2.6, 6.2], '#5a2f2a').cyl(1.15, 0.8, 15, [12.4, 11, -3.4], '#c4553d', { seg: 9 }).cyl(0.98, 0.98, 0.7, [12.4, 18, -3.4], BOIS.creme, { seg: 9 });
    b.torus(3.7, 0.28, [-17.2, 2.6, 2], BOIS.moyen, { axis: 'x', seg: 14, tseg: 4 }).torus(3.7, 0.28, [-18.8, 2.6, 2], BOIS.moyen, { axis: 'x', seg: 14, tseg: 4 }); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; b.box([1.9, 0.9, 0.16], [-18, 2.6 + Math.sin(a) * 3.5, 2 + Math.cos(a) * 3.5], BOIS.clair, { rot: [-a, 0, 0] }); }
    b.box([13, 0.4, 1.5], [-24, 6.9, 2], BOIS.moyen).box([13, 0.14, 1.1], [-24, 7.12, 2], '#8fd0cf').box([0.4, 7, 0.4], [-27, 3.4, 2], BOIS.fonce);
    b.at([-2, 0, 13], null, () => mod.grumes(b, 5, 7)).at([8, 0, 14], null, () => mod.grumes(b, 4, 7)).at([17.5, 0, 11], [0, 0.5, 0], () => mod.grumes(b, 3, 6));
  },
  /** Lame de scie géante sur son bâti : l'enseigne de la porte. */
  lame: (b) => { b.both((k) => b.box([0.4, 5.4, 0.4], [k * 2, 2.2, -0.3], BOIS.fonce)); b.box([4.8, 0.4, 0.5], [0, 4.8, -0.3], BOIS.moyen).cyl(1.75, 1.75, 0.14, [0, 2.9, 0], '#d5dcd6', { axis: 'z', seg: 20 }).cyl(0.62, 0.62, 0.22, [0, 2.9, 0], BOIS.corail, { axis: 'z', seg: 12 }); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; b.box([0.5, 0.34, 0.12], [Math.cos(a) * 1.82, 2.9 + Math.sin(a) * 1.82, 0], '#d5dcd6', { rot: [0, 0, a + 0.95] }); } },
  /** Guirlande de fanions entre deux mâts. */
  fanions: (b, L = 16) => { b.both((k) => b.box([0.2, 5.6, 0.2], [k * L / 2, 2.4, 0], BOIS.creme)); const n = 11, y = (u) => 5 - 3.2 * u * (1 - u); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; b.box([L / n + 0.05, 0.05, 0.05], [(u - 0.5) * L, y(u), 0], BOIS.creme, { rot: [0, 0, -(1 - 2 * u) * 0.2] }).plate([[-0.42, 0], [0.42, 0], [0, -0.95]], 0.05, [(u - 0.5) * L, y(u), 0], [BOIS.corail, BOIS.sarcelle, '#f5b52f'][i % 3]); } },
  /** Potence de la coulée : cabane d'où sortent les troncs, mât haubané, auge en porte-à-faux au-dessus de la piste. h = hauteur de l'auge, w = demi-piste, z1 = bout de l'auge. */
  potence: (b, h, w, z1) => {
    b.both((k) => b.box([0.42, 0.5, z1 + 15.5], [k * 0.75, h - 0.35, (z1 - 15.5) / 2], BOIS.moyen)); for (let z = z1 - 0.4; z > -w - 1; z -= 2.4) b.box([2, 0.22, 0.4], [0, h - 0.62, z], BOIS.fonce);
    b.both((k) => b.box([0.55, h + 5.2, 0.55], [k * 1.5, h / 2 + 1.4, -w - 1.5], BOIS.fonce, { rot: [0, 0, -k * 0.09] }).box([0.2, 0.2, 1], [k * 0.75, h, z1], BOIS.corail)); b.box([1.9, 0.5, 0.6], [0, h + 3.7, -w - 1.5], BOIS.moyen).box([4.2, 0.45, 0.5], [0, h - 0.8, -w - 1.5], BOIS.moyen);
    b.both((k) => b.tube([[k * 0.8, h + 3.7, -w - 1.5], [k * 0.75, h - 0.1, z1 - 1]], 0.07, BOIS.creme, { seg: 4, steps: 1 }).tube([[k * 0.8, h + 3.7, -w - 1.5], [k * 0.9, h - 1, -w - 11]], 0.07, BOIS.creme, { seg: 4, steps: 1 }));
    b.box([4.6, h + 3, 6.4], [0, h / 2 - 0.2, -w - 7.8], BOIS.fonce).box([2.2, 2.2, 0.1], [0, h + 0.4, -w - 4.58], '#4a2730'); b.both((k) => b.box([3.6, 0.28, 8], [k * 1.5, h + 1.9, -w - 7.8], k > 0 ? BOIS.toit2 : BOIS.toit, { rot: [0, 0, -k * 0.62] })); b.torus(0.75, 0.16, [0, h + 0.6, z1 + 0.15], BOIS.corail, { seg: 12, tseg: 4 });
  },
};

/** Voliges d'une galerie, dans un maillage à part : la vue « chasse » passe au-dessus du toit et le masque. */
function toit(ctx, q) {
  const T = ctx.terrain, m = (q.a + q.b) / 2, o = ctx.toWorld(m, 0, T.baseH(m)), b = ctx.kit.sculpt();
  for (const p of T.solids) if (p.kind === 'plafond' && p.s > q.a && p.s < q.b) { const w = ctx.toWorld(p.s, p.l, p.y), L = p.hx, z = p.hz * 2 + 0.9; b.at([w.x - o.x, w.y - o.y, w.z - o.z], [0, -w.h, p.pitch], () => b.box([L - 0.04, 0.22, z], [-L / 2, 0.12, 0.2], '#a9532f').box([L - 0.04, 0.22, z], [L / 2, 0.12, 0.2], '#bb6238').box([L * 2, 0.12, z - 0.9], [0, -0.03, 0], BOIS.fonce)); }
  const M = b.mesh(); M.position.set(o.x, o.y, o.z); M.userData.c = m; ctx.scene.add(M); ctx.scatter.items.push(M); (ctx.toits ||= []).push(M);
}

/* ================= décor : solides fixes, dessinés dans les lots ================= */
const fixes = {
  chevalet(b, o) { // tête fixe : bois sombre = ça tient
    const L = o.hx * 2, z = o.hz; for (let i = 0; i < 4; i++) b.box([L / 4 - 0.05, 0.36, z * 2], [(i - 1.5) * L / 4, 0, 0], i % 2 ? '#7a4331' : '#87492f');
    b.box([L * 0.8, 0.5, 0.5], [0, -0.45, z * 0.62], BOIS.fonce).box([L * 0.8, 0.5, 0.5], [0, -0.45, -z * 0.62], BOIS.fonce);
    b.both((k) => { for (const x of [-0.8, 0.8]) b.box([0.38, 26, 0.38], [x * 1.25, -13.4, k * (z * 0.62 + 0.95)], BOIS.moyen, { rot: [-k * 0.075, 0, x * 0.035] }); b.box([0.16, 1.15, 0.16], [0, 0.7, k * (z - 0.1)], BOIS.creme).box([0.22, 0.3, 0.22], [0, 1.2, k * (z - 0.1)], BOIS.corail); });
    for (let i = 0; i < 4; i++) b.box([0.24, 0.24, z * 2 + i * 0.75], [i % 2 ? 0.9 : -0.9, -3 - i * 5, 0], BOIS.fonce, { rot: [(i % 2 ? 1 : -1) * 0.5, 0, 0] }).box([0.3, 0.3, z * 1.5 + i * 0.8], [0, -5.4 - i * 5, 0], BOIS.moyen);
  },
  caisson(b, o) { // caisson de rondins rempli de pierres
    const L = o.hx, z = o.hz, h = o.hy; for (let j = 0; j < 3; j++) { const y = -h + 0.25 + j * 0.5; b.both((k) => b.cyl(0.25, 0.25, L * 2 + 0.6, [0, y, k * (z - 0.24)], j % 2 ? BOIS.fonce : BOIS.moyen, { axis: 'x', seg: 6 }).cyl(0.25, 0.25, z * 2 + 0.5, [k * (L - 0.24), y + 0.12, 0], j % 2 ? BOIS.moyen : BOIS.fonce, { axis: 'z', seg: 6 })); }
    b.box([L * 2 - 0.7, h * 1.8, z * 2 - 0.7], [0, -0.05, 0], BOIS.pierre); for (let i = 0; i < 7; i++) b.ball(0.5, [(i / 6 - 0.5) * (L * 2 - 1.6), h * 0.8, ((i * 5) % 7 / 6 - 0.5) * (z * 2 - 1.6)], i % 2 ? BOIS.pierre2 : '#c6c4c2', { detail: 0, scale: [1.3, 0.7, 1.1], rot: [i, i, 0] });
    b.box([0.08, 0.55, 1.5], [-L - 0.32, h * 0.35, z - 1.2], BOIS.creme).box([0.1, 0.55, 0.36], [-L - 0.34, h * 0.35, z - 1.5], BOIS.corail).box([0.1, 0.55, 0.36], [-L - 0.34, h * 0.35, z - 0.78], BOIS.corail);
  },
  lisse(b, o) { // garde-corps du couloir de rondins, trottoir et mur de madriers jusqu'à la dalle
    const L = o.hx * 2; b.cyl(0.17, 0.17, L + 0.2, [0, 0.12, 0], BOIS.clair, { axis: 'x', seg: 6 }).box([L + 0.1, 0.2, 1.05], [0, -0.48, 0.45], '#7a4331'); for (let i = 0; i < 6; i++) b.box([L / 6 - 0.05, o.haut, 0.26], [(i - 2.5) * L / 6, -0.45 - o.haut / 2, 0.88], i % 2 ? '#8a4c30' : '#a05c36');
    for (const x of [-0.5, 0.5]) b.box([0.26, 0.9, 0.26], [x * o.hx * 1.3, -0.2, 0], BOIS.fonce);
  },
  plafond(b, o) { // un pan de galerie : poutres, sablière, poteau et bardage côté montagne (rien côté vallée : on voit le véhicule)
    const L = o.hx * 2, z = o.hz, h = 4.6; for (const x of [-0.5, 0]) b.box([0.34, 0.22, z * 2 + 0.6], [x * L + 0.17, -0.1, 0.1], BOIS.moyen);
    b.box([L, 0.42, 0.2], [0, 0.04, z + 0.62], BOIS.clair).box([0.7, 0.42, 0.22], [-L / 4, 0.04, z + 0.63], BOIS.corail).box([0.7, 0.42, 0.22], [L / 4, 0.04, z + 0.63], BOIS.corail);
    for (let j = 0; j < 5; j++) b.box([L, 0.84, 0.3], [0, -0.55 - j * 0.86, -z - 0.05], j % 2 ? '#8a4c30' : '#a05c36'); b.box([0.42, h, 0.42], [-L / 2 + 0.2, -h / 2, -z + 0.25], BOIS.moyen).box([0.26, 3, 0.26], [-L / 2 + 0.2, -1, -z + 1.2], BOIS.moyen, { rot: [0.78, 0, 0] });
    b.box([0.24, 0.34, 0.24], [0.4, -0.9, -z + 0.35], '#ffe19a', { unlit: true }).box([0.32, 0.08, 0.32], [0.4, -0.69, -z + 0.35], BOIS.sarcelle);
  },
  barriere(b, o) { b.both((k) => b.box([0.3, 1.5, 0.3], [0.1, 0.05, k * (o.hz + 0.12)], BOIS.fonce).box([0.36, 0.2, 0.36], [0.1, 0.85, k * (o.hz + 0.12)], BOIS.corail)); },
  butoir(b, o) { b.cyl(0.24, 0.2, o.hy * 2, [0, 0, 0], BOIS.creme, { seg: 8 }).cyl(0.26, 0.24, 0.3, [0, 0.1, 0], BOIS.corail, { seg: 8 }); },
};

/* ================= décor : pièces mobiles, torrents, panneaux ================= */
/** Quatre madriers clairs = une planche physique, mise à l'échelle de sa longueur (bois clair = ça lâche). */
const planches = (kit) => { const b = kit.sculpt(); for (let i = 0; i < 4; i++) b.box([0.56, 0.2 + (i % 2) * 0.04, 6.6 + ((i * 7) % 3 - 1) * 0.22], [(i - 1.5) * 0.62, 0.04, ((i * 5) % 3 - 1) * 0.07], ['#eab56c', '#dca05a', '#f0c07c', '#d99a52'][i]); b.both((k) => b.box([2.4, 0.16, 0.24], [0, -0.13, k * 2.3], BOIS.moyen)); return b; };
/** Tronc unité (rayon 1, demi-longueur 1), avec un chicot et une bague pour qu'on le voie tourner. */
const tronc = (kit) => { const b = kit.sculpt().cyl(1, 1, 2, [0, 0, 0], '#8a4f33', { axis: 'z', seg: 10, open: true }); b.both((k) => b.cyl(0.98, 0.98, 0.012, [0, 0, k], '#f8d597', { axis: 'z', seg: 10 }).cyl(0.5, 0.5, 0.016, [0, 0, k * 1.002], '#e2a75f', { axis: 'z', seg: 8 }).cyl(1.05, 1.05, 0.1, [0, 0, k * 0.72], BOIS.corail, { axis: 'z', seg: 10, open: true })); for (let i = 0; i < 4; i++) b.box([0.34, 0.5, 0.09], [Math.cos(i * 1.9) * 1.02, Math.sin(i * 1.9) * 1.02, i * 0.32 - 0.5], '#6a3a2b', { rot: [0, 0, i * 1.9] }); return b; };

/** Morceau de barrière (1 x 1 x 1 m, mis à l'échelle) : lattes peintes en biais, corail et crème. */
const latte = (kit) => kit.sculpt().box([1, 1, 0.5], [0, 0, -0.25], BOIS.creme).box([1.02, 1.02, 0.5], [0, 0, 0.25], BOIS.corail);
/** Vache en marche, centrée sur sa boîte ; clarine au cou. */
const vacheEnFile = (kit) => { const b = kit.sculpt(); b.at([-0.32, -0.7, 0], null, () => mod.vache(b, 1)); return b; };

/** Ruban d'eau au fond d'un ravin : suit le terrain d'un bord à l'autre du paysage. */
function torrent(ctx, c, w = 3) {
  const { THREE, kit, terrain: T, stage } = ctx, P = [], X = [], n = 44, v = (s, l) => { const p = ctx.toWorld(s, l, T.height(s, l) + 0.35); P.push(p.x, p.y, p.z); };
  for (let i = 0; i <= n; i++) { const l = lerp(-120, 100, i / n), e = noise2(l / 17, c, 3) * 1.6; v(c + e - w, l); v(c + e + w, l); if (i < n) X.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(X); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, kit.fluid(stage, { c1: '#3f9a9c', c2: '#7cc6bd', c3: '#fff6e2', scale: 0.32, speed: [0.1, 0.9], amt: 0.45, amt3: 0.2, side: THREE.DoubleSide })); m.userData.c = c; ctx.scene.add(m); ctx.scatter.items.push(m);
}

/** Panneau de bois à texte peint. `L` = lignes [texte, taille, couleur]. */
function panneau(ctx, s, l, L, { w = 2.6, h = 1.3, pied = 1.1, fond = BOIS.creme, yaw = -0.5 } = {}) {
  const { THREE, kit } = ctx, G = new THREE.Group(), b = kit.sculpt(), K = 200; b.box([w + 0.24, h + 0.24, 0.12], [0, pied + h / 2, -0.08], BOIS.fonce); b.both((k) => b.box([0.18, pied + h + 0.3, 0.18], [k * w * 0.36, (pied + h) / 2 - 0.15, -0.2], BOIS.ecorce)); b.box([w + 0.7, 0.14, 0.5], [0, pied + h + 0.24, -0.1], BOIS.toit); G.add(b.mesh());
  const tx = kit.canvasTex(Math.round(w * K), Math.round(h * K), (g, W, H) => { g.fillStyle = fond; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle'; const som = L.reduce((a, q) => a + q[1], 0); let y = (H - som * K * 1.02) / 2; for (const [t, k, c = '#1d3f45'] of L) { g.fillStyle = c; g.font = `700 ${k * K}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.fillText(t, W / 2, y + k * K * 0.56, W * 0.92); y += k * K * 1.02; } });
  const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx })); f.position.set(0, pied + h / 2, 0); G.add(f); return ctx.one(G, s, l, { yaw });
}

/** Mélèzes et arolles en bosquets, denses contre les murs (bord « mont »), clairsemés sur les alpages. */
function foret(ctx, s0, s1, k, libre) {
  const T = ctx.terrain, K = T.edgeNames.length, im = T.edgeNames.indexOf('mont'), A = [], B = [], q = {}, sd = 31 + k * 17, OR = ['#ffffff', '#ffe9c8', '#ffd9a0', '#fff6c8', '#f2ffcf'];
  for (let i = 0, s = s0; s < s1; i++, s += 0.62) {
    const h = (j) => hash(i, sd, j), val = h(1) < 0.16, u = h(2), d = val ? 27 + 55 * u : 4.6 + 86 * u * u, l = (val ? 1 : -1) * (T.halfW(s) + d), mont = T.EW[T.row(s) * 2 * K + im];
    if (noise2(s / 24, l / 17, 21) + lerp(-0.34, 0.16, mont) + (d > 45 ? 0.18 : 0) < 0 || libre.some((z) => Math.hypot(s - z[0], l - z[1]) < z[2])) continue; T.sample(s, l, q); if (q.ny < 0.72 || T.baseH(s) - q.h > 60) continue;
    const y = lerp(0.62, 1.02, h(3)) * (d < 13 ? 0.82 : d > 40 ? 1.2 : 1), w = y * lerp(0.88, 1.12, h(4)), n = h(5) < (d > 30 ? 0.24 : 0.13); (n ? B : A).push({ s, l, yaw: h(6) * 6.28, k: n ? [w * 0.95, y * 0.95, w * 0.95] : [w, y, w], c: n ? '#ffffff' : OR[(h(7) * 5) | 0] });
  }
  semer(ctx, mod.meleze(ctx.kit), A); semer(ctx, mod.arolle(ctx.kit), B);
}
const lin = (c) => { const n = parseInt(c.slice(1), 16), f = (v) => { v /= 255; return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).toFixed(4); }; return `vec3(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
const vide = (kit) => new kit.THREE.Group();   // solides dessinés ailleurs (lots ou instances)

export default {
  id: 'meleze', name: 'Col du Mélèze', cat: '2e catégorie', alt: 1240,
  devise: 'Des murs, des replats, et du bois qui ne tient pas.', piege: 'Le bois : des planches qui lâchent derrière toi, des troncs qui dévalent devant.',
  conseils: ['L’élan se prend sur le replat ; en l’air, lâche les gaz.', 'Bois clair : ça lâche. Bois sombre : ça tient. Ne t’arrête pas entre les deux.', 'Sous une coulée, serre côté montagne : les abris sont là.'],
  g: 11, terrain: { seed: 7, W: 5.25, edgeFns: BORDS },
  pal: {
    sky: ['#e4604f', '#f8ad80', '#fee4ba'], cloud: '#fff0d8', cloudAmt: 0.5, sun: '#fff8e4', halo: '#ffe0a8', sunAz: 60, sunEl: 38, fog: '#fbd8ae', fogD: 0.00062, shade: '#4f8294', light: '#fff4de',
    ground: '#c98439', ground2: '#dba046', rock: '#8aa594', rock2: '#a2b5a0', rockAt: 0.36, track: '#efd6a6', track2: '#ddb983', edge: '#fff2d4', ruts: 1, a: '#a9cfc0', b: '#a8b2bd', c: '#b5733f',
    far: '#2f6c78', far2: '#437f87', cap: '#ffe6cb', capAt: 345, pole: '#1f6468', pole2: '#fff4dc', dust: '#ecd0a2',
  },
  ui: { fond: '#f4b23c', encre: '#143b40', accent: '#d9472f' },
  far: {
    near: 130, fn: (x, z, dz, { ry, smooth, noise2 }) => { // contreforts boisés, puis de grandes pyramides espacées : du ciel entre chaque
      const a = Math.abs(dz), wx = x + 46 * noise2(x / 130, z / 130, 7), wz = dz + 46 * noise2(x / 130, z / 130, 8); let h = smooth(130, 430, a) * (58 + 52 * noise2(x / 230, z / 250, 4) + 22 * noise2(x / 80, z / 90, 6));
      for (let j = Math.round(x / 520) - 2; j <= Math.round(x / 520) + 2; j++) for (const g of [-1, 1]) { const H = 270 + 170 * hash(j + 60, g + 3, 1), q = Math.hypot(wx - (j * 520 + 150 * hash(j + 60, g + 3, 2)), wz - g * (960 + 420 * hash(j + 60, g + 3, 3))) / (H * 1.55); if (q < 1) h = Math.max(h, H * (1 - q) * (1 + 0.25 * noise2(x / 60, z / 60, 9) * q) + 30); }
      return ry * 0.94 - 128 + h;
    },
  },
  weather: { n: 150, color: '#ffc653', size: 0.13, fall: 0.8, sway: 1.2, wind: [-2.4, 0.8], square: true },
  vue: { s: 912, l: 0, yaw: 58, h: 8.5, d: 38, up: 10, look: 28 },
  musique: { bpm: 152, gamme: 'ionien', base: 'D', humeur: 'hardstyle euphorique et guitares saturées' }, sons: [],
  looks: {
    planche: vide, tronc: vide, chevalet: vide, caisson: vide, lisse: vide, plafond: vide, butoir: vide, vache: vide, barriere: vide,
    belier(kit, o) { // grume ferrée et ses deux chaînes jusqu'au portique
      const b = kit.sculpt().cyl(0.44, 0.44, 3.5, [0, 0, 0], '#8a4f33', { axis: 'x', seg: 10, open: true }); b.both((k) => b.cyl(0.42, 0.42, 0.03, [k * 1.75, 0, 0], '#f8d597', { axis: 'x', seg: 10 }).cyl(0.49, 0.49, 0.34, [k * 1.45, 0, 0], BOIS.corail, { axis: 'x', seg: 10, open: true }).cyl(0.48, 0.48, 0.2, [k * 0.85, 0, 0], '#4d5f6b', { axis: 'x', seg: 10, open: true }).box([0.1, 5.2, 0.1], [k * 0.85, 3, 0], '#4d5f6b')); return b.mesh();
    },
    bascule(kit, o) { // tablier clair, longerons, et paniers de pierres au pied : le contrepoids
      const b = kit.sculpt(), L = o.hx * 2, z = o.hz; for (let i = 0; i < 12; i++) b.box([L / 12 - 0.04, 0.2, z * 2], [(i - 5.5) * L / 12, 0.03, 0], i % 6 === 5 ? BOIS.corail : i % 2 ? '#e7b26a' : '#d99a52');
      b.both((k) => { b.box([L, 0.26, 0.2], [0, -0.12, k * (z - 0.1)], BOIS.fonce).box([1, 0.5, 0.5], [-L / 2 + 0.6, 0.12, k * (z + 0.28)], BOIS.moyen); for (let i = 0; i < 3; i++) b.ball(0.24, [-L / 2 + 0.3 + i * 0.3, 0.42, k * (z + 0.28)], i % 2 ? BOIS.pierre : BOIS.pierre2, { detail: 0, rot: [i, i, 0] }); }); return b.mesh();
    },
    porte(kit, o) { // herse de rondins : un disque par équipier, aux couleurs des plaques
      const b = kit.sculpt(), z = o.hz, h = o.hy * 2, n = 17, w = z * 2 / n; for (let i = 0; i < n; i++) { const c = (i + 0.5) * w - z, t = (i % 2) * 0.18; b.cyl(w * 0.5, w * 0.5, h + t, [0, t / 2, c], i % 2 ? BOIS.moyen : BOIS.clair, { seg: 7, open: true }).cone(w * 0.5, 0.42, [0, h / 2 + t + 0.21, c], BOIS.coupe, { seg: 7 }); }
      for (const y of [-1, 0.95]) b.box([0.86, 0.3, z * 2 + 0.1], [0, y, 0], BOIS.fonce); b.both((k) => b.cyl(1.05, 1.05, 0.12, [-0.44, 0, k * z * 0.5], BOIS.creme, { axis: 'x', seg: 16 }).cyl(0.8, 0.8, 0.14, [-0.48, 0, k * z * 0.5], k > 0 ? BOIS.sarcelle : BOIS.corail, { axis: 'x', seg: 16 })); return b.mesh();
    },
  },
  scene(ctx) {
    const { THREE, kit, terrain: T, world: W } = ctx, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), E = new THREE.Euler(), U = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), K = new THREE.Vector3(), p = {}; let cs = 12, n = -1;
    // planches et troncs : un seul maillage instancié par genre
    const G = [['planche', planches(kit), (o) => K.set(o.hx / 1.22, 1, o.hz / 3.3)], ['tronc', tronc(kit), (o) => K.set(o.r, o.r, o.hz + o.r * 0.7)], ['vache', vacheEnFile(kit), () => K.set(1, 1, 1)]].map(([kind, sc, taille]) => { const m = new THREE.InstancedMesh(sc.geometry(), kit.mat('#fff', { vertex: true }), 80); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; ctx.scene.add(m); return { kind, m, taille, L: [] }; });
    ctx.onFrame((t, dt, { s }) => {
      cs = s; if (n !== T.solids.length) { n = T.solids.length; for (const g of G) g.L = T.solids.filter((o) => o.kind === g.kind); }
      for (const g of G) { let c = 0; for (const o of g.L) { if (c >= 80 || o.range[1] < s - 60 || o.range[0] > s + 330) continue; const P = W.at(o); if (P.off) continue; const h = T.toWorld(P.s, P.l, P.y, p); Q.setFromAxisAngle(U, -h).multiply(R.setFromEuler(E.set(P.roll, P.yaw, P.pitch + (P.spin || 0), 'YZX'))); g.m.setMatrixAt(c++, M.compose(V.set(p.x, p.y, p.z), Q, g.taille(o))); } g.m.count = c; g.m.instanceMatrix.needsUpdate = true; }
    });
    ctx.onFrame((t, dt, { view }) => { if (view.cams[0].mode === 'chasse' && !view.vue) for (const m of ctx.toits || []) m.visible = false; });
    // barrières : lattes intactes, puis éclats projetés devant le véhicule (trajectoire balistique)
    const EC = new THREE.InstancedMesh(latte(kit).geometry(), kit.mat('#fff', { vertex: true }), 60); EC.frustumCulled = false; EC.castShadow = true; ctx.scene.add(EC); const vus = new Set();
    ctx.onFrame((t, dt, { s }) => {
      let c = 0; for (const q of T.deco) if (q.type === 'barriere' && q.s > s - 60 && q.s < s + 330) {
        const u = q.casse(W), y0 = T.baseH(q.s), n = 4; if (u > 0 && u < 0.3 && !vus.has(q)) { vus.add(q); ctx.fx.puff(q.s, y0 + 0.8, q.l, { n: 16, color: [BOIS.creme, BOIS.corail, BOIS.clair], size: 0.26, up: 4, spread: 3.4, life: 0.9, grav: 9, vs: 7 }); } if (u < 0) vus.delete(q); if (u > 3.2) continue;
        for (let j = 0; j < 3; j++) for (let i = 0; i < n && c < 60; i++) {
          const g = (e) => hash(i + j * 9, e, 5) - 0.5, z = q.l + (i - (n - 1) / 2) * q.hz * 2 / n; let x = q.s, y = y0 + 0.28 + j * 0.4, l = z, a = 0, k = 1;
          if (u > 0) { const tf = 0.75 + j * 0.12, f = Math.min(u, tf); x += (15 + g(1) * 7) * f; l += g(2) * 9 * f; y = Math.max(y + (5 + g(3) * 3) * f - 5.5 * f * f, 0); a = f * (9 + g(4) * 8); y += T.height(x, l) - (u < tf ? 0 : 0) - y0; if (u >= tf) y = T.height(x, l) + 0.12; k = u > 2.6 ? 1 - (u - 2.6) / 0.6 : 1; }
          const h = T.toWorld(x, l, y, p); Q.setFromAxisAngle(U, -h).multiply(R.setFromEuler(E.set(a * 0.6, a * 0.4, a, 'YZX'))); EC.setMatrixAt(c++, M.compose(V.set(p.x, p.y, p.z), Q, K.set(0.12 * k, 0.27 * k, q.hz * 2 / n * k)));
        }
      } EC.count = c; EC.instanceMatrix.needsUpdate = true;
    });
    // mer de brume dans la vallée : elle monte avec nous
    ctx.sheet({ y: () => 0.94 * (T.baseH(cs - 160) + T.baseH(cs) + T.baseH(cs + 160)) / 3 - 74, c1: '#f7cba4', c2: '#fde0bb', c3: '#fff3dc', scale: 0.006, speed: [0.012, 0.006], amt: 0.5, amt3: 0.08 });
    // plaques de la porte à deux
    for (const g of T.gates) {
      const X = [-1, 1].map((k) => { const c = k > 0 ? BOIS.sarcelle : BOIS.corail, w = g.W - 0.7, b = kit.sculpt().box([g.len, 0.16, w], [0, 0, 0], BOIS.fonce).box([g.len - 0.5, 0.2, w - 0.5], [0, 0.02, 0], c); for (let i = 0; i < 3; i++) b.box([0.34, 0.22, w - 1.3], [(i - 1) * 1.5, 0.025, 0], BOIS.creme); const m = ctx.one(b, g.s - g.plate, k * (g.W / 2 + 0.1), { dy: 0.04 }), lampe = ctx.one(kit.sculpt().ball(0.34, [0, 0, 0], k > 0 ? '#8ff0e4' : '#ffb39a', { detail: 1, unlit: true }), g.s - 0.75, k * (g.W + 0.6) / 2, { dy: 1.7 }); return { m, lampe, y: m.position.y, id: g.id + (k > 0 ? 'd' : 'g') }; });
      ctx.onFrame(() => { for (const x of X) { const h = W.held[x.id], on = W.fired[g.id] === undefined && !!h && !!(h[0] || h[1]); x.m.position.y = x.y - (on || W.fired[g.id] !== undefined ? 0.09 : 0); x.lampe.visible = x.lampe.visible && on; } });
    }
    const sc = T.deco.find((q) => q.type === 'scierie'); let f = 0; if (sc) ctx.onFrame((t, dt, { s }) => { if ((f += dt) < 0.55 || Math.abs(s - sc.s) > 260) return; f = 0; ctx.fx.puff(sc.s + 12.4, T.height(sc.s, sc.l) + 19.5, sc.l - 3.4, { n: 1, color: '#fff1dc', size: 2.6, up: 2.1, spread: 0.5, life: 6, vs: -1.4, grow: 1.9 }); });
  },
  decorate(ctx, s0, s1, k) {
    const T = ctx.terrain, lot = lots(ctx), ici = (s) => s >= s0 && s < s1, libre = [], D = T.deco.filter((q) => ici(q.s)), W = (s) => T.halfW(s), ravin = (s) => D.some((q) => q.type === 'ravin' && s > q.s - 3 && s < q.b + 3);
    for (const o of T.solids) if (fixes[o.kind] && ici(o.s)) lot.pose(o.s, o.l, (b) => fixes[o.kind](b, o), { y: o.y, pitch: o.pitch });
    for (const q of D) {
      if (q.type === 'potence') { lot.pose(q.s, 0, (b) => mod.potence(b, q.h, W(q.s), q.z1), { y: T.baseH(q.s) }); libre.push([q.s, -W(q.s) - 7, 8]); }
      if (q.type === 'ravin') torrent(ctx, (q.s + q.b) / 2);
      if (q.type === 'galerie') toit(ctx, q);
      if (q.type === 'portique') { // mâts jumeaux côté montagne et flèche en porte-à-faux : rien côté vallée
        const z = -W(q.s) - 1.7, h = q.h + 0.35; lot.pose(q.s, 0, (b) => { b.both((k) => b.box([0.5, h + 3.4, 0.5], [k * 1.3, h / 2 + 0.6, z], BOIS.fonce, { rot: [0, 0, k * 0.08] }).box([0.3, 0.4, 1 - z], [k * 0.85, h, (1 + z) / 2], BOIS.moyen).box([0.34, 0.44, 0.5], [k * 0.85, h, 1], BOIS.corail).tube([[k * 0.9, h + 2, z], [k * 0.85, h + 0.2, 0.7]], 0.07, BOIS.creme, { seg: 4, steps: 1 })); b.box([2.3, 0.4, 0.4], [0, h + 2, z], BOIS.moyen).cyl(0.2, 0.2, 2.1, [0, h, 0], '#4d5f6b', { axis: 'x', seg: 8 }).box([3, 0.35, 0.4], [0, h * 0.45, z], BOIS.moyen); }, { y: T.baseH(q.s) }); libre.push([q.s, z, 4]);
      }
      if (q.type === 'pivot') lot.pose(q.s, q.l, (b) => { b.cyl(0.13, 0.13, q.hz * 2 + 0.5, [0, q.h - 0.22, 0], '#4d5f6b', { axis: 'z', seg: 8 }); b.both((k) => b.plate([[-0.6, -0.2], [0.6, -0.2], [0.16, q.h - 0.02], [-0.16, q.h - 0.02]], 0.24, [0, 0, k * (q.hz + 0.2)], BOIS.fonce)); }, { y: T.baseH(q.s) });
      if (q.type === 'troupeau') libre.push([q.s + 3, -W(q.s) - 4, 7]);
      if (q.type === 'rondins') for (let s = q.s, i = 0; s < q.b; s += 0.92, i++) lot.pose(s, (q.l - W(s)) / 2, (b) => b.cyl(0.3, 0.3, W(s) + q.l - 0.1, [0, -0.15, ((i * 7) % 5 - 2) * 0.06], i % 3 ? (i % 2 ? '#a9683c' : '#bd7a45') : '#955733', { axis: 'z', seg: 6, open: true }), { pitch: Math.atan(T.slope(s)) });
      if (q.type === 'racines') for (let i = 0, s = q.s; s < q.b; i++, s += 3.4) { // partent d'un bord, traversent à demi enterrées, puis fourchent
        const g = hash(i, 5, k) < 0.7 ? 1 : -1, l0 = -g * (W(s) + 1.2), L = lerp(4, 9.5, hash(i, 6, k)), dx = (hash(i, 7, k) - 0.5) * 3.4, y0 = T.height(s, l0), n = Math.ceil(L), pt = (x, z) => [x, T.height(s + x, l0 + z) - y0 + 0.05, z];
        const P = [], F = [], X = (u) => dx * u + Math.sin(u * 5 + i) * 0.35; for (let j = 0; j <= n; j++) P.push(pt(X(j / n), g * L * j / n)); for (let j = 0; j <= 3; j++) F.push(pt(X(0.45) + j * 0.5, g * (L * 0.45 + j * 0.8)));
        lot.pose(s, l0, (b) => b.tube(P, 0.2, i % 2 ? '#8a4f36' : '#9d5c3b', { seg: 5, steps: n * 2 }).tube(F, 0.12, '#9d5c3b', { seg: 4, steps: 4 }), { y: y0 });
      }
      if (q.type === 'cloture') for (let s = q.s, i = 0; s < q.b; s += 3, i++) { const l = q.cote * (W(s) + q.d); if (!ravin(s)) lot.pose(s, l, (b) => mod[q.mur ? 'muret' : 'cloture'](b, 3, i), { pitch: Math.atan((T.height(s + 1.5, l) - T.height(s - 1.5, l)) / 3) }); }
      if (q.type === 'grumes') { lot.pose(q.s, q.l, (b) => mod.grumes(b, q.n || 3, 4.6), { yaw: q.yaw || 0, dy: -0.1 }); libre.push([q.s, q.l, 4.5]); }
      if (q.type === 'chalet') { lot.pose(q.s, q.l, (b) => mod.chalet(b, q.k || 1, q.vol), { yaw: q.yaw ?? -0.35, dy: 0.3 }); libre.push([q.s, q.l, 9]); }
      if (q.type === 'lame' || q.type === 'fanions') { lot.pose(q.s, q.l, (b) => mod[q.type](b), { yaw: q.yaw || 0 }); libre.push([q.s, q.l, q.type === 'lame' ? 5 : 9]); }
      if (q.type === 'vaches') for (let i = 0; i < q.n; i++) { const s = q.s + hash(i, 3, 9) * 26, l = q.l - hash(i, 4, 9) * 16; lot.pose(s, l, (b) => mod.vache(b, i), { yaw: hash(i, 5, 9) * 6.28 }); libre.push([s, l, 3]); }
      if (q.type === 'scierie') { lot.pose(q.s, q.l, (b) => mod.scierie(b), { yaw: -0.42, dy: -0.4 }); libre.push([q.s, q.l + 4, 24], [q.s - 22, q.l, 12]); }
      if (q.type === 'panneau') { panneau(ctx, q.s, q.l, q.L, q.o); libre.push([q.s, q.l, 4]); }
    }
    for (let i = 0, s = s0; s < s1; i++, s += 3) if (T.isRail(s, 1)) lot.pose(s, W(s) + 0.2, (b) => mod.cloture(b, 3, i), { pitch: Math.atan(T.slope(s, 1.5)) }); // glissière solide : on la montre
    for (let i = 0, s = s0 + 4; s < s1; i++, s += 2.3) { // premiers plans : touffes, pierres, souches (bas côté vallée)
      const g = hash(i, 41, k) < 0.55 ? 1 : -1, d = 0.8 + 9 * hash(i, 42, k) ** 1.6, l = g * (W(s) + d), y = T.height(s, l); if (Math.abs(y - T.baseH(s)) > 9 || ravin(s)) continue; const c = hash(i, 43, k), z = hash(i, 44, k);
      lot.pose(s, l, (b) => (c < 0.66 ? mod.touffe(b, i) : c < 0.9 || g > 0 && z > 0.6 ? mod.rocher(b, g > 0 ? 0.3 + z * 0.35 : 0.35 + z * 0.9, i) : mod.souche(b, i)), { yaw: z * 6 });
    }
    foret(ctx, s0, s1, k, libre); lot.fin();
  },
  shader: {
    color: `{ c=mix(c,c*vec3(.8,.86,.9),rk*step(.56,fract(vWY*.17+n1*.5))); float pl=step(.9715+(n1-.5)*.034,N.y)*(1.-tr)*(1.-rk); c=mix(c,mix(${lin('#8c9c50')},${lin('#a3ab5d')},step(.52,n1*.6+n2*.4)),pl);
      if(vP.z>.5){float k=abs(fract(q.x*1.087)-.5)*2.;c=mix(cC*.6,mix(cC,cC*1.22,step(.62,k)),step(.2,k));}
      if(vP.y>.5){float f=vno(vec2(q.x*.35+q.y*.2,q.y*.9)),h=abs(f-.5);c=mix(cB,cB*1.16,step(.55,f));c=mix(cB*.66,c,step(.022,h));} }`,
  },
  build(t) {
    const deco = (type, o) => t.deco.push({ type, ...o }), pose = (type, ds, l, o) => deco(type, { s: t.s + ds, l, ...o }), clos = (s, b, cote, d, mur) => deco('cloture', { s, b, cote, d, mur }), obstacles = [], plus = (f) => obstacles.push(f); // obstacles : posés à la fin, à des abscisses relevées ici
    const avis = (s, l, L, o) => deco('panneau', { s, l, L, o }), D = [84, 62, 78, 66, 78]; // longueurs des cinq descentes
    /* 1. Prés de la scierie : l'élan, deux murets, trois planches sans danger */
    t.mark('Prés de la scierie').width(5.6).edges('alpage', 'pre'); deco('scierie', { s: 150, l: -74 }); pose('vaches', 34, -17, { n: 5 }); clos(30, 112, 1, 2.6); clos(36, 90, -1, 3.4);
    t.go(24, 8).edel(52, 84, 5, { arc: 0.3 }).spot(44).bumps(36, { amp: 0.5, wave: 12 }).go(38, 8).spot(); pose('grumes', 6, -10); t.go(28, 30, { ease: 4 }).edel(t.s - 8, t.s + 8, 5, { arc: 1.4 }).go(14, 4, { ease: 4 }); collines(t, 2, 36, 2.6, -1); t.bend(20, 62).go(24, 6).spot(t.s - 16);
    pose('panneau', -14, -8.2, { L: [['Planches', 0.44], ['fragiles', 0.44, BOIS.corail]], o: { w: 1.9, h: 1.05 } }); fosse(t); t.go(22, 7).spot(); { const s = t.s - 10.5; plus(() => { barriere(t, s); avis(s - 14, -8, [['Barrière', 0.46], ['Fonce !', 0.42, BOIS.corail]], { w: 2, h: 1.05 }); }); } pose('chalet', 4, -25, { vol: BOIS.sarcelle }); clos(t.s - 20, t.s + 60, 1, 2.4, true);
    t.hump(12, 0.8, { s: t.s + 14 }).go(40, 38, { ease: 3 }).edel(t.s - 30, t.s + 8, 5, { l: -2, l2: 2, arc: 1 }).go(30, 7, { ease: 3 }).spot(t.s - 14); pose('grumes', -20, -10.5, { n: 4 });
    { const s = t.s - 8; plus(() => { troupeau(t, s, { ph: 5 }); avis(s - 22, -8.4, [['Troupeau', 0.5], ['Passe entre deux', 0.32, BOIS.sarcelle]], { w: 2.1, h: 1.05 }); }); }
    /* 2. La coulée aux troncs : une voie sur deux, puis toute la largeur et des abris */
    t.mark('La coulée aux troncs').width(6.2).edges('mont', 'vide').bend(-32, 64).go(54, 10).spot(t.s - 14, -2.5); pose('panneau', -26, -8.4, { L: [['Troncs !', 0.6, BOIS.corail], ['Regarde en haut', 0.34]], o: { w: 2.3, h: 1.15 } }); const a0 = t.s; t.edges(null, 'talus').go(100, 24).spot(a0 + 36, 0).spot(a0 + 76, 0); const a1 = t.s; t.go(12, 7, { ease: 4 }).spot(t.s - 4);
    coulee(t, { haut: a1, bas: a0 + 4, tous: 5.2, v: 6.6, r: 0.46, hz: 1.4, voies: [-3.2, 3.2] }); for (let i = 0; i < 4; i++) t.edel(a0 + 12 + i * 21, a0 + 24 + i * 21, 2, { l: i % 2 ? 3 : -3 });
    /* descente 1, le toboggan : large, roulante, tout l'élan part dans la grande coulée */
    t.bend(32, 100).edges('alpage', 'talus').go(D[0], -19, { ease: 12 }).edel(t.s - 60, t.s - 24, 3, { l: -2.5, l2: 2.5 }).spot(t.s - 40); pose('chalet', -40, -30, { k: 0.9 }); clos(t.s - 82, t.s, -1, 3); t.edges(null, 'vide'); t.width(7).edges('mont').bend(-32, 64).go(62, 11).spot(t.s - 20, -3); pose('panneau', -22, -9.4, { L: [['◄ Abris', 0.6, BOIS.sarcelle]], o: { w: 2.2, h: 0.9 } });
    const b0 = t.s; t.edges(null, 'talus').go(128, 26); const b1 = t.s; t.go(12, 9, { ease: 5 }); coulee(t, { haut: b1, bas: b0 + 2, tous: 6.5, v: 7.2, hz: 2.5, voies: [3.4] }); caissons(t, b0 + 16, 4); for (let i = 0; i < 4; i++) t.edel(b0 + 26 + i * 27, b0 + 38 + i * 27, 2, { l: i % 2 ? 3.4 : -4.6 });
    /* 3. La passerelle des bûcherons */
    t.mark('La passerelle des bûcherons').width(5.25).edges('alpage', 'vide').go(32, 40, { ease: 3 }).go(10, 4, { ease: 3 }); collines(t, 2, 28, 2.6).go(12, 5).spot(t.s - 4).width(3.5).bend(22, 60).go(18, 6); pose('panneau', -6, -6.6, { L: [['Passerelle', 0.46], ['Ne pas s’arrêter', 0.32, BOIS.corail]], o: { w: 2.3, h: 1.05 } }); passerelle(t, '==-==-==', { pente: 7 });
    t.width(5.25).edges('mont').go(14, 6).spot(t.s - 5).go(40, 43, { ease: 3 }).edel(t.s - 6, t.s + 8, 4, { arc: 1.2 }).go(14, 5, { ease: 3 }).spot(t.s - 3);
    /* descente 2, le creux : on plonge pour attaquer le grand mur lancé */
    t.edges('alpage').go(D[1], -24, { ease: 9 }).edel(t.s - 46, t.s - 10, 4).spot(t.s - 20);
    /* 4. Le grand mur */
    t.mark('Le grand mur').width(6.6).edges('alpage').bend(24, 60).ramp(4, 0.7, { s: t.s + 14 }).add(t.s + 18, t.s + 24, (s, l, u) => -1.7 * (1 - u)).go(54, 7).spot(t.s - 18); for (const [ds, c, h] of [[-39, 0, 1.3], [-36.5, 0, 1.5], [-34, 1.13, 2.3], [-31.5, 0.42, 1.7]]) fleur(t, t.s + ds, c, h); pose('chalet', -30, -28, { k: 1.1 }); pose('vaches', -20, -14, { n: 4 }); pose('panneau', -5, -8.8, { L: [['◄ Rondins : sûr', 0.4, BOIS.sarcelle], ['Dalle : ça paie ►', 0.4, BOIS.corail]], o: { w: 2.7, h: 1.1 } });
    t.edges('mont'); const [c0, c1] = couloirs(t, { L: 64 }); t.edel(c0 + 14, c1 - 3, 11, { l: 4.4 }); t.go(9, 5, { ease: 3 }).spot(t.s - 3).go(16, 50, { ease: 3 }).go(35, 7, { ease: 3 }).spot(t.s - 12); { const s = t.s - 25; plus(() => bascule(t, s)); }
    /* descente 3, technique : caissons en chicane, il faut freiner et choisir */
    pose('panneau', 2, -8.6, { L: [['Chicane', 0.5], ['Freine !', 0.42, BOIS.corail]], o: { w: 2, h: 1.1 } }); { const s = t.s, n = 4; t.width(6.4).edges('mont', 'talus').go(D[2], -16, { ease: 9 }).spot(t.s - 14); for (let i = 0; i < n; i++) { const x = s + 18 + i * (D[2] - 30) / (n - 1), k = i % 2 ? 1 : -1; plus(() => t.solid({ kind: 'caisson', s: x, l: k * 4.3, dy: 0.4, hx: 1.5, hy: 0.5, hz: 2.3, pitch: Math.atan(t.slope(x, 2)), mu: 0.4 })); t.edel(x, x, 1, { l: -k * 2.6 }); } }
    /* 5. La galerie boisée */
    { const s = t.s + 11; plus(() => belier(t, s)); } t.mark('La galerie boisée').width(4.9).edges('falaise', 'rail').bend(-30, 60).go(24, 11).spot(t.s - 3); pose('panneau', -4, -7.4, { L: [['Galerie', 0.5], ['Plafond bas', 0.38, BOIS.corail]], o: { w: 2, h: 1.1 } }); const g0 = t.s; t.go(14, 8).go(13, 42, { ease: 2.5 }).go(20, 8, { ease: 2.5 }).spot(t.s - 6); const g1 = t.s; t.ramp(4, 0.7, { s: t.s + 4 }).ramp(4, 0.7, { s: t.s + 21 }).edel(t.s + 8, t.s + 15, 3, { arc: 0.5 }).edel(t.s + 25, t.s + 32, 3, { arc: 0.5 }).go(44, 13).spot(t.s - 5); const g2 = t.s; t.bumps(18, { amp: 0.85, wave: 9, s: t.s + 5 }).go(28, 17); galerie(t, g0, g1, 3.6); galerie(t, g1, g2, 4); galerie(t, g2, t.s, 4.15);
    /* 6. La porte de la scie, puis ses dents */
    t.mark('Les dents de la scie').width(5.25).edges('alpage', 'pre').go(16, 6).spot(t.s - 4).flat(28); t.gate(t.s - 4, { plate: 17 }).spot(t.s - 0.5); t.solid({ kind: 'butoir', s: t.s - 26.5, l: 0, dy: 0.45, hx: 0.2, hy: 0.5, hz: 0.2, yaw: Math.PI / 4, mu: 0.05 }); pose('lame', -5.5, -9.4, { yaw: -0.5 }); pose('grumes', -24, -11, { n: 4 }); t.edges('mont', 'vide').go(38, 44, { ease: 4 }).edel(t.s - 10, t.s + 6, 4, { arc: 1 }).go(16, 6, { ease: 3 }).spot(t.s - 5);
    t.edges('alpage'); for (const [m, p, d, can] of [[6, 42, 9], [6, 46, 9, 1], [6, 50, 9], [8, 52, 11]]) { t.go(m, p, { ease: 2 }).edel(t.s - 2, t.s + 2, 2, { arc: 0.6 }).go(d, -14, { ease: 2 }); if (can) t.spot(t.s - 1); } t.go(12, 6); pose('grumes', -8, -9.5);
    pose('vaches', 12, -14, { n: 5 }); pose('chalet', 34, -27, { vol: BOIS.sarcelle }); t.edges(null, 'pre'); clos(t.s, t.s + 110, 1, 2.6); { const s = t.s + 16; plus(() => troupeau(t, s, { n: 4, ph: 18 })); } t.go(32, 6).spot(t.s - 4); collines(t, 2, 42, 4, -1); t.go(12, 6).spot(t.s - 6).edges('mont', 'vide').go(26, 46, { ease: 3 }).go(16, 5, { ease: 3 }).spot(t.s - 4);
    /* descente 4, le grand saut : raide, une lèvre en bas, réception dans les racines qui remontent */
    pose('panneau', -3, -8, { L: [['Grand saut', 0.5], ['Lâche en l’air', 0.36, BOIS.corail]], o: { w: 2.2, h: 1.1 } }); t.edges('alpage').go(D[3], -29, { ease: 10 }).spot(t.s - 34); { const s = t.s; t.go(10, 0, { ease: 9 }).ramp(5, 0.8, { s: s + 6 }).add(s + 11, s + 18, (x, l, u) => -1.2 * (1 - u)).go(24, 6); fleur(t, s + 9, 0, 1.6); fleur(t, s + 13, 0.86, 2.6); fleur(t, s + 17, 0.2, 2.2); }
    /* 7. Les racines */
    t.mark('Les racines').edges('mont', 'talus').bend(26, 80); deco('racines', { s: t.s + 10, b: t.s + 100 }); t.moguls(92, { amp: 0.6, ws: 9, wl: 5.2, s: t.s + 8 }).go(108, 22).edel(t.s - 88, t.s - 20, 7, { l: -2.6, l2: 2.6 }).spot(t.s - 80).spot(t.s - 44).spot(t.s - 4); collines(t, 2, 28, 2.5); t.go(18, 6); { const s = t.s - 7; plus(() => barriere(t, s)); } t.edges(null, 'vide').go(32, 48, { ease: 3 }).go(20, 6, { ease: 3 }).spot(t.s - 8);
    /* 8. Le dernier mur */
    t.mark('Le dernier mur').width(3.6).edges('alpage').go(16, 4); passerelle(t, '==-==', { pente: 3, lache: 0.6 }); t.width(5.6).edges('mont').go(18, 4).spot(t.s - 6); pose('panneau', -5, -8, { L: [['Dernier mur', 0.44], ['55 %', 0.6, BOIS.corail]], o: { w: 2.1, h: 1.2 } }); t.go(32, 55, { ease: 4 }).edel(t.s - 20, t.s + 8, 6, { arc: 0.8 }).go(18, 5, { ease: 3 }).spot(t.s - 5); t.edges('alpage'); collines(t, 2, 44, 4, -2); t.spot(t.s - 22);
    /* descente 5, la longue : dernière réserve d'élan, avec vue sur la fin */
    t.edges('mont').go(D[4], -21, { ease: 12 }).edel(t.s - 70, t.s - 20, 4, { l: 2.5, l2: -2.5 }).spot(t.s - 46);
    t.width(7).bend(-30, 60).go(58, 11).spot(t.s - 14, -3); const d0 = t.s; t.edges(null, 'talus').go(54, 27); fosse(t, 27); t.go(52, 27); const d1 = t.s; coulee(t, { haut: d1, bas: d0 + 2, tous: 5, v: 8.5, hz: 2.5, voies: [3.4] }); caissons(t, d0 + 14, 4); t.edel(d0 + 24, d0 + 36, 3, { l: 3.4 }).edel(d0 + 78, d0 + 90, 3, { l: 3.4 });
    t.edges('alpage', 'vide').width(6).go(16, 7, { ease: 4 }).spot(t.s - 5).go(34, 50, { ease: 4 }).edges('crete', 'pre').go(24, 13, { ease: 3 });
    t.summit(); const alt = Math.round(this.alt + t.y); pose('panneau', 6, -8.6, { L: [['Col du Mélèze', 0.62], [alt.toLocaleString('fr-FR') + ' m', 0.46, BOIS.corail]], o: { w: 3.6, h: 1.5, pied: 1.2 } }); pose('chalet', 40, -17, { vol: BOIS.corail, k: 1.1, yaw: -0.75 }); clos(t.s + 8, t.s + 62, 1, 2.4, true); t.edel(t.s + 14, t.s + 44, 6); pose('fanions', 22, -11.5); pose('panneau', 64, -8.4, { L: [['Hors catégorie', 0.5], ['Le bois y tient encore moins', 0.3, BOIS.corail]], o: { w: 2.9, h: 1.1 } }); t.flat(70);
    /* obstacles : relevés plus haut, posés une fois le profil tracé */
    for (const f of obstacles) f();
    /* sons : placés d'après le décor posé plus haut */
    const S = this.sons; S.length = 0; const boucle = (name, s, l, range) => S.push({ name, type: 'boucle', s, l, range }), coup = (name, s, l, range, si) => S.push({ name, type: 'coup', s, l, range, when: (T, w) => (si(T, w) ? 1 : 0) });
    for (const q of t.deco) {
      if (q.type === 'scierie') boucle('convoyeur', q.s, q.l, 130);
      if (q.type === 'vaches') coup('cloche', q.s + 12, q.l - 8, 70, (T) => T % 5.3 < 0.12 || T % 8.7 < 0.12);
      if (q.type === 'ravin') { const m = (q.s + q.b) / 2; boucle('eau', m, 0, 95); coup('craquement', m, 0, 80, (T, w) => q.ids.some(([id, d]) => { const u = w.since(id) - d; return u > 0 && u < 0.08; })); }
      if (q.type === 'potence') coup('bois', q.s, 0, 150, (T) => { const u = (T + q.ph) % q.tous; return u > 2.2 && u < 2.35; });
    }
    for (const q of t.deco) {
      if (q.type === 'barriere') { coup('bois', q.s, 0, 70, (T, w) => { const u = q.casse(w); return u >= 0 && u < 0.2; }); coup('craquement', q.s, 0, 70, (T, w) => q.casse(w) >= 0); }
      if (q.type === 'troupeau') coup('cloche', q.s, 0, 80, (T) => T % 2.9 < 0.12);
      if (q.type === 'pivot') coup('bois', q.s, q.l, 60, (T, w) => w.since(q.id) > 0.7);
    }
    for (const g of t.gates) coup('bois', g.s, 0, 60, (T, w) => w.fired[g.id] !== undefined);
    for (const [s, d] of [[a0 + 80, 180], [b0 + 70, 160], [t.marks.find((m) => m.name === 'Les racines').s + 100, 170]]) boucle('foret', s, -20, d); boucle('vent', t.col + 40, 0, 220);
  },
  /** Hors catégorie : trois motifs qui tournent, tout se resserre avec k (planches, troncs, murs). */
  endless(t, k, r) {
    const u = 1 - Math.exp(-(k - 0.2) / 4), d = (a, b) => lerp(a, b, u), pct = (a, b) => d(a, b) + r() * 3, motif = (k - 1) % 3, deco = (type, o) => t.deco.push({ type, ...o }), debut = t.s;
    const racines = (L) => { deco('racines', { s: t.s + 6, b: t.s + L }); t.edges('mont', 'talus').moguls(L, { amp: d(0.55, 0.95), ws: 9, wl: 5.2, s: t.s + 4 }).go(L + 8, d(17, 27)).edges(null, 'vide'); };
    const dents = (n) => { for (let i = 0; i < n; i++) t.go(6 + (i % 2) * 1.5, pct(42, 56), { ease: 2 }).go(9, -13, { ease: 2 }); };
    const mur = (a, b) => t.go(26, pct(a, b), { ease: 3 }).edel(t.s - 6, t.s + 6, 3, { arc: 1 }).go(24, 6, { ease: 3 }).spot(t.s - 7);
    /* mise en jambes : bosses, dents ou racines */
    t.mark('Hors catégorie ' + k).width(6).edges(motif ? 'mont' : 'alpage', 'vide').bend(30, 62).go(20, 8); collines(t, 2, 34, d(2.4, 4.2), 1).go(10, 6).spot(t.s - 4);
    if (motif === 0) mur(43, 57); else if (motif === 1) dents(3 + (k > 5)); else racines(46); t.go(14, 6, { ease: 4 }).spot(t.s - 5);
    /* passerelle : de plus en plus étroite, penchée et pressée ; demi-planches dès le 3e morceau */
    t.edges('alpage', 'vide').width(d(3.7, 2.7)).go(18, 5); passerelle(t, [['==-=', '=-==-=', '=-=-=='], ['=-g=d-=', '=g=-=d=', '=-g-=d-=']][k > 2 ? 1 : 0][motif], { pente: d(3, 14), lache: d(0.75, 0.3), hz: d(3.4, 2.4) });
    /* coulée : troncs plus rapides et plus serrés, tranchées de planches en travers */
    t.width(7).go(16, 5).spot(t.s - 5).edges('mont').bend(-30, 62).go(54, 10).spot(t.s - 14, -3); const a = t.s, n = 2 + Math.min(2, k >> 1), L = 14 + n * 27, p = d(23, 32); t.edges(null, 'talus'); for (let i = 0; i < n; i++) { t.go(i ? 19.5 : 33.5, p); if (i < Math.min(k, n)) fosse(t, p); else t.go(7.5, p); }
    const b = t.s; t.go(14, 6, { ease: 4 }).spot(t.s - 4); coulee(t, { haut: b, bas: a + 2, tous: d(5.5, 3.2), v: d(8, 12), hz: 2.5, voies: [3.4], ph: r() * 5 }); caissons(t, a + 14, n); t.edel(a + 24, a + 34, 3, { l: 3.4 });
    /* sortie : le mur, avec ou sans palier */
    t.width(5.4).edges(null, 'vide').go(18, 6); if (motif === 1) racines(40); if (motif === 2) t.go(12, pct(42, 52), { ease: 3 }).go(8, 4, { ease: 2.5 }); t.go(8, 4, { ease: 4 }).edges('alpage').go(56 + (k % 3) * 14, -d(15, 30), { ease: 10 }).spot(t.s - 22); if (k % 2) t.ramp(5, d(0.6, 1), { s: t.s + 6 }); t.go(22, 4, { ease: 8 }).edges('mont'); mur(46, 60); t.go(14, 7).spot(t.s - 4);
    /* un obstacle avant les bosses, un autre après la coulée (hash plutôt que r() : le tracé ne bouge pas) */
    const poser = [(s) => barriere(t, s, { v: d(10.5, 13) }), (s) => troupeau(t, s, { n: 3 + (k > 4), v: d(1.7, 2.6), d: -1, ph: hash(k, 71) * 30 }), (s) => belier(t, s, { T0: d(4.6, 3.3), ph: hash(k, 72) * 4 }), (s) => bascule(t, s, { l: 2.6 })];
    poser[(k - 1) % 4](debut + 7); poser[(k + 1) % 4](b + 23);
  },
};
