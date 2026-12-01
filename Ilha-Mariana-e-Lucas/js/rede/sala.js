// Sala de jogo para dois: entrada, presença, quem é o anfitrião, quem é o parceiro,
// desconexões (com tempo de tolerância) e reconexões.
//
//  - A sala é um canal do Realtime chamado "ilha-natal:<código>". O código tem 8 caracteres
//    aleatórios (31^8 ≈ 850 bilhões de combinações) gerados com crypto.getRandomValues.
//  - Quem está na sala é decidido pela PRESENÇA do canal (mantida pelo servidor, que tira da lista
//    quem cai). Os dois primeiros a chegar são os membros; um terceiro vê a sala cheia e sai.
//  - O anfitrião é o membro mais antigo. Ele arbitra estados compartilhados dos minigames.
//  - Mensagens só são aceitas de quem é membro, passam pelo limitador de taxa e pela validação.
import { CanalRealtime } from './realtime.js';
import { Autenticacao } from './autenticacao.js';
import { Relogio, agoraLocal } from './relogio.js';
import { Limitador, MAX_JOGADORES, PERSONAGENS, VERSAO_PROTOCOLO, RE_ID, novoCodigo, novoId, tamanhoOk } from './protocolo.js';

const TOLERANCIA_QUEDA_MS = 20000;  // parceiro some da presença: espera isso antes de considerar que saiu
const SILENCIO_MS = 9000;           // presente, mas sem mandar nada: "sem sinal"
const CHAVE_SESSAO = 'ilha-natal-sala-v1';

export function salaGuardada() {
  try { return JSON.parse(sessionStorage.getItem(CHAVE_SESSAO) || 'null'); } catch { return null; }
}

export class Sala {
  constructor(cfg) {
    this.cfg = cfg;
    this.estado = 'fora'; // fora | conectando | aguardando | juntos | reconectando | cheia | erro
    this.detalhe = '';
    this.parceiro = null; // { id, personagem, desde, presente, ultimoSinal }
    this.relogio = new Relogio();
    this.limitador = new Limitador();
    this.ignoradas = 0;
    this.aoEstado = null;     // (estado, detalhe)
    this.aoParceiro = null;   // (evento: 'entrou'|'voltou'|'caiu'|'saiu', parceiro)
    this.aoMensagem = null;   // (tipo, payload)
    this.aoPapel = null;      // (anfitriao)
    this.anfitriao = false;
  }

  get ativa() { return this.estado !== 'fora' && this.estado !== 'erro' && this.estado !== 'cheia'; }
  get conectada() { return this.canal && this.canal.estado === 'conectado'; }
  get comParceiro() { return !!this.parceiro; }
  get parceiroAoVivo() { return !!this.parceiro && this.parceiro.presente && this.conectada; }

  criar(personagem) {
    return this.abrir({ codigo: novoCodigo(), personagem, desde: Date.now(), id: this.idDaAba() });
  }
  entrar(codigo, personagem) {
    const g = salaGuardada();
    // reentrando na mesma sala depois de recarregar a página: mantém identidade e antiguidade
    if (g && g.codigo === codigo) return this.abrir({ ...g, personagem: g.personagem || personagem });
    return this.abrir({ codigo, personagem, desde: Date.now(), id: this.idDaAba() });
  }

  // a identidade vale para esta aba (sessionStorage): recarregar a página reconecta como o mesmo jogador
  idDaAba() {
    try {
      let id = sessionStorage.getItem('ilha-natal-id');
      if (!id || !RE_ID.test(id)) { id = novoId(); sessionStorage.setItem('ilha-natal-id', id); }
      return id;
    } catch { return novoId(); }
  }

  abrir({ codigo, personagem, desde, id }) {
    this.sair(true);
    this.codigo = codigo;
    this.id = id;
    this.personagem = PERSONAGENS.includes(personagem) ? personagem : 'lucas';
    this.desde = desde;
    this.parceiro = null;
    this.relogio.reiniciar();
    this.limitador = new Limitador();
    this.guardar();
    const auth = this.cfg.canalPrivado ? new Autenticacao(this.cfg.url, this.cfg.chave) : null;
    this.auth = auth;
    const canal = new CanalRealtime({
      url: this.cfg.url, chave: this.cfg.chave, topico: 'ilha-natal:' + codigo, chavePresenca: id,
      privado: this.cfg.canalPrivado, obterToken: auth ? () => auth.token() : null,
    });
    this.canal = canal;
    canal.aoEstado = (e, d) => this.aoCanal(e, d);
    canal.aoPresenca = (p) => this.aoPresenca(p);
    canal.aoMensagem = (ev, p) => this.receber(ev, p);
    this.anunciar();
    this.mudar('conectando');
    canal.conectar();
    // celular: a aba volta do segundo plano ou a rede volta → reconecta na hora
    this._visivel = () => { if (document.visibilityState === 'visible') canal.reconectarAgora(); };
    this._online = () => canal.reconectarAgora();
    document.addEventListener('visibilitychange', this._visivel);
    addEventListener('online', this._online);
    this.tPulso = setInterval(() => this.pulso(), 1000);
    return codigo;
  }

  guardar() {
    try { sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify({ codigo: this.codigo, personagem: this.personagem, desde: this.desde, id: this.id })); } catch { /* modo privado */ }
  }

  anunciar() { this.canal && this.canal.rastrear({ id: this.id, p: this.personagem, d: this.desde, v: VERSAO_PROTOCOLO }); }

  // troca de personagem combinada: anuncia o novo na presença
  definirPersonagem(p) {
    if (!PERSONAGENS.includes(p)) return;
    this.personagem = p;
    this.guardar();
    this.anunciar();
  }

  mudar(estado, detalhe = '') {
    if (this.estado === estado && this.detalhe === detalhe) return;
    this.estado = estado; this.detalhe = detalhe;
    this.aoEstado && this.aoEstado(estado, detalhe);
  }

  aoCanal(e, d) {
    if (this.estado === 'cheia' || this.estado === 'fora') return;
    if (e === 'conectado') { this.mudar(this.parceiro?.presente ? 'juntos' : 'aguardando'); this.renovarToken(); }
    else if (e === 'reconectando') this.mudar('reconectando');
    else if (e === 'erro') this.mudar('erro', d);
  }

  renovarToken() {
    clearTimeout(this.tToken);
    if (!this.auth) return;
    const em = Math.max(30000, this.auth.expiraEm - Date.now() - 180000);
    this.tToken = setTimeout(async () => {
      try { this.canal.atualizarToken(await this.auth.token()); } catch (e) { console.warn('[rede] token', e); }
      this.renovarToken();
    }, em);
  }

  // membros: os dois mais antigos (desempate pelo id), com dados válidos
  aoPresenca(mapa) {
    const lista = [];
    for (const [k, metas] of Object.entries(mapa)) {
      const m = metas[metas.length - 1];
      if (!m || m.id !== k || !RE_ID.test(k) || !PERSONAGENS.includes(m.p) || !Number.isFinite(m.d)) continue;
      lista.push({ id: k, personagem: m.p, desde: m.d, versao: m.v });
    }
    lista.sort((a, b) => a.desde - b.desde || (a.id < b.id ? -1 : 1));
    const eu = lista.find((x) => x.id === this.id);
    if (!eu) return; // minha própria entrada ainda não apareceu
    const membros = lista.slice(0, MAX_JOGADORES);
    if (!membros.includes(eu)) {
      this.sair(true);
      try { sessionStorage.removeItem(CHAVE_SESSAO); } catch { /* ok */ }
      this.mudar('cheia', 'Esta sala já tem dois jogadores.');
      return;
    }
    const anf = membros[0].id === this.id;
    if (anf !== this.anfitriao) { this.anfitriao = anf; this.aoPapel && this.aoPapel(anf); }
    const outro = membros.find((x) => x.id !== this.id) || null;
    const p = this.parceiro;
    if (outro && outro.versao !== VERSAO_PROTOCOLO) {
      this.mudar('erro', 'O seu par está com outra versão do jogo. Recarreguem a página (Ctrl+F5).');
      this.sair(true);
      this.estado = 'erro';
      return;
    }
    if (outro) {
      if (p && p.id === outro.id) {
        const voltou = !p.presente, mudou = p.personagem !== outro.personagem;
        p.presente = true; p.personagem = outro.personagem; p.desde = outro.desde;
        clearTimeout(this.tQueda);
        if (voltou) { p.ultimoSinal = performance.now(); this.aoParceiro && this.aoParceiro('voltou', p); }
        else if (mudou) this.aoParceiro && this.aoParceiro('mudou', p);
      } else {
        if (p) this.perderParceiro();
        this.parceiro = { ...outro, presente: true, ultimoSinal: performance.now() };
        this.relogio.reiniciar();
        this.pingsRapidos = 6;
        this.aoParceiro && this.aoParceiro('entrou', this.parceiro);
      }
      if (this.conectada) this.mudar('juntos');
    } else if (p && p.presente) {
      p.presente = false;
      this.aoParceiro && this.aoParceiro('caiu', p);
      clearTimeout(this.tQueda);
      this.tQueda = setTimeout(() => { if (this.parceiro === p && !p.presente) this.perderParceiro(); }, TOLERANCIA_QUEDA_MS);
      if (this.conectada) this.mudar('aguardando');
    }
  }

  perderParceiro() {
    const p = this.parceiro;
    if (!p) return;
    clearTimeout(this.tQueda);
    this.parceiro = null;
    this.relogio.reiniciar();
    this.aoParceiro && this.aoParceiro('saiu', p);
    if (this.conectada) this.mudar('aguardando');
  }

  // ---------- mensagens ----------
  enviar(tipo, payload = {}) {
    if (!this.canal) return false;
    return this.canal.enviar(tipo, { ...payload, rem: this.id }); // rem: remetente (nome reservado)
  }

  receber(tipo, payload) {
    const p = this.parceiro;
    // só o parceiro (membro da sala) fala; o resto é ignorado sem resposta
    if (!p || !payload || typeof payload !== 'object' || payload.rem !== p.id) { this.ignoradas++; return; }
    if (!this.limitador.permitir(tipo) || !tamanhoOk(tipo, payload)) { this.ignoradas++; return; }
    p.ultimoSinal = performance.now();
    if (tipo === 'ping') {
      if (Number.isFinite(payload.t0)) this.enviar('pong', { t0: payload.t0, t1: agoraLocal() });
      return;
    }
    if (tipo === 'pong') {
      if (Number.isFinite(payload.t0) && payload.t0 === this.ultimoPing) this.relogio.amostra(payload.t0, payload.t1, agoraLocal());
      return;
    }
    if (tipo === 'tchau') { this.perderParceiro(); return; }
    this.aoMensagem && this.aoMensagem(tipo, payload);
  }

  // a cada segundo: ping (relógio e latência) e verificação de silêncio
  pulso() {
    const p = this.parceiro;
    if (!p || !this.conectada || !p.presente) return;
    this.contaPulso = (this.contaPulso || 0) + 1;
    const rapido = this.pingsRapidos > 0;
    if (rapido || this.contaPulso % 4 === 0) {
      if (rapido) this.pingsRapidos--;
      this.ultimoPing = agoraLocal();
      this.enviar('ping', { t0: this.ultimoPing });
    }
    p.semSinal = performance.now() - p.ultimoSinal > SILENCIO_MS;
  }

  sair(silencioso = false) {
    clearInterval(this.tPulso); clearTimeout(this.tQueda); clearTimeout(this.tToken);
    if (this._visivel) document.removeEventListener('visibilitychange', this._visivel);
    if (this._online) removeEventListener('online', this._online);
    this._visivel = this._online = null;
    if (this.canal) {
      if (!silencioso) this.enviar('tchau', {});
      this.canal.sair();
      this.canal = null;
    }
    const tinha = this.parceiro;
    this.parceiro = null;
    this.anfitriao = false;
    if (!silencioso) {
      try { sessionStorage.removeItem(CHAVE_SESSAO); } catch { /* ok */ }
      if (tinha) this.aoParceiro && this.aoParceiro('saiu', tinha);
      this.mudar('fora');
    }
  }
}
