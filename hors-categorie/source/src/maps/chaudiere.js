// La Chaudière : le flanc d'un volcan qui respire, jusqu'à la lèvre du cratère.
// Code couleur de la map : vapeur turquoise = ça pousse ; orange = ça tue ; croûte sombre = ça passe.
import { smooth, lerp, clamp, hash, noise2 } from '../core/math.js';
import { COLS } from '../core/terrain.js';

/* ================= respiration ================= */
const cyc = (t, c) => { const u = (t / c.T + c.ph) % 1; return u < 0 ? u + 1 : u; };
/** 0 = calme (pendant la part `o` du cycle), 1 = plein souffle. La lave monte lentement : c'est l'avertissement. */
const souffle = (t, c) => { const u = cyc(t, c); return smooth(c.o, c.o + (c.kind === 'coulee' ? 0.18 : 0.1), u) * smooth(1, 0.92, u); };
const PROF = 0.7, LAC = 15, COL = 501;             // profondeur des rigoles ; lac sous la lèvre ; altitude relative du col (décor)
/** Niveau de lave au-dessus du fond de la rigole ; la pulsation descend de la montagne vers la vallée. */
const niveau = (t, c, l) => lerp(-0.35, 0.62, souffle(t - (l + 6) / 14, c));

/* ================= obstacles (posés sur une piste déjà tracée) ================= */
/** Coulée transversale : rigole de L m qui commence en s. */
function coulee(t, s, { L = 6, T = 5.4, ph = 0, o = 0.55, ko = 0.6 } = {}) {
  const c = { kind: 'coulee', s: s + L / 2 + 1.5, L, T, ph, o }; t.deco.push(c);
  t.add(s, s + L + 3, (x) => -PROF * smooth(s, s + 1.5, x) * smooth(s + L + 3, s + L + 1.5, x), { wide: true }).surface(s - 0.4, s + L + 3.4, { paint: 'c', name: 'croûte', mu: 0.95 });
  t.hazard({ kind: 'lave', s0: s + 0.6, s1: s + L + 2.4, ko, drag: 1.7, why: 'brule', depth: (x, a, y, l) => t.baseH(a) - PROF + niveau(x, c, l) - (y - 0.8) });
}
/** Geyser : colonne de vapeur verticale de rayon R. role : 'barre' (à éviter) ou 'souffleur' (à prendre). */
function geyser(t, s, l, { R = 1.6, T = 4.8, ph = 0, o = 0.56, a = 33, h = 6.5, role = 'barre', fond = 0 } = {}) {
  const c = { kind: 'geyser', s, l, R, T, ph, o, h: h + fond, role, y: fond ? t.baseH(s) - fond : null }, y0 = t.baseH(s); t.deco.push(c);
  t.field({ s0: s - R, s1: s + R, f: (x, p, y, q, out) => { const u = y - y0; if (u > h || Math.hypot(p - s, q - l) > R) return; const e = souffle(x, c); if (e > 0) { out.y = a * e * smooth(h, h * 0.55, u); if (role === 'souffleur') out.x = out.y * 0.17; } } });
}
/** Bombe volcanique : retombe en boucle au même point (marqué au sol), reste un instant, éclate. */
const CHUTE = 1.7, POSE = 0.7;
function bombe(t, s, l, { T = 4.8, ph = 0, r = 0.75 } = {}) {
  const c = { kind: 'bombe', s, l, T, ph, r }; t.deco.push(c);
  t.solid({ type: 'ball', kind: 'bombe', r, s, l, dy: 0.32, mu: 0.6, crush: true, move: (x, o) => { const u = CHUTE - cyc(x, c) * T; if (u > 0) { o.y += 13 * u + 7 * u * u; o.l -= 3.2 * u; o.s += 1.6 * u; } else if (u < -POSE) o.off = true; } });
}
/** Gouffre de lave : trou de L m, sur toute la largeur ou pour l > l0. */
function gouffre(t, s, L, { fond = 5, l0 = -99 } = {}) {
  const y = t.baseH(s + L / 2) - fond; t.deco.push({ kind: 'gouffre', s: s + L / 2, L, y, l0 });
  if (l0 < -50) t.gap(L, { s, depth: 26 }); else t.add(s, s + L, (x, l) => (l > l0 ? -26 : 0));
  t.hazard({ kind: 'lave', s0: s - 1, s1: s + L + 1, ko: 0.12, drag: 3, why: 'brule', depth: (x, a, p) => y - (p - 0.8) });
}
/** Rochers incandescents : ils sortent d'une bouche en haut (s1), dévalent leur sillon et éclatent en bas (s0). */
const SORT = 0.9;
function roule(t, s0, s1, l, { ph = 0, v = 7.5, r = 1 } = {}) {
  const D = (s1 - s0) / v, c = { kind: 'roule', s: s1, s0, l, r, v, T: SORT + D + 1.9, ph }; t.deco.push(c);
  t.solid({ type: 'ball', kind: 'boule', r, s: s1, l, dy: r, mu: 0.6, crush: true, range: [s0 - r - 1, s1 + r + 1], move: (x, o, w) => { const u = cyc(x, c) * c.T - SORT; if (u > D) { o.off = true; return; } o.s = s1 - v * Math.max(0, u); o.y = w.terrain.height(o.s, l) + r - (u < 0 ? 2.5 * u * u / (SORT * SORT) : 0); o.spin = v * Math.max(0, u) / r; } });
}
/** Vague de piliers : une rangée monte et redescend de proche en proche ; le passage libre se déplace. */
const leve = (t, c, i) => { const u = cyc(t - i * c.T * 0.19, c); return 0.14 * smooth(0.36, 0.42, u) + 1.15 * smooth(0.62, 0.74, u) * smooth(1, 0.88, u) - 0.14 * smooth(0.94, 1, u); };
function vague(t, s, { T = 5.2, ph = 0 } = {}) {
  const W = t.halfW(s), n = Math.max(4, Math.round(2 * W / 2)), w = 2 * W / n, c = { kind: 'vague', s, l: 0, T, ph, n, w }; t.deco.push(c);
  for (let i = 0; i < n; i++) t.solid({ kind: 'pilier', s, l: -W + w * (i + 0.5), dy: -2.3, hx: 0.75, hy: 2, hz: w / 2 - 0.12, mu: 0.8, move: (x, o) => { o.y += leve(x, c, i) + (leve(x, c, i) > 0.02 ? 0.26 : 0); } });
}
/** Arche en surplomb : elle craque à l'approche, puis deux blocs tombent ; la voie de gauche reste libre. */
const CRAQUE = 1.5;
function arche(t, s, { avant = 26 } = {}) {
  const id = t.id('arc'); t.trigger({ id, s0: s - avant, s1: s - avant + 6, y0: -2, y1: 9 }); t.deco.push({ kind: 'arche', s, l: 0, id });
  [[2.9, 0], [0.65, 0.3]].forEach(([l, r], i) => t.solid({ kind: 'voussoir', s, l, dy: 5.3, hx: 0.95, hy: 0.65, hz: 1.15, mu: 0.7, crush: true, move: (x, o, w) => { const u = w.since(id); if (u < 0) return; const f = u - CRAQUE - r, sol = w.terrain.height(s, l) + 0.5; if (f <= 0) { o.roll = 0.035 * Math.sin(u * 38 + i); return; } o.y = Math.max(sol, o.y - 5.5 * f * f); o.roll = (i ? -1 : 1) * 0.12 * Math.min(1, f); const e = f - 2.2; if (e > 0) o.y -= 1.3 * e; if (e > 1.1) o.off = true; } }));
}
/** Souffle latéral : la paroi crache un jet horizontal qui pousse vers le vide. */
function lateral(t, s, { T = 4.6, ph = 0, o = 0.6, a = 15, R = 1.7 } = {}) {
  const c = { kind: 'lateral', s, l: 0, T, ph, o, R }, W = t.halfW(s); t.deco.push(c);
  t.field({ s0: s - R, s1: s + R, f: (x, p, y, q, out) => { if (y - t.baseH(p) > 3 || q < -W - 1 || q > W + 0.5) return; const e = souffle(x, c); if (e > 0) out.z = a * e * smooth(W + 0.5, 0.5, q); } });
}
const cendre = (t, s0, s1, o = {}) => t.surface(s0, s1, { roll: 0.13, paint: 'a', name: 'cendre', ...o });

/* ================= verbes de tracé (avancent le curseur) ================= */
const palier = (t, len = 14, pct = 9, l = 0) => t.go(len, pct).spot(t.s - Math.min(6, len / 2), l);
/** Coussins de lave : n collines de h m, une tous les w m. Trop vite, on décolle à chaque sommet. */
const coussins = (t, n, h, w, l = 0) => { const N = Math.round(w * 2), a = t.s; t.go(4, 0, { ease: 4 }); for (let i = 0; i < n; i++) for (let j = 0; j < N; j++) t.go(0.5, 100 * Math.PI * h / w * Math.sin((j + 0.5) / N * 6.28319), { ease: 0 }); for (let i = 0; i < n; i++) { const c = a + 4 + w * (i + 0.5); t.spot(c, l).edel(c - w * 0.22, c + w * 0.3, 4, { arc: 0.9 }); } return t; };
/** Vraie descente, entrée et sortie arrondies. */
const plonge = (t, len, pct, l = 0) => { const a = t.s; t.go(len, -pct, { ease: 14 }); for (let d = 22; d < len - 8; d += 44) t.spot(a + d, l); return t.edel(a + 12, a + len - 6, Math.round(len / 9), { l }); };
/** Montée semée d'obstacles : [décalage, l, phase] */
const seme = (t, len, pct, pose, L, o = {}) => { const a = t.s; t.go(len, pct); L.forEach(([d, l, ph]) => pose(t, a + d, l, { ph, ...o })); return t; };
/** Palier traversé par une coulée, crête adoucie pour garder les roues au sol avant la lave. */
function passage(t, ph, { avant = 18, apres = 7, pct = 7, L = 6, l = 0, ...c } = {}) { const a = t.s; t.go(avant + L + 3 + apres, pct, { ease: 13 }).spot(a + avant - 6, l); coulee(t, a + avant, { L, ph, ...c }); return t; }
/** Gouffre à colonnes de basalte : elles s'enfoncent après le passage, puis remontent. */
function orgues(t, n, { pas = 3.2, hx = 1.38, hz = 2.6, l = () => 0, delai = 0.4, pct = 6 } = {}) {
  const L = n * pas + 0.5, s = t.s + 0.5; t.go(L + 1, pct, { ease: 4 }); gouffre(t, s, L); const pitch = Math.atan(pct / 100);
  for (let i = 0; i < n; i++) { const c = s + 0.25 + pas * (i + 0.5), id = t.id('org'), z = l(i); t.trigger({ id, s0: c - hx, s1: c + hx, l0: z - hz - 0.3, l1: z + hz + 0.3, y0: -1, y1: 3 }); t.solid({ kind: 'orgue', s: c + 4 * pitch, l: z, dy: -4 - 4 * pitch * pct / 100, hx, hy: 4, hz, pitch, mu: 1, move: (T, o, w) => { const f = w.fired[id], u = f === undefined ? -1 : T - f - delai; if (u > 0) o.y -= 5.5 * smooth(0, 2.2, u) * smooth(6.4, 4.2, u); } }); }
  return t;
}
/** Marche trop haute : souffleur à droite, rampe de cendre à gauche. */
function marche(t, h, ph, { T = 5, l = 2.7, R = 2.3, rampe = 15, a = 26 } = {}) {
  const s = t.s; t.step(h); t.add(s - rampe, s + 0.25, (x, z, u) => h * u * smooth(0.9, 0.1, z)); cendre(t, s - rampe, s + 0.5, { l1: 0.4 });
  geyser(t, s - R - 0.5, l, { R, T, ph, o: 0.4, a, h: h + 4.5, role: 'souffleur' }); t.edel(s - 5, s + 7, 6, { l, arc: h + 1.2 }); return t;
}
/** Gouffre à souffleur : un jet porte par-dessus la lave, une vire de cendre passe à gauche. */
function envol(t, ph, { L = 10, bord = 1.1, a = 34 } = {}) {
  const s = t.s + 1; t.go(L + 2, 5); gouffre(t, s, L, { fond: 6, l0: bord }); cendre(t, s - 4, s + L + 3, { l1: bord, roll: 0.15 });
  geyser(t, s + L / 2, 3.2, { R: 2.2, T: 5, ph, o: 0.4, a, h: 6, role: 'souffleur', fond: 6 }); t.edel(s - 1, s + L + 1, 6, { l: 3.2, arc: 2.4 }); return t;
}

/* ================= palette et sol ================= */
const PAL = {
  sky: ['#35124a', '#b02866', '#ff7f55'], cloud: '#ffa27f', cloudAmt: 0.42, sun: '#ffe7b0', halo: '#ff8a5c', sunAz: 74, sunEl: 42, sunSize: 0.04, stars: 0.12,
  fog: '#d9506a', fogD: 0.00062, shade: '#7446a0', light: '#fff3e2',
  ground: '#5a2a63', ground2: '#6c3574', rock: '#3d1d50', rock2: '#4e2762', rockAt: 0.34,
  track: '#e2a0a8', track2: '#cd8496', edge: '#ffe0bf', ruts: 1, a: '#f8d3cb', b: '#e9e145', c: '#3a1a48',
  far: '#54235f', far2: '#7a2f6c', cap: '#8f3a72', capAt: 1e6, pole: '#23c9b8', pole2: '#fff1da', dust: '#efb9b8',
};
const LAVE = { c1: '#ff4d17', c2: '#ff8a22', c3: '#ffe04a', scale: 0.34, speed: [0.05, -0.55], amt: 0.56, amt3: 0.2 };
const glsl = (h) => `vec3(${[1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).toFixed(4); }).join(',')})`;
// vP.y < 0,33 = chaleur (près d'une lave) ; vP.x < 0,33 = dépôts de soufre : canaux libres sous le seuil de peinture.
const SOL = (B) => `{ float bat=.5+.5*sin(uT*1.16+q.x*.04);
  float v1=abs(vno(q*vec2(.27,.31)+7.)-.5); float br=step(v1,.02+.016*n2)*step(.47,n1)*step(3.,d)*step(.42,N.y);
  c=mix(c,mix(${glsl('#d8361c')},${glsl('#ff9a2e')},step(v1,.009+.006*bat)),br);
  float so=vP.x*3.*step(vP.x,.34),ra=vno(vec2(q.x*.8,vWY*.13)),rb=vno(vec2(q.x*1.5+9.,vWY*.2)); c=mix(c,${glsl('#e3d63a')},step(1.02,so*.62+ra*.7)*step(.2,d)); c=mix(c,${glsl('#2cc4b4')},step(1.1,so*.62+rb*.62)*step(.2,d));
  float mur=step(N.y,.62)*step(d,.3); c=mix(c,mix(cR,cR2*1.25,step(.5,vno(vec2(q.y*.7,vWY*.35)))),mur);
${B.map(([s, l, r]) => `  { vec2 e=(q-vec2(${s.toFixed(1)},${l.toFixed(1)}))/${r.toFixed(1)}; float a=length(e)+(n2-.5)*.24+(n1-.5)*.2; if(a<1.12&&d>.4){ c=mix(${glsl('#ff8a2e')},${glsl('#f4ec52')},step(a,.96)); c=mix(c,${glsl('#1fae9f')},step(a,.76)); c=mix(c,${glsl('#57e0cd')},step(a,.6)); c=mix(c,${glsl('#c4fff0')},step(a,.26+.03*bat)); } }`).join('\n')}
  float ch=(vP.y*3.*step(vP.y,.34)+(n2-.5)*.22)*max(step(.1,d),mur); c=mix(c,c*vec3(1.6,.95,.85)+vec3(.05,.004,0.),step(.3,ch)); c=mix(c,mix(c,${glsl('#ff7a2e')},.42),step(.68,ch));
  float cr=step(.5,vP.z); float v2=abs(vno(q*vec2(.85,.8)+3.)-.5); c=mix(c,mix(${glsl('#ff5a1c')},${glsl('#ffc23a')},step(v2,.016)),cr*step(v2,.036));
}`;
/** Teinte de chaleur et de soufre cuite dans la grille du sol. */
function teinte(t) {
  let s0 = -1, A = []; t.paintFn = (s, l, h, P, q, d) => {
    if (s !== s0) { s0 = s; A = t.deco.filter((c) => (c.kind === 'coulee' || c.kind === 'gouffre' || c.kind === 'geyser' || c.kind === 'soufre') && Math.abs(c.s - s) < (c.L || 2) / 2 + 12); }
    for (const c of A) {
      if (c.kind === 'coulee' || c.kind === 'gouffre') { if (P[q + 2] < 0.34) P[q + 2] = Math.max(P[q + 2], 0.33 * smooth(l > 0 ? 5.5 : 8, 0.5, Math.abs(s - c.s) - c.L / 2 - 1)); }
      else if (P[q + 1] < 0.34) { const r = c.kind === 'geyser' ? Math.hypot(s - c.s, l - c.l) / (c.R * 1.9) : (l < 0 ? Math.abs(s - c.s) / c.L * 2 : 9); P[q + 1] = Math.max(P[q + 1], 0.33 * smooth(1, 0.45, r) * (c.kind === 'soufre' ? smooth(15, 7, d) : 1)); }
    }
  };
}

/* ================= solides ================= */
const T1 = '#8d4a80', T2 = '#a35a8a', C1 = '#4a2359', C2 = '#5b2c68';
/** Colonne hexagonale : flancs sombres, dessus clair. */
function hexa(b, r, h, x, y, z, side = C1, top = T1, o = {}) { const { THREE } = o.kit; b.geo(new THREE.CylinderGeometry(r, r * (o.pied || 1), h, 6, 1, true), [x, y - h / 2, z], side, { rot: [0, o.yaw || 0, 0], unlit: o.unlit }); if (top) b.geo(new THREE.CircleGeometry(r, 6).rotateX(-Math.PI / 2).rotateY(Math.PI / 6), [x, y, z], top, { rot: [0, o.yaw || 0, 0], unlit: o.unlit }); return b; }
const looks = {
  orgue(kit, o) {
    const b = kit.sculpt(), n = Math.round(2 * o.hz / 1.35), w = 2 * o.hz / n; for (let i = 0; i < n; i++) for (const k of [-1, 1]) { const z = -o.hz + w * (i + 0.5) + k * w * 0.12, x = k * o.hx * 0.5, j = i * 2 + (k > 0), y = o.hy - 0.05 * ((j * 7) % 3) / 2; hexa(b, 0.86, 4.3, x, y, z, j % 3 ? C1 : C2, j % 2 ? T1 : T2, { kit }); hexa(b, 0.86, 4, x, y - 4.3, z, '#ff6a22', null, { kit, unlit: true }); }
    return b.mesh({ cast: false });
  },
  bombe(kit, o) {
    const b = kit.sculpt(); b.ball(o.r, [0, 0, 0], '#33163f', { detail: 1 }); b.ball(o.r * 1.02, [0, 0, 0], '#ff7a22', { detail: 0, rot: [0.5, 0.4, 0.2], scale: [0.93, 0.93, 0.93], unlit: true }); const G = kit.sculpt(), g = new kit.THREE.Group(); G.cone(o.r * 0.95, 4.6, [0, 2.5, 0], '#ff8a2a', { seg: 7, unlit: true }); G.cone(o.r * 0.55, 3, [0, 1.9, 0], '#ffe04a', { seg: 6, unlit: true });
    const f = G.mesh(); f.rotation.x = -0.24; g.add(b.mesh(), f); g.userData.anim = (t, s, P) => { f.visible = P.vy < -2; }; return g;
  },
  boule(kit, o) { // bloc de roche anguleux, fendu de lave
    const b = kit.sculpt(), r = o.r; b.ball(r * 0.86, [0, 0, 0], '#ff6a1e', { detail: 1, unlit: true }); [[0.34, 0.3, 0.1, 0.78], [-0.36, 0.16, 0.24, 0.74], [0.04, -0.4, 0.18, 0.76], [0.1, 0.12, -0.42, 0.72], [-0.3, -0.22, -0.3, 0.66], [0.08, 0.36, 0.36, 0.6]].forEach(([x, y, z, k], i) => b.box([k * r * 1.25, k * r * 1.1, k * r * 1.2], [x * r, y * r, z * r], i % 2 ? '#5b2c68' : '#33163f', { rot: [i * 1.1, i * 0.7, i * 1.9], bevel: r * 0.24, taper: [0.8, 0.85] })); return b.mesh();
  },
  pilier(kit, o) { // basalte à tête citron : se voit poindre avant de monter
    const b = kit.sculpt(); b.box([o.hx * 2, 3.5, o.hz * 2], [0, -0.25, 0], C2, { bevel: 0.24 }); b.box([o.hx * 2, 0.34, o.hz * 2], [0, 1.67, 0], '#ece54a', { bevel: 0.1 }); b.box([o.hx * 1.3, 0.16, o.hz * 1.3], [0, 1.92, 0], T2, { bevel: 0.05 }); b.box([o.hx * 2.02, 0.12, o.hz * 2.02], [0, 1.0, 0], '#ff7a22', { unlit: true }); return b.mesh();
  },
  voussoir(kit, o) {
    const b = kit.sculpt(); b.box([o.hx * 2, o.hy * 2, o.hz * 2], [0, 0, 0], '#b8688f', { bevel: 0.2, taper: [0.92, 1] }); b.box([o.hx * 1.5, 0.14, o.hz * 1.7], [0, o.hy, 0], '#e2a0a8', { bevel: 0.05 }); b.both((k) => b.box([o.hx * 1.7, 0.12, 0.1], [0, -0.1 * k, k * o.hz], '#ff7a22', { rot: [0.5, 0, 0], unlit: true })); b.box([0.1, o.hy * 1.5, 0.14], [-o.hx, 0, 0.25], '#ff7a22', { rot: [0.55, 0, 0], unlit: true }); b.box([0.1, o.hy, 0.12], [-o.hx, 0.1, -0.4], '#ffd445', { rot: [-0.6, 0, 0], unlit: true }); return b.mesh();
  },
  porte(kit, o) {
    const b = kit.sculpt(), n = Math.round(2 * o.hz / 1.15), w = 2 * o.hz / n; for (let i = 0; i < n; i++) { const u = Math.abs(i - (n - 1) / 2) / n; hexa(b, 0.66, o.hy * 2 + 0.9, 0, o.hy + 0.35 - u * 1.1 + (i % 2) * 0.12, -o.hz + w * (i + 0.5), i % 2 ? C1 : C2, i % 2 ? T1 : T2, { kit }); }
    b.both((k) => { b.cyl(0.62, 0.62, 0.12, [-0.68, 0.35, k * o.hz * 0.42], '#23c9b8', { axis: 'x', seg: 6, unlit: true }); b.cyl(0.3, 0.3, 0.14, [-0.7, 0.35, k * o.hz * 0.42], '#fff1da', { axis: 'x', seg: 6, unlit: true }); }); b.box([0.1, 0.16, o.hz * 0.6], [-0.66, 0.35, 0], '#23c9b8', { unlit: true }); return b.mesh();
  },
};

/* ================= nappes de lave ================= */
const COLS2 = [...COLS];
/** Bande de lave posée au fond d'une rigole ou d'un gouffre, sur toute la largeur du paysage. haut(l, t) = niveau au-dessus du fond. */
function nappe(ctx, c, demi, haut, { L = COLS2, sol = null } = {}) {
  const { THREE, terrain: T } = ctx, S = [-demi, -demi * 0.36, demi * 0.36, demi], n = L.length, m = S.length, p = new Float32Array(n * m * 3), base = new Float32Array(n * m), idx = [], in0 = c.L / 2 - 0.4;
  L.forEach((l, i) => { const a = sol ? sol(l) : T.height(c.s - in0, l), b = sol ? a : T.height(c.s + in0, l); S.forEach((d, j) => { const w = ctx.toWorld(c.s + d, l, 0), k = i * m + j; p[k * 3] = w.x; p[k * 3 + 2] = w.z; base[k] = lerp(a, b, (d + in0) / (2 * in0)); }); });
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, d = a + m, e = d + 1; idx.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry(), A = new THREE.BufferAttribute(p, 3); g.setAttribute('position', A); g.setIndex(idx); const set = (t) => { for (let i = 0; i < n; i++) { const h = haut(L[i], t); for (let j = 0; j < m; j++) p[(i * m + j) * 3 + 1] = base[i * m + j] + h; } A.needsUpdate = true; };
  set(0); g.computeBoundingSphere(); const M = new THREE.Mesh(g, ctx.lave); M.userData.c = c.s; ctx.scene.add(M); ctx.scatter.items.push(M); ctx.onFrame((t, dt, { s }) => { if (Math.abs(c.s - s - 90) < 190) set(t); }); return M;
}

/* ================= chaîne de volcans au loin ================= */
// [azimut°, distance, échelle, rotation] : suivent en partie le joueur, donc un cône reste en vue quel que soit le cap de la route.
const VOLCANS = [[-56, 2700, 1, 0], [-9, 2950, 0.92, 1.1], [-101, 2650, 0.84, -0.9]];
function cones(ctx) {
  const { THREE, stage } = ctx, N = 46, R = [78, 104, 140, 185, 240, 305, 380, 470, 580, 720, 900, 1150], sun = stage.sunDir, C = new THREE.Color(), V = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(), X = new THREE.Matrix4();
  const h = (i, j) => { const r = R[i], a = j / N * 6.2832, br = Math.exp(-(((a - 1.9) / 0.34) ** 2)); return -90 + 1180 * Math.exp(-r / 560) - (i < 2 ? 80 * br : i < 4 ? 30 * br : 0) + (noise2(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + r / 210, 4) * 0.1 + noise2(j * 0.9, r / 160, 8) * 0.05) * r ** 0.86; };
  const P = (i, a) => { const u = a / 6.2832 * N, j = Math.floor(u), q = R[i]; return [Math.cos(a) * q, lerp(h(i, (j + N) % N), h(i, (j + 1 + N) % N), u - j), Math.sin(a) * q]; }, TON = [['#3a154c', '#4f1c59', '#6b2963'], ['#431a54', '#5c2362', '#7a316a'], ['#5d2463', '#7c306b', '#9a3f70']];
  const F = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshToonMaterial({ gradientMap: ctx.kit.RAMP, fog: false }), 3 * 13); F.frustumCulled = false; ctx.scene.add(F);
  const L = VOLCANS.map(([az, d, k, ry], v) => {
    const pos = [], col = [], cr = Math.cos(ry), sr = Math.sin(ry), tri = (A, B, D, c) => { pos.push(...A, ...B, ...D); C.set(c); for (let q = 0; q < 3; q++) col.push(C.r, C.g, C.b); }, face = (A, B, D, i) => { V.set(...A); U.set(...B).sub(V); W.set(...D).sub(V); U.cross(W).normalize(); if (U.y < 0) U.negate(); const q = (U.x * cr + U.z * sr) * sun.x + U.y * sun.y + (U.z * cr - U.x * sr) * sun.z, T = TON[i < 3 ? 0 : i < 7 ? 1 : 2]; tri(A, B, D, T[q > 0.52 ? 2 : q > 0.3 ? 1 : 0]); };
    for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < N; j++) { const a = j / N * 6.2832, b = (j + 1) / N * 6.2832, A = P(i, a), B = P(i, b), D = P(i + 1, a), E = P(i + 1, b); (i + j) & 1 ? (face(A, B, D, i), face(B, E, D, i)) : (face(A, B, E, i), face(A, E, D, i)); }
    for (const [a0, fin, w, f] of [[1.9, 11, 1.5, 1], [1.38, 8, 1, 2], [2.45, 9, 1.05, 3], [0.9, 6, 0.8, 4], [3, 6, 0.8, 5]]) { let q = null; for (let i = 0; i <= fin; i++) { const u = i / fin, a = a0 + 0.2 * Math.sin(i * 1.15 + f * 2 + v) * Math.min(1, i / 3), e = w * (15 + 9 * Math.sin(i * 1.9 + f)) * (1 - 0.75 * u * u) / R[i], up = (x) => [x[0] * 1.006, x[1] + 8, x[2] * 1.006], A = up(P(i, a - e)), B = up(P(i, a + e)), K = up(P(i, a - e * 0.4)), M = up(P(i, a + e * 0.4)); K[1] += 4; M[1] += 4; if (q) { tri(q[0], q[1], B, '#ff6420'); tri(q[0], B, A, '#ff6420'); tri(q[2], q[3], M, '#ffd445'); tri(q[2], M, K, '#ffd445'); } q = [A, B, K, M]; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); const G = new THREE.Group(), M = new THREE.Mesh(g, ctx.kit.glow('#fff', { vertex: true, fog: false, side: 2 })); M.rotation.y = ry; G.add(M); G.scale.setScalar(k);
    // halo du cratère : trois anneaux plats dans un seul maillage
    const hp = [], hc = [], hi = []; let r0 = 0; for (const [r1, o] of [[230, 0.55], [380, 0.34], [560, 0.18]]) { const n = hp.length / 3; for (let i = 0; i <= 40; i++) for (const r of [r0, r1]) { hp.push(Math.cos(i / 40 * 6.2832) * r, Math.sin(i / 40 * 6.2832) * r, 0); C.set('#ff8a3c'); hc.push(C.r, C.g, C.b, o); } for (let i = 0; i < 40; i++) hi.push(n + i * 2, n + i * 2 + 1, n + i * 2 + 2, n + i * 2 + 1, n + i * 2 + 3, n + i * 2 + 2); r0 = r1; }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hg.setAttribute('color', new THREE.Float32BufferAttribute(hc, 4)); hg.setIndex(hi); const H = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: 2 })); H.position.y = 960; H.renderOrder = -5; G.add(H); ctx.scene.add(G);
    for (let i = 0; i < 13; i++) F.setColorAt(v * 13 + i, C.set(i < 1 ? '#ff8a4a' : i < 4 ? '#7a2a60' : i < 8 ? '#a63d6c' : '#d65d74')); return { G, H, k, x: Math.cos(az * Math.PI / 180) * d, z: Math.sin(az * Math.PI / 180) * d };
  });
  ctx.onFrame((t, dt, { cam }) => {
    L.forEach(({ G, H, k, x, z }, v) => { G.position.set(x + cam.position.x * 0.82, cam.position.y * 0.5, z + cam.position.z * 0.82); H.quaternion.copy(cam.quaternion); H.scale.setScalar(1 + 0.05 * Math.sin(t * 1.16 + v)); for (let i = 0; i < 13; i++) { const u = (i + (t * 0.045 + v * 0.3) % 1) / 13, r = (44 + 230 * u ** 1.2) * k, e = Math.min(1, u * 8) * Math.min(1, (1 - u) * 5); X.makeScale(r * e, r * e * 0.8, r * e); X.setPosition(G.position.x + (30 + 820 * u ** 1.7 + 55 * Math.sin(i * 2.4)) * k, G.position.y + (930 + 820 * u) * k, G.position.z + 60 * Math.cos(i * 1.7) * k); F.setMatrixAt(v * 13 + i, X); } }); F.instanceMatrix.needsUpdate = true;
  });
}

/* ================= vapeur, cibles, lumières : un maillage instancié par famille ================= */
function vivant(ctx) {
  const { THREE, terrain: T, kit, fx } = ctx, N = 140, X = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), at = new Map();
  const lobes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshToonMaterial({ gradientMap: kit.RAMP, transparent: true, opacity: 0.88, emissive: '#7f8ea6' }), N), cibles = new THREE.InstancedMesh(new THREE.RingGeometry(0.86, 1, 22).rotateX(-Math.PI / 2), kit.glow('#fff1a8', { side: 2 }), 8);
  for (const m of [lobes, cibles]) { m.frustumCulled = false; ctx.scene.add(m); } lobes.setColorAt(0, C.set('#fff')); const pos = (c) => { let w = at.get(c); if (!w) at.set(c, (w = ctx.toWorld(c.s, c.l, c.y ?? T.height(c.s, c.l)))); return w; };
  const feux = [0, 1].map(() => { const l = new THREE.PointLight('#ff7a2a', 0, 26, 1.6); ctx.scene.add(l); return l; });
  ctx.onFrame((t, dt, { s }) => {
    let k = 0, r = 0; const chauds = [], put = (w, dx, dy, dz, sx, sy, c) => { if (k >= N) return; X.makeScale(sx, sy, sx); X.setPosition(w.x + dx, w.y + dy, w.z + dz); lobes.setMatrixAt(k, X); lobes.setColorAt(k++, C.set(c)); };
    for (const c of T.deco) {
      if (c.s < s - 60 || c.s > s + 200) continue; if (c.kind === 'coulee' || c.kind === 'gouffre') chauds.push([Math.abs(c.s - s - 4), c]);
      if (c.kind === 'coulee' && Math.abs(c.s - s) < 70 && Math.random() < dt * 7) { const l = -5 + 10 * Math.random(); if (niveau(t, c, l) > 0.1) fx.puff(c.s, T.height(c.s, l) + 0.6, l, { n: 1, color: ['#ffd445', '#ff8a2e'], size: 0.15, up: 3.4, spread: 1, life: 1.1, grav: 1.5 }); }
      if (c.kind === 'geyser') {
        const w = pos(c), e = souffle(t, c), u = cyc(t, c), pre = smooth(c.o - 1.5 / c.T, c.o - 0.15 / c.T, u) * (1 - smooth(c.o, c.o + 0.05, u)), p = c.role === 'souffleur' ? ['#c9fff2', '#4fe0cc'] : ['#fffdf0', '#fff08a'], hx = Math.cos(w.h), hz = Math.sin(w.h), inc = c.role === 'souffleur' ? 0.17 : 0;
        if (e > 0.02) for (let i = 0; i < 13; i++) { const v = (i / 13 + t * 1.25) % 1, y = v * c.h * 0.98 * e, q = c.R * (0.4 + 0.5 * v) * (0.35 + 0.65 * e) * Math.min(1, (1 - v) * 3.6) * Math.min(1, v * 9 + 0.35), a = i * 2.4 + t * 2; put(w, hx * y * inc + Math.cos(a) * c.R * 0.24 * (0.4 + v), y, hz * y * inc + Math.sin(a) * c.R * 0.24 * (0.4 + v), q, q * lerp(1.5, 0.85, v), p[i % 3 ? 0 : 1]); }
        else if (pre > 0.02) { put(w, 0, 0.02, 0, c.R * 0.62, 0.42 * pre, p[1]); for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4, q = 0.13 + 0.07 * (i % 3); put(w, Math.cos(a) * c.R * 0.45, 0.12 + pre * 0.9 * Math.abs(Math.sin(t * 8 + i * 1.7)), Math.sin(a) * c.R * 0.45, q * pre, q * pre, p[0]); } }
      }
      if (c.kind === 'lateral') { // jet couché, de la paroi vers le vide
        const e = souffle(t, c), u = cyc(t, c), pre = smooth(c.o - 1.5 / c.T, c.o - 0.15 / c.T, u) * (1 - e), W = T.halfW(c.s); let w = at.get(c); if (!w) at.set(c, (w = ctx.toWorld(c.s, -W - 0.1, T.baseH(c.s) + 1.3))); const X0 = -Math.sin(w.h), Z0 = Math.cos(w.h);
        if (e > 0.02) for (let i = 0; i < 13; i++) { const v = (i / 13 + t * 1.5) % 1, d = v * (2 * W + 1.5) * e, q = c.R * (0.3 + 0.5 * v) * (0.4 + 0.6 * e) * Math.min(1, (1 - v) * 3.2); put(w, X0 * d, 0.25 * Math.sin(i * 2.4 + t * 5) + v * 0.5, Z0 * d, q, q * 0.82, i % 3 ? '#fffdf0' : '#fff08a'); }
        else if (pre > 0.02) for (let i = 0; i < 6; i++) { const d = pre * (0.3 + 1.3 * ((i / 6 + t * 1.6) % 1)), q = 0.16 + 0.07 * (i % 3); put(w, X0 * d, 0.3 * Math.sin(i * 2.1), Z0 * d, q, q, i % 2 ? '#fffdf0' : '#fff08a'); }
      }
      if (c.kind === 'roule') { const u = cyc(t, c) * c.T - SORT, f = u * c.v; if (u > 0 && f < c.s - c.s0 && Math.random() < dt * 14) fx.puff(c.s - f + 0.8, T.height(c.s - f, c.l) + 0.4, c.l, { n: 1, color: ['#ffd445', '#ff8a2e'], size: 0.17, up: 2.6, spread: 1.2, life: 0.8, grav: 3 }); const e = u - (c.s - c.s0) / c.v; if (e > 0 && e < 0.1) fx.puff(c.s0, T.height(c.s0, c.l) + 0.8, c.l, { n: 3, color: ['#ff8a2e', '#4a2058'], size: 0.4, up: 3.5, spread: 3, life: 0.8, grav: 7 }); }
      if (c.kind === 'arche') { const u = ctx.world.since(c.id); if (u > 0 && u < CRAQUE + 1 && Math.random() < dt * 16) fx.puff(c.s, T.height(c.s, 0) + 4.6, -1 + 4 * Math.random(), { n: 1, color: ['#5b2c68', '#efb9b8', '#ff8a2e'], size: 0.24, up: 0.3, spread: 0.8, life: 0.9, grav: 7 }); }
      if (c.kind === 'roule' && r < 8) { const u = cyc(t, c) * c.T, z = u < SORT ? 0 : c.T - u; if (z < 1.6) { const w = pos(c), k = 1.1 + 1.5 * z; Q.setFromEuler(E.set(0, -w.h, Math.atan(T.slope(c.s, 1.5)), 'YXZ')); X.compose(V.set(w.x, w.y + 0.14, w.z), Q, S.set(k, 1, k)); cibles.setMatrixAt(r++, X); } }
      if (c.kind === 'bombe' && r < 8) { const u = CHUTE - cyc(t, c) * c.T; if (u > 0) { const w = pos(c), z = 0.9 + 2.3 * u / CHUTE; Q.setFromEuler(E.set(0, -w.h, Math.atan(T.slope(c.s, 1.5)), 'YXZ')); X.compose(V.set(w.x, w.y + 0.12, w.z), Q, S.set(z, 1, z)); cibles.setMatrixAt(r++, X); } }
    }
    lobes.count = k; lobes.instanceMatrix.needsUpdate = true; lobes.instanceColor.needsUpdate = true; cibles.count = r; cibles.instanceMatrix.needsUpdate = true;
    chauds.sort((a, b) => a[0] - b[0]); feux.forEach((f, i) => { const c = chauds[i]?.[1]; if (!c) { f.intensity = 0; return; } const h = c.kind === 'coulee' ? T.baseH(c.s) + 0.9 : c.y + 2, w = ctx.toWorld(c.s, 0, h); f.position.set(w.x, w.y, w.z); f.intensity = c.kind === 'coulee' ? 60 * clamp(niveau(t, c, 0), 0, 1) : 60; });
    if (Math.random() < dt * 3.2) { const q = s - 6 + 70 * Math.random(), l = -(T.halfW(q) + 5 + 26 * Math.random()); fx.puff(q, T.height(q, l), l, { n: 1, color: ['#ffc9c4', '#f0a3ad'], size: 1.1, up: 1.9, spread: 0.35, life: 2.8 }); }
  });
}

/* ================= décor posé ================= */
const pente = (ctx, obj, c, o = {}) => { const g = new ctx.THREE.Group(), m = obj.isObject3D ? obj : obj.mesh({ cast: false }); m.rotation.z = Math.atan(ctx.terrain.slope(c.s, 1.5)); g.add(m); const n = ctx.one(g, c.s, c.l || 0, o); n.userData.see = 160; return n; };
function bouche(ctx, c) { // bouche de geyser : jaune citron = te projette, turquoise = te porte
  const b = ctx.kit.sculpt(), R = c.R, S = c.role === 'souffleur', A = S ? '#23c9b8' : '#e9e145', B = S ? '#0f8f8a' : '#c99a2a'; b.lathe([[R * 1.12, -0.3], [R * 1.02, 0.05], [R * 0.84, 0.17], [R * 0.68, 0.1], [R * 0.62, -0.1]], [0, 0, 0], A, { seg: 11 }); b.cyl(R * 0.7, R * 0.7, 0.06, [0, 0.03, 0], S ? '#a8f6e6' : '#2cc4b4', { seg: 11 });
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + c.s; b.ball(0.2 + 0.07 * (i % 3), [Math.cos(a) * R * 1.12, 0, Math.sin(a) * R * 1.12], B, { detail: 0 }); } if (S) for (let i = 0; i < 3; i++) b.plate([[0, -0.75], [0.45, 0], [0, 0.75], [-0.42, 0.75], [0.03, 0], [-0.42, -0.75]], 0.05, [-R - 0.9 - i * 0.95, 0.05, 0], i ? '#23c9b8' : '#a8f6e6', { rot: [-Math.PI / 2, 0, 0] }); return pente(ctx, b, c, c.y === null ? { dy: 0.02 } : { y: c.y + 0.1 });
}
function cible(ctx, c) { const b = ctx.kit.sculpt(); b.cyl(1.5, 1.42, 0.05, [0, 0.01, 0], '#3a1a48', { seg: 14 }); b.torus(1.5, 0.09, [0, 0.03, 0], '#e9e145', { axis: 'y', seg: 14, tseg: 3 }); for (let i = 0; i < 4; i++) b.box([0.5, 0.05, 0.14], [Math.cos(i * 1.5708 + 0.785) * 1.05, 0.05, Math.sin(i * 1.5708 + 0.785) * 1.05], '#e9e145', { rot: [0, -i * 1.5708 - 0.785, 0] }); return pente(ctx, b, c, { dy: 0.03 }); }
/** Sillon d'un rocher roulant : piste brûlée, chevrons vers l'aval, bouche en haut. */
function sillon(ctx, c) {
  const { THREE, terrain: T } = ctx, p = [], col = [], C = new THREE.Color(), pt = (s, d) => { const l = c.l + d, w = ctx.toWorld(s, l, T.height(s, l) + 0.05); return [w.x, w.y, w.z]; }, quad = (A, B, D, E, k, h = 0) => { for (const q of [A, D, B, B, D, E]) { p.push(q[0], q[1] + h, q[2]); C.set(k); col.push(C.r, C.g, C.b); } };
  for (let s = c.s0; s < c.s; s += 1) { const a = 0.62 + 0.16 * hash(s * 2 | 0, 3), b = 0.62 + 0.16 * hash((s * 2 | 0) + 2, 3); quad(pt(s, -a), pt(s + 1, -b), pt(s, a), pt(s + 1, b), '#4a2058'); }
  for (let s = c.s0 + 3; s < c.s - 2; s += 5) for (const k of [-1, 1]) { const A = pt(s, 0), B = pt(s + 0.55, 0), D = pt(s + 0.8, k * 0.5), E = pt(s + 1.35, k * 0.5); k > 0 ? quad(A, B, D, E, '#ff7a22', 0.03) : quad(D, E, A, B, '#ff7a22', 0.03); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeBoundingSphere(); const M = new THREE.Mesh(g, ctx.kit.glow('#fff', { vertex: true, side: 2 })); M.userData.c = c.s0; M.userData.see = 220; ctx.scene.add(M); ctx.scatter.items.push(M);
  const b = ctx.kit.sculpt(); b.cyl(1.3, 1.25, 0.08, [0, 0.03, 0], '#33163f', { seg: 9 }); b.cyl(0.85, 0.85, 0.1, [0, 0.04, 0], '#ff6a1e', { seg: 9, unlit: true }); for (let i = 0; i < 7; i++) b.ball(0.24, [Math.cos(i * 0.9) * 1.3, 0.02, Math.sin(i * 0.9) * 1.3], i % 2 ? C1 : C2, { detail: 0 }); pente(ctx, b, c, { dy: 0.03 });
}
/** Semelles des piliers : dalles visibles même quand la rangée est rentrée. */
function semelles(ctx, c) { const b = ctx.kit.sculpt(); for (let i = 0; i < c.n; i++) { const z = c.w * (i + 0.5 - c.n / 2); b.box([1.95, 0.08, c.w - 0.06], [0, 0.01, z], '#33163f', { bevel: 0.02 }); b.box([1.5, 0.08, c.w - 0.5], [0, 0.03, z], i % 2 ? '#ece54a' : '#d3b235', { bevel: 0.02 }); } pente(ctx, b, c, { dy: 0.02 }); }
/** Pied et bras de l'arche, côté montagne : rien côté vallée, la vue reste libre. */
function bras(ctx, c) {
  const b = ctx.kit.sculpt(), T = ctx.terrain, W = T.halfW(c.s), y0 = T.baseH(c.s), P = [[-W - 2.6, 0.4, 0], [-W - 2.3, 1.9, 0.1], [-W - 1.8, 3.3, 0.35], [-W - 0.7, 4.5, 0.75], [-W + 0.9, 5.2, 1.2]], n = Math.ceil((W - 0.9 - 0.6) / 1.5); for (let i = 1; i <= n; i++) P.push([lerp(-W + 0.9, -1.3, i / n), 5.35, 1.5]);
  P.forEach(([z, y, a], i) => { b.box([2.1 - 0.05 * i, 1.4, 1.75], [0, y, z], i % 2 ? '#a35a8a' : '#8d4a80', { rot: [Math.PI / 2 - a, 0, 0], bevel: 0.16 }); if (i) b.box([1.7, 0.16, 0.16], [0, (y + P[i - 1][1]) / 2 - 0.55, (z + P[i - 1][0]) / 2 + 0.3], '#ff7a22', { unlit: true }); }); for (let i = 0; i < 4; i++) hexa(b, 0.75, 4 + i, -1.6 + i * 1.05, 1.1 + 0.6 * (i % 3), -W - 2.7 - 0.5 * (i % 2), i % 2 ? C1 : C2, i % 2 ? T1 : T2, { kit: ctx.kit }); ctx.one(b, c.s, 0, { y: y0 }).userData.see = 300;
}
/** Tuyère du souffle latéral et flèches citron au sol. */
function tuyere(ctx, c) {
  const b = ctx.kit.sculpt(), T = ctx.terrain, W = T.halfW(c.s), y0 = T.baseH(c.s); b.cyl(1.9, 1.15, 2.6, [0, 1.3, -W - 1.35], '#a35a8a', { axis: 'z', seg: 8 }); b.torus(1.12, 0.24, [0, 1.3, -W - 0.05], '#ece54a', { seg: 10, tseg: 4 }); b.cyl(0.95, 0.95, 0.12, [0, 1.3, -W - 0.06], '#2cc4b4', { axis: 'z', seg: 10, unlit: true }); for (let i = 0; i < 5; i++) hexa(b, 0.5, 2.6, -2 + i, 0.7 + 1.5 * hash(i, 4) + (i % 4 ? 1.1 : 0), -W - 1.7, i % 2 ? C1 : C2, i % 2 ? T1 : T2, { kit: ctx.kit });
  ctx.one(b, c.s, 0, { y: y0 }).userData.see = 240; const g = ctx.kit.sculpt(); for (let i = 0; i < 3; i++) g.plate([[-0.75, 0], [0, 0.5], [0.75, 0], [0.75, -0.45], [0, 0.05], [-0.75, -0.45]], 0.05, [0, 0.04, -W * 0.55 + i * W * 0.5], '#ece54a', { rot: [Math.PI / 2, 0, 0] }); pente(ctx, g, c, { dy: 0.02 });
}
/** Quatre piquets citron aux coins d'une coulée ou d'un gouffre : le danger se repère de loin. */
function balises(ctx, c) { const b = ctx.kit.sculpt(), T = ctx.terrain, y0 = T.baseH(c.s), e = c.L / 2 + (c.kind === 'coulee' ? 2.3 : 0.9); for (const i of [-1, 1]) for (const j of [-1, 1]) { const z = j * (T.halfW(c.s) - 0.15), y = T.height(c.s + i * e, z) - y0; hexa(b, 0.2, 0.62, i * e, y + 0.6, z, '#2f1438', null, { kit: ctx.kit }); hexa(b, 0.21, 0.36, i * e, y + 0.95, z, '#ece54a', '#fff3a0', { kit: ctx.kit }); } ctx.one(b, c.s, 0, { y: y0 }).userData.see = 260; }
const ESPECES = (kit) => {
  const o = kit.sculpt(), a = kit.sculpt(), r = kit.sculpt(); [[0, 0, 3.4], [1.35, 0.4, 2.5], [-1.2, 0.75, 2.9], [0.2, 1.45, 1.9], [-0.5, -1.4, 4.2], [1.1, -1.05, 3.6], [-1.8, -0.7, 2.1]].forEach(([x, z, h], i) => hexa(o, 0.8, h + 1.6, x, h, z, i % 3 ? C1 : C2, i % 2 ? T1 : T2, { kit }));
  a.cyl(0.2, 0.07, 3.1, [0, 1.4, 0], '#2f1438', { seg: 5, open: true, rot: [0, 0, 0.08] }); for (const [y, l, ry, rz] of [[1.5, 1.5, 0.3, 0.95], [1.9, 1.25, 2.6, 0.85], [2.3, 1.05, 4.4, 0.7], [2.65, 0.8, 1.6, 0.55]]) a.at([0, y, 0], [0, ry, 0], (b) => b.cyl(0.085, 0.02, l, [Math.sin(rz) * l * 0.5, Math.cos(rz) * l * 0.5, 0], '#3d1a47', { seg: 4, open: true, rot: [0, 0, -rz] }));
  r.ball(0.8, [0, 0.2, 0], '#512860', { detail: 0, scale: [1.15, 0.8, 0.95] }); r.ball(0.45, [0.75, 0.05, 0.35], '#6d3a78', { detail: 0 }); return { orgue: o, arbre: a, roc: r };
};
/** Semis : toutes les espèces d'un tronçon de 120 m fondues en un seul maillage. n = pièces pour 100 m. */
function semer(ctx, s0, s1, k, L) {
  const { THREE, terrain: T, kit } = ctx, B = new Map(), Q = new THREE.Quaternion(), E = new THREE.Euler(), smp = {};
  L.forEach((e, z) => {
    const g = e.g.geometry().attributes; for (let i = 0, n = Math.round(e.n * (s1 - s0) / 100); i < n; i++) {
      const H = (j) => hash(i + k * 997, z * 37 + 5, j), s = lerp(s0, s1, H(1)), u = H(2), l = e.cote * (T.halfW(s) + lerp(e.d[0], e.d[1], u * (0.45 + 0.55 * u))); T.sample(s, l, smp); if (1 - smp.ny > e.pente || !e.ou(s, l, smp.h)) continue;
      const w = ctx.toWorld(s, l, smp.h), f = lerp(e.t[0], e.t[1], H(3)), c = Math.floor(s / 120); Q.setFromEuler(E.set((H(4) - 0.5) * 0.12, H(5) * 6.283, (H(6) - 0.5) * 0.12)); (B.get(c) || B.set(c, []).get(c)).push({ g, m: new THREE.Matrix4().compose(new THREE.Vector3(w.x, w.y - e.creux * f, w.z), Q, new THREE.Vector3(f, f * lerp(0.85, 1.2, H(7)), f)) });
    }
  });
  for (const [c, A] of B) {
    const n = A.reduce((x, q) => x + q.g.position.array.length, 0), P = new Float32Array(n), N = new Float32Array(n), C = new Float32Array(n), v = new THREE.Vector3(); let o = 0; for (const { g, m } of A) { const p = g.position.array, r = g.normal.array; for (let i = 0; i < p.length; i += 3) { v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m).toArray(P, o + i); v.set(r[i], r[i + 1], r[i + 2]).transformDirection(m).toArray(N, o + i); } C.set(g.color.array, o); o += p.length; }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setAttribute('color', new THREE.BufferAttribute(C, 3)); G.computeBoundingSphere(); const M = new THREE.Mesh(G, kit.mat('#fff', { vertex: true })); M.castShadow = true; M.userData.c = c * 120; ctx.scene.add(M); ctx.scatter.items.push(M);
  }
}
/** Cratère : lac de lave au pied de la lèvre, paroi en gradins en face, cascades de lave. */
function cratere(ctx, s0, s1, k) {
  const { THREE, terrain: T } = ctx, y = T.baseH(T.col) - LAC, L = [-8, -26, -60, -120, -200, -290], n = Math.max(1, Math.round((s1 - s0) / 20)), add = (g, m) => { g.computeBoundingSphere(); const M = new THREE.Mesh(g, m); M.userData.c = (s0 + s1) / 2; M.userData.see = (s0 + s1) / 2 - T.col + 95; ctx.scene.add(M); ctx.scatter.items.push(M); }, at = (i, l, h) => { const w = ctx.toWorld(lerp(s0, s1, i / n), l, h); return [w.x, w.y, w.z]; };
  { const p = [], idx = []; for (let i = 0; i <= n; i++) for (const l of L) p.push(...at(i, l, y)); for (let i = 0; i < n; i++) for (let j = 0; j < L.length - 1; j++) { const a = i * L.length + j, b = a + L.length; idx.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); add(g, ctx.lacMat); }
  const H = [[-272, -6, 0], [-281, 13, 5], [-292, 15, 5], [-303, 34, 9], [-318, 37, 9], [-332, 60, 15], [-372, 62, 18]], pos = [], col = [], C = new THREE.Color(), tri = (A, B, D, c) => { pos.push(...A, ...B, ...D); C.set(c); for (let q = 0; q < 3; q++) col.push(C.r, C.g, C.b); }, pt = (i, j) => { const [l, h, v] = H[j], q = Math.round(s0 / 20) + i; return at(i, l - 14 * hash(q, 5) * (j > 0), y + h + v * (hash(q, j >> 1, 3) * 1.6 - 0.5)); };
  for (let i = 0; i < n; i++) { const q = Math.round(s0 / 20) + i, f = hash(q, 77) < 0.16; for (let j = 0; j < H.length - 1; j++) { const A = pt(i, j), B = pt(i + 1, j), D = pt(i, j + 1), E = pt(i + 1, j + 1), m = j & 1, c = f && !(j === 5) ? (m ? '#ffd445' : '#ff7a22') : m ? '#8a3f78' : hash(q, j) < 0.5 ? '#4a2058' : '#5b2963'; tri(A, B, D, c); tri(B, E, D, f && !m && j < 5 ? '#ff9a2e' : c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); add(g, ctx.kit.glow('#fff', { vertex: true, side: 2 }));
}
function panneau(ctx, s, alt) {
  const { kit, THREE } = ctx, b = kit.sculpt(), G = new THREE.Group(); b.both((k) => b.box([0.16, 3.3, 0.16], [k * 1.55, 1.35, -0.06], '#3d1a47')); b.box([4, 1.75, 0.1], [0, 2.3, 0], '#fff1da', { bevel: 0.04 }); b.box([4.25, 0.12, 0.34], [0, 3.28, 0], '#3d1a47'); for (let i = 0; i < 5; i++) hexa(b, 0.42, 0.5 + 0.22 * (i % 3), -1.7 + i * 0.85, 0.18 + 0.2 * ((i * 2) % 3), 0.22, i % 2 ? C1 : C2, i % 2 ? T1 : T2, { kit }); G.add(b.mesh());
  const tx = kit.canvasTex(800, 340, (g) => { g.textAlign = 'center'; g.fillStyle = '#3a1145'; const f = (px) => `400 ${px}px "Staatliches", "Barlow Condensed", "Arial Narrow", sans-serif`; g.font = f(128); g.font = f(Math.floor(128 * Math.min(1, 700 / g.measureText('LA CHAUDIÈRE').width))); g.fillText('LA CHAUDIÈRE', 400, 150); g.fillStyle = '#ff6a26'; g.fillRect(150, 186, 500, 7); g.fillStyle = '#3a1145'; g.font = '600 84px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(alt.toLocaleString('fr-FR') + ' m', 400, 286); }), f = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.62), new THREE.MeshBasicMaterial({ map: tx, transparent: true })); f.position.set(0, 2.3, 0.062); G.add(f); return ctx.one(G, s, -(ctx.terrain.halfW(s) - 0.7), { yaw: -0.62 });
}

/** Emplacements de bidon manquants : comble les intervalles trop longs, hors obstacles et murs. */
function comble(t) { const S = [...t.spots].sort((a, b) => a.s - b.s); for (let i = 1; i < S.length; i++) { const a = S[i - 1].s, d = S[i].s - a, n = Math.ceil(d / 58) - 1; for (let j = 1; j <= n; j++) for (const e of [0, 5, -5, 10, -10, 15]) { const s = a + d * j / (n + 1) + e; if (t.slope(s, 3) < 0.48 && !t.deco.some((c) => c.kind !== 'source' && c.kind !== 'soufre' && Math.abs(c.s - s) < (c.L || 4) / 2 + 3)) { t.spot(s); break; } } } }
/** Sons déduits des obstacles posés. */
const bruits = (D) => D.flatMap((c) => c.kind === 'coulee' ? [{ name: 'lave', type: 'boucle', s: c.s, l: 0, range: 42, when: (t) => 0.3 + 0.7 * souffle(t, c) }] : c.kind === 'gouffre' ? [{ name: 'lave', type: 'boucle', s: c.s, l: 0, range: 38, when: () => 0.7 }] : c.kind === 'roule' ? [{ name: 'roche', type: 'coup', s: c.s, l: c.l, range: 60, when: (t) => { const u = cyc(t, c) * c.T; return u < 0.5 ? 1 : 0; } }] : c.kind === 'arche' ? [{ name: 'craquement', type: 'coup', s: c.s, l: 0, range: 70, when: (t, w) => { const u = w ? w.since(c.id) : -1; return u >= 0 && u < 0.6 ? 1 : 0; } }, { name: 'roche', type: 'coup', s: c.s, l: 0, range: 70, when: (t, w) => { const u = w ? w.since(c.id) - CRAQUE - 0.85 : -1; return u > 0 && u < 0.5 ? 1 : 0; } }] : c.kind === 'geyser' || c.kind === 'lateral' ? [{ name: 'geyser', type: 'coup', s: c.s, l: c.l, range: 60, when: (t) => souffle(t, c) }] : c.kind === 'bombe' ? [{ name: 'roche', type: 'coup', s: c.s, l: c.l, range: 55, when: (t) => { const u = cyc(t, c) * c.T - CHUTE; return u > 0 && u < 0.4 ? 1 : 0; } }] : []);

/* ================= bords propres à la map ================= */
const EDGES = {
  // orgues basaltiques : gradins en marches, décalés par blocs de 3 m
  orgue: (d, s) => { const k = Math.floor(s / 7), g = (a, h, i) => h * (0.8 + 0.5 * hash(k, i)) * smooth(a, a + 0.6, d + hash(k, i, 3) * 1.1); return g(1.4, 1.7, 1) + g(6, 1.9, 2) - 0.34 * Math.max(d - 11, 0); },
  // ourlet bas des descentes : retient un peu, ne cache pas la piste à la caméra
  ourlet: (d) => (d < 1.4 ? 0.4 * Math.sin(Math.PI * Math.min(d / 1.4, 0.5)) : 0.4 - 1.5 * Math.min(d - 1.4, 16) - 0.62 * Math.max(d - 17.4, 0)),
  flanc: (d, s) => 0.85 * Math.min(d, 2.2) + 0.26 * clamp(d - 2.2, 0, 7) - 0.25 * Math.max(d - 11, 0) + noise2(s * 0.045, d * 0.07, 5) * Math.min(d, 20) * 0.13,
  falaise: (d, s) => 1.5 * Math.min(d, 1.6) + 2.2 * clamp(d - 1.6, 0, 1.6) - 0.26 * Math.max(d - 6, 0) + noise2(s * 0.08, d * 0.12, 6) * Math.min(d, 9) * 0.22,
};
export default {
  id: 'chaudiere', name: 'La Chaudière', cat: 'Hors catégorie', alt: 1870,
  devise: 'Le volcan inspire. Toi, tu passes.', piege: 'Le volcan respire : geysers et coulées battent à cadence fixe.',
  conseils: ['Croûte sombre : passe. Lave qui déborde : attends deux secondes.', 'La vapeur turquoise ne brûle pas : elle soulève, sers-t\'en.', 'Une colonne s\'enfonce après ton passage : à deux, collez-vous, ou attendez qu\'elle remonte.'],
  g: 11, terrain: { seed: 41, W: 5.25, edgeFns: EDGES }, ui: { fond: '#3a1145', encre: '#ffe9d2', accent: '#ff7a2e' }, pal: PAL, looks, get shader() { return { color: SOL(this.sources) }; }, sources: [],
  weather: { n: 460, color: '#ffc6c8', size: 0.12, fall: 0.8, sway: 0.9, wind: [-2.6, 0.9], square: true },
  vue: { s: 1272, l: -1, yaw: 52, h: 7, d: 27, up: 4.5, look: 12 }, musique: { bpm: 160, gamme: 'phrygien', base: 'E', humeur: 'le plus violent : tambours de guerre et hardstyle' }, sons: [],
  far: { near: 130, fn: (x, z, dz, { ry, ridged, smooth: S, lerp: L }) => {
    const D = Math.abs(dz), r = ridged(x / 520, z / 520, 4, 5); if (dz > 0) return Math.max(-150, ry - 125 - 0.4 * Math.max(0, D - 120) + 110 * r * S(200, 700, D));
    const flanc = ry - 92 + 72 * S(170, 340, D) + 66 * r * r * S(230, 560, D) - 0.16 * Math.max(0, D - 480), bord = L(ry - 80, ry + 4 + 80 * r, S(420, 560, D)) - 0.3 * Math.max(0, D - 640); return L(flanc, bord, S(COL - 60, COL - 18, ry));
  } },
  build(t) {
    let a; teinte(t); const soufre = (d, L = 24) => t.deco.push({ kind: 'soufre', s: t.s + d, L }), source = (s, l, r) => t.deco.push({ kind: 'source', s, l, r });
    /* 1 — Les Cendres roses : la cendre, un geyser, une coulée, premiers coussins, premier creux-élan avant un mur */
    t.mark('Les Cendres roses').edges('flanc', 'talus').go(36, 18); source(74, -13, 5.5); source(150, -12.5, 4.6); source(163, -16, 3); a = t.s; cendre(t, a + 3, a + 33, { l1: -0.7 }); t.edel(a + 6, a + 32, 5, { l: 2.7 }).go(36, 34);
    palier(t, 20, 8, -2); geyser(t, t.s - 9, 1.8, { R: 1.5 }); t.bend(-45, 90); a = t.s; t.go(50, 42); roule(t, a + 6, a + 48, -2.7, { ph: 0.2 }); passage(t, 0.1, { L: 4.5, o: 0.6 }); coussins(t, 2, 3, 34); a = t.s; t.go(32, 45); vague(t, a + 18); palier(t);
    t.edges('flanc', 'ourlet'); plonge(t, 56, 20); t.edges('flanc', 'talus'); a = t.s; cendre(t, a + 6, a + 20, { roll: 0.12, l1: -0.7 }); t.go(30, 54); palier(t);
    /* 2 — Les Orgues : escaliers de basalte, colonnes qui lâchent, puis plongée dans un vieux cratère */
    t.mark('Les Orgues').edges('orgue', 'vide'); for (let i = 0; i < 5; i++) t.go(4.5, 25, { ease: 1.5 }).step(0.32); t.go(28, 50); palier(t, 14); orgues(t, 4); t.edel(t.s - 14, t.s, 5); palier(t, 14);
    t.bend(58, 74).rough(40, { amp: 0.22, scale: 2.2 }); a = t.s; t.go(48, 46); roule(t, a + 2, a + 46, -2.7, { ph: 0.1 }); roule(t, a + 2, a + 46, 2.7, { ph: 0.6 }); palier(t, 20, 8, 2); geyser(t, t.s - 9, -0.4, { R: 1.8, T: 5, ph: 0.3 }); for (let i = 0; i < 5; i++) t.go(3.2, 33, { ease: 1.5 }).step(0.32);
    palier(t, 14); orgues(t, 5, { hz: 2.1, l: (i) => (i % 2 ? 1 : -1) }); palier(t, 14); a = t.s; t.go(26, 55); arche(t, a + 12); palier(t);
    t.edges('flanc', 'ourlet'); source(t.s + 34, -12, 4.6); source(t.s + 88, -13, 6); source(t.s + 104, -17, 3.4); plonge(t, 118, 30);
    /* 3 — La Corniche au soufre : étroite, geysers en quinconce, descente en dévers sous les jets, brèche à sauter */
    t.mark('La Corniche au soufre').edges('falaise', 'vide').width(3.75).bend(-64, 82); soufre(24); soufre(48); soufre(84, 30); soufre(128); soufre(168, 30); t.go(12, 4); seme(t, 58, 38, geyser, [[25, -1.7, 0], [44, 1.7, 0.45]], { R: 1.45, T: 4.4 }); palier(t, 14); t.go(26, 52); palier(t, 14, 10);
    a = t.s; t.cross(64, 7); plonge(t, 68, 15, 1.6); lateral(t, a + 24, { ph: 0.1, a: 12 }); lateral(t, a + 46, { ph: 0.6, a: 12 }); t.bend(60, 78); palier(t, 14); a = t.s; t.ramp(6, 0.9, { s: a + 1 }).go(22, 9); t.gap(5, { s: a + 7 }); t.edel(a + 5, a + 15, 5, { arc: 1.6 }); a = t.s; t.go(38, 46); arche(t, a + 22); passage(t, 0.55, { L: 5.5 }); t.go(26, 54); palier(t);
    /* 4 — Les Pulsations : cinq coulées, et les coussins entre deux */
    t.mark('Les Pulsations').width(5.25).edges('flanc', 'vide').bend(-60, 78); source(t.s + 60, -13, 5.2); source(t.s + 73, -16.5, 3.4); source(t.s + 138, -12.5, 4.4); source(t.s + 214, -13.5, 5.6); passage(t, 0); t.go(34, 48); passage(t, 0.2, { L: 6.5, pct: 9 }); coussins(t, 3, 3.6, 32);
    a = t.s; t.go(28, 48); lateral(t, a + 17, { ph: 0.2 }); a = t.s; t.ramp(7, 1.5, { s: a + 13, l0: 0.6 }); passage(t, 0.75, { avant: 20, L: 6.5, T: 5.8, l: -2 }); t.edel(a + 17, a + 30, 6, { l: 2.7, arc: 2.2 }); a = t.s; t.go(46, 45); roule(t, a + 2, a + 44, 2.7, { ph: 0.4 }); this.vue.s = t.s + 15; passage(t, 0.2, { apres: 0 }); t.edel(t.s, t.s + 5, 3, { v: 2 }); passage(t, 0.7, { avant: 5 }); t.bend(30, 72); a = t.s; t.go(26, 55); arche(t, a + 22); palier(t);
    /* 5 — Les Souffleurs : la vapeur porte ; descente avec saut en sortie */
    t.mark('Les Souffleurs').edges('orgue', 'vide').go(28, 24); marche(t, 1.4, 0); palier(t, 14); a = t.s; t.go(36, 47); vague(t, a + 19, { ph: 0.6 }); t.go(20, 12); marche(t, 1.7, 0.35); palier(t, 20, 8, 2); geyser(t, t.s - 7, -0.6, { R: 1.8, ph: 0.6 });
    t.edges('orgue', 'ourlet'); plonge(t, 74, 24); t.edges('orgue', 'talus'); a = t.s; t.ramp(8, 1.3, { s: a + 4 }).gap(5, { s: a + 12 }); t.edel(a + 10, a + 24, 5, { arc: 2 }).go(30, 3); a = t.s; t.go(36, 48); lateral(t, a + 21, { ph: 0.7 });
    palier(t); envol(t, 0.1); palier(t); t.bend(-34, 80); a = t.s; t.go(40, 46); vague(t, a + 20, { ph: 0.1 }); t.go(16, 10); marche(t, 1.3, 0.7).go(18, 10); marche(t, 1.3, 0.2, { rampe: 13 }); palier(t);
    /* 6 — Le Verrou : la porte à deux, trois ressauts de cendre, puis la dégringolade */
    t.mark('Le Verrou').edges('flanc', 'talus'); source(t.s + 30, -13, 5); source(t.s + 152, -13.5, 5.4); source(t.s + 166, -17, 3.2); coussins(t, 3, 4.4, 38); t.go(26, 42).spot(t.s - 2); a = t.s; t.flat(36).gate(a + 22); for (const q of t.triggers) if (q.hold) { if (q.l0 === 0.3) q.l0 = -0.02; if (q.l1 === -0.3) q.l1 = 0.02; } a = t.s; cendre(t, a + 2, a + 46, { roll: 0.12 }); for (let i = 0; i < 3; i++) t.go(11, 61 + i, { ease: 4 }).go(5, 10, { ease: 3 }); t.edel(a + 6, a + 46, 6);
    palier(t, 14); t.edges('flanc', 'ourlet'); plonge(t, 94, 27); t.edges('flanc', 'talus'); t.bend(60, 78).go(10, 4); a = t.s; t.go(46, 47); roule(t, a + 2, a + 44, -2.7, { ph: 0.1 }); roule(t, a + 2, a + 44, 2.7, { ph: 0.6 }); palier(t);
    /* 7 — La Grêle de pierre : les bombes, sur la pente puis entre les coussins, puis avec la lave */
    t.mark('La Grêle de pierre').width(4.9); seme(t, 48, 42, bombe, [[15, -2, 0], [32, 1.9, 0.4]]); t.edel(t.s - 36, t.s - 24, 4, { l: 1.4 }).edel(t.s - 20, t.s - 6, 4, { l: -1.4 }); palier(t); a = t.s; coussins(t, 3, 3.2, 34); bombe(t, a + 38, -1.8, { ph: 0.75 }); bombe(t, a + 72, 1.8, { ph: 0.25 });
    seme(t, 40, 48, bombe, [[15, 1.6, 0.2], [32, -1.8, 0.6]]); t.edges('flanc', 'vide'); passage(t, 0.3, { L: 6.5 }); t.bend(-60, 78); seme(t, 52, 44, bombe, [[13, 0, 0.1], [29, 2.2, 0.5], [45, -2.2, 0.85]]); palier(t, 20); a = t.s; t.go(26, 58); arche(t, a + 10); palier(t, 18);
    /* 8 — Le Dernier Souffle : l'arête et ses bosses, puis un dernier creux pour prendre le mur */
    t.mark('Le Dernier Souffle').edges('vide', 'vide').width(4.2).bend(50, 90); orgues(t, 5, { hz: 2.2 }); t.edel(t.s - 16, t.s, 5); coussins(t, 2, 2.6, 30); a = t.s; t.go(34, 47); vague(t, a + 18, { ph: 0.4 }); palier(t, 20); geyser(t, t.s - 9, 0.4, { R: 1.7, ph: 0.5 }); a = t.s; t.go(34, 48); lateral(t, a + 20, { ph: 0.3 }); passage(t, 0.85, { apres: 12 }); t.edges('falaise');
    plonge(t, 50, 18); t.go(4, 4).go(28, 60, { ease: 6 }).go(26, 47).go(14, 18).width(7).edges('vide').go(10, 0); t.edel(t.s - 60, t.s - 26, 6).summit().flat(74); comble(t); this.sons = bruits(t.deco); this.sources = t.deco.filter((c) => c.kind === 'source').map((c) => [c.s, c.l, c.r]);
  },
  /* La lèvre du cratère : elle ondule autour de l'altitude du col ; tout bat plus vite et plus serré avec k. */
  endless(t, k, r) {
    const Y = t.baseH(t.col), q = Math.min(k, 9), T = 5.4 - 0.17 * q, o = 0.55 - 0.007 * q, ph = () => r(), s0 = t.s, V = [], va = (len, p) => { V.push([t.s, len, t.y <= Y + 1]); return t.go(len, t.y > Y + 1 ? -p * 0.8 : p); };
    if (k === 1) t.mark('La Lèvre du cratère'); t.edges('vide', 'vide').width(Math.max(3.75, 4.9 - 0.15 * q)).bend(k % 2 ? -70 : 70, 180);
    const M = [
      () => { va(26, 24 + q); passage(t, ph(), { avant: 16, apres: 8, pct: 3, L: Math.min(7.5, 5.4 + 0.25 * q), T, o }); t.edel(t.s - 20, t.s - 4, 4); },
      () => { const p = ph(); va(20, 20 + q); seme(t, 46, 5, geyser, [[14, -1.6, p], [28, 1.6, p + 0.4], [40, -0.4, p + 0.75]], { R: 1.5, T: T - 0.7 }); },
      () => { va(24, 22 + q); palier(t, 12, 4); orgues(t, Math.min(8, 3 + Math.ceil(q / 2)), { hz: 2.2, pct: 3, delai: 0.4 - 0.015 * q }); },
      () => { const p = ph(); seme(t, 40, t.y > Y ? -14 : 26 + q, bombe, [[12, -1.4, p], [22, 1.5, p + 0.35], [33, 0, p + 0.7]], { T: T - 0.6 }); },
      () => { t.go(18, 8); marche(t, 1.2 + 0.05 * q, ph(), { l: 2.2, R: 2.1 }); palier(t, 12, 5); t.go(20, -16); },
      () => { coussins(t, 3, 2.6 + 0.2 * q, 32); },
      () => { t.go(36, 34); coussins(t, 1, 2.6, 30); plonge(t, t.y > Y + 14 ? 74 : 52, 24 + q * 0.5); }, // montée sèche, bosse, plongée
    ];
    for (let i = M.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [M[i], M[j]] = [M[j], M[i]]; }
    for (const m of M) { palier(t, 16 + 4 * r(), 2, r() * 3 - 1.5); if (t.s - s0 < 520) m(); }
    palier(t, 14, 2);
    V.forEach(([a, len, monte], i) => { const j = (k + i) % 4, p = hash(k, i, 9), m = a + len * 0.6; if (j === 0 && monte) roule(t, a + 2, a + len, p < 0.5 ? -2.2 : 2.2, { ph: p }); else if (j === 1) arche(t, m); else if (j === 2) lateral(t, m, { ph: p, T: T - 0.7 }); else vague(t, m, { ph: p, T: T - 0.3 }); });
    this.sons.push(...bruits(t.deco.filter((c) => c.s > s0)));
  },
  scene(ctx) {
    ctx.lave = ctx.kit.fluid(ctx.stage, LAVE); ctx.lacMat = ctx.kit.fluid(ctx.stage, { c1: '#7a1f3c', c2: '#ff5a1f', c3: '#ffd445', scale: 0.045, speed: [0.03, 0.02], amt: 0.46, amt3: 0.16 }); cones(ctx); vivant(ctx);
  },
  decorate(ctx, s0, s1, k) {
    const { terrain: T, kit } = ctx, D = T.deco.filter((c) => c.s >= s0 && c.s < s1), I = ctx.scatter.items; if (T.baked < T.n) T.bake();
    const W0 = (c) => T.halfW(c.s), libre = (s, m = 3) => !D.some((c) => c.L && c.kind !== 'soufre' && Math.abs(c.s - s) < c.L / 2 + m), F = ESPECES(kit);
    for (const c of D) { if (c.kind === 'coulee' || c.kind === 'gouffre') balises(ctx, c); if (c.kind === 'coulee') nappe(ctx, c, c.L / 2 + 1.35, (l, t) => Math.max(niveau(t, c, l), lerp(-0.4, 0.2, smooth(W0(c) + 0.6, W0(c) + 3, Math.abs(l))))); if (c.kind === 'gouffre' && c.l0 < -50) nappe(ctx, c, c.L / 2 + 0.3, (l, t) => 26 - (T.baseH(c.s) - c.y) + 0.14 * Math.sin(t * 1.3 + l * 0.4)); if (c.kind === 'gouffre' && c.l0 > -50) { const e = T.halfW(c.s) + 5; nappe(ctx, c, c.L / 2 + 0.3, (l, t) => 0.12 * Math.sin(t * 1.3 + l), { L: [c.l0 - 0.6, 2, 5, e, e + 0.9, e + 1.7, e + 3, e + 6], sol: (l) => c.y - (l > e ? 5 * (l - e) : 0) }); } if (c.kind === 'geyser') bouche(ctx, c); if (c.kind === 'roule') sillon(ctx, c); if (c.kind === 'vague') semelles(ctx, c); if (c.kind === 'arche') bras(ctx, c); if (c.kind === 'lateral') tuyere(ctx, c); if (c.kind === 'bombe') cible(ctx, c); }
    const pres = T.marks.filter((m, i) => /Orgues|Souffleurs/.test(m.name)).map((m) => [m.s, m.s + 300]);
    semer(ctx, s0, s1, k, [
      { g: F.orgue, n: 26, cote: -1, d: [1.6, 9], t: [0.55, 0.95], creux: 0.5, pente: 0.9, ou: (x) => libre(x, 1.5) && pres.some(([a, b]) => x > a && x < b) },
      { g: F.orgue, n: 8, cote: -1, d: [6, 48], t: [0.6, 1.5], creux: 0.6, pente: 0.8, ou: (x) => libre(x) }, { g: F.orgue, n: 4, cote: -1, d: [60, 130], t: [1.8, 3.4], creux: 0.9, pente: 0.8, ou: (x) => libre(x, 8) },
      { g: F.orgue, n: 7, cote: 1, d: [9, 70], t: [0.8, 1.9], creux: 0.8, pente: 0.95, ou: (x, l, y) => libre(x) && y < T.baseH(x) - 12 }, { g: F.arbre, n: 9, cote: -1, d: [1.6, 24], t: [0.8, 1.5], creux: 0.15, pente: 0.6, ou: (x) => libre(x) },
      { g: F.roc, n: 14, cote: -1, d: [0.7, 30], t: [0.35, 1.1], creux: 0.1, pente: 0.7, ou: (x) => libre(x, 1.5) }, { g: F.roc, n: 7, cote: 1, d: [0.8, 24], t: [0.25, 0.65], creux: 0.1, pente: 0.9, ou: (x) => libre(x, 1.5) },
    ]);
    for (const g of T.gates) if (g.s >= s0 && g.s < s1) for (const c of [-1, 1]) { const b = kit.sculpt(), w = g.W - 0.9; b.box([g.len - 0.5, 0.08, w], [0, 0.02, 0], '#3d1a47', { bevel: 0.03 }); b.box([g.len - 1, 0.1, w - 0.5], [0, 0.03, 0], '#23c9b8', { bevel: 0.03, unlit: true }); b.cyl(0.9, 0.9, 0.13, [0, 0.03, 0], '#fff1da', { seg: 6, unlit: true }); b.cyl(0.45, 0.45, 0.15, [0, 0.03, 0], '#3d1a47', { seg: 6 }); const m = ctx.one(b.mesh({ cast: false }), g.s - g.plate, c * (g.W / 2 + 0.1), { dy: 0.01 }), y = m.position.y, id = g.id + (c < 0 ? 'g' : 'd'); ctx.onFrame(() => { const h = ctx.world.held[id]; m.position.y = y - (h && (h[0] || h[1]) ? 0.07 : 0); }); }
    if (!k) panneau(ctx, T.col + 1, Math.round(this.alt + T.baseH(T.col))); cratere(ctx, k ? s0 : T.col - 14, s1, k);
  },
};
