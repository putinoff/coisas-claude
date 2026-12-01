// Bosque dos Vaga-lumes + Jardim da Neve Escondida (área secreta).
import * as THREE from 'three';
import { AREAS, LAGOA, CAMINHOS, MORRO, altura } from './mapa.js';
import { COR } from './paleta.js';
import { material, lampada, UNI } from './materiais.js';
import { letreiro, brilho } from './texturas.js';
import { banco, placa } from './arquitetura.js';
import { criarAleatorio, distSegmento } from '../nucleo/util.js';

export const LAMPARINAS = [
  { id: 'l1', x: -71, z: 9, dica: 'atrás da pedra grande, olhando para a lagoa' },
  { id: 'l2', x: -45, z: -15, dica: 'debaixo da mangueira mais velha' },
  { id: 'l3', x: -59, z: 25, dica: 'onde as bananeiras escondem o caminho' },
];
const SEG = AREAS.segredo;
export const ENTRADA = { x: SEG.x + 13.2, z: SEG.z };

function longeDosCaminhos(x, z, m = 2.5) {
  for (const c of CAMINHOS) for (let i = 0; i < c.pts.length - 1; i++) {
    if (distSegmento(x, z, c.pts[i][0], c.pts[i][1], c.pts[i + 1][0], c.pts[i + 1][1]) < c.largura / 2 + m) return false;
  }
  return true;
}

// cortina d'água animada
function materialCachoeira() {
  return new THREE.ShaderMaterial({
    uniforms: { uTempo: UNI.uTempo, uAbrir: { value: 0 }, uNoite: { value: 0 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTempo; uniform float uAbrir; uniform float uNoite; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        // abre do meio para os lados
        float meio = abs(vUv.x - 0.5) * 2.0;
        if (meio < uAbrir * 1.1) discard;
        float listras = n(vec2(vUv.x * 28.0, vUv.y * 3.0 + uTempo * 2.6));
        float e = smoothstep(0.35, 0.9, listras);
        vec3 cor = mix(vec3(0.55, 0.78, 0.82), vec3(0.95, 0.98, 1.0), e);
        cor *= mix(1.0, 0.45, uNoite);
        float a = 0.55 + e * 0.4;
        a *= smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        gl_FragColor = vec4(cor, a);
      }`,
  });
}

export function construirBosque(ctx) {
  const { cena, k, col, luzes, veg, inter, estado } = ctx;
  const r = criarAleatorio(404);

  // ---------- mata ----------
  const tipos = ['mangueira', 'mangueira', 'ipe-amarelo', 'ipe-rosa', 'flamboyant', 'mangueira'];
  let plantadas = 0;
  for (let tent = 0; tent < 900 && plantadas < 95; tent++) {
    const x = -84 + r() * 62, z = -46 + r() * 82;
    if (x > -24) continue;
    const h = altura(x, z);
    if (h < 1.0 || h > 9) continue;
    if (Math.hypot(x - LAGOA.x, z - LAGOA.z) < LAGOA.r + 3) continue;
    if (Math.hypot(x - SEG.x, z - SEG.z) < SEG.r + 7) continue;
    if (Math.hypot(x - MORRO.x, z - MORRO.z) < MORRO.topo + 5) continue;
    if (!longeDosCaminhos(x, z, 2.5)) continue;
    if (LAMPARINAS.some((l) => Math.hypot(x - l.x, z - l.z) < 3)) continue;
    if (z > 26 && x > -40) continue; // não invade a praia
    veg.arvore(tipos[plantadas % tipos.length], x, z, col, 0.9 + r() * 0.5);
    plantadas++;
  }
  for (let i = 0; i < 520; i++) {
    const x = -86 + r() * 66, z = -50 + r() * 86;
    const h = altura(x, z);
    if (h < 1.2 || x > -22 || !longeDosCaminhos(x, z, 0.8)) continue;
    if (Math.hypot(x - SEG.x, z - SEG.z) < SEG.r + 4) continue;
    if (Math.hypot(x - LAGOA.x, z - LAGOA.z) < LAGOA.r + 0.5) continue;
    const t = r();
    if (t < 0.08) veg.planta('bananeira', x, z, 0.8 + r() * 0.4);
    else if (t < 0.2) veg.planta('costela', x, z, 0.9 + r() * 0.5);
    else if (t < 0.3) veg.planta(r() < 0.5 ? 'bromeliaV' : 'bromeliaL', x, z, 0.8 + r() * 0.5);
    else if (t < 0.42) veg.planta('arbusto', x, z, 0.7 + r() * 0.6);
    else if (t < 0.46) veg.planta('hibisco', x, z, 0.7);
    else veg.planta('tufo', x, z, 0.9 + r() * 0.8);
  }
  // bananeiras guardando a 3ª lamparina
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    veg.planta('bananeira', LAMPARINAS[2].x + Math.cos(a) * 2.4, LAMPARINAS[2].z + Math.sin(a) * 2.4, 1.0);
  }
  // pedra grande da 1ª
  veg.rocha(LAMPARINAS[0].x + 1.8, LAMPARINAS[0].z - 1.2, 2.4, col);
  // mangueira velha da 2ª
  veg.arvore('mangueira', LAMPARINAS[1].x + 1.5, LAMPARINAS[1].z - 1.5, col, 1.6);

  // ---------- lagoa ----------
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2, d = r() * (LAGOA.r - 2);
    const x = LAGOA.x + Math.cos(a) * d, z = LAGOA.z + Math.sin(a) * d;
    const s = 0.5 + r() * 0.6;
    k.geo(k.mats.folha, 0x3f7a3a, new THREE.CylinderGeometry(s, s, 0.04, 16, 1, false, 0.3, Math.PI * 1.85), x, LAGOA.nivel + 0.02, z, 0, r() * 6, 0);
    if (r() < 0.4) k.esfera(k.mats.liso, 0xf0a8c0, 0.13, x + 0.2, LAGOA.nivel + 0.12, z, 1, 0.7, 1, 8);
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + r() * 0.2;
    const x = LAGOA.x + Math.cos(a) * (LAGOA.r + 1.2), z = LAGOA.z + Math.sin(a) * (LAGOA.r + 1.2);
    veg.planta(i % 3 ? 'tufo' : 'arbusto', x, z, 1.2);
    if (i % 5 === 0) veg.rocha(x, z, 0.6 + r() * 0.5);
  }
  col.circulo(LAGOA.x, LAGOA.z, LAGOA.r - 0.5, { topoCam: LAGOA.nivel + 0.2 });

  // lanternas de papel em postes de bambu ao longo da trilha
  const trilha = CAMINHOS[4].pts;
  for (let i = 1; i < trilha.length; i++) {
    const [ax, az] = trilha[i - 1], [bx, bz] = trilha[i];
    const lado = i % 2 ? 1 : -1;
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
    const x = (ax + bx) / 2 + (-dz / l) * 2.2 * lado, z = (az + bz) / 2 + (dx / l) * 2.2 * lado;
    const y = altura(x, z);
    k.cilindro(k.mats.madeira, 0xa8985a, 0.045, 0.055, 2.7, x, y, z, 6);
    k.caixa(k.mats.madeira, 0xa8985a, 0.7, 0.05, 0.05, x + 0.3, y + 2.62, z);
    k.cilindro(k.mats.liso, 0x2a2420, 0.003, 0.003, 0.2, x + 0.55, y + 2.42, z, 3);
    k.cilindro(k.mats.liso, 0x3a2a20, 0.1, 0.13, 0.05, x + 0.55, y + 2.36, z, 10);
    k.cilindro(k.mats.vidro, [0xff9a6b, 0xffc46b, 0xff8aa0][i % 3], 0.15, 0.15, 0.32, x + 0.55, y + 2.04, z, 12);
    k.cilindro(k.mats.liso, 0x3a2a20, 0.13, 0.1, 0.05, x + 0.55, y + 1.99, z, 10);
    luzes.postes.push(new THREE.Vector3(x + 0.55, y + 2.2, z));
    luzes.poca(x, z, 2.6, 0xffa878);
    col.circulo(x, z, 0.12);
  }

  // ---------- lamparinas (mecanismo do segredo) ----------
  ctx.lamparinas = [];
  const mBarro = material({ color: 0x9a5a3a, roughness: 0.9 });
  LAMPARINAS.forEach((L) => {
    const y = altura(L.x, L.z);
    k.cilindro(k.mats.liso, 0x8a8478, 0.35, 0.45, 0.9, L.x, y, L.z, 7);
    const g = new THREE.Group();
    g.position.set(L.x, y + 0.9, L.z);
    const pote = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), mBarro);
    pote.position.y = 0.16;
    const bico = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.2, 6), mBarro);
    bico.rotation.z = 1.1; bico.position.set(0.18, 0.2, 0);
    const chama = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), lampada(0xffa040, 5));
    chama.scale.set(0.8, 1.6, 0.8);
    chama.position.set(0.25, 0.32, 0);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: brilho(), color: 0xffb060, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar(2.2);
    halo.position.copy(chama.position);
    g.add(pote, bico, chama, halo);
    cena.add(g);
    col.circulo(L.x, L.z, 0.5, { topoCam: y + 1.3 });
    const acesa = estado.tem('lamparinas', L.id);
    chama.visible = halo.visible = acesa;
    const obj = { ...L, chama, halo, acesa, y: y + 0.9 };
    ctx.lamparinas.push(obj);
    inter.adicionar({
      x: L.x, y, z: L.z, raio: 2.0, rotulo: 'Acender a lamparina', alturaDica: 1.9,
      condicao: () => !obj.acesa,
      acao: (p) => ctx.jogo.acenderLamparina(obj, p),
    });
  });

  // ---------- jardim secreto: anel de rochedos ----------
  const ys = altura(SEG.x, SEG.z);
  const lote = veg.baixas.rocha;
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.2) continue; // abertura a leste
    const rr = SEG.r + 2.6 + r() * 1.2;
    const x = SEG.x + Math.cos(a) * rr, z = SEG.z + Math.sin(a) * rr;
    const s = 2.6 + r() * 1.4;
    lote.por(x, ys - 0.5, z, r() * 6, s, s * 1.5, r() * 0.2, r() * 0.2);
    lote.por(x + Math.cos(a) * 1.2, ys + s * 0.9, z + Math.sin(a) * 1.2, r() * 6, s * 0.9, s * 1.3, r() * 0.3, r() * 0.3);
    col.circulo(x, z, s * 0.9);
  }
  // arco sobre a entrada + cachoeira
  const ex = SEG.x + SEG.r + 2.6, ez = SEG.z;
  for (let i = 0; i < 5; i++) lote.por(ex + 0.6, ys + 5.8 + (i % 2) * 0.8, ez - 3.6 + i * 1.8, r() * 6, 2.0, 1.6, 0.2, 0.1);
  for (const l of [-1, 1]) {
    lote.por(ex, ys - 0.3, ez + l * 3.3, 1, 2.2, 3.6);
    col.circulo(ex, ez + l * 3.3, 1.8);
  }
  const cach = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 6.6), materialCachoeira());
  cach.position.set(ex + 1.6, ys + 3.2, ez);
  cach.rotation.y = Math.PI / 2;
  cach.renderOrder = 4;
  cena.add(cach);
  // poço da cachoeira
  const poco = new THREE.Mesh(new THREE.CircleGeometry(2.8, 24), new THREE.MeshStandardMaterial({ color: 0x5fb0b0, transparent: true, opacity: 0.75, roughness: 0.1 }));
  poco.rotation.x = -Math.PI / 2;
  poco.position.set(ex + 2.6, ys + 0.05, ez);
  cena.add(poco);
  const barreira = col.caixa(ex + 1.6, ez, 1.2, 5.4, 0, { cachoeira: true });
  ctx.cachoeira = { malha: cach, barreira, abrir: 0, aberta: estado.d.segredo };
  if (estado.d.segredo) { barreira.ativo = false; cach.material.uniforms.uAbrir.value = 1; }
  // pedra com a pista
  const px = ex + 5.5, pz = ez - 4.2;
  const pedra = placa(cena, letreiro('Três luzes dormem no bosque', { largura: 512, altura: 128, fundo: '#5a5650', tinta: '#efe6d0', borda: '#3a3630', italico: true }), px, altura(px, pz) + 1.0, pz, Math.PI / 2 - 0.4, 1.6, 0.4);
  veg.rocha(px - 0.3, pz, 1.1, col);
  inter.adicionar({
    x: px + 0.8, y: altura(px, pz), z: pz + 0.4, raio: 2.2, rotulo: 'Ler a pedra', alturaDica: 1.8,
    acao: (p) => ctx.jogo.dialogo('Inscrição na pedra', '"Onde a água canta, três luzes dormem.\nUma vigia a lagoa, outra descansa sob a mangueira velha, a última se esconde entre as bananeiras.\nAcenda as três, e a cachoeira abrirá caminho."', p),
  });
  void pedra;

  // ---------- dentro do jardim ----------
  const chaoNeve = new THREE.Mesh(new THREE.CircleGeometry(SEG.r + 1.5, 48), material({ color: 0xf4f7fb, roughness: 0.6, borda: 0.6 }));
  chaoNeve.rotation.x = -Math.PI / 2;
  chaoNeve.position.set(SEG.x, ys + 0.04, SEG.z);
  chaoNeve.receiveShadow = true;
  cena.add(chaoNeve);
  // pinheiro de neve com luzinhas azuis
  const pnx = SEG.x - 2, pnz = SEG.z - 3;
  k.cilindro(k.mats.madeira, COR.madeiraEscura, 0.18, 0.25, 1.2, pnx, ys, pnz, 8);
  for (let i = 0; i < 5; i++) {
    k.geo(k.mats.liso, 0x2f5a4a, new THREE.ConeGeometry(2.2 - i * 0.38, 1.6, 10), pnx, ys + 1.6 + i * 0.95, pnz);
    k.geo(k.mats.liso, 0xf4f7fb, new THREE.ConeGeometry(2.05 - i * 0.38, 0.6, 10), pnx, ys + 2.2 + i * 0.95, pnz);
  }
  for (let i = 0; i < 40; i++) {
    const t = r(), a = r() * Math.PI * 2;
    const yy = ys + 1.2 + t * 4.4, rr = (2.1 - t * 1.7);
    luzes.lampadas.push({ p: new THREE.Vector3(pnx + Math.cos(a) * rr, yy, pnz + Math.sin(a) * rr), cor: i % 3 ? 0xa8d8ff : 0xffffff, fase: r() * 6 });
  }
  const topoEst = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), lampada(0xcfe8ff, 5));
  topoEst.position.set(pnx, ys + 6.6, pnz);
  cena.add(topoEst);
  col.circulo(pnx, pnz, 1.9);
  // espelho d'água luminoso
  const lago = new THREE.Mesh(new THREE.CircleGeometry(2.4, 32), lampada(0x4aa8b8, 0.85));
  lago.material.transparent = true;
  lago.material.opacity = 0.85;
  lago.rotation.x = -Math.PI / 2;
  lago.position.set(SEG.x + 3.5, ys + 0.06, SEG.z + 3);
  cena.add(lago);
  col.circulo(SEG.x + 3.5, SEG.z + 3, 2.3, { topoCam: ys + 0.2 });
  // banco para dois e a caixa de lembranças
  const b = banco(k, col, SEG.x + 3.2, SEG.z - 4.5, 0.2, COR.cal, 'azulejo');
  inter.adicionar({ x: b.x + Math.sin(0.2) * 0.8, y: b.y, z: b.z + Math.cos(0.2) * 0.8, raio: 1.8, rotulo: 'Sentar juntos na neve', alturaDica: 1.3, acao: () => ctx.jogo.sentarJuntos(b, true) });
  const cxx = SEG.x - 5.5, cxz = SEG.z + 3.5, cy = altura(cxx, cxz);
  k.caixa(k.mats.madeira, COR.madeiraEscura, 0.9, 0.5, 0.6, cxx, cy, cxz, 0.8);
  k.caixa(k.mats.madeira, COR.vermelhoNatal, 0.94, 0.14, 0.64, cxx, cy + 0.5, cxz, 0.8);
  k.caixa(k.mats.liso, COR.ouro, 0.1, 0.16, 0.66, cxx, cy + 0.32, cxz, 0.8);
  col.circulo(cxx, cxz, 0.6, { topo: cy + 0.7 });
  inter.adicionar({ x: cxx + 0.8, y: cy, z: cxz + 0.6, raio: 1.9, rotulo: 'Abrir a caixa de lembranças', alturaDica: 1.4, acao: (p) => ctx.jogo.abrirCarta(p) });
  // neve que só cai aqui
  const nN = 900;
  const pos = new Float32Array(nN * 3);
  for (let i = 0; i < nN; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (SEG.r + 1);
    pos[i * 3] = SEG.x + Math.cos(a) * d; pos[i * 3 + 1] = ys + r() * 12; pos[i * 3 + 2] = SEG.z + Math.sin(a) * d;
  }
  const geoN = new THREE.BufferGeometry();
  geoN.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const neve = new THREE.Points(geoN, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, map: brilho(), transparent: true, depthWrite: false, opacity: 0.95 }));
  cena.add(neve);
  ctx.neve = { pontos: neve, ys, r };
  const luzSeg = new THREE.PointLight(0x9fd8ff, 6, 18, 1.5);
  luzSeg.position.set(SEG.x, ys + 4, SEG.z);
  cena.add(luzSeg);
}

export function atualizarBosque(ctx, dt, t, noite, jogador) {
  const c = ctx.cachoeira;
  if (c) {
    const u = c.malha.material.uniforms;
    u.uNoite.value = noite;
    if (c.aberta && u.uAbrir.value < 1) u.uAbrir.value = Math.min(1, u.uAbrir.value + dt * 0.35);
  }
  if (ctx.neve && (!jogador || Math.hypot(jogador.pos.x - SEG.x, jogador.pos.z - SEG.z) < 60)) {
    const p = ctx.neve.pontos.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) - dt * (0.6 + (i % 7) * 0.08);
      if (y < ctx.neve.ys) y += 12;
      p.setY(i, y);
      p.setX(i, p.getX(i) + Math.sin(t * 0.7 + i) * dt * 0.15);
    }
    p.needsUpdate = true;
  }
  for (const l of ctx.lamparinas || []) {
    if (l.acesa) {
      l.chama.scale.y = 1.6 + Math.sin(t * 13 + l.x) * 0.25;
      l.halo.material.opacity = 0.5 + noite * 0.5;
    }
  }
}
