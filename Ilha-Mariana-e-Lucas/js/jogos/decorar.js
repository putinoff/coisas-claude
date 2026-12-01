// Decoração da Árvore das Fitas: escolher enfeite e cor, escolher o gancho, pendurar.
//
// Online (em dupla) os dois decoram ao mesmo tempo, cada um com o próprio painel. O gancho que o
// parceiro está escolhendo aparece com um aro rosa. A árvore da sala é a do anfitrião: o que o
// convidado pendura vai como pedido, o anfitrião aplica, salva e devolve a árvore inteira (assim
// os dois veem sempre a mesma). Cada um pode terminar quando quiser; o outro continua.
import * as THREE from 'three';
import { TIPOS_ENFEITE, CORES_ENFEITE } from '../mundo/arvore.js';
import { h } from '../ui/interface.js';
import { int } from '../rede/protocolo.js';

export class Decorar {
  constructor(ctx) {
    this.ctx = ctx;
    this.id = 'decorar';
    this.controla = true;
    this.controlaPar = true;
    this.camera = true;
    this.permiteInteracao = false;
    this.travaTroca = true;
    this.marcadores = [];
    this.ray = new THREE.Raycaster();
    // registra a interação na própria árvore
    ctx.inter.adicionar({ x: 0, y: ctx.arvore.y0, z: 4.6, raio: 2.6, rotulo: 'Decorar a árvore', alturaDica: 2.2, acao: () => ctx.jogo.iniciarMinijogo('decorar') });
  }

  ligarRede(rede) {
    this.rede = rede;
    rede.on('mg', (m) => {
      if (m.j !== this.id || !this.fim || !this.duo) return;
      if (m.k === 'sel') { const i = int(m.i, 0, this.ctx.arvore.slots.length - 1); this.selPar = i ?? null; }
      else if (m.k === 'acender') this.efeitoAcender(false);
      else if (m.k === 'sair') { this.selPar = null; this.ctx.ui.aviso(`${this.ctx.jogo.par.nome} terminou de decorar.`, 2400); }
    });
    rede.on('arvoreMudou', () => { if (this.fim) this.hud(); });
    rede.on('parceiro', (ev) => { if (ev === 'saiu') this.selPar = null; });
  }

  hud() {
    this.ctx.ui.jogoHud(this.duo ? 'Decorando juntos' : 'Decoração da Árvore', this.ctx.arvore.estadoEnfeites().length, '', '◀ ▶ ou A/D escolhe o gancho · E pendura · Del tira · clique nos aros', true, 'enfeites');
  }

  // anfitrião (ou solo) guarda a árvore; o convidado só pede
  guardaArvore() { return !this.duo || this.rede.anfitriao; }

  iniciar(fim) {
    const { arvore, jogo, ui, cena } = this.ctx;
    this.fim = fim;
    this.duo = jogo.dupla;
    this.selPar = null;
    this.selEnviada = -1;
    this.tipo = 'bola';
    this.cor = CORES_ENFEITE[0][1];
    this.sel = arvore.slots.findIndex((s) => !s.enfeite);
    if (this.sel < 0) this.sel = 0;
    this.ang = arvore.slots[this.sel].ang;
    if (this.duo) {
      jogo.irPara(this.rede.anfitriao ? 1.2 : -1.2, 6.2, Math.PI);
    } else {
      jogo.irPara(1.2, 6.2, Math.PI);
      jogo.par.posicionar(-1.2, 6.2, Math.PI);
      jogo.par.anim.definir('parado', { olharPara: [-0.4, 0] });
    }
    jogo.jog.anim.definir('parado', { olharPara: [-0.4, 0] });
    // marcadores dos ganchos
    const geo = new THREE.TorusGeometry(0.16, 0.025, 6, 20);
    this.marcadores = arvore.slots.map((s, i) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.55, depthTest: true }));
      m.position.copy(s.mundo);
      m.userData.i = i;
      cena.add(m);
      return m;
    });
    // aro rosa: o gancho que o parceiro está escolhendo
    this.marcadorPar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 6, 24), new THREE.MeshBasicMaterial({ color: 0xe27d8e, transparent: true, opacity: 0.95 }));
    this.marcadorPar.visible = false;
    cena.add(this.marcadorPar);
    this.painel();
    this.hud();
  }

  liberado(t) { return this.ctx.estado.d.estrelas.length >= t.libera; }

  painel() {
    const { ui, estado } = this.ctx;
    const corpo = h('div');
    const desenhar = () => {
      corpo.innerHTML = '';
      corpo.append(
        h('p', { class: 'sub' }, 'Escolha o enfeite e a cor, depois o gancho na espiral. Estrelas de palha liberam enfeites novos.'),
        h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Enfeite'), h('div', { class: 'chips' }, ...TIPOS_ENFEITE.map((t) => {
          const ok = this.liberado(t);
          return h('button', { class: 'chip' + (this.tipo === t.id ? ' ativa' : ''), disabled: !ok, style: ok ? '' : 'opacity:.45', title: ok ? '' : `libera com ${t.libera} estrelas`, onclick: () => { if (!ok) return; this.tipo = t.id; desenhar(); } }, ok ? t.nome : `${t.nome} · ${t.libera}★`);
        }))),
        h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Cor'), h('div', { class: 'cores' }, ...CORES_ENFEITE.map(([n, c]) => h('button', {
          class: 'cor' + (this.cor === c ? ' ativa' : ''), style: `background:#${c.toString(16).padStart(6, '0')}`, 'aria-label': n, onclick: () => { this.cor = c; desenhar(); },
        })))),
        h('div', { class: 'rodape-painel' },
          h('button', { class: 'botao leve', onclick: () => this.mover(-1) }, '◀'),
          h('button', { class: 'botao principal', onclick: () => this.pendurar() }, 'Pendurar'),
          h('button', { class: 'botao leve', onclick: () => this.mover(1) }, '▶')),
        h('div', { class: 'rodape-painel' },
          h('button', { class: 'botao leve', onclick: () => this.tirar() }, 'Tirar enfeite'),
          h('button', { class: 'botao leve', onclick: () => this.acender() }, 'Acender a árvore')),
        h('div', { class: 'rodape-painel' }, h('button', { class: 'botao leve', onclick: () => this.desistir() }, 'Terminar')),
        h('p', { class: 'sub', style: 'margin-top:10px' }, `${estado.d.estrelas.length} estrela(s) de palha encontradas.`),
      );
    };
    desenhar();
    ui.painel('Decorar a árvore', corpo, { lateral: true, aoFechar: () => { if (this.fim) this.encerrar(); } });
  }

  mover(d) {
    const n = this.ctx.arvore.slots.length;
    this.sel = (this.sel + d + n) % n;
    this.ctx.audio.sfx('clique');
  }

  pendurar() {
    const { arvore, audio, estado, jogo } = this.ctx;
    arvore.colocar(this.sel, this.tipo, this.cor);
    audio.sfx('enfeite', { tom: 0.8 + Math.random() * 0.5 });
    if (this.guardaArvore()) {
      estado.d.arvore = arvore.estadoEnfeites();
      estado.salvar();
      if (this.duo) this.rede.agendarArvore();
    } else this.rede.pedirEnfeite(this.sel, this.tipo, this.cor);
    jogo.jog.fazer('interagir', 0.8);
    this.hud();
    // passa para o próximo gancho livre
    const n = arvore.slots.length;
    for (let k = 1; k <= n; k++) { const i = (this.sel + k) % n; if (!arvore.slots[i].enfeite) { this.sel = i; break; } }
  }

  tirar() {
    const { arvore, estado, audio } = this.ctx;
    arvore.remover(this.sel);
    if (this.guardaArvore()) {
      estado.d.arvore = arvore.estadoEnfeites();
      estado.salvar();
      if (this.duo) this.rede.agendarArvore();
    } else this.rede.pedirEnfeite(this.sel, null, null);
    audio.sfx('clique');
    this.hud();
  }

  acender() {
    this.efeitoAcender(true);
    if (this.duo) this.rede.enviar('mg', { j: this.id, k: 'acender' });
  }

  efeitoAcender(eu) {
    const { arvore, fogos, audio, jogo } = this.ctx;
    arvore.brilhoExtra = 1.5;
    audio.sfx('brilho');
    fogos.lancar(5, new THREE.Vector3(0, arvore.topoY - 8, 0), 12, 0.3);
    if (eu) jogo.jog.fazer('comemorar', 2);
    if (!this.duo) jogo.par.fazer('comemorar', 2);
  }

  desistir() {
    const { ui } = this.ctx;
    if (ui.painelAberto && ui.aoFecharPainel) ui.fecharPainel();
    else if (this.fim) this.encerrar();
  }

  atualizar(dt, t) {
    const { entrada, arvore, camera, jogo } = this.ctx;
    if (entrada.apertou('ArrowLeft', 'KeyA')) this.mover(-1);
    if (entrada.apertou('ArrowRight', 'KeyD')) this.mover(1);
    if (entrada.apertou('KeyE', 'Enter')) this.pendurar();
    if (entrada.apertou('Delete', 'Backspace')) this.tirar();
    // clique nos aros
    if (entrada.mouse.clique) {
      const [x, y] = entrada.mouse.clique;
      this.ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera.cam);
      const hit = this.ray.intersectObjects(this.marcadores)[0];
      if (hit) { this.sel = hit.object.userData.i; this.ctx.audio.sfx('clique'); }
    }
    const s = arvore.slots[this.sel];
    this.marcadores.forEach((m, i) => {
      const ativo = i === this.sel;
      m.scale.setScalar(ativo ? 1.6 + Math.sin(t * 6) * 0.2 : 1);
      m.material.opacity = ativo ? 1 : arvore.slots[i].enfeite ? 0.15 : 0.5;
      m.lookAt(camera.cam.position);
    });
    // câmera gira em volta da árvore até o gancho escolhido
    let d = s.ang - this.ang;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.ang += d * Math.min(1, dt * 3);
    const r = 9.5;
    camera.modo = 'cinema';
    camera.cinema.pos.set(Math.cos(this.ang) * r, s.mundo.y + 1.5, Math.sin(this.ang) * r);
    camera.cinema.olhar.set(s.mundo.x * 0.3, s.mundo.y - 0.2, s.mundo.z * 0.3);
    camera.atualizar(dt, entrada, jogo.jog.pos, null, false);
    if (this.duo) {
      jogo.jog.aplicarTransform(dt);
      jogo.rede.atualizarPar(dt);
      // conta ao parceiro qual gancho estou escolhendo
      if (this.sel !== this.selEnviada && !(this.tSel > 0)) { this.selEnviada = this.sel; this.tSel = 0.15; this.rede.enviar('mg', { j: this.id, k: 'sel', i: this.sel }); }
      this.tSel = (this.tSel || 0) - dt;
      const sp = this.selPar != null && jogo.dupla ? arvore.slots[this.selPar] : null;
      this.marcadorPar.visible = !!sp;
      if (sp) { this.marcadorPar.position.copy(sp.mundo); this.marcadorPar.scale.setScalar(1.2 + Math.sin(t * 5) * 0.15); this.marcadorPar.lookAt(camera.cam.position); }
    } else for (const pp of [jogo.jog, jogo.par]) pp.aplicarTransform(dt);
  }

  encerrar() {
    const { cena, jogo } = this.ctx;
    if (this.duo && this.fim) this.rede.enviar('mg', { j: this.id, k: 'sair' });
    for (const m of this.marcadores) cena.remove(m);
    this.marcadores = [];
    if (this.marcadorPar) { cena.remove(this.marcadorPar); this.marcadorPar.geometry.dispose(); this.marcadorPar.material.dispose(); this.marcadorPar = null; }
    jogo.jog.anim.aux.olharPara = null;
    jogo.par.anim.aux.olharPara = null;
    const f = this.fim;
    this.fim = null;
    f && f();
  }
}
