// Mercadinho do Caju: barracas em roda de um cajueiro iluminado.
import * as THREE from 'three';
import { AREAS, altura } from './mapa.js';
import { letreiro } from './texturas.js';
import { COR } from './paleta.js';
import { barraca, placa } from './arquitetura.js';

// produtos desenhados com formas simples sobre o balcão
const P = {
  frutas: (k) => {
    const c = [[0xe0a43a, 0.12], [0xd2443a, 0.1], [0x6a9a3a, 0.18], [0xf0c56a, 0.11], [0xe27d3a, 0.1]];
    for (let i = 0; i < 14; i++) { const [cor, s] = c[i % c.length]; k.esfera(k.mats.liso, cor, s, -1.05 + (i % 7) * 0.33, 1.1 + s, 0.0 + Math.floor(i / 7) * 0.35, 1, i % 5 === 2 ? 1.4 : 1, 1, 8); }
    k.cilindro(k.mats.liso, 0xc89a3a, 0.11, 0.14, 0.32, 1.1, 1.0, 0.4, 8); // abacaxi
    k.geo(k.mats.folha, 0x3d7a46, new THREE.ConeGeometry(0.1, 0.25, 5), 1.1, 1.45, 0.4);
  },
  panetone: (k) => {
    for (let i = 0; i < 5; i++) {
      k.cilindro(k.mats.liso, 0xb8742e, 0.16, 0.16, 0.22, -0.9 + i * 0.45, 1.0, 0.1, 12);
      k.esfera(k.mats.liso, 0xc98a3e, 0.16, -0.9 + i * 0.45, 1.22, 0.1, 1, 0.55, 1, 10);
      k.cilindro(k.mats.tecido, 0xb8312b, 0.165, 0.165, 0.06, -0.9 + i * 0.45, 1.04, 0.1, 12, true);
    }
    for (let i = 0; i < 4; i++) k.caixa(k.mats.liso, 0xe9b866, 0.3, 0.06, 0.16, -0.7 + i * 0.45, 1.0, 0.5); // rabanadas
  },
  doces: (k) => {
    for (let i = 0; i < 12; i++) k.esfera(k.mats.liso, i % 3 ? 0x4a2a1a : 0xf3ead8, 0.05, -1 + (i % 6) * 0.15, 1.04, (Math.floor(i / 6)) * 0.15, 1, 1, 1, 6);
    for (let i = 0; i < 4; i++) k.caixa(k.mats.liso, 0xf0e2c0, 0.25, 0.07, 0.25, 0.2 + (i % 2) * 0.35, 1.0, (i > 1 ? 0.35 : 0)); // cocadas
    k.caixa(k.mats.liso, 0xa86a3a, 0.3, 0.05, 0.3, 0.95, 1.0, 0.2); // pé de moleque
  },
  barro: (k) => {
    for (let i = 0; i < 6; i++) {
      const x = -1 + i * 0.4;
      k.geo(k.mats.liso, [0x8a5a3b, 0xb8743e, 0x6a4028][i % 3], new THREE.ConeGeometry(0.1, 0.35, 8), x, 1.17, 0.1);
      k.esfera(k.mats.liso, 0x8a5a3b, 0.06, x, 1.4, 0.1, 1, 1, 1, 8);
    }
    for (let i = 0; i < 3; i++) k.cilindro(k.mats.liso, COR.terracota, 0.12, 0.08, 0.25, -0.6 + i * 0.6, 1.0, 0.5, 10);
  },
  rendas: (k) => {
    for (let i = 0; i < 4; i++) k.geo(k.mats.tecido, 0xf6f1e6, new THREE.PlaneGeometry(0.6, 0.9), -1.0 + i * 0.66, 1.65, -0.45, 0, 0, 0);
    k.caixa(k.mats.madeira, COR.madeiraEscura, 2.6, 0.04, 0.04, 0, 2.1, -0.45);
  },
  cartoes: (k) => {
    for (let i = 0; i < 10; i++) k.caixa(k.mats.liso, [0xb8312b, 0x2f6b3a, 0xe0a43a, 0xf3ead8, 0x2f5a8f][i % 5], 0.22, 0.3, 0.02, -1.0 + (i % 5) * 0.5, 1.0 + Math.floor(i / 5) * 0.32, 0.4 - Math.floor(i / 5) * 0.2, 0.1);
  },
  coco: (k) => {
    for (let i = 0; i < 6; i++) k.esfera(k.mats.liso, 0x6a8a3a, 0.16, -0.9 + i * 0.36, 1.13, 0.15, 1, 1.1, 1, 10);
    for (let i = 0; i < 3; i++) k.cilindro(k.mats.liso, 0xf3ead8, 0.12, 0.12, 0.22, -0.5 + i * 0.5, 1.0, 0.55, 10);
  },
  flores: (k) => {
    for (let i = 0; i < 6; i++) {
      const x = -1 + i * 0.4;
      k.cilindro(k.mats.liso, COR.terracota, 0.12, 0.09, 0.2, x, 1.0, 0.1, 10);
      k.esfera(k.mats.folha, 0x3d7a46, 0.15, x, 1.3, 0.1, 1, 1, 1, 8);
      k.esfera(k.mats.liso, [0xd8333f, 0xe0a43a, 0xe27d8e][i % 3], 0.08, x + 0.05, 1.42, 0.15, 1, 1, 1, 6);
    }
  },
};

export const BARRACAS = [
  { id: 'frutas', nome: 'Frutas da Estação', toldo: 'listrasVerde', itens: [
    ['Caju', 'Doce e azedinho. Dezembro é a safra — a castanha vem de brinde.'],
    ['Manga espada', 'Daquelas que escorrem até o cotovelo.'],
    ['Abacaxi pérola', 'Cortado na hora, com hortelã.'] ] },
  { id: 'panetone', nome: 'Panetone & Rabanada', toldo: 'listras', itens: [
    ['Chocotone de cupuaçu', 'Receita da casa: massa de fermentação lenta e gotas de cupuaçu.'],
    ['Rabanada', 'Pão dormido, leite, canela e açúcar. O cheiro do Natal brasileiro.'],
    ['Pernil desfiado', 'No pão francês, para comer andando.'] ] },
  { id: 'doces', nome: 'Doces da Vó', toldo: 'listrasAzul', itens: [
    ['Cocada de forno', 'Queimadinha por cima, macia por dentro.'],
    ['Brigadeiro', 'Enrolado na hora, granulado de verdade.'],
    ['Pé de moleque', 'Amendoim torrado e rapadura.'] ] },
  { id: 'barro', nome: 'Arte de Barro', toldo: 'listras', itens: [
    ['Bonecos de barro', 'Pequenas cenas da vida: forró, feira, presépio.'],
    ['Moringa', 'Deixa a água fresquinha mesmo no calor de dezembro.'],
    ['Pássaro de barro', 'Pintado à mão em azul e ocre.'] ] },
  { id: 'rendas', nome: 'Rendas de Bilro', toldo: 'listrasVerde', itens: [
    ['Toalha de renda', 'Feita em semanas, ponto por ponto, nos bilros de madeira.'],
    ['Enfeite de renda', 'Estrela de renda para pendurar na árvore.'],
    ['Leque', 'Para os dias de sol forte.'] ] },
  { id: 'cartoes', nome: 'Cartões de Natal', toldo: 'listrasAzul', itens: [
    ['Cartão de xilogravura', 'Impresso em madeira entalhada, como nos cordéis.'],
    ['Cordel de Natal', '"O Natal na Ilha Encantada", em versos rimados.'],
    ['Selo da ilha', 'Para mandar uma carta pelo correio dos coqueiros.'] ] },
  { id: 'coco', nome: 'Água de Coco & Sorvete', toldo: 'listras', itens: [
    ['Água de coco', 'Gelada, direto no coco, com canudinho.'],
    ['Sorvete de tapioca', 'Cremoso, com canela por cima.'],
    ['Picolé de cajá', 'Azedinho na medida.'] ] },
  { id: 'flores', nome: 'Flores do Sertão', toldo: 'listrasVerde', itens: [
    ['Bico-de-papagaio', 'A flor vermelha do Natal, plantada no quintal.'],
    ['Helicônia', 'Tropical, de um laranja que parece pintado.'],
    ['Orquídea', 'Branquinha, para enfeitar a mesa da ceia.'] ] },
];

export function construirMercado(ctx) {
  const { cena, k, col, luzes, veg, inter } = ctx;
  const { x: mx, z: mz } = AREAS.mercado;
  // cajueiro iluminado no centro
  veg.arvore('cajueiro', mx, mz, col, 1.3);
  const yc = altura(mx, mz);
  const raio = 9.5;
  const pontas = [];
  BARRACAS.forEach((b, i) => {
    const a = (i / BARRACAS.length) * Math.PI * 2 + Math.PI / 8;
    const x = mx + Math.cos(a) * raio, z = mz + Math.sin(a) * raio;
    const rot = Math.atan2(mx - x, mz - z);
    const info = barraca(k, col, x, z, rot, k.mats[b.toldo], [P[b.id]]);
    // letreiro no alto
    const t = letreiro(b.nome, { largura: 512, altura: 110, fundo: ['#2f6b52', '#a8312b', '#2f5a8f', '#e0a43a'][i % 4] });
    const pl = placa(cena, t, x + Math.sin(rot) * 1.25, info.y + 2.85, z + Math.cos(rot) * 1.25, rot, 2.4, 0.5);
    pl.rotation.x = -0.1;
    inter.adicionar({
      x: info.frente.x, y: info.y, z: info.frente.z, raio: 2.2, rotulo: `Ver: ${b.nome}`, alturaDica: 2.0,
      acao: (p) => ctx.jogo.abrirBarraca(b, p),
    });
    pontas.push(new THREE.Vector3(x - Math.sin(rot) * 0.4, info.y + 2.7, z - Math.cos(rot) * 0.4));
  });
  // varais do cajueiro até cada barraca
  const topo = new THREE.Vector3(mx, yc + 5.5, mz);
  pontas.forEach((p, i) => {
    const dir = p.clone().sub(topo).setY(0).normalize();
    const s = topo.clone().addScaledVector(dir, 1.2);
    if (i % 2) luzes.bandeirinhas(s, p, { queda: 0.9 }); else luzes.varal(s, p, { queda: 0.8, espaco: 0.4 });
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const x = mx + Math.cos(a) * 4.6, z = mz + Math.sin(a) * 4.6;
    luzes.poste(k, x, z, 3.0);
    col.circulo(x, z, 0.2);
  }
  // mesas compridas de feira
  for (const a of [0.0, Math.PI]) {
    const x = mx + Math.cos(a + 0.4) * 3.2, z = mz + Math.sin(a + 0.4) * 3.2;
    const y = altura(x, z);
    k.caixa(k.mats.madeira, COR.madeiraClara, 2.4, 0.08, 0.8, x, y + 0.75, z, a);
    for (const l of [-1, 1]) k.caixa(k.mats.madeira, COR.madeiraEscura, 0.08, 0.75, 0.7, x + Math.cos(a) * l, y, z - Math.sin(a) * l, a);
    for (const l of [-0.65, 0.65]) k.caixa(k.mats.madeira, COR.madeira, 2.4, 0.06, 0.3, x - Math.sin(a) * l, y + 0.45, z - Math.cos(a) * l, a);
    col.caixa(x, z, 2.4, 2.0, a, { topo: y + 0.85 });
  }
}
