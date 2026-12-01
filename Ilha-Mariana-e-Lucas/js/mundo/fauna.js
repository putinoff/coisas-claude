// Bichos da ilha: o vira-lata caramelo, as capivaras da lagoa, gaivotas,
// borboletas-azuis no bosque, caranguejinhos na areia e vaga-lumes à noite.
import * as THREE from 'three';
import { material } from './materiais.js';
import { brilho } from './texturas.js';
import { LAGOA, altura } from './mapa.js';
import { criarAleatorio, amortecerAng, angDif } from '../nucleo/util.js';
import { fundirFilhos } from '../nucleo/fundir.js';

function esf(mat, sx, sy, sz, x, y, z) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

// ---------- caramelo ----------
function criarCaramelo() {
  const g = new THREE.Group();
  const pelo = material({ color: 0xc8843e, roughness: 0.9, borda: 1.2 });
  const claro = material({ color: 0xead2a8, roughness: 0.9, borda: 1 });
  const escuro = material({ color: 0x2a1a12, roughness: 0.4 });
  const corpo = esf(pelo, 0.2, 0.17, 0.36, 0, 0.42, 0);
  const peito = esf(claro, 0.15, 0.13, 0.12, 0, 0.42, 0.25);
  const cab = new THREE.Group();
  cab.position.set(0, 0.6, 0.36);
  cab.add(esf(pelo, 0.15, 0.14, 0.15, 0, 0, 0));
  cab.add(esf(claro, 0.085, 0.07, 0.12, 0, -0.04, 0.13));
  cab.add(esf(escuro, 0.03, 0.025, 0.025, 0, -0.01, 0.25));
  for (const l of [1, -1]) {
    cab.add(esf(escuro, 0.022, 0.022, 0.015, l * 0.065, 0.04, 0.13));
    const orelha = esf(pelo, 0.05, 0.09, 0.025, l * 0.11, 0.1, -0.02);
    orelha.rotation.z = l * 0.5;
    orelha.rotation.x = -0.3;
    cab.add(orelha);
  }
  const lingua = esf(material({ color: 0xd86a7a }), 0.025, 0.012, 0.04, 0, -0.08, 0.2);
  cab.add(lingua);
  const patas = [];
  for (const [x, z] of [[0.11, 0.22], [-0.11, 0.22], [0.11, -0.22], [-0.11, -0.22]]) {
    const p = new THREE.Group();
    p.position.set(x, 0.36, z);
    const perna = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.34, 8), pelo);
    perna.position.y = -0.17;
    perna.castShadow = true;
    p.add(perna, esf(claro, 0.045, 0.03, 0.06, 0, -0.34, 0.02));
    g.add(p);
    patas.push(p);
  }
  const rabo = new THREE.Group();
  rabo.position.set(0, 0.5, -0.33);
  const r = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.28, 6), pelo);
  r.position.y = 0.13;
  rabo.add(r);
  rabo.rotation.x = -0.6;
  g.add(corpo, peito, cab, rabo);
  // lencinho vermelho de Natal
  const lenco = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.14, 3), material({ color: 0xb8312b, roughness: 0.9 }));
  lenco.position.set(0, 0.5, 0.3);
  lenco.rotation.x = Math.PI + 0.4;
  g.add(lenco);
  return { g, cab, patas, rabo };
}

function criarCapivara(r) {
  const g = new THREE.Group();
  const pelo = material({ color: 0x8a6544, roughness: 0.95, borda: 1 });
  const esc = material({ color: 0x2a1a12 });
  g.add(esf(pelo, 0.32, 0.27, 0.5, 0, 0.42, 0));
  const cab = new THREE.Group();
  cab.position.set(0, 0.55, 0.46);
  cab.add(esf(pelo, 0.17, 0.19, 0.27, 0, 0, 0.05));
  for (const l of [1, -1]) {
    cab.add(esf(esc, 0.022, 0.022, 0.02, l * 0.12, 0.08, 0.12));
    cab.add(esf(pelo, 0.04, 0.05, 0.03, l * 0.12, 0.17, -0.05));
  }
  cab.add(esf(esc, 0.05, 0.03, 0.03, 0, -0.03, 0.31));
  g.add(cab);
  for (const [x, z] of [[0.17, 0.25], [-0.17, 0.25], [0.17, -0.28], [-0.17, -0.28]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.24, 8), pelo);
    p.position.set(x, 0.12, z);
    p.castShadow = true;
    g.add(p);
  }
  // às vezes um passarinho em cima da cabeça
  if (r() < 0.5) {
    const ave = new THREE.Group();
    ave.add(esf(material({ color: 0xe0a43a }), 0.05, 0.05, 0.07, 0, 0, 0));
    ave.add(esf(material({ color: 0x2a2a2a }), 0.035, 0.035, 0.035, 0, 0.04, 0.05));
    ave.position.set(0, 0.25, 0.0);
    cab.add(ave);
  }
  return { g, cab };
}

export class Fauna {
  constructor(cena, ctx) {
    this.cena = cena;
    this.ctx = ctx;
    const r = (this.r = criarAleatorio(808));
    // caramelo
    this.cao = criarCaramelo();
    this.cao.pos = new THREE.Vector3(6, 0, 10);
    this.cao.rumo = 0;
    this.cao.alvo = new THREE.Vector3(6, 0, 10);
    this.cao.estado = 'passear';
    this.cao.t = 0;
    this.cao.fase = 0;
    fundirFilhos(this.cao.g);
    cena.add(this.cao.g);
    ctx.inter.adicionar({
      get x() { return ctx.fauna.cao.pos.x; }, get z() { return ctx.fauna.cao.pos.z; }, get y() { return ctx.fauna.cao.pos.y; },
      raio: 1.8, rotulo: 'Fazer carinho no Caramelo', alturaDica: 1.0,
      acao: (p) => ctx.jogo.carinhoCao(p),
    });
    // capivaras
    this.capivaras = [];
    for (let i = 0; i < 4; i++) {
      const c = criarCapivara(r);
      const a = 0.4 + i * 0.5;
      const rr = LAGOA.r + 1.8 + r() * 1.5;
      c.pos = new THREE.Vector3(LAGOA.x + Math.cos(a) * rr, 0, LAGOA.z + Math.sin(a) * rr);
      c.pos.y = altura(c.pos.x, c.pos.z);
      c.rumo = Math.atan2(LAGOA.x - c.pos.x, LAGOA.z - c.pos.z) + (r() - 0.5);
      c.g.position.copy(c.pos);
      c.g.rotation.y = c.rumo;
      c.g.scale.setScalar(0.9 + r() * 0.3);
      c.fase = r() * 10;
      fundirFilhos(c.g);
      cena.add(c.g);
      ctx.col.circulo(c.pos.x, c.pos.z, 0.5, { topoCam: c.pos.y + 0.9 });
      this.capivaras.push(c);
      ctx.inter.adicionar({ x: c.pos.x, y: c.pos.y, z: c.pos.z, raio: 1.8, rotulo: 'Fazer carinho na capivara', alturaDica: 1.0, acao: (p) => ctx.jogo.carinhoCapivara(p, c) });
    }
    // gaivotas
    const mAve = material({ color: 0xf4f4f0, roughness: 0.7, side: THREE.DoubleSide });
    this.aves = [];
    for (let i = 0; i < 7; i++) {
      const g = new THREE.Group();
      g.add(esf(mAve, 0.08, 0.07, 0.22, 0, 0, 0));
      const asas = [];
      for (const l of [1, -1]) {
        const a = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.16), mAve);
        a.geometry.translate(l * 0.28, 0, 0);
        a.userData.manter = true;
        g.add(a);
        asas.push(a);
      }
      g.userData = { asas, ang: r() * 6, raio: 18 + r() * 30, alt: 9 + r() * 8, vel: 0.15 + r() * 0.1, cx: -10 + r() * 30, cz: 62 + r() * 20 };
      cena.add(g);
      this.aves.push(g);
    }
    // borboletas azuis (morpho) no bosque
    const mBorb = material({ color: 0x3a7ad8, roughness: 0.3, metalness: 0.3, side: THREE.DoubleSide, emissive: 0x0a1a40 });
    this.borboletas = [];
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      for (const l of [1, -1]) {
        const a = new THREE.Mesh(new THREE.CircleGeometry(0.12, 8), mBorb);
        a.geometry.translate(l * 0.11, 0, 0);
        a.userData.manter = true;
        g.add(a);
      }
      g.userData = { base: new THREE.Vector3(-30 - r() * 45, 0, -30 + r() * 60), fase: r() * 10 };
      g.userData.base.y = altura(g.userData.base.x, g.userData.base.z) + 1.2;
      cena.add(g);
      this.borboletas.push(g);
    }
    // caranguejos
    const mCar = material({ color: 0xd8603a, roughness: 0.6 });
    this.caranguejos = [];
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      g.add(esf(mCar, 0.12, 0.05, 0.09, 0, 0.06, 0));
      for (const l of [1, -1]) g.add(esf(mCar, 0.04, 0.03, 0.03, l * 0.13, 0.08, 0.06));
      const x = -40 + r() * 80, z = 56 + r() * 4;
      g.userData = { x0: x, z, fase: r() * 10 };
      cena.add(g);
      this.caranguejos.push(g);
    }
    // vaga-lumes
    const n = 260;
    const pos = new Float32Array(n * 3);
    this.vagaBase = [];
    for (let i = 0; i < n; i++) {
      const x = -80 + r() * 55, z = -40 + r() * 70;
      const y = altura(x, z) + 0.5 + r() * 2.5;
      this.vagaBase.push([x, y, z, r() * 10]);
      pos.set([x, y, z], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.matVaga = new THREE.PointsMaterial({ color: 0xd8ff7a, size: 0.35, map: brilho(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
    this.vaga = new THREE.Points(geo, this.matVaga);
    this.vaga.frustumCulled = false;
    cena.add(this.vaga);
  }

  atualizar(dt, t, noite, jogador) {
    // --- caramelo ---
    const c = this.cao;
    c.t -= dt;
    const dj = Math.hypot(jogador.pos.x - c.pos.x, jogador.pos.z - c.pos.z);
    if (c.estado === 'carinho') {
      if (c.t <= 0) c.estado = 'seguir', c.t = 12;
    } else if (dj < 7 && c.estado !== 'seguir' && Math.random() < dt * 0.3) {
      c.estado = 'seguir'; c.t = 10 + Math.random() * 10;
    } else if (c.t <= 0) {
      c.estado = 'passear';
      c.t = 4 + Math.random() * 6;
      const a = Math.random() * Math.PI * 2, d = 4 + Math.random() * 12;
      c.alvo.set(Math.cos(a) * d + 8, 0, Math.sin(a) * d + 4);
    }
    if (c.estado === 'seguir') c.alvo.set(jogador.pos.x + Math.sin(jogador.rumo + 2.2) * 1.6, 0, jogador.pos.z + Math.cos(jogador.rumo + 2.2) * 1.6);
    let vel = 0;
    if (c.estado !== 'carinho') {
      const dx = c.alvo.x - c.pos.x, dz = c.alvo.z - c.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.6) {
        vel = Math.min(d * 1.5, c.estado === 'seguir' && d > 3 ? 6.5 : 2.2);
        let nx = c.pos.x + (dx / d) * vel * dt, nz = c.pos.z + (dz / d) * vel * dt;
        [nx, nz] = this.ctx.col.mover(c.pos.x, c.pos.z, nx, nz, 0.3);
        c.pos.x = nx; c.pos.z = nz;
        c.rumo = amortecerAng(c.rumo, Math.atan2(dx, dz), 8, dt);
      }
    }
    c.pos.y = this.ctx.col.alturaEm(c.pos.x, c.pos.z);
    c.fase += vel * dt * 5;
    c.patas.forEach((p, i) => { p.rotation.x = Math.sin(c.fase + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * Math.min(0.6, vel * 0.25); });
    c.rabo.rotation.z = Math.sin(t * (c.estado === 'carinho' ? 22 : 9)) * 0.5;
    c.cab.rotation.x = c.estado === 'carinho' ? -0.3 : Math.sin(t * 1.3) * 0.08;
    c.g.position.set(c.pos.x, c.pos.y + Math.abs(Math.sin(c.fase)) * Math.min(0.05, vel * 0.01), c.pos.z);
    c.g.rotation.y = c.rumo;
    if (c.estado === 'carinho') c.g.rotation.z = Math.sin(t * 4) * 0.05;

    // --- capivaras: mastigando, olhando em volta ---
    for (const k of this.capivaras) {
      k.cab.rotation.x = 0.25 + Math.sin(t * 0.7 + k.fase) * 0.15 + (Math.sin(t * 9 + k.fase) * 0.02);
      k.cab.rotation.y = Math.sin(t * 0.3 + k.fase) * 0.3;
    }
    // --- gaivotas ---
    for (const a of this.aves) {
      const u = a.userData;
      u.ang += dt * u.vel;
      a.position.set(u.cx + Math.cos(u.ang) * u.raio, u.alt + Math.sin(u.ang * 3) * 0.8, u.cz + Math.sin(u.ang) * u.raio * 0.6);
      a.rotation.y = -u.ang;
      const bate = Math.sin(t * 7 + u.ang * 5) * 0.5;
      u.asas[0].rotation.z = bate; u.asas[1].rotation.z = -bate;
    }
    // --- borboletas (de dia) ---
    const dia = 1 - noite;
    for (const b of this.borboletas) {
      const u = b.userData;
      b.visible = dia > 0.3;
      if (!b.visible) continue;
      b.position.set(u.base.x + Math.sin(t * 0.5 + u.fase) * 2.5, u.base.y + Math.sin(t * 1.7 + u.fase) * 0.5, u.base.z + Math.cos(t * 0.4 + u.fase) * 2.5);
      b.rotation.y = t * 0.5 + u.fase;
      const bate = Math.sin(t * 18 + u.fase) * 1.1;
      b.children[0].rotation.y = bate; b.children[1].rotation.y = -bate;
    }
    // --- caranguejos andando de lado ---
    for (const g of this.caranguejos) {
      const u = g.userData;
      const x = u.x0 + Math.sin(t * 0.4 + u.fase) * 2.5;
      g.position.set(x, altura(x, u.z) + 0.02, u.z);
      g.rotation.y = Math.PI / 2;
      g.position.y += Math.abs(Math.sin(t * 12 + u.fase)) * 0.015;
    }
    // --- vaga-lumes ---
    this.matVaga.opacity = noite * 0.95;
    if (noite > 0.05) {
      const p = this.vaga.geometry.attributes.position;
      for (let i = 0; i < this.vagaBase.length; i++) {
        const [x, y, z, f] = this.vagaBase[i];
        p.setXYZ(i, x + Math.sin(t * 0.4 + f) * 1.2, y + Math.sin(t * 0.9 + f * 2) * 0.5, z + Math.cos(t * 0.35 + f) * 1.2);
      }
      p.needsUpdate = true;
    }
  }

  carinho() {
    this.cao.estado = 'carinho';
    this.cao.t = 3;
  }
}

export { angDif };
