// Decoração da Árvore das Fitas: escolher enfeite e cor, escolher o gancho, pendurar.
import * as THREE from 'three';
import { TIPOS_ENFEITE, CORES_ENFEITE } from '../mundo/arvore.js';
import { h } from '../ui/interface.js';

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

  iniciar(fim) {
    const { arvore, jogo, ui, cena } = this.ctx;
    this.fim = fim;
    this.tipo = 'bola';
    this.cor = CORES_ENFEITE[0][1];
    this.sel = arvore.slots.findIndex((s) => !s.enfeite);
    if (this.sel < 0) this.sel = 0;
    this.ang = arvore.slots[this.sel].ang;
    jogo.irPara(1.2, 6.2, Math.PI);
    jogo.par.posicionar(-1.2, 6.2, Math.PI);
    jogo.jog.anim.definir('parado', { olharPara: [-0.4, 0] });
    jogo.par.anim.definir('parado', { olharPara: [-0.4, 0] });
    // marcadores dos ganchos
    const geo = new THREE.TorusGeometry(0.16, 0.025, 6, 20);
    this.marcadores = arvore.slots.map((s, i) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.55, depthTest: true }));
      m.position.copy(s.mundo);
      m.userData.i = i;
      cena.add(m);
      return m;
    });
    this.painel();
    ui.jogoHud('Decoração da Árvore', arvore.estadoEnfeites().length, '', '◀ ▶ ou A/D escolhe o gancho · E pendura · Del tira · clique nos aros', true, 'enfeites');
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
    const { arvore, audio, estado, ui, jogo } = this.ctx;
    arvore.colocar(this.sel, this.tipo, this.cor);
    audio.sfx('enfeite', { tom: 0.8 + Math.random() * 0.5 });
    estado.d.arvore = arvore.estadoEnfeites();
    estado.salvar();
    jogo.jog.fazer('interagir', 0.8);
    ui.jogoHud('Decoração da Árvore', arvore.estadoEnfeites().length, '', '◀ ▶ ou A/D escolhe o gancho · E pendura · Del tira · clique nos aros', true, 'enfeites');
    // passa para o próximo gancho livre
    const n = arvore.slots.length;
    for (let k = 1; k <= n; k++) { const i = (this.sel + k) % n; if (!arvore.slots[i].enfeite) { this.sel = i; break; } }
  }

  tirar() {
    const { arvore, estado, audio } = this.ctx;
    arvore.remover(this.sel);
    estado.d.arvore = arvore.estadoEnfeites();
    estado.salvar();
    audio.sfx('clique');
  }

  acender() {
    const { arvore, fogos, audio, jogo } = this.ctx;
    arvore.brilhoExtra = 1.5;
    audio.sfx('brilho');
    fogos.lancar(5, new THREE.Vector3(0, arvore.topoY - 8, 0), 12, 0.3);
    jogo.jog.fazer('comemorar', 2); jogo.par.fazer('comemorar', 2);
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
    for (const pp of [jogo.jog, jogo.par]) pp.aplicarTransform(dt);
  }

  encerrar() {
    const { cena, jogo } = this.ctx;
    for (const m of this.marcadores) cena.remove(m);
    this.marcadores = [];
    jogo.jog.anim.aux.olharPara = null;
    jogo.par.anim.aux.olharPara = null;
    const f = this.fim;
    this.fim = null;
    f && f();
  }
}
