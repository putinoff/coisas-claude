// Ensaio: instrumental ORIGINAL gerado pelo jogo para cada coreografia, quando não há arquivo da
// música. Não reproduz melodia, letra nem gravação de ninguém — só um groove no clima da faixa.
// Como cada nota é agendada por nós, o mapa de batidas é EXATO (sem análise).
import { criarAleatorio } from '../nucleo/util.js';

const TAXA = 22050;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// estrutura em compassos: [nível, compassos]
const ESTRUTURA = [[0, 4], [1, 8], [2, 8], [0, 4], [1, 8], [2, 8], [0, 4]];
const ENERGIA = [0.25, 0.6, 0.95];

// progressões (graus em semitons a partir da tônica) e tônica de cada estilo
const ESTILOS = {
  church:    { tonica: 37, prog: [0, 8, 5, 7], acorde: [0, 3, 7, 10] },
  angel:     { tonica: 36, prog: [0, 0, 3, -2], acorde: [0, 3, 7] },
  often:     { tonica: 43, prog: [0, 5, 8, 7], acorde: [0, 3, 7, 10, 14] },
  heartburn: { tonica: 40, prog: [0, 8, 3, 10], acorde: [0, 3, 7, 10] },
  les:       { tonica: 42, prog: [0, 5, 10, 3], acorde: [0, 4, 7, 11, 14] },
  duro:      { tonica: 38, prog: [0, 0, 8, 7], acorde: [0, 3, 7] },
  woo:       { tonica: 35, prog: [0, 1, 0, -2], acorde: [0, 3, 6] },
  mercy:     { tonica: 40, prog: [0, 8, 3, 10], acorde: [0, 7, 12, 15] },
  side:      { tonica: 42, prog: [0, 8, 3, 10], acorde: [0, 3, 7, 10] },
  heathens:  { tonica: 40, prog: [0, 1, 8, 7], acorde: [0, 3, 7] },
};

// sintetizador direto em amostras (rápido: ~100× mais leve que montar milhares de nós de áudio)
const TAU = Math.PI * 2;
function biquad(tipo, freq, q) {
  const w = (TAU * Math.min(freq, TAXA * 0.45)) / TAXA, cw = Math.cos(w), al = Math.sin(w) / (2 * q);
  let b0, b1, b2;
  if (tipo === 'lowpass') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; }
  else if (tipo === 'highpass') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; }
  else { b0 = al; b1 = 0; b2 = -al; }
  const a0 = 1 + al, a1 = -2 * cw, a2 = 1 - al;
  const k = [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => { const y = k[0] * x + k[1] * x1 + k[2] * x2 - k[3] * y1 - k[4] * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
const onda = {
  sine: (f) => Math.sin(TAU * f),
  sawtooth: (f) => 2 * (f - Math.floor(f + 0.5)),
  triangle: (f) => 1 - 4 * Math.abs(f - Math.floor(f + 0.5)),
};

class Sintetizador {
  constructor(n, semente) {
    this.n = n;
    this.out = new Float32Array(n);
    this.dist = new Float32Array(n);
    this.r = criarAleatorio(semente);
  }
  // escreve uma voz: f(k, t) devolve a amostra; para quando passa do fim
  voz(t, dur, f, destino = this.out) {
    const i0 = Math.max(0, Math.floor(t * TAXA)), i1 = Math.min(this.n, Math.ceil((t + dur) * TAXA));
    for (let i = i0; i < i1; i++) destino[i] += f((i - i0) / TAXA);
  }
  kick(t, v = 0.9, grave = 48, decai = 0.35) {
    let fase = 0;
    this.voz(t, decai + 0.05, (x) => {
      const f = grave + grave * 2 * Math.exp(-x / 0.025);
      fase += f / TAXA;
      const a = Math.min(1, x / 0.003) * Math.exp((-5 * x) / decai);
      return v * a * Math.sin(TAU * fase);
    });
  }
  ruidoF(t, v, dur, tipo, freq, q = 1) {
    const flt = biquad(tipo, freq, q), r = this.r, k = Math.exp(-7 / (dur * TAXA));
    let e = v;
    this.voz(t, dur + 0.02, (x) => { e *= k; return e * Math.min(1, x / 0.002) * flt(r() * 2 - 1); });
  }
  snare(t, v = 0.5, tom = 190) {
    this.ruidoF(t, v * 0.7, 0.18, 'bandpass', 2200, 0.7);
    let fase = 0;
    this.voz(t, 0.12, (x) => { fase += (tom * Math.pow(0.7, Math.min(1, x / 0.08))) / TAXA; return v * 0.45 * Math.exp(-x * 45) * Math.sin(TAU * fase); });
  }
  clap(t, v = 0.45) { for (let i = 0; i < 3; i++) this.ruidoF(t + i * 0.011, v * (i === 2 ? 1 : 0.6), i === 2 ? 0.16 : 0.02, 'bandpass', 1500, 1.2); }
  rim(t, v = 0.3) { this.ruidoF(t, v, 0.035, 'bandpass', 2600, 6); }
  hat(t, v = 0.12, aberto = false) { this.ruidoF(t, v, aberto ? 0.22 : 0.04, 'highpass', 7000, 0.8); }
  crash(t, v = 0.18) { this.ruidoF(t, v, 1.4, 'highpass', 5000, 0.5); }
  baixo(t, m, dur, v = 0.5, tipo = 'sine', glide = 0) {
    const f0 = mtof(m), fg = glide ? mtof(m + glide) : f0;
    const flt = biquad('lowpass', tipo === 'sine' ? 2000 : 600, 0.7), w = onda[tipo] || onda.sine;
    let fase = 0;
    this.voz(t, dur, (x) => {
      fase += (glide ? f0 + (fg - f0) * Math.exp(-x / 0.03) : f0) / TAXA;
      const a = Math.min(1, x / 0.01) * (x < dur * 0.7 ? 1 : Math.exp((-6 * (x - dur * 0.7)) / (dur * 0.3)));
      return v * a * flt(w(fase));
    });
  }
  pad(t, notas, dur, v = 0.06, corte = 1200, distorcer = false) {
    const ataque = Math.min(0.4, dur * 0.3);
    for (const m of notas) for (const det of [-7, 7]) {
      const f = mtof(m) * Math.pow(2, det / 1200), flt = biquad('lowpass', corte, 0.7);
      let fase = this.r();
      this.voz(t, dur, (x) => {
        fase += f / TAXA;
        const a = x < ataque ? x / ataque : x > dur * 0.85 ? Math.max(0, (dur - x) / (dur * 0.15)) : 1;
        return v * a * flt(onda.sawtooth(fase));
      }, distorcer ? this.dist : this.out);
    }
  }
  tecla(t, m, dur, v = 0.12) { // piano elétrico (FM)
    const f = mtof(m), d = Math.max(0.3, dur), ke = Math.exp(-6 / (d * TAXA)), ki = Math.exp(-1 / (0.22 * TAXA));
    let fc = 0, fm = 0, e = v, ind = 1.2;
    this.voz(t, d * 0.9 + 0.15, (x) => {
      fm += (2 * f) / TAXA;
      ind *= ki; e *= ke;
      fc += (f + f * ind * Math.sin(TAU * fm)) / TAXA;
      return e * Math.min(1, x / 0.004) * Math.sin(TAU * fc);
    });
  }
  pluck(t, m, v = 0.1, dur = 0.4) {
    const f = mtof(m), ke = Math.exp(-6 / (dur * TAXA)), kc = Math.exp(-3 / (dur * TAXA));
    let fase = 0, y = 0, e = v, c = 3400;
    this.voz(t, dur + 0.05, (x) => {
      fase += f / TAXA;
      c *= kc; e *= ke;
      y += (onda.triangle(fase) - y) * (1 - Math.exp((-TAU * (600 + c)) / TAXA));
      return e * Math.min(1, x / 0.003) * y;
    });
  }
  // mistura final: saturação suave da via distorcida e normalização de pico
  finalizar() {
    const o = this.out, d = this.dist;
    let pico = 0;
    for (let i = 0; i < this.n; i++) { o[i] += 0.35 * Math.tanh(d[i] * 4); const a = Math.abs(o[i]); if (a > pico) pico = a; }
    const g = pico > 0 ? 0.9 / pico : 1;
    for (let i = 0; i < this.n; i++) o[i] = Math.tanh(o[i] * g * 1.1) / Math.tanh(1.1);
    return o;
  }
}

// toca um compasso de cada estilo. passo = duração de uma semicolcheia
function compasso(S, estilo, t0, passo, bar, nivel, acordeGrau) {
  const E = ESTILOS[estilo];
  const raiz = E.tonica + acordeGrau;
  const notas = E.acorde.map((i) => raiz + 24 + i);
  const T = (s) => t0 + s * passo;
  const em = (lista, f) => lista.forEach((s) => f(T(s), s));
  const durBar = passo * 16;
  const r = S.r;
  switch (estilo) {
    case 'church': {
      S.pad(T(0), notas, durBar, 0.03 + nivel * 0.008, 900);
      if (nivel >= 1) { em([0, 10], (t) => { S.kick(t, 0.9, 40, 0.6); S.baixo(t, raiz - 12, passo * 5, 0.45, 'sine', 12); }); em([8], (t) => S.clap(t, 0.4)); for (let s = 0; s < 16; s += 2) S.hat(T(s), 0.06); }
      if (nivel === 2) { em([6], (t) => S.kick(t, 0.7, 40, 0.4)); if (bar % 2) for (let k = 0; k < 6; k++) S.hat(T(12) + (k * passo * 4) / 6, 0.05); S.hat(T(14), 0.08, true); em([0, 4, 8, 12], (t, s) => S.pluck(t, notas[(s / 4 + bar) % notas.length] + 12, 0.05, 0.5)); }
      if (nivel === 0) S.tecla(T(0), notas[0] + 12, passo * 8, 0.06);
      break;
    }
    case 'angel': {
      const ost = [[0, 0], [3, 0], [6, 3], [10, -2], [12, 0]];
      ost.forEach(([s, d]) => S.baixo(T(s), raiz - 12 + d, passo * 2.5, 0.5, 'sawtooth'));
      for (let s = 0; s < 16; s += 2) S.hat(T(s), 0.04 + (s % 4 ? 0 : 0.02));
      if (nivel >= 1) { em([0, 7, 10], (t) => S.kick(t, 0.8, 45, 0.35)); em([8], (t) => S.rim(t, 0.25)); S.pad(T(0), notas, durBar, 0.025, 700); }
      if (nivel === 2) { em([4, 12], (t) => S.snare(t, 0.55, 170)); S.pad(T(0), [raiz + 12, raiz + 19], durBar, 0.05, 2500, true); if (bar % 4 === 0) S.crash(T(0), 0.12); }
      break;
    }
    case 'often': {
      S.pad(T(0), notas, durBar, 0.025, 1000);
      em([0, 6], (t, s) => S.pluck(t, notas[(s + bar) % notas.length] + 12, 0.05, 0.8));
      if (nivel >= 1) { em([0, 6, 10], (t) => { S.kick(t, 0.85, 44, 0.45); S.baixo(t, raiz - 12, passo * 3.5, 0.4, 'sine', 7); }); em([4, 12], (t) => S.clap(t, 0.4)); for (let s = 0; s < 16; s++) S.hat(T(s), s % 2 ? 0.03 : 0.05); }
      if (nivel === 2) { em([2, 8, 14], (t, s) => S.tecla(t, notas[(s >> 1) % notas.length], passo * 2, 0.07)); S.hat(T(7), 0.07, true); }
      break;
    }
    case 'heartburn': {
      if (nivel >= 1) { em([0, 7, 10], (t) => S.kick(t, 0.85, 50, 0.3)); em([4, 12], (t) => S.snare(t, 0.45, 210)); for (let s = 0; s < 16; s += 2) S.hat(T(s), 0.06); }
      em([2, 6, 10, 14], (t) => notas.forEach((m) => S.pluck(t, m, 0.04, passo * 1.8)));
      S.baixo(T(0), raiz - 12, passo * 7, 0.35); S.baixo(T(8), raiz - 12, passo * 7, 0.35);
      if (nivel === 2) { for (let s = 0; s < 16; s++) S.pluck(T(s), notas[(s + bar * 3) % notas.length] + 12, 0.03, 0.2); em([4, 12], (t) => S.clap(t, 0.25)); }
      if (nivel === 0) S.pad(T(0), notas, durBar, 0.03, 1100);
      break;
    }
    case 'les': {
      const sw = passo * 0.18; // balanço nas semicolcheias pares
      em([0, 8], (t) => notas.forEach((m, i) => S.tecla(t + i * 0.008, m, passo * 6, 0.045)));
      S.baixo(T(0), raiz - 12, passo * 3, 0.45); S.baixo(T(7) + sw, raiz - 12 + 7, passo * 2, 0.35); S.baixo(T(10), raiz - 12, passo * 3, 0.4);
      if (nivel >= 1) { em([0, 7, 10], (t, s) => S.kick(s % 2 ? t + sw : t, 0.85, 52, 0.3)); em([4, 12], (t) => S.snare(t, 0.5, 200)); for (let s = 0; s < 16; s += 2) S.hat(T(s) + (s % 4 ? sw : 0), s % 4 ? 0.04 : 0.07); }
      if (nivel === 2) { em([3, 11], (t) => S.tecla(t + sw, notas[4 % notas.length] + 12, passo, 0.05)); S.hat(T(14) + sw, 0.06, true); }
      break;
    }
    case 'duro': {
      S.pad(T(0), notas, durBar, 0.022, 800);
      em([0, 4, 8, 12], (t, s) => S.pluck(t, notas[(s / 4 + (bar % 2)) % notas.length] + 24, 0.035, 0.35));
      if (nivel >= 1) { em([0, 3, 10], (t, s) => { S.kick(t, 0.9, 42, 0.5); S.baixo(t, raiz - 12 + (s === 10 ? 3 : 0), passo * 3, 0.5, 'sine', s === 3 ? 5 : 0); }); em([8], (t) => { S.snare(t, 0.4); S.clap(t, 0.3); }); for (let s = 0; s < 16; s++) S.hat(T(s), s % 2 ? 0.035 : 0.055); }
      if (nivel === 2) { if (bar % 2) for (let k = 0; k < 6; k++) S.hat(T(12) + (k * passo * 2) / 3, 0.045); em([6, 14], (t) => S.kick(t, 0.6, 42, 0.3)); }
      break;
    }
    case 'woo': {
      S.pad(T(0), [raiz + 24, raiz + 25, raiz + 31], durBar, 0.018, 1600);
      S.baixo(T(0), raiz - 12, durBar * 0.95, 0.25, 'sawtooth');
      if (nivel >= 1) { em([0, 9], (t) => S.kick(t, 1.0, 38, 0.7)); em([8], (t) => { S.snare(t, 0.55, 150); S.ruidoF(t, 0.12, 0.6, 'bandpass', 900, 0.5); }); for (let s = 2; s < 16; s += 4) S.hat(T(s), 0.05); }
      if (nivel === 2) { em([0, 6, 12], (t) => S.pad(t, [raiz + 12, raiz + 19], passo * 3, 0.06, 2200, true)); em([14], (t) => S.kick(t, 0.6, 38, 0.3)); }
      break;
    }
    case 'mercy': {
      const oitavas = nivel === 0 ? [0, 4, 8, 12] : [0, 2, 4, 6, 8, 10, 12, 14];
      em(oitavas, (t) => notas.slice(0, nivel === 0 ? 4 : 3).forEach((m, i) => S.tecla(t + i * 0.004, m, passo * 2, nivel === 0 ? 0.05 : 0.045)));
      if (nivel >= 1) { em([0, 8], (t) => S.kick(t, 0.85, 55, 0.25)); em([4, 12], (t) => S.snare(t, 0.5, 220)); for (let s = 0; s < 16; s += 2) S.hat(T(s), 0.06); for (let s = 0; s < 16; s += 2) S.baixo(T(s), raiz - 12, passo * 1.8, 0.35, 'triangle'); }
      if (nivel === 2) { if (bar % 4 === 0) S.crash(T(0), 0.15); S.pad(T(0), [raiz + 12, raiz + 19, raiz + 24], durBar, 0.04, 3000, true); if (bar % 4 === 3) em([12, 13, 14, 15], (t) => S.snare(t, 0.3, 160)); }
      break;
    }
    case 'side': {
      em([0, 8], (t) => S.kick(t, 0.9, 50, 0.3));
      em([3, 6, 11, 14], (t) => S.rim(t, 0.28));
      for (let s = 0; s < 16; s++) S.hat(T(s), s % 2 ? 0.025 : 0.045);
      em([0, 3, 6, 8, 11, 14], (t) => S.baixo(t, raiz - 12, passo * 1.6, 0.42, 'sine'));
      if (nivel >= 1) em([3, 6, 11, 14], (t) => notas.forEach((m) => S.pluck(t, m + 12, 0.035, 0.25)));
      if (nivel === 2) { em([4, 12], (t) => S.clap(t, 0.4)); em([0, 4, 8, 12], (t) => S.kick(t, 0.5, 50, 0.2)); }
      break;
    }
    case 'heathens': {
      S.baixo(T(0), raiz - 12, durBar * 0.48, 0.45, 'sawtooth'); S.baixo(T(8), raiz - 12 + (bar % 2 ? 1 : 0), durBar * 0.48, 0.45, 'sawtooth');
      em([0, 3, 6, 10, 13], (t, s) => S.tecla(t, notas[(s + bar) % notas.length] + 12 + (s === 13 ? 1 : 0), passo * 2, 0.045));
      if (nivel >= 1) { em([0, 10], (t) => S.kick(t, 0.9, 46, 0.4)); em([4, 12], (t) => S.snare(t, 0.55, 180)); for (let s = 0; s < 16; s += 4) S.hat(T(s + 2), 0.05); }
      if (nivel === 2) { S.pad(T(0), [raiz + 12, raiz + 19], durBar, 0.05, 1800, true); em([6], (t) => S.kick(t, 0.6, 46, 0.3)); if (bar % 4 === 0) S.crash(T(0), 0.12); }
      break;
    }
    default: break;
  }
  void r;
}

// síntese do ensaio como gerador: entrega o controle a cada compasso (worker ou blocos)
function* sintetizar(musica) {
  const { bpm, estilo } = musica.ensaio;
  const escala = bpm > 120 ? 2 : 1;
  const estrutura = ESTRUTURA.map(([n, c]) => [n, c * escala]);
  const totalBarras = estrutura.reduce((s, [, c]) => s + c, 0);
  const inicio = 0.4; // respiro antes da primeira batida
  const beat = 60 / bpm, passo = beat / 4;
  const duracao = inicio + totalBarras * 4 * beat + 2.2;
  const n = Math.ceil(duracao * TAXA);
  const S = new Sintetizador(n, musica.id.length * 97 + 13);
  const barras = [], batidas = [];
  let bar = 0;
  for (const [nivel, qtd] of estrutura) {
    for (let k = 0; k < qtd; k++, bar++) {
      const t0 = inicio + bar * 4 * beat;
      const grau = ESTILOS[estilo].prog[bar % ESTILOS[estilo].prog.length];
      compasso(S, estilo, t0, passo, bar, nivel, grau);
      barras.push({ t: +t0.toFixed(4), e: ENERGIA[nivel], n: nivel });
      for (let b = 0; b < 4; b++) batidas.push(+(t0 + b * beat).toFixed(4));
      yield (bar + 1) / totalBarras; // progresso (0..1)
    }
  }
  // acorde final
  const tf = inicio + totalBarras * 4 * beat;
  const E = ESTILOS[estilo];
  S.pad(tf, E.acorde.map((i) => E.tonica + 24 + i), 1.8, 0.04, 1000);
  S.kick(tf, 0.7, 45, 0.6);
  const dados = S.finalizar();
  return { dados, taxa: TAXA, mapa: { v: 1, origem: 'ensaio', bpm, batidas, fase: 0, barras, duracao: n / TAXA, confianca: 1 } };
}

// versão síncrona (usada dentro do worker)
export function sintetizarEnsaio(musica, aoProgresso = null) {
  const g = sintetizar(musica);
  let r = g.next();
  while (!r.done) { if (aoProgresso && typeof r.value === 'number') aoProgresso(r.value); r = g.next(); }
  return r.value;
}

let worker = null, seq = 0, workerVivo = false;
const pendentes = new Map();
function obterWorker() {
  if (worker !== null) return worker;
  try {
    worker = new Worker(new URL('./ensaio-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      workerVivo = true;
      const p = pendentes.get(e.data.id);
      if (!p) return;
      if (e.data.progresso !== undefined) { p.progresso && p.progresso(e.data.progresso); return; }
      pendentes.delete(e.data.id);
      if (e.data.erro) p.reserva(); else p.ok(e.data.res);
    };
    // navegadores sem worker de módulo (Safari/iOS antigos, alguns navegadores de celular) caem aqui
    worker.onerror = () => desistirDoWorker();
  } catch { worker = false; }
  return worker;
}

function desistirDoWorker() {
  if (worker) { try { worker.terminate(); } catch { /* já encerrado */ } }
  worker = false;
  for (const p of [...pendentes.values()]) p.reserva();
}

// true quando a geração roda fora da thread do jogo (então dá para preparar com antecedência)
export function ensaioEmSegundoPlano() { return !!obterWorker(); }

// reserva: na própria página, em fatias curtas para não travar o jogo
async function emBlocos(musica, aoProgresso) {
  const g = sintetizar(musica);
  let r = g.next(), desde = performance.now();
  while (!r.done) {
    if (performance.now() - desde > 14) {
      if (aoProgresso && typeof r.value === 'number') aoProgresso(r.value);
      await new Promise((ok) => setTimeout(ok, 0));
      desde = performance.now();
    }
    r = g.next();
  }
  return r.value;
}

// gera o áudio e o mapa exato do ensaio de uma música
export async function gerarEnsaio(musica, ctxAudio = null, aoProgresso = null) {
  const w = obterWorker();
  const res = w
    ? await new Promise((ok) => {
      const id = ++seq;
      // se o worker nunca respondeu e fica mudo (falha silenciosa em alguns navegadores), gera na própria página
      const reserva = () => { clearTimeout(vigia); if (!pendentes.delete(id)) return; emBlocos(musica, aoProgresso).then(ok); };
      const vigia = workerVivo ? 0 : setTimeout(() => { if (!workerVivo) desistirDoWorker(); }, 5000);
      pendentes.set(id, {
        ok: (v) => { clearTimeout(vigia); ok(v); },
        reserva,
        progresso: (f) => { clearTimeout(vigia); aoProgresso && aoProgresso(f); },
      });
      w.postMessage({ id, musica });
    })
    : await emBlocos(musica, aoProgresso);
  const n = res.dados.length;
  const buffer = ctxAudio ? ctxAudio.createBuffer(1, n, res.taxa) : new AudioBuffer({ length: n, sampleRate: res.taxa, numberOfChannels: 1 });
  buffer.copyToChannel(res.dados, 0);
  return { buffer, mapa: res.mapa };
}

// duração do ensaio sem precisar gerá-lo (mostrada na lista)
export function duracaoEnsaio(musica) {
  const { bpm } = musica.ensaio;
  const escala = bpm > 120 ? 2 : 1;
  const barras = ESTRUTURA.reduce((s, [, c]) => s + c * escala, 0);
  const duracao = 0.4 + barras * 4 * (60 / bpm) + 2.2;
  return Math.ceil(duracao * TAXA) / TAXA;
}
