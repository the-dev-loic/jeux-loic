// Scène « affiche » : aplats, 3 tons d'ombre, ciel en bandes, brume aérienne, grain d'impression.
import * as THREE from 'three';
import { RAMP } from './kit.js';
import { DS, NC, COLS } from '../core/terrain.js';
import { clamp, lerp, smooth, ridged, fbm, noise2 } from '../core/math.js';

const NOISE = /* glsl */`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vno(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
`;
// Brume en paliers doux + grain, pour tous les matériaux de three
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogF = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ); fogF = mix( fogF, floor( fogF * 7.0 + 0.5 ) / 7.0, 0.55 );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogF );
#endif`;
THREE.ShaderChunk.dithering_fragment = `gl_FragColor.rgb += ( fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5 ) * 0.035;`;

const col = (c) => new THREE.Color(c);
export const PAL = { // palette par défaut ; chaque map fournit la sienne
  sky: ['#1f4f8f', '#5fa8c9', '#f6d9a8'], cloud: '#fff1d6', cloudAmt: 0.45, sun: '#fff6df', halo: '#ffd38a', sunAz: 40, sunEl: 32, sunSize: 0.055,
  fog: '#e9cfae', fogD: 0.00095, shade: '#7a6fc0', light: '#ffffff',
  ground: '#7f9b4a', ground2: '#97ad57', rock: '#8c7f8f', rock2: '#a698a3', rockAt: 0.34,
  track: '#c79a62', track2: '#b4854f', edge: '#e9cf9f', ruts: 1, a: '#8fd3e8', b: '#e07a3f', c: '#5b4b7a',
  far: '#6f86a8', far2: '#93a5bd', cap: '#f7efe2', capAt: 300, pole: '#e2482d', pole2: '#fff4dc', dust: '#d9b98a',
};
export class Stage {
  constructor(canvas, { quality = 2 } = {}) {
    this.q = quality; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: quality > 0, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = quality > 0; r.shadowMap.type = THREE.PCFShadowMap; r.setScissorTest(false);
    this.scale = 1; this.scene = new THREE.Scene(); this.frame = []; this.time = { value: 0 };
    this.amb = new THREE.HemisphereLight('#fff', '#fff', Math.PI); this.sun = new THREE.DirectionalLight('#fff', Math.PI); this.sun.castShadow = quality > 0; const sh = this.sun.shadow; sh.mapSize.set(quality > 1 ? 2048 : 1024, quality > 1 ? 2048 : 1024); sh.bias = -0.0006; sh.normalBias = 0.06; const cam = sh.camera; cam.left = cam.bottom = -30; cam.right = cam.top = 30; cam.near = 1; cam.far = 190;
    this.scene.add(this.amb, this.sun, this.sun.target);
  }
  shadows(b) { this.r.shadowMap.enabled = b; this.sun.castShadow = b; this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  resize(w, h, dpr = 1) { this.w = w; this.h = h; this.r.setPixelRatio(Math.min(dpr, this.q > 1 ? 2 : 1.5) * this.scale); this.r.setSize(w, h, false); }
  setPalette(p) {
    const P = this.P = { ...PAL, ...p }; const az = P.sunAz * Math.PI / 180, el = P.sunEl * Math.PI / 180; this.sunDir = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    const s = col(P.shade), L = col(P.light); this.amb.color.copy(s).multiplyScalar(1.06); this.amb.groundColor.copy(s).multiplyScalar(0.86); this.sun.color.setRGB(Math.max(0, L.r - s.r), Math.max(0, L.g - s.g), Math.max(0, L.b - s.b));
    this.scene.fog = new THREE.FogExp2(P.fog, P.fogD); this.r.setClearColor(P.fog); if (this.sky) { this.scene.remove(this.sky); this.sky.geometry.dispose(); this.sky.material.dispose(); } this.sky = this._sky(P); this.scene.add(this.sky); return P;
  }
  _sky(P) {
    const u = { t: this.time, s: { value: this.sunDir }, c0: { value: col(P.sky[0]) }, c1: { value: col(P.sky[1]) }, c2: { value: col(P.sky[2]) }, cl: { value: col(P.cloud) }, su: { value: col(P.sun) }, ha: { value: col(P.halo) }, am: { value: P.cloudAmt }, sz: { value: P.sunSize }, st: { value: P.stars || 0 }, au: { value: col(P.aurora || '#000') }, aa: { value: P.aurora ? 1 : 0 } };
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: u, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `precision highp float;varying vec3 d;uniform vec3 s,c0,c1,c2,cl,su,ha,au;uniform float t,am,sz,st,aa;${NOISE}
      void main(){vec3 v=normalize(d);float e=v.y,az=atan(v.z,v.x);float w=vno(vec2(az*2.5,3.))*.03;float g=clamp((e+w)*1.9,0.,1.);g=mix(g,floor(g*9.+.5)/9.,.75);
      vec3 c=g<.34?mix(c2,c1,g/.34):mix(c1,c0,(g-.34)/.66);float a=acos(clamp(dot(v,normalize(s)),-1.,1.));
      c=mix(c,ha,.16*step(a,sz*5.2)+.2*step(a,sz*3.2)+.3*step(a,sz*1.9));
      if(st>0.){vec2 q=vec2(az*38.,e*46.);vec2 i=floor(q);float r=h21(i);vec2 o=fract(q)-.5-(vec2(h21(i+7.),h21(i+3.))-.5)*.7;c=mix(c,su,step(1.-st*.22,r)*step(length(o),.05+.07*h21(i+1.))*smoothstep(.02,.3,e));}
      if(aa>0.){float b=vno(vec2(az*3.+t*.03,1.5))*.35+.16;float k=smoothstep(.0,.03,e-b)*smoothstep(.34,.05,e-b);k*=.45+.55*step(.45,vno(vec2(az*26.,t*.15)));c=mix(c,au,floor(k*4.+.5)/4.*.75);}
      c=mix(c,su,step(a,sz));
      float n=vno(vec2(az*3.2+t*.004,e*17.))*.62+vno(vec2(az*9.-t*.006,e*40.))*.38;float m=smoothstep(.02,.1,e)*smoothstep(.62,.3,e);float k=step(1.-am*.72,n*m+ (1.-m)*0.);float k2=step(1.-am*.6,n*m);
      c=mix(c,mix(c,cl,.62),k);c=mix(c,cl,k2*.75);gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      #include <dithering_fragment>
      }` });
    const k = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); k.frustumCulled = false; k.renderOrder = -10; return k;
  }
  /** Lumière et ombres suivent le point regardé. */
  focus(p) { const s = this.sun, d = this.sunDir, g = 60 / this.sun.shadow.mapSize.x * 4, x = Math.round(p.x / g) * g, y = Math.round(p.y / g) * g, z = Math.round(p.z / g) * g; s.target.position.set(x, y, z); s.position.set(x + d.x * 95, y + d.y * 95, z + d.z * 95); }
  render(views, t) { // views: [{cam, x,y,w,h (fractions), cadre: projection déjà réglée, avant(): prépare la scène pour cette vue}]
    this.time.value = t; const r = this.r, n = views.length > 1; r.setScissorTest(n); r.shadowMap.autoUpdate = true;
    views.forEach((v, i) => { const X = v.x * this.w, Y = v.y * this.h, W = v.w * this.w, H = v.h * this.h; r.setViewport(X, Y, W, H); if (n) r.setScissor(X, Y, W, H); const a = W / H; if (!v.cadre && Math.abs(v.cam.aspect - a) > 1e-3) { v.cam.aspect = a; v.cam.updateProjectionMatrix(); } if (v.focus) this.focus(v.focus); if (v.avant) v.avant(); r.render(this.scene, v.cam); });
  }
  dispose() { this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
}

/* ---------------- maillage du terrain, par tronçons de 40 m ---------------- */
const CH = 80;                                   // lignes par tronçon
const IDX = {};
function index(step) { if (IDX[step]) return IDX[step]; const a = []; for (let i = 0; i < CH; i += step) for (let j = 0; j < NC - 1; j++) { const p = i * NC + j, q = p + 1, r = p + step * NC, s = r + 1; a.push(p, q, r, q, s, r); } return (IDX[step] = new THREE.BufferAttribute(new Uint16Array(a), 1)); }
export function groundMaterial(P, extra = {}) {
  const m = new THREE.MeshToonMaterial({ gradientMap: RAMP }); const C = (k) => ({ value: col(P[k]) });
  const U = { cG: C('ground'), cG2: C('ground2'), cR: C('rock'), cR2: C('rock2'), cT: C('track'), cT2: C('track2'), cE: C('edge'), cA: C('a'), cB: C('b'), cC: C('c'), uRk: { value: P.rockAt }, uRut: { value: P.ruts }, uT: extra.time || { value: 0 }, uSnow: { value: P.snowY ?? 1e6 }, cS: { value: col(P.snow || '#fff') } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aP;attribute vec3 aS;varying vec3 vP;varying vec3 vS;varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=aP;vS=aS;vWN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;varying vec3 vS;varying vec3 vWN;uniform vec3 cG,cG2,cR,cR2,cT,cT2,cE,cA,cB,cC,cS;uniform float uRk,uRut,uT,uSnow;${NOISE}`)
      .replace('#include <color_fragment>', `{ vec2 q=vS.xy;float d=vS.z,l=q.y; float n1=vno(q*vec2(.11,.16)),n2=vno(q*vec2(.55,.8)),n3=vno(q*vec2(1.9,2.4)); vec3 N=normalize(vWN);
        vec3 c=mix(cG,cG2,step(.56,n1*.55+n2*.45)); c=mix(c,cS,step(uSnow+(n1-.5)*26.,q.x*0.+vP.z*0.+vWPy)*step(.62-(n2-.5)*.3,N.y));
        float rk=step(uRk,1.-N.y+(n2-.5)*.13); c=mix(c,mix(cR,cR2,step(.6,vno(vec2(q.x*.22+l*.06,vWPy*.55)))),rk);
        float j=(n3-.5)*.34; float tr=step(d+j,0.); vec3 T=cT; float ru=step(abs(abs(l)-.95),.26+(n2-.5)*.22)*uRut; T=mix(T,cT2,max(ru,step(.72,n2*.6+n3*.4))); c=mix(c,T,tr);
        c=mix(c,cE,step(abs(d+.12+j*.5),.13)*step(1.-N.y,.5));
        c=mix(c,mix(cA,cA*1.13,step(.6,n2)),step(.5,vP.x+(n3-.5)*.3)); c=mix(c,mix(cB,cB*1.15,step(.6,n2)),step(.5,vP.y+(n3-.5)*.3)); c=mix(c,mix(cC,cC*1.15,step(.6,n2)),step(.5,vP.z+(n3-.5)*.3));
        ${extra.color || ''}
        diffuseColor.rgb=c; }`).replace(/vWPy/g, 'vWY').replace('varying vec3 vWN;uniform', 'varying vec3 vWN;varying float vWY;uniform');
    s.vertexShader = s.vertexShader.replace('varying vec3 vWN;', 'varying vec3 vWN;varying float vWY;').replace('vWN=normal;', 'vWN=normal;vWY=position.y+modelMatrix[3][1];');
  }; m.userData.U = U; return m;
}
export class Ground {
  constructor(stage, terrain, extra) { this.st = stage; this.T = terrain; this.mat = groundMaterial(stage.P, { time: stage.time, ...extra }); this.ch = new Map(); this.group = new THREE.Group(); stage.scene.add(this.group); }
  build(k) {
    const T = this.T, i0 = k * CH, nV = (CH + 1) * NC, pos = new Float32Array(nV * 3), nor = new Float32Array(nV * 3), aP = new Float32Array(nV * 3), aS = new Float32Array(nV * 3), o = {}, pt = (i, j, q) => { i = clamp(i, 0, T.baked - 1); j = clamp(j, 0, NC - 1); T.toWorld(i * DS, COLS[j], T.grid[i * NC + j], q); return q; };
    const org = {}; T.toWorld(i0 * DS, 0, T.baseH(i0 * DS), org); const a = {}, b = {}, c = {}, d = {};
    // positions d'une bande élargie d'une ligne pour des normales continues
    const R = CH + 3, W = new Float32Array(R * NC * 3); for (let i = 0; i < R; i++) for (let j = 0; j < NC; j++) { pt(i0 + i - 1, j, o); const p = (i * NC + j) * 3; W[p] = o.x - org.x; W[p + 1] = o.y - org.y; W[p + 2] = o.z - org.z; }
    for (let i = 0; i <= CH; i++) { const s = (i0 + i) * DS, hw = T.halfW(s); for (let j = 0; j < NC; j++) {
      const v = i * NC + j, p = v * 3, w = ((i + 1) * NC + j) * 3, u = w - NC * 3, x = w + NC * 3, l = j ? w - 3 : w, r = j < NC - 1 ? w + 3 : w; pos[p] = W[w]; pos[p + 1] = W[w + 1]; pos[p + 2] = W[w + 2];
      const ax = W[x] - W[u], ay = W[x + 1] - W[u + 1], az = W[x + 2] - W[u + 2], bx = W[r] - W[l], by = W[r + 1] - W[l + 1], bz = W[r + 2] - W[l + 2]; let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax; const m = 1 / (Math.hypot(nx, ny, nz) || 1); nor[p] = nx * m; nor[p + 1] = ny * m; nor[p + 2] = nz * m;
      const g = Math.min(i0 + i, T.baked - 1) * NC + j; aP[p] = T.paint[g * 4 + 1]; aP[p + 1] = T.paint[g * 4 + 2]; aP[p + 2] = T.paint[g * 4 + 3]; aS[p] = s; aS[p + 1] = COLS[j]; aS[p + 2] = Math.abs(COLS[j]) - hw;
    } }
    const G = new THREE.BufferGeometry(); for (const [n, A] of [['position', pos], ['normal', nor], ['aP', aP], ['aS', aS]]) G.setAttribute(n, new THREE.BufferAttribute(A, 3)); G.setIndex(index(1)); G.computeBoundingSphere();
    const M = new THREE.Mesh(G, this.mat); M.position.set(org.x, org.y, org.z); M.receiveShadow = true; M.castShadow = true; this.group.add(M); return { M, lod: 1 };
  }
  /** L : abscisses des joueurs suivis ; chacun a son terrain autour de lui, même loin de l'autre. */
  update(L, back = 90, ahead = 460) {
    const R = L.map((s) => [Math.max(0, Math.floor((s - back) / 40)), Math.floor((s + ahead) / 40)]);
    for (const [a, b] of R) for (let k = a, made = 0; k <= b; k++) { if ((k + 1) * CH + 2 > this.T.baked) break; let c = this.ch.get(k); if (!c) { if (made++ > (this.warm ? 1 : 99)) break; c = this.build(k); this.ch.set(k, c); } const D = Math.min(...L.map((s) => Math.max(0, k * 40 - s, s - k * 40 - 40))), N = D < 60 ? 1 : D < 170 ? 2 : 4; if (c.lod !== N) { c.lod = N; c.M.geometry.setIndex(index(N)); } c.M.castShadow = D < 40; }
    for (const [k, c] of this.ch) if (R.every(([a, b]) => k < a - 1 || k > b + 1)) { this.group.remove(c.M); c.M.geometry.dispose(); this.ch.delete(k); } this.warm = true;
  }
}
/* ---------------- lointain : relief 3D statique dans le monde, par pans de 400 m ---------------- */
export class Far {
  /** o: {fn(x,z,dz,ctx)→y | null, base, amp, freq, seed} ; dz = distance à la route */
  constructor(stage, terrain, o = {}) {
    this.st = stage; this.T = terrain; this.o = { base: -90, amp: 640, freq: 1 / 760, seed: 3, near: 130, ...o }; this.ch = new Map(); this.g = new THREE.Group(); stage.scene.add(this.g); const P = stage.P;
    this.mat = new THREE.MeshToonMaterial({ gradientMap: RAMP }); this.mat.flatShading = true; const U = { a: { value: col(P.far) }, b: { value: col(P.far2) }, c: { value: col(P.cap) }, h: { value: P.capAt } };
    this.mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, { fa: U.a, fb: U.b, fc: U.c, fh: U.h }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;uniform vec3 fa,fb,fc;uniform float fh;${NOISE}`).replace('#include <color_fragment>', `{float n=vno(vW.xz*.011)*.6+vno(vW.xz*.031)*.4;vec3 c=mix(fa,fb,step(fh*.45,vW.y+(n-.5)*260.));c=mix(c,fc,step(fh,vW.y+(n-.5)*320.));diffuseColor.rgb=c;}`); };
  }
  roadAt(x) { // z et altitude de la route à l'abscisse monde x (la route avance toujours vers +x)
    const T = this.T; let a = 0, b = T.n - 1; if (x <= 0) return [x * 0, 0]; if (x >= T.CX[b]) return [T.CZ[b], T.H[b]]; while (b - a > 1) { const m = (a + b) >> 1; if (T.CX[m] <= x) a = m; else b = m; } return [T.CZ[a], T.H[a]];
  }
  height(x, z) { const o = this.o, [rz, ry] = this.roadAt(x), dz = Math.abs(z - rz); if (o.fn) { const y = o.fn(x, z, z - rz, { ry, ridged, fbm, noise2, smooth, lerp, clamp }); if (y !== null && y !== undefined) return y; } const m = smooth(o.near, o.near + 520, dz), r = ridged(x * o.freq, z * o.freq, 4, o.seed); return o.base + m * o.amp * r * r * 1.5 - (1 - m) * 40; }
  /** x0, x1 : du dernier au premier joueur. */
  update(x0, x1 = x0, back = 900, ahead = 2400) {
    const a = Math.floor((x0 - back) / 400), b = Math.floor((x1 + ahead) / 400); let made = 0;
    for (let k = a; k <= b; k++) if (!this.ch.has(k)) { if (made++ > (this.warm ? 0 : 99)) break; this.ch.set(k, this.build(k)); }
    for (const [k, m] of this.ch) if (k < a - 1 || k > b + 1) { this.g.remove(m); m.geometry.dispose(); this.ch.delete(k); } this.warm = true;
  }
  build(k) {
    const N = 10, Z = []; for (let i = -34; i <= 34; i++) Z.push(Math.sign(i) * (Math.abs(i) * 42 + i * i * 0.9)); const pos = [], idx = []; const zc = this.roadAt((k + 0.5) * 400)[0], zq = Math.round(zc / 200) * 200;
    const v = (i, j) => { const x = (k + i / N) * 400, z = Z[j] + zq; return [x, this.height(x, z), z]; }; for (let i = 0; i <= N; i++) for (let j = 0; j < Z.length; j++) pos.push(...v(i, j));
    for (let i = 0; i < N; i++) for (let j = 0; j < Z.length - 1; j++) { const p = i * Z.length + j, r = p + Z.length; (i + j) & 1 ? idx.push(p, p + 1, r, p + 1, r + 1, r) : idx.push(p, p + 1, r + 1, p, r + 1, r); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, this.mat); this.g.add(m); return m;
  }
}
/* ---------------- caméra ---------------- */
export const VIEWS = { profil: { yaw: 76, h: 2.2, d: 17, up: 1.9 }, trois: { yaw: 52, h: 3.1, d: 14.5, up: 2.3 }, chasse: { yaw: 14, h: 4.4, d: 11.5, up: 1.5 } };
export class Chase {
  oublie() { this.f = this.p = null; return this; }
  constructor() { this.cam = new THREE.PerspectiveCamera(46, 1.7, 0.5, 4200); this.mode = 'trois'; this.f = null; this.shake = 0; }
  /** Point de vue fixe (menus) : regarde la piste en vue.s depuis yaw°/h/d, avec un léger balancement. */
  fixed(T, vue, t, portrait) {
    const { s, l = 0, yaw = 60, h = 6, d = 26, up = 3, sway = 1, look = 6 } = vue, a = (yaw + Math.sin(t * 0.16) * 5 * sway) * Math.PI / 180, D = d * (portrait ? 1.25 : 1), cs = s - Math.cos(a) * D, cl = l + Math.sin(a) * D; let cy = T.baseH(s) + h + Math.sin(t * 0.23) * 0.5 * sway; const g = Math.max(T.height(cs, cl), T.height(cs + 1.5, cl * 0.85)) + 1.6; if (cy < g) cy = g;
    const P = {}, Q = {}; T.toWorld(cs, cl, cy, P); T.toWorld(s + look, l, T.baseH(s + look) + up, Q); const c = this.cam; c.position.set(P.x, P.y, P.z); this.p = c.position.clone(); this.f = null; const f = portrait ? 58 : 46; if (c.fov !== f) { c.fov = f; c.updateProjectionMatrix(); } c.lookAt(Q.x, Q.y, Q.z); return c;
  }
  /** targets: [{s,y,l,v}] ; T terrain */
  update(T, targets, dt, { portrait = false, zoom = 1 } = {}) {
    const n = targets.length; let s = 0, y = 0, l = 0, v = 0, a = 1e9, b = -1e9; for (const q of targets) { s += q.s / n; y += q.y / n; l += q.l / n; v += q.v / n; a = Math.min(a, q.s); b = Math.max(b, q.s); }
    const V = VIEWS[this.mode], spread = b - a, k = portrait && this.mode !== 'chasse' ? 0.62 : 1; let yaw = V.yaw * k * Math.PI / 180, D = (V.d + spread * (portrait ? 1 : 0.75) + clamp(v, 0, 26) * 0.16) * zoom * (portrait ? 1.24 : 1), look = 3.5 + clamp(v, 0, 25) * 0.17; if (portrait) look += 1.5; look -= Math.min(spread, 14) * 0.4;   // à deux, on cadre le milieu du groupe
    if (this.f && Math.abs(s - this.f.s) > 40) this.oublie(); if (!this.f) this.f = { s, y, l, D, yaw }; const f = this.f; f.s += (s - f.s) * Math.min(1, dt * 14); f.y += (y - f.y) * Math.min(1, dt * 6.5); f.l += (l - f.l) * Math.min(1, dt * 5); f.D += (D - f.D) * Math.min(1, dt * 3); f.yaw += (yaw - f.yaw) * Math.min(1, dt * 3);
    const cs = f.s - Math.cos(f.yaw) * f.D, cl = f.l * 0.55 + Math.sin(f.yaw) * f.D, sl = T.slope(f.s + 6, 9); let cy = f.y + V.h * (0.65 + 0.35 * f.D / V.d) - Math.min(0, sl) * 5; const gh = Math.max(T.height(cs, cl), T.height(cs + 1.5, cl * 0.8)) + 1.6; if (cy < gh) cy = gh;
    const P = {}, Q = {}; T.toWorld(cs, cl, cy, P); T.toWorld(f.s + look, f.l * 0.7, f.y + (portrait ? V.up * 0.6 : V.up) + sl * look * 0.5, Q); const c = this.cam; if (!this.p) this.p = new THREE.Vector3(P.x, P.y, P.z); this.p.lerp(new THREE.Vector3(P.x, P.y, P.z), Math.min(1, dt * 12)); c.position.copy(this.p);
    if (this.shake > 0.01) { const t = performance.now() * 0.05; c.position.x += Math.sin(t * 1.3) * this.shake * 0.12; c.position.y += Math.sin(t * 1.7) * this.shake * 0.16; this.shake *= Math.exp(-dt * 6); } const fov = portrait ? 58 : 46; if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); } c.lookAt(Q.x, Q.y, Q.z); return c;
  }
}
