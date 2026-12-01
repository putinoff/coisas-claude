// Iluminação festiva: varais de pisca-pisca, bandeirinhas natalinas, lampiões coloniais,
// poças de luz no chão e um pequeno conjunto de luzes reais que segue o jogador.
import * as THREE from 'three';
import { lampadaInstancias, lampada, material, UNI } from './materiais.js';
import { brilho } from './texturas.js';
import { LAMPADAS } from './paleta.js';
import { criarAleatorio } from '../nucleo/util.js';
import { altura } from './mapa.js';

const _m = new THREE.Matrix4(), _c = new THREE.Color();

function catenaria(a, b, queda, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= Math.sin(t * Math.PI) * queda;
    pts.push(p);
  }
  return pts;
}

export class Luzes {
  constructor(cena) {
    this.cena = cena;
    this.r = criarAleatorio(55);
    this.lampadas = [];      // posições das lâmpadas (para pisca)
    this.fios = [];          // pontos dos fios
    this.bandeiras = [];     // {pos, rot, cor}
    this.postes = [];        // posições dos lampiões (para luz real)
    this.pocas = [];
  }

  // varal de lâmpadas entre dois pontos
  varal(a, b, { queda = 0.6, espaco = 0.5, cores = LAMPADAS } = {}) {
    const n = Math.max(2, Math.round(a.distanceTo(b) / espaco));
    const pts = catenaria(a, b, queda, n);
    this.fios.push(pts);
    pts.forEach((p, i) => {
      if (i === 0 || i === pts.length - 1) return;
      this.lampadas.push({ p, cor: cores[Math.floor(this.r() * cores.length)], fase: this.r() * 6 });
    });
    return pts;
  }

  // bandeirinhas (festa brasileira) em vermelho, verde, ouro e creme — o "varal" do Natal tropical
  bandeirinhas(a, b, { queda = 0.8, espaco = 0.42 } = {}) {
    const n = Math.max(2, Math.round(a.distanceTo(b) / espaco));
    const pts = catenaria(a, b, queda, n);
    this.fios.push(pts);
    const paleta = [0xb8312b, 0x2f6b52, 0xe0a43a, 0xf3ead8, 0x2f5a8f, 0xe27d8e];
    const dir = b.clone().sub(a).setY(0).normalize();
    const rot = Math.atan2(dir.x, dir.z) + Math.PI / 2;
    for (let i = 1; i < pts.length - 1; i++) {
      this.bandeiras.push({ p: pts[i], rot, cor: paleta[(i + Math.floor(this.r() * 2)) % paleta.length] });
    }
  }

  // lampião colonial de ferro
  poste(construtor, x, z, alt = 3.4, cor = 0x23302f) {
    const y = altura(x, z);
    const k = construtor;
    k.cilindro(k.mats.liso, cor, 0.07, 0.11, alt, x, y, z, 8);
    k.cilindro(k.mats.liso, cor, 0.18, 0.2, 0.25, x, y, z, 8);
    k.cilindro(k.mats.liso, cor, 0.16, 0.1, 0.12, x, y + alt, z, 6);
    k.cilindro(k.mats.vidro, 0xffd28a, 0.15, 0.11, 0.42, x, y + alt + 0.12, z, 6);
    k.piramide(k.mats.liso, cor, 0.22, 0.25, x, y + alt + 0.54, z, 6, 0);
    k.esfera(k.mats.liso, cor, 0.05, x, y + alt + 0.84, z);
    this.postes.push(new THREE.Vector3(x, y + alt + 0.3, z));
    this.poca(x, z, 3.2);
  }

  poca(x, z, raio = 3, cor = 0xffb867) {
    this.pocas.push({ x, z, raio, cor });
  }

  finalizar() {
    const cena = this.cena;
    // lâmpadas
    const geoL = new THREE.SphereGeometry(0.055, 8, 6);
    geoL.scale(1, 1.3, 1);
    this.matLamp = lampadaInstancias(1.7);
    const lamp = new THREE.InstancedMesh(geoL, this.matLamp, this.lampadas.length);
    this.lampadas.forEach((l, i) => {
      _m.makeTranslation(l.p.x, l.p.y - 0.06, l.p.z);
      lamp.setMatrixAt(i, _m);
      lamp.setColorAt(i, _c.set(l.cor));
    });
    lamp.frustumCulled = false;
    cena.add(lamp);
    this.malhaLamp = lamp;

    // fios
    const segs = [];
    for (const pts of this.fios) for (let i = 0; i < pts.length - 1; i++) segs.push(pts[i], pts[i + 1]);
    const geoF = new THREE.BufferGeometry().setFromPoints(segs);
    cena.add(new THREE.LineSegments(geoF, new THREE.LineBasicMaterial({ color: 0x2a2622, transparent: true, opacity: 0.7 })));

    // bandeirinhas (triângulos com rabinho), balançando no vento
    const forma = new THREE.Shape();
    forma.moveTo(-0.12, 0); forma.lineTo(0.12, 0); forma.lineTo(0.12, -0.24); forma.lineTo(0, -0.17); forma.lineTo(-0.12, -0.24); forma.lineTo(-0.12, 0);
    const geoB = new THREE.ShapeGeometry(forma);
    const matB = material({ roughness: 0.9, side: THREE.DoubleSide, borda: 0.8 });
    matB.onBeforeCompile = ((orig) => (s) => {
      orig(s);
      s.uniforms.uTempo = UNI.uTempo;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTempo;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float fase = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5;
          transformed.z += sin(uTempo * 3.0 + fase) * (-transformed.y) * 0.5;`);
    })(matB.onBeforeCompile);
    matB.customProgramCacheKey = () => 'bandeira';
    const band = new THREE.InstancedMesh(geoB, matB, Math.max(1, this.bandeiras.length));
    this.bandeiras.forEach((b, i) => {
      _m.makeRotationY(b.rot).setPosition(b.p.x, b.p.y, b.p.z);
      band.setMatrixAt(i, _m);
      band.setColorAt(i, _c.set(b.cor));
    });
    band.castShadow = true;
    band.frustumCulled = false;
    cena.add(band);

    // poças de luz no chão (aditivas, só aparecem à noite)
    const tex = brilho();
    this.matPoca = new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffb867, opacity: 0 });
    const geoP = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const pocas = new THREE.InstancedMesh(geoP, this.matPoca, Math.max(1, this.pocas.length));
    this.pocas.forEach((p, i) => {
      _m.makeScale(p.raio * 2, 1, p.raio * 2).setPosition(p.x, (p.y ?? altura(p.x, p.z)) + 0.06, p.z);
      pocas.setMatrixAt(i, _m);
    });
    pocas.frustumCulled = false;
    pocas.renderOrder = 3;
    cena.add(pocas);

    // luzes reais (poucas) que vão para os lampiões mais próximos do jogador
    this.reais = [];
    for (let i = 0; i < 6; i++) {
      const l = new THREE.PointLight(0xffb867, 0, 11, 1.6);
      cena.add(l);
      this.reais.push(l);
    }
    this.tReal = 0;
  }

  atualizar(dt, t, noite, jogadorPos) {
    this.matPoca.opacity = noite * 0.3;
    // pisca-pisca suave: algumas lâmpadas respiram
    if (this.malhaLamp && noite > 0.05) {
      const l = this.lampadas;
      for (let i = 0; i < l.length; i += 3) {
        const k = 0.65 + 0.35 * Math.sin(t * 1.6 + l[i].fase);
        this.malhaLamp.setColorAt(i, _c.set(l[i].cor).multiplyScalar(k));
      }
      this.malhaLamp.instanceColor.needsUpdate = true;
    }
    this.tReal -= dt;
    if (this.tReal <= 0) {
      this.tReal = 0.4;
      const ord = this.postes.map((p) => [p, p.distanceToSquared(jogadorPos)]).sort((a, b) => a[1] - b[1]);
      this.reais.forEach((l, i) => {
        const p = ord[i];
        if (p) l.position.copy(p[0]);
      });
    }
    for (const l of this.reais) l.intensity = noite * 6;
  }
}
