// Planta da ilha: coordenadas de cada área, caminhos e a função de altura do terreno.
// Norte = -z. Unidade = 1 metro. Nível do mar = 0.
import { fbm, suavizar, lerp, clamp, distSegmento } from '../nucleo/util.js';

export const CHAO = 2.0; // altura do chão das áreas urbanas

export const AREAS = {
  praca:   { nome: 'Praça da Árvore das Fitas', sub: 'o coração da ilha', x: 0, z: 0, r: 22 },
  vila:    { nome: 'Rua das Lapinhas', sub: 'vila brasileira de Natal', x: 48, z: 0 },
  mercado: { nome: 'Mercadinho do Caju', sub: 'feira de Natal', x: 24, z: -44, r: 16 },
  praia:   { nome: 'Praia do Noel de Bermuda', sub: 'natal pé na areia', x: 0, z: 52 },
  bosque:  { nome: 'Bosque dos Vaga-lumes', sub: 'mata encantada', x: -50, z: 2 },
  mirante: { nome: 'Mirante das Estrelas', sub: 'o ponto mais alto', x: -30, z: -60, r: 7 },
  segredo: { nome: 'Jardim da Neve Escondida', sub: 'só quem procura encontra', x: -76, z: -24, r: 11 },
};

export const IGREJA = { x: 0, z: -28, largura: 12, fundo: 13 };
export const LAGOA = { x: -50, z: 14, r: 9, nivel: 1.35 };
export const MORRO = { x: -30, z: -60, raio: 36, altura: 12, topo: 7 };
export const VILA_RUA = { x0: 22, x1: 70, z: 0, largura: 7 };

// caminhos (polilinhas) usados para pintar o chão, achatar o terreno e posicionar lampiões
export const CAMINHOS = [
  { tipo: 'pedra', largura: 4.2, pts: [[19, 0], [24, 0]] },
  { tipo: 'pedra', largura: 3.6, pts: [[0, 19], [0, 31]] },
  { tipo: 'pedra', largura: 3.4, pts: [[13, -15], [18, -24], [22, -31]] },
  { tipo: 'pedra', largura: 3.4, pts: [[0, -19], [0, -21]] },
  { tipo: 'terra', largura: 3.0, pts: [[-19, 3], [-28, 5], [-38, 6], [-46, 4], [-55, 1], [-60, -6], [-60, -15], [-57, -22]] },
  { tipo: 'terra', largura: 2.6, pts: [[-42, 6], [-40, 13], [-38, 20]] }, // contorna a lagoa por fora
  { tipo: 'terra', largura: 2.8, pts: [[-14, -14], [-18, -26], [-16, -36], [-20, -44], [-27, -48], [-30, -54]] },
  { tipo: 'areia', largura: 2.6, pts: [[-36, 30], [-30, 36], [-24, 40]] },
];

// passarela de madeira sobre as dunas
export const PASSARELA = { x: 0, z0: 31, z1: 46, largura: 3 };
export const PIER = { x: 22, z0: 52, z1: 82, largura: 2.6 };

const SUL_PRAIA = 78; // raio da costa ao sul (praia)
function raioCosta(ang) {
  const s = Math.sin(ang); // +1 = sul
  const sulPeso = Math.pow(Math.max(0, s), 1.4);
  const n = fbm(Math.cos(ang) * 2.2 + 10, Math.sin(ang) * 2.2 + 10, 3) - 0.5;
  return lerp(98, SUL_PRAIA, sulPeso) + n * 14 * (1 - sulPeso * 0.7);
}

function pesoPraia(x, z) {
  const ang = Math.atan2(z, x);
  return suavizar(0.45, 0.8, Math.sin(ang)) * suavizar(70, 40, Math.abs(x)) * suavizar(21, 31, z);
}

// altura "real" do terreno (lenta). Use alturaRapida para consultas frequentes.
export function alturaCalculada(x, z) {
  const d = Math.hypot(x, z);
  const ang = Math.atan2(z, x);
  const R = raioCosta(ang);
  const c = d / R;
  const wPraia = pesoPraia(x, z);

  // relevo base: ondulações leves, mais marcadas no bosque
  const noBosque = suavizar(-18, -36, x) * suavizar(-90, -40, z) * suavizar(50, 30, z);
  let h = CHAO + (fbm(x * 0.035, z * 0.035, 4) - 0.5) * (1.4 + noBosque * 1.6);

  // dunas suaves da praia
  h += wPraia * (fbm(x * 0.08 + 3, z * 0.08, 2) - 0.5) * 0.6;

  // morro do mirante (com platô no topo)
  const dm = Math.hypot(x - MORRO.x, z - MORRO.z);
  const tm = suavizar(MORRO.raio, MORRO.topo, dm);
  h += MORRO.altura * Math.pow(tm, 1.15) + (fbm(x * 0.09, z * 0.09, 3) - 0.5) * 1.6 * tm * (1 - suavizar(MORRO.topo + 4, MORRO.topo, dm));

  // áreas planas
  let plano = 0;
  plano = Math.max(plano, suavizar(AREAS.praca.r + 8, AREAS.praca.r, d));
  plano = Math.max(plano, suavizar(AREAS.mercado.r + 8, AREAS.mercado.r, Math.hypot(x - AREAS.mercado.x, z - AREAS.mercado.z)));
  const fx = Math.max(VILA_RUA.x0 - 4 - x, x - (VILA_RUA.x1 + 6), 0);
  const fz = Math.max(Math.abs(z) - 18, 0);
  plano = Math.max(plano, suavizar(8, 0, Math.hypot(fx, fz)));
  const fi = Math.max(Math.abs(x - IGREJA.x) - 10, Math.abs(z - IGREJA.z) - 10, 0);
  plano = Math.max(plano, suavizar(8, 0, fi));
  const dsg = Math.hypot(x - AREAS.segredo.x, z - AREAS.segredo.z);
  plano = Math.max(plano, suavizar(AREAS.segredo.r + 6, AREAS.segredo.r - 2, dsg));
  const dtopo = dm;
  const platoTopo = suavizar(MORRO.topo + 2.5, MORRO.topo - 1, dtopo);
  h = lerp(h, CHAO, plano);
  h = lerp(h, CHAO + MORRO.altura, platoTopo);

  // caminhos suavizam o relevo (sem achatar a subida do morro)
  for (const cam of CAMINHOS) {
    for (let i = 0; i < cam.pts.length - 1; i++) {
      const [ax, az] = cam.pts[i], [bx, bz] = cam.pts[i + 1];
      const ds = distSegmento(x, z, ax, az, bx, bz);
      if (ds < cam.largura + 3) {
        const w = suavizar(cam.largura + 3, cam.largura * 0.5, ds) * 0.5;
        const base = CHAO + MORRO.altura * Math.pow(tm, 1.15);
        h = lerp(h, base, w);
      }
    }
  }

  // lagoa
  const dl = Math.hypot(x - LAGOA.x, z - LAGOA.z);
  h -= 1.9 * suavizar(LAGOA.r + 3, LAGOA.r - 3, dl);

  // borda da ilha: falésias / praia
  const inicio = lerp(0.84, 0.5, wPraia);
  const s = suavizar(inicio, 1.06, c);
  const fundo = lerp(-3.2, -2.2, wPraia);
  h = lerp(h, fundo, s);
  if (c > 1.06) h = fundo - (c - 1.06) * 8;
  return h;
}

// ---- grade pré-calculada para consultas rápidas ----
export const GRADE = { min: -130, max: 130, n: 521 };
const passo = (GRADE.max - GRADE.min) / (GRADE.n - 1);
let alturas = null;

export function prepararAlturas() {
  if (alturas) return alturas;
  const n = GRADE.n;
  alturas = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    const z = GRADE.min + j * passo;
    for (let i = 0; i < n; i++) {
      alturas[j * n + i] = alturaCalculada(GRADE.min + i * passo, z);
    }
  }
  return alturas;
}

export function altura(x, z) {
  const n = GRADE.n;
  const fx = clamp((x - GRADE.min) / passo, 0, n - 1.001);
  const fz = clamp((z - GRADE.min) / passo, 0, n - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz);
  const tx = fx - i, tz = fz - j;
  const a = alturas[j * n + i], b = alturas[j * n + i + 1];
  const c = alturas[(j + 1) * n + i], d = alturas[(j + 1) * n + i + 1];
  return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
}

export function pesoAreia(x, z) {
  const h = altura(x, z);
  return clamp(pesoPraia(x, z) * 1.2 + suavizar(1.0, 0.3, h) * 0.9, 0, 1);
}

// em qual área o ponto está
export function areaEm(x, z) {
  if (Math.hypot(x - AREAS.segredo.x, z - AREAS.segredo.z) < AREAS.segredo.r + 2) return 'segredo';
  if (Math.hypot(x - MORRO.x, z - MORRO.z) < 20 && altura(x, z) > 8) return 'mirante';
  if (Math.hypot(x - AREAS.mercado.x, z - AREAS.mercado.z) < AREAS.mercado.r + 4) return 'mercado';
  if (x > 19 && Math.abs(z) < 22) return 'vila';
  if (z > 27) return 'praia';
  if (x < -22) return 'bosque';
  if (Math.hypot(x, z) < 34) return 'praca';
  if (z < -20 && x < 0) return 'mirante';
  return x > 0 ? 'mercado' : 'bosque';
}
