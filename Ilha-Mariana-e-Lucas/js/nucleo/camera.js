// Câmera em terceira pessoa com modos: seguir, cinema (enquadramento fixo) e órbita (menu).
import * as THREE from 'three';
import { altura } from '../mundo/mapa.js';
import { amortecer, amortecerAng, clamp, angDif } from './util.js';

export class Camera {
  constructor(cam) {
    this.cam = cam;
    this.yaw = 0; // câmera ao sul, olhando para o norte (-z)
    this.pitch = 0.32;
    this.dist = 7.5;
    this.distAlvo = 7.5;
    this.alvo = new THREE.Vector3();
    this.modo = 'orbita';
    this.cinema = { pos: new THREE.Vector3(), olhar: new THREE.Vector3() };
    this.olharAtual = new THREE.Vector3();
    this.tempoSemMouse = 10;
    this.orbitaAng = 0;
    this.tremor = 0;
    this.limites = { min: 3, max: 16 };
  }

  // enquadramento cinematográfico (bancos, mirante, minigames)
  enquadrar(pos, olhar) {
    this.modo = 'cinema';
    this.cinema.pos.copy(pos);
    this.cinema.olhar.copy(olhar);
  }
  seguir() {
    if (this.modo === 'cinema') {
      // continua de onde a câmera está
      const d = this.cam.position.clone().sub(this.alvo);
      this.yaw = Math.atan2(d.x, d.z);
      this.dist = this.distAlvo = clamp(d.length(), 4, 12);
      this.pitch = clamp(Math.asin(d.y / Math.max(0.01, d.length())), 0.05, 1.2);
    }
    this.modo = 'seguir';
  }

  atualizar(dt, entrada, alvo, rumo, movendo) {
    const c = this.cam;
    if (this.modo === 'orbita') {
      this.orbitaAng += dt * 0.035;
      const r = 120;
      const p = new THREE.Vector3(Math.sin(this.orbitaAng) * r, 42, Math.cos(this.orbitaAng) * r * 0.9 + 10);
      c.position.lerp(p, 1 - Math.exp(-2 * dt));
      this.olharAtual.lerp(new THREE.Vector3(-6, 4, -6), 1 - Math.exp(-2 * dt));
      c.lookAt(this.olharAtual);
      return;
    }
    if (this.modo === 'cinema') {
      c.position.lerp(this.cinema.pos, 1 - Math.exp(-2.6 * dt));
      this.olharAtual.lerp(this.cinema.olhar, 1 - Math.exp(-3 * dt));
      c.lookAt(this.olharAtual);
      this.alvo.copy(alvo);
      return;
    }

    // modo seguir
    const sens = 0.0055;
    const dx = entrada.mouse.dx + entrada.toqueOlhar.dx * 1.3;
    const dy = entrada.mouse.dy + entrada.toqueOlhar.dy * 1.3;
    if (dx || dy) this.tempoSemMouse = 0; else this.tempoSemMouse += dt;
    this.yaw -= dx * sens;
    this.pitch = clamp(this.pitch + dy * sens * 0.8, -0.05, 1.25);
    this.distAlvo = clamp(this.distAlvo + entrada.mouse.roda * 0.9, this.limites.min, this.limites.max);
    this.dist = amortecer(this.dist, this.distAlvo, 8, dt);

    // câmera se acomoda atrás do personagem quando ele anda e o mouse está quieto
    if (movendo && this.tempoSemMouse > 1.2 && rumo !== null) {
      const atras = rumo + Math.PI;
      if (Math.abs(angDif(this.yaw, atras)) < 2.4) this.yaw = amortecerAng(this.yaw, atras, 0.6, dt);
    }

    this.alvo.x = amortecer(this.alvo.x, alvo.x, 10, dt);
    this.alvo.z = amortecer(this.alvo.z, alvo.z, 10, dt);
    this.alvo.y = amortecer(this.alvo.y, alvo.y + 1.35, 6, dt);
    const cp = Math.cos(this.pitch);
    const pos = new THREE.Vector3(
      this.alvo.x + Math.sin(this.yaw) * cp * this.dist,
      this.alvo.y + Math.sin(this.pitch) * this.dist,
      this.alvo.z + Math.cos(this.yaw) * cp * this.dist
    );
    // não atravessa casas e troncos: encurta a distância até antes do obstáculo.
    // o teste considera a altura de cada ponto do trajeto, então canteiros e bancos não puxam a câmera
    let fracao = 1;
    if (this.colisao) {
      const n = 14;
      for (let i = 2; i <= n; i++) {
        const t = i / n;
        const x = this.alvo.x + (pos.x - this.alvo.x) * t, z = this.alvo.z + (pos.z - this.alvo.z) * t;
        const y = this.alvo.y + (pos.y - this.alvo.y) * t;
        if (this.colisao.bloqueia(x, z, y)) { fracao = Math.max(1.4 / Math.max(this.dist, 1.4), (i - 1.5) / n); break; }
      }
    }
    // aproxima rápido (não deixa a parede aparecer), afasta devagar (sem tranco)
    this.fracaoOclusao = amortecer(this.fracaoOclusao ?? 1, fracao, fracao < (this.fracaoOclusao ?? 1) ? 18 : 3, dt);
    pos.lerpVectors(this.alvo, pos, this.fracaoOclusao);
    // não entra no chão
    const chao = altura(pos.x, pos.z) + 0.5;
    if (pos.y < chao) pos.y = chao;
    if (pos.y < 0.4) pos.y = 0.4;
    if (this.tremor > 0) {
      this.tremor = Math.max(0, this.tremor - dt * 2);
      pos.x += (Math.random() - 0.5) * this.tremor * 0.3;
      pos.y += (Math.random() - 0.5) * this.tremor * 0.3;
    }
    c.position.copy(pos);
    this.olharAtual.copy(this.alvo);
    c.lookAt(this.alvo);
  }

  // direção "frente" no chão, segundo a câmera
  get frente() { return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
}
