// Multiplayer online: liga a sala (rede) ao jogo.
//  - Cada jogador controla um personagem (Lucas ou Mariana) no próprio aparelho; o outro
//    personagem passa a ser o do parceiro, reproduzido a partir da rede (rede/remoto.js).
//    Sem parceiro conectado, o par volta a ser o acompanhante automático do modo solo.
//  - Sincroniza: posição, orientação, animações, aparência, gestos, convites (abraço, dança,
//    minigames, troca de personagem), hora do dia, caça aos presentes e a árvore decorada.
//  - A aba de músicas e os minigames recebem as mensagens deles por on(tipo, fn).
import * as THREE from 'three';
import { configuracaoRede } from './config.js';
import { Sala, salaGuardada } from './sala.js';
import { Remoto } from './remoto.js';
import { agoraLocal } from './relogio.js';
import { normalizarCodigo, formatarCodigo, validarRetrato, validarAparencia, extrairAparencia, PERSONAGENS, int, num, um, bool } from './protocolo.js';
import { PADRAO } from '../personagens/config.js';
import { PRESENTES } from '../mundo/coletaveis.js';
import { TIPOS_ENFEITE, CORES_ENFEITE } from '../mundo/arvore.js';
import { h } from '../ui/interface.js';

const $ = (id) => document.getElementById(id);
const CONVITES = {
  abraco: 'quer te dar um abraço.',
  danca: 'chamou você para dançar junto.',
  corrida: 'chamou você para a <b>Corrida dos Presentes</b>, em equipe.',
  decorar: 'chamou você para <b>decorar a árvore</b> junto.',
  altinha: 'chamou você para jogar <b>altinha</b> a dois.',
  troca: 'quer <b>trocar de personagem</b> com você.',
};
const OCUPACOES = { sentado: 'sentado', coreto: 'coreto', luneta: 'luneta', mirante: 'mirante' };
const IDS_PRESENTES = PRESENTES.map((p) => p.id);
const TIPOS = TIPOS_ENFEITE.map((t) => t.id), CORES = CORES_ENFEITE.map((c) => c[1]);
const dif24 = (a, b) => { let d = a - b; d = ((d % 24) + 36) % 24 - 12; return d; };

export class Multijogador {
  constructor(jogo) {
    this.jogo = jogo;
    this.ctx = jogo.ctx;
    this.cfg = configuracaoRede();
    this.disponivel = !!this.cfg;
    this.sala = null;
    this.remoto = new Remoto();
    this.ouvintes = new Map();
    this.aoConvite = {};      // tipo -> { motivo?(dados): string|null, aceitar(dados) }
    this.seq = 0;
    this.tp = 0;
    this.nConvite = 0;
    this.meusConvites = new Map();
    this.conviteRecebido = null;
    this.tEnvio = 0;
    this.tMundo = 0;
    this.montarUI();
  }

  // ---------- estado ----------
  get naSala() { return !!this.sala && this.sala.ativa; }
  get emDupla() { return !!this.sala?.parceiro; }            // inclui o tempo de tolerância de uma queda
  get aoVivo() { return !!this.sala?.parceiroAoVivo; }       // parceiro presente e nós conectados
  get anfitriao() { return !this.emDupla || this.sala.anfitriao; }
  get relogio() { return this.sala?.relogio; }
  get nomePar() { return this.jogo.par.nome; }

  on(tipo, fn) { if (!this.ouvintes.has(tipo)) this.ouvintes.set(tipo, []); this.ouvintes.get(tipo).push(fn); }
  emitir(tipo, ...args) { for (const fn of this.ouvintes.get(tipo) || []) { try { fn(...args); } catch (e) { console.error('[rede]', tipo, e); } } }
  enviar(tipo, payload = {}) { return this.sala && this.sala.conectada && this.sala.parceiro ? this.sala.enviar(tipo, payload) : false; }

  // ======================= sala =======================
  abrirSala(tipo, codigo) {
    if (!this.disponivel) return;
    if (tipo !== 'criar') {
      codigo = normalizarCodigo(codigo);
      if (!codigo) { this.ctx.ui.aviso('Código de sala inválido.', 2600); return; }
    }
    if (this.sala) this.sairDaSala(true);
    const s = new Sala(this.cfg);
    this.sala = s;
    s.aoEstado = (e, d) => this.aoEstadoSala(e, d);
    s.aoParceiro = (ev, p) => this.aoParceiro(ev, p);
    s.aoMensagem = (t, m) => this.receber(t, m);
    s.aoPapel = (anf) => this.emitir('papel', anf);
    const cod = tipo === 'criar' ? s.criar(this.jogo.ativo) : s.entrar(codigo, this.jogo.ativo);
    // a sala guardada (recarregar a página) pode ter outro personagem: assume-o
    if (s.personagem !== this.jogo.ativo) this.assumir(s.personagem, false);
    const link = this.linkDaSala(cod);
    try { history.replaceState(null, '', link); } catch { /* ok */ }
    this.chip.classList.remove('oculto');
    this.atualizarChip();
    if (tipo === 'criar') this.painelSala();
    else this.ctx.ui.aviso(`Entrando na sala <b>${formatarCodigo(cod)}</b>…`, 2600);
  }

  linkDaSala(cod) { return location.origin + location.pathname + location.search + '#sala=' + formatarCodigo(cod); }

  sairDaSala(silencioso = false) {
    const s = this.sala;
    if (!s) return;
    this.sala = null;
    s.aoParceiro = null; s.aoEstado = null; s.aoMensagem = null;
    s.sair();
    this.fimDaDupla();
    this.chip.classList.add('oculto');
    document.body.classList.remove('com-online');
    this._chip = null;
    this.rotulo.classList.add('oculto');
    this.esconderConvite();
    try { history.replaceState(null, '', location.origin + location.pathname + location.search); } catch { /* ok */ }
    if (!silencioso) this.ctx.ui.aviso('Você saiu da sala. A ilha voltou ao modo solo.', 3000);
  }

  aoEstadoSala(e, d) {
    this.atualizarChip();
    const ui = this.ctx.ui;
    if (e === 'cheia') { ui.aviso('Essa sala já tem <b>dois jogadores</b>. Confira o código.', 5000); this.sairDaSala(true); }
    else if (e === 'erro') { ui.aviso(`Não foi possível conectar: ${escapar(d || 'erro desconhecido')}`, 6000); this.sairDaSala(true); }
    else if (e === 'reconectando') ui.aviso('Conexão perdida. Tentando reconectar…', 2600);
    if (this.painelAberto) this.painelSala();
  }

  aoParceiro(ev, p) {
    const { ui } = this.ctx;
    if (ev === 'entrou') {
      this.remoto.limpar();
      this.prepararParRemoto();
      this.resolverPersonagens(p);
      this.enviarOla();
      ui.aviso(`<b>${this.nomeDe(p)}</b> entrou na sala!`, 3200);
      this.ctx.audio.sfx('abrir');
      this.emitir('parceiro', 'entrou');
    } else if (ev === 'voltou') {
      this.remoto.limpar(); // pode ter recarregado a página: a próxima posição vale direto
      this.resolverPersonagens(p);
      this.enviarOla();
      ui.aviso(`<b>${this.nomeDe(p)}</b> voltou.`, 2400);
      this.emitir('parceiro', 'voltou');
    } else if (ev === 'mudou') {
      this.resolverPersonagens(p);
    } else if (ev === 'caiu') {
      ui.aviso(`A conexão de <b>${this.nomeDe(p)}</b> caiu. Esperando reconectar…`, 3600);
      this.emitir('parceiro', 'caiu');
    } else if (ev === 'saiu') {
      ui.aviso(`<b>${this.nomeDe(p)}</b> saiu da sala.`, 3200);
      this.fimDaDupla();
    }
    this.atualizarChip();
    if (this.painelAberto) this.painelSala();
  }

  nomeDe(p) { return PADRAO[p.personagem]?.nome || 'Seu par'; }

  // os dois não podem ser o mesmo personagem: quem entrou depois (não anfitrião) troca
  resolverPersonagens(p) {
    if (!p || p.personagem !== this.jogo.ativo) return;
    if (this.sala.anfitriao) return;
    const outro = PERSONAGENS.find((x) => x !== this.jogo.ativo);
    this.assumir(outro);
    this.ctx.ui.aviso(`${this.nomeDe(p)} já estava na ilha: você agora é <b>${this.jogo.jog.nome}</b>.`, 4200);
  }

  // passa a controlar o personagem "quem" (o outro vira o do parceiro)
  assumir(quem, avisarRede = true) {
    const j = this.jogo;
    if (!PERSONAGENS.includes(quem) || j.ativo === quem) return;
    if (j.musicas) j.musicas.encerrarDanca();
    j.ativo = quem;
    for (const pp of Object.values(j.p)) {
      pp.ocupado = null; pp.alvoFixo = null; pp.acaoTempo = 0; pp.acao = null; pp.giro = 0;
      pp.anim.aux.coreografia = null; pp.anim.aux.encostar = 0; pp.anim.aux.abracadoLado = 0; pp.anim.aux.olhosFechados = false;
      pp.anim.definir('parado');
    }
    // o personagem que passo a controlar usa a aparência que EU salvei para ele
    this.montarAparencia(j.jog, j.ap[j.jog.id]);
    this.remoto.limpar();
    this.tp++;
    this.ctx.camera.alvo.copy(j.jog.pos);
    this.ctx.camera.yaw = j.jog.rumo + Math.PI;
    if (this.sala) this.sala.definirPersonagem(quem);
    if (avisarRede) this.enviarOla();
    this.emitir('personagem', quem);
  }

  montarAparencia(pp, cfg) {
    const atual = JSON.stringify(extrairAparencia(pp.boneco.cfg));
    if (atual === JSON.stringify(extrairAparencia(cfg)) && pp.boneco.cfg.nome === cfg.nome) return;
    pp.boneco.montar(cfg);
    pp.boneco.ajustarTopo && pp.boneco.ajustarTopo();
  }

  // o par deixa de ser o acompanhante automático
  prepararParRemoto() {
    const p = this.jogo.par;
    p.alvoFixo = null; p.ocupado = null; p.acaoTempo = 0; p.acao = null;
    p.anim.aux.encostar = 0; p.anim.aux.abracadoLado = 0;
  }

  // parceiro saiu de vez (ou nós saímos): tudo volta ao modo solo sem estados presos
  fimDaDupla() {
    const j = this.jogo, p = j.par;
    this.remoto.limpar();
    j.jog.alvoFixo = null;
    p.alvoFixo = null; p.ocupado = null; p.acaoTempo = 0; p.acao = null; p.giro = 0;
    p.anim.aux.coreografia = null; p.anim.aux.encostar = 0; p.anim.aux.abracadoLado = 0; p.anim.aux.olhosFechados = false; p.anim.aux.olharPara = null;
    p.anim.expressao = 'sorriso';
    p.anim.definir('parado');
    this.montarAparencia(p, j.ap[p.id]);
    for (const c of this.meusConvites.values()) { clearTimeout(c.timer); c.resolver(false); }
    this.meusConvites.clear();
    this.esconderConvite();
    this.abracoPendente = null;
    this.restaurarArvore();
    this.emitir('parceiro', 'saiu');
  }

  enviarOla() {
    const j = this.jogo;
    this.enviar('ola', { p: j.ativo, ap: extrairAparencia(j.ap[j.ativo]) });
    this.ultimaChave = null; // força um retrato novo
    this.enviarCaca();
    if (this.sala?.anfitriao) { this.enviarMundo(); this.enviarArvore(); }
    this.emitir('ola');
  }

  aparenciaMudou() { if (this.emDupla) this.enviar('ap', { p: this.jogo.ativo, ap: extrairAparencia(this.jogo.ap[this.jogo.ativo]) }); }

  // ======================= mensagens =======================
  receber(tipo, m) {
    const j = this.jogo;
    switch (tipo) {
      case 's': {
        const r = validarRetrato(m);
        if (r) this.remoto.receber(r, agoraLocal());
        return;
      }
      case 'ola': case 'ap': {
        if (!PERSONAGENS.includes(m.p)) return;
        const ap = validarAparencia(m.ap);
        if (m.p === j.ativo) { if (tipo === 'ola') this.resolverPersonagens(this.sala.parceiro); return; }
        if (ap) this.montarAparencia(j.par, { ...structuredClone(PADRAO[j.par.id]), ...ap });
        return;
      }
      case 'convite': return this.receberConvite(m);
      case 'resposta': {
        const c = this.meusConvites.get(int(m.n, 1, 1e9));
        if (!c) return;
        clearTimeout(c.timer);
        this.meusConvites.delete(m.n);
        c.resolver(m.ok === true);
        if (m.ok !== true) this.ctx.ui.aviso(`${this.nomePar} não pode agora${m.motivo === 'ocupado' ? ' (está ocupado)' : ''}.`, 2600);
        return;
      }
      case 'mundo': return this.receberMundo(m);
      case 'caca': return this.receberCaca(m);
      case 'arvore': return this.receberArvore(m);
      default: this.emitir(tipo, m);
    }
  }

  // ======================= retratos (movimento) =======================
  enviarRetrato(dt) {
    if (!this.aoVivo) return;
    const j = this.jogo.jog, a = j.anim.aux, e = j.anim.estado;
    const agora = performance.now();
    // teletransporte local (minigame, banco, troca): avisa para o outro lado não interpolar
    if (this.ultPos && Math.hypot(j.pos.x - this.ultPos.x, j.pos.z - this.ultPos.z) > 2.5) this.tp++;
    this.ultPos = (this.ultPos || new THREE.Vector3()).copy(j.pos);
    const aux = {};
    if (e === 'sentado' || e === 'olharCeu') { aux.encostar = a.encostar || 0; aux.abracadoLado = a.abracadoLado || 0; }
    else if (e === 'dancar') aux.par = !!a.par;
    else if (e === 'tocarBola') aux.tipoToque = a.tipoToque || 'pe';
    else if (e === 'poseFoto') aux.poseFoto = a.poseFoto || 0;
    else if (e === 'parado' && a.olharPara) aux.olharPara = a.olharPara;
    const oc = this.jogo.minijogo ? 'minigame' : OCUPACOES[j.ocupado?.tipo] || null;
    const chave = `${e}|${JSON.stringify(aux)}|${oc}|${!j.noChao}|${this.tp}`;
    const movendo = j.anim.velocidade > 0.05 || !j.noChao || Math.abs(j.rumo - (this.ultRumo ?? j.rumo)) > 0.01;
    const intervalo = movendo || e === 'tocarBola' ? 100 : 1000;
    const mudou = chave !== this.ultimaChave;
    if (agora - this.tEnvio < (mudou ? 50 : intervalo)) return;
    this.tEnvio = agora;
    this.ultimaChave = chave;
    this.ultRumo = j.rumo;
    const r2 = (x) => Math.round(x * 100) / 100;
    this.enviar('s', {
      i: ++this.seq, t: Math.round(agoraLocal()), p: [r2(j.pos.x), r2(j.pos.y), r2(j.pos.z)], r: Math.round(j.rumo * 1000) / 1000,
      v: r2(j.anim.velocidade), e, a: aux, ar: !j.noChao, tp: this.tp, oc,
    });
  }

  // chamado pelo jogo no lugar do acompanhante automático
  atualizarPar(dt) {
    const p = this.jogo.par;
    if (this.jogo.foto && !this.remoto.temDados) { p.aplicarTransform(dt); return; }
    this.remoto.aplicar(p, dt, agoraLocal(), (x, z) => this.ctx.col.alturaEm(x, z), (pp) => this.jogo.musicas.dancaRemota(pp));
    this.encostarNoBanco();
  }

  // sentados lado a lado no mesmo banco: ela encosta, ele passa o braço (cada um no próprio personagem)
  encostarNoBanco() {
    const j = this.jogo.jog, p = this.jogo.par;
    const juntos = j.ocupado && (j.ocupado.tipo === 'sentado' || j.ocupado.tipo === 'mirante') && p.anim.estado !== 'parado' && (p.anim.estado === 'sentado' || p.anim.estado === 'olharCeu')
      && Math.hypot(j.pos.x - p.pos.x, j.pos.z - p.pos.z) < 1.0;
    let enc = 0, abr = 0;
    if (juntos) {
      // de que lado o parceiro está (em relação à frente do banco)
      const lado = Math.sign((p.pos.x - j.pos.x) * Math.cos(j.rumo) - (p.pos.z - j.pos.z) * Math.sin(j.rumo)) || 1;
      if (j.id === 'mariana') enc = lado; else abr = lado;
    }
    j.anim.aux.encostar = enc;
    j.anim.aux.abracadoLado = abr;
  }

  // ======================= laço =======================
  atualizar(dt) {
    if (!this.sala) return;
    this.enviarRetrato(dt);
    // hora do dia: o anfitrião é a referência
    if (this.sala.anfitriao && this.aoVivo) {
      this.tMundo -= dt;
      if (this.tMundo <= 0 || this.jogo.alvoHora !== this.ultAlvo) this.enviarMundo();
    }
    // abraço combinado: espera o parceiro chegar perto
    const ab = this.abracoPendente;
    if (ab) {
      ab.t -= dt;
      const j = this.jogo.jog, p = this.jogo.par;
      const d = Math.hypot(j.pos.x - p.pos.x, j.pos.z - p.pos.z);
      j.rumo = Math.atan2(p.pos.x - j.pos.x, p.pos.z - j.pos.z);
      if (d < 0.9 || ab.t <= 0) {
        this.abracoPendente = null;
        if (d < 1.6) { j.fazer('abracar', 3.2); this.jogo.coracoesEm(j.pos.clone().lerp(p.pos, 0.5).setY(j.pos.y + 1.9), 6); }
      }
    }
    this.tUI = (this.tUI || 0) - dt;
    if (this.tUI <= 0) { this.tUI = 0.5; this.atualizarChip(); }
    this.atualizarRotulo();
  }

  // ======================= convites =======================
  convidar(tipo, dados = {}) {
    return new Promise((resolver) => {
      if (!this.aoVivo) { this.ctx.ui.aviso(`${this.nomePar} não está conectado agora.`, 2600); resolver(false); return; }
      const n = ++this.nConvite;
      const timer = setTimeout(() => { this.meusConvites.delete(n); resolver(false); this.ctx.ui.aviso(`${this.nomePar} não respondeu.`, 2600); }, 30000);
      this.meusConvites.set(n, { resolver, timer, tipo });
      this.enviar('convite', { n, tipo, d: dados });
      this.ctx.ui.aviso(`Convite enviado para <b>${this.nomePar}</b>…`, 2400);
    });
  }

  receberConvite(m) {
    const n = int(m.n, 1, 1e9), tipo = um(m.tipo, Object.keys(CONVITES));
    if (!n || !tipo) return;
    const dados = m.d && typeof m.d === 'object' ? m.d : {};
    // os dois convidaram para a mesma coisa ao mesmo tempo: vale como aceito dos dois lados
    // (cada um começa pelo próprio convite, sem começar duas vezes)
    for (const [k, c] of this.meusConvites) {
      if (c.tipo !== tipo) continue;
      clearTimeout(c.timer);
      this.meusConvites.delete(k);
      this.enviar('resposta', { n, ok: true });
      c.resolver(true);
      return;
    }
    const tr = this.aoConvite[tipo];
    const motivo = !tr ? 'indisponivel' : this.conviteRecebido ? 'ocupado' : (tr.motivo && tr.motivo(dados)) || null;
    if (motivo) { this.enviar('resposta', { n, ok: false, motivo }); return; }
    this.conviteRecebido = { n, tipo, dados };
    this.elConvite.texto.innerHTML = `<b>${escapar(this.nomePar)}</b> ${CONVITES[tipo]}`;
    this.elConvite.caixa.classList.remove('oculto');
    this.ctx.audio.sfx('abrir');
    clearTimeout(this.tConvite);
    this.tConvite = setTimeout(() => this.responderConvite(false), 28000);
  }

  responderConvite(aceitou) {
    const c = this.conviteRecebido;
    if (!c) return;
    this.esconderConvite();
    let ok = false;
    if (aceitou) {
      const tr = this.aoConvite[c.tipo];
      const motivo = tr?.motivo && tr.motivo(c.dados);
      if (motivo) this.ctx.ui.aviso(motivo === 'ocupado' ? 'Agora não dá: termine o que está fazendo.' : 'Agora não dá.', 2600);
      else { ok = true; try { tr.aceitar(c.dados); } catch (e) { console.error(e); ok = false; } }
    }
    this.enviar('resposta', { n: c.n, ok });
  }

  esconderConvite() {
    clearTimeout(this.tConvite);
    this.conviteRecebido = null;
    if (this.elConvite) this.elConvite.caixa.classList.add('oculto');
  }

  // abraço: quem convida espera; quem aceita caminha até o outro
  pedirAbraco() {
    const j = this.jogo.jog, p = this.jogo.par;
    if (Math.hypot(j.pos.x - p.pos.x, j.pos.z - p.pos.z) > 4) { this.ctx.ui.aviso(`${p.nome} está longe — cheguem mais perto.`); return; }
    this.convidar('abraco').then((ok) => { if (ok) this.abracoPendente = { t: 4 }; });
  }

  // ======================= mundo (hora do dia) =======================
  enviarMundo() {
    this.tMundo = 3;
    this.ultAlvo = this.jogo.alvoHora;
    this.enviar('mundo', { h: Math.round(this.ctx.ambiente.hora * 1000) / 1000, a: this.jogo.alvoHora });
  }

  receberMundo(m) {
    const amb = this.ctx.ambiente, j = this.jogo;
    if (this.sala.anfitriao) {
      // convidado tocou o sino: o anfitrião adianta o tempo e todos acompanham
      const s = num(m.sino, 0, 24);
      if (s !== undefined && j.iniciado) { j.alvoHora = s; this.ctx.audio.sfx('sino', { volume: 0.6 }); this.enviarMundo(); }
      return;
    }
    const hora = num(m.h, 0, 24);
    if (hora === undefined) return;
    if (Math.abs(dif24(hora, amb.hora)) > 0.05) amb.definirHora(hora);
    const a = m.a === null ? null : num(m.a, 0, 24);
    if (a !== undefined) j.alvoHora = a;
  }

  // convidado: o sino toca nos dois, mas quem adianta o relógio é o anfitrião
  tocouSino(alvo) { if (this.emDupla && !this.sala.anfitriao) this.enviar('mundo', { sino: alvo }); }

  // ======================= caça aos presentes (união dos achados) =======================
  enviarCaca() {
    const d = this.ctx.estado.d;
    this.enviar('caca', { l: d.presentes.filter((x) => IDS_PRESENTES.includes(x)), at: !!d.cacaAtiva, fim: !!d.cacaConcluida });
  }

  receberCaca(m) {
    const { estado, coletaveis, ui } = this.ctx;
    const d = estado.d, j = this.jogo;
    if (!Array.isArray(m.l) || m.l.length > IDS_PRESENTES.length) return;
    let novos = 0;
    for (const id of m.l) if (IDS_PRESENTES.includes(id) && !d.presentes.includes(id)) { d.presentes.push(id); novos++; }
    const ativou = bool(m.at) && !d.cacaAtiva && !d.cacaConcluida;
    if (ativou) d.cacaAtiva = true;
    estado.salvar();
    if (novos || ativou) {
      coletaveis.mostrarPresentes(d.cacaAtiva && !d.cacaConcluida);
      ui.presentes(d.presentes.length, PRESENTES.length, d.cacaAtiva && !d.cacaConcluida);
      if (ativou) ui.aviso(`${this.nomePar} aceitou ajudar o Noel: a <b>caça aos presentes</b> começou para vocês dois.`, 4200);
      else if (novos) ui.aviso(d.presentes.length === PRESENTES.length ? `${this.nomePar} achou o último presente! Voltem ao quiosque do Noel.` : `${this.nomePar} achou um presente: <b>${d.presentes.length}/${PRESENTES.length}</b>`, 3000);
    }
    if (bool(m.fim) && !d.cacaConcluida && d.presentes.length === PRESENTES.length) j.concluirCaca(true);
  }

  // ======================= árvore (o anfitrião guarda a versão da sala) =======================
  enviarArvore() {
    if (!this.sala?.anfitriao) return;
    this.enviar('arvore', { e: this.ctx.arvore.estadoEnfeites().map((x) => [x.slot, x.tipo, x.cor]) });
  }

  agendarArvore() { clearTimeout(this.tArvore); this.tArvore = setTimeout(() => this.enviarArvore(), 120); }

  // convidado pendurou/tirou algo: pede ao anfitrião (que aplica e devolve a árvore inteira)
  pedirEnfeite(slot, tipo, cor) { this.enviar('arvore', { op: tipo ? 'por' : 'tirar', s: slot, t: tipo || null, c: cor || null }); }

  receberArvore(m) {
    const { arvore, estado } = this.ctx;
    const n = arvore.slots.length;
    if (this.sala.anfitriao) {
      // pedido do convidado
      const s = int(m.s, 0, n - 1);
      if (s === undefined) return;
      if (m.op === 'por' && TIPOS.includes(m.t) && CORES.includes(m.c)) arvore.colocar(s, m.t, m.c);
      else if (m.op === 'tirar') arvore.remover(s);
      else return;
      estado.d.arvore = arvore.estadoEnfeites();
      estado.salvar();
      this.emitir('arvoreMudou');
      this.agendarArvore();
      return;
    }
    if (!Array.isArray(m.e) || m.e.length > n) return;
    const novo = new Map();
    for (const it of m.e) {
      if (!Array.isArray(it) || it.length !== 3) return;
      const [s, t, c] = it;
      // cores: qualquer RGB de 24 bits (os enfeites de fábrica usam cores fora da paleta)
      if (int(s, 0, n - 1) === undefined || !TIPOS.includes(t) || int(c, 0, 0xffffff) === undefined) return;
      novo.set(s, [t, c]);
    }
    // guarda a árvore deste aparelho para devolvê-la quando a dupla acabar
    if (!this.arvorePropria) this.arvorePropria = arvore.estadoEnfeites();
    for (let s = 0; s < n; s++) {
      const atual = arvore.slots[s].enfeite, quer = novo.get(s);
      if (!quer) { if (atual) arvore.remover(s); }
      else if (!atual || atual.tipo !== quer[0] || atual.cor !== quer[1]) arvore.colocar(s, quer[0], quer[1]);
    }
    this.emitir('arvoreMudou');
  }

  restaurarArvore() {
    const propria = this.arvorePropria;
    if (!propria) return;
    this.arvorePropria = null;
    const { arvore } = this.ctx;
    for (let s = 0; s < arvore.slots.length; s++) if (arvore.slots[s].enfeite) arvore.remover(s);
    for (const e of propria) arvore.colocar(e.slot, e.tipo, e.cor);
  }

  // ======================= interface =======================
  montarUI() {
    this.chip = $('btnOnline');
    this.chipTexto = $('onlineTexto');
    this.rotulo = $('rotuloPar');
    this.elConvite = { caixa: $('convite'), texto: $('conviteTexto') };
    $('conviteSim').addEventListener('click', () => this.responderConvite(true));
    $('conviteNao').addEventListener('click', () => this.responderConvite(false));
    this.chip.addEventListener('click', () => { this.chip.blur(); this.painelSala(); });
  }

  // menu inicial: criar sala, entrar com código ou voltar para a sala desta aba
  ligarMenu(comecar) {
    const nota = $('onNota'), cod = $('onCodigo');
    const bCriar = $('onCriar'), bEntrar = $('onEntrar'), bVoltar = $('onVoltar');
    const avisar = (t, erro = false) => { nota.textContent = t; nota.classList.toggle('erro', erro); };
    if (!this.disponivel) {
      bCriar.disabled = bEntrar.disabled = cod.disabled = true;
      avisar('O jogo online ainda não foi configurado neste site (veja MULTIPLAYER.md).');
      return;
    }
    if (this.cfg.local) avisar('Servidor local de testes (só nesta rede).');
    const doLink = normalizarCodigo(location.hash);
    if (doLink) { cod.value = formatarCodigo(doLink); avisar('Você recebeu um convite: toque em Entrar.'); bEntrar.classList.add('destaque'); }
    const g = salaGuardada();
    if (g && normalizarCodigo(g.codigo)) {
      bVoltar.textContent = `Voltar para a sala ${formatarCodigo(g.codigo)}`;
      bVoltar.classList.remove('oculto');
      bVoltar.addEventListener('click', () => { comecar(g.personagem); this.abrirSala('entrar', g.codigo); });
    }
    bCriar.addEventListener('click', () => { comecar(this.ctx.ui.quem); this.abrirSala('criar'); });
    const entrar = () => {
      const c = normalizarCodigo(cod.value);
      if (!c) { avisar('Código inválido: são 8 letras e números (ex.: ABCD-2345).', true); cod.focus(); return; }
      comecar(this.ctx.ui.quem);
      this.abrirSala('entrar', c);
    };
    bEntrar.addEventListener('click', entrar);
    cod.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); entrar(); } });
  }

  textoEstado() {
    const s = this.sala;
    if (!s) return ['fora', 'Fora de sala'];
    const p = s.parceiro;
    if (s.estado === 'conectando') return ['aguardando', 'conectando…'];
    if (s.estado === 'reconectando' || !s.conectada) return ['problema', 'reconectando…'];
    if (!p) return ['aguardando', 'esperando o par'];
    if (!p.presente) return ['problema', `${this.nomeDe(p)} reconectando…`];
    if (p.semSinal) return ['problema', `${this.nomeDe(p)} sem sinal`];
    const ms = s.relogio.rtt;
    return ['juntos', `${this.nomeDe(p)}${ms != null ? ` · ${Math.round(ms)} ms` : ''}`];
  }

  atualizarChip() {
    const [cls, txt] = this.textoEstado();
    if (this._chip === cls + txt) return;
    this._chip = cls + txt;
    this.chip.className = 'chip-online ' + cls + (this.sala ? '' : ' oculto');
    document.body.classList.toggle('com-online', !!this.sala);
    this.chip.setAttribute('aria-label', this.sala ? `Jogar juntos: ${txt}` : 'Jogar juntos');
    this.chipTexto.textContent = txt;
    this.chip.title = this.sala ? `Sala ${formatarCodigo(this.sala.codigo)} — ${txt}` : '';
  }

  painelSala() {
    const { ui } = this.ctx;
    const s = this.sala;
    const fechar = () => { this.painelAberto = false; this.ctx.audio.pausar(false); };
    let corpo;
    if (!this.disponivel) {
      corpo = h('div', {}, h('p', { class: 'sub' }, 'O jogo online ainda não foi configurado neste site. As instruções estão no arquivo MULTIPLAYER.md do projeto.'));
    } else if (!s) {
      const inp = h('input', { class: 'online-codigo', placeholder: 'código da sala', maxlength: 80, autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Código da sala' });
      const nota = h('p', { class: 'online-nota' });
      const entrar = () => { const c = normalizarCodigo(inp.value); if (!c) { nota.textContent = 'Código inválido.'; nota.classList.add('erro'); return; } ui.fecharPainel(); this.abrirSala('entrar', c); };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); entrar(); } });
      corpo = h('div', {},
        h('p', { class: 'sub' }, 'Cada um joga no próprio aparelho, na mesma ilha. Crie uma sala e mande o link para o seu par, ou entre com o código que você recebeu.'),
        h('div', { class: 'sala-botoes' }, h('button', { class: 'botao principal', onclick: () => { ui.fecharPainel(); this.abrirSala('criar'); } }, 'Criar sala')),
        h('div', { class: 'online-linha', style: 'grid-template-columns:1fr auto' }, inp, h('button', { class: 'botao leve', onclick: entrar }, 'Entrar')),
        nota);
    } else {
      const [, txt] = this.textoEstado();
      const link = this.linkDaSala(s.codigo);
      const copiar = async (e) => {
        try { await navigator.clipboard.writeText(link); e.target.textContent = 'Link copiado!'; } catch { prompt('Copie o link da sala:', link); }
      };
      const botoes = [h('button', { class: 'botao principal', onclick: copiar }, 'Copiar link')];
      if (navigator.share) botoes.push(h('button', { class: 'botao leve', onclick: () => navigator.share({ title: 'Ilha de Natal', text: `Vem pra ilha comigo! Sala ${formatarCodigo(s.codigo)}`, url: link }).catch(() => {}) }, 'Compartilhar'));
      if (s.parceiro) botoes.push(h('button', { class: 'botao leve', onclick: () => { ui.fecharPainel(); this.irAtePar(); } }, `Ir até ${this.nomePar}`));
      botoes.push(h('button', { class: 'botao leve', onclick: () => { ui.fecharPainel(); this.sairDaSala(); } }, 'Sair da sala'));
      corpo = h('div', {},
        h('p', { class: 'sub' }, s.parceiro ? 'Vocês estão na mesma ilha. Convites de dança, abraço e minigames chegam na tela do outro.' : 'Mande o código ou o link para o seu par. Quando ele entrar, vocês se encontram na ilha.'),
        h('p', { class: 'sala-codigo' }, formatarCodigo(s.codigo)),
        h('p', { class: 'sala-estado' }, `Você é ${this.jogo.jog.nome} · ${txt}${s.parceiro && s.anfitriao ? ' · você é o anfitrião' : ''}`),
        h('div', { class: 'sala-botoes' }, ...botoes),
        h('p', { class: 'sala-detalhes' }, this.cfg.local ? 'Servidor local de testes.' : 'Conexão pelo Supabase Realtime. O código é a chave da sala: compartilhe só com quem vai jogar.'));
    }
    this.painelAberto = true;
    ui.painel('Jogar juntos', corpo, { aoFechar: fechar });
  }

  irAtePar() {
    const j = this.jogo.jog, p = this.jogo.par, col = this.ctx.col;
    if (!this.remoto.temDados) return;
    const ang = p.rumo + Math.PI;
    const [x, z] = col.resolver(p.pos.x + Math.sin(ang) * 1.6, p.pos.z + Math.cos(ang) * 1.6, j.raio);
    j.posicionar(x, z, Math.atan2(p.pos.x - x, p.pos.z - z));
    j.pos.y = col.alturaEm(x, z);
    this.ctx.camera.alvo.copy(j.pos);
    this.ctx.camera.yaw = j.rumo + Math.PI;
  }

  // nome sobre a cabeça do parceiro; fora da tela, vira uma seta na borda apontando para ele
  atualizarRotulo() {
    const el = this.rotulo;
    const mostrar = this.emDupla && this.remoto.temDados && this.jogo.iniciado && !this.jogo.foto && !this.ctx.ui.painelAberto;
    if (!mostrar) { if (!el.classList.contains('oculto')) el.classList.add('oculto'); return; }
    const p = this.jogo.par, j = this.jogo.jog, cam = this.ctx.camera.cam;
    const v = (this._v || (this._v = new THREE.Vector3())).copy(p.pos);
    v.y += (p.boneco.cfg.altura || 1.7) + 0.45;
    v.project(cam);
    const dist = Math.hypot(p.pos.x - j.pos.x, p.pos.z - j.pos.z);
    const s = this.sala.parceiro;
    const status = !s.presente ? 'reconectando…' : s.semSinal ? 'sem sinal' : dist > 12 ? `${Math.round(dist)} m` : '';
    if (el.classList.contains('oculto')) el.classList.remove('oculto');
    if (this._rotNome !== p.nome) { this._rotNome = p.nome; el.querySelector('b').textContent = p.nome; }
    const small = el.querySelector('small');
    if (small.textContent !== status) small.textContent = status;
    const W = innerWidth, H = innerHeight;
    let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
    const atras = v.z > 1;
    const dentro = !atras && x > 30 && x < W - 30 && y > 60 && y < H - 30;
    el.classList.toggle('borda', !dentro);
    if (!dentro) {
      // direção no plano da tela (atrás da câmera: inverte)
      let dx = x - W / 2, dy = y - H / 2;
      if (atras) { dx = -dx; dy = -dy; }
      const ang = Math.atan2(dy, dx);
      const m = 46;
      const k = Math.min((W / 2 - m) / Math.abs(Math.cos(ang) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(ang) || 1e-6));
      x = W / 2 + Math.cos(ang) * k; y = H / 2 + Math.sin(ang) * k;
      el.style.setProperty('--ang', ang.toFixed(3) + 'rad');
      el.style.setProperty('--dist', Math.max(el.offsetWidth, el.offsetHeight) / 2 + 6 + 'px');
    }
    el.style.left = Math.round(x) + 'px';
    el.style.top = Math.round(y) + 'px';
  }
}

function escapar(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
