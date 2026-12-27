// Vue 3D d'une partie : assemble la scène d'un parcours et la met à jour image par image.
import * as THREE from 'three';
import { Stage, Ground, Far, Chase } from './stage.js';
import { Actor, Solids, Pickups, Road, Scatter, FX, weather, RopeView, slopeColor } from './show.js';
import { kit } from './kit.js';
import { clamp, hash } from '../core/math.js';

export class View {
  constructor(stage, course, world, cars, looks = []) {
    this.vue = null;                       // {s,l,yaw,h,d,up,sway} : point de vue fixe pour les menus
    this.st = stage; this.course = course; this.W = world; const map = this.map = course.map, T = this.T = course.t; stage.scene.clear(); stage.scene.add(stage.amb, stage.sun, stage.sun.target); stage.sky = null; this.P = stage.setPalette(map.pal);
    this.ground = new Ground(stage, T, map.shader); this.far = map.far === null ? null : new Far(stage, T, map.far); this.solids = new Solids(stage, world, map); this.pick = new Pickups(stage, world); this.road = new Road(stage, T, map); this.scatter = new Scatter(stage, T); this.fx = new FX(stage, T); this.wx = map.weather ? weather(stage, map.weather) : null;
    // cams : la vue commune, puis une par joueur
    this.actors = cars.map((v, i) => new Actor(stage, v, T, looks[i] || {})); this.rope = cars.length > 1 ? new RopeView(stage, world) : null; this.cams = [new Chase(), new Chase(), new Chase()]; this.split = 0; this.sk = 0; this.hooks = []; this.t = 0;
    this.ctx = { THREE, kit, stage, scene: stage.scene, terrain: T, world, P: this.P, course, scatter: this.scatter, fx: this.fx, onFrame: (f) => this.hooks.push(f), put: (g, o) => this.scatter.put(g, o), one: (o, s, l, k) => this.scatter.one(o, s, l, k), toWorld: (s, l, y) => { const o = {}; const h = T.toWorld(s, l, y, o); return { x: o.x, y: o.y, z: o.z, h }; }, sheet: (o) => this.sheet(o) };
    if (map.phares) this.lamps(map.phares);
    if (map.scene) map.scene(this.ctx); for (const p of course.pieces) this.deco(p); this.off = world.on((k, d) => this.event(k, d));
  }
  /** Nappe horizontale infinie (mer, lave, nuages) qui suit la caméra. o {y: nombre | (t,w)=>y, ...options de kit.fluid} */
  sheet(o) { const m = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000, 1, 1).rotateX(-Math.PI / 2), kit.fluid(this.st, o)); m.frustumCulled = false; this.st.scene.add(m); this.hooks.push((t, dt, { cam }) => m.position.set(cam.position.x, typeof o.y === 'function' ? o.y(this.W.t, this.W) : o.y, cam.position.z)); return m; }
  /** Phares réels (maps de nuit). o {color,power,dist,angle} */
  lamps({ color = '#ffe2a0', power = 26, dist = 60, angle = 0.5 } = {}) { this.lamp = this.actors.map((a) => { const l = new THREE.SpotLight(color, power, dist, angle, 0.35, 0.55); l.position.set(1.2, 0.3, 0); l.target.position.set(14, -1.4, 0); a.root.add(l, l.target); return l; }); }
  deco(p) { if (this.map.decorate) this.map.decorate(this.ctx, p.s0, p.s1, p.k); }
  event(k, d) { // retours visuels des événements physiques
    const f = this.fx, v = d.v; if (k === 'choc' && d.vi > 3) { f.puff(v.p[0], v.p[1] - 0.5, v.p[2], { n: clamp(d.vi | 0, 3, 9), color: this.P.dust, size: 0.55, up: 1.6, spread: 2.4 }); this.shake(v, d.vi * 0.05); }
    if (k === 'contact') { f.puff(d.s, d.y, d.l, { n: 5, color: ['#ffd23c', '#fff3d6', '#ff8a3c'], size: 0.16, up: 3.4, spread: 3, life: 0.5, grav: 9 }); this.shake(null, d.vi * 0.05); }
    if (k === 'edel') f.puff(v.p[0] + 0.8, v.p[1] + 0.8, v.p[2], { n: 4, color: ['#fffdf4', '#f5b82e'], size: 0.17, up: 2.6, spread: 1.6, life: 0.5, grav: 4 }); if (k === 'bidon') f.puff(v.p[0], v.p[1] + 0.6, v.p[2], { n: 14, color: ['#e23a2a', '#fff3d6', '#ff8a5c'], size: 0.3, up: 4, spread: 3, life: 0.9, grav: 6 });
    if (k === 'ko') { f.puff(v.p[0], v.p[1] + 0.5, v.p[2], { n: 16, color: ['#fff3d6', this.P.dust, '#2a2033'], size: 0.7, up: 3, spread: 3, life: 1.2 }); this.shake(v, 1.1); } if (k === 'col') for (let i = 0; i < 6; i++) f.puff(v.p[0] + i * 1.4, v.p[1] + 2, v.p[2] + (i % 3 - 1) * 2.4, { n: 12, color: ['#e23a2a', '#f5b82e', '#fff3d6', '#3f8fb5'], size: 0.2, up: 7, spread: 3.5, life: 2, grav: 7 });
  }
  shake(v, a) { if (v && this.me != null && this.actors[this.me]?.v !== v) return; this.cams.forEach((c, i) => { if (!v || !i || this.actors[i - 1]?.v === v) c.shake = Math.min(1.6, c.shake + a); }); }
  /** Poussière des roues selon le sol. */
  dust(dt) { for (const a of this.actors) { const v = a.v; if (this.suivis.every((s) => Math.abs(a.s - s) > 80)) continue; for (const w of v.wheels) { if (!w.on) continue; const e = Math.abs(w.slip) * 0.5 + Math.abs(v.v[0]) * 0.035 + (w.surf?.roll > 0.05 ? 0.5 : 0); if (e > 0.12 && hash(++this.dk | 0, 7) < e * dt * 5) { const c = w.surf?.dust || this.P.dust; this.fx.puff(v.p[0] + v.R[0] * w.pos[0], v.p[1] + v.R[3] * w.pos[0] + w.pos[1] - w.r * 0.8, v.p[2] + w.pos[2], { n: 1, color: c, size: 0.34 + Math.min(0.5, Math.abs(w.slip) * 0.045), up: 0.9, spread: 0.6, vs: -Math.sign(w.slip || 1) * Math.min(4, Math.abs(w.slip) * 0.35), life: 0.75 }); } } } }
  snap() { for (const a of this.actors) a.snap(); }
  /**
   * me = index du joueur local (en ligne, avec l'IA) ou null (à deux sur le même écran).
   * À deux : une seule image tant qu'ils sont proches ; au-delà, elle s'ouvre en deux moitiés qui glissent chacune vers son joueur, et se referme pareil.
   */
  frame(k, dt, { me = null, portrait = false, zoom = 1, mode = null } = {}) {
    this.t += dt; this.me = me; this.dk ||= 0; const A = this.actors, t = this.W.t, T = this.T; for (const a of A) a.update(k, dt, t); if (mode) for (const c of this.cams) c.mode = mode;
    const vifs = A.filter((a) => !a.v.ko || a.v.koT < 1.2), L = me !== null ? [A[me]] : vifs.length ? vifs : [A.reduce((x, y) => (y.s > x.s ? y : x))], tg = (a) => ({ s: a.s, y: a.y, l: a.l, v: a.v.v[0] }), o = { portrait, zoom }, S = L.map((a) => a.s), max = Math.max(...S), min = Math.min(...S), V = [], cams = this.cams, [com, ...pers] = cams;
    this.suivis = this.vue ? [this.vue.s] : S; this.bascule(L, dt, max - min + (L.length > 1 ? 1.2 * Math.abs(L[0].y - T.baseH(L[0].s) - L[1].y + T.baseH(L[1].s)) : 0), portrait); // écart d'altitude compté hors pente : l'un tombe, l'autre non
    if (this.vue) { const q = {}; T.toWorld(this.vue.s, this.vue.l || 0, T.baseH(this.vue.s), q); V.push({ cam: com.fixed(T, this.vue, this.t, portrait), focus: q, x: 0, y: 0, w: 1, h: 1, s: this.vue.s, chase: com }); }
    else { if (!this.split || max - min < 40) com.update(T, L.map(tg), dt, o); if (this.split) L.forEach((a, i) => V.push(this.moitie(pers[i], com, i, tg(a), a, dt, zoom))); else V.push({ cam: com.cam, focus: L[0].pos, x: 0, y: 0, w: 1, h: 1, s: max, chase: com }); }
    this.ground.update(this.suivis); if (this.far) { const x = (s) => { const w = {}; T.toWorld(s, 0, 0, w); return w.x; }, F = this.suivis.map(x); this.far.update(Math.min(...F), Math.max(...F)); } this.dust(dt); this.fx.update(dt); if (this.rope) this.rope.update(A[0], A[1]);
    // chaque vue a ses solides, son décor et sa météo : préparés juste avant de la dessiner
    V.forEach((v, i) => { v.avant = () => { const s = this.cs = v.s, bas = this.split || this.vue ? s : min; this.cams = [v.chase]; this.solids.update(s, t); this.pick.update(bas, t, me ?? (this.split ? A.indexOf(L[i]) : 0)); this.road.update(bas, Math.min(...this.suivis)); this.scatter.update(bas); if (this.wx) this.wx.update(v.cam); for (const f of this.hooks) f(t, i ? 0 : dt, { s, cam: v.cam, view: this }); this.cams = cams; }; });
    this.views = V; this.st.render(V, t);
  }
  /** Décide d'ouvrir ou de refermer l'écran, et fait avancer la transition (sk : 0 image commune, 1 deux moitiés). */
  bascule(L, dt, ecart, portrait) {
    if (this.vue || L.length < 2) { if (this.sk && L.length === 1) { const c = this.cams[1 + this.actors.indexOf(L[0])]; if (c?.f) { this.cams[0].f = { ...c.f }; this.cams[0].p = c.p.clone(); } } this.sk = this.split = this.veut = 0; return; }
    const [ouvre, ferme] = portrait ? [15, 10] : [21, 14]; this.veut = ecart > (this.veut ? ferme : ouvre) ? 1 : 0; if (this.veut && !this.sk) for (const c of this.cams.slice(1)) c.oublie();
    this.sk = ecart > 40 ? 1 : clamp(this.sk + (this.veut ? dt : -dt) / 0.55, 0, 1); this.split = this.veut || this.sk > 0 ? 1 : 0;
  }
  /** Une moitié d'écran : au début elle montre exactement sa part de l'image commune, à la fin son joueur, plein cadre. */
  moitie(c, com, i, cible, a, dt, zoom) {
    const { w, h } = this.st, cote = w >= h, e = this.sk * this.sk * (3 - 2 * this.sk), cam = c.update(this.T, [cible], dt, { portrait: cote && w / 2 < h, zoom }), g = cam.fov, F = cote ? g : 2 * Math.atan(2 * Math.tan(g * Math.PI / 360)) * 180 / Math.PI, x = i / 2 + (0.25 - i / 2) * e;
    cam.position.lerp(com.cam.position, 1 - e); cam.quaternion.slerp(com.cam.quaternion, 1 - e); cam.fov = com.cam.fov + (F - com.cam.fov) * e; cam.setViewOffset(w, h, cote ? x * w : 0, cote ? 0 : x * h, cote ? w / 2 : w, cote ? h : h / 2);
    return { cam, focus: a.pos, cadre: true, s: a.s, chase: c, ...(cote ? { x: i / 2, y: 0, w: 0.5, h: 1 } : { x: 0, y: i ? 0 : 0.5, w: 1, h: 0.5 }) };
  }
  dispose() { this.off(); this.st.dispose(); this.st.scene.clear(); }
}
export { slopeColor };
