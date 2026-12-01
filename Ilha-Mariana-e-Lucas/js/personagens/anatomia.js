// Anatomia esculpida: tronco atlético (ombros largos, peitoral, abdômen, dorsais),
// braços e pernas com músculos, roupas que vestem o corpo e correntes de elos de verdade
// assentadas sobre a pele/roupa (encontradas por raios contra a superfície, sem atravessar).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const g = (v, c, w) => Math.exp(-(((v - c) / w) ** 2));

// reamostra um perfil [[r,y],...] em n pontos suaves
function perfilSuave(pts, n) {
  const c = new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y)));
  return c.getSpacedPoints(n - 1);
}

// ---------- tronco ----------
export function geoTorsoAtletico(larg = 1) {
  const perfil = [
    [0.001, -0.075], [0.128, -0.075], [0.126, 0.0], [0.124, 0.07], [0.13, 0.15], [0.146, 0.23],
    [0.162, 0.3], [0.165, 0.35], [0.152, 0.395], [0.12, 0.425], [0.078, 0.448], [0.056, 0.462], [0.001, 0.468],
  ];
  const geo = new THREE.LatheGeometry(perfilSuave(perfil, 46), 56);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r0 = Math.hypot(x, z);
    if (r0 < 1e-4) continue;
    // V: largura cresce do abdômen para os ombros
    const sx = (1.06 + 0.24 * sm(0.1, 0.36, y) - 0.04 * sm(0.4, 0.46, y)) * larg;
    const sz = 0.78 + 0.06 * g(y, 0.31, 0.08);
    x *= sx; z *= sz;
    const a = Math.atan2(x, z);
    const f = Math.max(0, Math.cos(a)), b = Math.max(0, -Math.cos(a));
    const X = Math.abs(x);
    let d = 0;
    // peitoral (borda de baixo mais marcada)
    const wy = y < 0.318 ? 0.026 : 0.05;
    d += 0.021 * g(y, 0.318, wy) * g(X, 0.072, 0.056) * f;
    // sulco entre os peitorais
    d -= 0.006 * g(X, 0, 0.012) * g(y, 0.31, 0.05) * f;
    // abdômen: 3 fileiras + linha alba
    for (const y0 of [0.07, 0.135, 0.2]) d += 0.0055 * g(y, y0, 0.024) * g(X, 0.03, 0.018) * f;
    d -= 0.0035 * g(X, 0, 0.008) * sm(0.03, 0.08, y) * (1 - sm(0.24, 0.28, y)) * f;
    // oblíquos / linha em V para a cintura
    d -= 0.006 * g(X, 0.1, 0.03) * g(y, 0.02, 0.05) * f;
    // costas: dorsais, trapézio e coluna
    d += 0.013 * g(y, 0.29, 0.07) * g(X, 0.105, 0.05) * b;
    d += 0.008 * g(y, 0.41, 0.03) * g(X, 0.06, 0.04) * b;
    d -= 0.006 * g(X, 0, 0.012) * b;
    const k = (r0 + d) / r0;
    // aplica o deslocamento radialmente (no plano)
    const rr = Math.hypot(x, z);
    p.setXYZ(i, x + (x / rr) * d, y, z + (z / rr) * d);
    void k;
  }
  geo.computeVertexNormals();
  return geo;
}

// roupa a partir da pele: empurra pela normal e recorta por um filtro (triângulos)
export function geoVestir(geoPele, folga, manter) {
  const geo = geoPele.clone();
  const p = geo.attributes.position, n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i, p.getX(i) + n.getX(i) * folga, p.getY(i) + n.getY(i) * folga, p.getZ(i) + n.getZ(i) * folga);
  }
  const idx = geo.index.array;
  const novo = [];
  const c = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.x += p.getX(idx[t + k]) / 3, c.y += p.getY(idx[t + k]) / 3, c.z += p.getZ(idx[t + k]) / 3;
    if (manter(c.x, c.y, c.z)) novo.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  geo.setIndex(novo);
  return geo;
}

// regata: decote em U, cavas largas e alças — recorte suave no fragment shader
export function recortarRegata(mat) {
  const antes = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh) => {
    antes && antes(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
      .replace('void main() {', `void main() {
        float X = abs(vLocal.x), Y = vLocal.y;
        if (vLocal.z > 0.0 && X < 0.09 && Y > 0.345 + pow(X / 0.078, 2.0) * 0.1) discard;
        if (vLocal.z <= 0.0 && X < 0.07 && Y > 0.425 + pow(X / 0.062, 2.0) * 0.04) discard;
        float cava = pow((X - 0.172) / 0.066, 2.0) + pow((Y - 0.43) / 0.135, 2.0);
        if (cava < 1.0) discard;
        if (Y > 0.462) discard;`);
  };
  const chave = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
  mat.customProgramCacheKey = () => chave + '|regata';
  mat.needsUpdate = true;
}

// ---------- membros com músculos ----------
// perfil [[r, y]] com y descendo a partir do pivô; bojo frontal/traseiro em gaussianas
export function geoMembro(perfil, { frente = [], tras = [], fora = [], segs = 22 } = {}) {
  const geo = new THREE.LatheGeometry(perfilSuave(perfil, 30), segs);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 1e-4) continue;
    const a = Math.atan2(x, z);
    const f = Math.max(0, Math.cos(a)), b = Math.max(0, -Math.cos(a)), s = Math.abs(Math.sin(a));
    let d = 0;
    for (const [amp, c, w] of frente) d += amp * g(y, c, w) * f * f;
    for (const [amp, c, w] of tras) d += amp * g(y, c, w) * b * b;
    for (const [amp, c, w] of fora) d += amp * g(y, c, w) * s;
    p.setXYZ(i, x + (x / r) * d, y, z + (z / r) * d);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------- correntes ----------
/**
 * Corrente fechada ao redor do pescoço, assentada na superfície.
 * @param tronco grupo de referência (os elos ficam no espaço dele)
 * @param alvos malhas da pele/roupa/pescoço para os raios
 */
export function criarCorrente(tronco, alvos, mat, opcoes) {
  const {
    yFrente = 0.4, yTras = 0.455, curva = 1.6, raioElo = 0.006, fio = 0.0019, passo = null,
    cubana = false, pingente = null, folgaExtra = 0.0015,
  } = opcoes;
  tronco.updateWorldMatrix(true, true);
  for (const a of alvos) a.updateWorldMatrix(true, false);
  const mw = tronco.matrixWorld, inv = mw.clone().invert();
  const rc = new THREE.Raycaster();
  const N = 72;
  const pts = [], nors = [];
  const o = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const ang = (i / N) * Math.PI * 2;
    const y = yTras + (yFrente - yTras) * Math.pow((1 + Math.cos(ang)) / 2, curva);
    // raio vindo de fora, inclinado um pouco para baixo (a corrente "pousa")
    o.set(Math.sin(ang) * 0.45, y + 0.03, Math.cos(ang) * 0.45).applyMatrix4(mw);
    d.set(-Math.sin(ang), -0.066, -Math.cos(ang)).transformDirection(mw);
    rc.set(o, d);
    const hit = rc.intersectObjects(alvos, false)[0];
    if (!hit) continue;
    const pl = hit.point.clone().applyMatrix4(inv);
    const nw = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    const nl = nw.transformDirection(inv);
    pts.push(pl);
    nors.push(nl);
  }
  if (pts.length < 8) return null;
  // suaviza o caminho (sem afundar: depois afasta pela normal)
  for (let it = 0; it < 3; it++) {
    const cp = pts.map((p) => p.clone());
    for (let i = 0; i < pts.length; i++) {
      const a = cp[(i - 1 + pts.length) % pts.length], b = cp[(i + 1) % pts.length];
      pts[i].copy(cp[i]).multiplyScalar(0.5).addScaledVector(a, 0.25).addScaledVector(b, 0.25);
    }
  }
  const afast = raioElo + fio + folgaExtra;
  pts.forEach((p, i) => p.addScaledVector(nors[i].normalize(), afast));
  const curvaC = new THREE.CatmullRomCurve3(pts, true);
  const L = curvaC.getLength();
  const passoElo = passo || raioElo * 1.55;
  const n = Math.floor(L / passoElo);
  const elo = new THREE.TorusGeometry(raioElo, fio, 5, cubana ? 10 : 8);
  const partes = [];
  const T = new THREE.Vector3(), B = new THREE.Vector3(), Nn = new THREE.Vector3(), m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const P = curvaC.getPointAt(u);
    curvaC.getTangentAt(u, T);
    const k = Math.round(u * pts.length) % pts.length;
    Nn.copy(nors[k]);
    B.crossVectors(T, Nn).normalize();
    Nn.crossVectors(B, T).normalize();
    // elos alternados: cubana deitada (achatada), comum em 90°
    const torcao = cubana ? (i % 2 ? 0.35 : -0.35) : (i % 2 ? Math.PI / 2 : 0);
    const nB = B.clone().multiplyScalar(Math.cos(torcao)).addScaledVector(Nn, Math.sin(torcao));
    const nN = new THREE.Vector3().crossVectors(T, nB);
    m.makeBasis(T, nB, nN).setPosition(P);
    const s = new THREE.Matrix4().makeScale(cubana ? 1.25 : 1.35, cubana ? 0.95 : 0.8, cubana ? 0.55 : 1);
    const gg = elo.clone();
    gg.applyMatrix4(s).applyMatrix4(m);
    partes.push(gg);
  }
  const malha = new THREE.Mesh(mergeGeometries(partes), mat);
  malha.castShadow = true;
  tronco.add(malha);

  // pingente: pendurado no ponto mais baixo da frente, deitado sobre o peito
  if (pingente) {
    let iMin = 0;
    pts.forEach((p, i) => { if (p.z > 0 && p.y < pts[iMin].y) iMin = i; });
    const base = pts[iMin];
    const alt = pingente.altura;
    // procura a superfície logo abaixo do fecho para assentar o pingente
    const yc = base.y - alt / 2 - raioElo * 1.5;
    o.set(base.x, yc, 0.45).applyMatrix4(mw);
    d.set(0, 0, -1).transformDirection(mw);
    rc.set(o, d);
    const hit = rc.intersectObjects(alvos, false)[0];
    const ponto = hit ? hit.point.clone().applyMatrix4(inv) : new THREE.Vector3(base.x, yc, base.z);
    const nor = hit ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).transformDirection(inv) : new THREE.Vector3(0, 0, 1);
    const grupo = pingente.criar();
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(nor, -nor.y).normalize();
    const lado = new THREE.Vector3().crossVectors(up, nor).normalize();
    grupo.matrix.makeBasis(lado, up, nor).setPosition(ponto.addScaledVector(nor, pingente.espessura / 2 + 0.002));
    grupo.matrixAutoUpdate = false;
    tronco.add(grupo);
    // argolinha ligando o pingente à corrente
    const arg = new THREE.Mesh(new THREE.TorusGeometry(raioElo * 0.9, fio * 0.9, 5, 10), mat);
    arg.position.copy(base).addScaledVector(nor, 0.001);
    arg.position.y -= raioElo * 0.8;
    arg.lookAt(arg.position.clone().add(lado));
    tronco.add(arg);
  }
  return malha;
}

// pingentes
export function cruz(mat) {
  const grp = new THREE.Group();
  const v = new THREE.Mesh(new THREE.BoxGeometry(0.0085, 0.044, 0.0045), mat);
  const h = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.0085, 0.0045), mat);
  h.position.y = 0.009;
  grp.add(v, h);
  grp.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return grp;
}

export function coracao(mat) {
  const forma = new THREE.Shape();
  forma.moveTo(0, -0.011);
  forma.bezierCurveTo(-0.004, -0.006, -0.012, -0.001, -0.012, 0.005);
  forma.bezierCurveTo(-0.012, 0.011, -0.004, 0.013, 0, 0.007);
  forma.bezierCurveTo(0.004, 0.013, 0.012, 0.011, 0.012, 0.005);
  forma.bezierCurveTo(0.012, -0.001, 0.004, -0.006, 0, -0.011);
  const geo = new THREE.ExtrudeGeometry(forma, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.0018, bevelSize: 0.0016, bevelSegments: 3, curveSegments: 10 });
  geo.translate(0, 0, -0.002);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  const grp = new THREE.Group();
  grp.add(m);
  return grp;
}
