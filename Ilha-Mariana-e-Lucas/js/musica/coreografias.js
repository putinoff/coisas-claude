// As 10 coreografias da aba de músicas.
// Cada dança é organizada em FRASES de 8 batidas (2 compassos). Em cada frase toca um passo,
// escolhido pelo nível de energia do trecho (0 calmo, 1 médio, 2 refrão). Os passos são funções
// puras de u (posição em batidas dentro da frase) — nada depende do FPS nem de estado acumulado.
// Entre frases há uma mistura suave de meia batida; o animador ainda filtra a pose (taxa 18).
// Convenções das juntas: as mesmas de personagens/poses.js (o braço esquerdo é a referência;
// o direito é espelhado: y e z trocam de sinal).
import { poseVazia, JUNTAS } from '../personagens/poses.js';

const TAU = Math.PI * 2, PI = Math.PI;
const { sin, cos, max, min, abs, exp, pow } = Math;

// ---------------- curvas de tempo ----------------
const fr = (x) => x - Math.floor(x);
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lerp = (a, b, k) => a + (b - a) * k;
// 1 dentro de [a, b] com rampas suaves de r batidas
const janela = (u, a, b, r = 0.5) => sm((u - a) / r) * (1 - sm((u - b + r) / r));
// mergulho: 1 exatamente na batida, 0 entre batidas (curva suave)
const mergulho = (u, k = 1.6) => pow(0.5 + 0.5 * cos(TAU * u), k);
// acento: sobe pouco antes da batida e decai depois (golpes, estalos)
const acento = (u, decai = 5, sobe = 0.12) => {
  const x = fr(u + sobe);
  return x < sobe ? sm(x / sobe) : exp(-decai * (x - sobe));
};
const onda = (u, per = 2, fase = 0) => sin(TAU * (u / per + fase));
// acento só nas batidas ímpares (2 e 4), com a mesma subida suave
const acentoImpar = (u, decai = 5) => acento((u - 1) / 2, decai * 2, 0.06);
// "afia" uma onda sem quinas: transições rápidas, mas contínuas
const afiar = (s, k = 2.2) => Math.tanh(k * s) / Math.tanh(k);
// ida e volta sem salto: vai de 0 a 1 em k do ciclo e volta suave no resto
const vaiVolta = (x, k = 0.75) => { const f = fr(x); return f < k ? sm(f / k) : 1 - sm((f - k) / (1 - k)); };
// rampa 0→1 entre a e b (suave)
const entre = (u, a, b) => sm((u - a) / (b - a));
// giro completo suave entre a e b (0 → 2π)
const giro = (u, a, b) => TAU * sm((u - a) / (b - a));

// ---------------- braços (pose do braço esquerdo; o direito é espelhado) ----------------
const B = {
  solto:    { o: [0.05, 0, 0.14], c: [-0.3, 0, 0] },
  cintura:  { o: [1.57, -0.82, 1.57], c: [-1.9, 0, 0] }, // ângulos Euler de "abduzir + girar no eixo do braço"
  peito:    { o: [-0.4, -0.95, 0.08], c: [-2.15, 0, 0] },
  reza:     { o: [-0.8, -0.6, 0.04], c: [-1.75, 0, 0] },
  suplica:  { o: [-1.15, -0.45, 0.05], c: [-0.95, 0, 0] },
  cima:     { o: [-0.15, 0, 2.75], c: [-0.25, 0, 0] },
  vCima:    { o: [-0.35, 0, 2.3], c: [-0.12, 0, 0] },
  aberto:   { o: [0, 0, 1.45], c: [-0.15, 0, 0] },
  abertoBx: { o: [0.05, 0, 0.85], c: [-0.2, 0, 0] },
  frente:   { o: [-1.45, 0, 0.12], c: [-0.15, 0, 0] },
  diagonal: { o: [-2.25, 0, 0.4], c: [-0.12, 0, 0] },
  apontar:  { o: [-1.5, -0.15, 0.02], c: [-0.04, 0, 0] },
  nuca:     { o: [-0.5, 0, 2.35], c: [-2.3, 0, 0] },
  rosto:    { o: [-1.0, -0.55, 0.45], c: [-2.45, 0, 0] },
  cruzado:  { o: [-0.6, -1.05, 0.06], c: [-1.95, 0, 0] },
  punho:    { o: [-0.45, 0, 2.15], c: [-1.35, 0, 0] },
  dobrado:  { o: [-0.25, 0, 0.18], c: [-1.45, 0, 0] },
  estalo:   { o: [-0.55, -0.2, 0.35], c: [-1.9, 0, 0] },
  bater:    { o: [-0.15, 0, 0.3], c: [-2.0, 0, 0] },
  baixoFr:  { o: [-0.55, 0, 0.18], c: [-0.35, 0, 0] },
  xCima:    { o: [-0.4, -0.35, 2.45], c: [-0.5, 0, 0] },
};
function mixB(a, b, k) {
  return { o: a.o.map((v, i) => lerp(v, b.o[i], k)), c: a.c.map((v, i) => lerp(v, b.c[i], k)) };
}
function braco(p, lado, b, k = 1) {
  if (k < 1) b = mixB(B.solto, b, k);
  if (lado === 'E') { p.ombroE = [...b.o]; p.cotoveloE = [...b.c]; }
  else { p.ombroD = [b.o[0], -b.o[1], -b.o[2]]; p.cotoveloD = [b.c[0], -b.c[1], -b.c[2]]; }
}
// soma um deslocamento ao braço (convenção do esquerdo)
function mexerBraco(p, lado, d = [0, 0, 0], dc = 0) {
  if (lado === 'E') { p.ombroE[0] += d[0]; p.ombroE[1] += d[1]; p.ombroE[2] += d[2]; p.cotoveloE[0] += dc; }
  else { p.ombroD[0] += d[0]; p.ombroD[1] -= d[1]; p.ombroD[2] -= d[2]; p.cotoveloD[0] += dc; }
}

// ---------------- corpo ----------------
function base(p, abertura = 0.07) {
  p.coxaE[2] = abertura; p.coxaD[2] = -abertura;
  p.peE[2] = -abertura; p.peD[2] = abertura;
  dobrar(p, 0.1, 0.1);
  braco(p, 'E', B.solto); braco(p, 'D', B.solto);
}
// dobra os joelhos mantendo os pés apoiados (o aterramento baixa o quadril)
function dobrar(p, dE, dD = dE) {
  p.coxaE[0] -= dE * 0.55; p.joelhoE[0] += dE; p.peE[0] -= dE * 0.45;
  p.coxaD[0] -= dD * 0.55; p.joelhoD[0] += dD; p.peD[0] -= dD * 0.45;
  p.tronco[0] += (dE + dD) * 0.06;
}
// transfere o peso: s = +1 (perna esquerda), -1 (direita). A perna livre dobra.
function peso(p, s, A = 1) {
  const x = s * 0.06 * A, rolo = s * 0.09 * A;
  p.x += x;
  p.quadril[2] += rolo;
  const comp = -x / 0.69 - rolo;
  p.coxaE[2] += comp; p.coxaD[2] += comp;
  p.peE[2] -= comp; p.peD[2] -= comp;
  p.tronco[2] -= rolo * 0.9;
  p.cabeca[2] -= rolo * 0.3;
  dobrar(p, max(0, -s) * 0.22 * A, max(0, s) * 0.22 * A);
}
// levanta um pé (marcha, pisada, joelho alto)
function levantar(p, lado, k) {
  p['coxa' + lado][0] -= k * 0.95;
  p['joelho' + lado][0] += k * 1.75;
  p['pe' + lado][0] += k * 0.25;
}
function ponta(p, k) { p.peE[0] += k; p.peD[0] += k; } // na ponta dos pés: o aterramento sobe o corpo
function sim(p, a) { p.pescoco[0] += a * 0.55; p.cabeca[0] += a; } // aceno de cabeça
function inclinar(p, a) { p.pescoco[2] += a * 0.4; p.cabeca[2] += a; }
function virarCabeca(p, a) { p.pescoco[1] += a * 0.4; p.cabeca[1] += a; }
// onda do corpo: quadril → peito → pescoço → cabeça, com atraso entre as partes
function ondaCorpo(p, u, A = 1, per = 2) {
  const w = (d) => sin(TAU * (u / per) - d);
  p.tronco[0] += A * 0.16 * w(0);
  p.pescoco[0] += A * 0.12 * w(0.9);
  p.cabeca[0] += A * 0.12 * w(1.8);
  dobrar(p, A * 0.18 * (0.5 + 0.5 * w(-0.9)));
}
// círculo de quadril (sem afundar: só rolagem e deslocamento lateral)
function circuloQuadril(p, u, A = 1, per = 2) {
  const a = TAU * u / per;
  p.x += sin(a) * 0.055 * A;
  p.quadril[2] += sin(a) * 0.1 * A;
  p.quadril[1] += cos(a) * 0.12 * A;
  const comp = -(sin(a) * 0.055 * A) / 0.69 - sin(a) * 0.1 * A;
  p.coxaE[2] += comp; p.coxaD[2] += comp;
  p.tronco[2] -= sin(a) * 0.1 * A;
  p.tronco[1] -= cos(a) * 0.1 * A;
  dobrar(p, 0.08 * A * (1 + cos(a)) * 0.5, 0.08 * A * (1 - cos(a)) * 0.5);
}
// salto pequeno (y > 0 é somado depois do aterramento)
function pulinho(p, u, h = 0.08) {
  const x = fr(u);
  p.y += h * sin(PI * min(1, x / 0.55)) * (x < 0.55 ? 1 : 0);
  dobrar(p, 0.35 * mergulho(u, 3));
}

// ---------------- as 10 danças ----------------
// bpm: pulso preferido da dança (escolhe metade/dobro do mapa da música, nunca sincroniza sozinho)
export const COREOGRAFIAS = {
  // 1. Church — alternativo/R&B escuro, sensual e lento: ondas de corpo, prece, asas que se abrem.
  church: {
    nome: 'Prece no escuro', bpm: 70,
    espera(p, u) { base(p); peso(p, onda(u, 4) * 0.6); sim(p, 0.12); p.olhos = 1; braco(p, 'E', B.reza, 0.6); braco(p, 'D', B.reza, 0.6); },
    final(p) { base(p); braco(p, 'E', B.reza); braco(p, 'D', B.reza); sim(p, 0.25); p.olhos = 1; },
    niveis: [
      [{ nome: 'Prece', f(p, u, c) {
        base(p, 0.09);
        ondaCorpo(p, u, 0.9 + 0.3 * c.e, 2);
        peso(p, onda(u, 4) * 0.7);
        const abre = janela(u, 4, 8, 1.2);
        braco(p, 'E', mixB(B.reza, B.abertoBx, abre)); braco(p, 'D', mixB(B.reza, B.abertoBx, abre));
        sim(p, 0.18 * (1 - abre) - 0.12 * abre);
        p.olhos = 1 - abre;
      } }],
      [{ nome: 'Ombro lento', f(p, u, c) {
        base(p, 0.1);
        circuloQuadril(p, u, 1 + 0.3 * c.e, 2);
        dobrar(p, 0.12 * mergulho(u));
        braco(p, 'E', B.cintura);
        // mão desliza da nuca até o quadril em 4 batidas
        const d = vaiVolta(u / 4);
        braco(p, 'D', d < 0.5 ? mixB(B.nuca, B.peito, d * 2) : mixB(B.peito, B.cintura, d * 2 - 1));
        mexerBraco(p, 'E', [0.25 * onda(u, 2), 0, 0]);
        inclinar(p, 0.15 * onda(u, 4));
      } }, { nome: 'Olhar por cima do ombro', f(p, u) {
        base(p, 0.1);
        peso(p, 0.8);
        const t = janela(u, 0.5, 6, 1.5);
        p.tronco[1] += 0.45 * t; p.quadril[1] += 0.12 * t;
        virarCabeca(p, 0.5 * t);
        braco(p, 'D', mixB(B.solto, B.rosto, t)); braco(p, 'E', B.cintura);
        dobrar(p, 0.1 * mergulho(u));
        ondaCorpo(p, u, 0.5 * (1 - t), 2);
      } }],
      [{ nome: 'Asas', f(p, u, c) {
        base(p, 0.12);
        const sobe = entre(u, 0, 2) * (1 - entre(u, 4.5, 7.5));
        braco(p, 'E', mixB(B.solto, B.vCima, sobe)); braco(p, 'D', mixB(B.solto, B.vCima, sobe));
        p.tronco[0] -= 0.12 * sobe; sim(p, -0.25 * sobe);
        dobrar(p, (0.18 + 0.12 * c.e) * mergulho(u));
        p.giro = giro(u, 4.3, 7.6);
        ondaCorpo(p, u, 0.6, 2);
      } }, { nome: 'Queda', f(p, u, c) {
        base(p, 0.14);
        const q = fr(u / 4) * 4; // a cada 4 batidas
        const baixo = q < 1 ? sm(q) : 1 - entre(q, 1, 3);
        dobrar(p, 0.75 * baixo);
        p.tronco[0] += 0.3 * baixo; sim(p, 0.35 * baixo);
        braco(p, 'E', mixB(B.vCima, B.cruzado, baixo)); braco(p, 'D', mixB(B.vCima, B.cruzado, baixo));
        ondaCorpo(p, u, (1 - baixo) * (0.8 + 0.3 * c.e), 1);
      } }],
    ],
  },

  // 2. Angel — trip-hop hipnótico: dança no pulso real, mas cada gesto dura 2 tempos (sensação de
  //    meio-tempo), olhos fechados, braços como água, asas no clímax.
  angel: {
    nome: 'Transe do anjo', bpm: 107,
    espera(p, u) { base(p); sim(p, 0.06 + 0.05 * mergulho(u / 2)); p.olhos = 1; peso(p, onda(u, 16) * 0.4); },
    final(p) { base(p); sim(p, 0.3); p.olhos = 1; },
    niveis: [
      [{ nome: 'Transe', f(p, u) {
        base(p);
        p.olhos = 1;
        sim(p, 0.05 + 0.13 * mergulho(u / 2, 2));
        peso(p, onda(u, 8) * 0.6);
        // braços boiando como debaixo d'água
        braco(p, 'E', mixB(B.solto, B.abertoBx, 0.5 + 0.5 * onda(u, 8)));
        braco(p, 'D', mixB(B.solto, B.abertoBx, 0.5 + 0.5 * onda(u, 8, 0.5)));
        mexerBraco(p, 'E', [-0.2 * onda(u, 4, 0.25), 0, 0], -0.3);
        mexerBraco(p, 'D', [-0.2 * onda(u, 4, 0.75), 0, 0], -0.3);
        dobrar(p, 0.08 * mergulho(u / 2));
      } }],
      [{ nome: 'Correnteza', f(p, u, c) {
        base(p, 0.1);
        p.olhos = 0.5;
        const lado = onda(u, 8); // um braço de cada vez
        const kE = max(0, lado), kD = max(0, -lado);
        braco(p, 'E', mixB(B.solto, B.aberto, kE)); braco(p, 'D', mixB(B.solto, B.aberto, kD));
        mexerBraco(p, 'E', [0, 0, 0], -0.9 * kE * (1 - kE)); mexerBraco(p, 'D', [0, 0, 0], -0.9 * kD * (1 - kD));
        p.tronco[1] += 0.25 * lado; p.tronco[2] -= 0.08 * lado;
        dobrar(p, (0.15 + 0.1 * c.e) * mergulho(u / 2));
        sim(p, 0.1 * mergulho(u / 2));
      } }],
      [{ nome: 'Anjo caído', f(p, u, c) {
        base(p, 0.13);
        const asas = entre(u, 0, 3.5) * (1 - entre(u, 4, 5));
        braco(p, 'E', mixB(B.solto, B.vCima, asas)); braco(p, 'D', mixB(B.solto, B.vCima, asas));
        p.tronco[0] -= 0.15 * asas; sim(p, -0.35 * asas);
        // segunda metade: golpes pesados a cada 2 tempos + giro lento
        const golpe = entre(u, 4, 4.5) * acento(u / 2, 3.5);
        p.tronco[0] += 0.32 * golpe; sim(p, 0.3 * golpe);
        dobrar(p, (0.2 + 0.25 * c.e) * golpe + 0.1 * mergulho(u / 2));
        p.giro = giro(u, 4.6, 7.7);
        p.olhos = 1 - asas;
      } }, { nome: 'Peso', f(p, u) {
        base(p, 0.12);
        const v = u / 2;
        const lado = Math.floor(v) % 2 ? 'D' : 'E';
        levantar(p, lado, 0.35 * janela(fr(v), 0.2, 0.75, 0.25));
        sim(p, 0.25 * acento(v, 3));
        p.tronco[0] += 0.1;
        braco(p, 'E', B.solto); braco(p, 'D', B.solto);
        mexerBraco(p, 'E', [0.3 * onda(u, 4), 0, 0]); mexerBraco(p, 'D', [-0.3 * onda(u, 4), 0, 0]);
        p.olhos = 0.6;
      } }],
    ],
  },

  // 3. Often — R&B escuro e liso: two-step com estalos, peito marcando, giro limpo.
  often: {
    nome: 'Estalo e giro', bpm: 67,
    espera(p, u) { base(p); sim(p, 0.08 * mergulho(u)); braco(p, 'D', B.estalo); mexerBraco(p, 'D', [0, 0, 0], 0.35 * acentoImpar(u, 6)); },
    final(p) { base(p); braco(p, 'D', B.nuca); braco(p, 'E', B.solto); p.tronco[0] -= 0.1; sim(p, -0.15); },
    niveis: [
      [{ nome: 'Dois passos', f(p, u) {
        base(p, 0.08);
        // passo no 1, toca no 2, passo no 3, toca no 4
        const s = onda(u, 4, 0.25);
        peso(p, afiar(s));
        const estalo = acentoImpar(u, 6);
        braco(p, 'D', B.estalo); braco(p, 'E', B.estalo, 0.6);
        mexerBraco(p, 'D', [0, 0, 0], 0.4 * estalo); mexerBraco(p, 'E', [0, 0, 0], 0.25 * estalo);
        sim(p, 0.1 * mergulho(u));
        inclinar(p, -0.12 * s);
      } }],
      [{ nome: 'Peito', f(p, u, c) {
        base(p, 0.1);
        const golpe = acento(u, 6);
        p.tronco[0] -= 0.14 * golpe; p.pescoco[0] += 0.1 * golpe;
        dobrar(p, 0.16 * mergulho(u));
        // mão desliza do ombro esquerdo ao quadril direito
        braco(p, 'D', mixB(B.cruzado, B.abertoBx, vaiVolta(u / 2, 0.7)));
        braco(p, 'E', B.dobrado);
        mexerBraco(p, 'E', [0.15 * golpe, 0, 0.1 * golpe]);
        inclinar(p, 0.1 * onda(u, 4));
        p.boca = c.e > 0.6 ? 1 : 0;
      } }],
      [{ nome: 'Giro liso', f(p, u, c) {
        base(p, 0.08);
        p.giro = giro(u, 0.2, 1.9);
        const pose = janela(u, 2, 4, 0.5);
        p.tronco[0] -= 0.14 * pose; sim(p, -0.2 * pose);
        const rola = entre(u, 4, 4.6);
        ondaCorpo(p, u, rola * (0.9 + 0.3 * c.e), 1);
        // braços: dobrados → pose (mão na nuca) → sobem ondulando, sempre misturados (sem salto)
        const eAlto = mixB(B.abertoBx, B.vCima, 0.6 + 0.4 * onda(u, 2) ** 2), dAlto = mixB(B.nuca, B.vCima, 0.8);
        braco(p, 'E', mixB(mixB(B.dobrado, B.abertoBx, pose), eAlto, rola));
        braco(p, 'D', mixB(mixB(B.dobrado, B.nuca, pose), dAlto, rola));
        dobrar(p, 0.1 * mergulho(u));
      } }, { nome: 'Deslize', f(p, u) {
        base(p, 0.08);
        const s = onda(u, 2);
        peso(p, s * 0.9);
        // calcanhar-ponta alternado dá a ilusão de deslizar
        p.peE[0] += 0.35 * max(0, s); p.peD[0] += 0.35 * max(0, -s);
        braco(p, 'E', mixB(B.abertoBx, B.aberto, 0.5 + 0.5 * s)); braco(p, 'D', mixB(B.abertoBx, B.aberto, 0.5 - 0.5 * s));
        p.tronco[1] += 0.15 * s;
        virarCabeca(p, -0.3 * s);
      } }],
    ],
  },

  // 4. Heartburn — eletro-pop emotivo: mão no peito, balanço, braços que alcançam.
  heartburn: {
    nome: 'Coração em chamas', bpm: 84,
    espera(p, u) { base(p); braco(p, 'D', B.peito); peso(p, onda(u, 4) * 0.5); inclinar(p, 0.1 * onda(u, 4)); },
    final(p) { base(p); braco(p, 'D', B.peito); braco(p, 'E', B.peito); sim(p, 0.2); p.olhos = 1; },
    niveis: [
      [{ nome: 'Mão no peito', f(p, u) {
        base(p);
        braco(p, 'D', B.peito);
        const s = onda(u, 4);
        peso(p, s * 0.8);
        braco(p, 'E', mixB(B.solto, B.abertoBx, 0.4 + 0.4 * s));
        inclinar(p, 0.16 * s);
        sim(p, 0.06 * mergulho(u));
        p.olhos = janela(u, 5, 8, 0.8);
      } }],
      [{ nome: 'Balanço', f(p, u, c) {
        base(p, 0.08);
        const s = onda(u, 2, 0.25);
        peso(p, s);
        // braços cruzando à frente, opostos ao passo; palma no 3 e no 7
        const palma = janela(fr(u / 4) * 4, 2.6, 3.4, 0.3);
        braco(p, 'E', mixB(mixB(B.baixoFr, B.frente, 0.25 + 0.25 * s), B.reza, palma));
        braco(p, 'D', mixB(mixB(B.baixoFr, B.frente, 0.25 - 0.25 * s), B.reza, palma));
        sim(p, 0.1 * mergulho(u) * (0.6 + 0.4 * c.e));
      } }, { nome: 'Pulsar', f(p, u) {
        base(p, 0.1);
        const b = acento(u, 4);
        braco(p, 'E', mixB(B.peito, B.abertoBx, 0.6 * b)); braco(p, 'D', mixB(B.peito, B.abertoBx, 0.6 * b));
        dobrar(p, 0.15 * mergulho(u));
        p.cabeca[1] += 0.2 * onda(u, 4); p.pescoco[2] += 0.08 * onda(u, 4, 0.25);
      } }],
      [{ nome: 'Alcançar', f(p, u, c) {
        base(p, 0.1);
        const alcanca = janela(u, 0, 2, 0.6), puxa = janela(u, 2, 4, 0.5), abre = janela(u, 4, 6, 0.6), volta = janela(u, 6, 8.4, 0.5);
        let b = mixB(B.solto, B.diagonal, alcanca);
        b = mixB(b, B.peito, puxa);
        b = mixB(b, B.vCima, abre);
        b = mixB(b, B.abertoBx, volta * (1 - abre));
        braco(p, 'E', b); braco(p, 'D', b);
        p.tronco[0] += 0.18 * puxa - 0.1 * alcanca - 0.12 * abre;
        sim(p, 0.25 * puxa - 0.25 * abre);
        ponta(p, 0.55 * abre);
        dobrar(p, (0.15 + 0.1 * c.e) * mergulho(u) * (1 - abre));
        p.olhos = puxa;
      } }],
    ],
  },

  // 5. Les — hip-hop sem pressa: cabeça no ritmo, ombros, balanço de costas, "tirar a poeira".
  les: {
    nome: 'Gingado tranquilo', bpm: 103,
    espera(p, u) { base(p); sim(p, 0.14 * mergulho(u)); p.tronco[0] -= 0.06; },
    final(p) { base(p); braco(p, 'E', B.cruzado); braco(p, 'D', B.cruzado); p.tronco[0] -= 0.08; sim(p, -0.1); },
    niveis: [
      [{ nome: 'Cabeceio', f(p, u, c) {
        base(p, 0.1);
        p.tronco[0] -= 0.06;
        sim(p, (0.18 + 0.08 * c.e) * mergulho(u, 2));
        dobrar(p, 0.14 * mergulho(u));
        const ombros = acentoImpar(u, 5);
        mexerBraco(p, 'E', [0, 0, -0.08 * ombros]); mexerBraco(p, 'D', [0, 0, -0.08 * ombros]);
        mexerBraco(p, 'E', [0.18 * onda(u, 2), 0, 0]); mexerBraco(p, 'D', [-0.18 * onda(u, 2), 0, 0]);
      } }],
      [{ nome: 'Ombrinho', f(p, u) {
        base(p, 0.1);
        braco(p, 'E', B.dobrado); braco(p, 'D', B.dobrado);
        const s = onda(u, 1);
        p.tronco[2] += 0.08 * s; p.tronco[1] += 0.12 * s;
        mexerBraco(p, 'E', [-0.25 * max(0, s), 0, 0]); mexerBraco(p, 'D', [-0.25 * max(0, -s), 0, 0]);
        peso(p, onda(u, 4) * 0.7);
        sim(p, 0.1 * mergulho(u));
      } }, { nome: 'Passo cruzado', f(p, u) {
        base(p, 0.1);
        const s = onda(u, 2);
        p.quadril[1] += 0.3 * s;
        peso(p, s * 0.8);
        braco(p, 'E', B.dobrado); braco(p, 'D', B.dobrado);
        mexerBraco(p, 'E', [0.3 * s, 0, 0]); mexerBraco(p, 'D', [-0.3 * s, 0, 0]);
        dobrar(p, 0.12 * mergulho(u));
        virarCabeca(p, -0.2 * s);
      } }],
      [{ nome: 'Balanço de costas', f(p, u, c) {
        base(p, 0.12);
        const roque = onda(u, 1, 0.25);
        const segunda = entre(u, 3.6, 4.4);
        p.tronco[0] += 0.1 * roque - 0.04; sim(p, 0.12 * roque);
        dobrar(p, 0.15 + 0.1 * roque);
        // 1ª metade braços cruzados; 2ª: tira a poeira do ombro nas batidas 5 e 7 e aponta no fim
        const tira = segunda * acentoImpar(u, 4);
        braco(p, 'D', mixB(B.cruzado, mixB(B.cruzado, B.abertoBx, tira), segunda));
        braco(p, 'E', mixB(B.cruzado, mixB(B.dobrado, B.apontar, entre(u, 7, 7.5)), segunda));
        p.tronco[1] -= 0.15 * tira;
        p.boca = c.e > 0.7 ? 1 : 0;
      } }],
    ],
  },

  // 6. Duro Igual Concreto — rap: mão de rima, apontar, pisadas firmes e punho.
  duro: {
    nome: 'Concreto', bpm: 80,
    espera(p, u) { base(p, 0.13); braco(p, 'E', B.cruzado); braco(p, 'D', B.cruzado); sim(p, 0.12 * mergulho(u)); },
    final(p) { base(p, 0.14); braco(p, 'E', B.cruzado); braco(p, 'D', B.cruzado); sim(p, -0.12); },
    niveis: [
      [{ nome: 'Rima', f(p, u, c) {
        base(p, 0.14);
        dobrar(p, 0.12 + 0.12 * mergulho(u));
        // mão de rima: corta para baixo em cada batida
        const golpe = acento(u, 4);
        braco(p, 'D', mixB(B.frente, B.baixoFr, golpe)); mexerBraco(p, 'D', [0, 0, 0], -0.7);
        braco(p, 'E', B.solto);
        sim(p, (0.16 + 0.08 * c.e) * mergulho(u, 2));
        p.tronco[0] += 0.08;
      } }],
      [{ nome: 'Aponta', f(p, u) {
        base(p, 0.14);
        dobrar(p, 0.1 + 0.15 * mergulho(u));
        const lado = Math.floor(u / 2) % 2 ? 'E' : 'D', outro = lado === 'E' ? 'D' : 'E';
        const k = janela(fr(u / 2) * 2, 0, 1.6, 0.3);
        braco(p, lado, mixB(B.dobrado, B.apontar, k)); braco(p, outro, B.dobrado);
        p.tronco[1] += (lado === 'D' ? -0.15 : 0.15) * k;
        sim(p, 0.15 * mergulho(u));
        p.tronco[0] += 0.08;
      } }],
      [{ nome: 'Pisada', f(p, u, c) {
        base(p, 0.15);
        const lado = Math.floor(u) % 2 ? 'D' : 'E';
        levantar(p, lado, (0.28 + 0.12 * c.e) * janela(fr(u), 0.3, 0.85, 0.2));
        dobrar(p, 0.18 * mergulho(u));
        // primeira batida: braços cruzados; depois, socos para baixo
        const cruz = 1 - entre(u, 1, 1.5);
        const soco = acento(u, 5);
        braco(p, 'E', mixB(mixB(B.dobrado, B.baixoFr, soco), B.cruzado, cruz));
        braco(p, 'D', mixB(mixB(B.dobrado, B.baixoFr, soco), B.cruzado, cruz));
        sim(p, 0.2 * acento(u, 4));
        p.tronco[0] += 0.12;
      } }, { nome: 'Punho', f(p, u) {
        base(p, 0.12);
        const k = acento(u / 2, 3);
        const wD = janela(u, -0.4, 4.2, 0.6), wE = janela(u, 3.8, 8.4, 0.6);
        braco(p, 'D', mixB(B.dobrado, B.punho, (0.3 + 0.7 * k) * wD)); braco(p, 'E', mixB(B.dobrado, B.punho, (0.3 + 0.7 * k) * wE));
        const pula = entre(u, 3.8, 4.2) * (1 - entre(u, 7.6, 8));
        const q = poseVazia(); pulinho(q, u, 0.06);
        p.y += q.y * pula; dobrar(p, lerp(0.2 * mergulho(u), 0.35 * mergulho(u, 3), pula));
        sim(p, -0.15 * k);
        p.boca = k > 0.5 ? 1 : 0;
      } }],
    ],
  },

  // 7. Woo — sombrio e agressivo: moldura no rosto, descida com o corpo, golpes e cabelo.
  woo: {
    nome: 'Sombra', bpm: 80,
    espera(p, u) { base(p); braco(p, 'E', B.rosto, 0.8); braco(p, 'D', B.rosto, 0.8); circuloQuadril(p, u, 0.6, 4); },
    final(p) { base(p, 0.12); braco(p, 'E', B.cintura); braco(p, 'D', B.nuca); inclinar(p, 0.2); },
    niveis: [
      [{ nome: 'Moldura', f(p, u) {
        base(p, 0.1);
        braco(p, 'E', B.rosto); braco(p, 'D', B.rosto);
        circuloQuadril(p, u, 1.1, 2);
        virarCabeca(p, 0.35 * onda(u, 8));
        p.olhos = 0.5 + 0.5 * onda(u, 8, 0.25);
      } }],
      [{ nome: 'Descida', f(p, u, c) {
        base(p, 0.13);
        const desce = entre(u, 0, 2) * (1 - entre(u, 4, 6));
        dobrar(p, 0.75 * desce);
        ondaCorpo(p, u, 0.7, 2);
        // batidas de quadril embaixo
        const bate = desce * acento(u, 6);
        const ladoQ = afiar(-cos(PI * u), 3); // alterna a cada batida, sem salto
        p.x += 0.04 * bate * ladoQ; p.quadril[2] += 0.08 * bate * ladoQ;
        // sobe jogando a cabeça
        const sobe = janela(u, 4, 6, 0.6);
        p.pescoco[0] -= 0.3 * sobe * sin(PI * entre(u, 4, 6)); p.cabeca[1] += 0.3 * sobe * onda(u, 2);
        braco(p, 'E', mixB(B.solto, B.abertoBx, desce)); braco(p, 'D', mixB(B.nuca, B.solto, desce * 0.6 + (1 - c.e) * 0.2));
      } }],
      [{ nome: 'Golpes', f(p, u, c) {
        base(p, 0.16);
        const g = acento(u, 5);
        braco(p, 'E', mixB(B.dobrado, B.abertoBx, g)); braco(p, 'D', mixB(B.dobrado, B.abertoBx, g));
        p.tronco[0] += 0.22 * g; sim(p, 0.2 * g);
        dobrar(p, 0.15 + 0.2 * g);
        const ergue = janela(u, 6, 8, 0.5);
        if (ergue > 0) { braco(p, 'E', mixB(B.abertoBx, B.cima, ergue)); braco(p, 'D', mixB(B.abertoBx, B.cima, ergue)); }
        p.boca = g > 0.6 && c.e > 0.6 ? 1 : 0;
      } }, { nome: 'Cabelo', f(p, u) {
        base(p, 0.12);
        const a = TAU * u / 2;
        p.pescoco[0] += 0.2 * sin(a); p.pescoco[2] += 0.2 * cos(a); p.cabeca[0] += 0.15 * sin(a);
        p.tronco[2] += 0.08 * cos(a);
        // mãos sobem pelo corpo até acima da cabeça e descem
        const k = 0.5 - 0.5 * cos(TAU * u / 4);
        braco(p, 'E', k < 0.5 ? mixB(B.cintura, B.peito, k * 2) : mixB(B.peito, B.cima, k * 2 - 1));
        braco(p, 'D', k < 0.5 ? mixB(B.cintura, B.peito, k * 2) : mixB(B.peito, B.cima, k * 2 - 1));
        circuloQuadril(p, u, 0.8, 2);
      } }],
    ],
  },

  // 8. Mercy — pop-rock dramático: súplica, coração batendo, pulos e braços ao céu.
  mercy: {
    nome: 'Misericórdia', bpm: 148,
    espera(p, u) { base(p); braco(p, 'E', B.reza); braco(p, 'D', B.reza); peso(p, onda(u, 8) * 0.5); },
    final(p) { base(p, 0.12); braco(p, 'E', B.vCima); braco(p, 'D', B.vCima); sim(p, -0.3); },
    niveis: [
      [{ nome: 'Súplica', f(p, u) {
        base(p);
        const s = onda(u, 4);
        braco(p, 'E', mixB(B.reza, B.suplica, 0.5 + 0.5 * s)); braco(p, 'D', mixB(B.reza, B.suplica, 0.5 + 0.5 * s));
        peso(p, onda(u, 8) * 0.8);
        inclinar(p, 0.15 * onda(u, 8));
        p.tronco[0] += 0.08 * s;
        sim(p, -0.1 * s);
      } }],
      [{ nome: 'Batimento', f(p, u, c) {
        base(p, 0.1);
        const bate = acento(u, 6);
        braco(p, 'D', B.peito); mexerBraco(p, 'D', [0.25 * bate, 0, 0], 0.45 * bate);
        braco(p, 'E', mixB(B.baixoFr, B.frente, 0.4 + 0.4 * onda(u, 4)));
        peso(p, onda(u, 4, 0.25) * 0.8);
        dobrar(p, 0.12 * mergulho(u) * (0.6 + 0.4 * c.e));
        sim(p, 0.08 * bate);
      } }],
      [{ nome: 'Pulos', f(p, u, c) {
        base(p, 0.12);
        // pulinho a cada 2 batidas
        const v = u / 2;
        pulinho(p, v, 0.07 + 0.05 * c.e);
        const cima = 0.5 + 0.5 * cos(PI * v); // 1 nos pulos pares (punho), 0 nos ímpares (braços abertos)
        const k = acento(v, 3);
        braco(p, 'E', mixB(mixB(B.abertoBx, B.aberto, k), mixB(B.dobrado, B.punho, k), cima));
        braco(p, 'D', mixB(mixB(B.abertoBx, B.aberto, k), mixB(B.dobrado, B.punho, k * 0.4), cima));
        sim(p, -0.2 * k);
        p.boca = 1;
      } }, { nome: 'Ao céu', f(p, u) {
        base(p, 0.13);
        const baixo = janela(u, 0, 2, 0.5), sobe = entre(u, 2, 3);
        dobrar(p, 0.7 * baixo + 0.12 * mergulho(u) * sobe);
        let b = mixB(B.cruzado, B.vCima, sobe);
        braco(p, 'E', b); braco(p, 'D', b);
        mexerBraco(p, 'E', [0, 0, 0.25 * sobe * onda(u, 2)]); mexerBraco(p, 'D', [0, 0, -0.25 * sobe * onda(u, 2)]);
        p.tronco[0] += 0.25 * baixo - 0.12 * sobe; sim(p, 0.3 * baixo - 0.35 * sobe);
        p.tronco[2] += 0.1 * sobe * onda(u, 2);
        p.olhos = baixo;
      } }],
    ],
  },

  // 9. Side to Side — dancehall-pop: quadril de um lado para o outro, pedalada, ondulação com giro.
  side: {
    nome: 'De um lado pro outro', bpm: 80,
    espera(p, u) { base(p); braco(p, 'E', B.cintura); braco(p, 'D', B.cintura); peso(p, onda(u, 4) * 0.5); },
    final(p) { base(p, 0.1); braco(p, 'E', B.cintura); braco(p, 'D', B.vCima); peso(p, 0.8); },
    niveis: [
      [{ nome: 'Lado a lado', f(p, u, c) {
        base(p, 0.1);
        braco(p, 'E', B.cintura); braco(p, 'D', B.cintura);
        const s = onda(u, 2, 0.25);
        peso(p, afiar(s, 2.6) * (1 + 0.2 * c.e));
        inclinar(p, -0.12 * s);
        sim(p, 0.06 * mergulho(u));
      } }, { nome: 'Toque de quadril', f(p, u) {
        base(p, 0.1);
        // quadril bate de lado em cada batida, alternando; a mão do lado da batida vai à cintura
        const s = afiar(-cos(PI * u), 3), k = acento(u, 4);
        peso(p, s * (0.5 + 0.5 * k));
        const wE = 0.5 + 0.5 * s;
        braco(p, 'E', mixB(mixB(B.abertoBx, B.vCima, 0.5 + 0.5 * k), B.cintura, wE));
        braco(p, 'D', mixB(B.cintura, mixB(B.abertoBx, B.vCima, 0.5 + 0.5 * k), wE));
        inclinar(p, -0.1 * s);
      } }],
      [{ nome: 'Pedalada', f(p, u, c) {
        base(p, 0.09);
        // braços fazem círculos à frente (como pedalar), joelhos sobem alternados
        const a = TAU * u;
        braco(p, 'E', B.dobrado); braco(p, 'D', B.dobrado);
        mexerBraco(p, 'E', [-0.45 - 0.35 * sin(a), 0, 0], -0.3 * cos(a));
        mexerBraco(p, 'D', [-0.45 + 0.35 * sin(a), 0, 0], 0.3 * cos(a));
        const lado = Math.floor(u) % 2 ? 'D' : 'E';
        levantar(p, lado, (0.3 + 0.15 * c.e) * sin(PI * fr(u)));
        p.tronco[0] += 0.06;
        sim(p, 0.08 * mergulho(u, 2));
      } }],
      [{ nome: 'Ondulação', f(p, u, c) {
        base(p, 0.12);
        circuloQuadril(p, u, 1.3, 2);
        const s = onda(u, 2);
        braco(p, 'E', B.vCima); braco(p, 'D', B.vCima);
        mexerBraco(p, 'E', [0, 0, 0.3 * s]); mexerBraco(p, 'D', [0, 0, 0.3 * s]);
        p.tronco[2] += 0.12 * s;
        p.giro = giro(u, 4.2, 7.4);
        dobrar(p, 0.1 * mergulho(u) * (0.6 + 0.4 * c.e));
        p.boca = c.e > 0.65 ? 1 : 0;
      } }],
    ],
  },

  // 10. Heathens — alternativo sombrio: espreita encolhida, marcha pesada, braços em X.
  heathens: {
    nome: 'Pagãos', bpm: 90,
    espera(p, u) { base(p, 0.12); dobrar(p, 0.25); p.tronco[0] += 0.12; inclinar(p, 0.2 * onda(u, 8)); braco(p, 'E', B.baixoFr, 0.5); braco(p, 'D', B.baixoFr, 0.5); },
    final(p) { base(p, 0.14); braco(p, 'E', B.xCima); braco(p, 'D', B.xCima); sim(p, -0.2); },
    niveis: [
      [{ nome: 'Espreita', f(p, u) {
        base(p, 0.13);
        dobrar(p, 0.32 + 0.06 * mergulho(u));
        p.tronco[0] += 0.16;
        inclinar(p, 0.28 * onda(u, 4));
        braco(p, 'E', B.baixoFr); braco(p, 'D', B.baixoFr);
        mexerBraco(p, 'E', [-0.15 * onda(u, 2), 0, 0], -0.3); mexerBraco(p, 'D', [0.15 * onda(u, 2), 0, 0], -0.3);
        peso(p, onda(u, 8) * 0.6);
      } }],
      [{ nome: 'Marcha', f(p, u, c) {
        base(p, 0.12);
        const lado = Math.floor(u) % 2 ? 'D' : 'E';
        levantar(p, lado, (0.3 + 0.1 * c.e) * sin(PI * fr(u)));
        const s = onda(u, 2);
        braco(p, 'E', B.solto); braco(p, 'D', B.solto);
        mexerBraco(p, 'E', [0.45 * s, 0, 0], -0.2); mexerBraco(p, 'D', [-0.45 * s, 0, 0], -0.2);
        p.tronco[0] += 0.14; sim(p, 0.12 * acento(u, 4));
        p.tronco[1] += 0.1 * s;
      } }, { nome: 'Olhar fixo', f(p, u) {
        base(p, 0.12);
        const vira = janela(u, 0.5, 5, 1.2);
        p.tronco[1] += 0.5 * vira; virarCabeca(p, 0.55 * vira);
        const aponta = janela(u, 5.5, 8.2, 0.3);
        braco(p, 'E', mixB(B.baixoFr, B.apontar, aponta)); braco(p, 'D', mixB(B.baixoFr, B.apontar, aponta));
        dobrar(p, 0.2 + 0.1 * mergulho(u));
        p.tronco[0] += 0.1;
      } }],
      [{ nome: 'Braços em X', f(p, u, c) {
        base(p, 0.15);
        const q = fr(u / 4) * 4; // 0-2: X no alto; 2-4: aponta
        const x = janela(q, 0, 2, 0.4), ap = janela(q, 2, 4, 0.4);
        const lado = u < 4 ? 'D' : 'E', outro = lado === 'D' ? 'E' : 'D';
        braco(p, 'E', mixB(B.dobrado, B.xCima, x)); braco(p, 'D', mixB(B.dobrado, B.xCima, x));
        if (ap > 0) { braco(p, lado, mixB(B.dobrado, B.apontar, ap)); braco(p, outro, mixB(B.dobrado, B.cintura, ap)); }
        dobrar(p, (0.15 + 0.15 * c.e) * mergulho(u));
        sim(p, -0.2 * x + 0.12 * acento(u, 4) * ap);
        p.boca = x > 0.5 && c.e > 0.6 ? 1 : 0;
      } }],
    ],
  },
};

// ---------------- avaliação no tempo ----------------
const MEIA = 0.5; // metade da janela de mistura entre frases (em batidas)

function copiar(dst, src) {
  dst.y = src.y; dst.x = src.x;
  for (const j of JUNTAS) { const a = dst[j], b = src[j]; a[0] = b[0]; a[1] = b[1]; a[2] = b[2]; }
}
function misturarPose(a, b, w) {
  a.y += (b.y - a.y) * w; a.x += (b.x - a.x) * w;
  for (const j of JUNTAS) for (let i = 0; i < 3; i++) a[j][i] += (b[j][i] - a[j][i]) * w;
  const ga = angulo(a.giro || 0), gb = angulo(b.giro || 0);
  a.giro = ga + angulo(gb - ga) * w;
  a.olhos = (a.olhos || 0) + ((b.olhos || 0) - (a.olhos || 0)) * w;
  a.boca = w > 0.5 ? b.boca || 0 : a.boca || 0;
}
const angulo = (x) => Math.atan2(Math.sin(x), Math.cos(x));
// espelho: troca esquerda/direita e inverte rotações laterais
function espelhar(p) {
  const troca = (a, b) => { const t = p[a]; p[a] = p[b]; p[b] = t; };
  for (const [e, d] of [['ombroE', 'ombroD'], ['cotoveloE', 'cotoveloD'], ['coxaE', 'coxaD'], ['joelhoE', 'joelhoD'], ['peE', 'peD']]) troca(e, d);
  for (const j of JUNTAS) { p[j][1] = -p[j][1]; p[j][2] = -p[j][2]; }
  p.x = -p.x;
  p.giro = -(p.giro || 0);
}
// pouco espaço em volta: braços e quadril recolhem (a dança se adapta, não atravessa nada)
function recolher(p, amp) {
  if (amp >= 0.999) return;
  const k = 1 - amp;
  const alvoE = { o: [0.02, 0, 0.16], c: [-1.2, 0, 0] };
  const e = mixB({ o: p.ombroE, c: p.cotoveloE }, alvoE, k);
  p.ombroE = e.o; p.cotoveloE = e.c;
  const d = { o: [p.ombroD[0], -p.ombroD[1], -p.ombroD[2]], c: [p.cotoveloD[0], -p.cotoveloD[1], -p.cotoveloD[2]] };
  const dd = mixB(d, alvoE, k);
  p.ombroD = [dd.o[0], -dd.o[1], -dd.o[2]]; p.cotoveloD = [dd.c[0], -dd.c[1], -dd.c[2]];
  p.x *= amp;
}

// pose de uma frase inteira (passo escolhido pelo nível do trecho)
function poseDaFrase(saida, coreo, ritmo, f, u) {
  const fase = ritmo.fase;
  const posIni = fase + f * 8;
  const tIni = ritmo.tempoDe(posIni);
  const p = poseVazia();
  p.giro = 0; p.olhos = 0; p.boca = 0;
  const e = ritmo.energiaEm(ritmo.tempoDe(posIni + Math.max(0, Math.min(8, u))));
  if (tIni + 0.05 < ritmo.primeira) {
    coreo.espera(p, u, { e, nivel: -1 });
  } else if (tIni > ritmo.ultima + 0.05) {
    coreo.final(p, u, { e, nivel: -2 });
  } else {
    const nivel = Math.max(0, Math.min(2, ritmo.nivelEm(tIni + 0.05)));
    const lista = coreo.niveis[nivel];
    const fSecao = Math.floor((ritmo.posicao(ritmo.inicioSecao(tIni + 0.05)) - fase + 0.01) / 8);
    const idx = Math.max(0, f - fSecao);
    const mov = lista[idx % lista.length];
    mov.f(p, u, { e, nivel });
    // ciclos ímpares espelhados: a dança usa os dois lados do corpo
    if (Math.floor(idx / lista.length) % 2 === 1 || (lista.length === 1 && idx % 2 === 1)) espelhar(p);
  }
  copiar(saida, p);
  saida.giro = p.giro; saida.olhos = p.olhos; saida.boca = p.boca;
  return saida;
}

const _a = poseVazia(), _b = poseVazia();
// escreve em p a pose da coreografia no instante t (s) da música e devolve informações da frase
export function avaliarDanca(p, coreo, ritmo, t, { amp = 1 } = {}) {
  const pos = ritmo.posicao(t);
  const rel = pos - ritmo.fase;
  const f = Math.floor(rel / 8);
  const u = rel - f * 8;
  poseDaFrase(_a, coreo, ritmo, f, u);
  if (u < MEIA) {
    poseDaFrase(_b, coreo, ritmo, f - 1, u + 8);
    misturarPose(_b, _a, sm((u + MEIA) / (2 * MEIA)));
    copiar(p, _b); p.giro = _b.giro; p.olhos = _b.olhos; p.boca = _b.boca;
  } else if (u > 8 - MEIA) {
    poseDaFrase(_b, coreo, ritmo, f + 1, u - 8);
    misturarPose(_a, _b, sm((u - (8 - MEIA)) / (2 * MEIA)));
    copiar(p, _a); p.giro = _a.giro; p.olhos = _a.olhos; p.boca = _a.boca;
  } else {
    copiar(p, _a); p.giro = _a.giro; p.olhos = _a.olhos; p.boca = _a.boca;
  }
  recolher(p, amp);
  return { pos, frase: f, u };
}

// nome do passo atual (para a interface)
export function passoAtual(coreo, ritmo, t) {
  const pos = ritmo.posicao(t), f = Math.floor((pos - ritmo.fase) / 8);
  const tIni = ritmo.tempoDe(ritmo.fase + f * 8);
  if (tIni + 0.05 < ritmo.primeira) return 'aquecendo';
  if (tIni > ritmo.ultima + 0.05) return 'final';
  const nivel = Math.max(0, Math.min(2, ritmo.nivelEm(tIni + 0.05)));
  const lista = coreo.niveis[nivel];
  const fSecao = Math.floor((ritmo.posicao(ritmo.inicioSecao(tIni + 0.05)) - ritmo.fase + 0.01) / 8);
  return lista[Math.max(0, f - fSecao) % lista.length].nome;
}
