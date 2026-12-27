// Tout ce qu'on voit bouger : véhicules, solides, ramassages, bornes, jalons, particules, météo, corde.
import * as THREE from 'three';
import { kit, mat, glow, sculpt, canvasTex } from './kit.js';
import { clamp, lerp, hash, noise1 } from '../core/math.js';
import { appliquer } from '../style.js';

const Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), W3 = {}, E3 = new THREE.Euler();

export class Actor {
  constructor(stage, veh, terrain, look = {}) {
    this.v = veh; this.T = terrain; this.root = new THREE.Group(); const m = this.m = veh.def.build(kit, look); try { appliquer(kit, m, veh.def.spec, look); } catch (e) { console.warn('Accessoires non posés', e); } this.root.add(m.body); this.wh = m.wheels || [];
    this.wh.forEach((w, i) => { if (!w.parent) m.body.add(w); w.rotation.order = 'YZX'; }); stage.scene.add(this.root); this.stage = stage; this.a = { p: [...veh.p], q: [...veh.q] }; this.b = { p: [...veh.p], q: [...veh.q] }; this.pos = new THREE.Vector3(); this.steer = 0;
  }
  snap() { const { a, b, v } = this; for (let i = 0; i < 3; i++) { a.p[i] = b.p[i]; b.p[i] = v.p[i]; } for (let i = 0; i < 4; i++) { a.q[i] = b.q[i]; b.q[i] = v.q[i]; } if (Math.abs(a.p[0] - b.p[0]) > 4) { a.p = [...b.p]; a.q = [...b.q]; } }
  update(k, dt, t) {
    const { a, b, v, T } = this, s = lerp(a.p[0], b.p[0], k), y = lerp(a.p[1], b.p[1], k), l = lerp(a.p[2], b.p[2], k), h = T.toWorld(s, l, y, W3); this.s = s; this.y = y; this.l = l; this.root.position.set(W3.x, W3.y, W3.z); this.pos.copy(this.root.position);
    Q0.fromArray(a.q); Q1.fromArray(b.q); Q0.slerp(Q1, k); Q1.setFromAxisAngle(UP, -h); this.root.quaternion.copy(Q1.multiply(Q0)); this.steer += (v.input.steer - this.steer) * Math.min(1, dt * 10);
    this.wh.forEach((n, i) => { const w = v.wheels[i]; if (!w) return; const c = w.comp - w.sag - v.lift; n.position.set(w.pos[0], w.pos[1] + c, w.pos[2]); n.rotation.set(0, -this.steer * 0.42 * (w.steer || 0), -w.ang); }); if (this.m.anim) this.m.anim(v, dt, t, this);
  }
  dispose() { this.stage.scene.remove(this.root); }
}

/* ---------- solides (looks de la map, sinon forme brute) ---------- */
export class Solids {
  constructor(stage, world, map) { this.st = stage; this.W = world; this.map = map; this.on = new Map(); }
  make(o) {
    const L = (this.map.looks || {})[o.kind], P = this.st.P; let n; if (o.kind === 'invisible') return new THREE.Group(); if (L) n = L(kit, o, P); else { const b = sculpt(), c = o.color || P.rock; if (o.type === 'box') b.box([o.hx * 2, o.hy * 2, o.hz * 2], [0, 0, 0], c, { bevel: Math.min(0.08, o.hy * 0.4) }); else if (o.type === 'log') b.cyl(o.r, o.r, o.hz * 2, [0, 0, 0], c, { axis: 'z', seg: 10 }); else b.ball(o.r, [0, 0, 0], c, { detail: 1 }); n = b.mesh(); } return n.isObject3D ? n : n.mesh();
  }
  update(s, t) {
    for (const o of this.W.terrain.solids) {
      const near = o.range[1] > s - 90 && o.range[0] < s + 330; let n = this.on.get(o); if (!near) { if (n) { n.visible = false; } continue; } if (!n) { n = this.make(o); n.userData.solid = o; this.st.scene.add(n); this.on.set(o, n); }
      const P = this.W.at(o); n.visible = !P.off; if (P.off) continue; if (n.userData.set && !o.move) { if (n.userData.anim) n.userData.anim(t, o, P, this.W); continue; } const h = this.W.terrain.toWorld(P.s, P.l, P.y, W3); n.position.set(W3.x, W3.y, W3.z); Q1.setFromAxisAngle(UP, -h); E3.set(P.roll, P.yaw, P.pitch, 'YZX'); Q0.setFromEuler(E3); n.quaternion.copy(Q1.multiply(Q0)); if (P.spin) n.rotateZ(P.spin); n.userData.set = true; if (n.userData.anim) n.userData.anim(t, o, P, this.W);
    }
  }
}

/* ---------- edelweiss, bidons, jalons, bornes ---------- */
const flower = () => { const b = sculpt(); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; b.box([0.34, 0.07, 0.15], [Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0], i % 2 ? '#fffdf4' : '#efe9ff', { rot: [0, 0, a], taper: [0.8, 0.5] }); } for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + 0.4; b.ball(0.065, [Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0.05], '#f5b82e', { detail: 0 }); b.ball(0.065, [Math.cos(a) * 0.075, Math.sin(a) * 0.075, -0.05], '#f5b82e', { detail: 0 }); } return b.geometry(); };
export function canModel() { // bidon : jerrican bombé à goutte claire
  const b = sculpt(), R = '#e23a2a', D = '#a81f24'; b.plate([[-0.42, -0.55], [0.42, -0.55], [0.5, -0.45], [0.5, 0.3], [0.28, 0.55], [-0.42, 0.55], [-0.5, 0.45], [-0.5, -0.45]], 0.5, [0, 0, 0], R, { bevel: 0.05 }); b.tube([[-0.34, 0.52, 0], [-0.28, 0.74, 0], [0.06, 0.74, 0], [0.1, 0.53, 0]], 0.055, D); b.cyl(0.1, 0.1, 0.2, [0.36, 0.56, 0], '#ffe9b8', { rot: [0, 0, -0.7], seg: 8 });
  b.both((k) => { b.plate([[0, 0.3], [0.17, 0.02], [0.18, -0.12], [0.1, -0.25], [-0.1, -0.25], [-0.18, -0.12], [-0.17, 0.02]], 0.04, [0, 0.0, k * 0.27], '#fff3d6'); b.box([0.9, 0.05, 0.03], [0, -0.4, k * 0.26], D); }); return b;
}
export class Pickups {
  constructor(stage, world) {
    this.st = stage; this.W = world; const n = 90; this.fl = new THREE.InstancedMesh(flower(), mat('#fff', { vertex: true }), n); this.fl.frustumCulled = false; this.fl.count = 0; stage.scene.add(this.fl); this.cans = new Map(); this.pop = [];
  }
  update(s, t, me = 0) {
    const P = this.W.terrain.pickups, T = this.W.terrain; let k = 0, i = 0; while (i < P.length && P[i].s < s - 40) i++; for (; i < P.length && P[i].s < s + 210; i++) {
      const p = P[i], got = (this.W.taken[p.id] || 0) & (p.kind === 'bidon' ? 1 << me : 3); if (p.y === undefined) p.y = T.height(p.s, p.l) + p.dy;
      if (p.kind === 'edel') { if (got || k >= 90) continue; const h = T.toWorld(p.s, p.l, p.y + Math.sin(t * 2.4 + p.s) * 0.1, W3); Q1.setFromAxisAngle(UP, -h + t * 1.8 + p.s * 0.4); M.compose(V.set(W3.x, W3.y, W3.z), Q1, S1); this.fl.setMatrixAt(k++, M); }
      else { let c = this.cans.get(p.id); if (!c) { c = this.can(p); this.cans.set(p.id, c); } c.can.visible = !got; if (!got) { c.can.position.y = p.y + 0.35 + Math.sin(t * 2.1) * 0.14; c.can.rotation.y = t * 1.1; } }
    } this.fl.count = k; this.fl.instanceMatrix.needsUpdate = true;
  }
  can(p) { // jerrican + mât à fanion visible de loin
    const T = this.W.terrain, h = T.toWorld(p.s, p.l, p.y, W3), can = canModel().mesh(); can.scale.setScalar(1.25); can.position.set(W3.x, W3.y, W3.z); this.st.scene.add(can); const b = sculpt(); b.cyl(0.07, 0.05, 6.4, [0, 3.2, 0], '#fff3d6', { seg: 6 }); b.plate([[0, 0], [2.1, -0.42], [2.1, -1.05], [0, -1.5]], 0.06, [0.04, 6.3, 0], '#e23a2a'); b.both((k) => b.plate([[0, 0.34], [0.2, 0.02], [0.2, -0.14], [0.11, -0.28], [-0.11, -0.28], [-0.2, -0.14], [-0.2, 0.02]], 0.02, [0.85, 5.58, k * 0.045], '#fff3d6')); b.cyl(0.5, 0.36, 0.25, [0, 0.1, 0], '#a81f24', { seg: 8 });
    const e = T.halfW(p.s) + 0.55, m = b.mesh(); T.toWorld(p.s, -e, T.height(p.s, -e), W3); m.position.set(W3.x, W3.y, W3.z); m.rotation.y = -h; this.st.scene.add(m); return { can, m };
  }
}
export const SLOPES = [[8, '#5aa469'], [18, '#e8c33c'], [30, '#ea8a2f'], [45, '#d8382c'], [1e9, '#2a2033']]; // teinte par % de pente, partagée avec le HUD
export const slopeColor = (pct) => (SLOPES.find((x) => Math.abs(pct) < x[0]) || SLOPES[0])[1];
export class Road { // jalons + bornes hectométriques
  constructor(stage, terrain, map) {
    this.st = stage; this.T = terrain; this.map = map; const P = stage.P; const b = sculpt(); for (let i = 0; i < 4; i++) b.cyl(0.06, 0.06, 0.45, [0, 0.22 + i * 0.45, 0], i % 2 ? P.pole2 : P.pole, { seg: 6 }); this.n = 80; this.pol = new THREE.InstancedMesh(b.geometry(), mat('#fff', { vertex: true }), this.n); this.pol.frustumCulled = false; this.pol.castShadow = true; stage.scene.add(this.pol); this.last = -1e9; this.b = new Map();
  }
  /** s : la vue dessinée ; mini : le dernier joueur (ses bornes restent en place). */
  update(s, mini = s) {
    if (Math.abs(s - this.last) > 10 && this.map.poles !== false) { this.last = s; let k = 0; const T = this.T, a = Math.max(1, Math.floor((s - 40) / 12)); for (let i = a; k < this.n && i * 12 < s + 440; i++) for (const sd of [-1, 1]) { const x = i * 12, l = sd * (T.halfW(x) + 0.35), y = T.height(x, l), base = T.baseH(x); if (k >= this.n || Math.abs(y - base) > 3) continue; T.toWorld(x, l, y - 0.05, W3); Q1.setFromEuler(E3.set((hash(i, sd) - 0.5) * 0.16, 0, (hash(i, sd, 3) - 0.5) * 0.16, 'XYZ')); M.compose(V.set(W3.x, W3.y, W3.z), Q1, S1); this.pol.setMatrixAt(k++, M); } this.pol.count = k; this.pol.instanceMatrix.needsUpdate = true; }
    const a = Math.max(1, Math.ceil((s - 60) / 100)); for (let i = a; i * 100 < s + 260; i++) if (!this.b.has(i)) this.b.set(i, this.borne(i)); for (const [i, m] of this.b) if (i * 100 < mini - 160) { this.st.scene.remove(m); m.traverse((o) => { if (o.material?.map) { o.material.map.dispose(); o.material.dispose(); } }); this.b.delete(i); }
  }
  borne(i) {
    const T = this.T, s = i * 100, pct = Math.round((T.baseH(s + 100) - T.baseH(s)) || 0), alt = Math.round((this.map.alt || 0) + T.baseH(s)), l = -(T.halfW(s) + 1.0), h = T.toWorld(s, l, T.height(s, l), W3), c = slopeColor(pct), dark = Math.abs(pct) >= 30, G = new THREE.Group(), b = sculpt();
    b.box([0.95, 0.95, 0.4], [0, 0.42, 0], '#fbf5e6', { bevel: 0.03 }); b.cyl(0.475, 0.475, 0.4, [0, 0.9, 0], c, { axis: 'z', seg: 18 }); b.box([1.15, 0.22, 0.6], [0, 0.0, 0], '#8d8596'); G.add(b.mesh());
    const tx = canvasTex(192, 256, (g) => { g.clearRect(0, 0, 192, 256); g.textAlign = 'center'; g.fillStyle = dark ? '#fff' : '#241c30'; g.font = '700 50px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText((pct > 0 ? '+' : '') + pct + ' %', 96, 78); g.fillStyle = '#241c30'; g.font = '700 74px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText((s / 1000).toFixed(1).replace('.', ','), 96, 178); g.font = '600 38px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(alt + ' m', 96, 228); });
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.27), new THREE.MeshBasicMaterial({ map: tx, transparent: true })); f.position.set(0, 0.75, 0.212); G.add(f); G.position.set(W3.x, W3.y, W3.z); G.rotation.y = -h - 0.32; G.scale.setScalar(1.45); this.st.scene.add(G); return G;
  }
}

/* ---------- semis de décor instancié ---------- */
export class Scatter {
  constructor(stage, terrain) { this.st = stage; this.T = terrain; this.items = []; }
  /** Pose `geo` (Sculpt | BufferGeometry) : o {s0,s1,n,side(-1|1|0),d:[min,max] m au-delà du bord,scale:[a,b],sink,slopeMax,yaw,seed,cast,tilt,where(s,l,y,ny)=>bool} */
  put(geo, o) {
    const g = geo.geometry ? geo.geometry() : geo, T = this.T, { s0, s1, n, side = 0, d = [1, 30], scale = [0.8, 1.3], sink = 0.1, slopeMax = 0.75, seed = 1, cast = true, tilt = 0.06, where } = o, B = new Map(), smp = {};
    for (let i = 0; i < n; i++) {
      const s = lerp(s0, s1, hash(i, seed, 1)), sd = side || (hash(i, seed, 2) < 0.5 ? -1 : 1), u = hash(i, seed, 3), l = sd * (T.halfW(s) + lerp(d[0], d[1], u * u * 0.6 + u * 0.4)); T.sample(s, l, smp); if (1 - smp.ny > slopeMax || (where && !where(s, l, smp.h, smp.ny))) continue;
      const h = T.toWorld(s, l, smp.h, W3), k = lerp(scale[0], scale[1], hash(i, seed, 4)), y = o.yaw === undefined ? hash(i, seed, 5) * 6.283 : -h + o.yaw; Q0.setFromEuler(E3.set((hash(i, seed, 6) - 0.5) * tilt * 2, y, (hash(i, seed, 7) - 0.5) * tilt * 2, 'XYZ')); M.compose(new THREE.Vector3(W3.x, W3.y - sink * k, W3.z), Q0, new THREE.Vector3(k, k * lerp(0.88, 1.14, hash(i, seed, 8)), k)); const c = Math.floor(s / 60); (B.get(c) || B.set(c, []).get(c)).push(M.clone());
    }
    for (const [c, L] of B) { const m = new THREE.InstancedMesh(g, o.mat || mat('#fff', { vertex: true }), L.length); L.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = cast; m.receiveShadow = false; m.computeBoundingSphere(); m.userData.c = c * 60; this.st.scene.add(m); this.items.push(m); } return this;
  }
  /** Objet unique posé sur la piste/paysage. */
  one(obj, s, l, { dy = 0, yaw = 0, y = null, scale = 1 } = {}) { const n = obj.isObject3D ? obj : obj.mesh(), h = this.T.toWorld(s, l, y ?? this.T.height(s, l) + dy, W3); n.position.set(W3.x, W3.y, W3.z); n.rotation.y = -h + yaw; n.scale.setScalar(scale); n.userData.c = s; this.st.scene.add(n); this.items.push(n); return n; }
  update(s) { for (const m of this.items) { const c = m.userData.c; m.visible = c > s - 170 && c < s + (m.userData.see || 420); if (m.isInstancedMesh) m.castShadow = m.visible && c > s - 60 && c < s + 60; } }
}

/* ---------- particules ---------- */
const WH = new THREE.Color('#fff');
export class FX {
  constructor(stage, terrain) { this.st = stage; this.T = terrain; const N = this.N = stage.q > 1 ? 240 : 130; this.m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), glow('#fff'), N); this.m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); this.m.frustumCulled = false; stage.scene.add(this.m); this.p = Array.from({ length: N }, () => ({ t: 1, T: 1 })); this.i = 0; this.c = new THREE.Color(); }
  /** Bouffée en repère piste. o {n,color,size,up,spread,life,grav,vs} */
  puff(s, y, l, o = {}) { const { n = 4, color = '#fff', size = 0.5, up = 1.5, spread = 1.2, life = 0.8, grav = 0, vs = 0, grow = 1.6 } = o, h = this.T.toWorld(s, l, y, W3), c = Math.cos(h), z = Math.sin(h); for (let k = 0; k < n; k++) { const p = this.p[this.i = (this.i + 1) % this.N], a = Math.random() * 6.283, r = Math.random() * spread; p.x = W3.x + (Math.random() - 0.5) * size; p.y = W3.y + Math.random() * size * 0.5; p.z = W3.z + (Math.random() - 0.5) * size; p.vx = Math.cos(a) * r + vs * c; p.vz = Math.sin(a) * r + vs * z; p.vy = up * (0.5 + Math.random() * 0.8); p.g = grav; p.t = 0; p.T = life * (0.7 + Math.random() * 0.6); p.s = size * (0.6 + Math.random() * 0.8); p.k = grow; p.sq = grav ? 1 : 0.72; this.c.set(Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color); if (!grav) this.c.lerp(WH, Math.random() < 0.5 ? 0.12 : 0.34); this.m.setColorAt(this.i, this.c); } this.m.instanceColor.needsUpdate = true; }
  update(dt) { const m = this.m; for (let i = 0; i < this.N; i++) { const p = this.p[i]; let k = 0; if (p.t < p.T) { p.t += dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const u = p.t / p.T; k = u < 1 ? p.s * (p.g ? 1 - u * u : (0.4 + p.k * u) * (1 - u) * 1.6) : 0; } M.makeScale(k, k * (p.sq || 1), k); M.setPosition(p.x || 0, k ? p.y : -999, p.z || 0); m.setMatrixAt(i, M); } m.instanceMatrix.needsUpdate = true; }
}
/** Météo : nuage de points qui boucle autour de la caméra. o {n,color,size,fall,sway,wind:[x,z],square} */
export function weather(stage, o) {
  const { n = 500, color = '#fff', size = 0.16, fall = 1.6, sway = 0.6, wind = [-2, 0], box = [70, 34, 70] } = o, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = hash(i, 91); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const u = { t: stage.time, c: { value: new THREE.Vector3() }, k: { value: new THREE.Color(color) }, z: { value: size }, h: { value: 900 }, B: { value: new THREE.Vector3(...box) }, w: { value: new THREE.Vector3(wind[0], -fall, wind[1]) }, y: { value: sway } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: 'uniform float t,z,h,y;uniform vec3 c,B,w;varying float a;void main(){vec3 q=position*B+w*t;q.x+=sin(t*1.3+position.y*40.)*y;q.z+=cos(t*1.1+position.x*50.)*y;q=mod(q-c,B)-B*.5+c;vec4 v=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(z*h/max(-v.z,.5),14.);a=smoothstep(2.,6.,-v.z);}', fragmentShader: `uniform vec3 k;varying float a;void main(){vec2 q=gl_PointCoord-.5;if(${o.square ? 'abs(q.x)+abs(q.y)*1.8' : 'length(q)'}>.5)discard;gl_FragColor=vec4(k,a);\n#include <colorspace_fragment>\n}` })); m.frustumCulled = false; stage.scene.add(m); return { update(cam) { u.c.value.copy(cam.position); u.h.value = stage.h; }, m, u };
}
export class RopeView {
  constructor(stage, world) { this.W = world; this.N = 14; const g = this.g = new THREE.BufferGeometry(), R = 5; this.R = R; this.p = new Float32Array(this.N * R * 3); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); const ix = []; for (let i = 0; i < this.N - 1; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R; ix.push(a, b, a + R, b, b + R, a + R); } g.setIndex(ix); this.m = new THREE.Mesh(g, glow('#ff5a36')); this.m.frustumCulled = false; this.m.visible = false; stage.scene.add(this.m); }
  update(A, B) { const r = this.W.rope; this.m.visible = r.on; if (!r.on) return; const f = A.s >= B.s, a = V.fromArray((f ? A.v.hitch.rear : A.v.hitch.front)).applyQuaternion(A.root.quaternion).add(A.pos).clone(), b = V.fromArray((f ? B.v.hitch.front : B.v.hitch.rear)).applyQuaternion(B.root.quaternion).add(B.pos).clone(), d = a.distanceTo(b), sag = Math.max(0, Math.sqrt(Math.max(0, r.len * r.len - d * d)) * 0.45); for (let i = 0; i < this.N; i++) { const u = i / (this.N - 1), x = lerp(a.x, b.x, u), y = lerp(a.y, b.y, u) - sag * 4 * u * (1 - u) * 0.5, z = lerp(a.z, b.z, u); for (let j = 0; j < this.R; j++) { const w = j / this.R * 6.283, k = (i * this.R + j) * 3; this.p[k] = x + Math.cos(w) * 0.045; this.p[k + 1] = y + Math.sin(w) * 0.055; this.p[k + 2] = z + Math.cos(w) * 0.045; } } this.g.attributes.position.needsUpdate = true; }
}
