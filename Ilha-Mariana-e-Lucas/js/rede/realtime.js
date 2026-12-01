// Cliente mínimo do Supabase Realtime (Broadcast + Presence) direto sobre WebSocket.
// Fala o protocolo Phoenix com o serializador JSON "1.0.0" — o mesmo que o cliente oficial
// (@supabase/realtime-js) usa com { vsn: '1.0.0' }:
//   mensagem: { topic, event, payload, ref, join_ref }
//   entrar:   event 'phx_join', payload { config: { broadcast, presence, private }, access_token? }
//   enviar:   event 'broadcast', payload { type: 'broadcast', event, payload }
//   presença: event 'presence', payload { type: 'presence', event: 'track', payload }
//             recebe 'presence_state' (mapa completo) e 'presence_diff' ({ joins, leaves })
//   batimento: topic 'phoenix', event 'heartbeat', a cada 25 s
// Sem dependências: evita empacotar ~150 KB de biblioteca num site estático.

const BATIMENTO_MS = 25000;
const ESPERA_ENTRADA_MS = 10000;
const ESPERAS_RECONEXAO = [800, 1600, 3200, 6000, 10000];
const LIMITE_BUFFER = 256 * 1024; // se a rede engasgar, descarta em vez de acumular

// monta o endereço do WebSocket a partir da URL do projeto (https://xxxx.supabase.co)
export function enderecoSocket(url, chave) {
  const u = new URL(url);
  u.protocol = u.protocol === 'https:' || u.protocol === 'wss:' ? 'wss:' : 'ws:';
  u.pathname = u.pathname.replace(/\/+$/, '') + '/realtime/v1/websocket';
  u.search = '';
  u.searchParams.set('apikey', chave);
  u.searchParams.set('vsn', '1.0.0');
  return u.toString();
}

export class CanalRealtime {
  /**
   * @param {object} o
   * @param {string} o.url        URL do projeto Supabase (ou do servidor local de testes)
   * @param {string} o.chave      chave pública (anon/publishable) — nunca a service_role
   * @param {string} o.topico     nome do canal (sem o prefixo "realtime:")
   * @param {string} o.chavePresenca  identificador deste jogador na presença
   * @param {boolean} [o.privado] canal privado (exige token e políticas RLS no projeto)
   * @param {() => Promise<string|null>} [o.obterToken] token de acesso (canais privados)
   */
  constructor(o) {
    this.o = o;
    this.topico = 'realtime:' + o.topico;
    this.estado = 'desconectado'; // desconectado | conectando | conectado | reconectando | erro | encerrado
    this.presenca = {};          // chave -> [metas]
    this.meta = null;            // o que este cliente anuncia na presença
    this.ref = 0;
    this.joinRef = null;
    this.tentativas = 0;
    this.aoEstado = null;        // (estado, detalhe)
    this.aoMensagem = null;      // (evento, payload)
    this.aoPresenca = null;      // (mapa)
    this.enviadas = 0;
    this.recebidas = 0;
    this.descartadas = 0;
  }

  mudar(estado, detalhe = '') {
    if (this.estado === estado && !detalhe) return;
    this.estado = estado;
    this.aoEstado && this.aoEstado(estado, detalhe);
  }

  async conectar() {
    if (this.estado === 'encerrado') return;
    this.limparTimers();
    this.mudar(this.tentativas ? 'reconectando' : 'conectando');
    let token = null;
    if (this.o.privado && this.o.obterToken) {
      try { token = await this.o.obterToken(); } catch (e) { this.falhar('não foi possível autenticar: ' + (e.message || e)); return; }
      if (this.estado === 'encerrado') return;
    }
    let ws;
    try { ws = new WebSocket(enderecoSocket(this.o.url, this.o.chave)); } catch (e) { this.falhar(e.message || String(e)); return; }
    this.ws = ws;
    ws.onopen = () => {
      if (ws !== this.ws) return;
      this.joinRef = String(++this.ref);
      const config = { broadcast: { self: false, ack: false }, presence: { key: this.o.chavePresenca, enabled: true }, private: !!this.o.privado };
      this.cru({ topic: this.topico, event: 'phx_join', payload: token ? { config, access_token: token } : { config }, ref: this.joinRef, join_ref: this.joinRef });
      this.tEntrada = setTimeout(() => { if (ws === this.ws && this.estado !== 'conectado') ws.close(); }, ESPERA_ENTRADA_MS);
      this.batimentoPendente = null;
      this.tBatimento = setInterval(() => this.batimento(), BATIMENTO_MS);
    };
    ws.onmessage = (ev) => { if (ws === this.ws) this.receber(ev.data); };
    ws.onerror = () => { /* o onclose cuida da reconexão */ };
    ws.onclose = () => {
      if (ws !== this.ws) return;
      this.ws = null;
      this.limparTimers();
      if (this.estado === 'encerrado' || this.estado === 'erro') return;
      this.presenca = {};
      this.aoPresenca && this.aoPresenca(this.presenca);
      this.agendarReconexao();
    };
  }

  agendarReconexao() {
    const base = ESPERAS_RECONEXAO[Math.min(this.tentativas, ESPERAS_RECONEXAO.length - 1)];
    this.tentativas++;
    this.mudar('reconectando');
    this.tReconexao = setTimeout(() => this.conectar(), base * (0.8 + Math.random() * 0.4));
  }

  // reconecta já (por exemplo quando a aba volta a ficar visível ou a rede volta)
  reconectarAgora() {
    if (this.estado === 'encerrado' || this.estado === 'erro' || this.estado === 'conectado' || this.estado === 'conectando') return;
    clearTimeout(this.tReconexao);
    this.conectar();
  }

  falhar(motivo) {
    this.limparTimers();
    if (this.ws) { const w = this.ws; this.ws = null; try { w.close(); } catch { /* já fechado */ } }
    this.mudar('erro', motivo);
  }

  batimento() {
    if (!this.ws || this.ws.readyState !== 1) return;
    // o anterior não teve resposta: a conexão está morta (comum ao trocar de rede no celular)
    if (this.batimentoPendente) { this.batimentoPendente = null; this.ws.close(); return; }
    this.batimentoPendente = String(++this.ref);
    this.cru({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: this.batimentoPendente, join_ref: null });
  }

  limparTimers() {
    clearTimeout(this.tEntrada); clearInterval(this.tBatimento); clearTimeout(this.tReconexao);
    this.tEntrada = this.tBatimento = this.tReconexao = null;
  }

  cru(msg) {
    const ws = this.ws;
    if (!ws || ws.readyState !== 1) return false;
    if (ws.bufferedAmount > LIMITE_BUFFER) { this.descartadas++; return false; }
    ws.send(JSON.stringify(msg));
    return true;
  }

  receber(texto) {
    let m;
    try { m = JSON.parse(texto); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const { topic, event, payload, ref } = m;
    if (topic === 'phoenix') { if (event === 'phx_reply' && ref === this.batimentoPendente) this.batimentoPendente = null; return; }
    if (topic !== this.topico) return;
    if (event === 'phx_reply' && ref === this.joinRef) {
      clearTimeout(this.tEntrada);
      if (payload && payload.status === 'ok') {
        this.tentativas = 0;
        this.mudar('conectado');
        if (this.meta) this.rastrear(this.meta);
      } else {
        const motivo = payload?.response?.reason || payload?.response?.message || 'entrada recusada pelo servidor';
        // recusas de autorização não melhoram tentando de novo
        if (/unauthori|forbidden|invalid|jwt|apikey|api key|denied/i.test(String(motivo))) this.falhar(String(motivo));
        else if (this.ws) this.ws.close();
      }
      return;
    }
    if (event === 'phx_error' || event === 'phx_close') { if (this.ws) this.ws.close(); return; }
    if (event === 'presence_state') { this.presenca = {}; this.aplicarPresenca(payload, {}); return; }
    if (event === 'presence_diff') { this.aplicarPresenca(payload?.joins, payload?.leaves); return; }
    if (event === 'broadcast' && payload && typeof payload.event === 'string') {
      this.recebidas++;
      this.aoMensagem && this.aoMensagem(payload.event, payload.payload);
    }
  }

  aplicarPresenca(entradas, saidas) {
    const lista = (v) => (v && Array.isArray(v.metas) ? v.metas.filter((x) => x && typeof x === 'object') : []);
    for (const [k, v] of Object.entries(saidas || {})) {
      const refs = new Set(lista(v).map((x) => x.phx_ref));
      const resto = (this.presenca[k] || []).filter((x) => !refs.has(x.phx_ref));
      if (resto.length) this.presenca[k] = resto; else delete this.presenca[k];
    }
    for (const [k, v] of Object.entries(entradas || {})) {
      const atuais = this.presenca[k] || [];
      const novos = lista(v);
      const refs = new Set(novos.map((x) => x.phx_ref));
      this.presenca[k] = [...atuais.filter((x) => !refs.has(x.phx_ref)), ...novos];
    }
    this.aoPresenca && this.aoPresenca(this.presenca);
  }

  enviar(evento, payload) {
    if (this.estado !== 'conectado') return false;
    const ok = this.cru({ topic: this.topico, event: 'broadcast', payload: { type: 'broadcast', event: evento, payload }, ref: String(++this.ref), join_ref: this.joinRef });
    if (ok) this.enviadas++;
    return ok;
  }

  rastrear(meta) {
    this.meta = meta;
    if (this.estado !== 'conectado') return false;
    return this.cru({ topic: this.topico, event: 'presence', payload: { type: 'presence', event: 'track', payload: meta }, ref: String(++this.ref), join_ref: this.joinRef });
  }

  // canais privados: troca o token antes de ele expirar, sem reentrar no canal
  atualizarToken(token) {
    if (this.estado !== 'conectado' || !token) return false;
    return this.cru({ topic: this.topico, event: 'access_token', payload: { access_token: token }, ref: String(++this.ref), join_ref: this.joinRef });
  }

  sair() {
    if (this.estado === 'encerrado') return;
    this.cru({ topic: this.topico, event: 'phx_leave', payload: {}, ref: String(++this.ref), join_ref: this.joinRef });
    this.limparTimers();
    this.mudar('encerrado');
    const ws = this.ws;
    this.ws = null;
    if (ws) setTimeout(() => { try { ws.close(1000); } catch { /* já fechado */ } }, 50);
    this.presenca = {};
  }
}
