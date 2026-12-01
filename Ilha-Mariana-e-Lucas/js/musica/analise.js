// Análise rítmica de um áudio (sem rede, sem bibliotecas): gera o "mapa de batidas" da música.
//  1. envelope de ataques (fluxo espectral em bandas logarítmicas, ~11,6 ms por quadro);
//  2. andamento pela autocorrelação do envelope, com preferência suave perto de um centro;
//  3. batidas por programação dinâmica (Ellis 2007) — segue pequenas variações de andamento;
//  4. cabeça de compasso pela energia grave em cada uma das 4 fases;
//  5. energia por compasso → níveis (calmo, médio, refrão) usados pelas coreografias.
// Funções puras: rodam no worker, na thread principal ou no Node (testes).

export const VERSAO_ANALISE = 3;

const N = 1024; // janela da FFT
const SALTO = 256; // passo entre quadros

// ---------- FFT radix-2 (in-place) ----------
function criarFFT(n) {
  const rev = new Uint32Array(n);
  const bits = Math.log2(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = -Math.sin((2 * Math.PI * i) / n); }
  return (re, im) => {
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let tam = 2; tam <= n; tam <<= 1) {
      const meio = tam >> 1, passo = n / tam;
      for (let i = 0; i < n; i += tam) {
        for (let k = 0; k < meio; k++) {
          const wr = cos[k * passo], wi = sin[k * passo];
          const a = i + k, b = a + meio;
          const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
  };
}

// mistura os canais em mono e reduz a taxa para ~22 kHz (média em caixa)
function preparar(canais, sr) {
  const n = canais[0].length;
  const fator = Math.max(1, Math.round(sr / 22050));
  const m = Math.floor(n / fator);
  const out = new Float32Array(m);
  const k = 1 / (canais.length * fator);
  for (let i = 0; i < m; i++) {
    let s = 0;
    for (const c of canais) for (let j = 0; j < fator; j++) s += c[i * fator + j];
    out[i] = s * k;
  }
  return { x: out, sr: sr / fator };
}

// ---------- 1. envelope de ataques ----------
export function envelope(canais, srOriginal) {
  const { x, sr } = preparar(canais, srOriginal);
  const fft = criarFFT(N);
  const hann = new Float64Array(N);
  for (let i = 0; i < N; i++) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  // bandas logarítmicas de 30 Hz a 8 kHz
  const NB = 48, fMin = 30, fMax = Math.min(8000, sr / 2 - 1);
  const limites = [];
  for (let b = 0; b <= NB; b++) limites.push(Math.max(1, Math.round((fMin * Math.pow(fMax / fMin, b / NB)) * N / sr)));
  for (let b = 1; b <= NB; b++) if (limites[b] <= limites[b - 1]) limites[b] = limites[b - 1] + 1;
  const kGrave = Math.round((150 * N) / sr);
  const kMedIni = Math.round((1000 * N) / sr), kMedFim = Math.round((5000 * N) / sr);
  const quadros = Math.floor(x.length / SALTO) + 1;
  const fluxo = new Float32Array(quadros), grave = new Float32Array(quadros), medio = new Float32Array(quadros), rms = new Float32Array(quadros);
  const bIni = limites.findIndex((k) => k >= kGrave), bFim = Math.max(bIni + 1, limites.findIndex((k) => k >= Math.round((2000 * N) / sr)));
  const NH = bFim - bIni, harm = new Float32Array(quadros * NH);
  const re = new Float64Array(N), im = new Float64Array(N);
  let ant = new Float64Array(NB), atual = new Float64Array(NB);
  for (let q = 0; q < quadros; q++) {
    const centro = q * SALTO; // quadros centrados: o quadro q representa o instante q*SALTO/sr
    let soma2 = 0;
    for (let i = 0; i < N; i++) {
      const idx = centro - N / 2 + i;
      const v = idx >= 0 && idx < x.length ? x[idx] : 0;
      re[i] = v * hann[i]; im[i] = 0;
      soma2 += v * v;
    }
    rms[q] = Math.sqrt(soma2 / N);
    fft(re, im);
    let f = 0, g = 0, md = 0;
    for (let b = 0; b < NB; b++) {
      let e = 0;
      for (let k = limites[b]; k < limites[b + 1]; k++) e += re[k] * re[k] + im[k] * im[k];
      atual[b] = Math.log1p(1000 * Math.sqrt(e / (limites[b + 1] - limites[b])));
      const d = atual[b] - ant[b];
      if (q > 0 && d > 0) {
        f += d;
        if (limites[b + 1] <= kGrave + 1) g += d;
        else if (limites[b] >= kMedIni && limites[b + 1] <= kMedFim) md += d;
      }
    }
    fluxo[q] = f; grave[q] = g; medio[q] = md;
    for (let b = 0; b < NH; b++) harm[q * NH + b] = atual[bIni + b];
    const t = ant; ant = atual; atual = t;
  }
  return { fluxo, grave, medio, rms, harm, NH, fps: sr / SALTO, duracao: x.length / sr };
}

// remove a tendência lenta e normaliza pelo desvio
function normalizar(o, fps) {
  const n = o.length, r = Math.round(fps * 0.4);
  const acum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) acum[i + 1] = acum[i] + o[i];
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - r), b = Math.min(n, i + r + 1);
    out[i] = Math.max(0, o[i] - (acum[b] - acum[a]) / (b - a));
  }
  let s = 0;
  for (let i = 0; i < n; i++) s += out[i] * out[i];
  const dp = Math.sqrt(s / Math.max(1, n)) || 1;
  for (let i = 0; i < n; i++) out[i] /= dp;
  return out;
}

// ---------- 2. andamento ----------
// candidatos de andamento: picos da autocorrelação (com pente) ponderados por uma preferência suave
export function estimarAndamento(o, fps, centro = 110, min = 50, max = 210, largura = 0.9) {
  const lagMin = Math.floor((60 * fps) / max), lagMax = Math.ceil((60 * fps) / min);
  const lagTopo = lagMax * 4 + 2;
  const n = o.length;
  // autocorrelação média em janelas de ~12 s (robusta a trechos sem bateria)
  const W = Math.min(n, Math.round(fps * 12)), passo = Math.round(W / 2);
  const ac = new Float64Array(lagTopo + 1);
  for (let ini = 0; ; ini += passo) {
    const fim = Math.min(n, ini + W);
    for (let L = 1; L <= lagTopo; L++) {
      let s = 0;
      for (let i = ini + L; i < fim; i++) s += o[i] * o[i - L];
      ac[L] += s / Math.max(1, fim - ini - L);
    }
    if (fim >= n) break;
  }
  // pente: o pulso verdadeiro também se repete em 2 e 4 batidas (meio compasso e compasso)
  const pente = (L) => {
    let s = 0;
    for (const k of [1, 2, 4]) {
      const x = L * k, i = Math.floor(x), f = x - i;
      s += (ac[i] * (1 - f) + ac[Math.min(lagTopo, i + 1)] * f) / k;
    }
    return s;
  };
  const pont = new Float64Array(lagMax + 2);
  for (let L = lagMin; L <= lagMax; L++) {
    const bpm = (60 * fps) / L;
    pont[L] = pente(L) * Math.exp(-0.5 * Math.pow(Math.log2(bpm / centro) / largura, 2));
  }
  // picos locais, do mais forte ao mais fraco
  const picos = [];
  for (let L = lagMin + 1; L < lagMax; L++) if (pont[L] > pont[L - 1] && pont[L] >= pont[L + 1] && pont[L] > 0) picos.push(L);
  picos.sort((a, b) => pont[b] - pont[a]);
  return picos.slice(0, 6).map((Lm) => {
    const a = pente(Lm - 1), b = pente(Lm), c = pente(Lm + 1);
    const den = a - 2 * b + c;
    const desloc = den < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
    return (60 * fps) / (Lm + desloc);
  });
}

// valor do envelope perto de uma posição (máximo em ±2 quadros)
function valorEm(o, q) {
  const i = Math.round(q);
  let m = 0;
  for (let k = -2; k <= 2; k++) { const v = o[i + k]; if (v > m) m = v; }
  return m;
}

// picos do envelope (ataques reais)
function picosDe(o) {
  const p = [];
  for (let i = 2; i < o.length - 2; i++) if (o[i] > 0.6 && o[i] >= o[i - 1] && o[i] > o[i + 1] && o[i] >= o[i - 2] && o[i] >= o[i + 2]) p.push(i);
  return p;
}

// quanto da energia dos ataques cai numa grade RÍGIDA de semicolcheias do andamento dado
// (fase reajustada a cada janela de 8 s para tolerar pequenas derivas)
function ajusteGrade(o, picos, fps, bpm) {
  const passo = (60 * fps) / bpm / 4, sigma = 0.022 * fps, J = Math.round(8 * fps);
  let soma = 0, total = 0;
  for (let ini = 0, k = 0; ini < o.length; ini += J) {
    const lista = [];
    while (k < picos.length && picos[k] < ini + J) lista.push(picos[k++]);
    if (!lista.length) continue;
    let melhor = 0;
    for (let f = 0; f < 16; f++) {
      const fase = (f / 16) * passo;
      let s = 0;
      for (const pk of lista) {
        const r = (pk - fase) / passo, d = Math.abs(r - Math.round(r)) * passo;
        s += o[pk] * Math.exp(-0.5 * (d / sigma) ** 2);
      }
      if (s > melhor) melhor = s;
    }
    soma += melhor;
    for (const pk of lista) total += o[pk];
  }
  if (!total) return 0;
  // desconta o acerto "por acaso": grades mais densas (andamentos rápidos) acertam mais à toa
  const acaso = Math.min(0.95, (Math.sqrt(2 * Math.PI) * sigma) / passo);
  return (soma / total - acaso) / (1 - acaso);
}

// escolhe o andamento entre os candidatos (cada um levado à oitava mais próxima do centro):
// vence o que explica os ataques com uma grade regular de semicolcheias. Relações erradas
// (2:3, 3:4, 4:5) deixam ataques fora da grade; a preferência pelo centro só desempata.
export function escolherAndamento(o, fps, centro = 110, largura = 0.9) {
  const brutos = estimarAndamento(o, fps, centro, 50, 210, largura);
  const cands = [];
  for (let b of brutos) {
    while (b > centro * Math.SQRT2) b /= 2;
    while (b < centro / Math.SQRT2) b *= 2;
    if (!cands.some((c) => Math.abs(c / b - 1) < 0.03)) cands.push(b);
  }
  const picos = picosDe(o);
  let melhor = null;
  for (const bpm of cands) {
    const ajuste = ajusteGrade(o, picos, fps, bpm);
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / centro) / Math.max(largura, 0.5), 2));
    const nota = ajuste * (0.8 + 0.2 * prior);
    if (!melhor || nota > melhor.nota) melhor = { bpm, nota, ajuste };
  }
  const bpm = melhor ? melhor.bpm : centro;
  return { bpm, q: rastrearBatidas(o, fps, bpm), ajuste: melhor ? melhor.ajuste : 0 };
}

// ---------- 3. batidas por programação dinâmica ----------
export function rastrearBatidas(o, fps, bpm, rigidez = 250) {
  const n = o.length;
  const P = (60 * fps) / bpm;
  // pontuação local: envelope suavizado por uma gaussiana estreita
  const r = Math.round(P);
  const ker = [];
  for (let k = -r; k <= r; k++) ker.push(Math.exp(-0.5 * Math.pow((k * 32) / P, 2)));
  const local = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = -r; k <= r; k++) { const j = i + k; if (j >= 0 && j < n) s += o[j] * ker[k + r]; }
    local[i] = s;
  }
  let maxLocal = 0;
  for (let i = 0; i < n; i++) if (local[i] > maxLocal) maxLocal = local[i];
  const limiar = 0.01 * maxLocal;
  const acum = new Float64Array(n), volta = new Int32Array(n).fill(-1);
  const jMin = Math.round(2 * P), jMax = Math.max(1, Math.round(P / 2));
  const pesos = new Float64Array(jMin + 1);
  for (let d = jMax; d <= jMin; d++) pesos[d] = -rigidez * Math.pow(Math.log(d / P), 2);
  let primeiro = true;
  for (let i = 0; i < n; i++) {
    let melhor = -Infinity, arg = -1;
    for (let d = jMax; d <= jMin && i - d >= 0; d++) {
      const v = acum[i - d] + pesos[d];
      if (v > melhor) { melhor = v; arg = i - d; }
    }
    if (primeiro || arg < 0) { acum[i] = local[i]; volta[i] = -1; }
    else { acum[i] = local[i] + melhor; volta[i] = arg; }
    if (primeiro && local[i] >= limiar) primeiro = false;
  }
  // última batida: máximo local da pontuação acumulada acima de metade da mediana
  const maximos = [];
  for (let i = 1; i < n - 1; i++) if (acum[i] > acum[i - 1] && acum[i] >= acum[i + 1]) maximos.push(acum[i]);
  maximos.sort((x, y) => x - y);
  const med = maximos.length ? maximos[Math.floor(maximos.length / 2)] : 0;
  let ultimo = n - 1;
  for (let i = n - 2; i > 0; i--) if (acum[i] > acum[i - 1] && acum[i] >= acum[i + 1] && acum[i] >= 0.5 * med) { ultimo = i; break; }
  const quadros = [];
  for (let i = ultimo; i >= 0; i = volta[i]) quadros.push(i);
  quadros.reverse();
  // corta batidas fracas no começo e no fim (silêncio, fade)
  const forca = quadros.map((q) => local[q]);
  const suave = forca.map((_, i) => {
    let s = 0, w = 0;
    for (let k = -2; k <= 2; k++) { const j = i + k; if (j >= 0 && j < forca.length) { const h = 1 - Math.abs(k) / 3; s += forca[j] * h; w += h; } }
    return s / w;
  });
  const lim = 0.5 * Math.sqrt(suave.reduce((s, v) => s + v * v, 0) / Math.max(1, suave.length));
  let a = 0, b = quadros.length;
  while (a < b && suave[a] <= lim) a++;
  while (b > a && suave[b - 1] <= lim) b--;
  // refinamento sub-quadro: vértice da parábola no pico local do envelope (±2 quadros)
  return quadros.slice(a, b).map((q) => {
    let m = q;
    for (let k = -2; k <= 2; k++) if (q + k > 0 && q + k < n - 1 && o[q + k] > o[m]) m = q + k;
    if (m <= 0 || m >= n - 1) return m;
    const y0 = o[m - 1], y1 = o[m], y2 = o[m + 1];
    const den = y0 - 2 * y1 + y2;
    const d = den < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (y0 - y2)) / den)) : 0;
    return m + d;
  });
}

// ---------- 4 e 5. compassos e energia ----------
function percentil(lista, p) {
  if (!lista.length) return 0;
  const s = [...lista].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
}

// cabeça de compasso: onde o acorde muda e o bumbo bate (não a caixa) — pistas clássicas de compasso
export function faseCompasso(G, M, H = null) {
  const s = [0, 0, 0, 0], sm = [0, 0, 0, 0], sh = [0, 0, 0, 0], c = [0, 0, 0, 0];
  G.forEach((g, i) => { s[i % 4] += g; sm[i % 4] += M[i] || 0; sh[i % 4] += H ? H[i] || 0 : 0; c[i % 4]++; });
  for (let k = 0; k < 4; k++) { s[k] /= Math.max(1, c[k]); sm[k] /= Math.max(1, c[k]); sh[k] /= Math.max(1, c[k]); }
  let fase = 0, melhor = -Infinity;
  for (let f = 0; f < 4; f++) {
    const nota = s[f] + 0.35 * s[(f + 2) % 4] - 0.3 * sm[f] + 1.2 * sh[f];
    if (nota > melhor) { melhor = nota; fase = f; }
  }
  return fase;
}

export function estruturar(batidas, env, oNorm) {
  const { grave, rms, fps } = env;
  // fase da cabeça de compasso: onde o grave bate mais forte
  const { medio } = env;
  const forca = [], graves = [], medios = [];
  batidas.forEach((t) => {
    const q = Math.round((t + ATRASO_DETECTOR) * fps);
    let g = 0, m = 0, a = 0;
    for (let k = -2; k <= 2; k++) { g = Math.max(g, grave[q + k] || 0); m = Math.max(m, medio[q + k] || 0); a = Math.max(a, oNorm[q + k] || 0); }
    forca.push(a); graves.push(g); medios.push(m);
  });
  // mudança harmônica: espectro médio de cada batida comparado ao da anterior (acordes mudam no compasso)
  const { harm, NH } = env;
  const medias = batidas.map((t, i) => {
    const q0 = Math.max(0, Math.round(t * fps)), q1 = Math.max(q0 + 1, Math.round((batidas[i + 1] ?? t + 0.5) * fps));
    const v = new Float32Array(NH);
    let n = 0;
    for (let q = q0; q < q1 && q * NH < harm.length; q++, n++) for (let b = 0; b < NH; b++) v[b] += harm[q * NH + b];
    if (n) for (let b = 0; b < NH; b++) v[b] /= n;
    return v;
  });
  const mudancas = medias.map((v, i) => {
    if (!i) return 0;
    let d = 0;
    for (let b = 0; b < NH; b++) d += Math.abs(v[b] - medias[i - 1][b]);
    return d;
  });
  const norm = (v) => { const md = v.reduce((s, x) => s + x, 0) / Math.max(1, v.length) || 1; return v.map((x) => +(x / md).toFixed(2)); };
  const acentos = { forca: norm(forca), grave: norm(graves), medio: norm(medios), mudanca: norm(mudancas) };
  const fase = faseCompasso(acentos.grave, acentos.medio, acentos.mudanca);
  // compassos (começam em fase, fase+4, ...); o pedaço antes da primeira cabeça vira anacruse
  const barras = [];
  for (let i = fase; i < batidas.length; i += 4) {
    const t0 = batidas[i];
    const t1 = i + 4 < batidas.length ? batidas[i + 4] : t0 + 4 * (batidas[Math.min(i + 1, batidas.length - 1)] - t0 || 0.5);
    const q0 = Math.max(0, Math.floor(t0 * fps)), q1 = Math.min(rms.length, Math.max(q0 + 1, Math.floor(t1 * fps)));
    let s = 0, a = 0;
    for (let q = q0; q < q1; q++) { s += rms[q] * rms[q]; a += oNorm[q]; }
    const db = 10 * Math.log10(s / (q1 - q0) + 1e-9);
    barras.push({ t: t0, db, densidade: a / (q1 - q0) });
  }
  const dbs = barras.map((b) => b.db), dens = barras.map((b) => b.densidade);
  const d10 = percentil(dbs, 0.1), d95 = percentil(dbs, 0.95);
  const o10 = percentil(dens, 0.1), o95 = percentil(dens, 0.95);
  const bruta = barras.map((b) => 0.7 * Math.max(0, Math.min(1, (b.db - d10) / Math.max(1, d95 - d10))) + 0.3 * Math.max(0, Math.min(1, (b.densidade - o10) / Math.max(1e-6, o95 - o10))));
  const e = bruta.map((_, i) => (bruta[Math.max(0, i - 1)] + 2 * bruta[i] + bruta[Math.min(bruta.length - 1, i + 1)]) / 4);
  const t1 = Math.max(0.3, percentil(e, 0.35)), t2 = Math.max(t1 + 0.12, percentil(e, 0.72));
  let nivel = 1;
  const niveis = e.map((v) => {
    // histerese: só muda de nível com folga
    if (nivel === 2 && v < t2 - 0.06) nivel = v < t1 ? 0 : 1;
    else if (nivel === 0 && v > t1 + 0.06) nivel = v > t2 ? 2 : 1;
    else if (nivel === 1) nivel = v > t2 ? 2 : v < t1 ? 0 : 1;
    return nivel;
  });
  // trechos curtos (< 2 compassos) herdam o nível anterior
  for (let i = 1; i < niveis.length - 1; i++) if (niveis[i] !== niveis[i - 1] && niveis[i] !== niveis[i + 1]) niveis[i] = niveis[i - 1];
  return { fase, acentos, barras: barras.map((b, i) => ({ t: +b.t.toFixed(4), e: +e[i].toFixed(3), n: niveis[i] })) };
}

// ---------- tudo junto ----------
export function analisar(canais, sr, { bpmCentro = 110, largura = 0.9 } = {}) {
  const env = envelope(canais, sr);
  // o grave (bumbo) pesa mais: poucas bandas, mas é ele que marca o pulso na maioria dos estilos
  const misto = env.fluxo.map((v, i) => v + PESO_GRAVE * env.grave[i]);
  const o = normalizar(misto, env.fps);
  const { bpm, q: quadros } = escolherAndamento(o, env.fps, bpmCentro, largura);
  // atraso médio do detector (calibrado com batidas sintéticas conhecidas: ver testes)
  const batidas = quadros.map((q) => q / env.fps - ATRASO_DETECTOR).filter((t) => t >= 0);
  const { fase, barras, acentos } = estruturar(batidas, env, o);
  // confiança: quanto o envelope é mais forte nas batidas do que no geral
  let nas = 0, geral = 0;
  for (const t of batidas) nas += o[Math.round((t + ATRASO_DETECTOR) * env.fps)] || 0;
  for (let i = 0; i < o.length; i++) geral += o[i];
  const confianca = batidas.length ? (nas / batidas.length) / Math.max(1e-6, geral / o.length) : 0;
  const ibi = [];
  for (let i = 1; i < batidas.length; i++) ibi.push(batidas[i] - batidas[i - 1]);
  const bpmMediano = ibi.length ? 60 / percentil(ibi, 0.5) : bpm;
  return {
    v: VERSAO_ANALISE, origem: 'analise', bpm: +bpmMediano.toFixed(2),
    batidas: batidas.map((t) => +t.toFixed(4)), fase, barras, acentos,
    duracao: env.duracao, confianca: +confianca.toFixed(2),
  };
}

// o fluxo espectral registra o ataque um pouco depois do início real (janela de 46 ms)
export const PESO_GRAVE = 2;
export const ATRASO_DETECTOR = -0.009;
