// Danças online: mostra a dança do parceiro e coordena a "dança a dois" (música compartilhada).
//
// Como a dança é uma função pura do tempo da música (coreografias.js), sincronizar a dança é
// sincronizar uma referência temporal — e não mandar poses quadro a quadro:
//  - Cada um que dança anuncia um DESCRITOR: música, mapa rítmico (enviado uma vez, compacto) e
//    t0 = instante do seu relógio em que a música estava no segundo 0. O outro aparelho converte
//    t0 para o próprio relógio (rede/relogio.js) e calcula a mesma pose no mesmo instante.
//  - Na dança a dois, os dois tocam a mesma música presa à mesma linha do tempo:
//      preparando → (os dois carregam) → tocando com t0 = agora + folga → pausado/parado.
//    Cada mudança tem versão (v); vale a maior (empate: id maior). Atrasos de rede não importam
//    porque o comando diz QUANDO a música começou, não "comece agora". Quem recebe tarde entra
//    no ponto certo. A cada meio segundo cada aparelho confere o próprio áudio contra a linha do
//    tempo (já descontada a latência de saída: fone Bluetooth, etc.) e corrige desvios > 70 ms.
import { PLAYLIST } from './playlist.js';
import { COREOGRAFIAS, avaliarDanca } from './coreografias.js';
import { Ritmo } from './mapa.js';
import { agoraLocal } from '../rede/relogio.js';
import { int, num, um, bool } from '../rede/protocolo.js';

const IDS = PLAYLIST.map((m) => m.id);
const ANTECIPACAO = 1 / 18 - 0.01;   // mesma compensação do filtro de pose usada na dança local
const FOLGA_MS = 700;                // entre combinar e começar: tempo para a mensagem chegar
const ESPERA_PRONTO_MS = 6000;       // quanto esperar o outro carregar a música
const TOLERANCIA = { buffer: 0.07, elemento: 0.12 };

// ---------- mapa rítmico compacto (milissegundos inteiros) ----------
export function compactarMapa(m) {
  const b = m.batidas.map((x) => Math.round(x * 1000));
  return {
    bpm: Math.round(m.bpm * 100) / 100, fase: m.fase || 0, b0: b[0] || 0,
    d: b.slice(1).map((x, i) => x - b[i]),
    br: (m.barras || []).map((r) => [Math.round(r.t * 1000), r.n, Math.round((r.e ?? 0.5) * 100)]),
  };
}
export function expandirMapa(c) {
  if (!c || typeof c !== 'object' || !Array.isArray(c.d) || !Array.isArray(c.br)) return null;
  if (c.d.length > 4000 || c.br.length > 1000) return null;
  const bpm = num(c.bpm, 20, 400), fase = int(c.fase, 0, 3), b0 = int(c.b0, -5000, 600000);
  if (bpm === undefined || fase === undefined || b0 === undefined) return null;
  const batidas = [b0 / 1000];
  let t = b0;
  for (const d of c.d) { if (int(d, 50, 5000) === undefined) return null; t += d; batidas.push(t / 1000); }
  const barras = [];
  for (const r of c.br) {
    if (!Array.isArray(r) || int(r[0], -5000, 3600000) === undefined || int(r[1], 0, 2) === undefined || int(r[2], 0, 100) === undefined) return null;
    barras.push({ t: r[0] / 1000, n: r[1], e: r[2] / 100 });
  }
  return { bpm, fase, batidas, barras };
}
function hashTexto(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

export class DancaDupla {
  constructor(pista) {
    this.pista = pista;
    this.jogo = pista.jogo;
    this.sessao = null;          // dança a dois: { v, por, id, est, t0, pos, f } (t0 no relógio de quem escreveu)
    this.descRemoto = null;      // o que o parceiro está dançando
    this.mapasRemotos = new Map();
    this.mapasEnviados = new Set();
    this.arquivosPar = {};
    this.tDesc = 0;
    this.erros = 0;
    this.prontoPar = 0;
    const rede = this.jogo.rede;
    rede.on('mus', (m) => this.receber(m));
    rede.on('mapa', (m) => this.receberMapa(m));
    rede.on('ola', () => { this.mapasEnviados.clear(); this.ultimoDesc = null; this.enviarArquivos(); if (this.sessao) this.enviarSessao(); });
    rede.on('parceiro', (ev) => this.aoParceiro(ev));
    rede.aoConvite.danca = {
      motivo: () => (this.jogo.minijogo || this.jogo.foto ? 'ocupado' : null),
      aceitar: () => this.entrar(null),
    };
  }

  get rede() { return this.jogo.rede; }
  get meuId() { return this.rede.sala?.id || ''; }
  get ativa() { return !!this.sessao; }

  // ======================= descritor da MINHA dança (para o parceiro ver) =======================
  descritorLocal() {
    const p = this.pista, at = p.atual;
    if (!at || !at.ritmo || p.rep.estado === 'parado') return null;
    const mapa = at.ritmo.m;
    if (!mapa._h) mapa._h = hashTexto(JSON.stringify(compactarMapa(mapa)));
    const pausado = p.rep.estado !== 'tocando';
    const t = p.rep.tempo();
    return { id: at.m.id, h: mapa._h, mapa, p: pausado, pos: Math.max(0, t), t0: Math.round(agoraLocal() - t * 1000) };
  }

  enviarDescritor(forcar = false) {
    const d = this.descritorLocal();
    const ant = this.ultimoDesc;
    const igual = ant && d && ant.id === d.id && ant.h === d.h && ant.p === d.p && (d.p ? Math.abs(ant.pos - d.pos) < 0.05 : Math.abs(ant.t0 - d.t0) < 25);
    if (!forcar && (igual || (!d && ant === null))) return;
    if (d && !this.mapasEnviados.has(d.h)) {
      if (this.rede.enviar('mapa', { h: d.h, m: compactarMapa(d.mapa) })) this.mapasEnviados.add(d.h);
    }
    this.ultimoDesc = d;
    this.rede.enviar('mus', d ? { k: 'd', id: d.id, h: d.h, p: d.p, pos: Math.round(d.pos * 1000) / 1000, t0: d.t0 } : { k: 'd', id: null });
  }

  receberMapa(m) {
    if (typeof m.h !== 'string' || m.h.length > 12) return;
    const mapa = expandirMapa(m.m);
    if (!mapa) return;
    this.mapasRemotos.set(m.h, new Ritmo(mapa));
    while (this.mapasRemotos.size > 6) this.mapasRemotos.delete(this.mapasRemotos.keys().next().value);
  }

  // pose da coreografia do parceiro, calculada aqui a partir do descritor dele
  dancaRemota(pp) {
    const d = this.descRemoto;
    if (!d) return null;
    const ritmo = this.mapasRemotos.get(d.h);
    if (!ritmo) return null;
    const chave = d.id + d.h;
    if (this._fn && this._fnChave === chave && this._fnPp === pp) return this._fn;
    const coreo = COREOGRAFIAS[d.id];
    const rel = this.rede.relogio;
    const fn = (p) => {
      const r = this.descRemoto;
      if (!r) return;
      const t = r.p ? r.pos : (agoraLocal() - rel.paraLocal(r.t0)) / 1000 + ANTECIPACAO;
      avaliarDanca(p, coreo, ritmo, t, { amp: 1 });
      pp.giro = p.giro || 0;
      pp.raiz.rotation.y = pp.rumo + pp.giro;
      pp.anim.aux.olhosFechados = (p.olhos || 0) > 0.5;
      pp.anim.expressao = p.boca ? 'aberta' : 'sorriso';
    };
    this._fn = fn; this._fnChave = chave; this._fnPp = pp;
    return fn;
  }

  // ======================= dança a dois =======================
  convidar() {
    if (this.sessao) return;
    this.rede.convidar('danca').then((ok) => {
      if (!ok || this.sessao) return;
      this.entrar(this.pista.atual && this.pista.rep.estado === 'tocando' ? 'atual' : 'selecionada');
    });
  }

  // começa a sessão; quem convidou define a música (a que já toca ou a selecionada)
  entrar(origem) {
    const p = this.pista;
    this.sessao = { v: 0, por: '', id: null, est: 'aguardando', t0: 0, pos: 0, f: 'ensaio' };
    p.querDancar = true;
    this.jogo.ctx.ui.aviso(`Dança a dois com <b>${this.jogo.par.nome}</b>: a música e os passos ficam juntos.`, 3600);
    if (origem === 'atual') {
      const t = p.rep.tempo();
      this.escrever({ id: p.atual.m.id, est: 'tocando', t0: Math.round(agoraLocal() + 300 - t * 1000), pos: 0, f: this.fonte(p.atual.m.id) });
    } else if (origem === 'selecionada') this.comandoTocar(p.sel);
    p.desenharTransporte();
  }

  sair(avisar = true) {
    if (!this.sessao) return;
    this.sessao = null;
    clearTimeout(this.tInicio);
    if (avisar) this.rede.enviar('mus', { k: 'sair' });
    this.pista.desenharTransporte();
  }

  aoParceiro(ev) {
    if (ev === 'saiu') {
      this.descRemoto = null;
      this.mapasRemotos.clear();
      this.mapasEnviados.clear();
      this.arquivosPar = {};
      if (this.sessao) { this.sessao = null; this.jogo.ctx.ui.aviso('A dança a dois acabou: a música continua só aqui.', 3200); this.pista.desenharTransporte(); }
    } else if (ev === 'entrou') { this.mapasEnviados.clear(); this.ultimoDesc = null; }
  }

  // arquivo próprio só se os DOIS têm a mesma música (mesma duração); senão, o ensaio gerado
  fonte(id) {
    const meu = this.pista.arquivos[id], dele = this.arquivosPar[id];
    return meu && meu.duracao && dele && Math.abs(meu.duracao - dele) < 0.5 ? 'arquivo' : 'ensaio';
  }

  enviarArquivos() {
    const l = {};
    for (const [id, a] of Object.entries(this.pista.arquivos)) if (a.duracao && IDS.includes(id)) l[id] = Math.round(a.duracao * 100) / 100;
    this.rede.enviar('mus', { k: 'arq', l });
  }

  // nova versão do estado compartilhado, escrita por mim
  escrever(mud) {
    const s = this.sessao;
    if (!s) return;
    Object.assign(s, mud, { v: s.v + 1, por: this.meuId, deMim: true });
    this.enviarSessao();
    this.aplicar();
  }

  enviarSessao() {
    const s = this.sessao;
    if (!s || !s.v) return;
    // horários sempre no MEU relógio; quem recebe converte para o dele
    this.rede.enviar('mus', { k: 's', v: s.v, por: s.por, id: s.id, est: s.est, t0: s.est === 'tocando' ? Math.round(this.t0Local()) : 0, pos: s.pos, f: s.f });
  }

  // instante (relógio local, ms) em que a música compartilhada estava no segundo 0
  t0Local() { const s = this.sessao; return s.deMim ? s.t0 : this.rede.relogio.paraLocal(s.t0Par); }

  comandoTocar(i) {
    const m = PLAYLIST[i];
    this.pista.sel = i;
    this.escrever({ id: m.id, est: 'preparando', t0: 0, pos: 0, f: this.fonte(m.id) });
  }
  comandoPausar() {
    const s = this.sessao;
    if (s.est !== 'tocando') return;
    this.escrever({ est: 'pausado', pos: Math.max(0, (agoraLocal() - this.t0Local()) / 1000) });
  }
  comandoRetomar() {
    const s = this.sessao;
    if (s.est !== 'pausado') return this.comandoTocar(this.pista.sel);
    this.escrever({ est: 'tocando', t0: Math.round(agoraLocal() + 300 - s.pos * 1000) });
  }
  comandoBuscar(t) {
    const s = this.sessao;
    if (s.est === 'pausado') this.escrever({ pos: t });
    else if (s.est === 'tocando') this.escrever({ t0: Math.round(agoraLocal() + 250 - t * 1000) });
  }
  comandoParar() { this.escrever({ est: 'parado' }); }

  // a música acabou aqui: os dois param juntos
  fimLocal() { if (this.sessao && this.sessao.est === 'tocando') this.escrever({ est: 'parado' }); }

  receber(m) {
    const k = m.k;
    if (k === 'd') {
      if (m.id === null) { this.descRemoto = null; return; }
      const id = um(m.id, IDS), t0 = num(m.t0, 0, 1e15), pos = num(m.pos, 0, 3600);
      if (!id || t0 === undefined || pos === undefined || typeof m.h !== 'string' || m.h.length > 12) return;
      this.descRemoto = { id, h: m.h, p: !!bool(m.p), pos, t0 };
      return;
    }
    if (k === 'arq') {
      if (!m.l || typeof m.l !== 'object') return;
      const l = {};
      for (const [id, d] of Object.entries(m.l)) if (IDS.includes(id) && num(d, 1, 3600) !== undefined) l[id] = d;
      this.arquivosPar = l;
      return;
    }
    if (k === 'sair') {
      if (this.sessao) { this.sessao = null; this.jogo.ctx.ui.aviso(`${this.jogo.par.nome} saiu da dança a dois.`, 2800); this.pista.desenharTransporte(); }
      return;
    }
    if (k === 'pronto') { const s = this.sessao; if (s && s.deMim && m.v === s.v) this.prontoPar = s.v; return; }
    if (k !== 's') return;
    const s = this.sessao;
    if (!s) return; // não estamos dançando juntos (convite não aceito)
    const v = int(m.v, 1, 1e9), est = um(m.est, ['preparando', 'tocando', 'pausado', 'parado']);
    const id = m.id === null ? null : um(m.id, IDS);
    const t0 = num(m.t0, 0, 1e15), pos = num(m.pos, 0, 3600), f = um(m.f, ['ensaio', 'arquivo']);
    if (!v || !est || id === undefined || t0 === undefined || pos === undefined || !f || typeof m.por !== 'string') return;
    // a versão mais nova vence; empate: o id maior
    if (v < s.v || (v === s.v && m.por <= s.por)) return;
    // arquivo só vale se eu também tenho o arquivo dessa música
    const fonte = f === 'arquivo' && this.pista.arquivos[id]?.duracao ? 'arquivo' : 'ensaio';
    Object.assign(s, { v, por: m.por, id, est, t0Par: t0, pos, f: fonte, deMim: false });
    this.aplicar();
  }

  // leva o reprodutor local ao estado compartilhado
  async aplicar() {
    const s = this.sessao, p = this.pista;
    if (!s) return;
    clearTimeout(this.tInicio);
    if (s.est === 'parado') { if (p.atual || p.rep.estado !== 'parado') p.interromper(true); return; }
    if (s.est === 'aguardando' || !s.id) return;
    const i = PLAYLIST.findIndex((m) => m.id === s.id);
    const fonteAtual = p.atual ? (p.atual.fonte === 'ensaio' ? 'ensaio' : 'arquivo') : null;
    if (!p.atual || p.atual.m.id !== s.id || fonteAtual !== s.f) {
      const v = s.v;
      await p.selecionar(i, true, { aguardar: true, forcarEnsaio: s.f === 'ensaio' });
      if (this.sessao !== s || s.v !== v) { if (this.sessao === s) this.aplicar(); return; }
      if (!p.atual) return; // falhou ao carregar (aviso já mostrado)
    }
    if (s.est === 'preparando') {
      if (s.deMim) this.esperarPronto(s);
      else this.rede.enviar('mus', { k: 'pronto', v: s.v });
      return;
    }
    this.sincronizar(true);
  }

  // quem escolheu a música espera o outro carregar (ou desiste de esperar) e marca o início
  esperarPronto(s) {
    const desde = performance.now();
    const conferir = () => {
      if (this.sessao !== s || s.est !== 'preparando') return;
      if (this.prontoPar === s.v || !this.rede.aoVivo || performance.now() - desde > ESPERA_PRONTO_MS) {
        this.escrever({ est: 'tocando', t0: Math.round(agoraLocal() + FOLGA_MS), pos: 0 });
      } else this.tInicio = setTimeout(conferir, 80);
    };
    conferir();
  }

  // compara o áudio local com a linha do tempo combinada e corrige
  sincronizar(agora = false) {
    const s = this.sessao, p = this.pista, rep = p.rep;
    if (!s || !p.atual || p.atual.m.id !== s.id) return;
    if (s.est === 'pausado') {
      if (rep.estado === 'tocando') rep.pausar();
      if (Math.abs(rep.offset - s.pos) > 0.02) rep.buscar(s.pos);
      p.desenharTransporte(); p.desenharLista();
      return;
    }
    if (s.est !== 'tocando') return;
    const alvo = (agoraLocal() - this.t0Local()) / 1000; // segundo da música que deve estar soando agora
    const lat = rep.latencia || 0;
    if (alvo < -0.03) {
      // ainda não é hora: espera parado no começo e dispara no instante combinado
      if (rep.estado === 'tocando') rep.pausar();
      clearTimeout(this.tInicio);
      this.tInicio = setTimeout(() => this.sincronizar(true), Math.max(0, -alvo * 1000 - lat * 1000 - 15));
      return;
    }
    if (alvo > (rep.duracao || 1e9) - 0.1) { if (rep.estado !== 'parado') p.interromper(true); return; }
    if (rep.estado !== 'tocando') {
      p.querDancar = true;
      rep.tocar(alvo + lat).then(() => { p.desenharTransporte(); p.desenharLista(); });
      this.erros = 0;
      return;
    }
    if (agora) return;
    const erro = rep.tempo() - alvo;
    if (Math.abs(erro) > (TOLERANCIA[rep.modo] || 0.1)) {
      if (++this.erros >= 2) { this.erros = 0; rep.buscar(alvo + lat); }
    } else this.erros = 0;
  }

  atualizar(dt) {
    if (!this.rede.emDupla) return;
    this.tDesc -= dt;
    if (this.tDesc <= 0) {
      this.tDesc = 0.5;
      this.enviarDescritor();
      if (this.sessao) this.sincronizar();
    }
  }
}
