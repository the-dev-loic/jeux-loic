// Catalogue du banc réseau : châssis témoins et pistes d'essai (remplace src/catalogue.js pendant les tests node).
import { protoCar, protoLent, protoCabri, protoMap } from '../../../tools/proto.js';
const nue = (id, build, o = {}) => ({ id, name: id, g: 11, alt: 1000, terrain: { seed: 5 }, looks: {}, pal: {}, build, ...o });
// atout d'essai : bond + poussée d'une seconde (vérifie qu'un atout distant ne compte pas double)
const bond = { ...protoCar, id: 'bond', ability: { name: 'Bond', time: 1, cooldown: 3, start(v) { v.v[1] += 5; v.abData.k = 1; }, tick(v) { v.boost = 1 + 0.3 * v.abData.k; }, end(v) { v.abData.k = 0; } } };
export const carList = [protoCar, protoLent, protoCabri, bond];
export const mapList = [
  { ...protoMap, id: 'proto' },
  nue('plat', (t) => t.flat(900)),
  nue('cote', (t) => t.flat(20).go(700, 16)),
  nue('raide', (t) => t.flat(20).go(700, 26)),
  nue('bosses', (t) => { t.flat(20); t.bumps(300, { amp: 0.7, wave: 9 }).flat(300); t.go(60, 30).go(40, -20).flat(200); }),
  nue('col', (t) => { // un peu de tout : porte, planches, tronc, bidons, edelweiss, danger
    t.flat(40); t.edel(30, 60, 8, { l: -2 }); t.go(40, 18); const a = t.s; t.flat(60).gate(a + 40);
    for (let i = 0; i < 4; i++) { const s = t.s + 6 + i * 9; t.go(9, 6); const id = 'pl' + i; t.trigger({ id, s0: s - 1, s1: s + 1 }); t.solid({ kind: 'planche', s, l: 0, dy: 0.1, hx: 1, hy: 0.08, hz: 4, move: (T, o, w) => { const u = w.since(id) - 0.5; if (u > 0) { o.y -= 6 * u * u; if (u > 2) o.off = true; } } }); }
    t.go(30, 25).spot(t.s - 5, 0); t.flat(60); const b = t.s; t.solid({ type: 'log', kind: 'tronc', r: 0.5, hz: 2, s: b - 5, l: 0, range: [b - 60, b], move: (T, o, w) => { const u = (T + 2) % 7; o.s = b - 5 - 8 * u; o.y = w.terrain.height(o.s, 0) + 0.5; o.spin = 8 * u / 0.5; } });
    t.go(60, 20).spot(t.s - 8, 0).flat(60).edel(t.s - 50, t.s - 10, 10, { l: 2 }).go(80, 15).spot(t.s - 6, 0).summit().flat(80); for (let x = 60; x < t.s - 20; x += 30) t.spot(x, x % 60 ? -1.5 : 1.5);
  }, { endless(t, k) { t.go(80, 12 + k).spot(t.s - 10, 0).flat(120).spot(t.s - 10, 0).edel(t.s - 60, t.s - 20, 8); t.trigger({ id: 'inf' + k, s0: t.s - 30, s1: t.s - 28 }); t.go(150, 8).spot(t.s - 8, 0); } }),
];
export const maps = Object.fromEntries(mapList.map((m) => [m.id, m]));
export const cars = Object.fromEntries(carList.map((c) => [c.id, c]));
