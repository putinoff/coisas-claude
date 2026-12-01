// Praia do Noel de Bermuda: guarda-sóis, quiosque de sapê, píer com luzes,
// jangada na areia, árvore de Natal de areia e conchas, e a roda de altinha.
import * as THREE from 'three';
import { PIER, PASSARELA, altura } from './mapa.js';
import { COR } from './paleta.js';
import { quiosque, guardaSol, cadeiraPraia, pier, passarela, placa } from './arquitetura.js';
import { letreiro } from './texturas.js';
import { criarAleatorio } from '../nucleo/util.js';

export const ALTINHA = { x: -16, z: 49 };
export const QUIOSQUE = { x: 12, z: 45 };

export function construirPraia(ctx) {
  const { cena, k, col, luzes, veg, inter } = ctx;
  const r = criarAleatorio(71);
  passarela(k, PASSARELA);
  ctx.alturaPier = pier(k, col, PIER);
  col.plataforma(PIER.x - PIER.largura / 2, PIER.x + PIER.largura / 2, PIER.z0 - 0.5, PIER.z1, ctx.alturaPier);
  col.plataforma(PIER.x - 2.5, PIER.x + 2.5, PIER.z1 - 0.5, PIER.z1 + 3.5, ctx.alturaPier);

  // quiosque do Noel
  const q = quiosque(k, col, QUIOSQUE.x, QUIOSQUE.z);
  placa(cena, letreiro('Quiosque do Noel', { fundo: '#a8312b', tinta: '#f3ead8', borda: '#f0c56a' }), QUIOSQUE.x, q.y + 2.25, QUIOSQUE.z + 2.0, 0, 2.2, 0.5);
  for (const dx of [-1.2, 0, 1.2]) {
    k.cilindro(k.mats.madeira, COR.madeiraEscura, 0.2, 0.2, 0.06, QUIOSQUE.x + dx, q.y + 0.62, QUIOSQUE.z + 2.45, 10);
    k.cilindro(k.mats.liso, COR.ferro, 0.03, 0.05, 0.62, QUIOSQUE.x + dx, q.y, QUIOSQUE.z + 2.45, 6);
  }
  // cocos e um mini pinheiro de coco no balcão
  for (let i = 0; i < 4; i++) k.esfera(k.mats.liso, 0x6a8a3a, 0.14, QUIOSQUE.x - 0.9 + i * 0.6, q.y + 1.18, QUIOSQUE.z + 1.45, 1, 1.1, 1, 8);

  // guarda-sóis e cangas
  const toldos = [k.mats.listras, k.mats.listrasVerde, k.mats.listrasAzul];
  const pontos = [[-30, 44], [-22, 46], [-6, 44], [3, 49], [26, 44], [33, 47], [-36, 48], [40, 43]];
  pontos.forEach(([x, z], i) => {
    guardaSol(k, col, x, z, toldos[i % 3]);
    cadeiraPraia(k, x - 1.1, z + 0.9, Math.PI + 0.3, toldos[(i + 1) % 3]);
  });

  // árvore de Natal de areia com conchas e estrela-do-mar
  const ax = 4, az = 54, ay = altura(ax, az);
  for (let i = 0; i < 4; i++) {
    k.geo(k.mats.liso, 0xe6cf9a, new THREE.ConeGeometry(1.3 - i * 0.28, 0.9, 16), ax, ay + 0.4 + i * 0.6, az);
  }
  for (let i = 0; i < 22; i++) {
    const t = r(), a = r() * Math.PI * 2;
    const yy = ay + 0.2 + t * 2.3, rr = (1.25 - t * 1.0) * 0.95;
    k.esfera(k.mats.liso, [0xf3ead8, 0xe8a0a0, 0xf0c56a, 0xd9e0e6][i % 4], 0.07, ax + Math.cos(a) * rr, yy, az + Math.sin(a) * rr, 1.3, 0.6, 1, 6);
  }
  const est = new THREE.Shape();
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2; const rr = i % 2 ? 0.12 : 0.3; i ? est.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : est.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  k.geo(k.mats.liso, 0xe2734a, new THREE.ExtrudeGeometry(est, { depth: 0.06, bevelEnabled: false }), ax, ay + 2.9, az);
  col.circulo(ax, az, 1.4, { topoCam: ay + 3.2 });
  inter.adicionar({
    x: ax, y: ay, z: az + 1.6, raio: 2.2, rotulo: 'Olhar a árvore de areia', alturaDica: 2.6,
    acao: (p) => ctx.jogo.dialogo('Árvore de areia', 'Alguém passou a manhã inteira moldando essa árvore com balde e pazinha. As conchas foram catadas na maré baixa e a estrela-do-mar é de cerâmica, para nenhum bichinho sair prejudicado.', p),
  });

  // jangada na areia (vela triangular)
  const jx = -32, jz = 56, jy = altura(jx, jz);
  k.em(jx, jy, jz, 0.5, () => {
    for (let i = 0; i < 6; i++) k.cilindro(k.mats.madeira, COR.madeiraClara, 0.13, 0.13, 4.2, -0.65 + i * 0.26, 0.15, -2.1, 8);
    k.caixa(k.mats.madeira, COR.madeira, 1.6, 0.06, 4.2, 0, 0.4, 0);
    k.cilindro(k.mats.madeira, COR.madeiraEscura, 0.06, 0.07, 4.6, 0, 0.4, 0.6, 6);
    const vela = new THREE.Shape();
    vela.moveTo(0, 0); vela.lineTo(0, 4.0); vela.lineTo(2.6, 0.3); vela.lineTo(0, 0);
    k.geo(k.mats.tecido, 0xf3ead8, new THREE.ShapeGeometry(vela), 0.02, 0.8, 0.6, 0, -Math.PI / 2, 0);
    k.geo(k.mats.tecido, 0xb8312b, new THREE.CircleGeometry(0.5, 16), 0.04, 2.2, 1.4, 0, -Math.PI / 2, 0);
    k.caixa(k.mats.madeira, COR.madeiraEscura, 0.5, 0.35, 0.4, 0.2, 0.45, -1.4);
  });
  col.caixa(jx, jz, 2.0, 4.6, 0.5, { topoCam: jy + 1.2 });

  // roda de altinha: bandeirinhas em círculo, cravadas na areia
  const ay2 = altura(ALTINHA.x, ALTINHA.z);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x = ALTINHA.x + Math.cos(a) * 6.2, z = ALTINHA.z + Math.sin(a) * 6.2;
    const y = altura(x, z);
    k.cilindro(k.mats.madeira, COR.madeiraClara, 0.025, 0.025, 1.2, x, y, z, 5);
    k.geo(k.mats.tecido, [0xb8312b, 0xe0a43a, 0x2f6b52][i % 3], new THREE.ConeGeometry(0.2, 0.4, 3), x + 0.12, y + 1.05, z, 0, 0, -Math.PI / 2);
  }
  placa(cena, letreiro('Roda de Altinha', { fundo: '#e0a43a', tinta: '#3a2418', borda: '#2f6b52' }), ALTINHA.x, ay2 + 1.7, ALTINHA.z - 6.6, 0, 1.8, 0.42);
  k.cilindro(k.mats.madeira, COR.madeira, 0.05, 0.05, 1.6, ALTINHA.x - 0.85, ay2, ALTINHA.z - 6.62, 5);
  k.cilindro(k.mats.madeira, COR.madeira, 0.05, 0.05, 1.6, ALTINHA.x + 0.85, ay2, ALTINHA.z - 6.62, 5);

  // coqueiros ao longo da praia e rochas nas pontas
  for (let i = 0; i < 26; i++) {
    const x = -52 + i * 4.2 + r() * 2.5;
    const z = 31 + r() * 9;
    if (Math.abs(x - PASSARELA.x) < 3 || Math.hypot(x - QUIOSQUE.x, z - QUIOSQUE.z) < 4.5) continue;
    if (altura(x, z) < 0.6) continue;
    veg.coqueiro(x, z, col, 0.85 + r() * 0.35);
  }
  for (let i = 0; i < 40; i++) {
    const lado = i % 2 ? 1 : -1;
    const x = lado * (52 + r() * 14), z = 40 + r() * 22;
    const h = altura(x, z);
    if (h < -1.5 || h > 2.5) continue;
    veg.rocha(x, z, 0.8 + r() * 1.8, col);
  }
  for (let i = 0; i < 60; i++) {
    const x = -50 + r() * 100, z = 30 + r() * 8;
    if (Math.abs(x) < 3) continue;
    veg.planta('tufo', x, z, 0.9 + r() * 0.6);
  }

  // luzes do píer e postes de bambu com lanterna na areia
  const yp = ctx.alturaPier;
  for (const l of [-1, 1]) {
    luzes.varal(new THREE.Vector3(PIER.x + l * (PIER.largura / 2 - 0.05), yp + 1.0, PIER.z0), new THREE.Vector3(PIER.x + l * (PIER.largura / 2 - 0.05), yp + 1.0, PIER.z1), { queda: 0.15, espaco: 0.6 });
  }
  for (let zz = PIER.z0 + 4; zz < PIER.z1 + 2; zz += 8) {
    luzes.poca(PIER.x, zz, 2.2);
    ctx.pocasPier = true;
  }
  for (const [x, z] of [[-8, 40], [8, 40], [-20, 41], [20, 41], [-40, 42], [36, 40]]) {
    const y = altura(x, z);
    k.cilindro(k.mats.madeira, 0xb59a5a, 0.06, 0.07, 2.6, x, y, z, 6);
    k.cilindro(k.mats.vidro, 0xffb867, 0.22, 0.18, 0.4, x, y + 2.6, z, 8);
    k.piramide(k.mats.palha, 0xffffff, 0.35, 0.3, x, y + 3.0, z, 8, 0);
    luzes.postes.push(new THREE.Vector3(x, y + 2.8, z));
    luzes.poca(x, z, 2.8);
    col.circulo(x, z, 0.15);
  }
}
