// Áudio 100% procedural (Web Audio): trilha original em clima de bossa nova natalina,
// ambiências (mar, cigarras, passarinhos, grilos, vento, gruta) e efeitos.
// Nada é baixado; nenhuma música existente é reproduzida.

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ---------------- composições ----------------
// acordes: por compasso, lista de { s: passo inicial (0..15), b: baixo, v: vozes }
const H_ILHA_A = [
  [{ s: 0, b: 41, v: [53, 57, 60, 64] }],
  [{ s: 0, b: 40, v: [52, 55, 58, 62] }, { s: 8, b: 45, v: [55, 57, 61, 64] }],
  [{ s: 0, b: 38, v: [53, 57, 60, 64] }],
  [{ s: 0, b: 43, v: [53, 58, 62, 65] }, { s: 8, b: 48, v: [52, 55, 58, 62] }],
  [{ s: 0, b: 46, v: [53, 57, 58, 62] }],
  [{ s: 0, b: 46, v: [53, 55, 58, 61] }],
  [{ s: 0, b: 45, v: [55, 60, 64, 67] }, { s: 8, b: 50, v: [54, 57, 60, 63] }],
  [{ s: 0, b: 43, v: [53, 58, 62, 65] }, { s: 8, b: 48, v: [52, 57, 58, 64] }],
];
const H_ILHA_B = [
  [{ s: 0, b: 38, v: [53, 57, 60, 65] }, { s: 8, b: 43, v: [53, 59, 62, 65] }],
  [{ s: 0, b: 48, v: [52, 55, 59, 64] }, { s: 8, b: 45, v: [55, 57, 61, 64] }],
  [{ s: 0, b: 38, v: [53, 57, 60, 64] }],
  [{ s: 0, b: 43, v: [53, 58, 62, 65] }, { s: 8, b: 48, v: [52, 55, 58, 62] }],
];
// melodia: [passo, nota, duração em passos]
const M_ILHA_A = [
  [[0, 72, 2], [2, 77, 2], [4, 79, 2], [6, 81, 6]],
  [[0, 79, 2], [2, 77, 2], [4, 74, 4], [10, 73, 4]],
  [[0, 74, 2], [2, 76, 2], [4, 77, 4], [8, 81, 6]],
  [[0, 79, 3], [4, 77, 2], [6, 76, 2], [8, 74, 2], [10, 72, 6]],
  [[0, 77, 2], [2, 81, 2], [4, 84, 6], [12, 82, 2], [14, 81, 2]],
  [[0, 79, 4], [6, 77, 2], [8, 73, 6]],
  [[0, 76, 2], [2, 77, 2], [4, 79, 2], [6, 81, 2], [8, 82, 4], [12, 81, 2], [14, 78, 2]],
  [[0, 79, 4], [4, 77, 2], [6, 76, 2], [8, 72, 8]],
];
const M_ILHA_B = [
  [[2, 81, 2], [4, 84, 2], [6, 86, 4], [12, 84, 2]],
  [[0, 83, 4], [6, 81, 2], [8, 79, 4], [12, 76, 4]],
  [[0, 77, 2], [2, 79, 2], [4, 81, 4], [10, 77, 2], [12, 74, 4]],
  [[0, 72, 2], [2, 74, 2], [4, 77, 2], [6, 79, 2], [8, 77, 8]],
];
const H_JOGO = [
  [{ s: 0, b: 41, v: [57, 60, 65] }], [{ s: 0, b: 38, v: [54, 57, 60] }],
  [{ s: 0, b: 43, v: [55, 58, 62] }], [{ s: 0, b: 48, v: [52, 58, 60] }],
];
const M_JOGO = [
  [[0, 77, 1], [2, 77, 1], [3, 79, 1], [6, 81, 2], [10, 79, 2], [12, 77, 2]],
  [[0, 78, 2], [3, 81, 1], [6, 84, 2], [10, 81, 2], [12, 78, 2]],
  [[0, 79, 1], [2, 82, 1], [4, 86, 2], [8, 84, 2], [11, 82, 1], [12, 79, 2]],
  [[0, 76, 2], [4, 79, 2], [6, 82, 2], [8, 81, 4], [14, 72, 2]],
];
const H_SEGREDO = [
  [{ s: 0, b: 38, v: [53, 57, 60, 64, 69] }], [{ s: 0, b: 46, v: [53, 57, 62, 65, 69] }],
  [{ s: 0, b: 43, v: [53, 57, 58, 62, 65] }], [{ s: 0, b: 45, v: [52, 55, 57, 62, 64] }],
];
const ESCALA = [62, 64, 65, 67, 69, 72, 74, 76, 77, 79, 81];

const TEMAS = {
  menu:    { bpm: 72, h: H_ILHA_A, m: M_ILHA_A, estilo: 'lento', reverb: 0.5 },
  ilha:    { bpm: 116, h: [...H_ILHA_A, ...H_ILHA_B], m: [...M_ILHA_A, ...M_ILHA_B], estilo: 'bossa', reverb: 0.28 },
  noite:   { bpm: 88, h: H_ILHA_A, m: M_ILHA_A, estilo: 'noite', reverb: 0.45 },
  jogo:    { bpm: 132, h: H_JOGO, m: M_JOGO, estilo: 'samba', reverb: 0.2 },
  segredo: { bpm: 60, h: H_SEGREDO, m: null, estilo: 'pad', reverb: 0.75 },
  mirante: { bpm: 74, h: H_ILHA_A, m: M_ILHA_A, estilo: 'mirante', reverb: 0.6 },
};

export class Audio {
  constructor() {
    this.ctx = null;
    this.vol = { geral: 0.8, musica: 0.55, efeitos: 0.8, ambiente: 0.6 };
    try { Object.assign(this.vol, JSON.parse(localStorage.getItem('ilha-volumes') || '{}')); } catch { /* padrão */ }
    this.tema = 'menu';
    this.temaAtual = null;
    this.cordas = new Map();
  }

  get ativo() { return !!this.ctx && this.ctx.state === 'running'; }

  iniciar() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // celular: buffers de saída maiores evitam estalos/cortes quando a CPU está ocupada com o 3D
    this.movel = matchMedia('(pointer: coarse)').matches;
    let c;
    try { c = new AC({ latencyHint: this.movel ? 'playback' : 'interactive' }); } catch { c = new AC(); }
    this.ctx = c;
    // antecedência do agendamento: no celular a thread da página engasga mais (renderização, GC)
    this.antecedencia = this.movel ? 0.4 : 0.2;
    this.geral = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    this.geral.connect(comp).connect(c.destination);
    this.bus = {};
    for (const k of ['musica', 'efeitos', 'ambiente']) { this.bus[k] = c.createGain(); this.bus[k].connect(this.geral); }
    // filtro de pausa na música
    this.filtroMus = c.createBiquadFilter();
    this.filtroMus.type = 'lowpass';
    this.filtroMus.frequency.value = 20000;
    this.musEntrada = c.createGain();
    this.musEntrada.connect(this.filtroMus).connect(this.bus.musica);
    // reverb
    this.reverb = c.createConvolver();
    this.reverb.buffer = this.criarIR(this.movel ? 1.6 : 2.8); // convolução longa pesa no celular
    this.envioRev = c.createGain();
    this.envioRev.gain.value = 0.3;
    this.envioRev.connect(this.reverb).connect(this.bus.musica);
    this.envioRevFx = c.createGain();
    this.envioRevFx.gain.value = 0.25;
    this.envioRevFx.connect(this.reverb);
    this.ruido = this.criarRuido(3);
    this.aplicarVolumes();
    this.criarAmbiencia();
    this.passo = 0; this.compasso = 0; this.proxima = c.currentTime + 0.1;
    this.timer = setInterval(() => this.agendar(), 25);
    const t = this.tema; this.tema = null; this.musica(t);
    this.precalcularCordas();
  }

  // as cordas do violão (Karplus-Strong) são calculadas uma vez por nota; calcular na hora de tocar
  // causava picos de CPU que atrasavam o agendamento. Aqui elas são feitas antes, uma por vez.
  precalcularCordas() {
    const notas = new Set();
    for (const T of Object.values(TEMAS)) {
      for (const compasso of T.h) for (const a of compasso) for (const v of a.v) { notas.add(v); notas.add(v + 12); }
    }
    const fila = [...notas].filter((m) => !this.cordas.has(m));
    const passo = () => {
      if (!fila.length) return;
      this.cordaBuffer(fila.shift());
      setTimeout(passo, 30);
    };
    setTimeout(passo, 200);
  }

  criarIR(seg) {
    const c = this.ctx, n = Math.floor(c.sampleRate * seg);
    const b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6);
    }
    return b;
  }
  criarRuido(seg) {
    const c = this.ctx, n = Math.floor(c.sampleRate * seg);
    const b = c.createBuffer(1, n, c.sampleRate);
    const d = b.getChannelData(0);
    let ult = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; ult = (ult + 0.02 * w) / 1.02; d[i] = w * 0.6 + ult * 3; }
    return b;
  }

  definirVolume(canal, v) {
    this.vol[canal] = v;
    try { localStorage.setItem('ilha-volumes', JSON.stringify(this.vol)); } catch { /* ignora */ }
    this.aplicarVolumes();
  }
  obterVolume(canal) { return this.vol[canal]; }
  aplicarVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.geral.gain.setTargetAtTime(this.vol.geral, t, 0.05);
    for (const k of ['musica', 'efeitos', 'ambiente']) this.bus[k].gain.setTargetAtTime(this.vol[k] * (k === 'musica' ? 0.8 : 1), t, 0.05);
  }

  pausar(sim) {
    this._pausado = sim;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musEntrada.gain.setTargetAtTime(this.trilhaMuda ? 0.0001 : sim ? 0.4 : 1, t, 0.2);
    this.filtroMus.frequency.setTargetAtTime(sim ? 900 : 20000, t, 0.2);
  }

  // a aba de músicas cala a trilha da ilha enquanto uma música está carregada
  silenciarTrilha(sim) {
    this.trilhaMuda = sim;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musEntrada.gain.cancelScheduledValues(t);
    this.musEntrada.gain.setTargetAtTime(sim ? 0.0001 : this._pausado ? 0.4 : 1, t, sim ? 0.08 : 0.6);
  }

  // ---------------- música ----------------
  musica(tema) {
    if (tema === this.tema) return;
    this.tema = tema;
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    // crossfade: abaixa, troca, sobe
    this.musEntrada.gain.cancelScheduledValues(t);
    this.musEntrada.gain.setTargetAtTime(0.0001, t, 0.6);
    clearTimeout(this._troca);
    this._troca = setTimeout(() => {
      this.temaAtual = tema ? TEMAS[tema] : null;
      this.compasso = 0; this.passo = 0;
      this.proxima = c.currentTime + 0.05;
      if (this.temaAtual) this.envioRev.gain.setTargetAtTime(this.temaAtual.reverb, c.currentTime, 0.3);
      this.musEntrada.gain.setTargetAtTime(this.trilhaMuda ? 0.0001 : 1, c.currentTime, 0.8);
      this.pararPad();
    }, 1400);
  }

  agendar() {
    const c = this.ctx;
    if (!c) return;
    const T = this.temaAtual;
    // a página ficou parada (aba em segundo plano, quadro muito pesado): em vez de tocar de uma vez
    // todas as notas atrasadas (o "embolado" que soa como travamento), pula para o presente no tempo certo
    if (this.proxima < c.currentTime - 0.03) {
      const dur = 60 / (T ? T.bpm : 100) / 4;
      while (this.proxima < c.currentTime + 0.02) {
        this.proxima += dur;
        this.passo++;
        if (this.passo >= 16) { this.passo = 0; this.compasso++; }
      }
    }
    while (this.proxima < c.currentTime + (this.antecedencia || 0.2)) {
      if (T && !this.trilhaMuda) this.tocarPasso(T, this.compasso, this.passo, this.proxima);
      const dur = 60 / (T ? T.bpm : 100) / 4;
      // swing leve nas semicolcheias pares
      const sw = T && (T.estilo === 'bossa' || T.estilo === 'noite') ? (this.passo % 2 ? -0.08 : 0.08) : 0;
      this.proxima += dur * (1 + sw);
      this.passo++;
      if (this.passo >= 16) { this.passo = 0; this.compasso++; }
    }
  }

  acordeEm(T, bar, passo) {
    const lista = T.h[bar % T.h.length];
    let a = lista[0];
    for (const x of lista) if (passo >= x.s) a = x;
    return a;
  }

  tocarPasso(T, bar, p, t) {
    const acorde = this.acordeEm(T, bar, p);
    const mudou = (T.h[bar % T.h.length].some((x) => x.s === p));
    const e = T.estilo;
    const passoDur = 60 / T.bpm / 4;
    if (e === 'bossa') {
      if (p === 0 || p === 8) this.baixo(acorde.b, t, 0.5);
      if (p === 6 || p === 14) this.baixo(acorde.b + 7, t, 0.3);
      const padrao = bar % 2 ? [0, 3, 6, 10, 13] : [2, 4, 7, 10, 12];
      if (padrao.includes(p) || mudou) this.violao(acorde.v, t, 0.2, 0.012);
      if (p % 2 === 0) this.shaker(t, p % 4 === 0 ? 0.05 : 0.03);
      if ([0, 3, 6, 10, 12].includes(p) && bar % 2 === 0) this.aro(t, 0.045);
      if (p === 0 && bar % 8 === 7) this.guizos(t, 0.04);
    } else if (e === 'noite' || e === 'mirante') {
      if (p === 0) this.baixo(acorde.b, t, 0.35);
      if (p === 0 || mudou) this.violao(acorde.v, t, 0.13, 0.06);
      if (p % 4 === 2) this.violao([acorde.v[(p / 2 + bar) % acorde.v.length] + (e === 'mirante' ? 12 : 0)], t, 0.08, 0);
      if (e === 'mirante' && p === 0) this.padNota(acorde.v.map((n) => n + 12), t, passoDur * 16, 0.035);
    } else if (e === 'lento') {
      if (p === 0) { this.baixo(acorde.b, t, 0.3); this.violao(acorde.v, t, 0.12, 0.09); }
      if (p === 8) this.violao(acorde.v.slice(1), t, 0.07, 0.07);
    } else if (e === 'samba') {
      if (p === 0) this.surdo(t, 0.25);
      if (p === 8) this.surdo(t, 0.45);
      if (p === 0 || p === 8) this.baixo(acorde.b, t, 0.45);
      if (p === 6 || p === 14) this.baixo(acorde.b + 7, t, 0.3);
      if ([2, 5, 7, 10, 13, 15].includes(p)) this.violao(acorde.v, t, 0.12, 0.004);
      this.shaker(t, p % 4 === 0 ? 0.06 : 0.035);
      if ([0, 3, 6, 10, 12].includes(p)) this.aro(t, 0.05);
      if (p % 4 === 2) this.guizos(t, 0.018);
    } else if (e === 'pad') {
      if (p === 0) this.padNota(acorde.v, t, passoDur * 16, 0.05);
      if (p === 0) this.baixo(acorde.b - 12, t, 0.2, 3);
      if (Math.random() < 0.18) this.celesta(ESCALA[Math.floor(Math.random() * ESCALA.length)] + 12, t, 0.05, 2.5);
    }
    // melodia
    if (T.m && e !== 'pad') {
      const frase = T.m[bar % T.m.length];
      const ciclo = Math.floor(bar / T.m.length);
      for (const [s, n, d] of frase) {
        if (s !== p) continue;
        if (e === 'noite' && (s % 4 !== 0)) continue; // mais esparsa
        if (e === 'lento' && s > 8) continue;
        const oit = e === 'mirante' ? 12 : 0;
        const vol = e === 'bossa' ? 0.1 : 0.085;
        if (ciclo % 3 === 2 && e === 'bossa' && Math.random() < 0.3) continue; // respiro
        this.celesta(n + oit, t, vol, d * passoDur * 1.4);
      }
    }
  }

  // ---------------- instrumentos ----------------
  cordaBuffer(m) {
    if (this.cordas.has(m)) return this.cordas.get(m);
    const c = this.ctx, sr = c.sampleRate;
    const n = Math.floor(sr * 1.8);
    const b = c.createBuffer(1, n, sr);
    const d = b.getChannelData(0);
    const per = Math.max(2, Math.round(sr / mtof(m)));
    const linha = new Float32Array(per);
    for (let i = 0; i < per; i++) linha[i] = (Math.random() * 2 - 1) * 0.8;
    // ataque macio (dedo, não palheta): suaviza o ruído inicial
    for (let k = 0; k < 2; k++) for (let i = 1; i < per; i++) linha[i] = (linha[i] + linha[i - 1]) * 0.5;
    let idx = 0;
    const amort = 0.4985 - (m - 40) * 0.00004;
    for (let i = 0; i < n; i++) {
      const prox = (idx + 1) % per;
      const v = linha[idx];
      linha[idx] = (v + linha[prox]) * amort;
      d[i] = v;
      idx = prox;
    }
    this.cordas.set(m, b);
    return b;
  }

  violao(notas, t, vol, arrasto = 0.015) {
    const c = this.ctx;
    notas.forEach((m, i) => {
      const s = c.createBufferSource();
      s.buffer = this.cordaBuffer(m);
      const g = c.createGain();
      g.gain.value = vol * (1 - i * 0.06);
      const f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 2600;
      s.connect(f).connect(g);
      g.connect(this.musEntrada); g.connect(this.envioRev);
      s.start(t + i * arrasto);
      s.stop(t + i * arrasto + 1.8);
    });
  }

  celesta(m, t, vol, dur = 0.6) {
    const c = this.ctx;
    const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
    const f = mtof(m);
    car.frequency.value = f; mod.frequency.value = f * 3.5;
    mg.gain.setValueAtTime(f * 1.8, t);
    mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.4);
    mod.connect(mg).connect(car.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.5, dur) + 0.8);
    car.connect(g);
    g.connect(this.musEntrada); g.connect(this.envioRev);
    const fim = t + Math.max(0.5, dur) + 0.9;
    car.start(t); mod.start(t); car.stop(fim); mod.stop(fim);
  }

  baixo(m, t, vol, dur = 0.5) {
    const c = this.ctx;
    const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
    o.frequency.value = mtof(m); o2.type = 'triangle'; o2.frequency.value = mtof(m) * 2;
    const g2 = c.createGain(); g2.gain.value = 0.18;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol * 0.55, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); o2.connect(g2).connect(g);
    g.connect(this.musEntrada);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  ruidoCurto(t, vol, dur, tipo, freq, q = 1, destino = this.musEntrada) {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.ruido;
    const f = c.createBiquadFilter();
    f.type = tipo; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(destino);
    s.start(t, Math.random() * 2, dur + 0.05);
    return g;
  }
  shaker(t, vol) { this.ruidoCurto(t, vol, 0.06, 'highpass', 6500); }
  aro(t, vol) { this.ruidoCurto(t, vol * 2, 0.04, 'bandpass', 1900, 4); }
  guizos(t, vol) { for (let i = 0; i < 4; i++) this.ruidoCurto(t + i * 0.035, vol, 0.12, 'bandpass', 8200, 6); }
  surdo(t, vol) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.25);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g).connect(this.musEntrada); o.start(t); o.stop(t + 0.5);
  }
  padNota(notas, t, dur, vol) {
    const c = this.ctx;
    for (const m of notas) {
      for (const det of [-6, 6]) {
        const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
        f.type = 'lowpass'; f.frequency.value = 900;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol * 0.35, t + dur * 0.4);
        g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.05);
        o.connect(f).connect(g); g.connect(this.musEntrada); g.connect(this.envioRev);
        o.start(t); o.stop(t + dur * 1.1);
      }
    }
  }
  pararPad() { /* as notas de pad terminam sozinhas */ }

  // ---------------- ambiência ----------------
  criarAmbiencia() {
    const c = this.ctx;
    const laco = (tipo, freq, q) => {
      const s = c.createBufferSource(); s.buffer = this.ruido; s.loop = true;
      const f = c.createBiquadFilter(); f.type = tipo; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain(); g.gain.value = 0;
      s.connect(f).connect(g).connect(this.bus.ambiente);
      s.start(0, Math.random() * 2);
      return { g, f };
    };
    this.amb = {
      mar: laco('lowpass', 520, 0.5),
      espuma: laco('bandpass', 2400, 0.6),
      vento: laco('bandpass', 600, 0.8),
      cigarra: laco('bandpass', 5600, 9),
      gruta: laco('lowpass', 300, 1),
    };
    // modulação da cigarra (pulsa)
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 38; lg.gain.value = 0.5;
    const am = c.createGain(); am.gain.value = 0.5;
    this.amb.cigarra.g.disconnect();
    this.amb.cigarra.g.connect(am).connect(this.bus.ambiente);
    lfo.connect(lg).connect(am.gain);
    lfo.start();
    this.tAves = 0; this.tGrilo = 0; this.tGota = 0;
  }

  atualizar(dt, info) {
    if (!this.ctx || !this.amb) return;
    const c = this.ctx, t = c.currentTime;
    const { hora = 12, zona = 'praca', proximidadeMar = 0, emJogo = false } = info || {};
    const noite = hora > 19.3 || hora < 5 ? 1 : hora > 18.3 ? hora - 18.3 : hora < 6 ? 6 - hora : 0;
    const dia = 1 - Math.min(1, noite);
    const seg = zona === 'segredo';
    const onda = 0.55 + 0.45 * Math.sin(t * 0.45) * Math.sin(t * 0.13 + 1);
    const alvo = (g, v) => g.gain.setTargetAtTime(Math.max(0, v), t, 0.4);
    alvo(this.amb.mar.g, seg ? 0.02 : (0.05 + proximidadeMar * 0.4) * onda);
    alvo(this.amb.espuma.g, seg ? 0 : proximidadeMar * 0.06 * Math.max(0, onda - 0.5) * 2);
    alvo(this.amb.vento.g, zona === 'mirante' ? 0.12 : 0.02);
    this.amb.vento.f.frequency.setTargetAtTime(500 + Math.sin(t * 0.3) * 200, t, 0.5);
    const cig = hora > 9 && hora < 17 ? Math.min(1, Math.min(hora - 9, 17 - hora)) : 0;
    alvo(this.amb.cigarra.g, seg ? 0 : cig * (zona === 'bosque' ? 0.03 : 0.012));
    alvo(this.amb.gruta.g, seg ? 0.1 : 0);
    // eventos esparsos
    this.tAves -= dt; this.tGrilo -= dt; this.tGota -= dt;
    if (!seg && dia > 0.5 && this.tAves <= 0) {
      this.tAves = (zona === 'bosque' ? 1.2 : 3.5) + Math.random() * 4;
      this.passarinho(t + Math.random() * 0.3, zona === 'bosque' ? 0.05 : 0.03);
    }
    if (!seg && noite > 0.5 && this.tGrilo <= 0) {
      this.tGrilo = 0.35 + Math.random() * 1.2;
      this.grilo(t, zona === 'bosque' ? 0.025 : 0.012);
    }
    if (seg && this.tGota <= 0) {
      this.tGota = 0.8 + Math.random() * 2.5;
      this.tom(1400 + Math.random() * 1200, t, 0.03, 0.25, 'sine', this.bus.ambiente, 0.5);
    }
  }

  passarinho(t, vol) {
    const c = this.ctx;
    const n = 2 + Math.floor(Math.random() * 4), base = 2400 + Math.random() * 1800;
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator(), g = c.createGain();
      const ti = t + i * (0.09 + Math.random() * 0.05);
      o.frequency.setValueAtTime(base, ti);
      o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.4), ti + 0.06);
      g.gain.setValueAtTime(0.0001, ti); g.gain.exponentialRampToValueAtTime(vol, ti + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, ti + 0.08);
      o.connect(g).connect(this.bus.ambiente); o.start(ti); o.stop(ti + 0.1);
    }
  }
  grilo(t, vol) {
    for (let i = 0; i < 3; i++) this.tom(4400 + Math.random() * 200, t + i * 0.06, vol, 0.035, 'sine', this.bus.ambiente);
  }

  tom(freq, t, vol, dur, tipo = 'sine', destino = this.bus.efeitos, rev = 0) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = tipo; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(destino);
    if (rev) { const gr = c.createGain(); gr.gain.value = rev; g.connect(gr).connect(this.envioRevFx); }
    o.start(t); o.stop(t + dur + 0.02);
    return o;
  }

  // ---------------- efeitos ----------------
  sfx(nome, op = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, v = op.volume ?? 1, p = op.tom ?? 1, E = this.bus.efeitos;
    const nota = (m, dt, vol, dur, tipo = 'sine', rev = 0.3) => this.tom(mtof(m) * p, t + dt, vol * v, dur, tipo, E, rev);
    switch (nome) {
      case 'passo': {
        const sup = op.superficie || 'grama';
        const cfg = { areia: ['lowpass', 900, 0.05, 0.09], pedra: ['bandpass', 2200, 0.05, 0.04], grama: ['lowpass', 1500, 0.03, 0.06], madeira: ['bandpass', 500, 0.08, 0.07], agua: ['bandpass', 1300, 0.07, 0.12] }[sup];
        this.ruidoCurto(t, cfg[2] * v, cfg[3], cfg[0], cfg[1] * (0.9 + Math.random() * 0.2), 1.2, E);
        break;
      }
      case 'interagir': nota(79, 0, 0.12, 0.12, 'triangle'); nota(86, 0.05, 0.08, 0.15, 'triangle'); break;
      case 'clique': nota(84, 0, 0.05, 0.05, 'triangle', 0); break;
      case 'abrir': this.ruidoCurto(t, 0.05 * v, 0.25, 'bandpass', 1200, 0.8, E); nota(72, 0.02, 0.05, 0.2, 'sine'); break;
      case 'coletar': [72, 76, 79, 84].forEach((m, i) => nota(m + 12, i * 0.07, 0.11, 0.5, 'triangle', 0.5)); break;
      case 'presente': [77, 81, 84, 89, 84, 89].forEach((m, i) => nota(m, i * 0.08, 0.1, 0.45, 'triangle', 0.5)); this.guizos(t, 0.05); break;
      case 'enfeite': nota(88 + Math.random() * 6, 0, 0.09, 0.6, 'sine', 0.6); nota(100, 0.01, 0.03, 0.3, 'sine', 0.3); break;
      case 'sino': {
        [1, 2.0, 2.4, 3.0, 4.2, 5.4].forEach((k, i) => {
          const o = c.createOscillator(), g = c.createGain();
          o.frequency.value = 196 * k; g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.14 * v / (i + 1), t + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5 - i * 0.4);
          o.connect(g).connect(E); const gr = c.createGain(); gr.gain.value = 0.6; g.connect(gr).connect(this.envioRevFx);
          o.start(t); o.stop(t + 3.6);
        });
        break;
      }
      case 'chute': {
        const o = c.createOscillator(), g = c.createGain();
        o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
        g.gain.setValueAtTime(0.35 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        o.connect(g).connect(E); o.start(t); o.stop(t + 0.2);
        this.ruidoCurto(t, 0.08 * v, 0.05, 'bandpass', 1200, 1, E);
        break;
      }
      case 'erro': nota(55, 0, 0.12, 0.25, 'triangle', 0.2); nota(52, 0.14, 0.12, 0.35, 'triangle', 0.2); break;
      case 'vitoria': [72, 76, 79, 84, 79, 84, 88].forEach((m, i) => { nota(m, i * 0.1, 0.1, 0.5, 'triangle', 0.5); if (i === 6) nota(m - 12, i * 0.1, 0.08, 1.2, 'sine', 0.5); }); this.guizos(t + 0.5, 0.05); break;
      case 'contagem': nota(76, 0, 0.12, 0.15, 'square', 0); break;
      case 'largada': nota(88, 0, 0.12, 0.4, 'square', 0.2); break;
      case 'pulo': { const o = this.tom(300 * p, t, 0.06 * v, 0.14, 'sine', E); o.frequency.exponentialRampToValueAtTime(520 * p, t + 0.12); break; }
      case 'latido': {
        for (let i = 0; i < 2; i++) {
          const ti = t + i * 0.18;
          const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
          o.type = 'sawtooth'; o.frequency.setValueAtTime(520, ti); o.frequency.exponentialRampToValueAtTime(330, ti + 0.1);
          f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 2;
          g.gain.setValueAtTime(0.0001, ti); g.gain.exponentialRampToValueAtTime(0.18 * v, ti + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, ti + 0.12);
          o.connect(f).connect(g).connect(E); o.start(ti); o.stop(ti + 0.14);
        }
        break;
      }
      case 'foto': this.ruidoCurto(t, 0.25 * v, 0.03, 'highpass', 3000, 1, E); this.ruidoCurto(t + 0.07, 0.15 * v, 0.05, 'bandpass', 1500, 1, E); break;
      case 'brilho': for (let i = 0; i < 8; i++) nota(84 + [0, 4, 7, 11, 14, 16, 19, 23][i], i * 0.06, 0.05, 0.8, 'sine', 0.8); break;
      case 'agua': this.ruidoCurto(t, 0.12 * v, 0.25, 'bandpass', 900, 1, E); break;
      case 'porta': this.ruidoCurto(t, 0.25 * v, 0.06, 'bandpass', 380, 2, E); this.ruidoCurto(t + 0.22, 0.25 * v, 0.06, 'bandpass', 380, 2, E); break;
      case 'sentar': this.ruidoCurto(t, 0.06 * v, 0.2, 'bandpass', 700, 0.7, E); break;
      case 'fogos': { const o = this.tom(900, t, 0.05 * v, 1.0, 'sine', E); o.frequency.exponentialRampToValueAtTime(2200, t + 0.9); this.ruidoCurto(t, 0.04 * v, 0.9, 'highpass', 3000, 1, E); break; }
      case 'estouro': {
        const g = this.ruidoCurto(t, 0.35 * v, 0.6, 'lowpass', 1400, 0.7, E);
        const gr = c.createGain(); gr.gain.value = 0.6; g.connect(gr).connect(this.envioRevFx);
        for (let i = 0; i < 10; i++) this.ruidoCurto(t + 0.3 + Math.random() * 0.8, 0.05 * v, 0.03, 'highpass', 4000, 1, E);
        break;
      }
      default: break;
    }
  }
}
