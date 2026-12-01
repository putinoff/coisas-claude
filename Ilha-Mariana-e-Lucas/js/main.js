// Ilha de Natal — Lucas & Mariana
// Ponto de partida: monta o motor, a ilha, os personagens e roda o laço do jogo.
import * as THREE from 'three';
import { Motor } from './nucleo/motor.js';
import { Entrada } from './nucleo/entrada.js';
import { Camera } from './nucleo/camera.js';
import { Colisao } from './nucleo/colisao.js';
import { Interacoes } from './nucleo/interacao.js';
import { Estado } from './nucleo/estado.js';
import { Audio } from './nucleo/audio.js';
import { Interface } from './ui/interface.js';
import { Ambiente, direcaoSol } from './mundo/ambiente.js';
import { construirMundo } from './mundo/mundo.js';
import { Fogos } from './mundo/fogos.js';
import { UNI } from './mundo/materiais.js';
import { Jogo } from './jogo.js';

const espera = () => new Promise((r) => setTimeout(r, 0));

async function iniciar() {
  const canvas = document.getElementById('cena');
  const motor = new Motor(canvas);
  const ui = new Interface();
  const audio = new Audio();
  const ctx = {
    motor, ui, audio,
    cena: motor.cena,
    entrada: new Entrada(canvas),
    camera: new Camera(motor.camera),
    col: new Colisao(),
    inter: new Interacoes(),
    estado: new Estado(),
  };
  ctx.camera.colisao = ctx.col;
  window.__ilha = ctx; // útil para depurar no console

  // o som só pode começar depois de um gesto do usuário
  const destravar = () => { audio.iniciar(); removeEventListener('pointerdown', destravar); removeEventListener('keydown', destravar); };
  addEventListener('pointerdown', destravar);
  addEventListener('keydown', destravar);

  ctx.ambiente = new Ambiente(motor.cena);
  // tamanho da sombra acompanha a qualidade escolhida (também quando ela muda no menu de opções)
  motor.aoQualidade = (m) => {
    const s = ctx.ambiente.sol.shadow;
    if (s.mapSize.x === m.sombraTam) return;
    s.mapSize.set(m.sombraTam, m.sombraTam);
    if (s.map) { s.map.dispose(); s.map = null; }
  };
  motor.aoQualidade(motor);
  ctx.fogos = new Fogos(motor.cena, audio);

  await construirMundo(ctx, async (p, texto) => { ui.carregamento(p, texto); await espera(); });
  ui.carregamento(0.97, 'chamando Lucas e Mariana');
  await espera();
  const jogo = new Jogo(ctx);

  // primeira renderização (compila shaders antes de mostrar)
  ctx.camera.modo = 'orbita';
  ctx.camera.atualizar(0.016, ctx.entrada, jogo.jog.pos, 0, false);
  ctx.ambiente.atualizar(0, new THREE.Vector3(), motor.camera);
  motor.renderer.compile(motor.cena, motor.camera);
  ui.carregamento(1, 'pronto');

  let t = 0, ultimo = performance.now();
  const alvoSombra = new THREE.Vector3();
  function quadro(agora) {
    // o timestamp do rAF pode ser anterior ao performance.now() guardado: nunca deixa o dt negativo
    const dt = Math.max(0, Math.min(0.05, (agora - ultimo) / 1000));
    ultimo = agora;
    // na pausa o mundo congela (vento, água, fogos); a interface segue respondendo
    const dtMundo = jogo.pausaMundo ? 0 : dt;
    t += dtMundo;
    UNI.uTempo.value = t;
    jogo.atualizar(dt, t);
    const foco = jogo.iniciado ? jogo.jog.pos : new THREE.Vector3(0, 2, 0);
    alvoSombra.copy(foco);
    ctx.ambiente.atualizar(dt, alvoSombra, motor.camera);
    ctx.agua.atualizar(ctx.ambiente, direcaoSol(ctx.ambiente.hora));
    ctx.fogos.atualizar(dtMundo);
    if (!jogo.iniciado) ctx.camera.atualizar(dt, ctx.entrada, foco, 0, false);
    motor.renderizar(t, ctx.ambiente.noite);
    ctx.entrada.fimDoQuadro();
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);
  // avança a simulação sem desenhar (usado nos testes automáticos)
  ctx.simular = (seg, passo = 1 / 30) => {
    for (let k = 0; k < seg / passo; k++) {
      t += passo;
      UNI.uTempo.value = t;
      jogo.atualizar(passo, t);
      ctx.ambiente.atualizar(passo, jogo.jog.pos, motor.camera);
      ctx.fogos.atualizar(passo);
      ctx.entrada.fimDoQuadro();
    }
  };

  const comecar = (quem) => {
    if (jogo.iniciado) return;
    audio.iniciar();
    audio.sfx('abrir');
    jogo.comecar(quem);
  };
  ui.mostrarEscolha(comecar);
  jogo.rede.ligarMenu(comecar); // criar sala / entrar com código (multiplayer online)
  audio.musica('menu');
}

iniciar().catch((e) => {
  console.error(e);
  const p = document.getElementById('carregandoTexto');
  if (p) p.textContent = 'Algo deu errado ao montar a ilha: ' + e.message;
});
