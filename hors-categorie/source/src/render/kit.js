// Boîte à outils de modelage : formes simples, couleurs plates, tout fusionné en un seul maillage « affiche ».
import * as THREE from 'three';
export { THREE };

// Rampe d'ombrage à 3 tons nets (ombre / demi-teinte / lumière)
export const RAMP = (() => { const d = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 14, 150, 150, 165, 255, 255, 255, 255]); const t = new THREE.DataTexture(d, 16, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const cache = new Map();
/** Matériau affiche partagé. o: {flat, vertex, side, opacity} */
export function mat(color = '#fff', o = {}) {
  const k = JSON.stringify([color, o]); if (cache.has(k)) return cache.get(k);
  const m = new THREE.MeshToonMaterial({ color, gradientMap: RAMP, vertexColors: !!o.vertex, side: o.side ?? THREE.FrontSide, transparent: o.opacity !== undefined, opacity: o.opacity ?? 1 }); m.flatShading = !!o.flat; cache.set(k, m); return m;
}
export function glow(color = '#fff', o = {}) { const k = 'g' + JSON.stringify([color, o]); if (!cache.has(k)) cache.set(k, new THREE.MeshBasicMaterial({ color, vertexColors: !!o.vertex, transparent: o.opacity !== undefined, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide, fog: o.fog ?? true })); return cache.get(k); }

const V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color(), ONE = new THREE.Vector3(1, 1, 1);
/** Accumulateur de formes. Toutes les méthodes renvoient `this`. Repère : x avant, y haut, z droite (mètres). */
export class Sculpt {
  constructor() { this.parts = []; this.stack = [new THREE.Matrix4()]; }
  /** Applique fn dans un repère déplacé/tourné. rot en radians [x,y,z] */
  at(pos, rot, fn) { const m = new THREE.Matrix4().compose(V.set(...pos), Q.setFromEuler(E.set(...(rot || [0, 0, 0]))), ONE); this.stack.push(this.stack.at(-1).clone().multiply(m)); fn(this); this.stack.pop(); return this; }
  /** fn(côté) deux fois : côté=+1 (droite) puis −1 (gauche). */
  both(fn) { fn(1); fn(-1); return this; }
  /** Ajoute une géométrie three quelconque. o: {rot, scale, smooth, unlit} */
  geo(g, pos = [0, 0, 0], color = '#fff', o = {}) {
    let h = g; if (!o.smooth) { h = g.index ? g.toNonIndexed() : g; h.computeVertexNormals(); } else if (g.index) h = g.toNonIndexed();
    M.compose(V.set(...pos), Q.setFromEuler(E.set(...(o.rot || [0, 0, 0]))), new THREE.Vector3(...(o.scale || [1, 1, 1]))); M.premultiply(this.stack.at(-1)); h = h.clone().applyMatrix4(M);
    if (M.determinant() < 0) { const a = h.attributes; for (const k of ['position', 'normal']) { const r = a[k].array; for (let i = 0; i < r.length; i += 9) for (let j = 0; j < 3; j++) { const t = r[i + 3 + j]; r[i + 3 + j] = r[i + 6 + j]; r[i + 6 + j] = t; } } }
    const n = h.attributes.position.count, c = new Float32Array(n * 3); C.set(color); for (let i = 0; i < n; i++) { c[i * 3] = C.r; c[i * 3 + 1] = C.g; c[i * 3 + 2] = C.b; }
    this.parts.push({ p: h.attributes.position.array, n: h.attributes.normal.array, c, unlit: !!o.unlit }); return this;
  }
  /** Boîte [L,H,P]. taper [tx,tz] : rétrécit le dessus ; shear : avance le dessus en x ; bevel : chanfrein des arêtes longues. */
  box(size, pos, color, o = {}) {
    const [w, h, d] = size; let g; if (o.bevel) { const b = Math.min(o.bevel, w / 2.01, h / 2.01), s = new THREE.Shape(); s.moveTo(-w / 2 + b, -h / 2); s.lineTo(w / 2 - b, -h / 2); s.lineTo(w / 2, -h / 2 + b); s.lineTo(w / 2, h / 2 - b); s.lineTo(w / 2 - b, h / 2); s.lineTo(-w / 2 + b, h / 2); s.lineTo(-w / 2, h / 2 - b); s.lineTo(-w / 2, -h / 2 + b); const e = Math.min(b, d / 2.01); g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e * 0.8, bevelOffset: -e * 0.8, bevelSegments: 1 }); g.translate(0, 0, -d / 2 + e); } else g = new THREE.BoxGeometry(w, h, d);
    if (o.taper || o.shear) { const a = g.attributes.position, [tx, tz] = o.taper || [1, 1]; for (let i = 0; i < a.count; i++) { const u = a.getY(i) / h + 0.5; a.setX(i, a.getX(i) * (1 + (tx - 1) * u) + (o.shear || 0) * u); a.setZ(i, a.getZ(i) * (1 + (tz - 1) * u)); } }
    return this.geo(g, pos, color, o);
  }
  /** Profil latéral [[x,y],…] extrudé sur `depth` selon z (centré) : la forme reine pour une carrosserie. */
  plate(pts, depth, pos, color, o = {}) { const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))), b = o.bevel || 0; const g = new THREE.ExtrudeGeometry(s, { depth: depth - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: o.round ? 3 : 1, curveSegments: 6 }); g.translate(0, 0, -depth / 2 + b); return this.geo(g, pos, color, o); }
  /** Cylindre/tronc de cône. axis 'x'|'y'|'z' = axe de révolution. */
  cyl(r0, r1, h, pos, color, o = {}) { const g = new THREE.CylinderGeometry(r1, r0, h, o.seg || 12, 1, !!o.open); if (o.axis === 'x') g.rotateZ(-Math.PI / 2); if (o.axis === 'z') g.rotateX(Math.PI / 2); return this.geo(g, pos, color, o); }
  cone(r, h, pos, color, o = {}) { return this.cyl(r, 0, h, pos, color, o); }
  /** Boule facettée (detail 0-3) ; scale pour l'étirer. */
  ball(r, pos, color, o = {}) { return this.geo(o.smooth ? new THREE.SphereGeometry(r, o.seg || 14, o.seg || 10) : new THREE.IcosahedronGeometry(r, o.detail ?? 1), pos, color, o); }
  /** Volume de révolution : pts [[rayon, y],…] */
  lathe(pts, pos, color, o = {}) { const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), o.seg || 14); if (o.axis === 'x') g.rotateZ(-Math.PI / 2); if (o.axis === 'z') g.rotateX(Math.PI / 2); return this.geo(g, pos, color, o); }
  torus(r, t, pos, color, o = {}) { const g = new THREE.TorusGeometry(r, t, o.tseg || 6, o.seg || 16, o.arc || Math.PI * 2); if (o.axis === 'x') g.rotateY(Math.PI / 2); if (o.axis === 'y') g.rotateX(Math.PI / 2); return this.geo(g, pos, color, o); }
  /** Tube le long de points 3D (arceaux, ressorts, câbles). */
  tube(pts, r, color, o = {}) { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), !!o.closed, 'catmullrom', o.tension ?? 0.1); return this.geo(new THREE.TubeGeometry(c, o.steps || pts.length * 3, r, o.seg || 6, !!o.closed), [0, 0, 0], color, o); }
  _merge(unlit) {
    const P = this.parts.filter((p) => p.unlit === unlit); if (!P.length) return null; const n = P.reduce((a, p) => a + p.p.length, 0), g = new THREE.BufferGeometry();
    for (const [k, key] of [['position', 'p'], ['normal', 'n'], ['color', 'c']]) { const a = new Float32Array(n); let o = 0; for (const p of P) { a.set(p[key], o); o += p.p.length; } g.setAttribute(k, new THREE.BufferAttribute(a, 3)); } g.computeBoundingSphere(); return g;
  }
  /** Géométrie fusionnée (couleurs aux sommets) pour InstancedMesh, matériau : kit.mat('#fff',{vertex:true}) */
  geometry() { return this._merge(false) || this._merge(true); }
  /** Objet prêt à poser : un appel de dessin (+ un second s'il y a des parties `unlit`, lumineuses). */
  mesh({ cast = true, receive = true } = {}) { const a = this._merge(false), b = this._merge(true), G = new THREE.Group(); if (a) { const m = new THREE.Mesh(a, mat('#fff', { vertex: true })); m.castShadow = cast; m.receiveShadow = receive; G.add(m); } if (b) G.add(new THREE.Mesh(b, glow('#fff', { vertex: true }))); if (G.children.length > 1) return G; const m = G.children[0]; if (m) G.remove(m); return m || G; }
}
export const sculpt = () => new Sculpt();
/** Roue générique, axe z, centrée à l'origine. o: {r,w,tire,rim,hub,spokes,lugs,tread} */
export function wheel({ r = 0.45, w = 0.28, tire = '#23202b', rim = '#e8dcc0', hub = '#d8452e', spokes = 5, lugs = 14, rimR = 0.58, seg = 18 } = {}) {
  const b = sculpt(); b.lathe([[r * rimR, -w / 2], [r * 0.93, -w / 2], [r, -w * 0.28], [r, w * 0.28], [r * 0.93, w / 2], [r * rimR, w / 2]], [0, 0, 0], tire, { axis: 'z', seg });
  for (let i = 0; i < lugs; i++) { const a = i / lugs * Math.PI * 2; b.box([r * 0.13, r * 0.09, w * 0.94], [Math.cos(a) * r, Math.sin(a) * r, 0], tire, { rot: [0, 0, a + Math.PI / 2] }); }
  b.cyl(r * rimR, r * rimR, w * 0.5, [0, 0, 0], '#3a3444', { axis: 'z', seg }); b.both((k) => { b.torus(r * rimR * 0.95, r * 0.05, [0, 0, k * w * 0.42], rim, { seg, tseg: 4 }); for (let i = 0; i < spokes; i++) { const a = i / spokes * Math.PI * 2; b.box([r * rimR, r * 0.15, w * 0.08], [Math.cos(a) * r * rimR * 0.5, Math.sin(a) * r * rimR * 0.5, k * w * 0.36], rim, { rot: [0, 0, a] }); } b.cyl(r * 0.16, r * 0.13, w * 0.16, [0, 0, k * w * 0.42], hub, { axis: 'z', seg: 8 }); }); return b;
}
/** Texture dessinée au canvas : draw(ctx, w, h). */
export function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
/** Matériau fluide en aplats animés (eau, lave, mer de nuages), motif en coordonnées monde. o {c1,c2,c3,scale,speed:[x,z],amt,amt3,fog} */
export function fluid(stage, o = {}) {
  const { c1 = '#1f7f98', c2 = '#2f9db0', c3 = '#e9fbf4', scale = 0.12, speed = [0.25, 0.12], amt = 0.5, amt3 = 0.12, opacity } = o, m = new THREE.MeshBasicMaterial({ color: '#fff', transparent: opacity !== undefined, opacity: opacity ?? 1, side: o.side ?? THREE.FrontSide });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uT: stage.time, k1: { value: new THREE.Color(c1) }, k2: { value: new THREE.Color(c2) }, k3: { value: new THREE.Color(c3) }, uS: { value: scale }, uV: { value: new THREE.Vector2(...speed) }, uA: { value: new THREE.Vector2(amt, amt3) } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;uniform float uT,uS;uniform vec2 uV,uA;uniform vec3 k1,k2,k3;float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vv(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}`)
      .replace('#include <color_fragment>', `{vec2 q=vW.xz*uS+uV*uT;float a=vv(q+vv(q*1.7-uV*uT*1.6)*1.4),b=vv(q*2.6-uV*uT*2.1);float n=a*.68+b*.32;vec3 c=mix(k1,k2,step(1.-uA.x,n));c=mix(c,k3,step(1.-uA.y,abs(n*2.-1.)*-1.+1.)*step(.42,b));diffuseColor.rgb=c;}`); }; return m;
}
export const kit = { THREE, mat, glow, sculpt, wheel, canvasTex, fluid, RAMP };
