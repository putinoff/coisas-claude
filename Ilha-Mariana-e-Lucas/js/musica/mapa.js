import { faseCompasso } from './analise.js';

// Mapa rítmico em uso: converte o tempo real da música (segundos) em posição de batida,
// compasso, frase e nível de energia. Tudo é função pura do tempo — nada acumula entre quadros,
// então pausa, retomada, busca e troca de música nunca desalinham a dança.

// escolhe o nível métrico mais próximo do pulso que a coreografia prefere (metade, igual ou dobro)
export function adaptarNivel(mapa, bpmPreferido) {
  const b = mapa.batidas;
  if (b.length < 8 || !bpmPreferido) return mapa;
  const bpm = mapa.bpm;
  const opcoes = [[0.5, bpm / 2], [1, bpm], [2, bpm * 2]];
  let [fator] = opcoes.reduce((m, o) => (Math.abs(Math.log2(o[1] / bpmPreferido)) < Math.abs(Math.log2(m[1] / bpmPreferido)) ? o : m));
  if (fator === 1) return mapa;
  if (fator === 0.5) {
    // paridade: o pulso verdadeiro tem ataques mais fortes que os contratempos
    let par = mapa.fase % 2;
    const ac = mapa.acentos;
    if (ac) {
      const media = (p) => { let s = 0, n = 0; for (let i = p; i < ac.forca.length; i += 2) { s += ac.forca[i]; n++; } return s / Math.max(1, n); };
      par = media(1) > media(0) * 1.08 ? 1 : media(0) > media(1) * 1.08 ? 0 : par;
    }
    const batidas = b.filter((_, i) => i % 2 === par);
    const sub = (v) => v.filter((_, i) => i % 2 === par);
    const fase = ac ? faseCompasso(sub(ac.grave), sub(ac.medio), ac.mudanca ? sub(ac.mudanca) : null) : (((mapa.fase - par) / 2) % 4 + 4) % 4;
    return { ...mapa, batidas, bpm: bpm / 2, fase, nivelMetrico: 0.5 };
  }
  const batidas = [];
  for (let i = 0; i < b.length; i++) {
    batidas.push(b[i]);
    if (i + 1 < b.length) batidas.push((b[i] + b[i + 1]) / 2);
  }
  return { ...mapa, batidas, bpm: bpm * 2, fase: (mapa.fase * 2) % 4, nivelMetrico: 2 };
}

export class Ritmo {
  constructor(mapa) {
    this.m = mapa;
    this.b = mapa.batidas;
    const n = this.b.length;
    this.ibiIni = n > 1 ? this.b[1] - this.b[0] : 0.6;
    this.ibiFim = n > 1 ? this.b[n - 1] - this.b[n - 2] : 0.6;
    this.fase = mapa.fase || 0;
    this.barras = mapa.barras || [];
  }

  // posição contínua em batidas (índice no vetor de batidas; extrapola antes/depois)
  posicao(t) {
    const b = this.b, n = b.length;
    if (!n) return t / 0.6;
    if (t <= b[0]) return (t - b[0]) / this.ibiIni;
    if (t >= b[n - 1]) return n - 1 + (t - b[n - 1]) / this.ibiFim;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b[m] <= t) lo = m; else hi = m; }
    return lo + (t - b[lo]) / (b[hi] - b[lo]);
  }

  // instante (s) de uma posição de batida
  tempoDe(pos) {
    const b = this.b, n = b.length;
    if (!n) return pos * 0.6;
    if (pos <= 0) return b[0] + pos * this.ibiIni;
    if (pos >= n - 1) return b[n - 1] + (pos - n + 1) * this.ibiFim;
    const i = Math.floor(pos);
    return b[i] + (pos - i) * (b[i + 1] - b[i]);
  }

  // duração local de uma batida (s)
  periodo(pos) {
    const n = this.b.length;
    if (n < 2) return 0.6;
    const i = Math.max(0, Math.min(n - 2, Math.floor(pos)));
    return this.b[i + 1] - this.b[i];
  }

  barraEm(t) {
    const br = this.barras;
    if (!br.length) return null;
    let lo = 0, hi = br.length - 1;
    if (t < br[0].t) return br[0];
    while (hi > lo) { const m = (lo + hi + 1) >> 1; if (br[m].t <= t) lo = m; else hi = m - 1; }
    return br[lo];
  }
  // nível de energia (0 calmo, 1 médio, 2 refrão)
  nivelEm(t) { const r = this.barraEm(t); return r ? r.n : 1; }
  // energia suave (interpolada entre compassos)
  energiaEm(t) {
    const br = this.barras;
    if (!br.length) return 0.5;
    if (t <= br[0].t) return br[0].e;
    const r = this.barraEm(t), i = br.indexOf(r);
    const prox = br[i + 1];
    if (!prox) return r.e;
    const k = Math.max(0, Math.min(1, (t - r.t) / (prox.t - r.t)));
    return r.e + (prox.e - r.e) * k;
  }
  // início (em tempo) do trecho de mesmo nível que contém t
  inicioSecao(t) {
    const br = this.barras;
    const r = this.barraEm(t);
    if (!r) return 0;
    let i = br.indexOf(r);
    while (i > 0 && br[i - 1].n === r.n) i--;
    return br[i].t;
  }

  get primeira() { return this.b.length ? this.b[0] : 0; }
  get ultima() { return this.b.length ? this.b[this.b.length - 1] : 0; }
}
