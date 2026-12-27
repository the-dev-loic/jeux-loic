// Banc d'essai neutre (n'est pas dans le jeu) : un châssis simple et une piste témoin.
export const protoCar = {
  id: 'proto', name: 'Proto', driver: '',
  spec: {
    mass: 900, size: [2.7, 1.1, 1.6], engine: { F: 8200, P: 85e3, vmax: 23 },
    wheels: [[1.2, 1], [1.2, -1], [-1.15, 1], [-1.15, -1]].map(([x, s]) => ({ pos: [x, -0.42, s * 0.78], r: 0.46, w: 0.3, steer: x > 0 ? 1 : 0 })),
    spheres: [{ c: [1.35, -0.02, 0.5], r: 0.3 }, { c: [1.35, -0.02, -0.5], r: 0.3 }, { c: [-1.35, 0, 0.5], r: 0.3 }, { c: [-1.35, 0, -0.5], r: 0.3 }, { c: [0, -0.2, 0], r: 0.35 }],
    boxes: [{ c: [0, 0.02, 0], h: [1.55, 0.32, 0.78] }, { c: [-0.2, 0.6, 0], h: [0.7, 0.4, 0.6] }],
    head: { c: [-0.1, 0.85, 0], r: 0.27 }, hitch: { front: [1.6, 0, 0], rear: [-1.6, 0, 0] },
  },
  build(kit) {
    const b = kit.sculpt(); b.plate([[-1.5, -0.25], [1.5, -0.25], [1.55, 0.1], [0.7, 0.3], [0.35, 0.95], [-0.95, 0.95], [-1.2, 0.35], [-1.55, 0.3]], 1.4, [0, 0, 0], '#4aa3a0', { bevel: 0.06 });
    b.both((k) => b.plate([[0.55, 0.36], [0.28, 0.84], [-0.85, 0.84], [-1.02, 0.36]], 0.03, [0, 0, k * 0.7], '#2b2a40')); b.box([0.2, 0.16, 1.5], [1.6, -0.1, 0], '#f1e2bf');
    return { body: b.mesh(), wheels: this.spec.wheels.map(() => kit.wheel({ r: 0.46, w: 0.3 }).mesh()), anim() {} };
  },
};
const vary = (id, o) => ({ ...protoCar, id, spec: { ...protoCar.spec, ...o, engine: { ...protoCar.spec.engine, ...o.engine } }, build: protoCar.build });
// Extrêmes de l'enveloppe commune : une map est « possible » si les trois passent.
export const protoLent = vary('lent', { mass: 1500, engine: { F: 11500, P: 95e3, vmax: 17 }, burn: 0.027 });
export const protoCabri = vary('cabri', { mass: 420, size: [2.0, 1.3, 1.2], engine: { F: 3700, P: 42e3, vmax: 21 }, burn: 0.03, wheels: [[0.95, 0, 0], [-0.8, 0.62, 1], [-0.8, -0.62, 1]].map(([x, z, d]) => ({ pos: [x, -0.48, z], r: 0.42, w: 0.24, drive: d, steer: x > 0 ? 1 : 0 })) });
export const protoMap = {
  id: 'proto', name: 'Piste témoin', g: 11, alt: 1200, terrain: { seed: 3 }, looks: {}, pal: {},
  build(t) {
    t.flat(16).go(40, 15).go(30, -8); t.bumps(40, { amp: 0.6, wave: 9 }).flat(45).bend(-30, 60).go(35, 35).flat(20).go(20, 55).go(30, 5); t.spot().edel(150, 170, 6, { arc: 2 });
    t.ramp(9, 1.8).flat(9).gap(7).flat(40).bend(40, 70).go(60, 25).flat(15); t.step(0.35).flat(20).spot().go(50, -25).go(40, 40).flat(40).summit().flat(80);
    t.solid({ s: 60, l: 2.5, dy: 0.6, hx: 0.8, hy: 0.8, hz: 0.8, color: '#a5562f' }); t.solid({ type: 'log', s: 85, l: 0, dy: 0.3, r: 0.4, hz: 3, color: '#7a4a2f' }); t.surface(95, 120, { mu: 0.4, paint: 'a' });
  },
  endless(t, k, r) { t.go(60, 20 + k * 4).bumps(60, { amp: 0.5 + k * 0.1, wave: 10 }).flat(70).spot().go(80, -5).go(90, 25).flat(30).spot(); },
};
// Équivalent du constructeur du jeu, pour les outils.
