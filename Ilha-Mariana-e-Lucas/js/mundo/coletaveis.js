// Estrelas de palha espalhadas pela ilha e os presentes perdidos do Noel (caça).
import * as THREE from 'three';
import { material, lampada } from './materiais.js';
import { palha, brilho, chita } from './texturas.js';
import { fundirFilhos } from '../nucleo/fundir.js';

export const ESTRELAS = [
  { id: 'e1', x: -16.5, z: -12.5, onde: 'atrás do coreto' },
  { id: 'e2', x: 68.5, z: 2.5, onde: 'no fim da Rua das Lapinhas' },
  { id: 'e3', x: 46, z: -14.5, onde: 'no quintal escondido atrás do casario' },
  { id: 'e4', x: 27, z: -40.5, onde: 'debaixo do cajueiro do mercado' },
  { id: 'e5', x: 22, z: 84.5, onde: 'na ponta do píer' },
  { id: 'e6', x: -28.5, z: 52.5, onde: 'perto da jangada' },
  { id: 'e7', x: -60.5, z: 16, onde: 'na beira da lagoa' },
  { id: 'e8', x: -33.5, z: -63, onde: 'no mirante' },
  { id: 'e9', x: -38, z: -31, onde: 'no bosque, perto dos ipês' },
  { id: 'e10', x: 0, z: -37.5, onde: 'atrás da capela' },
  { id: 'e11', x: -79, z: -19, onde: 'no jardim da neve' },
  { id: 'e12', x: 42, z: 46, onde: 'na ponta leste da praia' },
];

export const PRESENTES = [
  { id: 'p1', x: 6.2, z: 55.6, pista: 'Onde a árvore é de areia e a estrela é do mar.' },
  { id: 'p2', x: -8.8, z: -3.2, pista: 'Ao pé da escada de onde a música toca nas noites de sábado.' },
  { id: 'p3', x: null, z: null, pista: 'Onde o cheiro de café acorda a rua.' },
  { id: 'p4', x: 24.8, z: -46.8, pista: 'Debaixo da árvore cuja fruta carrega a castanha do lado de fora.' },
  { id: 'p5', x: -30.2, z: 53.2, pista: 'Ao lado do barco que só tem uma vela.' },
  { id: 'p6', x: -40.5, z: 20.5, pista: 'Na margem onde as capivaras vão tomar banho.' },
  { id: 'p7', x: -26.5, z: -57.8, pista: 'No lugar mais alto, perto de quem olha as estrelas de pertinho.' },
  { id: 'p8', x: 8.6, z: -33.5, pista: 'Atrás da torre que marca as horas.' },
];

function formaEstrela(p, re, ri) {
  const s = new THREE.Shape();
  for (let i = 0; i <= p * 2; i++) {
    const a = (i / (p * 2)) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? ri : re;
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return s;
}

export class Coletaveis {
  constructor(cena, colisao, estado) {
    this.cena = cena;
    this.estado = estado;
    this.col = colisao;
    const geo = new THREE.ExtrudeGeometry(formaEstrela(5, 0.42, 0.18), { depth: 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
    geo.center();
    const tex = palha();
    const mat = material({ map: tex, roughness: 0.8, emissive: 0x6a4a10, borda: 1.5 });
    const mBrilho = new THREE.SpriteMaterial({ map: brilho(), color: 0xffd890, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 });
    this.estrelas = ESTRELAS.map((e) => {
      const g = new THREE.Group();
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      const s = new THREE.Sprite(mBrilho);
      s.scale.setScalar(1.6);
      g.add(m, s);
      g.position.set(e.x, colisao.alturaEm(e.x, e.z) + 1.0, e.z);
      g.visible = !estado.tem('estrelas', e.id);
      cena.add(g);
      return { ...e, g, m, yBase: g.position.y }; // altura de referência da flutuação
    });
    this.presentes = [];
    this.mPresente = [chita('#b8312b', 7), chita('#2f6b52', 8), chita('#2f5a8f', 9), chita('#e0a43a', 10)].map((t) => {
      const c = t.clone(); c.needsUpdate = true; c.repeat.set(0.6, 0.6);
      return material({ map: c, roughness: 0.8, borda: 1.2 });
    });
    this.mFita = material({ color: 0xf0c56a, roughness: 0.4, metalness: 0.3 });
  }

  criarPresentes(posCafe) {
    for (const p of this.presentes) this.cena.remove(p.g);
    this.presentes = PRESENTES.map((p, i) => {
      const x = p.x ?? posCafe.x, z = p.z ?? posCafe.z;
      const g = new THREE.Group();
      const s = 0.5 + (i % 3) * 0.08;
      const caixa = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s), this.mPresente[i % 4]);
      caixa.position.y = s * 0.4;
      const f1 = new THREE.Mesh(new THREE.BoxGeometry(s + 0.02, s * 0.8 + 0.02, 0.07), this.mFita);
      f1.position.y = s * 0.4;
      const f2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, s * 0.8 + 0.02, s + 0.02), this.mFita);
      f2.position.y = s * 0.4;
      for (const l of [-1, 1]) {
        const laco = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 12), this.mFita);
        laco.position.set(l * 0.07, s * 0.8 + 0.06, 0);
        laco.rotation.y = Math.PI / 2;
        laco.rotation.x = l * 0.4;
        g.add(laco);
      }
      const brilhoP = new THREE.Sprite(new THREE.SpriteMaterial({ map: brilho(), color: 0xfff0c0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.0 }));
      brilhoP.scale.setScalar(2);
      brilhoP.position.y = 0.5;
      g.add(caixa, f1, f2, brilhoP);
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      fundirFilhos(g);
      g.position.set(x, this.col.alturaEm(x, z), z);
      g.rotation.y = i * 1.3;
      g.visible = !this.estado.tem('presentes', p.id);
      this.cena.add(g);
      return { ...p, x, z, g, brilho: brilhoP };
    });
  }

  mostrarPresentes(sim) {
    for (const p of this.presentes) p.g.visible = sim && !this.estado.tem('presentes', p.id);
  }

  // retorna o que foi coletado neste quadro
  atualizar(dt, t, jogadores, cacaAtiva) {
    const coletados = [];
    for (const e of this.estrelas) {
      if (!e.g.visible) continue;
      e.m.rotation.y += dt * 1.6;
      e.g.position.y = e.yBase + Math.sin(t * 2 + e.x) * 0.08;
      for (const j of jogadores) {
        if (Math.hypot(j.pos.x - e.x, j.pos.z - e.z) < 1.3 && Math.abs(j.pos.y + 1 - e.g.position.y) < 2) {
          e.g.visible = false;
          coletados.push({ tipo: 'estrela', item: e, quem: j });
          break;
        }
      }
    }
    if (cacaAtiva) {
      for (const p of this.presentes) {
        if (!p.g.visible) continue;
        let perto = Infinity;
        for (const j of jogadores) perto = Math.min(perto, Math.hypot(j.pos.x - p.x, j.pos.z - p.z));
        // brilha quando alguém chega perto (pista visual)
        p.brilho.material.opacity = Math.max(0, 1 - perto / 9) * (0.6 + 0.4 * Math.sin(t * 5));
        p.g.position.y = this.col.alturaEm(p.x, p.z) + Math.max(0, Math.sin(t * 3)) * 0.05;
        if (perto < 1.4) {
          p.g.visible = false;
          coletados.push({ tipo: 'presente', item: p });
        }
      }
    }
    return coletados;
  }
}
