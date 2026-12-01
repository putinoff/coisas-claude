// Vegetação tropical: coqueiros, flamboyants e ipês floridos (dezembro!), mangueiras,
// bananeiras, bromélias, costelas-de-adão, capim e florzinhas. Tudo instanciado e com vento.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { material } from './materiais.js';
import { folhaPalmeira, folhagem } from './texturas.js';
import { criarAleatorio } from '../nucleo/util.js';
import { altura, pesoAreia } from './mapa.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

function cores(geo, fn) {
  const p = geo.attributes.position;
  const arr = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    fn(c, p.getX(i), p.getY(i), p.getZ(i), i);
    arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
function limpar(g) {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) n.deleteAttribute(k);
  if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
  return n;
}
function transformar(g, x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) {
  _q.setFromEuler(_e.set(rx, ry, rz));
  _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  return g.applyMatrix4(_m);
}
function fundir(lista) { return mergeGeometries(lista.map(limpar)); }

// ---------- coqueiro ----------
function geoCoqueiro(r) {
  const alt = 6 + r() * 3.5;
  const curva = 1.2 + r() * 2.2;
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    pts.push(new THREE.Vector3(Math.pow(t, 1.8) * curva, t * alt, 0));
  }
  const cv = new THREE.CatmullRomCurve3(pts);
  const tronco = new THREE.TubeGeometry(cv, 24, 0.17, 8, false);
  // afina e cria anéis
  const pos = tronco.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = y / alt;
    const c = cv.getPointAt(Math.min(1, Math.max(0, t)));
    const k = 1.25 - t * 0.45;
    pos.setX(i, c.x + (pos.getX(i) - c.x) * k);
    pos.setZ(i, pos.getZ(i) * k);
  }
  tronco.computeVertexNormals();
  cores(tronco, (c, x, y) => {
    const anel = 0.5 + 0.5 * Math.sin(y * 9);
    c.setRGB(0.42 + anel * 0.1, 0.33 + anel * 0.07, 0.24 + anel * 0.04);
  });
  const topo = cv.getPoint(1);
  const folhas = [];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const comp = 3.4 + r() * 1.4;
    const g = new THREE.PlaneGeometry(1.1, comp, 2, 10);
    g.translate(0, comp / 2, 0);
    // curva a folha para baixo e dobra ao longo da nervura
    const p = g.attributes.position;
    const queda = 0.9 + r() * 0.6;
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k), x = p.getX(k);
      const t = y / comp;
      p.setZ(k, -Math.pow(t, 2) * comp * queda * 0.55 + Math.abs(x) * 0.35);
      p.setY(k, y * (1 - t * 0.25));
    }
    g.computeVertexNormals();
    const ang = (i / n) * Math.PI * 2 + r() * 0.4;
    const lev = 0.35 + r() * 0.5;
    // deita a folha: rotação em x (inclina para fora) e depois em y
    g.rotateX(-Math.PI / 2 + lev);
    g.rotateY(ang);
    g.translate(topo.x, topo.y, topo.z);
    cores(g, (c) => c.setRGB(1, 1, 1));
    folhas.push(g);
  }
  // cocos
  const cocos = [];
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2;
    const s = new THREE.SphereGeometry(0.17, 8, 6);
    s.translate(topo.x + Math.cos(a) * 0.22, topo.y - 0.25, topo.z + Math.sin(a) * 0.22);
    cores(s, (c) => c.setRGB(0.42, 0.5, 0.18));
    cocos.push(s);
  }
  return { tronco: fundir([tronco, ...cocos]), folhas: fundir(folhas), alt };
}

// ---------- árvore de copa (mangueira, flamboyant, ipê, cajueiro) ----------
function geoCopa(r, tipo) {
  const partes = [];
  const alt = tipo === 'mangueira' ? 3.2 : tipo === 'cajueiro' ? 1.6 : 2.8;
  const tr = new THREE.CylinderGeometry(0.18, 0.32, alt + 0.8, 7);
  tr.translate(0, (alt + 0.8) / 2 - 0.3, 0);
  cores(tr, (c) => c.setRGB(0.36, 0.27, 0.2));
  partes.push(tr);
  // galhos
  for (let i = 0; i < 3; i++) {
    const g = new THREE.CylinderGeometry(0.07, 0.12, 1.6, 5);
    g.translate(0, 0.8, 0);
    g.rotateZ(0.7 + r() * 0.3);
    g.rotateY((i / 3) * Math.PI * 2 + r());
    g.translate(0, alt - 0.3, 0);
    cores(g, (c) => c.setRGB(0.36, 0.27, 0.2));
    partes.push(g);
  }
  const copa = [];
  const pal = {
    mangueira: [[0.16, 0.34, 0.16], [0.22, 0.42, 0.18]],
    flamboyant: [[0.86, 0.24, 0.12], [0.95, 0.42, 0.14]],
    'ipe-rosa': [[0.86, 0.46, 0.62], [0.95, 0.64, 0.74]],
    'ipe-amarelo': [[0.95, 0.74, 0.18], [1.0, 0.85, 0.35]],
    cajueiro: [[0.22, 0.44, 0.2], [0.3, 0.52, 0.22]],
  }[tipo];
  const nBlob = tipo === 'mangueira' ? 9 : 8;
  const largura = tipo === 'flamboyant' ? 3.6 : tipo === 'cajueiro' ? 2.8 : 2.6;
  for (let i = 0; i < nBlob; i++) {
    const a = r() * Math.PI * 2, d = r() * largura * 0.6;
    const s = 1.0 + r() * 0.9;
    const g = new THREE.IcosahedronGeometry(1, 2);
    const achata = tipo === 'flamboyant' ? 0.55 : 0.8;
    transformar(g, Math.cos(a) * d, alt + 0.8 + r() * 1.2 * achata, Math.sin(a) * d, 0, r() * 3, 0, s * 1.2, s * achata, s * 1.2);
    // deforma um pouco
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) + Math.sin(p.getX(k) * 3 + p.getZ(k) * 2) * 0.12);
    g.computeVertexNormals();
    const [c1, c2] = pal;
    cores(g, (c, x, y) => {
      const t = Math.random();
      c.setRGB(c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t);
      if (tipo === 'flamboyant' && Math.random() < 0.2) c.setRGB(0.3, 0.5, 0.22); // folhinhas entre as flores
    });
    copa.push(g);
  }
  // cajus pendurados
  if (tipo === 'cajueiro') {
    for (let i = 0; i < 10; i++) {
      const a = r() * Math.PI * 2, d = 0.8 + r() * 1.4;
      const g = new THREE.SphereGeometry(0.13, 6, 5);
      g.scale(1, 1.3, 1);
      g.translate(Math.cos(a) * d, alt + 0.3, Math.sin(a) * d);
      cores(g, (c) => c.setRGB(0.92, r() < 0.5 ? 0.3 : 0.65, 0.12));
      copa.push(g);
    }
  }
  return { tronco: fundir(partes), copa: fundir(copa), alt };
}

// ---------- plantas baixas ----------
function geoBananeira(r) {
  const partes = [];
  const tr = new THREE.CylinderGeometry(0.12, 0.18, 2.2, 7);
  tr.translate(0, 1.1, 0);
  cores(tr, (c) => c.setRGB(0.48, 0.55, 0.3));
  partes.push(tr);
  for (let i = 0; i < 7; i++) {
    const comp = 2.2 + r() * 0.6;
    const g = new THREE.PlaneGeometry(0.7, comp, 2, 6);
    g.translate(0, comp / 2, 0);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const t = p.getY(k) / comp;
      p.setZ(k, -t * t * 1.3 + Math.abs(p.getX(k)) * 0.4);
    }
    g.computeVertexNormals();
    g.rotateX(-0.5 - r() * 0.4);
    g.rotateY((i / 7) * Math.PI * 2 + r() * 0.5);
    g.translate(0, 2.0, 0);
    cores(g, (c, x) => c.setRGB(0.28 + r() * 0.05, 0.55 + r() * 0.08, 0.22));
    partes.push(g);
  }
  return fundir(partes);
}

function geoBromelia(r, corFlor) {
  const partes = [];
  for (let i = 0; i < 12; i++) {
    const g = new THREE.ConeGeometry(0.09, 0.7, 3);
    g.translate(0, 0.35, 0);
    g.rotateX(0.5 + r() * 0.5);
    g.rotateY((i / 12) * Math.PI * 2);
    cores(g, (c, x, y) => c.setRGB(0.25 + y * 0.2, 0.45 + y * 0.15, 0.2));
    partes.push(g);
  }
  const f = new THREE.ConeGeometry(0.1, 0.45, 6);
  f.translate(0, 0.42, 0);
  cores(f, (c) => c.set(corFlor));
  partes.push(f);
  return fundir(partes);
}

function geoArbusto(r, corFlor) {
  const partes = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.IcosahedronGeometry(0.38 + r() * 0.22, 1);
    g.scale(1, 0.85, 1);
    g.translate((r() - 0.5) * 0.8, 0.32 + r() * 0.25, (r() - 0.5) * 0.8);
    cores(g, (c) => c.setRGB(0.18 + r() * 0.06, 0.38 + r() * 0.1, 0.18));
    partes.push(g);
  }
  if (corFlor) for (let i = 0; i < 14; i++) {
    const g = new THREE.IcosahedronGeometry(0.09, 0);
    const a = r() * Math.PI * 2;
    g.translate(Math.cos(a) * (0.5 + r() * 0.4), 0.5 + r() * 0.6, Math.sin(a) * (0.5 + r() * 0.4));
    cores(g, (c) => c.set(corFlor));
    partes.push(g);
  }
  return fundir(partes);
}

function geoCostela(r) {
  // costela-de-adão: folhas grandes recortadas (aproximadas por discos com furos de cor)
  const partes = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.CircleGeometry(0.45, 10, 0, Math.PI * 1.7);
    g.rotateX(-Math.PI / 2 + 0.5);
    g.translate(0, 0, 0.55);
    g.rotateY((i / 6) * Math.PI * 2 + r());
    g.translate(0, 0.5 + r() * 0.5, 0);
    cores(g, (c) => c.setRGB(0.12, 0.36 + r() * 0.06, 0.16));
    partes.push(g);
    const caule = new THREE.CylinderGeometry(0.02, 0.025, 0.9, 4);
    caule.translate(0, 0.45, 0);
    caule.rotateZ(0.4);
    caule.rotateY((i / 6) * Math.PI * 2 + 1.5);
    cores(caule, (c) => c.setRGB(0.25, 0.42, 0.2));
    partes.push(caule);
  }
  return fundir(partes);
}

function geoTufo(r) {
  // touceira de capim: folhas finas, arqueadas, base escura e ponta clara
  const partes = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const alt = 0.28 + r() * 0.32;
    const g = new THREE.PlaneGeometry(0.05, alt, 1, 3);
    g.translate(0, alt / 2, 0);
    const p = g.attributes.position;
    const curva = 0.08 + r() * 0.14;
    for (let k = 0; k < p.count; k++) {
      const t = p.getY(k) / alt;
      p.setX(k, p.getX(k) * (1 - t * 0.9));
      p.setZ(k, t * t * curva);
    }
    g.rotateY((i / n) * Math.PI * 2 + r() * 0.6);
    g.translate((r() - 0.5) * 0.18, 0, (r() - 0.5) * 0.18);
    const seco = r() < 0.25;
    cores(g, (c, x, y) => {
      const t = Math.min(1, y / 0.5);
      if (seco) c.setRGB(0.42 + t * 0.35, 0.4 + t * 0.28, 0.2 + t * 0.1);
      else c.setRGB(0.2 + t * 0.32, 0.36 + t * 0.32, 0.14 + t * 0.08);
    });
    partes.push(g);
  }
  return fundir(partes);
}

function geoRocha(r) {
  // deformação contínua (mesma posição → mesmo deslocamento), sem rachar as faces
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position;
  const o = r() * 100;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.82 + 0.28 * (Math.sin(x * 2.1 + o) * Math.sin(y * 2.7 + o * 0.7) * Math.sin(z * 1.9 + o * 1.3) * 0.5 + 0.5)
      + 0.08 * Math.sin(x * 5.3 + z * 4.1 + o);
    p.setXYZ(i, x * k, Math.max(-0.35, y) * k * 0.72, z * k);
  }
  g.computeVertexNormals();
  cores(g, (c, x, y) => c.setRGB(0.52 + y * 0.1, 0.49 + y * 0.09, 0.44 + y * 0.06));
  return limpar(g);
}

// ---------- instanciador ----------
class Lote {
  constructor(cena, geo, mat, max) {
    this.malha = new THREE.InstancedMesh(geo, mat, max);
    this.malha.count = 0;
    this.malha.castShadow = true;
    this.malha.receiveShadow = true;
    cena.add(this.malha);
  }
  por(x, y, z, ry, s, sy = s, rx = 0, rz = 0) {
    const m = this.malha;
    if (m.count >= m.instanceMatrix.count) return;
    _q.setFromEuler(_e.set(rx, ry, rz));
    _m.compose(_p.set(x, y, z), _q, _s.set(s, sy, s));
    m.setMatrixAt(m.count++, _m);
    m.instanceMatrix.needsUpdate = true;
  }
  fechar() { this.malha.computeBoundingSphere(); }
}

export class Vegetacao {
  constructor(cena) {
    this.cena = cena;
    const r = (this.r = criarAleatorio(2024));
    const tf = folhaPalmeira();
    this.mats = {
      tronco: material({ vertexColors: true, roughness: 0.95, borda: 0.4, vento: 0.04, alturaVento: 8 }),
      palma: material({ map: tf, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, borda: 0.7, vento: 0.22, alturaVento: 8 }),
      copa: material({ vertexColors: true, roughness: 0.85, borda: 0.9, vento: 0.08, alturaVento: 5, map: folhagem() }),
      planta: material({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, borda: 0.7, vento: 0.08, alturaVento: 2 }),
      moita: material({ vertexColors: true, roughness: 0.85, borda: 0.9, vento: 0.04, alturaVento: 1.5, map: folhagem() }),
      capim: material({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, borda: 0.4, vento: 0.12, alturaVento: 0.5 }),
      rocha: material({ vertexColors: true, roughness: 0.95, flatShading: true, borda: 0.5 }),
    };
    this.lotes = {};
    // variações de coqueiro
    this.coqueiros = [0, 1, 2].map(() => {
      const g = geoCoqueiro(r);
      return { tronco: new Lote(cena, g.tronco, this.mats.tronco, 40), folhas: new Lote(cena, g.folhas, this.mats.palma, 40) };
    });
    this.copas = {};
    for (const tipo of ['mangueira', 'flamboyant', 'ipe-rosa', 'ipe-amarelo', 'cajueiro']) {
      this.copas[tipo] = [0, 1].map(() => {
        const g = geoCopa(r, tipo);
        return { tronco: new Lote(cena, g.tronco, this.mats.tronco, 40), copa: new Lote(cena, g.copa, this.mats.copa, 40) };
      });
    }
    this.baixas = {
      bananeira: new Lote(cena, geoBananeira(r), this.mats.planta, 40),
      bromeliaV: new Lote(cena, geoBromelia(r, '#d2443a'), this.mats.planta, 120),
      bromeliaL: new Lote(cena, geoBromelia(r, '#f0a030'), this.mats.planta, 120),
      arbusto: new Lote(cena, geoArbusto(r, null), this.mats.moita, 150),
      hibisco: new Lote(cena, geoArbusto(r, '#d8333f'), this.mats.moita, 120),
      buganvilia: new Lote(cena, geoArbusto(r, '#c2307a'), this.mats.moita, 120),
      costela: new Lote(cena, geoCostela(r), this.mats.planta, 80),
      tufo: new Lote(cena, geoTufo(r), this.mats.capim, 7000),
      rocha: new Lote(cena, geoRocha(r), this.mats.rocha, 260),
    };
    this.baixas.tufo.malha.castShadow = false;
  }

  coqueiro(x, z, colisao, s = 1) {
    const v = this.coqueiros[Math.floor(this.r() * 3)];
    const y = altura(x, z) - 0.15;
    const ry = this.r() * Math.PI * 2;
    v.tronco.por(x, y, z, ry, s);
    v.folhas.por(x, y, z, ry, s);
    colisao && colisao.circulo(x, z, 0.35 * s);
  }

  arvore(tipo, x, z, colisao, s = 1) {
    const v = this.copas[tipo][Math.floor(this.r() * 2)];
    const y = altura(x, z) - 0.1;
    const ry = this.r() * Math.PI * 2;
    v.tronco.por(x, y, z, ry, s);
    v.copa.por(x, y, z, ry, s);
    colisao && colisao.circulo(x, z, 0.45 * s);
  }

  planta(tipo, x, z, s = 1, y = null) {
    if (y === null && (tipo === 'tufo' || tipo === 'arbusto' || tipo === 'hibisco') && pesoAreia(x, z) > 0.45) return;
    const yy = y ?? altura(x, z);
    this.baixas[tipo].por(x, yy, z, this.r() * Math.PI * 2, s);
  }

  rocha(x, z, s = 1, colisao = null, y = null) {
    const yy = y ?? altura(x, z);
    const r = this.r;
    this.baixas.rocha.por(x, yy + s * 0.1, z, r() * 6, s, s * (0.7 + r() * 0.5), r() * 0.3, r() * 0.3);
    if (colisao && s > 0.6) colisao.circulo(x, z, s * 0.85, { topoCam: yy + s * 0.85 });
  }

  fechar() {
    const todos = [...this.coqueiros.flatMap((v) => [v.tronco, v.folhas]), ...Object.values(this.copas).flat().flatMap((v) => [v.tronco, v.copa]), ...Object.values(this.baixas)];
    for (const l of todos) l.fechar();
  }
}
