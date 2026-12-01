// Movimento do personagem jogado e do par que acompanha.
import * as THREE from 'three';
import { Boneco } from './boneco.js';
import { Animador } from './poses.js';
import { altura, pesoAreia, LAGOA } from '../mundo/mapa.js';
import { amortecer, amortecerAng, angDif } from '../nucleo/util.js';

// ponto seguro perto de (x,z): fora de colisores e fora da água funda; senão, junto do líder
function pontoSeguro(colisao, x, z, raio, refX, refZ) {
  for (const k of [1, 0.6, 0.3, 0]) {
    const px = refX + (x - refX) * k, pz = refZ + (z - refZ) * k;
    const [rx, rz] = colisao.resolver(px, pz, raio);
    if (colisao.alturaEm(rx, rz) >= colisao.limiteAgua) return [rx, rz];
  }
  return [refX, refZ];
}

export class Personagem {
  constructor(id, cfg, cena) {
    this.id = id;
    this.boneco = new Boneco(cfg);
    this.anim = new Animador(this.boneco);
    this.raiz = this.boneco.raiz;
    cena.add(this.raiz);
    this.pos = new THREE.Vector3();
    this.rumo = Math.PI; // olhando para o norte
    this.vel = new THREE.Vector2();
    this.vy = 0;
    this.noChao = true;
    this.raio = 0.32;
    this.ocupado = null; // { tipo, ... } quando sentado/num minigame etc.
    this.acaoTempo = 0;
  }

  get nome() { return this.boneco.cfg.nome; }

  posicionar(x, z, rumo = this.rumo) {
    this.pos.set(x, altura(x, z), z);
    this.rumo = rumo;
    this.raiz.position.copy(this.pos);
    this.raiz.rotation.y = rumo;
  }

  // ação temporária (acenar, comemorar, dançar...)
  fazer(estado, duracao = 2.2, opcoes = {}) {
    this.anim.definir(estado, opcoes);
    this.acaoTempo = duracao;
    this.acao = estado;
  }
  pararAcao() {
    this.acaoTempo = 0;
    this.acao = null;
    if (!this.ocupado) this.anim.definir('parado');
  }

  superficie() {
    const x = this.pos.x, z = this.pos.z;
    if (this.pos.y < 0.35 || Math.hypot(x - LAGOA.x, z - LAGOA.z) < LAGOA.r) return 'agua';
    if (this.sobreMadeira) return 'madeira';
    if (pesoAreia(x, z) > 0.5) return 'areia';
    if (this.sobrePedra) return 'pedra';
    return 'grama';
  }

  // passo comum de física: integra velocidade com colisões e chão
  integrar(dt, colisao, alvoVel, correndo) {
    const acel = this.noChao ? 14 : 4;
    this.vel.x = amortecer(this.vel.x, alvoVel.x, acel, dt);
    this.vel.y = amortecer(this.vel.y, alvoVel.y, acel, dt);
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.y * dt;
    [nx, nz] = colisao.mover(this.pos.x, this.pos.z, nx, nz, this.raio, this.pos.y);
    const realVx = (nx - this.pos.x) / Math.max(dt, 1e-4), realVz = (nz - this.pos.z) / Math.max(dt, 1e-4);
    this.pos.x = nx; this.pos.z = nz;
    const chao = colisao.alturaEm(nx, nz);
    // pulo/gravidade
    this.vy -= 22 * dt;
    this.pos.y += this.vy * dt;
    if (this.pos.y <= chao) { this.pos.y = chao; this.vy = 0; this.noChao = true; }
    else if (this.pos.y - chao > 0.25) this.noChao = false;
    if (this.noChao) this.pos.y = Math.max(chao, amortecer(this.pos.y, chao, 25, dt));
    const v = Math.hypot(realVx, realVz);
    if (v > 0.3) this.rumo = amortecerAng(this.rumo, Math.atan2(this.vel.x, this.vel.y), correndo ? 9 : 11, dt);
    this.anim.velocidade = Math.min(v, 9);
    this.anim.aux.noAr = !this.noChao;
    return v;
  }

  pular() {
    if (this.noChao && !this.ocupado) { this.vy = 6.2; this.noChao = false; return true; }
    return false;
  }

  aplicarTransform(dt) {
    this.raiz.position.copy(this.pos);
    // afunda um pouquinho na água rasa
    if (this.pos.y < 0.05) this.raiz.position.y = Math.max(this.pos.y, -0.35);
    // giro: rotação extra das coreografias (não mexe no rumo nem na colisão)
    this.raiz.rotation.y = this.rumo + (this.giro || 0);
    if (this.acaoTempo > 0) {
      this.acaoTempo -= dt;
      if (this.acaoTempo <= 0) this.pararAcao();
    }
    this.anim.atualizar(dt);
  }
}

// controla o personagem do jogador
export function atualizarJogador(p, dt, entrada, camera, colisao, bloqueado, semPulo = false) {
  if (p.ocupado) { p.anim.velocidade = 0; p.aplicarTransform(dt); return 0; }
  const m = bloqueado ? { x: 0, y: 0, correr: false } : entrada.movimento();
  const yaw = camera.yaw;
  // frente da câmera: (-sin yaw, -cos yaw); direita: (cos yaw, -sin yaw)
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const dx = Math.cos(yaw), dz = -Math.sin(yaw);
  const vmax = m.correr ? 7.2 : 3.4;
  const alvo = new THREE.Vector2((fx * m.y + dx * m.x) * vmax, (fz * m.y + dz * m.x) * vmax);
  if ((m.x || m.y) && p.acaoTempo > 0 && p.acao !== 'dancar') p.pararAcao();
  if (p.acaoTempo > 0) alvo.set(0, 0);
  if (!bloqueado && !semPulo && entrada.apertou('Space') && p.pular()) p.aoPular && p.aoPular();
  const v = p.integrar(dt, colisao, alvo, m.correr);
  if (v < 0.2 && p.acaoTempo <= 0 && p.anim.estado !== 'parado') p.anim.definir('parado');
  p.aplicarTransform(dt);
  return v;
}

// o par segue o jogador com naturalidade (fica ao lado, não colado)
export function atualizarPar(par, lider, dt, colisao) {
  if (par.ocupado) { par.anim.velocidade = 0; par.aplicarTransform(dt); return; }
  if (par.alvoFixo) {
    // indo para um lugar específico (banco, dança, abraço)
    const a = par.alvoFixo;
    const dx = a.x - par.pos.x, dz = a.z - par.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.12) {
      par.vel.set(0, 0);
      par.pos.x = a.x; par.pos.z = a.z;
      if (a.rumo !== undefined) par.rumo = amortecerAng(par.rumo, a.rumo, 10, dt);
      par.anim.velocidade = 0;
      if (a.aoChegar && !a.chegou) { a.chegou = true; a.aoChegar(); }
    } else if (d < 1.6) {
      // reta final (bancos, abraço): ignora colisões e desliza até o lugar
      const v = Math.min(d * 4, 2.6);
      par.pos.x += (dx / d) * v * dt;
      par.pos.z += (dz / d) * v * dt;
      par.pos.y = colisao.alturaEm(par.pos.x, par.pos.z);
      par.rumo = amortecerAng(par.rumo, Math.atan2(dx, dz), 10, dt);
      par.anim.velocidade = v;
    } else {
      const v = Math.min(d * 3, d > 4 ? 6.5 : 3);
      const antes = par.pos.clone();
      par.integrar(dt, colisao, new THREE.Vector2((dx / d) * v, (dz / d) * v), d > 4);
      // preso atrás de algo: contorna pela lateral
      if (antes.distanceTo(par.pos) < v * dt * 0.2) { par.pos.x += (-dz / d) * dt * 2.5; par.pos.z += (dx / d) * dt * 2.5; }
      a.tempo = (a.tempo || 0) + dt;
      if (a.tempo > 6) { const [sx, sz] = pontoSeguro(colisao, a.x - (dx / d) * 1.2, a.z - (dz / d) * 1.2, par.raio, a.x, a.z); par.pos.set(sx, colisao.alturaEm(sx, sz), sz); }
    }
    par.aplicarTransform(dt);
    return;
  }
  // ponto ao lado-atrás do líder
  const lado = par.id === 'mariana' ? 1 : -1;
  const ang = lider.rumo;
  const ox = Math.cos(ang) * 0.95 * lado - Math.sin(ang) * 0.9;
  const oz = -Math.sin(ang) * 0.95 * lado - Math.cos(ang) * 0.9;
  const tx = lider.pos.x + ox, tz = lider.pos.z + oz;
  const dx = tx - par.pos.x, dz = tz - par.pos.z;
  const d = Math.hypot(dx, dz);
  const dl = par.pos.distanceTo(lider.pos);
  if (dl > 28) {
    const [sx, sz] = pontoSeguro(colisao, tx, tz, par.raio, lider.pos.x, lider.pos.z);
    par.posicionar(sx, sz, lider.rumo);
    par.pos.y = colisao.alturaEm(sx, sz);
    par.aplicarTransform(dt);
    return;
  }
  let alvo = new THREE.Vector2();
  if (d > 0.5) {
    const v = d > 5 ? 7 : d > 2 ? 3.8 : d * 1.6;
    alvo.set((dx / d) * v, (dz / d) * v);
  }
  if (par.acaoTempo > 0 && d < 3) alvo.set(0, 0);
  const vel = par.integrar(dt, colisao, alvo, d > 5);
  if (vel < 0.25) {
    // parado: vira devagar para o mesmo lado do líder, olhando de vez em quando para ele
    const olharLider = Math.atan2(lider.pos.x - par.pos.x, lider.pos.z - par.pos.z);
    const quer = lider.anim.velocidade < 0.3 ? olharLider + angDif(olharLider, lider.rumo) * 0.6 : lider.rumo;
    par.rumo = amortecerAng(par.rumo, quer, 2.5, dt);
    if (par.acaoTempo <= 0 && par.anim.estado !== 'parado') par.anim.definir('parado');
  }
  par.aplicarTransform(dt);
}
