// Desafio da Praia — Altinha: a roda de bola pé-na-areia, só que a dois e com bola de Natal.
// A bola vem em arco; corra até o aro na areia e toque (Espaço/E) quando ela estiver descendo.
//
// Online (em dupla) os dois jogadores trocam a bola de verdade. O voo da bola é uma função do
// tempo combinado (início, destino, duração, altura), então os dois aparelhos veem a mesma bola.
// Quem está na vez decide o próprio toque (é o aparelho dele que sente a tecla na hora certa) e
// manda o voo seguinte, já mirando perto do parceiro; se a bola cair, avisa o outro. Os voos
// recebidos são conferidos: sequência, vez de quem, área da roda, duração e altura plausíveis.
import * as THREE from 'three';
import { ALTINHA } from '../mundo/praia.js';
import { altura } from '../mundo/mapa.js';
import { material } from '../mundo/materiais.js';
import { brilho } from '../mundo/texturas.js';
import { agoraLocal } from '../rede/relogio.js';
import { int, num } from '../rede/protocolo.js';

const v3 = (a) => Array.isArray(a) && a.length === 3 && a.every((c) => num(c, -500, 500) !== undefined) ? new THREE.Vector3(a[0], a[1], a[2]) : null;
const r2 = (v) => [Math.round(v.x * 100) / 100, Math.round(v.y * 100) / 100, Math.round(v.z * 100) / 100];

function texturaBola() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  const cores = ['#c8322b', '#f3ead8', '#2f6b52', '#f3ead8', '#e0a43a', '#f3ead8'];
  cores.forEach((cor, i) => { x.fillStyle = cor; x.fillRect((i / cores.length) * 256, 0, 256 / cores.length + 1, 128); });
  x.fillStyle = '#f3ead8';
  x.beginPath(); x.arc(128, 6, 14, 0, 6.3); x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Altinha {
  constructor(ctx) {
    this.ctx = ctx;
    this.id = 'altinha';
    this.controla = false;
    this.controlaPar = true;
    this.camera = false;
    this.permiteInteracao = false;
    this.travaTroca = true;
    this.semPulo = true;
    this.y0 = altura(ALTINHA.x, ALTINHA.z);
    this.bola = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), material({ map: texturaBola(), roughness: 0.4, borda: 1 }));
    this.bola.castShadow = true;
    this.bola.visible = false;
    ctx.cena.add(this.bola);
    // aro na areia (onde a bola vai cair)
    this.aro = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 32), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.85, depthWrite: false }));
    this.aro.rotation.x = -Math.PI / 2;
    this.aro.visible = false;
    ctx.cena.add(this.aro);
    this.sombra = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
    this.sombra.rotation.x = -Math.PI / 2;
    this.sombra.visible = false;
    ctx.cena.add(this.sombra);
    this.brilhoToque = new THREE.Sprite(new THREE.SpriteMaterial({ map: brilho(), color: 0xfff0c0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    this.brilhoToque.scale.setScalar(1.6);
    ctx.cena.add(this.brilhoToque);
    ctx.inter.adicionar({ x: ALTINHA.x, y: this.y0, z: ALTINHA.z - 5.6, raio: 3, rotulo: 'Jogar altinha', alturaDica: 2.2, acao: () => ctx.jogo.iniciarMinijogo('altinha') });
  }

  ligarRede(rede) {
    this.rede = rede;
    rede.on('mg', (m) => {
      if (m.j !== this.id) return;
      if (m.k === 'voo' && !this.fim) { this.vooPendente = { m, em: performance.now() }; return; } // chegou antes de eu entrar
      if (this.fim && this.duo) this.receber(m);
    });
    rede.on('parceiro', (ev) => {
      if (ev === 'saiu' && this.fim && this.duo) { this.ctx.ui.aviso(`${this.ctx.jogo.par.nome} saiu da sala: a altinha acabou.`, 3200); this.encerrar(); }
    });
  }

  iniciar(fim) {
    const { jogo, ui, audio, camera } = this.ctx;
    this.fim = fim;
    this.toques = 0;
    this.voo = null;
    this.acabou = false;
    this.esperando = 2.2;
    this.duo = jogo.dupla;
    this.juiz = !this.duo || this.rede.anfitriao;
    this.seq = 0;
    if (this.duo) {
      // anfitrião à esquerda da roda, convidado à direita; quem começa com a bola é o anfitrião
      const x = this.juiz ? ALTINHA.x - 2 : ALTINHA.x + 2.5;
      jogo.irPara(x, ALTINHA.z, this.juiz ? Math.PI / 2 : -Math.PI / 2);
      this.posPar = new THREE.Vector3(ALTINHA.x + 3, 0, ALTINHA.z);
    } else {
      jogo.irPara(ALTINHA.x - 2, ALTINHA.z, Math.PI / 2);
      this.posPar = new THREE.Vector3(ALTINHA.x + 3, 0, ALTINHA.z);
      jogo.par.posicionar(this.posPar.x, this.posPar.z, -Math.PI / 2);
    }
    camera.yaw = 0.3;
    camera.pitch = 0.55;
    camera.distAlvo = 10;
    this.bola.visible = true;
    this.bola.position.set(this.posPar.x, this.y0 + 1.2, this.posPar.z);
    ui.jogoHud(this.duo ? 'Altinha a dois' : 'Altinha', 0, '', this.duo ? (this.juiz ? 'Você começa com a bola' : `${jogo.par.nome} começa com a bola`) : 'Corra até o aro e aperte Espaço quando a bola descer', true, 'toques');
    audio.sfx('abrir');
    const vp = this.vooPendente;
    this.vooPendente = null;
    if (this.duo && vp && performance.now() - vp.em < 6000) this.receber(vp.m);
  }

  desistir() {
    if (this.duo && this.fim) this.rede.enviar('mg', { j: this.id, k: 'sair' });
    this.encerrar();
  }

  // ---------- online ----------
  receber(m) {
    const { ui, jogo, audio } = this.ctx;
    if (m.k === 'sair') { ui.aviso(`${jogo.par.nome} saiu da altinha.`, 2800); this.encerrar(); return; }
    if (this.acabou) return;
    if (m.k === 'errou') {
      const n = int(m.n, 0, 100000);
      if (n !== undefined) this.toques = n;
      this.errou(true);
      return;
    }
    if (m.k !== 'voo') return;
    // o parceiro só manda voo quando a vez era dele (ou no saque do anfitrião)
    const s = int(m.s, 1, 1e6), n = int(m.n, 0, 100000), t0 = num(m.t0, 0, 1e15), T = num(m.T, 0.7, 2.5), alt = num(m.alt, 1.5, 6.5);
    const de = v3(m.de), para = v3(m.pa);
    if (!s || s <= this.seq || n === undefined || t0 === undefined || !T || !alt || !de || !para) return;
    if (this.voo && this.voo.quem === 'eu') return;
    const dentro = (v) => Math.hypot(v.x - ALTINHA.x, v.z - ALTINHA.z) < 8.5;
    if (!dentro(de) || !dentro(para)) return;
    para.y = altura(para.x, para.z);
    this.seq = s;
    this.toques = n;
    this.esperando = 0;
    if (s > 1) audio.sfx('chute', { tom: 0.9 });
    this.lancar(de, para, T, alt);
    this.voo.t0 = this.rede.relogio.paraLocal(t0);
    this.voo.quem = 'eu';
    ui.jogoHud('Altinha a dois', this.toques, '', 'sua vez!', true, 'toques');
  }

  // destino perto de onde o parceiro está (dentro da roda)
  alvoParceiro() {
    const p = this.ctx.jogo.par.pos;
    const a = Math.random() * Math.PI * 2, d = 1.2 + Math.random() * (1.4 + Math.min(1, this.toques / 25) * 1.4);
    let x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
    const rx = x - ALTINHA.x, rz = z - ALTINHA.z, rd = Math.hypot(rx, rz);
    if (rd > 5) { x = ALTINHA.x + (rx / rd) * 5; z = ALTINHA.z + (rz / rd) * 5; }
    return new THREE.Vector3(x, altura(x, z), z);
  }

  mandarBola(de, tipo) {
    const para = this.alvoParceiro();
    const T = Math.max(0.95, 1.6 - this.toques * 0.015), alt = 3.2 + Math.random() * 1.2;
    this.seq++;
    this.lancar(de, para, T, alt);
    this.voo.t0 = agoraLocal();
    this.voo.quem = 'par';
    this.aro.visible = false;
    this.rede.enviar('mg', { j: this.id, k: 'voo', s: this.seq, n: this.toques, t0: Math.round(this.voo.t0), T, alt: Math.round(alt * 100) / 100, de: r2(de), pa: r2(para), tipo });
  }

  atualizarDupla(dt, t) {
    const { jogo, entrada, audio, ui } = this.ctx;
    const j = jogo.jog, p = jogo.par;
    jogo.rede.atualizarPar(dt);
    const rx = j.pos.x - ALTINHA.x, rz = j.pos.z - ALTINHA.z, rd = Math.hypot(rx, rz);
    if (rd > 6) { j.pos.x = ALTINHA.x + (rx / rd) * 6; j.pos.z = ALTINHA.z + (rz / rd) * 6; }
    if (this.acabou) return;
    this.brilhoToque.material.opacity = Math.max(0, this.brilhoToque.material.opacity - dt * 3);
    const v = this.voo;
    if (!v) {
      // saque: o anfitrião quica a bola e manda para o convidado
      const dono = this.juiz ? j : p;
      this.bola.position.set(dono.pos.x, dono.pos.y + 1.0 + Math.abs(Math.sin(t * 4)) * 0.5, dono.pos.z);
      if (this.juiz) {
        this.esperando -= dt;
        if (this.esperando <= 0 && this.rede.aoVivo) { j.fazer('tocarBola', 0.5, { tipoToque: 'pe' }); audio.sfx('chute'); this.mandarBola(this.bola.position.clone(), 'pe'); }
      }
      return;
    }
    const k = Math.min(1, (agoraLocal() - v.t0) / 1000 / v.T);
    const pos = v.de.clone().lerp(v.para, k);
    pos.y = v.de.y + (v.para.y - v.de.y) * k + Math.sin(k * Math.PI) * v.alt;
    this.bola.position.copy(pos);
    this.bola.rotation.x += dt * 8; this.bola.rotation.z += dt * 5;
    this.sombra.visible = true;
    this.sombra.position.set(pos.x, altura(pos.x, pos.z) + 0.04, pos.z);
    this.sombra.scale.setScalar(0.6 + (1 - Math.min(1, (pos.y - altura(pos.x, pos.z)) / 5)) * 0.8);
    const hBola = pos.y - altura(pos.x, pos.z);
    if (v.quem === 'eu') {
      this.aro.visible = true;
      const janela = k > 0.55 && hBola < 2.3 && hBola > 0.15;
      const dist = Math.hypot(j.pos.x - pos.x, j.pos.z - pos.z);
      this.aro.material.color.set(janela ? (dist < 1.25 ? 0x9fe08a : 0xffb35c) : 0xffe08a);
      this.aro.scale.setScalar(1 + (1 - k) * 0.6);
      if (entrada.apertou('Space', 'KeyE') && janela && dist < 1.3) {
        const tipo = hBola < 0.75 ? 'pe' : hBola < 1.4 ? 'joelho' : 'cabeca';
        j.rumo = Math.atan2(p.pos.x - j.pos.x, p.pos.z - j.pos.z);
        j.fazer('tocarBola', 0.55, { tipoToque: tipo });
        audio.sfx('chute', { tom: tipo === 'cabeca' ? 1.3 : 1 });
        this.toques++;
        this.brilhoToque.position.copy(pos);
        this.brilhoToque.material.opacity = 1;
        ui.jogoHud('Altinha a dois', this.toques, '', tipo === 'cabeca' ? 'de cabeça!' : tipo === 'joelho' ? 'de joelho' : `vez de ${p.nome}`, true, 'toques');
        this.mandarBola(pos, tipo);
        return;
      }
      if (k >= 1) { this.rede.enviar('mg', { j: this.id, k: 'errou', n: this.toques }); this.errou(); }
    } else {
      this.aro.visible = false;
      // o parceiro sumiu no meio do voo: não fica esperando para sempre
      if (k >= 1 && agoraLocal() - v.t0 > v.T * 1000 + 4000) this.errou();
    }
  }

  // lança a bola de "de" até "para" com tempo de voo
  lancar(de, para, tVoo, alt) {
    this.voo = { de: de.clone(), para: para.clone(), t: 0, T: tVoo, alt };
    this.aro.visible = true;
    this.aro.position.set(para.x, para.y + 0.05, para.z);
  }

  alvoJogador() {
    const dific = Math.min(1, this.toques / 25);
    const a = Math.random() * Math.PI * 2;
    const d = 1.5 + Math.random() * (2.2 + dific * 2.2);
    const x = ALTINHA.x - 1 + Math.cos(a) * d, z = ALTINHA.z + Math.sin(a) * d * 0.8;
    return new THREE.Vector3(x, altura(x, z), z);
  }

  atualizar(dt, t) {
    if (this.duo) return this.atualizarDupla(dt, t);
    const { jogo, entrada, audio, ui } = this.ctx;
    const j = jogo.jog, p = jogo.par;
    // o par vai para o lugar dele e encara a bola
    const pp = this.posPar;
    const dx = pp.x - p.pos.x, dz = pp.z - p.pos.z, dd = Math.hypot(dx, dz);
    p.integrar(dt, this.ctx.col, dd > 0.15 ? new THREE.Vector2((dx / dd) * Math.min(7, dd * 4), (dz / dd) * Math.min(7, dd * 4)) : new THREE.Vector2(), dd > 2);
    p.rumo = Math.atan2(this.bola.position.x - p.pos.x, this.bola.position.z - p.pos.z);
    p.aplicarTransform(dt);
    // limita o jogador à roda
    const rx = j.pos.x - ALTINHA.x, rz = j.pos.z - ALTINHA.z, rd = Math.hypot(rx, rz);
    if (rd > 6) { j.pos.x = ALTINHA.x + (rx / rd) * 6; j.pos.z = ALTINHA.z + (rz / rd) * 6; }

    if (this.acabou) return;
    if (this.esperando > 0) {
      this.esperando -= dt;
      this.bola.position.set(p.pos.x, p.pos.y + 1.0 + Math.abs(Math.sin(t * 4)) * 0.5, p.pos.z);
      if (this.esperando <= 0) {
        p.fazer('tocarBola', 0.5, { tipoToque: 'pe' });
        audio.sfx('chute');
        this.vez = 'jogador';
        this.lancar(this.bola.position, this.alvoJogador(), 1.6, 4.2);
      }
      return;
    }
    const v = this.voo;
    if (!v) return;
    v.t += dt;
    const k = Math.min(1, v.t / v.T);
    const pos = v.de.clone().lerp(v.para, k);
    pos.y = v.de.y + (v.para.y + 0.0 - v.de.y) * k + Math.sin(k * Math.PI) * v.alt;
    this.bola.position.copy(pos);
    this.bola.rotation.x += dt * 8; this.bola.rotation.z += dt * 5;
    this.sombra.visible = true;
    this.sombra.position.set(pos.x, altura(pos.x, pos.z) + 0.04, pos.z);
    this.sombra.scale.setScalar(0.6 + (1 - Math.min(1, (pos.y - altura(pos.x, pos.z)) / 5)) * 0.8);
    const chao = altura(pos.x, pos.z);
    const hBola = pos.y - chao;
    this.brilhoToque.material.opacity = Math.max(0, this.brilhoToque.material.opacity - dt * 3);

    if (this.vez === 'jogador') {
      // aro muda de cor quando é hora de tocar
      const janela = k > 0.55 && hBola < 2.3 && hBola > 0.15;
      const dist = Math.hypot(j.pos.x - pos.x, j.pos.z - pos.z);
      this.aro.material.color.set(janela ? (dist < 1.25 ? 0x9fe08a : 0xffb35c) : 0xffe08a);
      this.aro.scale.setScalar(1 + (1 - k) * 0.6);
      if (entrada.apertou('Space', 'KeyE') && janela && dist < 1.3) {
        const tipo = hBola < 0.75 ? 'pe' : hBola < 1.4 ? 'joelho' : 'cabeca';
        j.rumo = Math.atan2(pp.x - j.pos.x, pp.z - j.pos.z);
        j.fazer('tocarBola', 0.55, { tipoToque: tipo });
        audio.sfx('chute', { tom: tipo === 'cabeca' ? 1.3 : 1 });
        this.toques++;
        this.brilhoToque.position.copy(pos);
        this.brilhoToque.material.opacity = 1;
        const bonus = tipo === 'cabeca' ? ' · de cabeça!' : tipo === 'joelho' ? ' · de joelho' : '';
        ui.jogoHud('Altinha', this.toques, '', bonus ? bonus.slice(3) : 'continue!', true, 'toques');
        // o par se reposiciona e recebe
        const a = Math.random() * Math.PI * 2;
        this.posPar = new THREE.Vector3(ALTINHA.x + 2.5 + Math.cos(a) * 1.5, 0, ALTINHA.z + Math.sin(a) * 1.5);
        const destino = new THREE.Vector3(this.posPar.x, altura(this.posPar.x, this.posPar.z), this.posPar.z);
        this.vez = 'par';
        this.aro.visible = false;
        this.lancar(pos, destino, Math.max(0.9, 1.5 - this.toques * 0.015), 3.2);
        return;
      }
      if (k >= 1) this.errou();
    } else {
      // o par toca quando a bola chega
      if (k > 0.82 && !v.tocou) {
        v.tocou = true;
        const tipo = ['pe', 'joelho', 'cabeca'][Math.floor(Math.random() * 3)];
        p.fazer('tocarBola', 0.55, { tipoToque: tipo });
        audio.sfx('chute', { tom: 0.9 });
        this.vez = 'jogador';
        const tVoo = Math.max(1.0, 1.75 - this.toques * 0.025);
        this.lancar(pos, this.alvoJogador(), tVoo, 3.6 + Math.random() * 1.2);
      }
    }
  }

  errou(doParceiro = false) {
    const { audio, ui, estado, jogo } = this.ctx;
    if (this.acabou) return;
    this.acabou = true;
    if (this.duo) {
      this.aro.visible = false;
      audio.sfx('erro');
      const rec = estado.recorde('altinha', this.toques);
      jogo.jog.fazer(this.toques >= 10 ? 'comemorar' : 'acenar', 2);
      const quem = doParceiro ? `${jogo.par.nome} deixou cair` : 'Você deixou cair';
      this.encerrar();
      ui.dialogo('Altinha a dois', `${quem}! Vocês fizeram ${this.toques} toque(s) juntos.${rec ? ' Novo recorde!' : ''}`, [{ rotulo: 'Fechar', valor: 0 }, { rotulo: 'Chamar para jogar de novo', principal: true, valor: 1 }]).then((v) => {
        if (v === 1 && jogo.dupla) jogo.iniciarMinijogo('altinha');
      });
      return;
    }
    this.aro.visible = false;
    audio.sfx('erro');
    const rec = estado.recorde('altinha', this.toques);
    jogo.jog.fazer(this.toques >= 10 ? 'comemorar' : 'acenar', 2);
    const frase = this.toques >= 20 ? 'Isso é nível Copacabana!' : this.toques >= 10 ? 'Que roda bonita!' : this.toques >= 4 ? 'Boa! Dá pra ir mais longe.' : 'A areia é traiçoeira. De novo?';
    ui.dialogo('Altinha', `A bola caiu! ${this.toques} toque(s). ${frase}${rec ? ' Novo recorde!' : ''}`, [{ rotulo: 'Sair', valor: 0 }, { rotulo: 'Jogar de novo', principal: true, valor: 1 }]).then((v) => {
      if (v === 1) this.iniciar(this.fim); else this.encerrar();
    });
  }

  encerrar() {
    if (!this.fim) return;
    this.bola.visible = this.aro.visible = this.sombra.visible = false;
    const { camera } = this.ctx;
    camera.distAlvo = 7.5;
    camera.pitch = 0.32;
    const f = this.fim; this.fim = null;
    f && f();
  }
}
