// Vue Voiture — Tesla Model Y (2025) noire en 3D temps réel (WebGL / three.js), mise en scène calquée sur l'appli Tesla :
// studio sombre, sol brillant, borne sur poteau blanc à tête noire, câble vert pendant la charge.
// Modèle 100 % procédural construit sur les cotes réelles : L 4,79 m · l 1,92 m · H 1,62 m · empattement 2,89 m ·
// voies 1,64 m · pneus 255/45 R19. Aucun fichier 3D externe, aucun logo.
import * as THREE from './lib/three.module.min.js';

const PI = Math.PI;

/* ---------------- outils ---------------- */
function pchip(pts) {                       // interpolation monotone (pas de dépassement entre les points)
  const n = pts.length, X = pts.map(p => p[0]), Y = pts.map(p => p[1]), h = [], d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) { h[i] = X[i + 1] - X[i]; d[i] = (Y[i + 1] - Y[i]) / h[i]; }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
  }
  return x => {
    if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1];
    let i = 0, j = n - 1; while (j - i > 1) { const k = (i + j) >> 1; if (X[k] > x) j = k; else i = k; }
    const t = (x - X[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * Y[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// super-ellipse paramétrée par l'angle polaire (points bien répartis même pour des formes très carrées)
function se(p, n) { const c = Math.abs(Math.cos(p)), s = Math.abs(Math.sin(p)); const r = Math.pow(Math.pow(c, n) + Math.pow(s, n), 1 / n) || 1; return [c / r, s / r]; }

/* ---------------- cotes (m) : x vers l'arrière (avant en −x), y en haut, z vers la gauche du véhicule ---------------- */
const X0 = -2.395, X1 = 2.395, LEN = X1 - X0;
const XF = -1.50, XR = 1.39, RW = 0.356, RA = 0.40, TF = 0.818, TR = 0.821;

// profil de caisse (sous le vitrage) : bas, épaule (largeur maxi), dessus (capot / ceinture / hayon)
const yB = pchip([[-2.395, .44], [-2.392, .36], [-2.386, .30], [-2.375, .255], [-2.355, .225], [-2.32, .212], [-2.25, .207], [-2.10, .205], [-1.90, .20], [-1.0, .19], [0.5, .19], [1.6, .20], [1.90, .215], [2.05, .24], [2.18, .28], [2.27, .32], [2.33, .36], [2.37, .43], [2.39, .55], [2.395, .66]]);
const yT = pchip([[-2.395, .44], [-2.392, .52], [-2.386, .59], [-2.375, .655], [-2.355, .74], [-2.33, .785], [-2.30, .812], [-2.26, .83], [-2.20, .846], [-2.10, .866], [-1.95, .893], [-1.75, .932], [-1.55, .972], [-1.40, 1.006], [-1.30, 1.03], [-1.18, 1.055], [-1.05, 1.072], [-0.90, 1.083], [-0.5, 1.095], [0.5, 1.115], [1.2, 1.15], [1.6, 1.185], [1.9, 1.225], [2.05, 1.255], [2.15, 1.277], [2.21, 1.287], [2.25, 1.275], [2.29, 1.235], [2.33, 1.15], [2.36, 1.03], [2.38, .89], [2.39, .78], [2.395, .66]]);
const yS = pchip([[-2.395, .44], [-2.385, .50], [-2.36, .56], [-2.30, .62], [-2.15, .69], [-1.95, .77], [-1.70, .84], [-1.50, .86], [-1.20, .86], [-0.6, .85], [0.3, .85], [1.0, .87], [1.4, .90], [1.9, .92], [2.15, .90], [2.30, .83], [2.37, .74], [2.39, .69], [2.395, .66]]);
const Wd = pchip([[-2.395, 0], [-2.393, .30], [-2.388, .46], [-2.378, .60], [-2.36, .71], [-2.33, .79], [-2.29, .85], [-2.23, .895], [-2.15, .925], [-2.05, .942], [-1.90, .953], [-1.50, .960], [-1.20, .955], [-0.80, .944], [-0.30, .940], [0.20, .942], [0.70, .952], [1.10, .964], [1.40, .970], [1.70, .966], [1.95, .952], [2.12, .925], [2.24, .88], [2.31, .81], [2.35, .72], [2.375, .60], [2.388, .45], [2.394, .25], [2.395, 0]]);
const Wtop = pchip([[-2.395, 0], [-2.385, .40], [-2.36, .60], [-2.31, .72], [-2.22, .79], [-2.05, .825], [-1.6, .845], [-1.25, .855], [-1.0, .865], [-0.5, .875], [0.8, .875], [1.3, .855], [1.7, .81], [1.95, .765], [2.10, .72], [2.22, .66], [2.31, .58], [2.36, .46], [2.395, 0]]);
const nU = pchip([[-2.395, 4], [-2.3, 4.5], [-2.1, 5], [-1.6, 5], [-1.25, 6], [-1.0, 10], [1.6, 10], [1.9, 8], [2.12, 6], [2.25, 4], [2.395, 3]]);
const nL = pchip([[-2.395, 4.5], [-2.2, 4.5], [-1.9, 4.5], [0, 5], [1.9, 4.5], [2.2, 3.5], [2.395, 3]]);
const fB = pchip([[-2.395, .85], [-2.2, .88], [-1.9, .93], [0, .94], [1.9, .93], [2.2, .88], [2.395, .85]]);
// pavillon vitré (pare-brise, toit, lunette) posé sur la ceinture de caisse
const G0 = -1.30, G1 = 2.20;
const gR = pchip([[-1.30, 1.03], [-1.18, 1.095], [-1.0, 1.19], [-0.75, 1.325], [-0.5, 1.46], [-0.32, 1.545], [-0.15, 1.596], [0.05, 1.620], [0.25, 1.624], [0.55, 1.616], [0.85, 1.596], [1.10, 1.566], [1.30, 1.536], [1.50, 1.498], [1.70, 1.450], [1.90, 1.395], [2.05, 1.345], [2.20, 1.29]]);
const gW0 = pchip([[-1.30, .78], [-1.0, .845], [-0.5, .86], [0.5, .86], [1.3, .835], [1.7, .79], [1.95, .745], [2.10, .70], [2.20, .63]]);
const gW1 = pchip([[-1.30, .76], [-0.9, .72], [-0.5, .67], [-0.2, .655], [0.5, .65], [1.2, .63], [1.6, .60], [1.9, .575], [2.20, .545]]);
const archY = x => { let y = -1; for (const xw of [XF, XR]) { const d = x - xw; if (Math.abs(d) <= RA) y = Math.max(y, RW + Math.sqrt(RA * RA - d * d)); } return y; };

/* ---------------- carrosserie : sections successives ---------------- */
const MB = 80;                                       // points par demi-section
function stationParams(x) {
  return { x, yb: yB(x), ys: yS(x), yt: yT(x), W: Wd(x), Wt: Wtop(x), nl: nL(x), nu: nU(x), fb: fB(x), ya: archY(x),
    sc: 0.024 * ss(-1.08, -0.82, x) * (1 - ss(0.70, 0.98, x)),
    amp: 0.020 * ss(-2.25, -2.0, x) * (1 - ss(-1.45, -1.2, x)), zr: 0.66 + 0.08 * ss(-2.2, -1.3, x) };
}
function bodyPoint(s, k, out) {                      // k = 0 (milieu du dessous) … MB (milieu du dessus), côté gauche
  let y, z;
  if (k <= MB / 2) {
    const [Xs, Ys] = se((PI / 2) * (1 - k / (MB / 2)), s.nl);
    y = s.ys - (s.ys - s.yb) * Ys; z = (s.W + (s.W * s.fb - s.W) * Ys * Ys) * Xs;
    if (s.sc > 0) z -= s.sc * Math.exp(-(((Ys - 0.5) / 0.2) ** 2)) * Xs;        // creux sculpté en bas des portes
  } else {
    const [Xs, Ys] = se((PI / 2) * ((k - MB / 2) / (MB / 2)), s.nu);
    y = s.ys + (s.yt - s.ys) * Ys; z = (s.W + (s.Wt - s.W) * Math.pow(Ys, 1.4)) * Xs;
    if (s.amp > 0) y += s.amp * Math.exp(-(((z - s.zr) / 0.11) ** 2)) * Ys * Ys;   // nervures d'ailes sur le capot
  }
  if (y < s.ya) y = s.ya;                            // découpe des passages de roue
  if (s.W > 0.5 && z > 0.6 * s.W) for (const xw of [XF, XR]) {              // lèvre légèrement évasée autour des roues
    const d = Math.hypot(s.x - xw, y - RW) - RA;
    if (d > -0.02 && d < 0.12) z += 0.014 * Math.exp(-((d / 0.04) ** 2)) * Math.pow(z / s.W, 6);
  }
  out[0] = y; out[1] = z; return out;
}
function stations() {
  const s = [];
  for (let i = 0; i <= 230; i++) { const t = i / 230; s.push(X0 + LEN * (0.55 * 0.5 * (1 - Math.cos(PI * t)) + 0.45 * t)); }
  for (const xw of [XF, XR]) { for (let j = -36; j <= 36; j++) s.push(xw + (j / 36) * RA); s.push(xw - RA - 0.002, xw + RA + 0.002); }
  for (const d of [0.0015, 0.004, 0.0075, 0.012, 0.018, 0.026]) s.push(X0 + d, X1 - d);        // nez et poupe : sections resserrées
  s.sort((a, b) => a - b);
  return s.filter((v, i) => i === 0 || v - s[i - 1] > 0.0004);
}
function buildBody() {
  const xs = stations(), N = xs.length, R = 2 * MB, pos = new Float32Array(N * R * 3), nor = new Float32Array(N * R * 3);
  const p = [0, 0], a = [0, 0], b = [0, 0], c = [0, 0], d = [0, 0], H = 0.003, E = 0.3;
  for (let i = 0; i < N; i++) {
    const x = xs[i], s = stationParams(x), xm = Math.max(X0, x - H), xp = Math.min(X1, x + H), sm = stationParams(xm), sp = stationParams(xp);
    for (let r = 0; r < R; r++) {
      const left = r <= MB, k = left ? r : 2 * MB - r; bodyPoint(s, k, p);
      const o = (i * R + r) * 3; pos[o] = x; pos[o + 1] = p[0]; pos[o + 2] = left ? p[1] : -p[1];
      // normale calculée sur la surface exacte (différences finies) : reflets nets, sans facettes
      const k0 = Math.max(0, k - E), k1 = Math.min(MB, k + E);
      bodyPoint(s, k0, a); bodyPoint(s, k1, b); bodyPoint(sm, k, c); bodyPoint(sp, k, d);
      const tkx = 0, tky = b[0] - a[0], tkz = b[1] - a[1], txx = xp - xm, txy = d[0] - c[0], txz = d[1] - c[1];
      let nx = txy * tkz - txz * tky, ny = txz * tkx - txx * tkz, nz = txx * tky - txy * tkx;
      const l = Math.hypot(nx, ny, nz);
      if (l > 1e-9) { nx /= l; ny /= l; nz /= l; } else { nx = x < 0 ? -1 : 1; ny = 0; nz = 0; }
      nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = left ? nz : -nz;
    }
  }
  const idx = [];
  for (let i = 0; i < N - 1; i++) for (let r = 0; r < R; r++) {
    const a2 = i * R + r, b2 = i * R + (r + 1) % R, c2 = (i + 1) * R + (r + 1) % R, d2 = (i + 1) * R + r;
    idx.push(a2, d2, b2, b2, d2, c2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
function buildGlass() {
  const MG = 40, NG = 160, C = 2 * MG + 1, pos = new Float32Array((NG + 1) * C * 3);
  for (let i = 0; i <= NG; i++) {
    const x = G0 + (G1 - G0) * i / NG, y0 = yT(x) - 0.045, y1 = Math.max(y0 + 0.002, gR(x)), w0 = gW0(x), w1 = gW1(x);
    for (let c = 0; c < C; c++) {
      const left = c <= MG, k = left ? c : 2 * MG - c, [Xs, Ys] = se((PI / 2) * (k / MG), 5.5);
      const o = (i * C + c) * 3, z = (w0 + (w1 - w0) * Ys) * Xs;
      pos[o] = x; pos[o + 1] = y0 + (y1 - y0) * Ys; pos[o + 2] = left ? z : -z;
    }
  }
  const idx = [];
  for (let i = 0; i < NG; i++) for (let c = 0; c < C - 1; c++) {
    const a = i * C + c, b = a + 1, d = (i + 1) * C + c, e = d + 1; idx.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// point de la caisse (côté gauche) à une hauteur donnée, pour poser trappe et rétroviseurs
function surfZ(x, y) {
  const s = stationParams(x), p = [0, 0], q = [0, 0];
  for (let k = MB; k > 0; k--) {
    bodyPoint(s, k, p); bodyPoint(s, k - 1, q);
    if ((p[0] - y) * (q[0] - y) <= 0 && p[0] !== q[0]) { const t = (y - p[0]) / (q[0] - p[0]); return p[1] + (q[1] - p[1]) * t; }
  }
  return s.W;
}

/* ---------------- matériaux à détails dessinés dans le shader (lignes nettes à toute taille) ---------------- */
const GL_COMMON = `
varying vec3 vOP; varying vec3 vON;
float aaw(float x){ return max(fwidth(x), 1e-5); }
float st(float e, float x){ float f = aaw(x); return smoothstep(e - f, e + f, x); }
float band(float d, float w){ float f = aaw(d); return 1.0 - smoothstep(w - f, w + f, d); }
float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
float sdRBox(vec2 p, vec2 c, vec2 h, float r){ vec2 q = abs(p - c) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
`;
const VS = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal;');
};
const BODY_MAIN = `
vec3 P = vOP; vec3 Nn = normalize(vON); float az = abs(P.z);
float mMat = 0.0, mRough = 0.6; vec3 mCol = vec3(0.0); vec3 mEmi = vec3(0.0);
// intérieur (planche de bord, plancher) vu à travers les vitres
float gw = 0.845 - 0.07 * smoothstep(-0.95, -1.30, P.x) - 0.25 * smoothstep(1.2, 2.25, P.x);
float inside = st(-1.265, P.x) * (1.0 - st(2.14, P.x)) * (1.0 - st(gw - 0.02, az)) * st(0.45, Nn.y) * st(1.0, P.y);
mCol = mix(mCol, vec3(0.03, 0.031, 0.034), inside); mRough = mix(mRough, 0.85, inside); mMat = max(mMat, inside); mEmi += vec3(0.030, 0.031, 0.034) * inside;
// bouclier avant : entrée d'air en nid d'abeille + lèvre grise
float frontF = 1.0 - st(-1.98, P.x);
float gr = frontF * smoothstep(-0.1, -0.4, Nn.x) * band(abs(P.y - 0.385), 0.075) * (1.0 - st(0.64 - 0.25 * (P.y - 0.31), az));
float cell = band(abs(fract(P.y / 0.016) - 0.5) * 0.016, 0.0017) + 0.7 * band(abs(fract((P.z + step(0.5, fract(P.y / 0.032)) * 0.012) / 0.024) - 0.5) * 0.024, 0.0015);
mCol = mix(mCol, vec3(0.006) + vec3(0.07) * min(cell, 1.0), gr); mRough = mix(mRough, 0.7, gr); mMat = max(mMat, gr);
float slot = frontF * (1.0 - st(0.0, sdRBox(vec2(az, P.y), vec2(0.795, 0.45), vec2(0.020, 0.105), 0.018)));
mCol = mix(mCol, vec3(0.004), slot); mRough = mix(mRough, 0.8, slot); mMat = max(mMat, slot);
float lip = frontF * band(abs(P.y - 0.262), 0.036) * (1.0 - st(0.88, az)) * smoothstep(0.45, -0.1, Nn.x);
mCol = mix(mCol, vec3(0.22, 0.225, 0.24), lip); mRough = mix(mRough, 0.5, lip); mMat = max(mMat, lip);
// bandeau lumineux avant (bord du capot), plus épais aux coins où il devient le feu de jour
float ylb = 0.778 + 0.025 * smoothstep(-2.30, -1.98, P.x);
float hw = (0.0028 + 0.0085 * smoothstep(0.62, 0.90, az) * (1.0 - smoothstep(-2.06, -1.96, P.x))) * smoothstep(-1.942, -2.0, P.x);
float dl = abs(P.y - ylb);
float lb = band(dl, hw) * (1.0 - st(-1.942, P.x));
float halo = exp(-max(dl - hw, 0.0) / 0.004) * (1.0 - st(-1.942, P.x)) * smoothstep(-1.942, -2.0, P.x);
mCol = mix(mCol, vec3(0.55), lb); mRough = mix(mRough, 0.2, lb); mMat = max(mMat, lb);
mEmi += vec3(0.82, 0.90, 1.0) * (lb * 4.5 + halo * 0.35) * uLB;
// optiques sous le bandeau : bande noire brillante aux coins + petit projecteur
float hs = (1.0 - st(-1.99, P.x)) * band(abs(P.y - ylb + 0.036), 0.022) * st(0.42, az) * (1.0 - lb);
mCol = mix(mCol, vec3(0.002), hs); mRough = mix(mRough, 0.07, hs); mMat = max(mMat, hs * 0.9);
float pj = (1.0 - st(-1.99, P.x)) * (1.0 - st(0.0, sdRBox(vec2(az, P.y), vec2(0.705, ylb - 0.036), vec2(0.05, 0.009), 0.005)));
mEmi += vec3(0.78, 0.86, 1.0) * pj * 0.9 * uLB;
// feux arrière : barre rouge pleine largeur sous le becquet
float rearF = st(1.985, P.x);
float yrl = 1.150 - 0.022 * smoothstep(2.24, 2.02, P.x);
float rhw = (0.0032 + 0.0095 * smoothstep(0.55, 0.84, az)) * smoothstep(1.985, 2.05, P.x);
float dr = abs(P.y - yrl);
float rl = band(dr, rhw) * rearF;
float rbx = band(abs(P.y - yrl + 0.004), 0.021) * st(2.03, P.x) * smoothstep(0.58, 0.80, az);
mCol = mix(mCol, vec3(0.05, 0.0, 0.002), rbx); mRough = mix(mRough, 0.1, rbx); mMat = max(mMat, rbx * 0.7);
mCol = mix(mCol, vec3(0.5, 0.02, 0.02), rl); mMat = max(mMat, rl);
mEmi += vec3(1.0, 0.03, 0.025) * (rl * 4.5 + exp(-max(dr - rhw, 0.0) / 0.004) * rearF * smoothstep(1.985, 2.05, P.x) * 0.25) * uRL;
// diffuseur arrière
float dif = st(2.16, P.x) * (1.0 - st(0.40, P.y)) * smoothstep(0.1, 0.4, Nn.x);
mCol = mix(mCol, vec3(0.008), dif); mRough = mix(mRough, 0.75, dif); mMat = max(mMat, dif);
// jours de portes, poignées affleurantes, capot
vec2 S = P.xy;
float dg = sdSeg(S, vec2(-1.005, 1.12), vec2(-1.012, 0.80));
dg = min(dg, sdSeg(S, vec2(-1.012, 0.80), vec2(-1.045, 0.42)));
dg = min(dg, sdSeg(S, vec2(-1.045, 0.42), vec2(-1.03, 0.275)));
dg = min(dg, sdSeg(S, vec2(0.125, 1.15), vec2(0.105, 0.275)));
dg = min(dg, sdSeg(S, vec2(1.165, 1.19), vec2(1.15, 0.76)));
vec2 rc = S - vec2(1.39, 0.356); float ang = atan(rc.y, rc.x);
dg = min(dg, (ang > 2.10) ? abs(length(rc) - 0.47) : 1.0);
dg = min(dg, sdSeg(S, vec2(0.92, 0.356), vec2(0.92, 0.275)));
dg = min(dg, sdSeg(S, vec2(-1.03, 0.275), vec2(0.92, 0.275)));
float hd = min(sdRBox(S, vec2(-0.16, 1.022), vec2(0.085, 0.0135), 0.012), sdRBox(S, vec2(0.885, 1.042), vec2(0.085, 0.0135), 0.012));
dg = min(dg, abs(hd));
float sideF = st(0.55, az) * smoothstep(0.30, 0.50, abs(Nn.z));
float gap = band(dg, 0.0019) * sideF;
float zh = 0.80 - 0.10 * pow(clamp((-1.27 - P.x) / 1.0, 0.0, 1.0), 2.0);
gap = max(gap, band(abs(az - zh), 0.0017) * st(0.35, Nn.y) * (1.0 - st(-1.27, P.x)) * st(-2.20, P.x));
mCol = mix(mCol, vec3(0.0), gap); mRough = mix(mRough, 0.9, gap); mMat = max(mMat, gap);
// caméra latérale sur l'aile avant
float camF = (1.0 - st(0.0, sdRBox(S, vec2(-1.19, 0.915), vec2(0.016, 0.03), 0.014))) * sideF;
mCol = mix(mCol, vec3(0.003), camF); mRough = mix(mRough, 0.08, camF); mMat = max(mMat, camF * 0.6);
diffuseColor.rgb = mix(diffuseColor.rgb, mCol, mMat);
`;
function paintMat() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x0a0b0d, metalness: 0.4, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.04 });
  m.userData.uLB = { value: 1 }; m.userData.uRL = { value: 1 };
  m.onBeforeCompile = sh => {
    VS(sh); sh.uniforms.uLB = m.userData.uLB; sh.uniforms.uRL = m.userData.uRL;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLB; uniform float uRL;\n' + GL_COMMON)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + BODY_MAIN)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, mRough, mMat);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.0, mMat);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mEmi;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - mMat;');
  };
  m.customProgramCacheKey = () => 'carPaint';
  return m;
}
const GLASS_MAIN = `
vec3 P = vOP; vec3 Nn = normalize(vON); float anz = abs(Nn.z);
float sideM = st(0.80, anz), topM = 1.0 - st(0.42, anz);
float xa = -1.03 + (P.y - 1.09) * 1.55;            // montant de pare-brise (bord avant de la vitre de porte)
float xq = 1.80 - (P.y - 1.19) * 1.6;             // pointe arrière de la custode
float belt = 1.10 + 0.03 * (P.x + 0.5) + 0.055 * smoothstep(0.9, 1.9, P.x);
float w1 = st(xa, P.x) * (1.0 - st(0.07, P.x));
float w2 = st(0.17, P.x) * (1.0 - st(1.17, P.x));
float w3 = st(1.20, P.x) * (1.0 - st(xq, P.x));
float win = clamp(w1 + w2 + w3, 0.0, 1.0) * st(belt + 0.014, P.y) * sideM;
float ws = (1.0 - st(-0.33, P.x)) * topM;
float roofG = st(-0.27, P.x) * (1.0 - st(1.38, P.x)) * topM;
float rearG = st(1.44, P.x) * topM;
float glass = clamp(win + ws + roofG + rearG, 0.0, 1.0);
float aSel = (ws * 0.24 + roofG * 0.50 + rearG * 0.55 + win * 0.34) / max(glass, 1e-4);
float yh = 1.025 + 0.10 * (P.x + 1.30);
float frit = max(ws * (1.0 - st(yh + 0.05, P.y)), st(0.36, anz) * (ws + roofG + rearG));
float alpha = mix(1.0, aSel, glass);
alpha = mix(alpha, 0.93, clamp(frit, 0.0, 1.0) * glass);
diffuseColor.rgb = mix(vec3(0.003), vec3(0.008, 0.010, 0.013), glass);
diffuseColor.a = alpha;
float gRough = mix(0.05, 0.02, glass);
`;
function glassMat(side) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.03, transparent: true, depthWrite: false, side });
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.onBeforeCompile = sh => {
    VS(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GL_COMMON)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + GLASS_MAIN)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRough;')
      // reflets non atténués par la transparence (comme une vraie vitre)
      .replace('#include <opaque_fragment>', 'gl_FragColor = vec4(totalDiffuse * diffuseColor.a + totalSpecular + totalEmissiveRadiance, diffuseColor.a);');
  };
  m.customProgramCacheKey = () => 'carGlass';
  return m;
}

/* ---------------- petites pièces ---------------- */
function rbox(w, h, d, r) {                            // pavé à arêtes arrondies
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  s.moveTo(-x, -h / 2); s.lineTo(x, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -y); s.lineTo(w / 2, y); s.quadraticCurveTo(w / 2, h / 2, x, h / 2);
  s.lineTo(-x, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, y); s.lineTo(-w / 2, -y); s.quadraticCurveTo(-w / 2, -h / 2, -x, -h / 2);
  const dd = Math.max(0.001, d - 2 * r);
  const g = new THREE.ExtrudeGeometry(s, { depth: dd, bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.5, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -dd / 2); g.computeVertexNormals(); return g;
}
function spokesGeo() {                                 // 5 branches vrillées à arête centrale (type « Crossflow »)
  const pos = [], idx = []; let v = 0;
  const add = p => { pos.push(p.x, p.y, p.z); return v++; };
  const strip = (A, B) => { const ia = A.map(add), ib = B.map(add); for (let i = 0; i < A.length - 1; i++) idx.push(ia[i], ib[i], ia[i + 1], ia[i + 1], ib[i], ib[i + 1]); };
  const r0 = 0.066, r1 = 0.238, ns = 14, at = (b, t) => b + 0.30 * Math.pow(t, 1.25);
  for (let s = 0; s < 5; s++) {
    const b = s * 2 * PI / 5, L = [], C = [], Rr = [], Lb = [], Rb = [];
    for (let i = 0; i <= ns; i++) {
      const t = i / ns, r = r0 + (r1 - r0) * t, a = at(b, t), t2 = t + 0.01, r2 = r0 + (r1 - r0) * t2, a2 = at(b, t2);
      const c = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0), tan = new THREE.Vector3(Math.cos(a2) * r2 - c.x, Math.sin(a2) * r2 - c.y, 0).normalize();
      const nr = new THREE.Vector3(-tan.y, tan.x, 0), w = 0.024 + 0.040 * Math.pow(t, 1.5), z = -0.030 * (1 - t) * (1 - t), h = 0.010 * (1 - 0.4 * t);
      L.push(c.clone().addScaledVector(nr, w).setZ(z)); Rr.push(c.clone().addScaledVector(nr, -w).setZ(z));
      C.push(c.clone().addScaledVector(nr, w * 0.15).setZ(z + h));
      Lb.push(L[i].clone().setZ(z - 0.045)); Rb.push(Rr[i].clone().setZ(z - 0.045));
    }
    strip(L, C); strip(C, Rr); strip(Lb, L); strip(Rr, Rb);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function makeWheel(m, spokeG) {                        // repère local : +z = face extérieure de la jante
  const g = new THREE.Group(), hw = 0.1275, rb = 0.243;
  const prof = [[rb, .86], [.262, .98], [.29, 1.02], [.32, .99], [.342, .90], [RW - .005, .74], [RW, .55], [RW, 0], [RW, -.55], [RW - .005, -.74], [.342, -.90], [.32, -.99], [.29, -1.02], [.262, -.98], [rb, -.86]];
  const tg = new THREE.LatheGeometry(prof.map(([r, w]) => new THREE.Vector2(r, w * hw)), 72); tg.rotateX(PI / 2);
  const tyre = new THREE.Mesh(tg, m.tyre); tyre.position.z = -0.115; g.add(tyre);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.236, 0.236, 0.22, 48, 1, true), m.barrel); barrel.rotation.x = PI / 2; barrel.position.z = -0.11; g.add(barrel);
  const back = new THREE.Mesh(new THREE.CircleGeometry(0.236, 48), m.dark); back.position.z = -0.20; g.add(back);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.028, 40), m.disc); disc.rotation.x = PI / 2; disc.position.z = -0.12; g.add(disc);
  const cal = new THREE.Mesh(rbox(0.12, 0.07, 0.06, 0.015), m.dark); cal.position.set(0.10, 0.12, -0.085); cal.rotation.z = -0.7; g.add(cal);
  g.add(new THREE.Mesh(spokeG, m.spoke));
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.239, 0.0075, 8, 72), m.lip); lip.position.z = -0.004; g.add(lip);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.068, 0.035, 36), m.cap); cap.rotation.x = PI / 2; cap.position.z = -0.028; g.add(cap);
  return g;
}
function seatGeo(wd, ht, th, head) {                   // dossier (avec appui-tête intégré si head)
  const s = new THREE.Shape(), w = wd / 2;
  s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w + 0.005, ht * 0.62); s.quadraticCurveTo(w + 0.005, ht * 0.74, w * 0.66, ht * 0.76);
  if (head) { s.lineTo(w * 0.54, ht * 0.78); s.quadraticCurveTo(w * 0.54, ht, 0, ht); s.quadraticCurveTo(-w * 0.54, ht, -w * 0.54, ht * 0.78); s.lineTo(-w * 0.66, ht * 0.76); }
  else { s.quadraticCurveTo(0, ht * 0.80, -w * 0.66, ht * 0.76); }
  s.quadraticCurveTo(-w - 0.005, ht * 0.74, -w - 0.005, ht * 0.62); s.lineTo(-w, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 4, curveSegments: 12 });
  g.translate(0, 0, -th / 2); g.computeVertexNormals(); return g;
}
function interior(m) {
  const g = new THREE.Group();
  const seat = (geo, x, y, z, tilt) => { const o = new THREE.Group(), s = new THREE.Mesh(geo, m.seat); s.rotation.y = PI / 2; o.add(s); o.position.set(x, y, z); o.rotation.z = -tilt; g.add(o); };
  const front = seatGeo(0.50, 0.74, 0.07, true);
  seat(front, -0.06, 0.60, 0.37, 0.30); seat(front, -0.06, 0.60, -0.37, 0.30);
  const rear = seatGeo(1.24, 0.56, 0.07, false); seat(rear, 0.86, 0.66, 0, 0.40);
  const hr = rbox(0.22, 0.13, 0.07, 0.03); for (const z of [-0.42, 0, 0.42]) seat(hr, 1.085, 1.19, z, 0.40);
  const dash = new THREE.Mesh(rbox(0.30, 0.08, 1.46, 0.03), m.trim); dash.position.set(-0.84, 1.045, 0); g.add(dash);
  const scr = new THREE.Mesh(rbox(0.016, 0.19, 0.33, 0.008), m.screen); scr.position.set(-0.71, 1.20, 0); scr.rotation.z = -0.22; g.add(scr);
  const sw = new THREE.Group(); sw.position.set(-0.66, 1.07, 0.37); sw.rotation.z = -0.45; g.add(sw);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.017, 10, 44), m.trim); ring.rotation.y = PI / 2; sw.add(ring);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.05, 24), m.trim); hub.rotation.z = PI / 2; sw.add(hub);
  for (const zz of [0.095, -0.095]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.12), m.trim); sp.position.set(0, -0.02, zz); sw.add(sp); }
  return g;
}

/* ---------------- environnement de studio (reflets sur la peinture noire) ---------------- */
function studioEnv(renderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP;
      float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hsh(i), hsh(i + vec2(1, 0)), f.x), mix(hsh(i + vec2(0, 1)), hsh(i + vec2(1, 1)), f.x), f.y); }
      void main(){ vec3 d = normalize(vP); float h = d.y;
        vec2 fp = d.xz / max(-h, 0.05);                                   // point du sol vu dans cette direction
        float mot = 0.55 * vn(fp * 1.7) + 0.3 * vn(fp * 4.3) + 0.15 * vn(fp * 9.0);
        vec3 fl = vec3(0.30, 0.31, 0.335) * (0.55 + 0.9 * mot) * exp(-0.10 * length(fp));
        vec3 c = mix(fl, vec3(0.10, 0.105, 0.115), smoothstep(-0.10, 0.0, h));
        c = mix(c, vec3(0.016, 0.017, 0.019), smoothstep(0.02, 0.40, h));
        gl_FragColor = vec4(c, 1.0); }` })));
  const L = (w, h, I, x, y, z, rx, ry) => { const mm = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(I, I, I), side: THREE.DoubleSide })); mm.position.set(x, y, z); mm.rotation.set(rx, ry, 0); s.add(mm); };
  L(10, 3, 0.22, 0, 9, 0, PI / 2, 0);                  // grande boîte à lumière au plafond
  L(16, 0.8, 1.5, 0, 8, 5, 1.0, 0);                 // bandeau latéral gauche (souligne l'épaule et le toit)
  L(16, 0.8, 0.9, 0, 8, -5, -1.0, 0);               // bandeau latéral droit
  L(9, 1.4, 0.9, -9, 2.4, 0, 0, PI / 2);               // avant (bande basse : dessine la face avant)
  L(0.7, 3, 0.5, 9, 2.6, 0, 0, PI / 2);                // arrière
  const pm = new THREE.PMREMGenerator(renderer), tex = pm.fromScene(s, 0.015).texture; pm.dispose(); return tex;
}
const canvasTex = (w, h, draw, srgb) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };

/* ---------------- scène ---------------- */
export function mountCar(host, opts = {}) {
  const W = () => host.clientWidth || 300, H = () => host.clientHeight || 200, still = !!opts.still;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: still });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(W(), H());
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15; renderer.outputColorSpace = THREE.SRGBColorSpace;
  Object.assign(renderer.domElement.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', borderRadius: 'inherit',
    background: 'radial-gradient(110% 80% at 50% 62%, #202226 0%, #17191c 55%, #101113 100%)' });
  host.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.environment = studioEnv(renderer);
  const cam = new THREE.PerspectiveCamera(28, W() / H(), 0.1, 100);
  scene.add(new THREE.HemisphereLight(0xcfd8e6, 0x0b0c0e, 0.45));

  // sol : reflet sous un vernis sombre qui se fond dans le fond, ombres de contact
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false,
    map: canvasTex(512, 512, x => { const g = x.createRadialGradient(256, 256, 0, 256, 256, 256);
      g.addColorStop(0, 'rgba(52,55,63,.66)'); g.addColorStop(.22, 'rgba(42,45,52,.82)'); g.addColorStop(.45, 'rgba(26,28,32,.96)'); g.addColorStop(.6, 'rgba(22,24,27,.97)'); g.addColorStop(1, 'rgba(20,21,24,0)');
      x.fillStyle = g; x.fillRect(0, 0, 512, 512); }, true) }));
  veil.rotation.x = -PI / 2; veil.position.y = 0.001; veil.renderOrder = -1; scene.add(veil);
  const blob = canvasTex(128, 128, x => { const g = x.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(.55, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
  const shadowM = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, toneMapped: false });
  const shade = (w, d, x, z, o) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(w, d), shadowM.clone()); s.material.opacity = o; s.rotation.x = -PI / 2; s.position.set(x, 0.003, z); s.renderOrder = -0.5; scene.add(s); };
  shade(5.6, 2.5, 0, 0, 0.9);
  for (const [x, z] of [[XF, TF], [XF, -TF], [XR, TR], [XR, -TR]]) shade(0.75, 0.45, x, z, 0.9);

  // voiture
  const car = new THREE.Group(); scene.add(car);
  const paint = paintMat();
  car.add(new THREE.Mesh(buildBody(), paint));
  const gGeo = buildGlass();
  const gBack = new THREE.Mesh(gGeo, glassMat(THREE.BackSide)), gFront = new THREE.Mesh(gGeo, glassMat(THREE.FrontSide));
  gBack.renderOrder = 1; gFront.renderOrder = 2; if (!opts.noGlass) car.add(gBack, gFront);
  const M = {
    seat: new THREE.MeshPhysicalMaterial({ color: 0x3a3d44, roughness: 0.6, sheen: 0.4, sheenColor: new THREE.Color(0x4a4f58), sheenRoughness: 0.6, emissive: 0x4a4d54 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.55, emissive: 0x2c2e33 }),
    screen: new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.12, emissive: 0x0d1622, emissiveIntensity: 0.7 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x121315, roughness: 0.86 }),
    barrel: new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0a0b0c, roughness: 0.8 }),
    disc: new THREE.MeshStandardMaterial({ color: 0x4a4d52, roughness: 0.45, metalness: 0.8 }),
    spoke: new THREE.MeshPhysicalMaterial({ color: 0x4a4e55, metalness: 0.85, roughness: 0.32, clearcoat: 0.5, side: THREE.DoubleSide }),
    lip: new THREE.MeshPhysicalMaterial({ color: 0x9aa0a8, metalness: 0.9, roughness: 0.28 }),
    cap: new THREE.MeshPhysicalMaterial({ color: 0x24272b, metalness: 0.7, roughness: 0.3, clearcoat: 0.6 }),
    well: new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.95, side: THREE.DoubleSide }),
  };
  if (!opts.noInt) car.add(interior(M));
  // passages de roue (doublures noires) et roues
  const spG = spokesGeo();
  for (const [xw, tz] of [[XF, TF], [XR, TR]]) for (const sd of [1, -1]) {
    const well = new THREE.Mesh(new THREE.CylinderGeometry(RA - 0.005, RA - 0.005, 0.36, 40, 1, true, -0.15, PI + 0.3), M.well);
    well.rotation.x = PI / 2; well.rotation.y = PI / 2; well.position.set(xw, RW, sd * 0.78); car.add(well);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(RA, 40, -0.1, PI + 0.2), M.well); inner.position.set(xw, RW, sd * 0.60); car.add(inner);
    const w = makeWheel(M, spG); w.position.set(xw, RW, sd * (tz + 0.115)); if (sd < 0) w.rotation.y = PI; car.add(w);
  }
  // rétroviseurs (sur les portes, au pied du montant)
  const mirG = (() => { const g = new THREE.SphereGeometry(1, 32, 20), q = g.attributes.position;
    for (let i = 0; i < q.count; i++) {
      let x = q.getX(i), y = q.getY(i), z = q.getZ(i);
      const f = 1 / Math.pow(Math.abs(x) ** 3 + Math.abs(y) ** 3 + Math.abs(z) ** 3, 1 / 3); x *= f; y *= f; z *= f;   // galet
      const t = (z + 1) / 2, hf = 0.5 + 0.5 * ss(0.0, 0.38, t);          // pied fin côté porte, coque pleine à l'extérieur
      q.setXYZ(i, x * (x < 0 ? 0.075 : 0.03) * (0.55 + 0.45 * hf) + 0.04 * t * t, y * 0.07 * hf + 0.012 * t, t * 0.24);
    }
    g.computeVertexNormals(); return g; })();
  for (const sd of [1, -1]) {
    const z0 = surfZ(-0.97, 1.02);
    const mir = new THREE.Mesh(mirG, paint); mir.position.set(-0.96, 1.115, sd * (z0 - 0.06)); if (sd < 0) mir.scale.z = -1; car.add(mir);
  }
  // essuie-glaces au pied du pare-brise
  for (const [za, zb] of [[0.70, 0.02], [-0.05, -0.68]]) {
    const xa = -1.225, xb = -1.195, ya = gR(xa) + 0.012, yb2 = gR(xb) + 0.012;
    const a = new THREE.Vector3(xa, ya, za), b = new THREE.Vector3(xb, yb2, zb), len = a.distanceTo(b);
    const wp = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, len), M.cap); wp.position.copy(a).add(b).multiplyScalar(0.5); wp.lookAt(b); car.add(wp);
  }

  // trappe de charge (feu arrière gauche) + prise branchée + anneau lumineux
  const PX = 2.17, PY = 1.10, pz = surfZ(PX, PY), dzx = (surfZ(PX + 0.01, PY) - surfZ(PX - 0.01, PY)) / 0.02, dzy = (surfZ(PX, PY + 0.01) - surfZ(PX, PY - 0.01)) / 0.02;
  const port = new THREE.Vector3(PX, PY, pz), pn = new THREE.Vector3(-dzx, -dzy, 1).normalize(), down = new THREE.Vector3(0, -1, 0);
  const pg = new THREE.Group(); pg.position.copy(port); pg.lookAt(port.clone().add(pn)); car.add(pg);
  const ringM = new THREE.MeshBasicMaterial({ color: 0x3ddc84, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.040, 0.0045, 8, 40), ringM); ring.position.z = 0.004; pg.add(ring);
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.006, 36), M.dark); bezel.rotation.x = PI / 2; pg.add(bezel);
  const plugM = new THREE.MeshPhysicalMaterial({ color: 0xc4c8ce, roughness: 0.35, clearcoat: 0.7 });
  const h0 = port.clone().addScaledVector(pn, 0.005), h3 = port.clone().addScaledVector(pn, 0.17).addScaledVector(down, 0.13).add(new THREE.Vector3(0.05, 0, 0));
  const hcurve = new THREE.CatmullRomCurve3([h0, port.clone().addScaledVector(pn, 0.07), port.clone().addScaledVector(pn, 0.13).addScaledVector(down, 0.04), h3], false, 'centripetal');
  car.add(new THREE.Mesh(new THREE.TubeGeometry(hcurve, 24, 0.027, 14), plugM));
  const capE = new THREE.Mesh(new THREE.SphereGeometry(0.027, 14, 10), plugM); capE.position.copy(h3); car.add(capE);

  // borne : socle gris, poteau blanc, tête noire avec prise et voyant vert
  const ch = new THREE.Group(); ch.position.set(2.95, 0, 1.55); ch.rotation.y = -0.80; scene.add(ch);
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf2f4f6, roughness: 0.35, clearcoat: 0.6, emissive: 0x6c7076 });
  const headM = new THREE.MeshPhysicalMaterial({ color: 0x0b0c0e, roughness: 0.15, clearcoat: 1, metalness: 0.2 });
  const base = new THREE.Mesh(rbox(0.26, 0.05, 0.26, 0.012), new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.6 })); base.position.y = 0.025; ch.add(base);
  const post = new THREE.Mesh(rbox(0.13, 1.36, 0.13, 0.015), white); post.position.y = 0.73; ch.add(post);
  const head = new THREE.Mesh(rbox(0.175, 0.30, 0.11, 0.02), headM); head.position.set(0, 1.215, 0.105); ch.add(head);
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.012, 32), new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.4, metalness: 0.5 }));
  sock.rotation.x = PI / 2; sock.position.set(-0.01, 1.135, 0.166); ch.add(sock);
  const sockR = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.004, 8, 32), new THREE.MeshStandardMaterial({ color: 0x8a9098, metalness: 0.8, roughness: 0.3 })); sockR.position.set(-0.01, 1.135, 0.17); ch.add(sockR);
  const ledM = new THREE.MeshBasicMaterial({ color: 0x3ddc84, toneMapped: false });
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.08, 0.004), ledM); led.position.set(0.05, 1.29, 0.168); ch.add(led);

  // câble : de la borne à la prise, vert pendant la charge avec impulsions qui avancent vers la voiture
  scene.updateMatrixWorld(true);
  const s0 = new THREE.Vector3(-0.01, 1.135, 0.18).applyMatrix4(ch.matrixWorld), sOut = new THREE.Vector3(-0.01, 1.135, 0.27).applyMatrix4(ch.matrixWorld);
  const mid = new THREE.Vector3().lerpVectors(h3, s0, 0.45); mid.y = 0.30;
  const cCurve = new THREE.CatmullRomCurve3([s0, sOut, new THREE.Vector3().lerpVectors(sOut, mid, 0.55).setY(0.62), mid,
    h3.clone().add(new THREE.Vector3(0.10, -0.28, 0.08)), h3.clone().addScaledVector(down, 0.06), h3], false, 'centripetal');
  const pulse = canvasTex(256, 4, x => { const g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, '#555'); g.addColorStop(.35, '#555'); g.addColorStop(.5, '#fff'); g.addColorStop(.65, '#555'); g.addColorStop(1, '#555'); x.fillStyle = g; x.fillRect(0, 0, 256, 4); });
  pulse.wrapS = THREE.RepeatWrapping; pulse.repeat.set(7, 1);
  const cableM = new THREE.MeshStandardMaterial({ color: 0x0d0f11, roughness: 0.45, emissive: 0x2fd36b, emissiveIntensity: 1.3, emissiveMap: pulse });
  const cable = new THREE.Mesh(new THREE.TubeGeometry(cCurve, 160, 0.011, 10), cableM); scene.add(cable);

  const glowT = canvasTex(128, 128, x => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.5, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
  const glow = (w, d, x, z, col) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: glowT, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0 }));
    m.rotation.x = -PI / 2; m.position.set(x, 0.005, z); m.renderOrder = -0.4; scene.add(m); return m; };
  const gCable = glow(2.4, 1.8, mid.x, mid.z, 0x2fd36b), gNose = glow(3.0, 2.6, -3.1, 0, 0xcfe0ff); gNose.material.opacity = 0.05;
  // reflet au sol : copie retournée de toute la scène (voiture, borne, câble)
  const refl = new THREE.Group(); refl.add(car.clone(), ch.clone(), cable.clone()); refl.scale.y = -1; scene.add(refl);
  refl.traverse(o => { if (o.isMesh && o.material.transparent) o.renderOrder = o.renderOrder - 4; });

  // cadrage : 3/4 avant gauche en hauteur, comme l'appli ; la voiture remplit le bas de la carte, sous les textes
  const AZ = opts.az ?? 0.78, EL = opts.el ?? 0.37;
  const bb = [];                                     // points réels de la silhouette (caisse, vitrage, roues, borne, câble)
  for (const geo of [car.children[0].geometry, gGeo]) { const a = geo.attributes.position; for (let i = 0; i < a.count; i += 11) bb.push(new THREE.Vector3().fromBufferAttribute(a, i)); }
  for (const [xw, tz] of [[XF, TF], [XR, TR]]) for (const sd of [1, -1]) for (let k = 0; k < 8; k++) bb.push(new THREE.Vector3(xw + RW * Math.cos(k * PI / 4), RW + RW * Math.sin(k * PI / 4), sd * (tz + 0.13)));
  for (let i = 0; i <= 20; i++) bb.push(cCurve.getPoint(i / 20));
  for (const x of [-0.14, 0.14]) for (const y of [0, 1.42]) for (const z of [-0.14, 0.2]) bb.push(new THREE.Vector3(x, y, z).applyMatrix4(ch.matrixWorld));
  const ctr = new THREE.Vector3(0.35, 0.65, 0.3);
  let az = AZ, el = EL, dist = 10;
  const place = () => { cam.position.set(ctr.x - dist * Math.cos(az) * Math.cos(el), ctr.y + dist * Math.sin(el), ctr.z + dist * Math.sin(az) * Math.cos(el)); cam.lookAt(ctr); cam.updateMatrixWorld(); };
  const fit = () => {
    const w = W(), h = H(), asp = w / h; renderer.setSize(w, h); cam.aspect = asp; cam.fov = opts.fov ?? (asp < 1.2 ? 44 : 36); cam.clearViewOffset(); cam.updateProjectionMatrix();
    if (opts.dist) { dist = opts.dist; place(); return; }
    const top = asp < 1.6 ? 0.22 : 0.10, bot = -0.93, side = asp < 1.6 ? 0.95 : 0.80;
    let c = [0, 0];
    for (let it = 0; it < 5; it++) {
      place(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of bb) { const v = p.clone().project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      dist *= Math.max((x1 - x0) / (2 * side), (y1 - y0) / (top - bot)); c = [(x0 + x1) / 2, (y0 + y1) / 2];
    }
    place(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const p of bb) { const v = p.clone().project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    c = [(x0 + x1) / 2, (y0 + y1) / 2];
    cam.setViewOffset(w, h, c[0] * w / 2, ((top + bot) / 2 - c[1]) * h / 2, w, h);
  };
  fit();

  let charging = false, plugged = false, speed = 1, raf = 0, last = -1e9; const t0 = performance.now();
  const frame = now => {
    if (!still) { raf = requestAnimationFrame(frame); if (now - last < 30) return; last = now; }   // ~30 images/s : suffisant, moins gourmand
    const t = (now - t0) / 1000;
    if (!still) { az = AZ + 0.06 * Math.sin(t * 0.16); place(); }
    pulse.offset.x -= 0.012 * speed;
    const p = 0.6 + 0.4 * Math.sin(t * 3.2);
    gCable.material.opacity = charging ? 0.10 + 0.05 * p : 0;
    cableM.emissiveIntensity = charging ? 1.3 : 0; cableM.color.setHex(charging ? 0x0d1a12 : 0x16181b);
    ringM.color.setHex(charging ? 0x3ddc84 : plugged ? 0x3d8bff : 0x2a2f36); if (charging) ringM.color.multiplyScalar(0.55 + 0.45 * p);
    ledM.color.setHex(charging ? 0x3ddc84 : plugged ? 0x3d8bff : 0x39414e); if (charging) ledM.color.multiplyScalar(0.6 + 0.4 * p);
    renderer.render(scene, cam);
  };
  new ResizeObserver(() => { fit(); if (still) frame(performance.now()); }).observe(host);
  raf = requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); if (!document.hidden && !still) raf = requestAnimationFrame(frame); });
  return { set(chg, plug, kw) { charging = !!chg; plugged = !!plug; speed = 0.4 + Math.min(1.6, (kw || 0) / 5); if (still) frame(performance.now()); } };
}
