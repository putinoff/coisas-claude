// Rua das Lapinhas: casario colorido, calçadas de pedra portuguesa, bandeirinhas cruzando a rua,
// Café Cajueiro, Padaria Estrela, o Ateliê da Dona Rosa e portas que respondem.
import * as THREE from 'three';
import { VILA_RUA, CHAO, altura } from './mapa.js';
import { paralelepipedo, pedraPortuguesa, letreiro } from './texturas.js';
import { material } from './materiais.js';
import { CASAS, COR } from './paleta.js';
import { casa, placa, vaso } from './arquitetura.js';
import { criarAleatorio } from '../nucleo/util.js';

const RESPOSTAS = [
  ['Dona Cida', 'Feliz Natal, meus amores! Tem bolo de rolo esfriando na janela, passem aqui mais tarde.'],
  ['Seu Bené', 'Ô de casa! Ah, são vocês! A ceia aqui vai ter farofa de banana, venham provar!'],
  ['(silêncio)', 'Ninguém atende... mas dá para ouvir um rádio tocando baixinho lá dentro.'],
  ['Dona Lourdes', 'Vocês viram meu gato? Ele adora dormir em cima do relógio da capela.'],
  ['Tião', 'Hoje à meia-noite tem fogos na praia. Dizem que do mirante a vista é a mais bonita da ilha.'],
  ['Vó Zefa', 'Diz a lenda que no bosque tem um jardim onde neva no Natal. Eu já vi, quando era mocinha...'],
];

export function construirVila(ctx) {
  const { cena, k, col, luzes, inter } = ctx;
  const r = criarAleatorio(33);
  const { x0, x1, largura } = VILA_RUA;
  const comp = x1 - x0 + 6;
  const cxr = (x0 + x1) / 2 + 1;

  // rua de paralelepípedo
  const tr = paralelepipedo().clone(); tr.needsUpdate = true; tr.repeat.set(comp / 3, largura / 3);
  const rua = new THREE.Mesh(new THREE.PlaneGeometry(comp, largura), material({ map: tr, roughness: 0.95, borda: 0.2 }));
  rua.rotation.x = -Math.PI / 2;
  rua.position.set(cxr, CHAO + 0.025, 0);
  rua.receiveShadow = true;
  cena.add(rua);
  // calçadas de pedra portuguesa
  const tc = pedraPortuguesa().clone(); tc.needsUpdate = true; tc.repeat.set(comp / 2.2, 0.75);
  for (const l of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(comp, 0.14, 1.6), material({ map: tc, roughness: 0.9 }));
    c.position.set(cxr, CHAO + 0.07, l * (largura / 2 + 0.8));
    c.receiveShadow = true;
    cena.add(c);
  }

  // casario dos dois lados
  ctx.portas = [];
  const especiais = { norte: { 2: 'cafe' }, sul: { 1: 'padaria', 4: 'atelie' } };
  for (const lado of ['norte', 'sul']) {
    let x = x0 + 1;
    let i = 0;
    while (x < x1 - 2) {
      const w = 5 + Math.floor(r() * 3);
      const d = 7;
      const pal = CASAS[(i * 3 + (lado === 'sul' ? 5 : 0)) % CASAS.length];
      const andares = r() < 0.35 ? 2 : 1;
      const tipo = especiais[lado][i];
      const zc = lado === 'norte' ? -(largura / 2 + 1.6 + d / 2) : largura / 2 + 1.6 + d / 2;
      const rot = lado === 'norte' ? 0 : Math.PI;
      const info = casa(k, col, luzes, {
        x: x + w / 2, z: zc, rot, w, d, andares: tipo ? 1 : andares, parede: pal.parede, detalhe: pal.detalhe,
        platibanda: !tipo && r() < 0.4, rnd: r, y: CHAO,
      });
      if (tipo) ctx.portas.push({ tipo, ...info, x: x + w / 2, lado });
      else ctx.portas.push({ tipo: 'casa', ...info, x: x + w / 2, lado, resposta: RESPOSTAS[ctx.portas.length % RESPOSTAS.length] });
      x += w + 0.02;
      i++;
    }
  }
  // fecha o fim da rua com um muro baixo e vista para o mar
  k.caixa(k.mats.reboco, COR.cal, 0.5, 1.0, largura + 3, x1 + 3.5, CHAO, 0);
  k.caixa(k.mats.liso, COR.anil, 0.6, 0.12, largura + 3.1, x1 + 3.5, CHAO + 1.0, 0);
  col.caixa(x1 + 3.5, 0, 0.6, largura + 3, 0, { topoCam: CHAO + 1.2 });
  vaso(k, x1 + 2.8, -largura / 2, CHAO);
  vaso(k, x1 + 2.8, largura / 2, CHAO);

  // interações nas portas
  for (const p of ctx.portas) {
    const ponto = p.porta;
    if (p.tipo === 'casa') {
      inter.adicionar({
        x: ponto.x, y: CHAO, z: ponto.z, raio: 1.6, rotulo: 'Bater na porta', alturaDica: 2.3,
        acao: (pl) => ctx.jogo.baterPorta(pl, p.resposta, ponto),
      });
    }
  }

  // Café Cajueiro: mesinhas na calçada
  const cafe = ctx.portas.find((p) => p.tipo === 'cafe');
  if (cafe) {
    const zf = -(largura / 2 + 0.3);
    placa(cena, letreiro('Café Cajueiro', { fundo: '#2f6b52', tinta: '#f3ead8', borda: '#e0a43a' }), cafe.x, CHAO + 3.25, -(largura / 2 + 1.55), 0, 2.6, 0.62);
    for (const dx of [-1.6, 1.6]) {
      const mx = cafe.x + dx, mz = zf + 0.1;
      k.cilindro(k.mats.liso, COR.ferro, 0.04, 0.2, 0.75, mx, CHAO, mz, 8);
      k.cilindro(k.mats.liso, COR.cal, 0.45, 0.45, 0.05, mx, CHAO + 0.75, mz, 16);
      k.cilindro(k.mats.liso, 0xf3ead8, 0.05, 0.04, 0.08, mx + 0.1, CHAO + 0.8, mz, 8);
      for (const l of [-1, 1]) {
        k.caixa(k.mats.liso, COR.vermelhoNatal, 0.42, 0.05, 0.42, mx + l * 0.65, CHAO + 0.45, mz);
        k.caixa(k.mats.liso, COR.vermelhoNatal, 0.05, 0.45, 0.42, mx + l * 0.85, CHAO + 0.45, mz);
      }
      col.circulo(mx, mz, 0.55, { topo: CHAO + 0.85 });
    }
    inter.adicionar({
      x: cafe.porta.x, y: CHAO, z: cafe.porta.z, raio: 2.0, rotulo: 'Tomar um cafezinho', alturaDica: 2.4,
      acao: (pl) => ctx.jogo.cafezinho(pl, { x: cafe.x - 1.6, z: zf + 0.1 }),
    });
  }
  const padaria = ctx.portas.find((p) => p.tipo === 'padaria');
  if (padaria) {
    placa(cena, letreiro('Padaria Estrela', { fundo: '#e0a43a', tinta: '#3a2418', borda: '#a8312b' }), padaria.x, CHAO + 3.25, largura / 2 + 1.55, Math.PI, 2.6, 0.62);
    inter.adicionar({
      x: padaria.porta.x, y: CHAO, z: padaria.porta.z, raio: 2.0, rotulo: 'Entrar na padaria', alturaDica: 2.4,
      acao: (pl) => ctx.jogo.padaria(pl),
    });
  }
  const atelie = ctx.portas.find((p) => p.tipo === 'atelie');
  if (atelie) {
    placa(cena, letreiro('Ateliê da Dona Rosa', { fundo: '#e27d8e', tinta: '#3a1820', borda: '#f3ead8' }), atelie.x, CHAO + 3.25, largura / 2 + 1.55, Math.PI, 2.8, 0.62);
    inter.adicionar({
      x: atelie.porta.x, y: CHAO, z: atelie.porta.z, raio: 2.0, rotulo: 'Ateliê: trocar o visual', alturaDica: 2.4,
      acao: () => ctx.jogo.abrirAtelie(),
    });
  }

  // bandeirinhas cruzando a rua em zigue-zague + varais de luz
  const yb = CHAO + 4.1;
  for (let x = x0 + 2; x < x1; x += 5.5) {
    const a = new THREE.Vector3(x, yb, -(largura / 2 + 1.5));
    const b = new THREE.Vector3(x + 2.75, yb, largura / 2 + 1.5);
    luzes.bandeirinhas(a, b, { queda: 0.9 });
    const c = new THREE.Vector3(x + 2.75, yb + 0.2, largura / 2 + 1.5);
    const d = new THREE.Vector3(x + 5.5, yb + 0.2, -(largura / 2 + 1.5));
    luzes.varal(c, d, { queda: 0.9, espaco: 0.5 });
  }
  // lampiões na calçada
  for (let x = x0 + 4; x < x1; x += 11) {
    for (const l of [-1, 1]) {
      const z = l * (largura / 2 + 0.6);
      luzes.poste(k, x + (l > 0 ? 5 : 0), z, 3.3);
      col.circulo(x + (l > 0 ? 5 : 0), z, 0.2);
    }
  }
  // arco de entrada da vila
  const ax = x0 - 1.5;
  for (const l of [-1, 1]) {
    k.caixa(k.mats.reboco, COR.cal, 0.6, 4.2, 0.6, ax, CHAO, l * (largura / 2 + 0.4));
    k.caixa(k.mats.liso, COR.ocre, 0.7, 0.4, 0.7, ax, CHAO + 4.2, l * (largura / 2 + 0.4));
    col.caixa(ax, l * (largura / 2 + 0.4), 0.6, 0.6, 0);
  }
  k.caixa(k.mats.liso, COR.ocre, 0.5, 0.5, largura + 1.6, ax, CHAO + 4.3, 0);
  placa(cena, letreiro('Rua das Lapinhas', { fundo: '#2f5a8f' }), ax - 0.27, CHAO + 4.55, 0, -Math.PI / 2, 3, 0.7);
  luzes.varal(new THREE.Vector3(ax, CHAO + 4.25, -(largura / 2 + 0.4)), new THREE.Vector3(ax, CHAO + 4.25, largura / 2 + 0.4), { queda: 0.6, espaco: 0.3 });
}
