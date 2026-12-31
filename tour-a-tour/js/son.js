// Son de « Tour à tour » : tout est synthétisé, rien n'est chargé.
// Aucun accès à window ni à AudioContext au chargement (importable dans Node).

const MAX_VOIX = 24;        // sources simultanées
const MAX_VOIX_FORT = 28;   // jingles : un peu de marge
const MAX_VOIX_MUSIQUE = 14;
const GAIN_MUSIQUE = 0.2;   // la musique reste sous les effets
const AVANCE = 0.3;         // anticipation de l'ordonnanceur (s)
const PERIODE = 100;        // réveil de l'ordonnanceur (ms)

let ctx = null;             // contexte audio (réel ou hors ligne)
let graphe = null;
let horsLigne = false;
let minuterie = null;
let enPause = false;
let essais = 0;             // reprises iOS restées sans effet
const volumes = { effets: 0.8, musique: 0.6 };
let voulu = null;           // { ambiance, mer, graine, cle }
let piece = null;           // morceau en cours
let tensionVoulue = 0;
let voix = [];              // { debut, fin, musique }
let journal = null;         // notes planifiées (contrôle)

/* ---------- Outils ---------- */

const borne = (x, a = 0, b = 1) => Math.min(b, Math.max(a, Number(x) || 0));
const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);

function hasard(graine) {   // mulberry32
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const melange = (...n) => n.reduce((h, v) => Math.imul(h ^ (v | 0), 0x01000193) >>> 0, 0x811C9DC5);

/* ---------- Graphe de sortie ---------- */

function construire(c) {
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 10;
  comp.ratio.value = 5;
  comp.attack.value = 0.003;
  comp.release.value = 0.18;
  const maitre = c.createGain();
  maitre.gain.value = 0.72;           // compense le gain automatique du compresseur
  comp.connect(maitre);
  maitre.connect(c.destination);

  const reverbe = c.createConvolver();
  reverbe.normalize = false;
  reverbe.buffer = reponse(c, 0.9);
  reverbe.connect(comp);

  const section = volume => {
    const sec = c.createGain(), mouille = c.createGain();
    sec.gain.value = volume;
    mouille.gain.value = volume;
    sec.connect(comp);
    mouille.connect(reverbe);
    return { sec, mouille };
  };

  // bruit blanc partagé
  const bruit = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = bruit.getChannelData(0), r = hasard(7);
  for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;

  // contrebasse : harmoniques marquées pour rester audible sur téléphone
  const amp = [0, 0.65, 1, 0.55, 0.25, 0.14, 0.07];
  const basse = c.createPeriodicWave(new Float32Array(amp.length), new Float32Array(amp));

  return {
    maitre, bruit, basse,
    effets: section(volumes.effets),
    musique: section(volumes.musique * GAIN_MUSIQUE),
  };
}

// réponse de petite pièce en bois : bruit filtré qui décroît
function reponse(c, duree) {
  const n = Math.floor(c.sampleRate * duree);
  const b = c.createBuffer(2, n, c.sampleRate);
  for (let canal = 0; canal < 2; canal++) {
    const d = b.getChannelData(canal), r = hasard(31 + canal);
    let bas = 0;
    for (let i = 0; i < n; i++) {
      bas += 0.35 * (r() * 2 - 1 - bas);
      const montee = Math.min(1, i / (c.sampleRate * 0.008));
      d[i] = bas * montee * Math.pow(1 - i / n, 3) * 0.07;
    }
  }
  return b;
}

/* ---------- Voix ---------- */

// Une source, un filtre éventuel, une enveloppe qui part de 0 et y revient.
function voixSimple(sortie, p) {
  const t = Math.max(p.t, ctx.currentTime);
  const att = Math.max(0.003, p.att || 0.004);
  const dur = Math.max(att + 0.012, p.dur);
  const fin = t + dur + 0.012;

  const maintenant = ctx.currentTime;
  if (voix.length && voix[0].fin <= maintenant) voix = voix.filter(v => v.fin > maintenant);
  let total = 0, deMusique = 0;
  for (const v of voix) {
    if (v.debut < fin && v.fin > t) { total++; if (v.musique) deMusique++; }
  }
  if (total >= (p.fort ? MAX_VOIX_FORT : MAX_VOIX)) return false;
  if (p.musique && deMusique >= MAX_VOIX_MUSIQUE) return false;

  const noeuds = [];
  let src;
  if (p.bruit) {
    src = ctx.createBufferSource();
    src.buffer = graphe.bruit;
    src.loop = true;
  } else {
    src = ctx.createOscillator();
    if (p.onde === 'basse') src.setPeriodicWave(graphe.basse);
    else src.type = p.onde || 'sine';
    src.frequency.setValueAtTime(p.f, t);
    if (p.vers) src.frequency.exponentialRampToValueAtTime(p.vers, t + (p.glisse || dur));
  }
  noeuds.push(src);
  let bout = src;

  if (p.filtre) {
    const q = ctx.createBiquadFilter();
    q.type = p.filtre;
    q.Q.value = p.q === undefined ? 0.7 : p.q;
    q.frequency.setValueAtTime(p.ff, t);
    if (p.ffVers) q.frequency.exponentialRampToValueAtTime(p.ffVers, t + dur);
    bout.connect(q);
    bout = q;
    noeuds.push(q);
  }

  const env = ctx.createGain();
  const g = env.gain;
  g.value = 0;
  g.setValueAtTime(0, t);
  g.linearRampToValueAtTime(p.vol, t + att);
  if (p.tenue) g.setValueAtTime(p.vol, t + Math.max(att, p.tenue));
  g.exponentialRampToValueAtTime(p.vol * 0.004, t + dur);
  g.linearRampToValueAtTime(0, t + dur + 0.008);
  bout.connect(env);
  noeuds.push(env);

  env.connect(sortie.sec);
  if (p.rev) env.connect(sortie.mouille);

  src.onended = () => { for (const n of noeuds) n.disconnect(); };
  if (p.bruit) src.start(t, Math.random() * 0.8);
  else src.start(t);
  src.stop(fin);
  voix.push({ debut: t, fin, musique: !!p.musique });
  voix.sort((a, b) => a.fin - b.fin);
  return true;
}

/* ---------- Timbres ---------- */

// [rapport de fréquence, volume, part de la durée, onde]
const TIMBRES = {
  marimba: [[1, 1, 1], [3.93, 0.2, 0.18]],
  kalimba: [[1, 1, 1], [5.4, 0.12, 0.12]],
  bois:    [[1, 1, 0.6], [2.71, 0.3, 0.16]],
  verre:   [[1, 0.8, 1], [2.76, 0.22, 0.45]],
  vibra:   [[1, 0.85, 1.4], [3, 0.1, 0.4]],
  boite:   [[1, 0.8, 0.8, 'triangle'], [4, 0.1, 0.2]],
};

function instrument(sortie, timbre, p) {
  const att = timbre === 'vibra' ? 0.012 : 0.004;
  for (const [rapport, vol, part, onde] of TIMBRES[timbre]) {
    const f = p.f * rapport;
    if (f > 6500) continue;                        // rien de strident
    voixSimple(sortie, { ...p, f, onde, att: p.att || att, vol: p.vol * vol, dur: p.dur * part, vers: undefined });
  }
}

/* ---------- Effets ---------- */

const PENTA = [0, 2, 4, 7, 9];
const degrePenta = (base, rang) => hz(base + 12 * Math.floor(rang / 5) + PENTA[((rang % 5) + 5) % 5]);

// niveaux réglés d'après les mesures de outils/son-controle.mjs
const NIVEAU = {
  cran: 1.21, bloque: 1.27, charge: 0.28, rayon: 0.73, touche: 1.93, mort: 1.48,
  'gros-mort': 0.45, gel: 0.29, feu: 1.02, pousse: 1.12, carapace: 1.05, avance: 0.48,
  vitre: 0.40, repare: 0.34, eclat: 0.53, choix: 1.89, pose: 0.53, achat: 0.38,
  refus: 0.65, victoire: 0.26, defaite: 0.19, boss: 0.18, rang: 0.24, debloque: 0.29,
};

let dernierCran = -1, sensCran = 1;

// chaque effet reçoit : note(p), souffle(p), tim(timbre, p), t, o
const EFFETS = {
  cran({ note, souffle, t }, o) {
    if (t - dernierCran >= 0 && t - dernierCran < 0.018) return;
    dernierCran = t;
    sensCran = -sensCran;       // alternance : jamais deux identiques de suite
    const bande = borne(o.bande, 0, 5);
    const f = 390 * Math.pow(2, bande * 3 / 12) * (o.sens < 0 ? 0.965 : 1.035)
      * (1 + sensCran * 0.008 + (Math.random() - 0.5) * 0.024);
    const v = 0.85 + Math.random() * 0.25;
    note({ t, f, dur: 0.042, vol: 0.5 * v });
    note({ t, f: f * 2.71, dur: 0.018, vol: 0.14 * v });
    souffle({ t, dur: 0.016, vol: 0.3 * v, filtre: 'bandpass', ff: f * 4, q: 2 });
  },
  bloque({ note, souffle, t }) {
    note({ t, f: 235, vers: 185, dur: 0.11, vol: 0.7 });
    note({ t, f: 470, dur: 0.05, vol: 0.2 });
    souffle({ t, dur: 0.045, vol: 0.5, filtre: 'lowpass', ff: 800 });
  },
  charge({ tim, t }, o) {
    const rang = Math.round(borne(o.rang, 0, 6));
    const f = degrePenta(62, rang);
    tim('marimba', { t, f, dur: 0.28, vol: 0.55, rev: true });
    if (o.fois) {
      tim('kalimba', { t: t + 0.055, f: f * 1.5, dur: 0.34, vol: 0.42, rev: true });
      tim('verre', { t: t + 0.055, f: f * 2, dur: 0.3, vol: 0.18, rev: true });
    }
  },
  rayon({ note, souffle, t }, o) {
    const x = borne(o.force === undefined ? 0.5 : o.force);
    const dur = 0.22 + 0.4 * x;
    souffle({ t, dur, att: 0.03, vol: 0.55 + 0.25 * x, filtre: 'bandpass', ff: 900, ffVers: 2600 - 900 * x, q: 1.3 - 0.8 * x, rev: true });
    note({ t, f: 440, vers: 880, dur: dur * 0.8, att: 0.02, vol: 0.12, rev: true });
    if (x > 0.25) note({ t, f: 250 - 40 * x, vers: 190, dur: dur, att: 0.012, vol: 0.55 * x, onde: 'triangle' });
  },
  touche({ note, souffle, t }) {
    const f = 330 * (0.96 + Math.random() * 0.08);
    note({ t, f, vers: f * 0.8, dur: 0.09, vol: 0.6, onde: 'triangle' });
    souffle({ t, dur: 0.035, vol: 0.4, filtre: 'bandpass', ff: 1500, q: 1.2 });
  },
  mort({ note, souffle, t }, o) {
    const f = degrePenta(67, Math.round(borne(o.rang, 0, 9)));
    note({ t, f: f * 0.7, vers: f * 1.5, glisse: 0.06, dur: 0.11, vol: 0.62 });
    souffle({ t, dur: 0.025, vol: 0.25, filtre: 'bandpass', ff: 2200, q: 1 });
  },
  'gros-mort'({ note, souffle, tim, t }) {
    note({ t, f: 300, vers: 130, dur: 0.38, vol: 0.7, onde: 'triangle' });
    souffle({ t, dur: 0.3, vol: 0.5, filtre: 'lowpass', ff: 1400, ffVers: 250, rev: true });
    note({ t: t + 0.09, f: 260, vers: 620, glisse: 0.08, dur: 0.15, vol: 0.4 });
    tim('bois', { t: t + 0.18, f: hz(74), dur: 0.25, vol: 0.3, rev: true });
  },
  gel({ tim, t }) {
    [88, 83, 91].forEach((m, i) => tim('verre', { t: t + i * 0.055, f: hz(m), dur: 0.32, vol: 0.34, rev: true }));
  },
  feu({ souffle, note, t }) {
    souffle({ t, dur: 0.34, att: 0.05, vol: 0.65, filtre: 'bandpass', ff: 500, ffVers: 1500, q: 0.9, rev: true });
    for (let i = 0; i < 4; i++) {
      souffle({ t: t + 0.03 + i * 0.055 + Math.random() * 0.02, dur: 0.022, vol: 0.45, filtre: 'bandpass', ff: 1700 + Math.random() * 1400, q: 3 });
    }
    note({ t, f: 220, vers: 330, dur: 0.22, att: 0.04, vol: 0.2, onde: 'triangle' });
  },
  pousse({ note, souffle, t }) {
    note({ t, f: 240, vers: 480, glisse: 0.14, dur: 0.17, att: 0.015, vol: 0.55, onde: 'triangle' });
    souffle({ t, dur: 0.15, att: 0.04, vol: 0.3, filtre: 'bandpass', ff: 700, ffVers: 1600, q: 1 });
  },
  carapace({ note, souffle, t }) {
    note({ t, f: 520, dur: 0.09, vol: 0.45, onde: 'triangle' });
    note({ t, f: 1430, dur: 0.12, vol: 0.22, rev: true });
    note({ t, f: 213, dur: 0.07, vol: 0.4 });
    souffle({ t, dur: 0.025, vol: 0.4, filtre: 'bandpass', ff: 2600, q: 2 });
  },
  avance({ note, souffle, t }) {
    note({ t, f: 208, vers: 182, dur: 0.16, att: 0.02, vol: 0.55, onde: 'triangle' });
    souffle({ t, dur: 0.11, att: 0.025, vol: 0.25, filtre: 'lowpass', ff: 600 });
  },
  vitre({ note, souffle, t }) {
    souffle({ t, dur: 0.07, vol: 0.55, filtre: 'bandpass', ff: 3200, q: 1, rev: true });
    [[1240, 0], [1870, 0.018], [2630, 0.045], [1560, 0.09], [2210, 0.14]].forEach(([f, d], i) =>
      note({ t: t + d, f: f * (0.98 + Math.random() * 0.04), dur: 0.22 - i * 0.025, vol: 0.3 - i * 0.03, rev: true }));
    note({ t, f: 330, vers: 200, dur: 0.14, vol: 0.45, onde: 'triangle' });
  },
  repare({ tim, t }) {
    [72, 76, 79, 84].forEach((m, i) => tim('verre', { t: t + i * 0.07, f: hz(m), dur: 0.34, vol: 0.32, rev: true }));
  },
  eclat({ tim, t }, o) {
    const f = degrePenta(79, Math.round(borne(o.rang, 0, 9)));
    tim('kalimba', { t, f, dur: 0.16, vol: 0.45 });
    tim('kalimba', { t: t + 0.05, f: f * 1.335, dur: 0.22, vol: 0.4, rev: true });
  },
  choix({ tim, t }) {
    tim('bois', { t, f: hz(74), dur: 0.11, vol: 0.55 });
  },
  pose({ tim, note, souffle, t }) {
    tim('bois', { t, f: hz(62), dur: 0.18, vol: 0.6, rev: true });
    note({ t, f: 196, dur: 0.1, vol: 0.4 });
    souffle({ t, dur: 0.03, vol: 0.35, filtre: 'lowpass', ff: 1600 });
  },
  achat({ tim, t }) {
    tim('bois', { t, f: hz(67), dur: 0.14, vol: 0.45 });
    tim('kalimba', { t: t + 0.08, f: hz(79), dur: 0.2, vol: 0.42, rev: true });
    tim('kalimba', { t: t + 0.16, f: hz(86), dur: 0.32, vol: 0.38, rev: true });
  },
  refus({ tim, t }) {
    tim('bois', { t, f: hz(60), dur: 0.14, vol: 0.55 });
    tim('bois', { t: t + 0.11, f: hz(58), dur: 0.18, vol: 0.5 });
  },
  victoire({ tim, note, t }) {
    [[67, 0], [72, 0.1], [76, 0.2], [79, 0.3], [76, 0.42], [84, 0.54]].forEach(([m, d]) =>
      tim('marimba', { t: t + d, f: hz(m), dur: d > 0.5 ? 0.45 : 0.26, vol: 0.45, rev: true, fort: true }));
    note({ t, f: hz(55), dur: 0.5, vol: 0.4, onde: 'basse', filtre: 'lowpass', ff: 900, fort: true });
    note({ t: t + 0.54, f: hz(60), dur: 0.42, vol: 0.4, onde: 'basse', filtre: 'lowpass', ff: 900, fort: true });
  },
  defaite({ tim, note, t }) {
    [[76, 0], [72, 0.26], [69, 0.54], [71, 0.9]].forEach(([m, d]) =>
      tim('vibra', { t: t + d, f: hz(m), dur: d > 0.8 ? 0.5 : 0.36, vol: 0.45, rev: true, fort: true }));
    note({ t: t + 0.9, f: hz(55), dur: 0.6, vol: 0.4, onde: 'basse', filtre: 'lowpass', ff: 700, fort: true });
  },
  boss({ note, souffle, tim, t }) {
    [[57, 0], [57, 0.24], [60, 0.48], [56, 0.8]].forEach(([m, d]) =>
      note({ t: t + d, f: hz(m), dur: d > 0.7 ? 0.7 : 0.22, vol: 0.65, onde: 'basse', filtre: 'lowpass', ff: 1100, rev: true, fort: true }));
    [0, 0.24, 0.48, 0.8].forEach(d =>
      souffle({ t: t + d, dur: 0.06, vol: 0.4, filtre: 'bandpass', ff: 750, q: 2, rev: true, fort: true }));
    tim('verre', { t: t + 0.8, f: hz(68), dur: 0.65, vol: 0.22, rev: true, fort: true });
  },
  rang({ tim, t }) {
    [72, 74, 76, 79, 81].forEach((m, i) => tim('kalimba', { t: t + i * 0.075, f: hz(m), dur: 0.3, vol: 0.4, rev: true, fort: true }));
    tim('marimba', { t: t + 0.42, f: hz(84), dur: 0.55, vol: 0.45, rev: true, fort: true });
  },
  debloque({ tim, souffle, t }) {
    souffle({ t, dur: 0.035, vol: 0.45, filtre: 'bandpass', ff: 1100, q: 3 });   // loquet
    tim('bois', { t: t + 0.09, f: hz(69), dur: 0.15, vol: 0.45 });
    [76, 81, 88].forEach((m, i) => tim('verre', { t: t + 0.2 + i * 0.09, f: hz(m), dur: 0.42, vol: 0.32, rev: true, fort: true }));
  },
};

/* ---------- Musique ---------- */

// égalisation de volume entre mers (mesurée)
const EGAL = [1, 1, 1.05, 1, 1.05, 0.85, 1.7, 0.8];

// Les 8 mers : gamme, tonique, tempo, timbre, densité, balancement, réverbération
const MERS = [
  { gamme: [0, 2, 4, 7, 9],         ton: 60, tempo: 76,  timbre: 'marimba', densite: 0.26, swing: 0.04 },
  { gamme: [0, 2, 3, 5, 7, 9, 10],  ton: 62, tempo: 86,  timbre: 'kalimba', densite: 0.3,  swing: 0.14 },
  { gamme: [0, 2, 4, 6, 7, 9, 11],  ton: 65, tempo: 70,  timbre: 'verre',   densite: 0.2,  swing: 0 },
  { gamme: [0, 2, 4, 5, 7, 9, 10],  ton: 55, tempo: 94,  timbre: 'bois',    densite: 0.34, swing: 0.2 },
  { gamme: [0, 3, 5, 7, 10],        ton: 57, tempo: 80,  timbre: 'vibra',   densite: 0.22, swing: 0.06 },
  { gamme: [0, 2, 3, 7, 8],         ton: 64, tempo: 66,  timbre: 'kalimba', densite: 0.23, swing: 0 },
  { gamme: [0, 2, 4, 6, 7, 9, 10],  ton: 58, tempo: 104, timbre: 'boite',   densite: 0.28, swing: 0.1 },
  { gamme: [0, 1, 3, 5, 7, 8, 10],  ton: 59, tempo: 98,  timbre: 'marimba', densite: 0.24, swing: 0 },
];
const PORT = [[0, 2, 4, 7, 9], [0, 2, 4, 6, 7, 9, 11], [0, 2, 4, 5, 7, 9, 11]];
const SOMBRE = [[0, 3, 5, 7, 10], [0, 1, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 8, 11]];

function couleur(ambiance, mer) {
  const c = { ...MERS[mer], perc: true, nappe: 1 };
  if (ambiance === 'menu') Object.assign(c, { tempo: 66 + mer, densite: 0.22, perc: false });
  if (ambiance === 'port') Object.assign(c, { gamme: PORT[mer % 3], ton: c.ton + (c.ton < 62 ? 12 : 5), tempo: 66 + mer, densite: 0.2, perc: false });
  if (ambiance === 'boss') Object.assign(c, { gamme: SOMBRE[mer % 3], ton: c.ton - 5, tempo: Math.min(104, c.tempo + 8), densite: 0.22 });
  c.boss = ambiance === 'boss';
  return c;
}

const note_ = (c, degre, octave = 0) => {
  const n = c.gamme.length;
  return c.ton + 12 * (octave + Math.floor(degre / n)) + c.gamme[((degre % n) + n) % n];
};

// Les notes d'une mesure : ne dépendent que de la graine, la mer, l'ambiance et le rang.
function composer(p, m) {
  const c = p.c, r = hasard(melange(p.graine, p.mer, p.num, m));
  const accord = m % 8 < 2 ? 0 : [0, 3, 4, 1, 2, 5][Math.floor(hasard(melange(p.graine, p.mer, p.num, 999, m >> 1))() * 6)] % c.gamme.length;
  const x = p.tension;
  const ev = [];   // { pas: 0..7, role, midi, dur, vol }

  // contrebasse pincée
  let bas = note_(c, accord, -1);
  while (bas > 55) bas -= 12;
  while (bas < 43) bas += 12;
  if (c.boss) {
    for (const pas of [0, 3, 4, 6]) ev.push({ pas, role: 'basse', midi: bas + (pas === 6 && r() < 0.5 ? 7 : 0), vol: pas === 0 ? 0.5 : 0.34, dur: 0.45 });
  } else if (p.ambiance !== 'menu' || m % 2 === 0) {
    ev.push({ pas: 0, role: 'basse', midi: bas, vol: 0.42, dur: 1.1 });
    if (r() < 0.3 + x * 0.5) ev.push({ pas: r() < 0.5 ? 4 : 5, role: 'basse', midi: bas + 7, vol: 0.26, dur: 0.6 });
  }

  // mélodie : un motif par phrase de 8 mesures, repris avec des trous
  const phrase = m >> 3;
  const motif = hasard(melange(p.graine, p.mer, p.num, 555, phrase, m & 1));
  const silence = m % 8 === 7 || r() < (p.ambiance === 'menu' ? 0.2 : 0.14);
  if (!silence) {
    let degre = accord + 2 * Math.floor(motif() * 3);
    let notes = 0;
    for (let pas = 0; pas < 8; pas++) {
      const tire = motif(), saut = motif();
      if (tire > c.densite * (pas % 2 ? 0.7 : 1.3)) continue;
      degre += [-2, -1, -1, 1, 1, 2][Math.floor(saut * 6)];
      if (degre > c.gamme.length + 3) degre -= 3;
      if (degre < -1) degre += 3;
      if (notes && r() < 0.2) continue;
      const d = (m % 8 >= 4 && r() < 0.25) ? degre + 2 : degre;
      ev.push({ pas, role: 'melodie', midi: note_(c, d, p.ambiance === 'boss' ? 0 : 1), vol: 0.24 + r() * 0.09, dur: 0.55 + r() * 0.5 });
      notes++;
    }
  }

  // nappe très discrète ; la tension la resserre (quinte -> seconde)
  if (m % 2 === 0) {
    const haut = x > 0.5 ? accord + 1 : accord + (c.gamme.length > 5 ? 4 : 3);
    for (const [d, v] of [[accord, 1], [haut, 0.7]]) ev.push({ pas: 0, role: 'nappe', midi: note_(c, d, 0), vol: 0.06 * v, dur: 8 * 60 / c.tempo });
  }

  // percussion : entre avec la tension (toujours présente face au boss)
  const y = c.boss ? Math.max(0.45, x) : x;
  if (c.perc && y > 0.04) {
    const v = Math.min(1, 0.25 + y);
    ev.push({ pas: 2, role: 'bloc', vol: 0.2 * v }, { pas: 6, role: 'bloc', vol: 0.24 * v });
    if (y > 0.35) for (let pas = 1; pas < 8; pas += 2) ev.push({ pas, role: 'secoue', vol: 0.09 * y * (0.7 + 0.3 * r()) });
    if (y > 0.65) ev.push({ pas: 0, role: 'tambour', vol: 0.3 * y }, { pas: 3, role: 'bloc', vol: 0.11 * y }, { pas: 5, role: 'tambour', vol: 0.2 * y });
  }
  return ev;
}

function jouerNote(p, e, t) {
  const s = p.sortie;
  const base = { t, musique: true };
  if (journal) journal.push({ t, role: e.role, midi: e.midi || 0 });
  if (e.role === 'melodie') {
    instrument(s, p.c.timbre, { ...base, f: hz(e.midi), dur: e.dur, vol: e.vol, rev: true });
  } else if (e.role === 'basse') {
    voixSimple(s, { ...base, f: hz(e.midi), onde: 'basse', dur: e.dur, att: 0.008, vol: e.vol * 0.7, filtre: 'lowpass', ff: 1000, ffVers: 320 });
  } else if (e.role === 'nappe') {
    voixSimple(s, { ...base, f: hz(e.midi), onde: 'triangle', dur: e.dur + 0.3, att: e.dur * 0.35, tenue: e.dur * 0.6, vol: e.vol, rev: true, filtre: 'lowpass', ff: 1500 });
  } else if (e.role === 'bloc') {
    voixSimple(s, { ...base, f: 820, vers: 700, dur: 0.05, vol: e.vol, rev: true });
  } else if (e.role === 'secoue') {
    voixSimple(s, { ...base, bruit: true, dur: 0.045, att: 0.008, vol: e.vol, filtre: 'bandpass', ff: 4200, q: 1.4 });
  } else if (e.role === 'tambour') {
    voixSimple(s, { ...base, f: 220, vers: 150, dur: 0.13, vol: e.vol });
  }
}

function ouvrirPiece() {
  const { ambiance, mer, graine } = voulu;
  const sec = ctx.createGain(), mouille = ctx.createGain();
  const t = ctx.currentTime;
  for (const [g, vers] of [[sec, graphe.musique.sec], [mouille, graphe.musique.mouille]]) {
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(EGAL[mer], t + (horsLigne ? 0.05 : 1.2));
    g.connect(vers);
  }
  piece = {
    ambiance, mer, graine, cle: voulu.cle,
    num: ['menu', 'nuit', 'boss', 'port'].indexOf(ambiance),
    c: couleur(ambiance, mer),
    sortie: { sec, mouille },
    mesure: 0, pas: 0, quand: t + 0.06, tension: tensionVoulue, ev: [],
  };
}

function fermerPiece() {
  if (!piece) return;
  const { sec, mouille } = piece.sortie;
  const t = ctx.currentTime;
  for (const g of [sec.gain, mouille.gain]) {
    const v = g.value;
    g.cancelScheduledValues(t);
    g.setValueAtTime(v, t);
    g.linearRampToValueAtTime(0, t + 1);
  }
  piece = null;
  if (!horsLigne) setTimeout(() => { sec.disconnect(); mouille.disconnect(); }, 4000);
}

// planifie tous les pas jusqu'à l'instant « limite »
function planifier(limite) {
  const p = piece;
  if (!p) return;
  if (p.quand < ctx.currentTime - 0.05) p.quand = ctx.currentTime + 0.05;   // après une veille : pas de rattrapage
  const croche = 30 / p.c.tempo;
  while (p.quand < limite) {
    if (p.pas === 0) {
      p.tension += (tensionVoulue - p.tension) * 0.6;
      if (Math.abs(tensionVoulue - p.tension) < 0.05) p.tension = tensionVoulue;
      p.ev = composer(p, p.mesure);
    }
    const retard = p.pas % 2 ? croche * p.c.swing : 0;
    for (const e of p.ev) if (e.pas === p.pas) jouerNote(p, e, p.quand + retard);
    p.quand += croche;
    if (++p.pas === 8) { p.pas = 0; p.mesure++; }
  }
}

function arreterMinuterie() {
  if (minuterie !== null) clearTimeout(minuterie);
  minuterie = null;
}

// met la musique dans l'état voulu (morceau et ordonnanceur)
function actualiser() {
  if (!ctx) return;
  const active = voulu && volumes.musique > 0;
  if (piece && (!active || piece.cle !== voulu.cle)) fermerPiece();
  if (active && !piece) ouvrirPiece();
  if (horsLigne) return;
  if (!piece || enPause) { arreterMinuterie(); return; }
  if (minuterie !== null) return;
  const tour = () => {
    minuterie = null;
    if (!piece || enPause) return;
    try { if (ctx.state === 'running') planifier(ctx.currentTime + AVANCE); } catch { /* le son ne doit jamais casser le jeu */ }
    minuterie = setTimeout(tour, PERIODE);
  };
  tour();
}

function reprendreContexte() {
  if (ctx && !horsLigne && ctx.state !== 'running' && ctx.state !== 'closed') {
    const r = ctx.resume();
    if (r && r.catch) r.catch(() => {});
  }
}

function oublier() {
  arreterMinuterie();
  ctx = null; graphe = null; piece = null; voix = []; dernierCran = -1; essais = 0;
}

function rampeMaitre(valeur, duree) {
  const g = graphe.maitre.gain, t = ctx.currentTime, v = g.value;
  g.cancelScheduledValues(t);
  g.setValueAtTime(v, t);
  g.linearRampToValueAtTime(valeur, t + duree);
}

/* ---------- Interface ---------- */

export const Son = {
  reveiller() {
    try {
      const g = globalThis;
      const Contexte = g.AudioContext || g.webkitAudioContext;
      // iOS reste parfois bloqué en 'interrupted' : on repart d'un contexte neuf
      if (ctx && !horsLigne && ctx.state === 'interrupted') essais++;
      else essais = 0;
      if (ctx && !horsLigne && (ctx.state === 'closed' || essais > 2)) {
        if (ctx.state !== 'closed') ctx.close().catch(() => {});
        oublier();
      }
      if (!ctx) {
        if (!Contexte) return;
        // 'ambient' : respecte le bouton silencieux et se mêle à la musique du joueur
        try { if (g.navigator && g.navigator.audioSession) g.navigator.audioSession.type = 'ambient'; } catch { /* absent */ }
        const neuf = new Contexte();
        graphe = construire(neuf);
        ctx = neuf;
        horsLigne = false;
        const s = ctx.createBufferSource();       // déverrouille iOS
        s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        s.connect(ctx.destination);
        s.start();
      }
      if (enPause) { enPause = false; rampeMaitre(0.72, 0.15); }
      if (volumes.effets > 0 || volumes.musique > 0) reprendreContexte();
      actualiser();
    } catch { /* pas de son, mais le jeu continue */ }
  },

  regler(o = {}) {
    try {
      for (const k of ['effets', 'musique']) {
        if (o[k] === undefined) continue;
        volumes[k] = borne(o[k]);
        if (!graphe) continue;
        for (const n of [graphe[k].sec, graphe[k].mouille]) n.gain.setTargetAtTime(volumes[k] * (k === 'musique' ? GAIN_MUSIQUE : 1), ctx.currentTime, 0.03);
      }
      if (ctx && !horsLigne && !enPause) {
        if (volumes.effets > 0 || volumes.musique > 0) reprendreContexte();
        else setTimeout(() => { if (ctx && !volumes.effets && !volumes.musique) ctx.suspend().catch(() => {}); }, 200);
      }
      actualiser();
    } catch { /* ignoré */ }
  },

  jouer(nom, o = {}) {
    try {
      if (!ctx || enPause || volumes.effets <= 0 || !Object.hasOwn(EFFETS, nom)) return;
      if (!horsLigne && ctx.state !== 'running') { reprendreContexte(); return; }
      o = o || {};
      const k = NIVEAU[nom];
      const t = (horsLigne && o.quand !== undefined ? o.quand : ctx.currentTime) + 0.005;
      const s = graphe.effets;
      const outils = {
        t,
        note: p => voixSimple(s, { ...p, vol: p.vol * k }),
        souffle: p => voixSimple(s, { ...p, bruit: true, vol: p.vol * k }),
        tim: (timbre, p) => instrument(s, timbre, { ...p, vol: p.vol * k }),
      };
      EFFETS[nom](outils, o);
    } catch { /* ignoré */ }
  },

  musique(ambiance, o = {}) {
    try {
      if (!['menu', 'nuit', 'boss', 'port'].includes(ambiance)) voulu = null;
      else {
        const mer = Math.round(borne(o && o.mer, 0, 7));
        const graine = (o && o.graine !== undefined) ? o.graine | 0
          : (voulu ? voulu.graine : (Math.random() * 2 ** 31) | 0);
        voulu = { ambiance, mer, graine, cle: `${ambiance}|${mer}|${graine}` };
      }
      actualiser();
    } catch { /* ignoré */ }
  },

  tension(x) {
    tensionVoulue = borne(x);
  },

  pause() {
    try {
      if (enPause) return;
      enPause = true;
      arreterMinuterie();
      if (!ctx || horsLigne) return;
      rampeMaitre(0, 0.05);
      setTimeout(() => { if (enPause && ctx) ctx.suspend().catch(() => {}); }, 90);
    } catch { /* ignoré */ }
  },

  reprendre() {
    try {
      if (!enPause) return;
      enPause = false;
      if (!ctx) return;
      if (volumes.effets > 0 || volumes.musique > 0) reprendreContexte();
      rampeMaitre(0.72, 0.15);
      actualiser();
    } catch { /* ignoré */ }
  },

  // Interne (contrôle hors ligne) : fournir un contexte, ou null pour tout oublier.
  _avec(c, notes = null) {
    oublier();
    voulu = null; tensionVoulue = 0; enPause = false; journal = notes;
    volumes.effets = 0.8; volumes.musique = 0.6;
    horsLigne = !!c;
    if (c) { graphe = construire(c); ctx = c; }
    return this;
  },
  _planifier(jusqua) { planifier(jusqua); },
  _effets: Object.keys(EFFETS),
};
