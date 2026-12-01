// Corrida dos Presentes: arcos de luz pela praça e pela Rua das Lapinhas.
// Pegue presentes no caminho, evite as poças e chegue antes do seu par.
//
// Online (em dupla) a corrida é em EQUIPE contra o relógio: os arcos, os presentes, os pontos e o
// tempo são da dupla. Qualquer um dos dois que passar pelo arco aceso avança a equipe (e ganha
// +4 s); um presente pego por um some para os dois. O anfitrião da sala é o juiz: o convidado
// avisa "passei no arco 3" / "peguei o presente 12" e o anfitrião confere com a posição do
// convidado que ele está vendo antes de aceitar. A largada é marcada num instante combinado.
import * as THREE from 'three';
import { altura } from '../mundo/mapa.js';
import { material, lampada } from '../mundo/materiais.js';
import { brilho } from '../mundo/texturas.js';
import { criarAleatorio } from '../nucleo/util.js';
import { fundirFilhos } from '../nucleo/fundir.js';
import { agoraLocal } from '../rede/relogio.js';
import { int, num } from '../rede/protocolo.js';

const ARCOS = [[7, 9], [21.5, 0.5], [38, -1], [55, 1], [67, 0], [45, 1.5], [21.5, -0.5], [6, -12.5], [-7, -0.5], [0, 13.5]];
const TEMPO = 85;

export class Corrida {
  constructor(ctx) {
    this.ctx = ctx;
    this.id = 'corrida';
    this.controla = false;
    this.controlaPar = true;
    this.camera = false;
    this.permiteInteracao = false;
    this.travaTroca = true;
    this.grupo = new THREE.Group();
    this.grupo.visible = false;
    ctx.cena.add(this.grupo);
    const mPoste = material({ color: 0x9a8a4a, roughness: 0.8 });
    const mTopo = material({ color: 0xa8312b, roughness: 0.7 });
    const mL1 = lampada(0xffc46b, 3), mL2 = lampada(0xff8a6b, 3);
    this.arcos = ARCOS.map(([x, z], i) => {
      const prox = ARCOS[(i + 1) % ARCOS.length];
      const ant = ARCOS[(i - 1 + ARCOS.length) % ARCOS.length];
      const dir = Math.atan2(prox[0] - ant[0], prox[1] - ant[1]);
      const g = new THREE.Group();
      const y = altura(x, z);
      g.position.set(x, y, z);
      g.rotation.y = dir;
      for (const l of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 6), mPoste);
        p.position.set(l * 2.1, 1.6, 0);
        p.castShadow = true;
        g.add(p);
      }
      const topo = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.35, 0.2), mTopo);
      topo.position.y = 3.3;
      g.add(topo);
      const lamps = new THREE.Group();
      for (let k = 0; k < 9; k++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), k % 2 ? mL1 : mL2);
        b.position.set(-2 + k * 0.5, 3.1 - Math.sin((k / 8) * Math.PI) * 0.4, 0.12);
        lamps.add(b);
      }
      g.add(lamps);
      // facho de luz no arco seguinte
      const facho = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 30, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      facho.position.y = 15;
      facho.visible = false;
      facho.userData.manter = true;
      g.add(facho);
      fundirFilhos(g);
      this.grupo.add(g);
      return { x, z, g, facho, dir };
    });
    // poças de lama
    const r = criarAleatorio(5);
    this.pocas = [[30, 1.5], [47, -1.5], [62, 1], [13, -9], [-3, 7]].map(([x, z]) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1.3, 20), new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.85 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, altura(x, z) + 0.06, z);
      m.scale.set(1 + r() * 0.4, 0.8 + r() * 0.3, 1);
      this.grupo.add(m);
      return { x, z, r: 1.3 };
    });
    // presentinhos ao longo do percurso
    this.mPres = [0xc8322b, 0x2f6b52, 0xe0a43a, 0x2f5a8f].map((c) => material({ color: c, roughness: 0.6 }));
    this.mFita = material({ color: 0xf3ead8, roughness: 0.5 });
    this.presentes = [];
    for (let i = 0; i < ARCOS.length - 1; i++) {
      const [ax, az] = ARCOS[i], [bx, bz] = ARCOS[i + 1];
      for (let k = 1; k <= 3; k++) {
        const t = k / 4;
        const nx = -(bz - az), nz = bx - ax, l = Math.hypot(nx, nz);
        const off = (r() - 0.5) * 4;
        const x = ax + (bx - ax) * t + (nx / l) * off, z = az + (bz - az) * t + (nz / l) * off;
        const g = new THREE.Group();
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.42), this.mPres[(i + k) % 4]);
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.38, 0.07), this.mFita);
        const f2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.38, 0.44), this.mFita);
        g.add(c, f, f2);
        g.position.set(x, altura(x, z) + 0.55, z);
        this.grupo.add(g);
        this.presentes.push({ x, z, g });
      }
    }
    this.seta = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 4), lampada(0xffd27a, 2.5));
    this.seta.rotation.x = Math.PI;
    this.grupo.add(this.seta);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: brilho(), color: 0xffe0a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.halo.scale.setScalar(2.5);
    this.grupo.add(this.halo);
  }

  ligarRede(rede) {
    this.rede = rede;
    rede.on('mg', (m) => {
      if (m.j !== this.id) return;
      // a largada pode chegar um instante antes de este aparelho entrar na corrida
      if (m.k === 'inicio' && !this.fim) { this.inicioPendente = { tl: num(m.tl, 0, 1e15), em: performance.now() }; return; }
      if (this.fim && this.duo) this.receber(m);
    });
    rede.on('parceiro', (ev) => {
      if (ev === 'saiu' && this.fim && this.duo && !this.acabou) { this.ctx.ui.aviso(`${this.ctx.jogo.par.nome} saiu da sala: a corrida acabou.`, 3200); this.encerrar(); }
    });
  }

  iniciar(fim) {
    const { jogo, ui, audio } = this.ctx;
    this.fim = fim;
    this.duo = jogo.dupla;
    this.juiz = !this.duo || this.rede.anfitriao;
    this.grupo.visible = true;
    this.pontos = 0;
    this.tempo = TEMPO;
    this.arco = 0;
    this.arcoPar = 0;
    this.chegouPar = null;
    this.contagem = 3.5;
    this.travado = true;
    this.acabou = false;
    this.pegos = 0; // presentes já pegos (bits)
    this.pedidos = {};
    this.pedidoArco = -1;
    for (const p of this.presentes) p.g.visible = true;
    if (this.duo) {
      // cada um no próprio lugar da largada; o juiz marca o instante da largada
      const lado = jogo.jog.id === 'lucas' ? -1 : 1.2;
      jogo.irPara(lado, 16 + (lado > 0 ? 0.5 : 0), Math.atan2(ARCOS[0][0] - 0, ARCOS[0][1] - 16));
      jogo.jog.vel.set(0, 0);
      this.contagem = Infinity;
      if (this.juiz) {
        this.tLargada = agoraLocal() + 4500;
        this.rede.enviar('mg', { j: this.id, k: 'inicio', tl: Math.round(this.tLargada) });
      } else {
        const ip = this.inicioPendente;
        this.tLargada = ip && ip.tl !== undefined && performance.now() - ip.em < 6000 ? this.rede.relogio.paraLocal(ip.tl) : 0;
      }
      this.inicioPendente = null;
      this.tEstado = 0;
    } else {
      jogo.irPara(-1, 16, Math.atan2(ARCOS[0][0] - 0, ARCOS[0][1] - 16));
      jogo.par.posicionar(1.2, 16.5, jogo.jog.rumo);
      jogo.par.alvoFixo = null;
    }
    this.ctx.camera.yaw = jogo.jog.rumo + Math.PI;
    this.ultCont = 4;
    ui.jogoHud('Corrida dos Presentes', 0, TEMPO, 'Prepare-se…');
    audio.sfx('abrir');
  }

  desistir() {
    if (this.duo && this.fim) this.rede.enviar('mg', { j: this.id, k: 'sair' });
    this.encerrar(false);
  }

  // ---------- online ----------
  receber(m) {
    const { ui, jogo, audio } = this.ctx;
    if (m.k === 'sair') { ui.aviso(`${jogo.par.nome} saiu da corrida.`, 2800); this.encerrar(); return; }
    if (this.juiz) {
      // pedidos do convidado: confere com a posição dele que estou vendo (com folga para o atraso)
      if (this.acabou || this.contagem > 0) return;
      const p = jogo.par.pos;
      if (m.k === 'arco' && m.i === this.arco) {
        const a = this.arcos[this.arco];
        if (Math.hypot(p.x - a.x, p.z - a.z) < 7) this.passouArco(true);
      } else if (m.k === 'pres') {
        const i = int(m.i, 0, this.presentes.length - 1), pr = this.presentes[i];
        if (pr && pr.g.visible && Math.hypot(p.x - pr.x, p.z - pr.z) < 5) this.pegou(i, true);
      }
      return;
    }
    // convidado: o juiz manda
    if (m.k === 'inicio') {
      const tl = num(m.tl, 0, 1e15);
      if (tl !== undefined) this.tLargada = this.rede.relogio.paraLocal(tl);
    } else if (m.k === 'est') {
      const a = int(m.a, 0, this.arcos.length), pts = int(m.pts, 0, 1e6), tempo = num(m.tp, -5, 999), pegos = int(m.pg, 0, 2 ** 31 - 1);
      if (a === undefined || pts === undefined || tempo === undefined || pegos === undefined) return;
      if (a > this.arco) audio.sfx('coletar', { tom: 0.8 + a * 0.04 });
      if ((pegos & ~this.pegos) !== 0) audio.sfx('enfeite', { tom: 1.2 });
      this.arco = Math.min(a, this.arcos.length - 1);
      this.pontos = pts; this.tempo = tempo; this.pegos = pegos;
      // presente que eu acabei de pegar e o juiz ainda não confirmou continua escondido
      const agora = performance.now();
      this.presentes.forEach((pr, i) => { pr.g.visible = !(pegos & (1 << i)) && !(agora - (this.pedidos[i] || -1e9) < 1500); });
    } else if (m.k === 'fim') {
      const pts = int(m.pts, 0, 1e6);
      if (pts === undefined || this.acabou) return;
      this.pontos = pts;
      this.chegada(m.ok !== true, true);
    }
  }

  enviarEstado() {
    this.tEstado = 0.5;
    this.rede.enviar('mg', { j: this.id, k: 'est', a: this.arco, pts: this.pontos, tp: Math.round(this.tempo * 10) / 10, pg: this.pegos });
  }

  passouArco(peloPar = false) {
    const { audio, ui, jogo } = this.ctx;
    this.arco++;
    this.pontos += 5;
    this.tempo += 4;
    audio.sfx('coletar', { tom: 0.8 + this.arco * 0.04 });
    if (peloPar) ui.aviso(`${jogo.par.nome} passou pelo arco!`, 1200);
    if (this.duo) this.enviarEstado();
    if (this.arco >= this.arcos.length) this.chegada();
  }

  pegou(i, peloPar = false) {
    const pr = this.presentes[i];
    pr.g.visible = false;
    this.pegos |= 1 << i;
    this.pontos += 10;
    if (!peloPar) this.ctx.audio.sfx('enfeite', { tom: 1.2 });
    if (this.duo) this.enviarEstado();
  }

  atualizar(dt, t) {
    const { jogo, ui, audio, entrada } = this.ctx;
    const j = jogo.jog, p = jogo.par;
    if (this.duo) {
      jogo.rede.atualizarPar(dt);
      if (this.tLargada) this.contagem = (this.tLargada - agoraLocal()) / 1000;
      else { ui.jogoHud('Corrida em equipe', 0, TEMPO, `Esperando ${p.nome}…`); this.marcarProximo(t); return; }
    }
    // largada
    if (this.contagem > 0) {
      if (!this.duo) this.contagem -= dt;
      const n = Math.ceil(this.contagem);
      if (n !== this.ultCont && n > 0) { this.ultCont = n; audio.sfx('contagem'); ui.jogoHud(this.duo ? 'Corrida em equipe' : 'Corrida dos Presentes', 0, TEMPO, `${n}…`); }
      if (this.contagem <= 0) { this.travado = false; audio.sfx('largada'); ui.aviso('<b>Já!</b> Siga os arcos de luz.', 1500); }
      // na largada o movimento fica travado (Jogo lê this.travado)
      if (!this.duo) { p.anim.velocidade = 0; p.aplicarTransform(dt); }
      this.marcarProximo(t);
      return;
    }
    if (this.travado) { this.travado = false; audio.sfx('largada'); ui.aviso('<b>Já!</b> Siga os arcos de luz.', 1500); }
    if (this.acabou) { if (!this.duo) p.aplicarTransform(dt); return; }
    this.tempo -= dt;
    // poças deixam lento
    const poca = this.pocas.find((pc) => Math.hypot(j.pos.x - pc.x, j.pos.z - pc.z) < pc.r);
    if (poca) j.vel.multiplyScalar(Math.exp(-9 * dt)); // freio da lama igual em 30 ou 144 Hz
    if (poca && !this.naPoca) audio.sfx('agua');
    this.naPoca = !!poca;
    // arco atual (o convidado só avisa; o juiz confirma e devolve o estado)
    const a = this.arcos[this.arco];
    if (Math.hypot(j.pos.x - a.x, j.pos.z - a.z) < 2.4) {
      if (this.juiz) { this.passouArco(); if (this.acabou) return; }
      else if (this.pedidoArco !== this.arco || performance.now() - this.tPedidoArco > 1000) {
        this.pedidoArco = this.arco; this.tPedidoArco = performance.now();
        this.rede.enviar('mg', { j: this.id, k: 'arco', i: this.arco });
      }
    }
    // presentes
    this.presentes.forEach((pr, i) => {
      if (!pr.g.visible) return;
      pr.g.rotation.y += dt * 2;
      if (Math.hypot(j.pos.x - pr.x, j.pos.z - pr.z) < 1.1) {
        if (this.juiz) this.pegou(i);
        else { pr.g.visible = false; this.pedidos[i] = performance.now(); audio.sfx('enfeite', { tom: 1.2 }); this.rede.enviar('mg', { j: this.id, k: 'pres', i }); }
      }
    });
    this.marcarProximo(t);
    if (this.duo) {
      this.tEstado -= dt;
      if (this.juiz && this.tEstado <= 0) this.enviarEstado();
      ui.jogoHud('Corrida em equipe', this.pontos, Math.max(0, Math.ceil(this.tempo)), `arco ${this.arco + 1}/${this.arcos.length} · em equipe com ${p.nome}`);
      if (this.juiz && this.tempo <= 0) this.chegada(true);
      return;
    }
    // o par corre também
    this.correrPar(dt, p);
    const nomePar = p.nome;
    const dica = this.chegouPar ? `${nomePar} já chegou!` : `arco ${this.arco + 1}/${this.arcos.length} · ${nomePar} no ${Math.min(this.arcoPar + 1, this.arcos.length)}`;
    ui.jogoHud('Corrida dos Presentes', this.pontos, Math.max(0, Math.ceil(this.tempo)), dica);
    if (this.tempo <= 0) this.chegada(true);
    void entrada;
  }

  correrPar(dt, p) {
    if (this.arcoPar >= this.arcos.length) { p.integrar(dt, this.ctx.col, new THREE.Vector2(), false); p.aplicarTransform(dt); return; }
    const a = this.arcos[this.arcoPar];
    const dx = a.x - p.pos.x, dz = a.z - p.pos.z, d = Math.hypot(dx, dz);
    const vel = 6.0 + Math.sin(performance.now() / 900) * 0.4;
    const antes = p.pos.clone();
    p.integrar(dt, this.ctx.col, new THREE.Vector2((dx / d) * vel, (dz / d) * vel), true);
    // se travar num banco, contorna
    if (antes.distanceTo(p.pos) < vel * dt * 0.25) {
      p.pos.x += (-dz / d) * dt * 4;
      p.pos.z += (dx / d) * dt * 4;
    }
    p.aplicarTransform(dt);
    if (d < 2.2) {
      this.arcoPar++;
      if (this.arcoPar >= this.arcos.length && !this.chegouPar) this.chegouPar = performance.now();
    }
  }

  marcarProximo(t) {
    this.arcos.forEach((a, i) => { a.facho.visible = i === this.arco; });
    const a = this.arcos[Math.min(this.arco, this.arcos.length - 1)];
    this.seta.position.set(a.x, altura(a.x, a.z) + 4.4 + Math.sin(t * 4) * 0.2, a.z);
    this.seta.rotation.y = t * 2;
    this.halo.position.copy(this.seta.position);
  }

  chegada(acabouTempo = false, doJuiz = false) {
    const { estado, ui, audio, jogo } = this.ctx;
    if (this.acabou) return;
    if (this.duo) return this.chegadaDupla(acabouTempo, doJuiz);
    this.acabou = true;
    const venceu = !acabouTempo && !this.chegouPar;
    if (!acabouTempo) this.pontos += Math.ceil(this.tempo) * 3 + (venceu ? 50 : 0);
    const recorde = estado.recorde('corrida', this.pontos);
    audio.sfx(acabouTempo ? 'erro' : 'vitoria');
    if (!acabouTempo) { jogo.jog.fazer('comemorar', 3); if (!venceu) jogo.par.fazer('comemorar', 3); else jogo.par.fazer('acenar', 2.5); }
    const msg = acabouTempo
      ? `O tempo acabou no arco ${this.arco + 1}. Pontos: ${this.pontos}.`
      : venceu ? `Você chegou primeiro! ${this.pontos} pontos.${recorde ? ' Novo recorde!' : ''}`
        : `${jogo.par.nome} chegou antes… mas você fez ${this.pontos} pontos.${recorde ? ' Novo recorde!' : ''}`;
    ui.dialogo('Corrida dos Presentes', msg, [{ rotulo: 'Sair', valor: 0 }, { rotulo: 'Correr de novo', principal: true, valor: 1 }]).then((v) => {
      if (v === 1) { this.grupo.visible = false; this.iniciar(this.fim); } else this.encerrar(true);
    });
  }

  // fim em equipe: o juiz fecha a conta e avisa; os dois saem do minigame e podem chamar de novo
  chegadaDupla(acabouTempo, doJuiz) {
    const { estado, ui, audio, jogo } = this.ctx;
    this.acabou = true;
    if (this.juiz) {
      if (!acabouTempo) this.pontos += Math.ceil(this.tempo) * 3 + 50;
      this.rede.enviar('mg', { j: this.id, k: 'fim', pts: this.pontos, ok: !acabouTempo });
    } else if (!doJuiz) return;
    const recorde = estado.recorde('corrida', this.pontos);
    audio.sfx(acabouTempo ? 'erro' : 'vitoria');
    if (!acabouTempo) jogo.jog.fazer('comemorar', 3);
    const msg = acabouTempo
      ? `O tempo acabou no arco ${this.arco + 1}. A equipe fez ${this.pontos} pontos.`
      : `Vocês completaram o percurso juntos! ${this.pontos} pontos para a equipe.${recorde ? ' Novo recorde!' : ''}`;
    const fim = this.fim;
    this.encerrar();
    ui.dialogo('Corrida em equipe', msg, [{ rotulo: 'Fechar', valor: 0 }, { rotulo: 'Chamar para correr de novo', principal: true, valor: 1 }]).then((v) => {
      if (v === 1 && jogo.dupla) jogo.iniciarMinijogo('corrida');
    });
    void fim;
  }

  encerrar() {
    if (!this.fim) return;
    this.tLargada = 0;
    this.travado = false;
    this.grupo.visible = false;
    if (!this.duo) this.ctx.jogo.par.alvoFixo = null;
    const f = this.fim; this.fim = null;
    f && f();
  }
}
