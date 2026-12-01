// Monta a ilha inteira.
import * as THREE from 'three';
import { prepararAlturas, altura, AREAS, CAMINHOS, LAGOA, MORRO, IGREJA, VILA_RUA } from './mapa.js';
import { criarTerreno } from './terreno.js';
import { Agua } from './agua.js';
import { Construtor } from './construtor.js';
import { Luzes } from './luzes.js';
import { Vegetacao } from './vegetacao.js';
import { construirPraca } from './praca.js';
import { construirVila } from './vila.js';
import { construirMercado } from './mercado.js';
import { construirPraia, QUIOSQUE } from './praia.js';
import { construirBosque, atualizarBosque } from './bosque.js';
import { construirMirante } from './mirante.js';
import { Coletaveis } from './coletaveis.js';
import { Fauna } from './fauna.js';
import { Boneco } from '../personagens/boneco.js';
import { Animador } from '../personagens/poses.js';
import { criarAleatorio, distSegmento } from '../nucleo/util.js';

function livre(x, z, margem = 2) {
  for (const c of CAMINHOS) for (let i = 0; i < c.pts.length - 1; i++) {
    if (distSegmento(x, z, c.pts[i][0], c.pts[i][1], c.pts[i + 1][0], c.pts[i + 1][1]) < c.largura / 2 + margem) return false;
  }
  if (Math.hypot(x, z) < AREAS.praca.r + 2) return false;
  if (Math.hypot(x - AREAS.mercado.x, z - AREAS.mercado.z) < AREAS.mercado.r + 1) return false;
  if (x > VILA_RUA.x0 - 4 && x < VILA_RUA.x1 + 5 && Math.abs(z) < 15) return false;
  if (Math.abs(x - IGREJA.x) < 10 && Math.abs(z - IGREJA.z) < 10) return false;
  if (Math.hypot(x - LAGOA.x, z - LAGOA.z) < LAGOA.r + 2) return false;
  if (Math.hypot(x - AREAS.segredo.x, z - AREAS.segredo.z) < AREAS.segredo.r + 6) return false;
  if (Math.hypot(x - MORRO.x, z - MORRO.z) < MORRO.topo + 3) return false;
  return true;
}

export async function construirMundo(ctx, progresso = async () => {}) {
  const { cena, col } = ctx;
  prepararAlturas();
  await progresso(0.15, 'moldando a ilha');
  ctx.terreno = criarTerreno();
  cena.add(ctx.terreno);
  ctx.agua = new Agua(cena);
  const k = (ctx.k = new Construtor());
  const luzes = (ctx.luzes = new Luzes(cena));
  const veg = (ctx.veg = new Vegetacao(cena));

  await progresso(0.3, 'erguendo a praça e a capela');
  construirPraca(ctx);
  await progresso(0.42, 'pintando o casario');
  construirVila(ctx);
  await progresso(0.52, 'armando as barracas');
  construirMercado(ctx);
  await progresso(0.6, 'estendendo as cangas');
  construirPraia(ctx);
  await progresso(0.7, 'plantando o bosque');
  construirBosque(ctx);
  construirMirante(ctx);

  // vegetação de transição entre as áreas
  await progresso(0.78, 'espalhando coqueiros e flores');
  const r = criarAleatorio(1717);
  const tiposMeio = ['mangueira', 'flamboyant', 'ipe-amarelo', 'ipe-rosa', 'cajueiro'];
  let n = 0;
  for (let t = 0; t < 1500 && n < 70; t++) {
    const x = -24 + r() * 110, z = -90 + r() * 122;
    const h = altura(x, z);
    if (h < 1.3 || z > 28 || !livre(x, z, 3)) continue;
    if (r() < 0.4) veg.coqueiro(x, z, col, 0.8 + r() * 0.4);
    else veg.arvore(tiposMeio[n % tiposMeio.length], x, z, col, 0.8 + r() * 0.5);
    n++;
  }
  for (let i = 0; i < 4200; i++) {
    const x = -95 + r() * 190, z = -95 + r() * 125;
    const h = altura(x, z);
    if (h < 1.0 || !livre(x, z, 0.6)) continue;
    const s = r();
    if (s < 0.9) veg.planta('tufo', x, z, 0.8 + r() * 0.9);
    else if (s < 0.95) veg.planta('arbusto', x, z, 0.6 + r() * 0.5);
    else if (s < 0.98) veg.planta('hibisco', x, z, 0.6);
    else veg.planta('bromeliaL', x, z, 0.8);
  }
  // rochas na costa
  for (let i = 0; i < 120; i++) {
    const a = r() * Math.PI * 2;
    if (Math.sin(a) > 0.5) continue; // não na praia
    for (let d = 70; d < 110; d += 1) {
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const h = altura(x, z);
      if (h < 0.6) {
        if (h > -2.5) veg.rocha(x, z, 0.9 + r() * 2.2, h > -0.4 ? col : null);
        break;
      }
    }
  }
  veg.fechar();

  await progresso(0.86, 'acendendo as luzes');
  ctx.estrutura = k.finalizar(cena, 'arquitetura');
  luzes.finalizar();

  // Noel de bermuda no quiosque
  const noel = new Boneco({
    nome: 'Noel', altura: 1.72, corpo: 'forte', pele: '#e7b48e', rosto: 'redondo', olhos: '#3e6a8a', sobrancelha: 'grossa',
    labios: '#b0705f', cabeloEstilo: 'curto', cabeloCor: '#f2efe8', barba: 'cheia', oculos: true, roupa: 'camisa',
    roupaCor: '#c8322b', roupaCor2: '#f3ead8', calcado: '#8a5a3b', acessorio: 'fitinha', gorro: true,
  });
  // o Noel fica na frente do quiosque, de chinelo na areia
  const NX = QUIOSQUE.x - 2.6, NZ = QUIOSQUE.z + 2.6;
  const ny = altura(NX, NZ);
  noel.raiz.position.set(NX, ny, NZ);
  noel.raiz.rotation.y = 0.35;
  ctx.col.circulo(NX, NZ, 0.45);
  ctx.posNoel = { x: NX, z: NZ };
  noel.raiz.scale.set(1.12, 1, 1.12); // barriguinha
  cena.add(noel.raiz);
  ctx.noel = { boneco: noel, anim: new Animador(noel) };
  ctx.inter.adicionar({
    x: NX, y: ny, z: NZ, raio: 2.4, rotulo: 'Conversar com o Noel', alturaDica: 2.4,
    acao: (p) => ctx.jogo.falarNoel(p),
  });

  ctx.coletaveis = new Coletaveis(cena, col, ctx.estado);
  const cafe = (ctx.portas || []).find((p) => p.tipo === 'cafe');
  ctx.coletaveis.criarPresentes(cafe ? { x: cafe.x + 1.6, z: -VILA_RUA.largura / 2 - 0.2 } : { x: 30, z: -3 });
  ctx.coletaveis.mostrarPresentes(ctx.estado.d.cacaAtiva);
  ctx.fauna = new Fauna(cena, ctx);
  await progresso(0.95, 'chamando o Caramelo');
}

export function atualizarMundo(ctx, dt, t, noite, jogador) {
  ctx.luzes.atualizar(dt, t, noite, jogador.pos);
  ctx.arvore.atualizar(dt, t, noite);
  atualizarBosque(ctx, dt, t, noite, jogador);
  ctx.fauna.atualizar(dt, t, noite, jogador);
  // relógio da capela marca a hora do jogo
  const h = ctx.ambiente.hora;
  ctx.relogio.pH.rotation.z = -((h % 12) / 12) * Math.PI * 2;
  ctx.relogio.pM.rotation.z = -((h % 1)) * Math.PI * 2;
  // sino balançando
  if (ctx.sino.userData.bate > 0) {
    ctx.sino.userData.bate -= dt;
    ctx.sino.rotation.x = Math.sin(t * 6) * 0.5 * Math.min(1, ctx.sino.userData.bate);
  }
  // Noel: tchauzinho de vez em quando
  const n = ctx.noel;
  if (n) {
    const { x: NX, z: NZ } = ctx.posNoel;
    const perto = Math.hypot(jogador.pos.x - NX, jogador.pos.z - NZ) < 9;
    if (perto && n.anim.estado !== 'acenar' && Math.random() < dt * 0.25) { n.anim.definir('acenar'); n.tAceno = 2; }
    if (n.tAceno > 0) { n.tAceno -= dt; if (n.tAceno <= 0) n.anim.definir('parado'); }
    if (perto) n.boneco.raiz.rotation.y = n.boneco.raiz.rotation.y + Math.atan2(Math.sin(Math.atan2(jogador.pos.x - NX, jogador.pos.z - NZ) - n.boneco.raiz.rotation.y), Math.cos(Math.atan2(jogador.pos.x - NX, jogador.pos.z - NZ) - n.boneco.raiz.rotation.y)) * Math.min(1, dt * 2);
    n.anim.atualizar(dt);
  }
}

export { THREE };
