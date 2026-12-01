// Modelagem dos personagens: corpo articulado, rosto expressivo, cabelos e roupas.
// Proporção estilizada (cabeça grande, ~4,4 cabeças de altura), feita peça por peça.
// Os cabelos são milhares de cachinhos fundidos numa malha só (leve para a placa de vídeo).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { material } from '../mundo/materiais.js';
import { chita, linho } from '../mundo/texturas.js';
import { criarAleatorio } from '../nucleo/util.js';
import { fundirFilhos } from '../nucleo/fundir.js';
import { geoTorsoAtletico, geoVestir, recortarRegata, geoMembro, criarCorrente, cruz, coracao } from './anatomia.js';

const G = {
  esfera: new THREE.SphereGeometry(1, 28, 20),
  esferaBaixa: new THREE.SphereGeometry(1, 12, 9),
  capsula: new THREE.CapsuleGeometry(1, 1, 6, 14),
};
const C = 0.17; // centro do crânio dentro do grupo da cabeça

let texFios = null;
function fios() {
  if (texFios) return texFios;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const r = criarAleatorio(4);
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    const x = r() * 128, v = 140 + r() * 115;
    ctx.strokeStyle = `rgba(${v},${v},${v},0.6)`;
    ctx.lineWidth = 0.6 + r() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (r() - 0.5) * 8, 40, x + (r() - 0.5) * 8, 90, x + (r() - 0.5) * 6, 128);
    ctx.stroke();
  }
  texFios = new THREE.CanvasTexture(c);
  texFios.wrapS = texFios.wrapT = THREE.RepeatWrapping;
  texFios.repeat.set(4, 2);
  texFios.colorSpace = THREE.SRGBColorSpace;
  return texFios;
}

function malha(geo, mat, sx = 1, sy = sx, sz = sx) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  return m;
}

function membro(comprimento, raio, mat, raio2 = raio) {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(raio, raio2, comprimento, 14, 1);
  geo.translate(0, -comprimento / 2, 0);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  g.add(m);
  g.add(malha(G.esfera, mat, raio));
  const ponta = malha(G.esfera, mat, raio2);
  ponta.position.y = -comprimento;
  g.add(ponta);
  return g;
}

function torno(perfil, mat, segs = 24) {
  const geo = new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), segs);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

const AJUSTES = {
    oval: { queixo: 0.74, maca: 1.0, alto: 1.08, largura: 0.97 },
    redondo: { queixo: 0.8, maca: 1.05, alto: 1.04, largura: 1.02 },
    quadrado: { queixo: 0.84, maca: 0.99, alto: 1.09, largura: 0.97 },
    coracao: { queixo: 0.66, maca: 1.05, alto: 1.06, largura: 0.99 },
};
// profundidade (z) da superfície do rosto em (x, y relativo ao centro do crânio)
function zRosto(formato, x, y) {
  const aj = AJUSTES[formato] || AJUSTES.oval;
  const y0 = y / aj.alto;
  const t = y0 / 0.17;
  let k = 1;
  if (t < 0) {
    const s = formato === 'quadrado' ? Math.pow(-t, 2.4) : Math.pow(-t, 1.5);
    k = 1 + (aj.queixo - 1) * s;
  } else if (t < 0.4) k = aj.maca;
  const x0 = x / (k * aj.largura);
  let z = Math.sqrt(Math.max(0, 0.0289 - x0 * x0 - y0 * y0)) * k;
  if (z > 0.1) z = 0.1 + (z - 0.1) * 0.82;
  return z;
}

function geoCabeca(formato) {
  const geo = new THREE.SphereGeometry(0.17, 40, 30);
  const p = geo.attributes.position;
  const aj = {
    oval: { queixo: 0.74, maca: 1.0, alto: 1.08, largura: 0.97 },
    redondo: { queixo: 0.8, maca: 1.05, alto: 1.04, largura: 1.02 },
    quadrado: { queixo: 0.84, maca: 0.99, alto: 1.09, largura: 0.97 },
    coracao: { queixo: 0.66, maca: 1.05, alto: 1.06, largura: 0.99 },
  }[formato] || { queixo: 0.78, maca: 1, alto: 1.06, largura: 1 };
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const t = y / 0.17;
    let k = 1;
    if (t < 0) {
      const s = formato === 'quadrado' ? Math.pow(-t, 2.4) : Math.pow(-t, 1.5);
      k = 1 + (aj.queixo - 1) * s;
      if (z > 0) y -= 0.014 * Math.pow(-t, 1.5);
    } else if (t < 0.4) k = aj.maca;
    x *= k * aj.largura;
    z *= k * (z > 0 ? 1.0 : 1.04);
    y *= aj.alto;
    if (z > 0.1) z = 0.1 + (z - 0.1) * 0.82;
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------- utilidades para fundir peças de cabelo ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
function peca(geo, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, cor = null) {
  const g = geo.clone();
  _q.setFromEuler(_e.set(rx, ry, rz));
  _m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz));
  g.applyMatrix4(_m);
  pintar(g, cor);
  return g;
}
// cor por vértice (para o degradê raiz → pontas)
function pintar(g, cor, fn = null) {
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  const c = new THREE.Color(cor || 0xffffff);
  for (let i = 0; i < n; i++) {
    const cc = fn ? fn(g.attributes.position.getY(i), i) : c;
    arr[i * 3] = cc.r; arr[i * 3 + 1] = cc.g; arr[i * 3 + 2] = cc.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

// um cacho espiral (molinha) descendo a partir de "inicio"
function cacho(inicio, dir, comp, raioHel, voltas, espessura, fase, abre = 1.4) {
  const pts = [];
  const N = Math.max(12, Math.round(voltas * 8));
  const d = dir.clone().normalize();
  const n1 = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 0, 1));
  if (n1.lengthSq() < 0.01) n1.set(1, 0, 0);
  n1.normalize();
  const n2 = new THREE.Vector3().crossVectors(d, n1).normalize();
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = fase + t * voltas * Math.PI * 2;
    const r = raioHel * (0.5 + t * abre);
    const p = inicio.clone().addScaledVector(d, comp * t)
      .addScaledVector(n1, Math.cos(a) * r).addScaledVector(n2, Math.sin(a) * r);
    pts.push(p);
  }
  const curva = new THREE.CatmullRomCurve3(pts);
  // segmentos suficientes para a espiral parecer redonda, sem desperdício
  return new THREE.TubeGeometry(curva, Math.max(8, Math.round(voltas * 6)), espessura, espessura < 0.007 ? 4 : 5, false);
}

export class Boneco {
  constructor(cfg) {
    this.raiz = new THREE.Group();
    this.raiz.name = cfg.nome;
    this.montar(cfg);
  }

  limpar() {
    if (!this.corpo) return;
    this.raiz.remove(this.corpo);
    this.corpo.traverse((o) => {
      if (o.isMesh && o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose();
      if (o.isMesh && o.material && o.material.map && o.material.map.userData.clone) o.material.map.dispose();
    });
  }

  montar(cfg) {
    this.limpar();
    this.cfg = cfg;
    const fem = cfg.roupa === 'vestido';
    const larg = { magro: 0.92, medio: 1.0, forte: 1.12 }[cfg.corpo] || 1;

    const mPele = material({ color: cfg.pele, roughness: 0.58, borda: 1.3 });
    const mPeleEsc = material({ color: new THREE.Color(cfg.pele).multiplyScalar(0.84), roughness: 0.65, borda: 1 });
    this.corCabelo = new THREE.Color(cfg.cabeloCor);
    const curtoCacheado = cfg.cabeloEstilo === 'cacheado-degrade' || cfg.cabeloEstilo === 'cacheado';
    const mCabelo = material({ color: 0xffffff, vertexColors: true, roughness: curtoCacheado ? 0.82 : 0.62, map: curtoCacheado ? null : fios(), borda: curtoCacheado ? 0.7 : 1.4 });
    const mCabeloLiso = material({ color: cfg.cabeloCor, roughness: 0.5, borda: 1.2 });
    const mCalcado = material({ color: cfg.calcado, roughness: 0.7 });
    const mPrata = material({ color: 0xe6e8ee, roughness: 0.22, metalness: 1, borda: 0.4 });
    let mRoupa, mRoupa2;
    if (fem) {
      const t = chita(cfg.roupaCor, 2).clone();
      t.needsUpdate = true;
      t.userData.clone = true;
      t.repeat.set(2, 1.2);
      mRoupa = material({ map: t, roughness: 0.85, borda: 0.9 });
      mRoupa2 = mRoupa;
    } else if (cfg.roupa === 'regata') {
      mRoupa = material({ color: cfg.roupaCor, roughness: 0.88, borda: 1.1 });
      mRoupa2 = material({ color: cfg.roupaCor2, roughness: 0.95, borda: 0.8 });
    } else {
      const t = linho(cfg.roupaCor, 'rgba(230,190,110,0.55)').clone();
      t.needsUpdate = true;
      t.userData.clone = true;
      t.repeat.set(3, 2);
      mRoupa = material({ map: t, roughness: 0.9, borda: 1.1 });
      mRoupa2 = material({ color: cfg.roupaCor2, roughness: 0.9, borda: 0.8 });
    }
    this.mats = { mPele, mCabelo, mRoupa };
    const atl = cfg.fisico === 'atletico';

    const corpo = (this.corpo = new THREE.Group());
    corpo.scale.setScalar(cfg.altura / 1.6);
    this.raiz.add(corpo);
    const J = (this.j = {});

    // ---- quadril e pernas ----
    J.quadril = new THREE.Group();
    J.quadril.position.y = 0.74;
    corpo.add(J.quadril);
    const pelve = atl
      ? torno([[0.001, -0.1], [0.09, -0.1], [0.126, -0.06], [0.128, -0.02], [0.118, 0.015], [0.001, 0.015]], mRoupa2)
      : torno([[0.001, -0.1], [0.09, -0.1], [0.13, -0.06], [0.136 * (fem ? 1.05 : 1), 0.0], [0.13, 0.05], [0.001, 0.05]], fem ? mPele : mRoupa2);
    pelve.scale.set(larg * (atl ? 1.02 : 1.08), 1, atl ? 0.8 : 0.82);
    J.quadril.add(pelve);
    if (atl) {
      // cordão do moletom aparecendo abaixo da regata
      const mCordao = material({ color: 0xd9d4cc, roughness: 0.9 });
      for (const l of [1, -1]) {
        const c = malha(new THREE.CylinderGeometry(0.0032, 0.0032, 0.07, 5), mCordao);
        c.position.set(0.012 * l, -0.085, 0.113);
        c.rotation.z = 0.12 * l;
        c.rotation.x = -0.12;
        J.quadril.add(c);
        const ponta = malha(G.esferaBaixa, mCordao, 0.005, 0.008, 0.005);
        ponta.position.set(0.016 * l, -0.122, 0.117);
        J.quadril.add(ponta);
      }
    }

    for (const lado of [1, -1]) {
      const s = lado > 0 ? 'E' : 'D';
      const coxa = new THREE.Group();
      coxa.position.set(0.085 * lado * larg, -0.03, 0);
      J.quadril.add(coxa);
      if (atl) {
        // bermuda de moletom solta até o joelho
        const bm = new THREE.Mesh(geoMembro([[0.001, 0.04], [0.07, 0.03], [0.076, -0.05], [0.075, -0.2], [0.077, -0.3], [0.079, -0.335], [0.001, -0.34]]), mRoupa2);
        bm.castShadow = true;
        coxa.add(bm);
      } else {
        coxa.add(membro(0.34, 0.072 * larg, fem ? mPele : mRoupa2, 0.058 * larg));
      }
      if (!fem && !atl) {
        const barra = malha(new THREE.CylinderGeometry(0.073 * larg, 0.08 * larg, 0.1, 14), mRoupa2);
        barra.position.y = -0.28;
        coxa.add(barra);
      }
      const joelho = new THREE.Group();
      joelho.position.y = -0.36;
      coxa.add(joelho);
      if (atl) {
        const canela = new THREE.Mesh(geoMembro([[0.001, 0.03], [0.05, 0.02], [0.053, -0.04], [0.048, -0.12], [0.039, -0.21], [0.033, -0.29], [0.034, -0.32], [0.001, -0.33]], { tras: [[0.012, -0.08, 0.05]], fora: [[0.003, -0.08, 0.05]] }), mPele);
        canela.castShadow = true;
        joelho.add(canela);
      } else {
        joelho.add(membro(0.31, 0.052 * larg, mPele, 0.037));
      }
      const pe = new THREE.Group();
      pe.position.y = -0.33;
      joelho.add(pe);
      if (fem) {
        const sola = malha(G.esfera, mCalcado, 0.045, 0.012, 0.09);
        sola.position.set(0, -0.032, 0.04);
        pe.add(sola);
        const pePele = malha(G.esfera, mPele, 0.037, 0.024, 0.075);
        pePele.position.set(0, -0.008, 0.045);
        pe.add(pePele);
        const tira = malha(new THREE.TorusGeometry(0.036, 0.007, 6, 16, Math.PI), mCalcado);
        tira.position.set(0, -0.01, 0.065);
        pe.add(tira);
      } else {
        const tenis = malha(G.esfera, mCalcado, 0.05, 0.042, 0.097);
        tenis.position.set(0, -0.01, 0.045);
        pe.add(tenis);
        const sola = malha(G.esfera, material({ color: 0xd8cfc0, roughness: 0.9 }), 0.053, 0.014, 0.1);
        sola.position.set(0, -0.04, 0.045);
        pe.add(sola);
      }
      J['coxa' + s] = coxa;
      J['joelho' + s] = joelho;
      J['pe' + s] = pe;
    }

    if (fem) {
      const saia = new THREE.Group();
      saia.position.y = 0.06;
      J.quadril.add(saia);
      const malhaSaia = torno([[0.13, 0.0], [0.17, -0.1], [0.215, -0.24], [0.25, -0.36], [0.262, -0.4], [0.245, -0.405]], mRoupa, 32);
      malhaSaia.material = mRoupa.clone();
      malhaSaia.material.side = THREE.DoubleSide;
      malhaSaia.scale.set(larg, 1, 0.9);
      saia.add(malhaSaia);
      J.saia = saia;
    }

    // ---- tronco ----
    J.tronco = new THREE.Group();
    J.tronco.position.y = 0.03;
    J.quadril.add(J.tronco);
    if (fem) {
      // corpo em pele + corpete tomara-que-caia por cima
      const perfilPele = [[0.001, 0], [0.118, 0.0], [0.11, 0.08], [0.122, 0.18], [0.14, 0.27], [0.138, 0.34], [0.118, 0.41], [0.07, 0.45], [0.001, 0.46]];
      const pele = torno(perfilPele, mPele, 28);
      pele.scale.set(1.16 * larg, 1, 0.8);
      pele.userData.corpoBase = true;
      J.tronco.add(pele);
      const corpete = torno([[0.124, -0.01], [0.117, 0.08], [0.129, 0.18], [0.147, 0.27], [0.146, 0.335], [0.138, 0.345]], mRoupa, 28);
      corpete.material = mRoupa.clone();
      corpete.material.side = THREE.DoubleSide;
      corpete.scale.set(1.16 * larg, 1, 0.82);
      corpete.userData.corpoBase = true;
      J.tronco.add(corpete);
      const barra = malha(new THREE.TorusGeometry(0.142, 0.008, 6, 32), mRoupa);
      barra.rotation.x = Math.PI / 2;
      barra.scale.set(1.16 * larg, 0.82, 1);
      barra.position.y = 0.34;
      J.tronco.add(barra);
      const laco = malha(new THREE.TorusGeometry(0.118, 0.01, 6, 30), material({ color: 0x8e2a2e, roughness: 0.6 }));
      laco.rotation.x = Math.PI / 2;
      laco.scale.set(1.17 * larg, 0.83, 1);
      laco.position.y = 0.05;
      J.tronco.add(laco);
    } else if (atl) {
      // tronco esculpido + regata vestindo o corpo
      const geoPele = geoTorsoAtletico(larg);
      const pele = new THREE.Mesh(geoPele, mPele);
      pele.castShadow = true;
      pele.userData.corpoBase = true;
      J.tronco.add(pele);
      // a regata é a própria pele "inflada" 5 mm; decote e cavas são recortados por pixel (bordas lisas)
      const roupa = new THREE.Mesh(geoVestir(geoPele, 0.0055, (x, y) => y < 0.47), mRoupa);
      roupa.material = mRoupa.clone();
      roupa.material.side = THREE.DoubleSide;
      if (cfg.roupa === 'regata') recortarRegata(roupa.material);
      roupa.castShadow = true;
      roupa.userData.corpoBase = true;
      J.tronco.add(roupa);
    } else {
      const perfilTronco = [[0.001, -0.07], [0.145, -0.07], [0.142, 0.0], [0.14, 0.1], [0.152, 0.22], [0.162, 0.33], [0.15, 0.4], [0.09, 0.45], [0.001, 0.46]];
      const peito = torno(perfilTronco, mRoupa, 28);
      peito.scale.set(1.16 * larg, 1, 0.8);
      peito.userData.corpoBase = true;
      J.tronco.add(peito);
      for (const l of [1, -1]) {
        const gola = malha(new THREE.BoxGeometry(0.075, 0.012, 0.05), mRoupa);
        gola.position.set(0.045 * l, 0.43, 0.07);
        gola.rotation.set(-0.5, 0, 0.55 * l);
        J.tronco.add(gola);
      }
      const v = malha(G.esfera, mPele, 0.045, 0.06, 0.02);
      v.position.set(0, 0.41, 0.1);
      J.tronco.add(v);
      const mBotao = material({ color: 0xe9dcc0, roughness: 0.4 });
      for (let i = 0; i < 3; i++) {
        const b = malha(G.esferaBaixa, mBotao, 0.008);
        b.position.set(0, 0.32 - i * 0.1, 0.123);
        J.tronco.add(b);
      }
    }

    // ---- braços ----
    for (const lado of [1, -1]) {
      const s = lado > 0 ? 'E' : 'D';
      const ombro = new THREE.Group();
      ombro.position.set((atl ? 0.2 : 0.185) * lado * larg, atl ? 0.385 : 0.39, 0);
      J.tronco.add(ombro);
      if (atl) {
        // deltoide + bíceps/tríceps
        const delt = malha(G.esfera, mPele, 0.062 * larg, 0.088, 0.06);
        delt.position.set(-0.004 * lado, -0.03, 0);
        delt.rotation.z = 0.15 * lado;
        ombro.add(delt);
        const braco = new THREE.Mesh(geoMembro([[0.001, 0.02], [0.057, 0.01], [0.062, -0.04], [0.06, -0.11], [0.053, -0.18], [0.044, -0.24], [0.041, -0.265], [0.001, -0.28]], { frente: [[0.014, -0.12, 0.055]], tras: [[0.01, -0.08, 0.06]] }), mPele);
        braco.castShadow = true;
        ombro.add(braco);
      } else {
        ombro.add(membro(0.26, 0.048 * larg, mPele, 0.04));
      }
      if (!fem && !atl) {
        const manga = malha(new THREE.CylinderGeometry(0.068 * larg, 0.064 * larg, 0.15, 14), mRoupa);
        manga.position.y = -0.06;
        ombro.add(manga);
        ombro.add(malha(G.esfera, mRoupa, 0.07 * larg));
      }
      const cotovelo = new THREE.Group();
      cotovelo.position.y = -0.26;
      ombro.add(cotovelo);
      if (atl) {
        const ante = new THREE.Mesh(geoMembro([[0.001, 0.025], [0.042, 0.015], [0.05, -0.035], [0.046, -0.08], [0.036, -0.15], [0.03, -0.205], [0.029, -0.225], [0.001, -0.235]], { frente: [[0.006, -0.04, 0.04]], fora: [[0.005, -0.04, 0.04]] }), mPele);
        ante.castShadow = true;
        cotovelo.add(ante);
      } else {
        cotovelo.add(membro(0.22, 0.04, mPele, 0.033));
      }
      const mao = new THREE.Group();
      mao.position.y = -0.25;
      cotovelo.add(mao);
      mao.add(malha(G.esfera, mPele, 0.042, 0.052, 0.03));
      const dedao = malha(G.esfera, mPele, 0.015, 0.03, 0.015);
      dedao.position.set(-0.03 * lado, 0.01, 0.02);
      dedao.rotation.z = 0.5 * lado;
      mao.add(dedao);
      if (lado < 0) {
        // fitinhas do Bonfim no pulso (um toque de Bahia nos dois)
        [0xd2443a, 0xf0c56a, 0x2c9c94].forEach((cor, i) => {
          const f = malha(new THREE.TorusGeometry(0.036, 0.005, 5, 18), material({ color: cor, roughness: 0.7 }));
          f.rotation.x = Math.PI / 2;
          f.position.y = -0.17 - i * 0.012;
          cotovelo.add(f);
        });
      }
      J['ombro' + s] = ombro;
      J['cotovelo' + s] = cotovelo;
      J['mao' + s] = mao;
    }

    // ---- pescoço e cabeça ----
    J.pescoco = new THREE.Group();
    J.pescoco.position.y = 0.44;
    J.tronco.add(J.pescoco);
    const pesc = membro(0.08, fem ? 0.047 : atl ? 0.058 : 0.054, mPele, fem ? 0.046 : atl ? 0.056 : 0.052).rotateX(Math.PI);
    pesc.traverse((o) => { if (o.isMesh) o.userData.corpoBase = true; });
    J.pescoco.add(pesc);
    J.cabeca = new THREE.Group();
    J.cabeca.position.y = 0.07;
    J.pescoco.add(J.cabeca);
    const cranio = new THREE.Mesh(geoCabeca(cfg.rosto), mPele);
    cranio.position.y = C;
    cranio.castShadow = true;
    J.cabeca.add(cranio);
    this.montarRosto(cfg, fem, mPele, mPeleEsc, mPrata, mCabeloLiso);
    this.montarCabelo(cfg, mCabelo, mCabeloLiso);
    if (cfg.oculos) this.montarOculos();
    if (cfg.acessorio === 'coracao') this.montarFlor();
    this.bone = this.montarBone(cfg);
    this.bone.visible = !!cfg.bone;
    this.gorro = this.montarGorro();
    this.gorro.visible = !!cfg.gorro;
    if (this.cabeloTopo) this.cabeloTopo.visible = !cfg.gorro && !cfg.bone;
    this.montarColares(cfg, mPrata);
    corpo.traverse((o) => { if (o.isMesh && !o.userData.semSombra) o.castShadow = true; });
    // peças do rosto miúdas não precisam projetar sombra
    for (const o of this.rosto.olhos) o.traverse((m) => { if (m.isMesh) m.castShadow = false; });
    for (const m of [this.rosto.aberta, this.rosto.fenda, this.rosto.labioInf, ...this.rosto.sobrancelhas, this.cabeloTopo].filter(Boolean)) m.userData.manter = true;
    fundirFilhos(corpo);
  }

  // correntes assentadas na superfície do corpo (raios contra pele/roupa/pescoço)
  montarColares(cfg, mPrata) {
    const J = this.j;
    const alvos = [];
    J.tronco.traverse((o) => { if (o.isMesh && o.userData.corpoBase) alvos.push(o); });
    if (!alvos.length) return;
    const mBrilho = material({ color: 0xdfe3ea, roughness: 0.26, metalness: 0.55, emissive: 0x2a2c31, borda: 0.9 });
    if (cfg.acessorio === 'corrente') {
      // corrente grossa (cubana) rente ao pescoço + corrente fina com crucifixo
      criarCorrente(J.tronco, alvos, mBrilho, { yFrente: 0.415, yTras: 0.462, curva: 1.4, raioElo: 0.0062, fio: 0.0024, cubana: true, passo: 0.0072 });
      criarCorrente(J.tronco, alvos, mBrilho, { yFrente: 0.33, yTras: 0.455, curva: 2.2, raioElo: 0.0034, fio: 0.0011,
        pingente: { altura: 0.044, espessura: 0.0045, criar: () => cruz(mBrilho) } });
    } else if (cfg.acessorio === 'coracao') {
      const mVermelho = material({ color: 0xc0182a, roughness: 0.12, metalness: 0.15, emissive: 0x2a0006, borda: 0.6 });
      criarCorrente(J.tronco, alvos, mBrilho, { yFrente: 0.385, yTras: 0.455, curva: 1.8, raioElo: 0.0026, fio: 0.0009,
        pingente: { altura: 0.024, espessura: 0.008, criar: () => coracao(mVermelho) } });
    }
  }

  montarRosto(cfg, fem, mPele, mPeleEsc, mPrata, mCabeloLiso) {
    const J = this.j;
    this.rosto = {};
    const zr = (x, y) => zRosto(cfg.rosto, x, y);
    const mOlho = new THREE.MeshStandardMaterial({ color: cfg.olhos, roughness: 0.2 });
    const mPupila = new THREE.MeshStandardMaterial({ color: 0x0b0806, roughness: 0.2 });
    const mBrilho = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const mBranco = new THREE.MeshStandardMaterial({ color: 0xf4ece4, roughness: 0.4 });

    for (const l of [1, -1]) {
      const o = malha(G.esfera, mPele, 0.022, 0.04, 0.03);
      o.position.set(0.164 * l, C - 0.008, -0.005);
      J.cabeca.add(o);
    }
    // brinco: ponto de brilho (ele) / argolinha (ela)
    if (cfg.acessorio === 'corrente') {
      const b = malha(G.esferaBaixa, material({ color: 0xffffff, roughness: 0.05, metalness: 0.6, emissive: 0x666677, borda: 0 }), 0.009);
      b.position.set(0.17, C - 0.04, 0.008);
      J.cabeca.add(b);
    } else if (cfg.acessorio === 'coracao') {
      for (const l of [1, -1]) {
        const a = malha(new THREE.TorusGeometry(0.014, 0.0022, 5, 16), mPrata);
        a.position.set(0.17 * l, C - 0.055, 0.004);
        a.rotation.y = Math.PI / 2;
        J.cabeca.add(a);
      }
    }

    // olhos amendoados: branco, íris, pupila e brilhos, com pálpebra superior marcada
    this.rosto.olhos = [];
    for (const l of [1, -1]) {
      const g = new THREE.Group();
      g.position.set(0.063 * l, C - 0.002, zr(0.063, -0.002) + 0.0015);
      g.rotation.x = -0.08;
      g.rotation.y = 0.3 * l;
      const branco = malha(G.esfera, mBranco, fem ? 0.029 : 0.028, fem ? 0.02 : 0.018, 0.005);
      branco.userData.semSombra = true;
      g.add(branco);
      const iris = malha(G.esfera, mOlho, fem ? 0.019 : 0.017, fem ? 0.02 : 0.018, 0.009);
      iris.position.z = 0.0015;
      iris.scale.z = 0.006;
      g.add(iris);
      const pup = malha(G.esfera, mPupila, 0.009, 0.01, 0.006);
      pup.position.z = 0.0045;
      pup.scale.z = 0.004;
      g.add(pup);
      const b = malha(G.esferaBaixa, mBrilho, 0.0045);
      b.position.set(0.006, 0.006, 0.0075);
      g.add(b);
      // pálpebra (linha superior)
      const linha = malha(new THREE.TorusGeometry(0.028, fem ? 0.0036 : 0.003, 4, 14, Math.PI), mPupila);
      linha.scale.set(1, 0.66, 0.6);
      linha.position.set(0, 0.0, 0.0);
      g.add(linha);
      if (fem) {
        // cílios longos puxados para fora
        for (let k = 0; k < 3; k++) {
          const c = malha(new THREE.ConeGeometry(0.0028, 0.016, 4), mPupila);
          c.position.set((0.025 + k * 0.003) * l, 0.01 - k * 0.004, 0.0);
          c.rotation.z = (-0.9 - k * 0.3) * l;
          g.add(c);
        }
      }
      J.cabeca.add(g);
      this.rosto.olhos.push(g);
    }

    // sobrancelhas: grossas e retas (ele) ou finas e arqueadas (ela)
    this.rosto.sobrancelhas = [];
    for (const l of [1, -1]) {
      let sob;
      if (cfg.sobrancelha === 'grossa') {
        sob = malha(G.capsula, mCabeloLiso, 0.0125, 0.021, 0.009);
        sob.rotation.set(0, 0.3 * l, Math.PI / 2 + 0.06 * l);
        sob.position.set(0.064 * l, C + 0.046, zr(0.064, 0.046) + 0.003);
      } else {
        const R = 0.036, arco = Math.PI * 0.55;
        sob = malha(new THREE.TorusGeometry(R, 0.0052, 5, 14, arco), mCabeloLiso);
        sob.rotation.set(0, 0.3 * l, Math.PI / 2 - arco / 2 - 0.12 * l);
        sob.position.set(0.064 * l, C + 0.05 - R, zr(0.064, 0.045) + 0.002);
      }
      J.cabeca.add(sob);
      this.rosto.sobrancelhas.push(sob);
      sob.userData.y0 = sob.position.y;
    }

    // nariz
    const nariz = malha(G.esfera, mPeleEsc, fem ? 0.021 : 0.019, fem ? 0.019 : 0.026, 0.02);
    nariz.position.set(0, C - 0.042, zr(0, -0.042) - 0.002);
    J.cabeca.add(nariz);
    const ponte = malha(G.capsula, mPele, 0.011, 0.013, 0.01);
    ponte.position.set(0, C - 0.014, zr(0, -0.014) - 0.004);
    ponte.rotation.x = 0.25;
    J.cabeca.add(ponte);

    // lábios (os dela mais cheios) + boca aberta para comemorar
    const mLabio = material({ color: cfg.labios || '#a8685c', roughness: 0.35, borda: 0.4 });
    const cheio = fem ? 1.45 : 1;
    const sup = malha(G.esfera, mLabio, 0.028, 0.0085 * cheio, 0.012);
    const zl = zr(0, -0.08);
    sup.position.set(0, C - 0.075, zl - 0.004);
    const inf = malha(G.esfera, mLabio, 0.026, 0.011 * cheio, 0.013);
    inf.position.set(0, C - 0.075 - 0.016 * cheio, zl - 0.006);
    const fenda = malha(G.capsula, new THREE.MeshBasicMaterial({ color: 0x4a1c1c }), 0.0022, 0.0085, 0.002);
    fenda.rotation.z = Math.PI / 2;
    fenda.position.set(0, C - 0.077 - 0.006 * cheio, zl + 0.004);
    const aberta = malha(G.esfera, new THREE.MeshBasicMaterial({ color: 0x3a1214 }), 0.02, 0.014, 0.008);
    aberta.position.set(0, C - 0.086 - 0.004 * cheio, zl + 0.001);
    aberta.visible = false;
    J.cabeca.add(sup, inf, fenda, aberta);
    this.rosto.labioInf = inf;
    this.rosto.labioInfY = inf.position.y;
    this.rosto.aberta = aberta;
    this.rosto.fenda = fenda;

    const mRubor = new THREE.MeshBasicMaterial({ color: 0xd8606a, transparent: true, opacity: fem ? 0.22 : 0.1, depthWrite: false });
    for (const l of [1, -1]) {
      const r = new THREE.Mesh(new THREE.CircleGeometry(0.024, 16), mRubor);
      r.position.set(0.098 * l, C - 0.038, zr(0.098, -0.038) + 0.002);
      r.rotation.y = 0.62 * l;
      r.userData.semSombra = true;
      J.cabeca.add(r);
    }
  }

  montarCabelo(cfg, m, mLiso) {
    const J = this.j;
    const estilo = cfg.cabeloEstilo;
    const r = criarAleatorio(cfg.nome.length * 7 + 3);
    const base = this.corCabelo;
    const escura = base.clone().multiplyScalar(0.7);
    // pontas mais claras/avermelhadas, como nas fotos dela
    const pontas = base.clone().lerp(new THREE.Color(0x8a2e24), cfg.cabeloCor === '#3a1816' ? 0.55 : 0.15).multiplyScalar(1.15);
    const corY = (y0, y1) => (y) => {
      const t = THREE.MathUtils.clamp((y0 - y) / (y0 - y1), 0, 1);
      return escura.clone().lerp(pontas, t);
    };
    const estaticas = [];
    const soltas = [];
    this.balanco = new THREE.Group();
    this.balanco.position.set(0, C + 0.08, -0.06);
    J.cabeca.add(this.balanco);
    const B = this.balanco.position;

    const touca = (escala = 1.0, baixo = 0.62, rotX = -0.32) => {
      const g = new THREE.SphereGeometry(0.178 * escala, 32, 20, 0, Math.PI * 2, 0, Math.PI * baixo);
      g.rotateX(rotX);
      g.scale(1.0, 1.06, 1.04);
      g.translate(0, C + 0.012, -0.008);
      return pintar(g, escura);
    };
    if (estilo === 'cacheado-degrade') {
      // laterais e nuca em degradê (transparente sobre a pele)
      // degradê de verdade: casca que vai do cabelo (em cima) até a cor da pele (embaixo)
      const mFade = material({ color: 0xffffff, vertexColors: true, roughness: 0.85, borda: 1 });
      const corPele = new THREE.Color(cfg.pele), corCab = new THREE.Color(cfg.cabeloCor);
      // faixa de cima (contorna as laterais acima das orelhas) + nuca (só atrás das orelhas)
      for (const [p0, pL, t0, tL] of [[0.9, 1.2, 0.08, 0.36], [1.0, 1.0, 0.43, 0.25]]) {
        const fadeGeo = new THREE.SphereGeometry(0.1756, 36, 12, Math.PI * p0, Math.PI * pL, Math.PI * t0, Math.PI * tL);
        fadeGeo.scale(1.0, 1.08, 1.04);
        fadeGeo.translate(0, C + 0.004, -0.006);
        pintar(fadeGeo, null, (y) => {
          const t = THREE.MathUtils.smoothstep(y, C - 0.13, C + 0.06);
          return corPele.clone().lerp(corCab, t * 0.97);
        });
        J.cabeca.add(new THREE.Mesh(fadeGeo, mFade));
      }
      // topo: base + cachinhos espiralados
      estaticas.push(touca(1.012, 0.42, -0.18));
      for (let i = 0; i < 560; i++) {
        const th = r() * Math.PI * 2;
        const dx = Math.cos(th), dz = Math.sin(th);
        const limite = 0.52 + 0.14 * Math.max(0, dz) - 0.28 * Math.max(0, -dz);
        const y = limite + Math.pow(r(), 0.85) * (1 - limite);
        const rr = Math.sqrt(1 - y * y);
        // volume maior no alto, quase rente na linha do cabelo
        const vol = THREE.MathUtils.smoothstep(y, limite, limite + 0.25);
        const raio = 0.18 + 0.004 + vol * (0.012 + r() * 0.02);
        const p = new THREE.Vector3(dx * rr, y * 1.08, dz * rr * 1.04).multiplyScalar(raio);
        p.y += C + 0.014;
        const tan = new THREE.Vector3(-dz, (r() - 0.5) * 0.6, dx).normalize().applyAxisAngle(p.clone().normalize(), r() * 6);
        const g = cacho(p, tan, 0.016 + r() * 0.01, 0.0065, 1.4 + r() * 0.6, 0.0052 + r() * 0.0015, r() * 6, 0.6);
        estaticas.push(pintar(g, escura.clone().lerp(base, r() * 0.9)));
      }
      // cachos caindo na testa
      for (let i = 0; i < 11; i++) {
        const x = (i / 10 - 0.5) * 0.18;
        const ini = new THREE.Vector3(x, C + 0.135, 0.13 - Math.abs(x) * 0.25);
        ini.y += 0.01;
        if (r() < 0.35) continue;
        const g = cacho(ini, new THREE.Vector3(x * 0.4, -1, 0.7), 0.022 + r() * 0.02, 0.006, 2, 0.005, r() * 6, 0.7);
        estaticas.push(pintar(g, base));
      }
    } else if (estilo === 'cachos-longos' || estilo === 'cacheado-longo') {
      // volume de base: topo com risca no meio, massa atrás e dos lados (sem cobrir o rosto)
      estaticas.push(touca(1.025, 0.6, -0.62));
      for (const l of [1, -1]) {
        estaticas.push(peca(G.esfera, 0.07 * l, C + 0.135, -0.01, 0.1, 0.055, 0.15, 0.25, 0, -0.4 * l, escura));
        estaticas.push(peca(G.esfera, 0.165 * l, C - 0.04, -0.035, 0.07, 0.16, 0.11, 0, 0, 0.08 * l, base));
      }
      soltas.push(pintar(new THREE.SphereGeometry(1, 20, 14).scale(0.25, 0.36, 0.15).translate(0, C - 0.16 - B.y, -0.12 - B.z), null, corY(C - B.y, -0.38)));
      // cachos de trás e dos lados
      const n = 78;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * 0.3 + r() * Math.PI * 1.4; // lados e costas
        const camada = r();
        const raioIni = 0.165 + camada * 0.045;
        const ini = new THREE.Vector3(Math.sin(a) * raioIni, C + 0.07 + r() * 0.07 - camada * 0.08, Math.cos(a) * raioIni - 0.015);
        const lateral = Math.abs(Math.sin(a));
        const comp = 0.34 + r() * 0.2 - lateral * 0.05;
        const abre = 0.1 + camada * 0.16;
        const dir = new THREE.Vector3(Math.sin(a) * abre, -1, Math.cos(a) * abre - 0.1);
        const g = cacho(ini.clone().sub(B), dir, comp, 0.009 + r() * 0.004, 12 + r() * 5, 0.0165 + r() * 0.004, r() * 6, 1.3);
        soltas.push(pintar(g, null, corY(ini.y - B.y, ini.y - B.y - comp)));
      }
      // cachos que emolduram o rosto (por fora das bochechas)
      for (const l of [1, -1]) {
        for (let k = 0; k < 3; k++) {
          const ini = new THREE.Vector3((0.142 + k * 0.012) * l, C + 0.09 - k * 0.02, 0.085 - k * 0.03);
          const g = cacho(ini, new THREE.Vector3(0.12 * l, -1, 0.0), 0.24 + k * 0.05 + r() * 0.05, 0.008, 10 + k, 0.0135, r() * 6, 1.3);
          estaticas.push(pintar(g, null, corY(ini.y, ini.y - 0.3)));
        }
      }
    } else if (estilo === 'curto' || estilo === 'curto-texturizado') {
      estaticas.push(touca(1.0, 0.6));
      for (const l of [1, -1]) estaticas.push(peca(G.esfera, 0.158 * l, C + 0.02, -0.02, 0.03, 0.05, 0.06, 0, 0, 0.1 * l, base));
      const n = estilo === 'curto-texturizado' ? 18 : 9;
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, d = r() * 0.09;
        estaticas.push(peca(G.esfera, Math.cos(a) * d, C + 0.15 + r() * 0.02 - d * 0.25, Math.sin(a) * d + 0.02, 0.05 + r() * 0.02, 0.035 + r() * 0.015, 0.06, -0.4 + r() * 0.3, r() * 3, (r() - 0.5) * 0.6, base));
      }
    } else if (estilo === 'raspado') {
      const g = new THREE.SphereGeometry(0.1745, 32, 18, Math.PI * 0.62, Math.PI * 1.76, 0, Math.PI * 0.62);
      g.scale(1, 1.07, 1.04); g.translate(0, C + 0.004, -0.006);
      const mm = mLiso.clone(); mm.transparent = true; mm.opacity = 0.6;
      J.cabeca.add(new THREE.Mesh(g, mm));
      const topo = new THREE.SphereGeometry(0.1745, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.2);
      topo.scale(1, 1.07, 1.04); topo.translate(0, C + 0.004, -0.006);
      J.cabeca.add(new THREE.Mesh(topo, mm));
    } else if (estilo === 'cacheado' || estilo === 'black') {
      const grande = estilo === 'black';
      estaticas.push(touca(grande ? 1.1 : 1.02, 0.62));
      const n = grande ? 160 : 110;
      const raio = grande ? 0.235 : 0.19;
      const anel = new THREE.TorusGeometry(grande ? 0.024 : 0.018, grande ? 0.01 : 0.0075, 5, 10);
      for (let i = 0; i < n; i++) {
        const th = r() * Math.PI * 2, y = 0.1 + r() * 0.9;
        const rr = Math.sqrt(1 - y * y);
        const x = Math.cos(th) * rr, z = Math.sin(th) * rr;
        if (z > 0.45 && y < 0.6) continue;
        estaticas.push(peca(anel, x * raio, C + 0.03 + y * raio, z * raio - 0.01, 1, 1, 1, r() * 6, r() * 6, r() * 6, escura.clone().lerp(base, r())));
      }
    } else if (estilo === 'chanel') {
      estaticas.push(touca(1.02, 0.66));
      const casca = new THREE.CylinderGeometry(0.19, 0.205, 0.2, 28, 1, true, Math.PI * 0.62, Math.PI * 1.76);
      casca.translate(0, C - 0.03, -0.01);
      estaticas.push(pintar(casca, base));
    } else {
      // longos lisos/ondulados, rabo de cavalo e coque
      estaticas.push(touca(1.02, 0.66));
      for (const l of [1, -1]) estaticas.push(peca(G.esfera, 0.06 * l, C + 0.138, 0.02, 0.1, 0.05, 0.15, 0.1, 0, -0.35 * l, base));
      const ondula = estilo === 'longo-ondulado';
      if (estilo === 'longo-liso' || ondula) {
        for (let i = 0; i < 9; i++) {
          const a = (i / 8 - 0.5) * 2.6;
          for (let k = 0; k < 6; k++) {
            const t = k / 5;
            const ond = ondula ? Math.sin(t * 6 + i) * 0.02 : 0;
            const rm = 0.16 + t * 0.03;
            soltas.push(peca(G.esfera, Math.sin(a) * rm + ond, -0.02 - t * 0.4, -Math.cos(a) * rm * 0.85 + 0.06, 0.05 * (1.1 - t * 0.3), 0.08, 0.04, 0.08, -a * 0.5, ond * 4, base));
          }
        }
        for (const l of [1, -1]) for (let k = 0; k < 4; k++) estaticas.push(peca(G.esfera, (0.158 + k * 0.006) * l, C + 0.03 - k * 0.07, 0.05 - k * 0.015, 0.03, 0.05, 0.045, 0, 0, 0.1 * l, base));
      }
      if (estilo === 'rabo-de-cavalo') {
        for (let k = 0; k < 6; k++) soltas.push(peca(G.esfera, 0, 0.03 - k * 0.07, -0.12 - k * 0.012, 0.05 - k * 0.005, 0.065, 0.05 - k * 0.005, 0, 0, 0, base));
      }
      if (estilo === 'coque') estaticas.push(peca(G.esfera, 0, C + 0.17, -0.09, 0.085, 0.075, 0.085, 0, 0, 0, base));
      estaticas.push(peca(G.esfera, 0, C - 0.03, -0.13, 0.12, 0.09, 0.07, 0, 0, 0, base));
    }

    const fundir = (lista, pai) => {
      if (!lista.length) return null;
      const limpas = lista.map((g) => {
        const n = g.index ? g : g;
        for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) n.deleteAttribute(k);
        return n.index ? n : n;
      });
      const comIndice = limpas.filter((g) => g.index);
      const semIndice = limpas.filter((g) => !g.index);
      const partes = [];
      if (comIndice.length) partes.push(mergeGeometries(comIndice));
      if (semIndice.length) partes.push(mergeGeometries(semIndice));
      const malhas = partes.map((geo) => {
        const mm = new THREE.Mesh(geo, m);
        mm.castShadow = true;
        pai.add(mm);
        return mm;
      });
      return malhas[0];
    };
    this.cabeloTopo = fundir(estaticas, J.cabeca);
    fundir(soltas, this.balanco);
  }

  montarOculos() {
    const mo = material({ color: 0x2a1d18, roughness: 0.35, metalness: 0.2, borda: 0 });
    const g = new THREE.Group();
    for (const l of [1, -1]) {
      const aro = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.0045, 6, 24), mo);
      aro.position.set(0.062 * l, 0, 0);
      aro.rotation.y = 0.2 * l;
      g.add(aro);
      const haste = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.006, 0.15), mo);
      haste.position.set(0.16 * l, 0.005, -0.07);
      g.add(haste);
    }
    g.position.set(0, C - 0.002, zRosto(this.cfg.rosto, 0, 0) + 0.012);
    this.j.cabeca.add(g);
  }

  montarFlor() {
    const g = new THREE.Group();
    const mp = material({ color: 0xd8333f, roughness: 0.6, borda: 1 });
    for (let i = 0; i < 5; i++) {
      const p = malha(G.esfera, mp, 0.03, 0.008, 0.045);
      const a = (i / 5) * Math.PI * 2;
      p.position.set(Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03);
      p.rotation.y = -a + Math.PI / 2;
      p.rotation.z = 0.25;
      g.add(p);
    }
    const miolo = malha(G.esfera, material({ color: 0xf0c56a }), 0.01, 0.03, 0.01);
    miolo.position.y = 0.015;
    g.add(miolo);
    g.position.set(0.15, C + 0.11, 0.02);
    g.rotation.set(0.2, 0, -1.0);
    this.j.cabeca.add(g);
  }

  montarBone() {
    const g = new THREE.Group();
    const preto = material({ color: 0x17171b, roughness: 0.8, borda: 1 });
    const copa = new THREE.Mesh(new THREE.SphereGeometry(0.188, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), preto);
    copa.scale.set(1, 0.85, 1.05);
    g.add(copa);
    const aba = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.012, 24, 1, false, -Math.PI * 0.5, Math.PI), preto);
    aba.scale.set(1, 1, 0.75);
    aba.position.set(0, 0.0, 0.14);
    aba.rotation.x = 0.12;
    g.add(aba);
    g.position.set(0, C + 0.05, -0.005);
    g.rotation.x = -0.12;
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.j.cabeca.add(g);
    return g;
  }

  montarGorro() {
    const g = new THREE.Group();
    const vermelho = material({ color: 0xb8312b, roughness: 0.9, borda: 1 });
    const branco = material({ color: 0xf6f1e6, roughness: 1, borda: 1 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.32, 24, 4, true), vermelho);
    const p = cone.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + 0.16;
      p.setX(i, p.getX(i) + Math.pow(y / 0.32, 2) * 0.1);
    }
    cone.geometry.computeVertexNormals();
    cone.position.y = 0.16;
    g.add(cone);
    const aba = new THREE.Mesh(new THREE.TorusGeometry(0.186, 0.034, 10, 32), branco);
    aba.rotation.x = Math.PI / 2;
    g.add(aba);
    const pompom = malha(G.esfera, branco, 0.038);
    pompom.position.set(0.1, 0.32, 0);
    g.add(pompom);
    g.position.set(0, C + 0.09, -0.01);
    g.rotation.set(-0.2, 0, 0.1);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.j.cabeca.add(g);
    return g;
  }

  // o gorro/boné esconde o volume do topo (cachos longos continuam aparecendo)
  vestirGorro(sim) {
    this.cfg.gorro = sim;
    this.gorro.visible = sim;
    if (sim) this.bone.visible = false;
    this.ajustarTopo();
  }
  vestirBone(sim) {
    this.cfg.bone = sim;
    this.bone.visible = sim;
    if (sim) this.gorro.visible = false;
    this.ajustarTopo();
  }
  ajustarTopo() {
    if (!this.cabeloTopo) return;
    const curto = this.cfg.cabeloEstilo === 'cacheado-degrade' || this.cfg.cabeloEstilo.startsWith('curto') || this.cfg.cabeloEstilo === 'cacheado';
    this.cabeloTopo.visible = !(curto && (this.gorro.visible || this.bone.visible));
  }
}
