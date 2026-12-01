// Fogos de artifício: projéteis que sobem com rastro e explodem em centelhas que caem.
import * as THREE from 'three';
import { brilho } from './texturas.js';

const MAX = 4000;
const CORES = [0xffd27a, 0xff8a6b, 0x9fe0d0, 0xffffff, 0xff6b8a, 0xf0c56a];

export class Fogos {
  constructor(cena, audio) {
    this.audio = audio;
    this.pos = new Float32Array(MAX * 3);
    this.cor = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3);
    this.vida = new Float32Array(MAX);
    this.vidaMax = new Float32Array(MAX);
    this.prox = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.cor, 3));
    this.geo = geo;
    const mat = new THREE.PointsMaterial({ size: 0.55, map: brilho(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false });
    this.pontos = new THREE.Points(geo, mat);
    this.pontos.frustumCulled = false;
    cena.add(this.pontos);
    this.foguetes = [];
    this.fila = [];
    for (let i = 0; i < MAX; i++) this.pos[i * 3 + 1] = -999;
  }

  particula(x, y, z, vx, vy, vz, cor, vida) {
    const i = this.prox;
    this.prox = (this.prox + 1) % MAX;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.cor.set([cor.r, cor.g, cor.b], i * 3);
    this.vida[i] = vida; this.vidaMax[i] = vida;
  }

  // agenda uma salva de fogos em volta de um ponto
  lancar(qtd, centro, espalha = 30, intervalo = 0.35) {
    for (let i = 0; i < qtd; i++) {
      this.fila.push({
        t: i * intervalo + Math.random() * 0.3,
        x: centro.x + (Math.random() - 0.5) * espalha, z: centro.z + (Math.random() - 0.5) * espalha * 0.6, y: centro.y,
        alt: 24 + Math.random() * 16, cor: new THREE.Color(CORES[Math.floor(Math.random() * CORES.length)]),
        tipo: Math.random() < 0.3 ? 'chuva' : Math.random() < 0.5 ? 'anel' : 'bola',
      });
    }
  }

  atualizar(dt) {
    for (const f of this.fila) f.t -= dt;
    while (this.fila.length && this.fila[0].t <= 0) {
      const f = this.fila.shift();
      this.foguetes.push({ ...f, py: f.y, vy: 26 + Math.random() * 6 });
      this.audio && this.audio.sfx('fogos', { volume: 0.6 });
    }
    this.fila.sort((a, b) => a.t - b.t);
    for (let k = this.foguetes.length - 1; k >= 0; k--) {
      const f = this.foguetes[k];
      f.py += f.vy * dt;
      f.vy -= 9 * dt;
      this.particula(f.x + (Math.random() - 0.5) * 0.1, f.py, f.z, 0, -1, 0, new THREE.Color(1, 0.8, 0.5), 0.5);
      if (f.py >= f.y + f.alt || f.vy < 4) {
        this.explodir(f);
        this.foguetes.splice(k, 1);
      }
    }
    const g = 7;
    for (let i = 0; i < MAX; i++) {
      if (this.vida[i] <= 0) continue;
      this.vida[i] -= dt;
      const i3 = i * 3;
      this.vel[i3 + 1] -= g * dt * 0.35;
      this.vel[i3] *= 0.985; this.vel[i3 + 1] *= 0.985; this.vel[i3 + 2] *= 0.985;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const k = Math.max(0, this.vida[i] / this.vidaMax[i]);
      if (this.vida[i] <= 0) this.pos[i3 + 1] = -999;
      // esmaece
      this.cor[i3] *= 0.992 + k * 0.006; this.cor[i3 + 1] *= 0.99 + k * 0.006; this.cor[i3 + 2] *= 0.99 + k * 0.006;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }

  explodir(f) {
    this.audio && this.audio.sfx('estouro', { volume: 0.7 });
    const n = f.tipo === 'chuva' ? 160 : 130;
    const c2 = f.cor.clone().lerp(new THREE.Color(1, 1, 1), 0.4);
    for (let i = 0; i < n; i++) {
      let vx, vy, vz;
      if (f.tipo === 'anel') {
        const a = (i / n) * Math.PI * 2;
        vx = Math.cos(a) * 11; vy = Math.sin(a) * 11; vz = (Math.random() - 0.5) * 2;
      } else {
        const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
        const v = (f.tipo === 'chuva' ? 7 : 10) * (0.7 + Math.random() * 0.3);
        vx = s * Math.cos(a) * v; vy = u * v; vz = s * Math.sin(a) * v;
      }
      this.particula(f.x, f.py, f.z, vx, vy, vz, i % 3 ? f.cor : c2, f.tipo === 'chuva' ? 2.6 : 1.8 + Math.random() * 0.6);
    }
  }
}
