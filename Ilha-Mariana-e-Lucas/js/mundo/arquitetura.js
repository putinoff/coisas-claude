// Peças de arquitetura: casario colonial, capela com torre de azulejo, coreto com lambrequim,
// barracas de feira, quiosque de sapê, guarda-sóis, bancos, píer e passarela.
// Tudo passa pelo Construtor (vira poucas malhas no fim).
import * as THREE from 'three';
import { COR } from './paleta.js';
import { altura } from './mapa.js';

const verde = 0x2f6b3a;

function vaso(k, x, z, y = 0) {
  k.cilindro(k.mats.liso, COR.terracota, 0.28, 0.2, 0.45, x, y, z, 10);
  k.esfera(k.mats.folha, 0x3d7a46, 0.38, x, y + 0.72, z, 1, 0.9, 1, 8);
  k.esfera(k.mats.folha, 0xd8333f, 0.08, x + 0.15, y + 0.95, z + 0.2, 1, 1, 1, 5);
  k.esfera(k.mats.folha, 0xd8333f, 0.07, x - 0.2, y + 0.85, z + 0.18, 1, 1, 1, 5);
}

// guirlanda tropical: folhagem, fitas vermelhas e um cajuzinho
function guirlanda(k, x, y, z) {
  const t = new THREE.TorusGeometry(0.27, 0.085, 6, 16);
  k.geo(k.mats.folha, 0x2f6b3a, t, x, y, z);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.esfera(k.mats.liso, i % 2 ? 0xd2443a : 0xf0c56a, 0.045, x + Math.cos(a) * 0.27, y + Math.sin(a) * 0.27, z + 0.06, 1, 1, 1, 6);
  }
  k.caixa(k.mats.tecido, 0xb8312b, 0.18, 0.12, 0.04, x, y - 0.34, z + 0.06);
  k.caixa(k.mats.tecido, 0xb8312b, 0.05, 0.25, 0.03, x - 0.05, y - 0.55, z + 0.06, 0.2);
  k.caixa(k.mats.tecido, 0xb8312b, 0.05, 0.25, 0.03, x + 0.05, y - 0.55, z + 0.06, -0.2);
}

function janela(k, x, y, z, cor, opcoes = {}) {
  const { largura = 1.0, alto = 1.45, venezianas = true, arco = false } = opcoes;
  // moldura caiada
  k.caixa(k.mats.liso, COR.cal, largura + 0.3, alto + 0.3, 0.1, x, y - 0.15, z);
  if (arco) k.geo(k.mats.liso, COR.cal, new THREE.CylinderGeometry(largura / 2 + 0.15, largura / 2 + 0.15, 0.1, 14, 1, false, -Math.PI / 2, Math.PI), x, y + alto, z, Math.PI / 2, 0, 0);
  // vidro (acende à noite)
  k.caixa(k.mats.vidro, 0xffcf8a, largura - 0.08, alto - 0.08, 0.05, x, y - 0.11, z + 0.04);
  if (arco) k.geo(k.mats.vidro, 0xffcf8a, new THREE.CylinderGeometry(largura / 2 - 0.04, largura / 2 - 0.04, 0.05, 12, 1, false, -Math.PI / 2, Math.PI), x, y + alto - 0.1, z + 0.04, Math.PI / 2, 0, 0);
  // caixilhos
  k.caixa(k.mats.liso, COR.cal, 0.05, alto - 0.1, 0.07, x, y - 0.1, z + 0.06);
  k.caixa(k.mats.liso, COR.cal, largura - 0.1, 0.05, 0.07, x, y + alto * 0.45, z + 0.06);
  // peitoril
  k.caixa(k.mats.liso, COR.cal, largura + 0.45, 0.1, 0.25, x, y - 0.25, z + 0.08);
  if (venezianas) {
    // venezianas abertas, encostadas na parede dos dois lados
    for (const l of [-1, 1]) {
      const px = x + l * (largura * 0.75 + 0.14);
      k.caixa(k.mats.madeira, cor, largura / 2, alto - 0.05, 0.05, px, y - 0.13, z + 0.09);
      for (let i = 0; i < 6; i++) k.caixa(k.mats.liso, 0x000000, largura / 2 - 0.06, 0.018, 0.02, px, y + 0.05 + i * (alto / 7), z + 0.12);
    }
  }
}

function porta(k, x, z, cor, alto = 2.4, largura = 1.15) {
  k.caixa(k.mats.liso, COR.cal, largura + 0.35, alto + 0.25, 0.1, x, 0, z);
  k.caixa(k.mats.madeira, cor, largura, alto, 0.08, x, 0, z + 0.04);
  k.caixa(k.mats.liso, 0x1d1b1a, 0.02, alto - 0.1, 0.09, x, 0.05, z + 0.05);
  // bandeira (vidro em cima da porta)
  k.caixa(k.mats.vidro, 0xffcf8a, largura - 0.1, 0.32, 0.05, x, alto + 0.02, z + 0.04);
  k.caixa(k.mats.liso, COR.cal, largura + 0.5, 0.12, 0.2, x, alto + 0.36, z + 0.06);
  // degrau
  k.caixa(k.mats.liso, COR.pedraClara, largura + 0.5, 0.14, 0.45, x, -0.06, z + 0.25);
}

/**
 * Casa do casario. Fachada voltada para +z local.
 */
export function casa(k, colisao, luzes, o) {
  const { x, z, rot = 0, w = 6, d = 7, andares = 1, parede, detalhe, platibanda = false, decor = true, rnd = Math.random } = o;
  const y = o.y ?? altura(x, z);
  const h = andares === 2 ? 6.4 : 3.9;
  k.em(x, y, z, rot, () => {
    k.caixa(k.mats.reboco, parede, w, h, d, 0, -0.4, 0);
    // barrado e cunhais
    k.caixa(k.mats.liso, detalhe, w + 0.06, 0.95, d + 0.06, 0, -0.4, 0);
    for (const l of [-1, 1]) k.caixa(k.mats.liso, COR.cal, 0.32, h + 0.4, 0.32, l * (w / 2 - 0.1), -0.4, d / 2 - 0.1);
    // cornija
    k.caixa(k.mats.liso, COR.cal, w + 0.3, 0.25, d + 0.3, 0, h - 0.55, 0);
    if (andares === 2) k.caixa(k.mats.liso, COR.cal, w + 0.12, 0.16, d + 0.12, 0, 3.05, 0);
    const fz = d / 2 + 0.01;
    const corMadeira = detalhe === COR.cal ? 0x2f6b52 : detalhe;
    // térreo: porta + janelas
    const nJ = w >= 6 ? 2 : 1;
    const portaX = nJ === 2 ? 0 : -w / 4;
    porta(k, portaX, fz, corMadeira);
    if (nJ === 2) { janela(k, -w / 3.1, 1.15, fz, corMadeira); janela(k, w / 3.1, 1.15, fz, corMadeira); }
    else janela(k, w / 4, 1.15, fz, corMadeira);
    if (andares === 2) {
      // sobrado: portas-janelas com sacada de ferro
      for (const px of nJ === 2 ? [-w / 3.1, 0, w / 3.1] : [-w / 4, w / 4]) {
        janela(k, px, 3.9, fz, corMadeira, { alto: 1.9, venezianas: true, arco: true });
        k.caixa(k.mats.liso, COR.cal, 1.5, 0.12, 0.7, px, 3.35, fz + 0.3);
        for (let i = 0; i < 7; i++) k.caixa(k.mats.liso, COR.ferro, 0.03, 0.8, 0.03, px - 0.66 + i * 0.22, 3.45, fz + 0.62);
        k.caixa(k.mats.liso, COR.ferro, 1.45, 0.05, 0.06, px, 4.22, fz + 0.62);
        for (const l of [-1, 1]) k.caixa(k.mats.liso, COR.ferro, 0.03, 0.8, 0.6, px + l * 0.72, 3.45, fz + 0.33);
      }
    }
    if (platibanda) {
      // platibanda com frontão recortado e pinhas nas pontas
      k.caixa(k.mats.reboco, parede, w + 0.2, 0.9, 0.3, 0, h - 0.35, d / 2 - 0.05);
      k.caixa(k.mats.liso, COR.cal, w + 0.35, 0.12, 0.4, 0, h + 0.5, d / 2 - 0.05);
      const s = new THREE.Shape();
      s.moveTo(-1.3, 0); s.quadraticCurveTo(-0.6, 0.1, -0.5, 0.55); s.quadraticCurveTo(0, 0.95, 0.5, 0.55); s.quadraticCurveTo(0.6, 0.1, 1.3, 0); s.lineTo(-1.3, 0);
      const fr = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false });
      k.geo(k.mats.reboco, parede, fr, 0, h + 0.6, d / 2 - 0.2);
      for (const l of [-1, 1]) {
        k.cilindro(k.mats.liso, COR.cal, 0.12, 0.16, 0.35, l * (w / 2), h + 0.55, d / 2 - 0.05, 8);
        k.esfera(k.mats.liso, COR.cal, 0.15, l * (w / 2), h + 1.05, d / 2 - 0.05, 1, 1.3, 1, 8);
      }
      k.telhado(COR.telha, w - 0.2, d - 0.6, 1.1, 0, h - 0.4, -0.3, 0, 0.1, parede);
    } else {
      k.telhado(COR.telha, w, d, 1.7, 0, h - 0.3, 0, 0, 0.55, parede);
    }
    if (decor) {
      guirlanda(k, portaX, 2.05, fz + 0.12);
      if (rnd() < 0.7) vaso(k, portaX + 0.95, d / 2 + 0.45);
      if (rnd() < 0.5) vaso(k, portaX - 0.95, d / 2 + 0.45);
    }
  });
  colisao.caixa(x, z, w + 0.1, d + 0.1, rot, { topoCam: y + h + 2 });
  // pisca-pisca no beiral da fachada
  if (luzes) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const loc = (lx, ly, lz) => new THREE.Vector3(x + lx * c + lz * s, y + ly, z - lx * s + lz * c);
    const yb = platibanda ? h + 0.55 : h - 0.35;
    const zb = d / 2 + (platibanda ? 0.25 : 0.75);
    luzes.varal(loc(-w / 2, yb, zb), loc(w / 2, yb, zb), { queda: 0.25, espaco: 0.42 });
  }
  // ponto da porta (para interações) em coordenadas do mundo
  const c = Math.cos(rot), s = Math.sin(rot);
  const px = (w >= 6 ? 0 : -w / 4), pz = d / 2 + 0.9;
  return { porta: new THREE.Vector3(x + px * c + pz * s, y, z - px * s + pz * c), h };
}

/** Capela com torre de azulejo e relógio. Fachada para +z. Retorna peças móveis. */
export function capela(k, colisao, cena, o) {
  const { x, z } = o;
  const y = altura(x, z);
  const W = 9, D = 13, H = 7.4;
  const partes = {};
  k.em(x, y, z, 0, () => {
    // nave
    k.caixa(k.mats.reboco, COR.cal, W, H, D, 0, -0.3, 0);
    k.caixa(k.mats.liso, COR.ocre, W + 0.06, 1.0, D + 0.06, 0, -0.3, 0);
    k.telhado(COR.telha, D + 0.2, W, 2.6, 0, H - 0.3, 0, Math.PI / 2, 0.5, COR.cal);
    // frontispício barroco (fachada em curvas)
    const s = new THREE.Shape();
    const fw = W / 2 + 0.3;
    s.moveTo(-fw, 0); s.lineTo(-fw, H + 0.3);
    s.bezierCurveTo(-fw + 1.0, H + 0.3, -2.6, H + 1.2, -2.2, H + 2.0);
    s.bezierCurveTo(-1.6, H + 2.2, -1.2, H + 3.3, 0, H + 3.6);
    s.bezierCurveTo(1.2, H + 3.3, 1.6, H + 2.2, 2.2, H + 2.0);
    s.bezierCurveTo(2.6, H + 1.2, fw - 1.0, H + 0.3, fw, H + 0.3);
    s.lineTo(fw, 0); s.lineTo(-fw, 0);
    const fr = new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false, curveSegments: 10 });
    k.geo(k.mats.reboco, COR.cal, fr, 0, -0.3, D / 2 - 0.4);
    // cimalha amarela acompanhando a curva
    const borda = new THREE.ExtrudeGeometry(s, { depth: 0.15, bevelEnabled: false, curveSegments: 10 });
    k.geo(k.mats.liso, COR.ocre, borda, 0, -0.18, D / 2 + 0.26, 0, 0, 0, new THREE.Vector3(1.02, 1.015, 1));
    k.geo(k.mats.reboco, COR.cal, new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false, curveSegments: 10 }), 0, -0.3, D / 2 + 0.33, 0, 0, 0, new THREE.Vector3(0.96, 0.975, 1));
    // pilastras ocre
    for (const px of [-fw + 0.3, -1.9, 1.9, fw - 0.3]) k.caixa(k.mats.liso, COR.ocre, 0.5, H + 0.2, 0.25, px, -0.3, D / 2 + 0.45);
    k.caixa(k.mats.liso, COR.ocre, W + 0.8, 0.3, 0.5, 0, H - 0.25, D / 2 + 0.4);
    // portada em arco, porta azul-anil
    k.caixa(k.mats.liso, COR.ocre, 2.6, 3.6, 0.3, 0, -0.3, D / 2 + 0.45);
    k.geo(k.mats.liso, COR.ocre, new THREE.CylinderGeometry(1.3, 1.3, 0.3, 18, 1, false, -Math.PI / 2, Math.PI), 0, 3.3, D / 2 + 0.6, Math.PI / 2, 0, 0);
    k.caixa(k.mats.madeira, COR.anil, 2.0, 3.4, 0.12, 0, -0.3, D / 2 + 0.6);
    k.geo(k.mats.madeira, COR.anil, new THREE.CylinderGeometry(1.0, 1.0, 0.12, 16, 1, false, -Math.PI / 2, Math.PI), 0, 3.1, D / 2 + 0.66, Math.PI / 2, 0, 0);
    k.caixa(k.mats.liso, 0x1d1b1a, 0.03, 3.3, 0.14, 0, -0.25, D / 2 + 0.62);
    // janelas do coro e óculo
    for (const l of [-1, 1]) janela(k, l * 3.1, 4.3, D / 2 + 0.6, COR.anil, { largura: 0.9, alto: 1.6, arco: true, venezianas: false });
    k.geo(k.mats.liso, COR.ocre, new THREE.TorusGeometry(0.62, 0.12, 8, 24), 0, H + 1.5, D / 2 + 0.55);
    k.geo(k.mats.vidro, 0xffcf8a, new THREE.CircleGeometry(0.55, 20), 0, H + 1.5, D / 2 + 0.5);
    // cruz no topo
    k.caixa(k.mats.liso, COR.ocre, 0.14, 1.2, 0.14, 0, H + 3.25, D / 2 - 0.05);
    k.caixa(k.mats.liso, COR.ocre, 0.7, 0.14, 0.14, 0, H + 4.0, D / 2 - 0.05);
    // escadaria
    for (let i = 0; i < 3; i++) k.caixa(k.mats.liso, COR.pedraClara, 4.4 - i * 0.5, 0.16, 1.4 - i * 0.35, 0, -0.3 + i * 0.16, D / 2 + 1.2 - i * 0.17);

    // torre sineira (à direita)
    const tx = W / 2 + 1.6, tz = D / 2 - 1.8, TW = 3.0, TH = 12.6;
    k.caixa(k.mats.reboco, COR.cal, TW, TH, TW, tx, -0.3, tz);
    k.caixa(k.mats.liso, COR.ocre, TW + 0.06, 1.0, TW + 0.06, tx, -0.3, tz);
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.caixa(k.mats.liso, COR.ocre, 0.3, TH, 0.3, tx + lx * (TW / 2 - 0.1), -0.3, tz + lz * (TW / 2 - 0.1));
    for (const hh of [4.2, 8.4, TH - 0.4]) k.caixa(k.mats.liso, COR.ocre, TW + 0.35, 0.28, TW + 0.35, tx, hh - 0.3, tz);
    // aberturas do sino (frente e lados)
    for (const [ox, oz, r] of [[0, TW / 2 + 0.01, 0], [TW / 2 + 0.01, 0, Math.PI / 2], [-TW / 2 - 0.01, 0, -Math.PI / 2], [0, -TW / 2 - 0.01, Math.PI]]) {
      k.em(tx + ox, 9.0, tz + oz, r, () => {
        k.caixa(k.mats.liso, 0x2a2420, 1.3, 1.9, 0.05, 0, 0, 0);
        k.geo(k.mats.liso, 0x2a2420, new THREE.CircleGeometry(0.65, 14, 0, Math.PI), 0, 1.9, 0.03);
      });
    }
    // coruchéu de azulejo azul e branco
    k.piramide(k.mats.azulejo, 0xffffff, 2.3, 3.8, tx, TH - 0.15, tz, 4);
    k.esfera(k.mats.liso, COR.ocre, 0.25, tx, TH + 3.75, tz, 1, 1, 1, 8);
    k.caixa(k.mats.liso, COR.ocre, 0.1, 0.9, 0.1, tx, TH + 3.9, tz);
    k.caixa(k.mats.liso, COR.ocre, 0.5, 0.1, 0.1, tx, TH + 4.45, tz);
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      k.cilindro(k.mats.liso, COR.cal, 0.1, 0.14, 0.4, tx + lx * 1.45, TH - 0.15, tz + lz * 1.45, 8);
      k.esfera(k.mats.liso, COR.ocre, 0.14, tx + lx * 1.45, TH + 0.4, tz + lz * 1.45, 1, 1.4, 1, 8);
    }
    partes.relogio = { x: x + tx, y: y + 6.4, z: z + tz + TW / 2 + 0.12 };
    partes.sino = { x: x + tx, y: y + 9.6, z: z + tz };
    partes.corda = { x: x + tx, z: z + tz + TW / 2 + 0.7 };
  });
  colisao.caixa(x, z, W + 0.8, D + 0.8, 0, { topoCam: y + H + 3.8 });
  colisao.caixa(x + W / 2 + 1.6, z + D / 2 - 1.8, 3.2, 3.2, 0, { topoCam: y + 17 });
  // degraus da escadaria: dá para subir até a porta (antes eram um bloco sólido)
  for (let i = 0; i < 3; i++) {
    const lw = (4.4 - i * 0.5) / 2, lz = (1.4 - i * 0.35) / 2, cz = z + D / 2 + 1.2 - i * 0.17;
    colisao.plataforma(x - lw, x + lw, cz - lz, cz + lz, y - 0.3 + (i + 1) * 0.16);
  }
  partes.porta = { x, y, z: z + D / 2 + 1.5 };
  return partes;
}

/** Coreto octogonal com lambrequim de madeira rendada. */
export function coreto(k, colisao, luzes, o) {
  const { x, z } = o;
  const y = altura(x, z);
  const R = 3.6, alt = 1.0, colH = 3.1;
  k.em(x, y, z, 0, () => {
    k.cilindro(k.mats.liso, COR.pedraClara, R + 0.15, R + 0.3, alt, 0, -0.2, 0, 8);
    k.cilindro(k.mats.azulejo, 0xffffff, R + 0.32, R + 0.32, 0.45, 0, 0.1, 0, 8, true);
    k.cilindro(k.mats.madeira, COR.madeiraClara, R, R, 0.1, 0, alt - 0.2, 0, 8);
    for (let i = 0; i < 4; i++) k.caixa(k.mats.liso, COR.pedraClara, 1.8, 0.22, 0.5, 0, -0.2 + i * 0.22, R + 1.4 - i * 0.4);
    const topo = alt - 0.1;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const cx = Math.cos(a) * (R - 0.25), cz = Math.sin(a) * (R - 0.25);
      k.cilindro(k.mats.liso, COR.turquesa, 0.07, 0.09, colH, cx, topo, cz, 8);
      k.cilindro(k.mats.liso, COR.turquesa, 0.15, 0.15, 0.12, cx, topo, cz, 8);
      // grade entre colunas (menos na escada)
      const a2 = ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8;
      const ex = Math.cos(a2) * (R - 0.25), ez = Math.sin(a2) * (R - 0.25);
      const mx = (cx + ex) / 2, mz = (cz + ez) / 2;
      if (Math.abs(Math.atan2(mz, mx) - Math.PI / 2) < 0.3) continue;
      const comp = Math.hypot(ex - cx, ez - cz);
      const rot = -Math.atan2(ez - cz, ex - cx);
      k.caixa(k.mats.liso, COR.cal, comp, 0.06, 0.08, mx, topo + 0.85, mz, rot);
      k.caixa(k.mats.liso, COR.cal, comp, 0.05, 0.06, mx, topo + 0.15, mz, rot);
      for (let b = 1; b < 7; b++) {
        const t = b / 7;
        k.caixa(k.mats.liso, COR.cal, 0.04, 0.7, 0.04, cx + (ex - cx) * t, topo + 0.15, cz + (ez - cz) * t);
      }
    }
    // telhado + lambrequim (renda de madeira)
    const tb = topo + colH;
    k.piramide(k.mats.liso, COR.turquesa, R + 0.7, 2.0, 0, tb, 0, 8, Math.PI / 8);
    k.cilindro(k.mats.liso, COR.cal, R + 0.6, R + 0.6, 0.16, 0, tb - 0.06, 0, 8);
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const r = R + 0.52;
      const g = new THREE.ConeGeometry(0.13, 0.32, 3);
      g.rotateX(Math.PI);
      k.geo(k.mats.liso, COR.cal, g, Math.cos(a) * r, tb - 0.2, Math.sin(a) * r, 0, -a, 0);
    }
    k.cilindro(k.mats.liso, COR.ouro, 0.05, 0.08, 0.7, 0, tb + 2.0, 0, 6);
    k.esfera(k.mats.liso, COR.ouro, 0.16, 0, tb + 2.75, 0, 1, 1, 1, 8);
  });
  colisao.circulo(x, z, R + 0.1, { coreto: true, topoCam: y + 6.4 });
  // a escada fica livre: o círculo do coreto é desativado só para subir (tratado no mundo)
  if (luzes) {
    const tb = y + alt - 0.1 + colH - 0.15;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8, b = ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8;
      const r = R + 0.45;
      luzes.varal(new THREE.Vector3(x + Math.cos(a) * r, tb, z + Math.sin(a) * r), new THREE.Vector3(x + Math.cos(b) * r, tb, z + Math.sin(b) * r), { queda: 0.3, espaco: 0.35 });
    }
  }
  return { piso: y + alt - 0.1, R };
}

/** banco de praça: madeira com pés de ferro; frente para +z local */
export function banco(k, colisao, x, z, rot, cor = COR.madeira, encosto = 'madeira') {
  const y = altura(x, z);
  k.em(x, y, z, rot, () => {
    for (const l of [-0.75, 0.75]) {
      k.caixa(k.mats.liso, COR.ferro, 0.08, 0.45, 0.5, l, 0, 0);
      k.caixa(k.mats.liso, COR.ferro, 0.08, 0.55, 0.08, l, 0.4, -0.22);
    }
    for (let i = 0; i < 3; i++) k.caixa(k.mats.madeira, cor, 1.8, 0.06, 0.15, 0, 0.45, -0.17 + i * 0.17);
    if (encosto === 'azulejo') k.caixa(k.mats.azulejo, 0xffffff, 1.8, 0.55, 0.08, 0, 0.55, -0.27);
    else for (let i = 0; i < 2; i++) k.caixa(k.mats.madeira, cor, 1.8, 0.12, 0.05, 0, 0.62 + i * 0.2, -0.27);
  });
  colisao.caixa(x, z, 1.9, 0.6, rot, { topo: y + 0.9 });
  const c = Math.cos(rot), s = Math.sin(rot);
  return {
    x, z, rot, y: y + 0.47,
    assentos: [-0.42, 0.42].map((l) => ({ x: x + l * c + 0.05 * s, z: z - l * s + 0.05 * c })),
  };
}

/** barraca de feira com toldo listrado */
export function barraca(k, colisao, x, z, rot, mat, produtos = []) {
  const y = altura(x, z);
  k.em(x, y, z, rot, () => {
    k.caixa(k.mats.madeira, COR.madeiraClara, 2.6, 0.95, 1.0, 0, 0, 0.1);
    k.caixa(k.mats.madeira, COR.madeira, 2.8, 0.08, 1.15, 0, 0.95, 0.1);
    for (const [lx, lz] of [[-1.3, -0.5], [1.3, -0.5], [-1.3, 0.75], [1.3, 0.75]]) k.caixa(k.mats.madeira, COR.madeiraEscura, 0.1, 2.5, 0.1, lx, 0, lz);
    // toldo inclinado
    k.geo(mat, 0xffffff, new THREE.PlaneGeometry(3.0, 1.9, 1, 1), 0, 2.45, 0.2, -Math.PI / 2 + 0.32, 0, 0);
    // babado do toldo
    for (let i = 0; i < 9; i++) k.geo(mat, 0xffffff, new THREE.CircleGeometry(0.17, 8, Math.PI, Math.PI), -1.33 + i * 0.333, 2.18, 1.1);
    for (const p of produtos) p(k);
  });
  colisao.caixa(x, z, 2.8, 1.4, rot, { topoCam: y + 2.8 });
  const c = Math.cos(rot), s = Math.sin(rot);
  return { frente: new THREE.Vector3(x + 1.3 * s, y, z + 1.3 * c), y };
}

/** quiosque de praia com teto de sapê (palha) */
export function quiosque(k, colisao, x, z) {
  const y = altura(x, z);
  k.em(x, y, z, 0, () => {
    k.cilindro(k.mats.madeira, COR.madeiraClara, 1.6, 1.6, 1.0, 0, 0, 0, 12);
    k.cilindro(k.mats.madeira, COR.madeira, 1.75, 1.75, 0.1, 0, 1.0, 0, 12);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      k.cilindro(k.mats.madeira, COR.madeiraEscura, 0.08, 0.09, 2.8, Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9, 6);
    }
    k.piramide(k.mats.palha, 0xffffff, 3.3, 1.8, 0, 2.7, 0, 12, 0);
    k.cilindro(k.mats.palha, 0xe8d090, 3.25, 3.35, 0.3, 0, 2.55, 0, 12, true);
  });
  colisao.circulo(x, z, 2.0, { topoCam: y + 4.6 });
  return { y };
}

export function guardaSol(k, colisao, x, z, mat, inclina = 0.15) {
  const y = altura(x, z);
  k.em(x, y, z, Math.random() * 6, () => {
    k.cilindro(k.mats.liso, 0xf3ead8, 0.035, 0.035, 2.4, 0, -0.2, 0, 6);
    k.geo(mat, 0xffffff, new THREE.ConeGeometry(1.5, 0.55, 10, 1, true), 0, 2.25, 0, inclina, 0, 0);
    // canga estendida ao lado
    k.geo(k.mats.chita, 0xffffff, new THREE.PlaneGeometry(1.0, 1.8), 1.2, 0.04, 0.4, -Math.PI / 2, 0, 0.3);
  });
  colisao.circulo(x, z, 0.15);
}

export function cadeiraPraia(k, x, z, rot, mat) {
  const y = altura(x, z);
  k.em(x, y, z, rot, () => {
    k.geo(mat, 0xffffff, new THREE.PlaneGeometry(0.6, 1.0), 0, 0.35, 0, -Math.PI / 2 + 0.15, 0, 0);
    k.geo(mat, 0xffffff, new THREE.PlaneGeometry(0.6, 0.8), 0, 0.65, -0.6, -0.6, 0, 0);
    for (const l of [-0.32, 0.32]) k.caixa(k.mats.madeira, COR.madeiraClara, 0.04, 0.04, 1.3, l, 0.25, -0.2, 0);
  });
}

/** píer de madeira sobre palafitas */
export function pier(k, colisao, P) {
  const { x, z0, z1, largura } = P;
  const yTopo = 0.75;
  k.caixa(k.mats.madeira, COR.madeiraClara, largura, 0.14, z1 - z0, x, yTopo, (z0 + z1) / 2);
  for (let zz = z0 + 1; zz < z1; zz += 2.5) {
    for (const l of [-1, 1]) {
      k.cilindro(k.mats.madeira, COR.madeiraEscura, 0.1, 0.12, 3.2, x + l * (largura / 2 - 0.1), -2.4, zz, 6);
      k.cilindro(k.mats.madeira, COR.madeiraEscura, 0.05, 0.05, 0.9, x + l * (largura / 2 - 0.05), yTopo + 0.1, zz, 5);
    }
  }
  for (const l of [-1, 1]) k.caixa(k.mats.madeira, COR.madeira, 0.06, 0.06, z1 - 0.5 - z0, x + l * (largura / 2 - 0.05), yTopo + 0.95, (z0 + z1 - 0.5) / 2);
  // plataforma no fim (5 m × 4 m) com guarda-corpo no contorno
  const dz0 = z1 - 0.5, dz1 = z1 + 3.5, dx = 2.5;
  k.caixa(k.mats.madeira, COR.madeiraClara, dx * 2, 0.14, dz1 - dz0, x, yTopo, (dz0 + dz1) / 2);
  const corrimao = (ax, az, bx, bz) => {
    const comp = Math.hypot(bx - ax, bz - az), rot = Math.atan2(bx - ax, bz - az);
    k.caixa(k.mats.madeira, COR.madeira, 0.06, 0.06, comp, (ax + bx) / 2, yTopo + 0.95, (az + bz) / 2, rot);
    const n = Math.max(1, Math.round(comp / 1.2));
    for (let i = 0; i <= n; i++) k.cilindro(k.mats.madeira, COR.madeiraEscura, 0.05, 0.05, 0.9, ax + (bx - ax) * (i / n), yTopo + 0.1, az + (bz - az) * (i / n), 5);
    colisao.caixa((ax + bx) / 2, (az + bz) / 2, 0.2, comp + 0.1, rot, { pier: true, topo: yTopo + 1.0 });
  };
  corrimao(x - dx, dz0, x - dx, dz1);
  corrimao(x + dx, dz0, x + dx, dz1);
  corrimao(x - dx, dz1, x + dx, dz1);
  corrimao(x - dx, dz0, x - largura / 2, dz0);
  corrimao(x + largura / 2, dz0, x + dx, dz0);
  // laterais do trecho estreito: terminam onde o deque começa
  for (const l of [-1, 1]) {
    colisao.caixa(x + l * (largura / 2 + 0.1), (z0 + dz0) / 2, 0.2, dz0 - z0, 0, { pier: true, topo: yTopo + 1.0 });
  }
  return yTopo + 0.07;
}

export function passarela(k, P) {
  const { x, z0, z1, largura } = P;
  const n = Math.ceil((z1 - z0) / 0.5);
  for (let i = 0; i < n; i++) {
    const zz = z0 + i * 0.5 + 0.25;
    const y = Math.max(altura(x, zz), altura(x - 1, zz), altura(x + 1, zz)) + 0.12;
    k.caixa(k.mats.madeira, i % 3 ? COR.madeiraClara : COR.madeira, largura, 0.08, 0.45, x, y, zz);
  }
  for (const l of [-1, 1]) for (let zz = z0; zz < z1; zz += 3) {
    const y = altura(x + l * largura / 2, zz);
    k.cilindro(k.mats.madeira, COR.madeiraEscura, 0.06, 0.06, 0.9, x + l * (largura / 2 + 0.05), y, zz, 5);
  }
}

// placas pintadas (cada uma é uma malha própria, por causa da textura com texto)
export function placa(cena, textura, x, y, z, rot, w = 2.2, h = 0.55, material) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material || new THREE.MeshStandardMaterial({ map: textura, roughness: 0.8 }));
  m.position.set(x, y, z);
  m.rotation.y = rot;
  cena.add(m);
  return m;
}

export { verde, vaso, guirlanda, janela, porta };
