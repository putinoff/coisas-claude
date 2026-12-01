// Malha do terreno e a "pintura" do chão (grama, areia, terra, pedras e caminhos).
import * as THREE from 'three';
import { GRADE, altura, prepararAlturas, CAMINHOS, AREAS, MORRO, pesoAreia } from './mapa.js';
import { fbm, suavizar, clamp, criarAleatorio } from '../nucleo/util.js';
import { material } from './materiais.js';

const TAM = GRADE.max - GRADE.min;

function pintarChao(res = 1024) {
  const c = document.createElement('canvas');
  c.width = c.height = res;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(res, res);
  const d = img.data;
  const passo = TAM / res;
  for (let j = 0; j < res; j++) {
    const z = GRADE.min + (j + 0.5) * passo;
    for (let i = 0; i < res; i++) {
      const x = GRADE.min + (i + 0.5) * passo;
      const h = altura(x, z);
      const hx = altura(x + 1, z) - altura(x - 1, z);
      const hz = altura(x, z + 1) - altura(x, z - 1);
      const incl = Math.sqrt(hx * hx + hz * hz) * 0.5;
      const n1 = fbm(x * 0.06, z * 0.06, 3);
      const n2 = fbm(x * 0.5 + 40, z * 0.5, 2);
      // grama: do verde-capim ao verde-mata
      const mata = suavizar(-20, -40, x) * suavizar(50, 25, z);
      let r = 0.40 + (n1 - 0.5) * 0.25, g = 0.56 + (n1 - 0.5) * 0.18, b = 0.25;
      r = r * (1 - mata * 0.35); g = g * (1 - mata * 0.12); b = b * (1 - mata * 0.1);
      // manchas de capim seco
      const seco = suavizar(0.58, 0.72, fbm(x * 0.03 + 7, z * 0.03 - 3, 3));
      r += seco * 0.16; g += seco * 0.06; b += seco * 0.02;
      // flores miúdas
      if (n2 > 0.78 && h > 1.2) { r += 0.12; g += 0.05; b += 0.08; }
      const v = 0.9 + n2 * 0.2;
      r *= v; g *= v; b *= v;
      // rocha nas encostas fortes
      const rocha = suavizar(0.55, 1.1, incl);
      r = r + (0.52 - r) * rocha; g = g + (0.48 - g) * rocha; b = b + (0.42 - b) * rocha;
      // areia
      const ar = clamp(pesoAreia(x, z) + suavizar(1.4, 0.6, h), 0, 1) * (1 - rocha * 0.6);
      const molhada = suavizar(0.9, 0.1, h);
      const sr = 0.92 - molhada * 0.22 + (n2 - 0.5) * 0.06;
      const sg = 0.82 - molhada * 0.2 + (n2 - 0.5) * 0.06;
      const sb = 0.62 - molhada * 0.12 + (n2 - 0.5) * 0.05;
      r = r + (sr - r) * ar; g = g + (sg - g) * ar; b = b + (sb - b) * ar;
      // fundo do mar: areia azulada
      if (h < 0) {
        const f = clamp(-h / 3, 0, 1);
        r = r * (1 - f) + 0.55 * f; g = g * (1 - f) + 0.72 * f; b = b * (1 - f) + 0.66 * f;
      }
      const k = (j * res + i) * 4;
      d[k] = clamp(r, 0, 1) * 255;
      d[k + 1] = clamp(g, 0, 1) * 255;
      d[k + 2] = clamp(b, 0, 1) * 255;
      d[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // caminhos pintados por cima, com borda irregular
  const px = (x) => ((x - GRADE.min) / TAM) * res;
  const rnd = criarAleatorio(77);
  const coresCam = { terra: ['#a7835a', '#8d6b47'], pedra: ['#c9bfaa', '#a89e8a'], areia: ['#e3cc9a', '#cdb27f'] };
  for (const cam of CAMINHOS) {
    const [c1, c2] = coresCam[cam.tipo];
    const w = (cam.largura / TAM) * res;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [cor, larg, alfa] of [[c2, w * 1.35, 0.35], [c1, w, 0.9]]) {
      ctx.strokeStyle = cor;
      ctx.globalAlpha = alfa;
      ctx.lineWidth = larg;
      ctx.beginPath();
      cam.pts.forEach(([x, z], i) => (i ? ctx.lineTo(px(x), px(z)) : ctx.moveTo(px(x), px(z))));
      ctx.stroke();
    }
    // pedrinhas soltas
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < cam.pts.length - 1; i++) {
      const [ax, az] = cam.pts[i], [bx, bz] = cam.pts[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s < l * 3; s++) {
        const t = rnd();
        const ox = (rnd() - 0.5) * cam.largura, oz = (rnd() - 0.5) * cam.largura;
        ctx.fillStyle = rnd() < 0.5 ? 'rgba(80,60,40,0.5)' : 'rgba(240,230,210,0.5)';
        ctx.fillRect(px(ax + (bx - ax) * t + ox), px(az + (bz - az) * t + oz), 1.5, 1.5);
      }
    }
    ctx.globalAlpha = 1;
  }
  // terra batida ao redor das áreas construídas
  const anel = (x, z, r, cor, a) => {
    const g = ctx.createRadialGradient(px(x), px(z), 0, px(x), px(z), (r / TAM) * res);
    g.addColorStop(0, cor.replace('A', a));
    g.addColorStop(0.7, cor.replace('A', a * 0.6));
    g.addColorStop(1, cor.replace('A', 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, res, res);
  };
  anel(AREAS.mercado.x, AREAS.mercado.z, AREAS.mercado.r + 4, 'rgba(176,140,96,A)', 0.85);
  anel(MORRO.x, MORRO.z, MORRO.topo + 3, 'rgba(150,140,110,A)', 0.4);
  anel(AREAS.segredo.x, AREAS.segredo.z, AREAS.segredo.r + 2, 'rgba(240,244,250,A)', 0.9);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// textura de detalhe repetida (dá grão de perto)
function detalhe() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(128, 128);
  const r = criarAleatorio(3);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 200 + r() * 55;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(220, 220);
  return t;
}

export function criarTerreno() {
  prepararAlturas();
  const seg = 260;
  const geo = new THREE.PlaneGeometry(TAM, TAM, seg, seg);
  geo.rotateX(-Math.PI / 2);
  geo.translate((GRADE.min + GRADE.max) / 2, 0, (GRADE.min + GRADE.max) / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, altura(pos.getX(i), pos.getZ(i)));
  }
  geo.computeVertexNormals();
  // UV já mapeia 0..1 no quadrado inteiro (pintura). uv1 recebe o detalhe.
  const mat = material({ map: pintarChao(), roughness: 0.95, borda: 0.25 });
  const det = detalhe();
  mat.onBeforeCompile = ((orig) => (shader) => {
    orig(shader);
    shader.uniforms.mapaDetalhe = { value: det };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D mapaDetalhe;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= mix(0.86, 1.08, texture2D(mapaDetalhe, vMapUv * 220.0).r);`);
  })(mat.onBeforeCompile);
  mat.customProgramCacheKey = () => 'terreno';
  const malha = new THREE.Mesh(geo, mat);
  malha.receiveShadow = true;
  malha.name = 'terreno';
  return malha;
}
