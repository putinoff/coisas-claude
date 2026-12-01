// Construtor: acumula peças (caixas, cilindros, geometrias) por material e funde tudo
// em poucas malhas no final — a vila inteira sai em meia dúzia de chamadas de desenho.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { material, lampadaInstancias, UNI } from './materiais.js';
import * as TX from './texturas.js';

let MATS = null;
export function materiais() {
  if (MATS) return MATS;
  const tile = (t, r = 1) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(r, r); return c; };
  MATS = {
    reboco: material({ map: TX.reboco(), vertexColors: true, roughness: 0.92, borda: 0.6 }),
    liso: material({ vertexColors: true, roughness: 0.75, borda: 0.6 }),
    brilho: material({ vertexColors: true, roughness: 0.3, metalness: 0.4, borda: 0.4 }),
    telha: material({ map: TX.telha(), vertexColors: true, roughness: 0.85, borda: 0.5 }),
    madeira: material({ map: TX.madeira(), vertexColors: true, roughness: 0.8, borda: 0.5 }),
    azulejo: material({ map: TX.azulejo(), vertexColors: true, roughness: 0.3, borda: 0.4 }),
    pedra: material({ map: TX.paralelepipedo(), vertexColors: true, roughness: 0.95, borda: 0.3 }),
    portuguesa: material({ map: TX.pedraPortuguesa(), vertexColors: true, roughness: 0.9, borda: 0.2 }),
    palha: material({ map: TX.palha(), vertexColors: true, roughness: 0.95, borda: 0.6 }),
    tecido: material({ vertexColors: true, roughness: 0.95, borda: 0.8, side: THREE.DoubleSide }),
    folha: material({ vertexColors: true, roughness: 0.8, borda: 0.8, vento: 0.06, alturaVento: 3 }),
    vidro: lampadaInstancias(2.4),
    chita: material({ map: tile(TX.chita('#b8312b', 5), 1), vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, borda: 0.6 }),
    listras: material({ map: TX.listras(), vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, borda: 0.6 }),
    listrasVerde: material({ map: TX.listras('#f3ead8', '#2f6b52'), vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, borda: 0.6 }),
    listrasAzul: material({ map: TX.listras('#f3ead8', '#2f5a8f'), vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, borda: 0.6 }),
  };
  MATS.vidro.vertexColors = true;
  MATS.vidro.userData.dia = 0.3;
  MATS.vidro.userData.noite = 1.25;
  return MATS;
}

const _cor = new THREE.Color();
function colorir(geo, cor) {
  _cor.set(cor);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = _cor.r; arr[i * 3 + 1] = _cor.g; arr[i * 3 + 2] = _cor.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}

function escalarUV(geo, su, sv) {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
}

// caixa com UVs proporcionais ao tamanho de cada face (texturas não esticam)
function caixaUV(w, h, d, escala) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (!escala) return g;
  const uv = g.attributes.uv;
  // ordem das faces: +x, -x, +y, -y, +z, -z (4 vértices cada)
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, uv.getX(i) * dims[f][0] / escala, uv.getY(i) * dims[f][1] / escala);
  }
  return g;
}

export class Construtor {
  constructor() {
    this.grupos = new Map();
    this.base = new THREE.Matrix4();
    this.pilha = [];
    this.sombra = true;
    this.mats = materiais();
  }

  // define o "cursor" (origem local) — tudo depois disso é relativo
  em(x, y, z, rotY = 0, fn) {
    const anterior = this.base.clone();
    const m = new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y, z);
    this.base = anterior.clone().multiply(m);
    fn();
    this.base = anterior;
  }

  adicionar(mat, geo, cor = 0xffffff, matriz = null) {
    colorir(geo, cor);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.uv) {
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    }
    const g = geo.index ? geo.toNonIndexed() : geo;
    const m = this.base.clone();
    if (matriz) m.multiply(matriz);
    g.applyMatrix4(m);
    if (!this.grupos.has(mat)) this.grupos.set(mat, []);
    this.grupos.get(mat).push(g);
    return g;
  }

  // caixa com a BASE em (x,y,z)
  caixa(mat, cor, w, h, d, x, y, z, rot = 0, escalaUV = 1.5) {
    const g = caixaUV(w, h, d, escalaUV);
    const m = new THREE.Matrix4().makeRotationY(rot).setPosition(x, y + h / 2, z);
    return this.adicionar(mat, g, cor, m);
  }

  cilindro(mat, cor, rTopo, rBase, h, x, y, z, segs = 12, aberto = false) {
    const g = new THREE.CylinderGeometry(rTopo, rBase, h, segs, 1, aberto);
    escalarUV(g, Math.max(1, rBase * 3), h / 1.5);
    return this.adicionar(mat, g, cor, new THREE.Matrix4().makeTranslation(x, y + h / 2, z));
  }

  esfera(mat, cor, r, x, y, z, sx = 1, sy = 1, sz = 1, segs = 10) {
    const g = new THREE.SphereGeometry(r, segs, Math.max(6, segs * 0.7 | 0));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
    return this.adicionar(mat, g, cor, m);
  }

  geo(mat, cor, geometria, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      typeof s === 'number' ? new THREE.Vector3(s, s, s) : s
    );
    return this.adicionar(mat, geometria, cor, m);
  }

  // telhado de duas águas com beiral. Cumeeira ao longo do eixo x local; base do telhado em y.
  telhado(cor, w, d, alt, x, y, z, rot = 0, beiral = 0.45, corOitao = 0xf3ead8) {
    const W = w + beiral * 2;
    const meio = d / 2 + beiral;
    const incl = Math.atan2(alt, d / 2);
    const comp = meio / Math.cos(incl);
    const baseM = new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z);
    for (const lado of [1, -1]) {
      const g = caixaUV(W, 0.14, comp, 0);
      escalarUV(g, W / 1.4, comp / 1.4);
      const m = baseM.clone()
        .multiply(new THREE.Matrix4().makeTranslation(0, alt - Math.tan(incl) * meio / 2 + 0.07, lado * meio / 2))
        .multiply(new THREE.Matrix4().makeRotationX(lado * incl));
      this.adicionar(materiais().telha, g, cor, m);
    }
    const s = new THREE.Shape();
    s.moveTo(-d / 2, 0); s.lineTo(0, alt); s.lineTo(d / 2, 0); s.lineTo(-d / 2, 0);
    const tri = new THREE.ExtrudeGeometry(s, { depth: w - 0.04, bevelEnabled: false });
    tri.translate(0, 0, -(w - 0.04) / 2);
    tri.rotateY(Math.PI / 2);
    return this.adicionar(materiais().reboco, tri, corOitao, baseM.clone());
  }

  // telhado de quatro águas (pirâmide alongada) — quiosques, torres
  piramide(mat, cor, raio, alt, x, y, z, lados = 4, rot = Math.PI / 4) {
    const g = new THREE.ConeGeometry(raio, alt, lados, 1);
    g.rotateY(rot);
    escalarUV(g, raio * 2, alt);
    return this.adicionar(mat, g, cor, new THREE.Matrix4().makeTranslation(x, y + alt / 2, z));
  }

  finalizar(cena, nome = 'construcao') {
    const malhas = [];
    for (const [mat, lista] of this.grupos) {
      const geo = mergeGeometries(lista);
      if (!geo) continue;
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = this.sombra && mat !== MATS?.vidro;
      m.receiveShadow = true;
      m.name = nome;
      cena.add(m);
      malhas.push(m);
    }
    this.grupos.clear();
    return malhas;
  }
}

export { UNI };
