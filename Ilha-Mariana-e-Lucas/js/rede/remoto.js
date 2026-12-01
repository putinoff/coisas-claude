// Personagem do parceiro: reproduz os retratos recebidos com um pequeno atraso proposital,
// interpolando entre dois retratos conhecidos (movimento contínuo, sem trancos).
//  - Linha do tempo: cada retrato traz o horário do relógio de quem enviou. Para não depender de
//    relógios acertados, a conversão usa a menor diferença (chegada − envio) recente: ela
//    corresponde à entrega mais rápida, e o atraso de reprodução absorve o resto da variação.
//    Essa referência e o atraso mudam DESLIZANDO (no máximo 6% do tempo real), nunca de uma vez:
//    a reprodução só acelera ou desacelera um pouco, sem saltos de posição.
//  - O atraso se adapta à rede: intervalo entre retratos + dispersão do tempo de entrega
//    (percentil 90 menos o mínimo), entre 100 e 400 ms.
//  - Depois de um tempo parado (retratos a 1/s), o primeiro retrato em movimento ganha um retrato
//    de "espera" logo antes dele, para a caminhada não ser esticada pelo intervalo longo.
//  - Correções que ainda sobrarem (rede muito irregular) são absorvidas em ~0,15 s, sem pulo.
//  - Se os retratos atrasam, extrapola pela velocidade por no máximo 250 ms e depois espera.
//  - Saltos grandes (início de minigame, sentar num banco, troca de personagem) não são
//    interpolados: o personagem aparece direto no lugar novo.
import { amortecerAng } from '../nucleo/util.js';

const MAX_RETRATOS = 40;
const EXTRAPOLA_MS = 250;

const lerpAng = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class Remoto {
  constructor() { this.limpar(); }

  limpar() {
    this.buf = [];
    this.ultimoI = -1;
    this.difs = [];
    this.chegadas = [];
    this.atraso = 160;       // alvo do atraso de reprodução (ms)
    this.atrasoUsado = 160;  // atraso efetivo (desliza até o alvo)
    this.base = null;        // relógio local − relógio de quem envia (ms), efetiva
    this.baseAlvo = null;
    this.ultAmostra = null;
    this.tp = null;
    this.ultimo = null;
    this.saltou = false;
    this.chaveEstado = '';
    this.ofs = [0, 0];
    this.alvoAnt = null;
  }

  get temDados() { return this.buf.length > 0; }

  // r: retrato validado; chegada: relógio local na chegada (ms)
  receber(r, chegada) {
    // fora de ordem ou repetido (numeração bem menor = o outro aparelho recomeçou: recarregou a página)
    if (r.i <= this.ultimoI && this.ultimoI - r.i < 200) return;
    if (r.i < this.ultimoI) { this.buf = []; this.difs = []; this.base = null; }
    this.ultimoI = r.i;
    // janela dos últimos 6 s (e pelo menos 5 amostras): a referência acompanha mudanças da rede
    this.difs.push({ d: chegada - r.t, em: chegada });
    while (this.difs.length > 5 && (chegada - this.difs[0].em > 6000 || this.difs.length > 80)) this.difs.shift();
    this.baseAlvo = Math.min(...this.difs.map((x) => x.d));
    if (this.base === null || Math.abs(this.baseAlvo - this.base) > 1500) this.base = this.baseAlvo; // relógio do outro mudou de vez
    // os horários ficam no relógio de quem enviou (t), convertidos só na hora de reproduzir
    let t = r.t;
    const ant = this.buf[this.buf.length - 1];
    let salto = this.tp !== null && r.tp !== this.tp;
    if (ant) {
      const dt = Math.max(1, t - ant.t) / 1000;
      const d = Math.hypot(r.p[0] - ant.p[0], r.p[2] - ant.p[2]);
      if (d > 4 && d / dt > 14) salto = true; // mais rápido do que alguém consegue correr
      if (t <= ant.t) t = ant.t + 1;
    }
    this.tp = r.tp;
    const novo = { ...r, t };
    if (salto || !ant) { this.buf = [novo]; this.saltou = true; }
    else {
      // estava parado e voltou a andar: até 100 ms antes deste retrato ele ainda estava parado
      if (novo.t - ant.t > 250 && ant.v < 0.05) this.buf.push({ ...ant, t: novo.t - 100 });
      this.buf.push(novo);
    }
    if (this.buf.length > MAX_RETRATOS) this.buf.shift();
    this.ultimo = novo;
    // dispersão da entrega → atraso de reprodução (precisa caber o retrato seguinte, 100 ms depois)
    if (this.difs.length > 5) {
      const ord = this.difs.map((x) => x.d).sort((a, b) => a - b);
      const disp = ord[Math.floor((ord.length - 1) * 0.9)] - ord[0];
      this.atraso = Math.max(100, Math.min(400, disp + 100 + 35));
    }
  }

  // estado interpolado para o instante local "agora" (ms)
  amostrar(agora) {
    const b = this.buf;
    if (!b.length) return null;
    // referência e atraso deslizam até o alvo (no máximo 6% do tempo que passou)
    const passou = this.ultAmostra === null ? 0 : Math.min(100, Math.max(0, agora - this.ultAmostra));
    this.ultAmostra = agora;
    const lim = passou * 0.06;
    this.base += Math.max(-lim, Math.min(lim, this.baseAlvo - this.base));
    // aumentar o atraso é urgente (faltam retratos): até 15%; diminuir, devagar
    const dA = this.atraso - this.atrasoUsado;
    this.atrasoUsado += dA > 0 ? Math.min(dA, passou * 0.15) : Math.max(dA, -lim);
    const t = agora - this.base - this.atrasoUsado; // instante a reproduzir, no relógio de quem enviou
    if (t <= b[0].t || b.length === 1) return b[0];
    for (let k = b.length - 1; k > 0; k--) {
      const a = b[k - 1], c = b[k];
      if (t >= a.t && t <= c.t) {
        const f = (t - a.t) / Math.max(1, c.t - a.t);
        if (k > 2) b.splice(0, k - 2); // descarta o que já passou
        const perto = f < 0.5 ? a : c; // estado e pose mudam no retrato mais próximo
        return {
          ...perto,
          p: [a.p[0] + (c.p[0] - a.p[0]) * f, a.p[1] + (c.p[1] - a.p[1]) * f, a.p[2] + (c.p[2] - a.p[2]) * f],
          r: lerpAng(a.r, c.r, f),
          v: a.v + (c.v - a.v) * f,
        };
      }
    }
    // além do último retrato: extrapola um pouco pela velocidade e segura
    const c = b[b.length - 1], a = b[b.length - 2];
    const extra = Math.min(EXTRAPOLA_MS, t - c.t) / Math.max(1, c.t - a.t);
    const mov = c.v > 0.2 ? Math.min(extra, 1) : 0;
    return { ...c, p: [c.p[0] + (c.p[0] - a.p[0]) * mov, c.p[1], c.p[2] + (c.p[2] - a.p[2]) * mov] };
  }

  /**
   * Aplica o estado interpolado no Personagem.
   * @param {Personagem} p
   * @param {(p) => Function|null} danca  função de pose da coreografia do parceiro (ou null)
   */
  aplicar(p, dt, agora, alturaChao, danca) {
    const s = this.amostrar(agora);
    if (!s) { p.anim.velocidade = 0; p.aplicarTransform(dt); return; }
    // correção de rota maior que o próprio movimento: vira um desvio que some aos poucos
    const ofs = this.ofs || (this.ofs = [0, 0]);
    if (this.saltou) { this.saltou = false; p.rumo = s.r; ofs[0] = ofs[1] = 0; }
    else {
      p.rumo = amortecerAng(p.rumo, s.r, 18, dt);
      if (this.alvoAnt) {
        const jx = s.p[0] - this.alvoAnt[0], jz = s.p[2] - this.alvoAnt[1], d = Math.hypot(jx, jz);
        const lim = Math.max(0.03, (s.v + 0.5) * dt * 1.6);
        if (d > lim && d < 3) { const k = (d - lim) / d; ofs[0] -= jx * k; ofs[1] -= jz * k; }
      }
    }
    this.alvoAnt = [s.p[0], s.p[2]];
    const dec = Math.exp(-dt * 7);
    ofs[0] *= dec; ofs[1] *= dec;
    p.pos.set(s.p[0] + ofs[0], s.p[1], s.p[2] + ofs[1]);
    // nunca abaixo do chão local (o terreno é o mesmo nos dois aparelhos)
    if (alturaChao && !s.ar) { const y = alturaChao(p.pos.x, p.pos.z); if (p.pos.y < y - 0.05) p.pos.y = y; }
    p.vel.set(0, 0);
    p.vy = 0;
    p.noChao = !s.ar;
    p.anim.aux.noAr = !!s.ar;
    p.anim.velocidade = s.v;
    p.acaoTempo = 0;
    p.ocupado = s.oc ? { tipo: s.oc, remoto: true } : null;
    p.acao = s.e !== 'parado' ? s.e : null;
    const chave = s.e + JSON.stringify(s.a);
    if (s.e === 'coreografia') {
      const fn = danca && danca(p);
      if (fn) { if (p.anim.estado !== 'coreografia' || p.anim.aux.coreografia !== fn) p.anim.definir('coreografia', { coreografia: fn }); }
      else if (p.anim.estado !== 'dancar') { this.soltarDanca(p); p.anim.definir('dancar', { par: false }); }
    } else if (chave !== this.chaveEstado || p.anim.estado !== s.e) {
      if (p.anim.estado === 'coreografia') this.soltarDanca(p);
      p.anim.definir(s.e, { ...s.a });
    }
    this.chaveEstado = chave;
    p.aplicarTransform(dt);
  }

  soltarDanca(p) {
    p.giro = 0;
    p.anim.aux.coreografia = null;
    p.anim.aux.olhosFechados = false;
    p.anim.expressao = 'sorriso';
  }
}
