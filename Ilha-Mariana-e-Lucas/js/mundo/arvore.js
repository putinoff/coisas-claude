// A Árvore das Fitas — o símbolo da ilha.
// Um mastro de madeira com uma espiral de ripas pintadas, centenas de fitinhas do Bonfim
// balançando no vento, pisca-piscas na borda e uma estrela de palha trançada no topo.
import * as THREE from 'three';
import { material, lampada, lampadaInstancias, UNI } from './materiais.js';
import { madeira, palha, azulejo } from './texturas.js';
import { criarAleatorio } from '../nucleo/util.js';
import { altura } from './mapa.js';
import { fundirFilhos } from '../nucleo/fundir.js';

export const FITAS = [0xd2443a, 0xf0c56a, 0x2c9c94, 0x2f5a8f, 0xf3ead8, 0xe27d8e, 0x7a5aa8, 0x3d8a4a];
export const CORES_ENFEITE = [
  ['vermelho', 0xc8322b], ['ouro', 0xe0a43a], ['verde', 0x2f7a4a], ['anil', 0x2f5a8f], ['rosa', 0xe27d8e], ['branco', 0xf3ead8],
];
export const TIPOS_ENFEITE = [
  { id: 'bola', nome: 'Bola de cerâmica', libera: 0 },
  { id: 'laco', nome: 'Laço de fita', libera: 0 },
  { id: 'estrela', nome: 'Estrela de palha', libera: 0 },
  { id: 'caju', nome: 'Caju', libera: 3 },
  { id: 'lanterna', nome: 'Lanterna de papel', libera: 6 },
  { id: 'arara', nome: 'Ararinha', libera: 9 },
];

const ALT = 13.5;   // altura da espiral
const VOLTAS = 5.2;
const RAIO0 = 3.3;

function helice(t) {
  const a = t * VOLTAS * Math.PI * 2;
  const r = RAIO0 * (1 - t) + 0.35;
  return { a, r, y: 1.2 + t * ALT };
}

function formaEstrela(pontas, rExt, rInt) {
  const s = new THREE.Shape();
  for (let i = 0; i <= pontas * 2; i++) {
    const a = (i / (pontas * 2)) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? rInt : rExt;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  return s;
}

export class ArvoreDasFitas {
  constructor(cena, colisao, x = 0, z = 0) {
    this.cena = cena;
    this.x = x; this.z = z;
    const y0 = (this.y0 = altura(x, z));
    const g = (this.grupo = new THREE.Group());
    g.position.set(x, y0, z);
    cena.add(g);
    const r = criarAleatorio(12);

    // canteiro de pedra com faixa de azulejo
    const mPedra = material({ color: 0xd8d2c4, roughness: 0.95 });
    const canteiro = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 4.1, 0.65, 40), mPedra);
    canteiro.position.y = 0.32;
    const tAz = azulejo().clone(); tAz.needsUpdate = true; tAz.repeat.set(10, 0.5);
    const faixa = new THREE.Mesh(new THREE.CylinderGeometry(4.12, 4.12, 0.32, 40, 1, true), material({ map: tAz, roughness: 0.35 }));
    faixa.position.y = 0.3;
    const terra = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 3.7, 0.1, 32), material({ color: 0x4a3324, roughness: 1 }));
    terra.position.y = 0.62;
    // borda para sentar
    const borda = new THREE.Mesh(new THREE.TorusGeometry(3.95, 0.12, 6, 48), material({ color: 0xc9bfaa, roughness: 0.9 }));
    borda.rotation.x = Math.PI / 2;
    borda.position.y = 0.66;
    g.add(canteiro, faixa, terra, borda);
    [canteiro, faixa, borda].forEach((m) => { m.receiveShadow = true; m.castShadow = true; });
    colisao.circulo(x, z, 4.2, { topoCam: y0 + 0.7 });

    // mastro
    const tMad = madeira([140, 92, 58]).clone(); tMad.needsUpdate = true; tMad.repeat.set(1, 6);
    const mMad = material({ map: tMad, roughness: 0.8 });
    const mastro = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.32, ALT + 2.2, 10), mMad);
    mastro.position.y = (ALT + 2.2) / 2 + 0.5;
    mastro.castShadow = true;
    g.add(mastro);

    // espiral de ripas: uma fita larga com espessura
    const N = 420;
    const pos = [], cor = [], idx = [];
    const larg = 0.42, esp = 0.08;
    const cA = new THREE.Color(0x2f6b3a), cB = new THREE.Color(0xa8312b), cC = new THREE.Color(0xe0a43a);
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const { a, r: rr, y } = helice(t);
      const w = larg * (1 - t * 0.5);
      const ri = rr - w / 2, re = rr + w / 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      // 4 vértices: interno/externo, em cima/embaixo
      pos.push(ca * ri, y, sa * ri, ca * re, y - 0.06, sa * re, ca * ri, y - esp, sa * ri, ca * re, y - esp - 0.06, sa * re);
      // ripas pintadas em faixas alternadas (verde, vermelho, ouro)
      const faixaCor = Math.floor(t * 46) % 3 === 0 ? cA : Math.floor(t * 46) % 3 === 1 ? cB : cC;
      for (let k = 0; k < 4; k++) cor.push(faixaCor.r, faixaCor.g, faixaCor.b);
      if (i < N) {
        const b = i * 4, n = b + 4;
        idx.push(b, n, b + 1, b + 1, n, n + 1);       // topo
        idx.push(b + 2, b + 3, n + 2, b + 3, n + 3, n + 2); // baixo
        idx.push(b + 1, n + 1, b + 3, b + 3, n + 1, n + 3); // borda externa
        idx.push(b, b + 2, n, b + 2, n + 2, n);       // borda interna
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const espiral = new THREE.Mesh(geo, material({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, borda: 0.8 }));
    espiral.castShadow = true;
    espiral.receiveShadow = true;
    g.add(espiral);
    // raios (suportes) ligando a espiral ao mastro
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      const { a, r: rr, y } = helice(t);
      const sup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, rr, 4), mMad);
      sup.rotation.z = Math.PI / 2;
      sup.rotation.y = -a;
      sup.position.set(Math.cos(a) * rr / 2, y - 0.05, Math.sin(a) * rr / 2);
      g.add(sup);
    }

    // fitinhas do Bonfim penduradas (instanciadas, com vento)
    const nF = 520;
    const geoF = new THREE.PlaneGeometry(0.05, 1, 1, 8);
    geoF.translate(0, -0.5, 0);
    const mF = material({ roughness: 0.7, side: THREE.DoubleSide, borda: 0.9 });
    mF.onBeforeCompile = ((orig) => (s) => {
      orig(s);
      s.uniforms.uTempo = UNI.uTempo;
      s.uniforms.uVento = UNI.uVento;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTempo; uniform float uVento;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float fase = instanceMatrix[3].x * 3.1 + instanceMatrix[3].y * 1.7 + instanceMatrix[3].z * 2.3;
          float k = pow(-transformed.y, 1.4);
          transformed.x += sin(uTempo * 2.6 + fase - transformed.y * 3.0) * k * 0.16 * uVento;
          transformed.z += cos(uTempo * 2.1 + fase * 1.3) * k * 0.12 * uVento;`);
    })(mF.onBeforeCompile);
    mF.customProgramCacheKey = () => 'fitas';
    const fitas = new THREE.InstancedMesh(geoF, mF, nF);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    for (let i = 0; i < nF; i++) {
      const t = (i + r()) / nF;
      const { a, r: rr, y } = helice(t * 0.97);
      const re = rr + 0.18 * (1 - t);
      const comp = (0.7 + r() * 1.1) * (1 - t * 0.5);
      q.setFromEuler(new THREE.Euler(0, -a + Math.PI / 2 + (r() - 0.5), 0));
      m4.compose(new THREE.Vector3(Math.cos(a) * re, y - 0.09, Math.sin(a) * re), q, new THREE.Vector3(1, comp, 1));
      fitas.setMatrixAt(i, m4);
      fitas.setColorAt(i, c.set(FITAS[i % FITAS.length]));
    }
    fitas.castShadow = true;
    g.add(fitas);

    // pisca-pisca ao longo da borda da espiral
    const nL = 300;
    const mL = lampadaInstancias(1.8);
    const lamp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 8, 6), mL, nL);
    const quentes = [0xffc46b, 0xffd8a0, 0xffb35c, 0xfff0c8];
    for (let i = 0; i < nL; i++) {
      const t = i / nL;
      const { a, r: rr, y } = helice(t);
      const re = rr + 0.24 * (1 - t * 0.5);
      m4.makeTranslation(Math.cos(a) * re, y - 0.02, Math.sin(a) * re);
      lamp.setMatrixAt(i, m4);
      lamp.setColorAt(i, c.set(quentes[i % quentes.length]));
    }
    g.add(lamp);
    this.lampadas = lamp;

    // estrela de palha trançada no topo (8 pontas), com miolo que brilha à noite
    const tP = palha().clone(); tP.needsUpdate = true; tP.repeat.set(3, 3);
    const est = new THREE.Group();
    const geoE = new THREE.ExtrudeGeometry(formaEstrela(8, 1.25, 0.5), { depth: 0.16, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2 });
    geoE.center();
    const e1 = new THREE.Mesh(geoE, material({ map: tP, roughness: 0.9, borda: 1.2, emissive: 0x3a2808 }));
    const e2 = e1.clone();
    e2.rotation.y = Math.PI / 2;
    e2.scale.setScalar(0.8);
    const miolo = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), lampada(0xffd890, 4.5));
    est.add(e1, e2, miolo);
    est.position.y = ALT + 2.6;
    est.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    g.add(est);
    this.estrela = est;
    this.luzTopo = new THREE.PointLight(0xffc878, 0, 26, 1.4);
    this.luzTopo.position.y = ALT + 2.4;
    g.add(this.luzTopo);

    // ganchos para enfeites (minigame de decorar)
    this.slots = [];
    const nS = 40;
    for (let i = 0; i < nS; i++) {
      const t = 0.04 + (i / nS) * 0.9;
      const { a, r: rr, y } = helice(t);
      const re = rr + 0.3 * (1 - t * 0.4);
      this.slots.push({
        local: new THREE.Vector3(Math.cos(a) * re, y - 0.32, Math.sin(a) * re),
        ang: a,
        mundo: new THREE.Vector3(x + Math.cos(a) * re, y0 + y - 0.32, z + Math.sin(a) * re),
        enfeite: null,
      });
    }
    this.mats = {};
    this.topoY = y0 + ALT + 2.6;
    fundirFilhos(g);
    this.brilhoExtra = 0;
  }

  // ---------- enfeites ----------
  criarEnfeite(tipo, corHex) {
    const grp = new THREE.Group();
    const m = material({ color: corHex, roughness: 0.25, metalness: 0.15, borda: 1 });
    const ouro = material({ color: 0xd9a441, roughness: 0.3, metalness: 0.6, borda: 0.5 });
    const gancho = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 4), ouro);
    gancho.position.y = 0.2;
    grp.add(gancho);
    if (tipo === 'bola') {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), m);
      const tampa = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.05, 8), ouro);
      tampa.position.y = 0.17;
      // faixa pintada à mão
      const faixa = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.012, 6, 24), material({ color: 0xf3ead8, roughness: 0.4 }));
      faixa.rotation.x = Math.PI / 2;
      grp.add(b, tampa, faixa);
    } else if (tipo === 'laco') {
      for (const l of [-1, 1]) {
        const a = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.03, 6, 12), m);
        a.position.x = l * 0.08;
        a.scale.set(1, 0.7, 0.5);
        grp.add(a);
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.015), m);
        p.position.set(l * 0.04, -0.13, 0);
        p.rotation.z = l * 0.3;
        grp.add(p);
      }
      grp.add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), m));
    } else if (tipo === 'estrela') {
      const tP = palha();
      const e = new THREE.Mesh(new THREE.ExtrudeGeometry(formaEstrela(5, 0.2, 0.09), { depth: 0.04, bevelEnabled: false }), material({ map: tP, color: corHex, roughness: 0.9 }));
      e.geometry.center();
      grp.add(e);
    } else if (tipo === 'caju') {
      const fruto = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), m);
      fruto.scale.set(1, 1.45, 1);
      const cast = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), material({ color: 0x8a6a48, roughness: 0.8 }));
      cast.scale.set(0.8, 1.2, 0.7);
      cast.position.y = -0.2;
      cast.rotation.z = 0.6;
      grp.add(fruto, cast);
    } else if (tipo === 'lanterna') {
      const corpo = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), lampada(corHex, 2.6));
      corpo.scale.set(1, 1.25, 1);
      const tampa = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.05, 10), ouro);
      tampa.position.y = 0.19;
      const fundo = tampa.clone();
      fundo.position.y = -0.19;
      for (let i = 0; i < 6; i++) {
        const nerv = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.006, 4, 16), ouro);
        nerv.rotation.y = (i / 6) * Math.PI;
        nerv.scale.set(1, 1.25, 1);
        grp.add(nerv);
      }
      grp.add(corpo, tampa, fundo);
    } else if (tipo === 'arara') {
      const corpo = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), m);
      corpo.scale.set(0.9, 1.2, 1);
      const cab = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), m);
      cab.position.set(0, 0.12, 0.03);
      const bico = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.06, 6), material({ color: 0x2a2420 }));
      bico.position.set(0, 0.1, 0.09);
      bico.rotation.x = Math.PI / 2 + 0.6;
      const asa = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), material({ color: 0x2f5a8f, roughness: 0.4 }));
      asa.scale.set(0.3, 0.9, 1.2);
      asa.position.set(0.08, 0, -0.02);
      const asa2 = asa.clone(); asa2.position.x = -0.08;
      const cauda = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.25, 0.015), material({ color: 0xe0a43a }));
      cauda.position.set(0, -0.2, -0.04);
      cauda.rotation.x = -0.3;
      const olho = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      olho.position.set(0.04, 0.14, 0.06);
      grp.add(corpo, cab, bico, asa, asa2, cauda, olho);
      gancho.visible = false;
    }
    grp.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    fundirFilhos(grp);
    return grp;
  }

  colocar(i, tipo, corHex) {
    const s = this.slots[i];
    if (!s) return;
    this.remover(i);
    const e = this.criarEnfeite(tipo, corHex);
    e.position.copy(s.local);
    e.rotation.y = -s.ang + Math.PI / 2;
    e.userData.aparecer = 0;
    e.scale.setScalar(0.01);
    this.grupo.add(e);
    s.enfeite = { tipo, cor: corHex, obj: e };
  }

  remover(i) {
    const s = this.slots[i];
    if (s && s.enfeite) {
      this.grupo.remove(s.enfeite.obj);
      s.enfeite = null;
    }
  }

  estadoEnfeites() {
    return this.slots.map((s, i) => (s.enfeite ? { slot: i, tipo: s.enfeite.tipo, cor: s.enfeite.cor } : null)).filter(Boolean);
  }

  atualizar(dt, t, noite) {
    this.estrela.rotation.y += dt * 0.35;
    this.estrela.position.y = ALT + 2.6 + Math.sin(t * 0.8) * 0.08;
    this.luzTopo.intensity = noite * 18 + this.brilhoExtra * 30;
    this.brilhoExtra = Math.max(0, this.brilhoExtra - dt * 0.5);
    for (const s of this.slots) {
      const e = s.enfeite && s.enfeite.obj;
      if (!e) continue;
      if (e.userData.aparecer < 1) {
        e.userData.aparecer = Math.min(1, e.userData.aparecer + dt * 3);
        const k = e.userData.aparecer;
        e.scale.setScalar(Math.max(0.01, 1 + Math.sin(k * Math.PI) * 0.4 * (1 - k)) * k);
      }
      e.rotation.z = Math.sin(t * 1.6 + s.ang * 3) * 0.08;
    }
  }
}
