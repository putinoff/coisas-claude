// O jogo: personagens, câmera, interações, gestos, ações dos lugares, modo foto e painéis.
import * as THREE from 'three';
import { Personagem, atualizarJogador, atualizarPar } from './personagens/controlador.js';
import { carregarAparencia, salvarAparencia, OPCOES, PADRAO, nomeCor } from './personagens/config.js';
import { AREAS, areaEm, altura, MORRO } from './mundo/mapa.js';
import { atualizarMundo } from './mundo/mundo.js';
import { ESTRELAS, PRESENTES } from './mundo/coletaveis.js';
import { TIPOS_ENFEITE } from './mundo/arvore.js';
import { BARRACAS } from './mundo/mercado.js';
import { CARTA } from './carta.js';
import { h } from './ui/interface.js';
import { Corrida } from './jogos/corrida.js';
import { Decorar } from './jogos/decorar.js';
import { Altinha } from './jogos/altinha.js';
import { amortecer } from './nucleo/util.js';
import { Pista } from './musica/pista.js';
import { Multijogador } from './rede/multijogador.js';

const MOMENTOS = [[7.5, 'manhã'], [12, 'meio-dia'], [17.2, 'pôr do sol'], [20.5, 'noite'], [23.9, 'véspera da meia-noite']];

function texturaCoracao() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#e8506a';
  x.beginPath();
  x.moveTo(32, 56);
  x.bezierCurveTo(4, 36, 6, 8, 24, 10);
  x.bezierCurveTo(30, 11, 32, 18, 32, 18);
  x.bezierCurveTo(32, 18, 34, 11, 40, 10);
  x.bezierCurveTo(58, 8, 60, 36, 32, 56);
  x.fill();
  return new THREE.CanvasTexture(c);
}

export class Jogo {
  constructor(ctx) {
    this.ctx = ctx;
    ctx.jogo = this;
    const { cena, estado } = ctx;
    this.ap = carregarAparencia();
    if (estado.d.gorroLiberado === undefined) estado.d.gorroLiberado = false;
    this.p = {
      lucas: new Personagem('lucas', this.ap.lucas, cena),
      mariana: new Personagem('mariana', this.ap.mariana, cena),
    };
    this.p.lucas.posicionar(-0.9, 15, Math.PI);
    this.p.mariana.posicionar(0.9, 15, Math.PI);
    this.ativo = 'lucas';
    this.zona = null;
    this.tZona = 0;
    this.alvoHora = null;
    this.minijogo = null;
    this.foto = null;
    this.album = [];
    this.coracoes = [];
    this.matCoracao = new THREE.SpriteMaterial({ map: texturaCoracao(), transparent: true, depthWrite: false });
    for (const pp of Object.values(this.p)) {
      pp.anim.aoPasso = (v) => { if (pp === this.jog) ctx.audio.sfx('passo', { superficie: pp.superficie(), volume: Math.min(1, v / 4) * 0.8 }); };
      pp.aoPular = () => ctx.audio.sfx('pulo');
    }
    this.minijogos = {
      corrida: new Corrida(ctx),
      decorar: new Decorar(ctx),
      altinha: new Altinha(ctx),
    };
    ctx.ambiente.aoMeiaNoite = () => this.meiaNoite();
    ctx.ambiente.pausado = true; // o relógio só anda depois de começar
    // carrega enfeites salvos na árvore
    for (const e of estado.d.arvore) ctx.arvore.colocar(e.slot, e.tipo, e.cor);
    if (!estado.d.arvore.length) {
      // alguns enfeites de fábrica
      [[2, 'bola', 0xc8322b], [7, 'laco', 0xe0a43a], [12, 'estrela', 0xffffff], [17, 'bola', 0x2f5a8f], [22, 'laco', 0xc8322b], [27, 'estrela', 0xffffff], [32, 'bola', 0xe0a43a]]
        .forEach(([s, t, c]) => ctx.arvore.colocar(s, t, c));
    }
    if (estado.d.gorroLiberado && estado.d.cacaConcluida) { /* gorro disponível no ateliê */ }
    this.ligarUI();
    this.rede = new Multijogador(this); // jogo online (cada um no seu aparelho)
    this.musicas = new Pista(this); // aba de músicas e danças
    this.registrarConvites();
    for (const m of Object.values(this.minijogos)) m.ligarRede && m.ligarRede(this.rede);
  }

  // em dupla online o "par" é o personagem do outro jogador: nada aqui o move
  get dupla() { return !!this.rede?.emDupla; }
  get juntos() { return this.dupla ? [this.jog] : [this.jog, this.par]; }

  // o que acontece quando o parceiro aceita (ou recebe) cada convite
  registrarConvites() {
    const r = this.rede;
    const ocupado = () => (this.minijogo || this.foto || this.cinematica || this.jog.ocupado ? 'ocupado' : null);
    r.aoConvite.abraco = {
      motivo: () => ocupado() || (this.jog.pos.distanceTo(this.par.pos) > 4.5 ? 'longe' : null),
      aceitar: () => {
        // quem aceita caminha até o outro e os dois se abraçam
        const j = this.jog, p = this.par;
        const ang = Math.atan2(j.pos.x - p.pos.x, j.pos.z - p.pos.z);
        const alvo = (j.alvoFixo = {
          x: p.pos.x + Math.sin(ang) * 0.42, z: p.pos.z + Math.cos(ang) * 0.42, rumo: ang + Math.PI,
          aoChegar: () => {
            j.fazer('abracar', 3.2);
            this.coracoesEm(j.pos.clone().lerp(p.pos, 0.5).setY(j.pos.y + 1.9), 6);
            setTimeout(() => { if (j.alvoFixo === alvo) j.alvoFixo = null; }, 3300);
          },
        });
        setTimeout(() => { if (j.alvoFixo === alvo && !alvo.chegou) j.alvoFixo = null; }, 5000);
      },
    };
    r.aoConvite.troca = {
      motivo: () => ocupado(),
      aceitar: () => r.assumir(this.ativo === 'lucas' ? 'mariana' : 'lucas'),
    };
    for (const id of ['corrida', 'decorar', 'altinha']) {
      r.aoConvite[id] = { motivo: () => ocupado(), aceitar: () => this.iniciarMinijogo(id, true) };
    }
  }

  get jog() { return this.p[this.ativo]; }
  get par() { return this.p[this.ativo === 'lucas' ? 'mariana' : 'lucas']; }
  get bloqueado() { return this.ctx.ui.ocupada || !!this.foto || !!this.cinematica; }

  // ---------------- UI ----------------
  ligarUI() {
    const { ui, entrada, audio } = this.ctx;
    ui.som = (n) => audio.sfx(n);
    // teclas de jogo (Tab, Espaço, setas) só são do jogo fora do menu, painéis e diálogos
    entrada.capturar = () => this.iniciado && !ui.ocupada;
    document.getElementById('btnPausa').addEventListener('click', (e) => { e.currentTarget.blur(); if (!this.ctx.ui.painelAberto || this.minijogo?.id === 'decorar') this.abrirPausa(); });
    document.getElementById('btnFoto').addEventListener('click', (e) => { e.currentTarget.blur(); if (!this.ctx.ui.ocupada && !this.minijogo) this.alternarFoto(); });
    document.querySelectorAll('[data-gesto]').forEach((b) => b.addEventListener('click', () => { b.blur(); this.gesto(b.dataset.gesto); }));
    document.querySelectorAll('[data-abrir]').forEach((b) => b.addEventListener('click', () => (b.dataset.abrir === 'controles' ? this.painelControles() : this.painelOpcoes())));
    document.getElementById('fotoClique').addEventListener('click', () => this.fotografar());
    document.getElementById('fotoPose').addEventListener('click', () => this.trocarPose());
    document.getElementById('fotoSair').addEventListener('click', () => this.alternarFoto());
    ui.aoClicarDica = () => entrada.simular('KeyE');
    const joy = document.getElementById('joy');
    entrada.ligarJoystick(joy, document.getElementById('joyBotao'));
    const t = (id, k) => document.getElementById(id).addEventListener('touchstart', (e) => { e.preventDefault(); entrada.simular(k); }, { passive: false });
    t('tAcao', 'KeyE'); t('tPulo', 'Space'); t('tTroca', 'Tab');
  }

  comecar(quem) {
    if (this.iniciado) return;
    this.ativo = quem;
    const { ui, camera, audio, estado } = this.ctx;
    ui.esconderMenu();
    this.ctx.ambiente.pausado = false;
    camera.modo = 'seguir';
    camera.yaw = this.jog.rumo + Math.PI;
    camera.alvo.copy(this.jog.pos);
    audio.musica(this.ctx.ambiente.noite > 0.6 ? 'noite' : 'ilha');
    ui.estrelas(estado.d.estrelas.length, ESTRELAS.length);
    ui.presentes(estado.d.presentes.length, PRESENTES.length, estado.d.cacaAtiva && !estado.d.cacaConcluida);
    this.iniciado = true;
    ui.agendarAtalhos();
    setTimeout(() => ui.aviso(`Você está jogando como <b>${this.jog.nome}</b>. ${this.ctx.entrada.movel ? 'O botão ⇄' : '<kbd>Tab</kbd>'} troca para ${this.par.nome}.`, 5200), 1600);
  }

  // ---------------- laço ----------------
  atualizar(dt, t) {
    const { entrada, camera, inter, ui, ambiente, audio, col, coletaveis, estado } = this.ctx;
    if (!this.iniciado) {
      atualizarMundo(this.ctx, dt, t, ambiente.noite, this.jog);
      for (const pp of Object.values(this.p)) pp.aplicarTransform(dt);
      return;
    }
    // pausa: com um painel aberto (exceto o lateral do Decorar) o mundo congela
    // (online, com o parceiro na sala, o mundo não para: só o seu personagem fica parado)
    this.pausaMundo = ui.painelAberto && this.minijogo?.id !== 'decorar' && !this.dupla;
    ambiente.pausado = this.pausaMundo;
    this.musicas.atualizar(dt);
    this.rede.atualizar(dt);
    // hora acelerada pelo sino
    if (this.alvoHora !== null && !this.pausaMundo) {
      let d = this.alvoHora - ambiente.hora;
      if (d < 0) d += 24;
      const passo = Math.min(d, Math.max(0.6, d) * dt * 0.9);
      const virou = ambiente.hora + passo >= 24;
      ambiente.definirHora(ambiente.hora + passo);
      if (virou) this.meiaNoite();
      if (d < 0.01 || passo >= d - 1e-6) this.alvoHora = null;
    }

    // atalhos globais
    if (entrada.apertou('Escape')) {
      if (this.foto) this.alternarFoto();
      else if (ui.painelAberto) ui.fecharPainel();
      else if (ui.dialogoAberto) ui.fecharDialogo();
      else if (this.musicas.aberto) this.musicas.fechar();
      else if (this.minijogo) this.minijogo.desistir();
      else if (this.jog.ocupado) this.sairOcupado();
      else this.abrirPausa();
    }
    if (ui.dialogoAberto && entrada.apertou('KeyE', 'Enter')) { ui.confirmarDialogo(); entrada.apertadas.clear(); }
    if (entrada.apertou('KeyF') && !ui.ocupada && !this.minijogo) this.alternarFoto();
    if (this.foto) return this.atualizarFoto(dt, t);
    if (this.pausaMundo) {
      for (const pp of Object.values(this.p)) pp.aplicarTransform(0);
      ui.dica(null);
      return;
    }
    if (this.cinematica) {
      this.cinematica.t -= dt;
      if (this.cinematica.t <= 0) { const fim = this.cinematica.fim; this.cinematica = null; camera.seguir(); fim && fim(); }
    }

    const bloq = this.bloqueado;
    if (!bloq && !this.minijogo?.travaTroca && entrada.apertou('Tab')) this.trocar();
    if (!bloq && !this.minijogo) {
      if (entrada.apertou('Digit1')) this.gesto('acenar');
      if (entrada.apertou('Digit2')) this.gesto('dancar');
      if (entrada.apertou('Digit3')) this.gesto('comemorar');
      if (entrada.apertou('Digit4')) this.gesto('abracar');
    }

    // personagens
    entrada.bloqueado = bloq;
    let v = 0;
    const pausadoJogo = this.minijogo && this.minijogo.id !== 'decorar' && ui.painelAberto && !this.dupla;
    if (pausadoJogo) {
      for (const pp of Object.values(this.p)) pp.aplicarTransform(0);
    } else if (this.minijogo && this.minijogo.controla) {
      this.minijogo.atualizar(dt, t);
    } else {
      // caminhada automática combinada (ex.: ir até o parceiro para o abraço)
      if (this.jog.alvoFixo && this.dupla) { atualizarPar(this.jog, this.par, dt, col); v = this.jog.anim.velocidade; }
      else v = atualizarJogador(this.jog, dt, entrada, camera, col, bloq || !!this.minijogo?.travado, !!this.minijogo?.semPulo);
      if (this.minijogo) this.minijogo.atualizar(dt, t);
      if (!this.minijogo?.controlaPar) { if (this.dupla) this.rede.atualizarPar(dt); else atualizarPar(this.par, this.jog, dt, col); }
    }

    // câmera
    if (!this.minijogo?.camera) camera.atualizar(dt, entrada, this.jog.pos, this.jog.rumo, v > 0.5);

    // interações
    if (!this.minijogo || this.minijogo.permiteInteracao) {
      const it = bloq ? null : inter.atualizar(this.jog);
      if (it) {
        const p = inter.posicaoDica(it, new THREE.Vector3());
        if (it === this.jog.ocupado?.sair) p.copy(this.jog.pos).y += 2.2;
        p.project(camera.cam);
        const vis = p.z < 1;
        ui.dica(vis ? it.rotulo : null, (p.x * 0.5 + 0.5) * innerWidth, (-p.y * 0.5 + 0.5) * innerHeight - 10);
        if (entrada.apertou('KeyE', 'Enter') && !bloq) { audio.sfx('interagir'); it.acao(this.jog); }
      } else ui.dica(null);
    } else ui.dica(null);

    // coletáveis
    const coletados = coletaveis.atualizar(dt, t, this.juntos, estado.d.cacaAtiva && !estado.d.cacaConcluida);
    for (const c of coletados) this.coletou(c);

    // zona e hora
    this.tZona -= dt;
    if (this.tZona <= 0) {
      this.tZona = 0.5;
      const z = areaEm(this.jog.pos.x, this.jog.pos.z);
      if (z !== this.zona) {
        this.zona = z;
        const a = AREAS[z];
        const nova = estado.marcar('descobertas', z);
        ui.area(a.nome, a.sub, !this.minijogo);
        if (nova && estado.d.descobertas.length === 7) setTimeout(() => ui.aviso('Vocês conheceram <b>todos os cantos</b> da ilha!'), 3000);
        if (z === 'segredo' && nova) setTimeout(() => { audio.sfx('brilho'); this.ctx.fogos.lancar(4, new THREE.Vector3(AREAS.segredo.x, 2, AREAS.segredo.z), 6); }, 800);
      }
      ui.hora(`${ambiente.relogio} · ${ambiente.periodo}`);
      // trilha por momento e lugar
      if (!this.minijogo) {
        const tema = z === 'segredo' ? 'segredo' : (this.jog.ocupado?.tipo === 'mirante') ? 'mirante' : ambiente.noite > 0.6 ? 'noite' : 'ilha';
        audio.musica(tema);
      }
    }
    const distMar = Math.max(0, Math.min(1, (this.jog.pos.z - 25) / 30));
    audio.atualizar(dt, { hora: ambiente.hora, zona: this.zona, proximidadeMar: Math.max(distMar, this.jog.pos.y < 0.6 ? 1 : 0), emJogo: !!this.minijogo });

    atualizarMundo(this.ctx, dt, t, ambiente.noite, this.jog);
    this.atualizarCoracoes(dt);
  }

  // ---------------- personagens ----------------
  trocar() {
    if (this.dupla) {
      // online: os dois precisam concordar (cada um assume o personagem do outro)
      if (this.minijogo || this.jog.ocupado) return;
      const outro = this.ativo === 'lucas' ? 'mariana' : 'lucas';
      this.rede.convidar('troca').then((ok) => { if (ok && !this.minijogo) this.rede.assumir(outro); });
      return;
    }
    if (this.jog.ocupado || this.par.ocupado) return;
    this.ativo = this.ativo === 'lucas' ? 'mariana' : 'lucas';
    this.par.alvoFixo = null;
    this.jog.alvoFixo = null;
    this.ctx.audio.sfx('clique');
    this.ctx.ui.aviso(`Agora você é <b>${this.jog.nome}</b>`, 1800);
  }

  gesto(tipo) {
    if (this.bloqueado || this.jog.ocupado || this.minijogo) return;
    const j = this.jog, p = this.par;
    const perto = j.pos.distanceTo(p.pos) < 4;
    if (this.dupla) {
      // online: cada um faz o próprio gesto (o outro vê pela rede); o abraço é um convite
      if (tipo === 'abracar') { this.rede.pedirAbraco(); return; }
      if (perto && tipo !== 'acenar') j.rumo = Math.atan2(p.pos.x - j.pos.x, p.pos.z - j.pos.z);
      if (tipo === 'acenar') j.fazer('acenar', 2.2);
      else if (tipo === 'comemorar') { j.fazer('comemorar', 2.4); this.ctx.audio.sfx('pulo', { tom: 1.3 }); }
      else if (tipo === 'dancar') j.fazer('dancar', 6, { par: perto });
      return;
    }
    if (tipo === 'acenar') {
      j.fazer('acenar', 2.2);
      if (perto) setTimeout(() => p.fazer('acenar', 2), 400);
    } else if (tipo === 'comemorar') {
      j.fazer('comemorar', 2.4);
      if (perto) p.fazer('comemorar', 2.4);
      this.ctx.audio.sfx('pulo', { tom: 1.3 });
    } else if (tipo === 'dancar') {
      j.fazer('dancar', 6, { par: false });
      if (perto) {
        // de frente um para o outro
        const ang = Math.atan2(p.pos.x - j.pos.x, p.pos.z - j.pos.z);
        j.rumo = ang;
        const alvo = { x: j.pos.x + Math.sin(ang) * 1.1, z: j.pos.z + Math.cos(ang) * 1.1, rumo: ang + Math.PI, aoChegar: () => { p.fazer('dancar', 5.5, { par: false }); setTimeout(() => { if (p.alvoFixo === alvo) p.alvoFixo = null; }, 5600); } };
        p.alvoFixo = alvo;
      }
    } else if (tipo === 'abracar') {
      if (!perto) { this.ctx.ui.aviso(`${p.nome} está longe — chegue mais perto.`); return; }
      const ang = Math.atan2(p.pos.x - j.pos.x, p.pos.z - j.pos.z);
      j.rumo = ang;
      const alvo = (p.alvoFixo = {
        x: j.pos.x + Math.sin(ang) * 0.42, z: j.pos.z + Math.cos(ang) * 0.42, rumo: ang + Math.PI,
        aoChegar: () => {
          j.fazer('abracar', 3.2); p.fazer('abracar', 3.2);
          this.coracoesEm(j.pos.clone().lerp(p.pos, 0.5).setY(j.pos.y + 1.9), 6);
          setTimeout(() => { if (p.alvoFixo === alvo) p.alvoFixo = null; }, 3300);
        },
      });
    }
  }

  coracoesEm(pos, n = 5) {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(this.matCoracao.clone());
      s.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, Math.random() * 0.3, (Math.random() - 0.5) * 0.6));
      s.scale.setScalar(0.01);
      s.userData = { v: 0.5 + Math.random() * 0.6, t: 0, atraso: i * 0.15, fase: Math.random() * 6 };
      this.ctx.cena.add(s);
      this.coracoes.push(s);
    }
  }
  atualizarCoracoes(dt) {
    for (let i = this.coracoes.length - 1; i >= 0; i--) {
      const s = this.coracoes[i], u = s.userData;
      u.atraso -= dt;
      if (u.atraso > 0) continue;
      u.t += dt;
      s.position.y += u.v * dt;
      s.position.x += Math.sin(u.t * 3 + u.fase) * dt * 0.3;
      s.scale.setScalar(Math.min(0.28, u.t * 1.5));
      s.material.opacity = Math.max(0, 1 - u.t / 1.8);
      if (u.t > 1.8) { this.ctx.cena.remove(s); s.material.dispose(); this.coracoes.splice(i, 1); }
    }
  }

  // senta os dois num banco
  sentarJuntos(b, especial = false, tipo = 'sentado') {
    const { camera, audio } = this.ctx;
    const j = this.jog, p = this.par;
    const [a1, a2] = b.assentos;
    const dj1 = Math.hypot(j.pos.x - a1.x, j.pos.z - a1.z), dj2 = Math.hypot(j.pos.x - a2.x, j.pos.z - a2.z);
    let [mj, mp] = dj1 < dj2 ? [a1, a2] : [a2, a1];
    if (this.dupla) {
      // o parceiro já está num dos assentos: fica com o outro
      const dp = (a) => Math.hypot(p.pos.x - a.x, p.pos.z - a.z);
      if (dp(mj) < 0.6 && dp(mp) >= 0.6) [mj, mp] = [mp, mj];
    }
    j.pos.set(mj.x, altura(mj.x, mj.z), mj.z);
    j.rumo = b.rot;
    j.vel.set(0, 0);
    audio.sfx('sentar');
    const estadoPose = tipo === 'mirante' ? 'sentado' : 'sentado';
    j.anim.definir(estadoPose);
    j.ocupado = { tipo, banco: b, sair: { rotulo: 'Levantar', acao: () => this.levantar() } };
    if (!this.dupla) p.alvoFixo = {
      x: mp.x, z: mp.z, rumo: b.rot,
      aoChegar: () => {
        p.alvoFixo = null;
        p.pos.set(mp.x, altura(mp.x, mp.z), mp.z);
        p.rumo = b.rot;
        p.anim.definir('sentado');
        p.ocupado = { tipo };
        // ela encosta a cabeça no ombro dele (e ele passa o braço)
        const lado = Math.sign((mj.x - mp.x) * Math.cos(b.rot) - (mj.z - mp.z) * Math.sin(b.rot)) || 1;
        const mari = j.id === 'mariana' ? j : p, luc = j.id === 'lucas' ? j : p;
        const ladoM = mari === p ? lado : -lado;
        mari.anim.aux.encostar = ladoM;
        luc.anim.aux.abracadoLado = -ladoM;
        if (especial) this.coracoesEm(new THREE.Vector3((mj.x + mp.x) / 2, b.y + 1.6, (mj.z + mp.z) / 2), 5);
      },
    };
    // enquadramento de frente para o banco
    const fx = Math.sin(b.rot), fz = Math.cos(b.rot);
    if (tipo !== 'mirante') {
      camera.enquadrar(
        new THREE.Vector3(b.x + fx * 3.6 + fz * 0.8, b.y + 1.2, b.z + fz * 3.6 - fx * 0.8),
        new THREE.Vector3(b.x, b.y + 0.55, b.z)
      );
    }
    if (especial) this.ctx.ui.aviso('O banco de vocês. Fiquem à vontade.', 2600);
  }

  // sai de qualquer estado ocupado pela saída própria (banco, coreto, luneta)
  sairOcupado() {
    const o = this.jog.ocupado;
    if (!o) { for (const pp of Object.values(this.p)) { pp.acaoTempo = 0; pp.acao = null; } return; }
    if (o.sair && o.sair.acao) o.sair.acao(); else this.levantar();
  }

  levantar() {
    const { camera } = this.ctx;
    for (const pp of this.juntos) {
      pp.ocupado = null;
      pp.alvoFixo = null;
      pp.anim.aux.encostar = 0;
      pp.anim.aux.abracadoLado = 0;
      pp.anim.aux.olhosFechados = false;
      pp.acaoTempo = 0;
      pp.acao = null;
      pp.anim.definir('parado');
      if (pp.banco) pp.banco = null;
      // dá um passinho para a frente do banco
      pp.pos.x += Math.sin(pp.rumo) * 0.5;
      pp.pos.z += Math.cos(pp.rumo) * 0.5;
    }
    camera.cam.fov = innerWidth / innerHeight < 0.8 ? 62 : 50;
    camera.cam.updateProjectionMatrix();
    camera.seguir();
    this.ctx.estrelasCadentes = false;
  }

  // ---------------- ações dos lugares ----------------
  dialogo(titulo, texto, p) {
    if (p) p.fazer('interagir', 1);
    return this.ctx.ui.dialogo(titulo, texto);
  }

  tocarSino(p) {
    const { ambiente, audio, ui, sino } = this.ctx;
    p.fazer('interagir', 1.2);
    sino.userData.bate = 3;
    audio.sfx('sino');
    setTimeout(() => audio.sfx('sino', { volume: 0.7 }), 1300);
    const h = ambiente.hora;
    let prox = MOMENTOS.find(([m]) => m > h + 0.3) || MOMENTOS[0];
    this.alvoHora = prox[0];
    this.rede.tocouSino(prox[0]);
    ui.aviso(`O sino toca… e o tempo corre até <b>${prox[1]}</b>.`, 3600);
  }

  meiaNoite() {
    if (!this.iniciado) return;
    const { ui, fogos, audio } = this.ctx;
    ui.aviso('<b>Feliz Natal!</b> Olhem para o céu da praia.', 6000);
    fogos.lancar(26, new THREE.Vector3(10, 2, 72), 50, 0.4);
    audio.sfx('vitoria');
    for (const pp of this.juntos) if (!pp.ocupado) pp.fazer('comemorar', 3);
  }

  baterPorta(p, resposta, porta) {
    const { audio } = this.ctx;
    p.rumo = Math.atan2(porta.x - p.pos.x, porta.z - p.pos.z);
    p.fazer('interagir', 1.0);
    audio.sfx('porta');
    setTimeout(() => this.ctx.ui.dialogo(resposta[0], resposta[1]), 700);
  }

  cafezinho(p) {
    p.fazer('interagir', 1.2);
    this.ctx.ui.dialogo('Café Cajueiro', 'Dona Socorro passa o café no coador de pano e serve dois cafezinhos com um pedaço de bolo de macaxeira. "É por conta da casa, é Natal!"', [
      { rotulo: 'Brindar com o cafezinho', principal: true },
    ]).then(() => { p.fazer('comemorar', 1.6); if (!this.dupla) this.par.fazer('comemorar', 1.6); this.coracoesEm(p.pos.clone().setY(p.pos.y + 1.9), 3); });
  }

  padaria(p) {
    const itens = [
      ['Pão de queijo', 'Saindo do forno, crocante por fora.'],
      ['Sonho de creme', 'Polvilhado de açúcar, recheio de baunilha.'],
      ['Bolo de rolo', 'Fininho, com goiabada, enrolado como um caracol.'],
      ['Panetone da casa', 'Com frutas cristalizadas de caju e laranja.'],
    ];
    this.painelProdutos('Padaria Estrela', 'O balcão está cheio. O que vocês vão levar?', itens, p);
  }

  abrirBarraca(b, p) {
    this.painelProdutos(b.nome, 'Escolha algo para provar ou olhar de perto.', b.itens, p);
  }

  painelProdutos(titulo, sub, itens, p) {
    const { ui, audio } = this.ctx;
    const corpo = h('div', {},
      h('p', { class: 'sub' }, sub),
      ...itens.map(([n, d]) => h('div', { class: 'produto' },
        h('b', {}, n), h('p', {}, d),
        h('button', { class: 'botao leve', style: 'margin-top:8px', onclick: () => {
          ui.fecharPainel();
          audio.sfx('presente', { volume: 0.5 });
          p.fazer('interagir', 1.2);
          setTimeout(() => { p.fazer('comemorar', 1.4); if (!this.dupla) this.par.fazer('acenar', 1.6); }, 900);
          ui.aviso(`<b>${n}</b> — que delícia!`, 2400);
        } }, 'Provar / levar'),
      )),
    );
    ui.painel(titulo, corpo);
  }

  falarNoel(p) {
    const { estado, ui, coletaveis, audio, fogos } = this.ctx;
    const d = estado.d;
    p.fazer('acenar', 1.4);
    if (!d.cacaAtiva && !d.cacaConcluida) {
      ui.dialogo('Noel de Bermuda', 'Ho ho ho... ai, que calor! Meninos, me ajudem: um pé de vento levou os 8 presentes do meu saco e espalhou tudo pela ilha. Eu escrevi umas pistas aqui no guardanapo. Vocês me ajudam a encontrar?', [
        { rotulo: 'Agora não', valor: 0 }, { rotulo: 'Claro, Noel!', principal: true, valor: 1 },
      ]).then((v) => {
        if (v !== 1) return;
        d.cacaAtiva = true;
        estado.salvar();
        this.rede.enviarCaca();
        coletaveis.mostrarPresentes(true);
        ui.presentes(d.presentes.length, PRESENTES.length, true);
        ui.aviso('As pistas estão no menu de pausa, em <b>Pistas do Noel</b>.', 4500);
        audio.sfx('abrir');
      });
    } else if (d.cacaAtiva && !d.cacaConcluida) {
      const faltam = PRESENTES.filter((x) => !d.presentes.includes(x.id));
      if (faltam.length) {
        ui.dialogo('Noel de Bermuda', `Ainda faltam ${faltam.length}. Uma dica: "${faltam[0].pista}" — e quando chegarem pertinho, o presente brilha!`);
      } else this.concluirCaca(false);
    } else {
      ui.dialogo('Noel de Bermuda', 'Obrigado de novo, meninos! Esse ano eu vou entregar os presentes de jangada. Feliz Natal!');
    }
  }

  // fim da caça (aqui ou no aparelho do parceiro): os dois ganham os gorros
  concluirCaca(peloParceiro) {
    const { estado, ui, fogos, audio } = this.ctx;
    const d = estado.d;
    if (d.cacaConcluida) return;
    d.cacaConcluida = true;
    d.gorroLiberado = true;
    estado.salvar();
    ui.presentes(PRESENTES.length, PRESENTES.length, false);
    if (!peloParceiro) this.rede.enviarCaca();
    const premiar = () => {
      for (const pp of this.juntos) { pp.boneco.vestirGorro(true); pp.boneco.cfg.gorro = true; pp.fazer('comemorar', 3); }
      if (this.dupla) { this.ap[this.ativo].gorro = true; this.ap[this.ativo].bone = false; } else this.ap.lucas.gorro = this.ap.mariana.gorro = true;
      salvarAparencia(this.ap);
      this.rede.aparenciaMudou();
      fogos.lancar(14, new THREE.Vector3(12, 2, 66), 30, 0.3);
      audio.sfx('vitoria');
    };
    if (peloParceiro) { ui.aviso(`${this.par.nome} levou os oito presentes ao Noel! Vocês ganharam <b>gorros de Noel</b>.`, 5000); premiar(); }
    else ui.dialogo('Noel de Bermuda', 'Todos os oito! Vocês salvaram o meu Natal. Tomem: dois gorros de Noel, feitos de algodão fresquinho, para o calor. E olhem para o céu!').then(premiar);
  }

  coletou(c) {
    const { estado, ui, audio, arvore } = this.ctx;
    if (c.tipo === 'estrela') {
      if (!estado.marcar('estrelas', c.item.id)) return;
      const n = estado.d.estrelas.length;
      audio.sfx('coletar');
      ui.estrelas(n, ESTRELAS.length);
      ui.aviso(`Estrela de palha <b>${n}/${ESTRELAS.length}</b> — ${c.item.onde}`, 2600);
      arvore.brilhoExtra = 1;
      const lib = TIPOS_ENFEITE.find((t) => t.libera === n);
      if (lib) setTimeout(() => ui.aviso(`Novo enfeite liberado para a árvore: <b>${lib.nome}</b>`, 4000), 1200);
      if (n === ESTRELAS.length) setTimeout(() => { ui.aviso('<b>Todas as estrelas!</b> A estrela do topo da árvore brilha mais forte agora.', 5000); this.ctx.fogos.lancar(8, new THREE.Vector3(0, 2, 0), 16); }, 2000);
      (c.quem || this.jog).fazer('comemorar', 1.2);
    } else if (c.tipo === 'presente') {
      if (!estado.marcar('presentes', c.item.id)) return;
      const n = estado.d.presentes.length;
      audio.sfx('presente');
      ui.presentes(n, PRESENTES.length, true);
      ui.aviso(n === PRESENTES.length ? '<b>Todos os presentes!</b> Voltem ao quiosque do Noel.' : `Presente <b>${n}/${PRESENTES.length}</b> encontrado!`, 3200);
      this.rede.enviarCaca();
      this.jog.fazer('comemorar', 1.6);
      this.coracoesEm(this.jog.pos.clone().setY(this.jog.pos.y + 2), 3);
    }
  }

  acenderLamparina(l, p) {
    const { estado, ui, audio, cachoeira, camera } = this.ctx;
    p.fazer('interagir', 1.2);
    setTimeout(() => {
      l.acesa = true;
      l.chama.visible = l.halo.visible = true;
      audio.sfx('brilho');
      estado.marcar('lamparinas', l.id);
      const n = this.ctx.lamparinas.filter((x) => x.acesa).length;
      if (n < 3) ui.aviso(`Uma luz desperta no bosque… <b>${n}/3</b>`, 3000);
      else if (!estado.d.segredo) {
        estado.d.segredo = true;
        estado.salvar();
        cachoeira.aberta = true;
        cachoeira.barreira.ativo = false;
        ui.aviso('Ao longe, a água da cachoeira <b>se abre</b>…', 4500);
        const c = cachoeira.malha.position;
        this.cinematica = { t: 4.2 };
        camera.enquadrar(new THREE.Vector3(c.x + 14, c.y + 4, c.z + 6), new THREE.Vector3(c.x, c.y, c.z));
        setTimeout(() => audio.sfx('brilho', { tom: 0.75 }), 700);
      }
    }, 600);
  }

  abrirCarta(p) {
    const { ui, estado, audio } = this.ctx;
    p.fazer('interagir', 1.0);
    audio.sfx('abrir');
    const hoje = new Date();
    const data = `Ilha de Natal, ${hoje.getDate()} de ${['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][hoje.getMonth()]}`;
    setTimeout(() => ui.carta(CARTA.paragrafos, data, () => {
      if (!estado.d.carta) { estado.d.carta = true; estado.salvar(); }
      this.gesto('abracar');
    }), 500);
  }

  sentarMirante(b) {
    const { camera, ambiente, ui, mirante } = this.ctx;
    this.sentarJuntos(b, false, 'mirante');
    // câmera atrás do casal, olhando a ilha e o céu
    const fx = Math.sin(b.rot), fz = Math.cos(b.rot);
    camera.enquadrar(new THREE.Vector3(b.x - fx * 2.6, b.y + 2.3, b.z - fz * 2.6), new THREE.Vector3(b.x + fx * 30, b.y + (ambiente.noite > 0.5 ? 6 : -2), b.z + fz * 30));
    setTimeout(() => {
      if (this.jog.ocupado?.banco !== b || this.ctx.ui.ocupada || this.minijogo) return;
      if (ambiente.noite > 0.5) {
        for (const pp of this.juntos) pp.anim.definir('olharCeu');
        this.ctx.estrelasCadentes = true;
        ui.dialogo('Mirante das Estrelas', 'Daqui dá para ver a ilha inteira piscando lá embaixo. Uma estrela cadente risca o céu…', [
          { rotulo: 'Só olhar', valor: 0 }, { rotulo: 'Fazer um pedido juntos', principal: true, valor: 1 },
        ]).then((v) => {
          if (v === 1) {
            this.ctx.fogos.lancar(18, new THREE.Vector3(0, 2, 10), 40, 0.35);
            this.ctx.audio.sfx('brilho');
            this.coracoesEm(new THREE.Vector3(b.x, b.y + 1.8, b.z), 8);
            ui.aviso('Pedido feito. Não contem para ninguém.', 4000);
          }
        });
      } else {
        ui.dialogo('Mirante das Estrelas', 'Que vista! De noite o céu daqui fica cheio de estrelas.', [
          { rotulo: 'Ficar assim mesmo', valor: 0 }, { rotulo: 'Esperar anoitecer', principal: true, valor: 1 },
        ]).then((v) => {
          if (v === 1) { this.alvoHora = 20.6; setTimeout(() => { if (this.jog.ocupado?.tipo === 'mirante') { this.levantar(); this.sentarMirante(b); } }, 5200); }
        });
      }
    }, 1200);
    void mirante;
  }

  luneta(p, pos) {
    const { camera, ui } = this.ctx;
    p.ocupado = { tipo: 'luneta', sair: { rotulo: 'Parar de olhar', acao: () => this.levantar() } };
    p.anim.definir('interagir');
    const alvo = new THREE.Vector3(0, 12, 0);
    camera.cam.fov = 14;
    camera.cam.updateProjectionMatrix();
    camera.enquadrar(new THREE.Vector3(pos.x, pos.y + 0.3, pos.z), alvo);
    ui.aviso('Pela luneta dá para ver a estrela de palha no topo da árvore.', 3500);
  }

  carinhoCao(p) {
    const { fauna, audio } = this.ctx;
    fauna.carinho();
    p.rumo = Math.atan2(fauna.cao.pos.x - p.pos.x, fauna.cao.pos.z - p.pos.z);
    p.fazer('interagir', 1.4);
    audio.sfx('latido');
    this.coracoesEm(fauna.cao.pos.clone().setY(fauna.cao.pos.y + 0.9), 3);
    if (!this.cumprimentouCao) { this.cumprimentouCao = true; this.ctx.ui.aviso('O <b>Caramelo</b> agora segue vocês por um tempo.', 3000); }
  }

  carinhoCapivara(p, c) {
    p.rumo = Math.atan2(c.pos.x - p.pos.x, c.pos.z - p.pos.z);
    p.fazer('interagir', 1.4);
    this.coracoesEm(c.pos.clone().setY(c.pos.y + 1.1), 2);
    this.ctx.ui.aviso('A capivara fecha os olhos, plena. Nada abala uma capivara.', 2600);
  }

  dancarCoreto(c) {
    const { camera, audio } = this.ctx;
    const j = this.jog, p = this.par;
    if (this.dupla) {
      // online: cada um ocupa o próprio lado do coreto; juntos, viram um par dançando
      const lado = j.id === 'lucas' ? -1 : 1;
      j.pos.set(c.x + lado * 0.55, c.piso, c.z);
      j.rumo = -lado * Math.PI / 2;
      j.fazer('dancar', 9999, { par: true });
      j.ocupado = { tipo: 'coreto', sair: { rotulo: 'Parar de dançar', acao: () => { this.levantar(); j.pararAcao(); j.pos.set(c.x + lado * 0.6, c.piso, c.z + 4.6); } } };
      camera.enquadrar(new THREE.Vector3(c.x + 5, c.piso + 2.6, c.z + 6), new THREE.Vector3(c.x, c.piso + 1.0, c.z));
      this.coracoesEm(new THREE.Vector3(c.x, c.piso + 2, c.z), 5);
      audio.sfx('abrir');
      return;
    }
    j.pos.set(c.x - 0.55, c.piso, c.z);
    p.pos.set(c.x + 0.55, c.piso, c.z);
    j.rumo = Math.PI / 2; p.rumo = -Math.PI / 2;
    j.fazer('dancar', 9999, { par: true }); p.fazer('dancar', 9999, { par: true });
    j.ocupado = { tipo: 'coreto', sair: { rotulo: 'Parar de dançar', acao: () => { this.levantar(); for (const pp of [j, p]) { pp.pararAcao(); pp.pos.set(c.x + (pp === j ? -1 : 1) * 0.6, c.piso, c.z + 4.6); } } } };
    p.ocupado = { tipo: 'coreto' };
    camera.enquadrar(new THREE.Vector3(c.x + 5, c.piso + 2.6, c.z + 6), new THREE.Vector3(c.x, c.piso + 1.0, c.z));
    this.coracoesEm(new THREE.Vector3(c.x, c.piso + 2, c.z), 5);
    audio.sfx('abrir');
  }

  // ---------------- ateliê (visual) ----------------
  abrirAtelie() {
    const { ui, estado } = this.ctx;
    let quem = this.ativo;
    const dupla = this.dupla; // online: cada um só muda o próprio personagem
    const corpo = h('div');
    const desenhar = () => {
      corpo.innerHTML = '';
      const cfg = this.ap[quem];
      const aplicar = () => {
        const pp = this.p[quem];
        pp.boneco.montar(this.ap[quem]);
        pp.boneco.ajustarTopo();
        salvarAparencia(this.ap);
        if (quem === this.ativo) this.rede.aparenciaMudou();
      };
      const cores = (lista, chave) => h('div', { class: 'cores' }, ...lista.map((c) => h('button', {
        class: 'cor' + (cfg[chave] === c ? ' ativa' : ''), style: `background:${c}`, 'aria-label': nomeCor(chave, c), title: nomeCor(chave, c),
        onclick: () => { cfg[chave] = c; aplicar(); desenhar(); },
      })));
      const chips = (lista, chave) => h('div', { class: 'chips' }, ...lista.map(([v, n]) => h('button', {
        class: 'chip' + (cfg[chave] === v ? ' ativa' : ''), onclick: () => { cfg[chave] = v; aplicar(); desenhar(); },
      }, n)));
      corpo.append(
        h('div', { class: 'abas' }, ...(dupla ? [this.ativo] : ['lucas', 'mariana']).map((k) => h('button', { class: 'chip' + (quem === k ? ' ativa' : ''), onclick: () => { quem = k; desenhar(); } }, this.ap[k].nome))),
        h('p', { class: 'sub' }, 'Dona Rosa ajusta tudo na hora. As mudanças ficam salvas neste navegador.'),
        h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Tom de pele'), cores(OPCOES.pele, 'pele')),
        h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Cabelo'), chips(OPCOES.cabeloEstilo, 'cabeloEstilo')),
        h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Cor do cabelo'), cores(OPCOES.cabeloCor, 'cabeloCor')),
        h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Olhos'), cores(OPCOES.olhos, 'olhos')),
        h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Rosto'), chips(OPCOES.rosto, 'rosto')),
        h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Barba'), chips(OPCOES.barba, 'barba')),
        h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, quem === 'mariana' ? 'Cor do vestido' : 'Cor da regata'), cores(OPCOES.roupaCor, 'roupaCor')),
        h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Acessórios'), h('div', { class: 'chips' },
          h('button', { class: 'chip' + (cfg.oculos ? ' ativa' : ''), onclick: () => { cfg.oculos = !cfg.oculos; aplicar(); desenhar(); } }, 'Óculos'),
          h('button', { class: 'chip' + (cfg.bone ? ' ativa' : ''), onclick: () => { cfg.bone = !cfg.bone; if (cfg.bone) cfg.gorro = false; aplicar(); desenhar(); } }, 'Boné'),
          estado.d.gorroLiberado ? h('button', { class: 'chip' + (cfg.gorro ? ' ativa' : ''), onclick: () => { cfg.gorro = !cfg.gorro; if (cfg.gorro) cfg.bone = false; aplicar(); desenhar(); } }, 'Gorro de Noel') : h('span', { class: 'chip', style: 'opacity:.5' }, 'Gorro de Noel (ajude o Noel)'),
        )),
        h('div', { class: 'rodape-painel' }, h('button', { class: 'botao leve', onclick: () => { this.ap[quem] = structuredClone(PADRAO[quem]); aplicar(); desenhar(); } }, 'Voltar ao visual das fotos')),
      );
    };
    desenhar();
    ui.painel('Ateliê da Dona Rosa', corpo);
  }

  // ---------------- minijogos ----------------
  // online (em dupla) o minigame é cooperativo: primeiro o convite; quando o parceiro aceita,
  // os dois aparelhos entram juntos (deRede = já combinado)
  iniciarMinijogo(id, deRede = false) {
    const { ui } = this.ctx;
    if (this.dupla && !deRede) {
      if (!this.rede.aoVivo) { ui.aviso(`${this.par.nome} está sem conexão agora.`, 2600); return; }
      ui.fecharPainel();
      if (ui.dialogoAberto) ui.fecharDialogo();
      this.rede.convidar(id).then((ok) => { if (ok && this.dupla) this.iniciarMinijogo(id, true); });
      return;
    }
    if (this.minijogo) { const antigo = this.minijogo; antigo.desistir(); if (this.minijogo === antigo) { this.minijogo = null; ui.esconderJogoHud(); } }
    if (ui.dialogoAberto) ui.fecharDialogo();
    ui.fecharPainel();
    if (this.foto) this.alternarFoto();
    this.sairOcupado();
    const m = this.minijogos[id];
    this.minijogo = m;
    this.ctx.audio.musica('jogo');
    m.iniciar(() => {
      this.minijogo = null;
      ui.esconderJogoHud();
      this.ctx.camera.seguir();
      this.ctx.audio.musica(this.ctx.ambiente.noite > 0.6 ? 'noite' : 'ilha');
    });
  }

  // ---------------- painéis ----------------
  abrirPausa() {
    const { ui, audio, estado } = this.ctx;
    audio.pausar(true);
    const d = estado.d;
    const itens = [
      ['Continuar', 'Voltar para a ilha', () => ui.fecharPainel()],
      ...(this.minijogo ? [['Sair do minigame', 'Voltar a explorar a ilha', () => { const m = this.minijogo; ui.fecharPainel(); if (this.minijogo === m) m.desistir(); }]] : []),
      ['Minigames', this.dupla ? `Em dupla com ${this.par.nome}: corrida, decoração e altinha` : 'Corrida, decoração, caça e altinha', () => this.painelMinijogos()],
      ['Jogar juntos', this.rede.sala ? `Sala ${this.rede.textoEstado()[1]}` : this.rede.disponivel ? 'Cada um no seu aparelho' : 'Online não configurado', () => this.rede.painelSala()],
      ...(d.cacaAtiva && !d.cacaConcluida ? [['Pistas do Noel', `${d.presentes.length} de ${PRESENTES.length} presentes encontrados`, () => this.painelPistas()]] : []),
      ['Caderno da ilha', `${d.estrelas.length}/12 estrelas · ${d.descobertas.length}/7 lugares`, () => this.painelCaderno()],
      ['Álbum de fotos', this.album.length ? `${this.album.length} foto(s) nesta visita` : (this.ctx.entrada.movel ? 'Use o ícone da câmera' : 'Tire fotos com F'), () => this.painelAlbum()],
      ['Som e imagem', 'Volumes e qualidade gráfica', () => this.painelOpcoes()],
      ['Controles', 'Teclado, mouse e toque', () => this.painelControles()],
    ];
    const corpo = h('div', { class: 'lista' }, ...itens.map(([t, s, f]) => h('button', { class: 'item', onclick: f }, h('div', {}, h('b', {}, t), h('small', {}, s)))));
    ui.painel('Pausa', corpo, { aoFechar: () => audio.pausar(false) });
  }

  painelMinijogos() {
    const { ui, estado } = this.ctx;
    const d = estado.d;
    const jogos = [
      ['corrida', 'Corrida dos Presentes', 'Passe pelos arcos de luz da praça e da vila antes do tempo acabar — e chegue antes do seu par.', `recorde ${d.recordes.corrida || 0}`],
      ['decorar', 'Decoração da Árvore', 'Pendure bolas de cerâmica, laços, estrelas de palha, cajus, lanternas e ararinhas na Árvore das Fitas.', `${this.ctx.arvore.estadoEnfeites().length} enfeites`],
      ['altinha', 'Desafio da Praia: Altinha', 'Não deixe a bola cair! Corra até a sombra e toque no tempo certo.', `recorde ${d.recordes.altinha || 0} toques`],
      ['caca', 'Caça aos Presentes', 'Converse com o Noel de bermuda no quiosque da praia.', d.cacaConcluida ? 'concluída' : `${d.presentes.length}/8`],
    ];
    const corpo = h('div', { class: 'lista' }, ...jogos.map(([id, n, desc, extra]) => h('button', {
      class: 'item', onclick: () => {
        if (id === 'caca') { ui.fecharPainel(); this.sairOcupado(); this.irPara(this.ctx.posNoel.x + 0.4, this.ctx.posNoel.z + 3, Math.PI); ui.aviso('O Noel está logo ali, no quiosque.'); return; }
        this.iniciarMinijogo(id);
      },
    }, h('div', {}, h('b', {}, n), h('small', {}, desc)), h('span', { class: 'num' }, extra))));
    ui.painel('Minigames', corpo, { aoFechar: () => this.ctx.audio.pausar(false) });
  }

  painelPistas() {
    const { ui, estado } = this.ctx;
    const corpo = h('div', {}, h('p', { class: 'sub' }, 'Guardanapo do Noel, meio amassado:'),
      h('div', { class: 'lista' }, ...PRESENTES.map((p, i) => h('div', { class: 'item' + (estado.tem('presentes', p.id) ? ' bloqueado' : '') },
        h('div', {}, h('b', {}, `${i + 1}. ${estado.tem('presentes', p.id) ? 'Encontrado ✓' : 'Pista'}`), h('small', {}, p.pista))))));
    ui.painel('Pistas do Noel', corpo, { aoFechar: () => this.ctx.audio.pausar(false) });
  }

  painelCaderno() {
    const { ui, estado } = this.ctx;
    const d = estado.d;
    const corpo = h('div', {},
      h('p', { class: 'sub' }, 'Estrelas de palha liberam novos enfeites para a árvore (3, 6 e 9). Algumas estão bem escondidas.'),
      h('div', { class: 'grade' }, ...ESTRELAS.map((e, i) => h('div', { class: 'item' + (estado.tem('estrelas', e.id) ? '' : ' bloqueado') },
        h('div', {}, h('b', {}, `Estrela ${i + 1}`), h('small', {}, estado.tem('estrelas', e.id) ? e.onde : '???'))))),
      h('p', { class: 'sub', style: 'margin-top:14px' }, `Lugares conhecidos: ${d.descobertas.map((z) => AREAS[z].nome).join(' · ') || '—'}`),
      d.segredo ? h('p', { class: 'sub' }, 'Vocês encontraram o Jardim da Neve Escondida.') : h('p', { class: 'sub' }, 'Dizem que existe um lugar onde neva no Natal...'),
      h('div', { class: 'rodape-painel' }, h('button', { class: 'botao leve', onclick: () => {
        ui.fecharPainel();
        ui.dialogo('Apagar todo o progresso?', 'Estrelas, presentes, decoração da árvore, recordes e lugares descobertos voltam ao começo. Isso não pode ser desfeito.', [
          { rotulo: 'Apagar tudo', valor: 'apagar' }, { rotulo: 'Manter progresso', principal: true, valor: 'manter' },
        ]).then((v) => { if (v === 'apagar') { estado.zerar(); location.reload(); } });
      } }, 'Recomeçar do zero')),
    );
    ui.painel('Caderno da ilha', corpo, { aoFechar: () => this.ctx.audio.pausar(false) });
  }

  painelAlbum() {
    const { ui } = this.ctx;
    const corpo = this.album.length
      ? h('div', { class: 'album' }, ...this.album.map((src) => h('a', { href: src, download: 'ilha-de-natal.jpg' }, h('img', { src, alt: 'Foto na Ilha de Natal' }))))
      : h('p', { class: 'sub' }, this.ctx.entrada.movel ? 'Ainda sem fotos. Toque no ícone da câmera, no alto da tela, para entrar no modo foto.' : 'Ainda sem fotos. Aperte F (ou o ícone da câmera) para entrar no modo foto.');
    ui.painel('Álbum de fotos', corpo, { aoFechar: () => this.ctx.audio.pausar(false) });
  }

  painelOpcoes() {
    const { ui, audio, motor } = this.ctx;
    const faixa = (rot, canal) => h('div', { class: 'campo' }, h('label', { class: 'rotulo' }, rot),
      h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: audio.obterVolume(canal), oninput: (e) => { audio.definirVolume(canal, +e.target.value); } }));
    const q = h('div', { class: 'chips' }, ...[['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Leve']].map(([v, n]) => h('button', {
      class: 'chip' + (motor.qualidade === v ? ' ativa' : ''), onclick: (e) => { motor.aplicarQualidade(v); e.target.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('ativa', c === e.target)); },
    }, n)));
    const corpo = h('div', {}, faixa('Volume geral', 'geral'), faixa('Música', 'musica'), faixa('Efeitos', 'efeitos'), faixa('Sons da ilha', 'ambiente'),
      h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Qualidade gráfica'), q),
      h('p', { class: 'sub' }, 'Use "Leve" em celulares ou computadores mais simples.'));
    ui.painel('Som e imagem', corpo, { aoFechar: () => this.ctx.audio.pausar(false) });
  }

  painelControles() {
    const { ui } = this.ctx;
    const linhas = [
      ['WASD / setas', 'andar (Shift corre)'], ['Espaço', 'pular'], ['Mouse (arrastar)', 'girar a câmera · roda: zoom'],
      ['E / Enter', 'interagir quando aparecer a dica'], ['Tab', 'trocar entre Lucas e Mariana'],
      ['1 · 2 · 3 · 4', 'acenar · dançar · comemorar · abraçar'], ['M', 'músicas e danças'], ['F', 'modo foto'], ['Esc', 'pausa / sair'],
      ['No celular', 'joystick à esquerda, botões à direita, arraste a tela para girar'],
    ];
    const corpo = h('div', { class: 'teclas' }, ...linhas.flatMap(([k, d]) => [h('kbd', {}, k), h('span', {}, d)]));
    ui.painel('Controles', corpo, { aoFechar: () => this.ctx.audio.pausar(false) });
  }

  irPara(x, z, rumo = Math.PI) {
    this.jog.posicionar(x, z, rumo);
    if (!this.dupla) this.par.posicionar(x + 1, z + 0.5, rumo);
    this.ctx.camera.alvo.copy(this.jog.pos);
  }

  // ---------------- modo foto ----------------
  alternarFoto() {
    const { ui, camera } = this.ctx;
    if (this.foto) {
      this.foto = null;
      ui.modoFoto(false);
      for (const pp of this.juntos) if (!pp.ocupado) pp.anim.definir('parado');
      camera.limites.min = 3;
      camera.seguir();
      return;
    }
    if (this.jog.ocupado && this.jog.ocupado.tipo === 'luneta') this.levantar();
    this.foto = { pose: 0 };
    ui.modoFoto(true);
    camera.modo = 'seguir';
    camera.limites.min = 1.6;
    camera.distAlvo = 4.5;
    camera.pitch = 0.12;
    // de frente para o casal
    camera.yaw = this.jog.rumo;
    this.aplicarPose();
  }

  aplicarPose() {
    const combos = [[0, 0], [1, 1], [0, 2], [3, 3], [2, 1]];
    const [a, b] = combos[this.foto.pose % combos.length];
    for (const [pp, i] of [[this.jog, a], [this.par, b]].slice(0, this.dupla ? 1 : 2)) if (!pp.ocupado) pp.anim.definir('poseFoto', { poseFoto: i });
  }
  trocarPose() { if (!this.foto) return; this.foto.pose++; this.aplicarPose(); this.ctx.audio.sfx('clique'); }

  atualizarFoto(dt, t) {
    const { entrada, camera } = this.ctx;
    if (entrada.apertou('KeyP')) this.trocarPose();
    if (entrada.apertou('Space')) this.fotografar();
    const meio = this.jog.pos.clone().lerp(this.par.pos, 0.5);
    meio.y -= 0.35;
    // os dois olham para a câmera
    for (const pp of this.juntos) {
      if (!pp.ocupado) {
        const ang = Math.atan2(camera.cam.position.x - pp.pos.x, camera.cam.position.z - pp.pos.z);
        pp.rumo = pp.rumo + Math.atan2(Math.sin(ang - pp.rumo), Math.cos(ang - pp.rumo)) * Math.min(1, dt * 4);
      }
      pp.aplicarTransform(dt);
    }
    if (this.dupla) this.rede.atualizarPar(dt);
    entrada.bloqueado = false;
    camera.atualizar(dt, entrada, meio, null, false);
    atualizarMundo(this.ctx, dt, t, this.ctx.ambiente.noite, this.jog);
  }

  fotografar() {
    const { motor, ui, audio, ambiente } = this.ctx;
    motor.renderizar(performance.now() / 1000, ambiente.noite);
    const src = motor.renderer.domElement;
    const W = 1600, H = Math.round(W * src.height / src.width);
    const borda = 48;
    const c = document.createElement('canvas');
    c.width = W + borda * 2; c.height = H + borda * 2 + 70;
    const x = c.getContext('2d');
    x.fillStyle = '#f4ecdd'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(src, borda, borda, W, H);
    x.strokeStyle = 'rgba(28,36,64,0.25)'; x.lineWidth = 2; x.strokeRect(borda - 10, borda - 10, W + 20, H + 20);
    x.fillStyle = '#8e2a2e';
    x.font = 'italic 600 38px Fraunces, Georgia, serif';
    x.fillText('Ilha de Natal', borda, H + borda + 52);
    x.fillStyle = '#4a5272';
    x.font = '500 24px Bricolage, sans-serif';
    const dt = new Date();
    const legenda = `Lucas & Mariana · ${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()} · ${AREAS[this.zona || 'praca'].nome}`;
    x.textAlign = 'right';
    x.fillText(legenda, c.width - borda, H + borda + 50);
    const url = c.toDataURL('image/jpeg', 0.9);
    this.album.unshift(url);
    ui.flash();
    audio.sfx('foto');
    const a = document.createElement('a');
    a.href = url; a.download = `ilha-de-natal-${Date.now()}.jpg`;
    a.click();
    ui.aviso('Foto salva no álbum (e baixada no seu aparelho).', 2600);
  }
}
