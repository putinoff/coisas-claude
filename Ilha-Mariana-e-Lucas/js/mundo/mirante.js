// Mirante das Estrelas: deque de madeira no alto do morro, guarda-corpo, luneta e banco para dois.
import * as THREE from 'three';
import { MORRO, CAMINHOS, altura } from './mapa.js';
import { COR } from './paleta.js';
import { material } from './materiais.js';
import { letreiro } from './texturas.js';
import { banco, placa } from './arquitetura.js';

export function construirMirante(ctx) {
  const { cena, k, col, luzes, veg, inter } = ctx;
  const x = MORRO.x, z = MORRO.z, y = altura(x, z);
  const R = 6.2;
  ctx.mirante = { x, z, y };
  // deque
  k.cilindro(k.mats.madeira, COR.madeiraClara, R, R, 0.25, x, y - 0.1, z, 20);
  col.plataforma(x - R, x + R, z - R, z + R, y + 0.15, R);
  // guarda-corpo com abertura para a trilha (que chega pelo sul/leste)
  // a abertura do guarda-corpo fica onde a trilha realmente chega (último ponto)
  const entrada = Math.atan2(CAMINHOS[6].pts.at(-1)[1] - z, CAMINHOS[6].pts.at(-1)[0] - x);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2, a2 = ((i + 1) / 28) * Math.PI * 2;
    const meio = (a + a2) / 2;
    if (Math.abs(Math.atan2(Math.sin(meio - entrada), Math.cos(meio - entrada))) < 0.32) continue;
    const px = x + Math.cos(a) * R, pz = z + Math.sin(a) * R;
    k.cilindro(k.mats.madeira, COR.madeiraEscura, 0.06, 0.07, 1.05, px, y, pz, 6);
    const qx = x + Math.cos(a2) * R, qz = z + Math.sin(a2) * R;
    const comp = Math.hypot(qx - px, qz - pz);
    const rot = -Math.atan2(qz - pz, qx - px);
    k.caixa(k.mats.madeira, COR.madeira, comp, 0.08, 0.1, (px + qx) / 2, y + 1.0, (pz + qz) / 2, rot);
    k.caixa(k.mats.madeira, COR.madeira, comp, 0.05, 0.05, (px + qx) / 2, y + 0.5, (pz + qz) / 2, rot);
    col.circulo((px + qx) / 2, (pz + qz) / 2, 0.45, { topoCam: y + 1.2 });
    if (i % 4 === 0) luzes.varal(new THREE.Vector3(px, y + 1.15, pz), new THREE.Vector3(x + Math.cos(a + Math.PI / 7 * 2) * R, y + 1.15, z + Math.sin(a + Math.PI / 7 * 2) * R), { queda: 0.25, espaco: 0.4 });
  }
  // banco virado para a ilha (sudeste) e luneta
  const vista = Math.atan2(0 - x, 0 - z); // olhando para a praça
  const bx = x + Math.sin(vista) * 2.6, bz = z + Math.cos(vista) * 2.6;
  const b = banco(k, col, bx, bz, vista, COR.madeira, 'madeira');
  inter.adicionar({
    x: bx - Math.sin(vista) * 0.9, y: b.y, z: bz - Math.cos(vista) * 0.9, raio: 2.0, rotulo: 'Sentar juntos e ver o céu', alturaDica: 1.3,
    acao: () => ctx.jogo.sentarMirante(b),
  });
  ctx.mirante.banco = b;
  const lx = x + Math.sin(vista + 0.9) * 4.2, lz = z + Math.cos(vista + 0.9) * 4.2;
  const ly = y + 0.15;
  k.em(lx, ly, lz, vista, () => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const g = new THREE.CylinderGeometry(0.025, 0.03, 1.3, 5);
      k.geo(k.mats.liso, COR.ferro, g, Math.cos(a) * 0.25, 0.6, Math.sin(a) * 0.25, Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3);
    }
    const tubo = new THREE.CylinderGeometry(0.07, 0.1, 1.0, 12);
    k.geo(k.mats.brilho, COR.ouro, tubo, 0, 1.35, 0.1, Math.PI / 2 - 0.35, 0, 0);
  });
  col.circulo(lx, lz, 0.4);
  inter.adicionar({ x: lx, y: ly, z: lz, raio: 1.8, rotulo: 'Olhar pela luneta', alturaDica: 1.9, acao: (p) => ctx.jogo.luneta(p, { x: lx, y: ly + 1.4, z: lz }) });
  // placa
  const pl = placa(cena, letreiro('Mirante das Estrelas', { fundo: '#1f2a4a', tinta: '#f0c56a', borda: '#f3ead8' }), x + Math.cos(entrada) * (R + 0.6) , y + 1.6, z + Math.sin(entrada) * (R + 0.6), Math.atan2(Math.cos(entrada), Math.sin(entrada)), 2.4, 0.55);
  void pl;
  // lanternas na trilha de subida
  const trilha = CAMINHOS[6].pts;
  for (let i = 1; i < trilha.length; i++) {
    const [ax, az] = trilha[i - 1], [cx, cz] = trilha[i];
    const lado = i % 2 ? 1 : -1;
    const dx = cx - ax, dz = cz - az, l = Math.hypot(dx, dz);
    const px = (ax + cx) / 2 + (-dz / l) * 2 * lado, pz = (az + cz) / 2 + (dx / l) * 2 * lado;
    luzes.poste(k, px, pz, 2.6, 0x3a2a20);
    col.circulo(px, pz, 0.2);
  }
  // flores e capim na encosta
  for (let i = 0; i < 160; i++) {
    const a = Math.random() * Math.PI * 2, d = R + 2 + Math.random() * 24;
    const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    const h = altura(px, pz);
    if (h < 2) continue;
    veg.planta(Math.random() < 0.85 ? 'tufo' : 'bromeliaL', px, pz, 1 + Math.random() * 0.6);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3, d = R + 4 + (i % 3) * 3;
    const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    if (Math.abs(Math.atan2(Math.sin(a - entrada), Math.cos(a - entrada))) < 0.5) continue;
    veg.arvore(i % 2 ? 'ipe-amarelo' : 'ipe-rosa', px, pz, col, 0.9);
  }
}
