// Reprodutor da aba de músicas, ligado ao canal "Música" do áudio do jogo.
// Dois modos com a mesma interface:
//  - buffer (ensaio gerado): AudioBufferSourceNode; o relógio é o do próprio AudioContext;
//  - elemento (arquivo do usuário): <audio> em streaming (pouca memória no celular), ligado ao
//    grafo com createMediaElementSource; o relógio segue el.currentTime por um laço de correção.
// tempo() devolve o instante da música que está SAINDO no alto-falante (desconta a latência
// de saída), sempre a partir dos relógios de áudio — nunca de contagem de quadros.

export class Reprodutor {
  constructor(audio) {
    this.audio = audio;
    this.estado = 'parado'; // parado | tocando | pausado
    this.modo = null;
    this.duracao = 0;
    this.offset = 0;      // posição de reprodução guardada na pausa (s)
    this.t0 = 0;          // (buffer) instante do contexto em que a música estaria no segundo 0
    this.latencia = 0;    // latência de saída estimada (s)
    this.aoTerminar = null;
    this._token = 0;
    this._vis = 0;
  }

  get ctx() { return this.audio.ctx; }

  saida() {
    if (!this._saida) {
      this._saida = this.ctx.createGain();
      this._saida.connect(this.audio.bus.musica);
    }
    return this._saida;
  }

  // ---------- carregar ----------
  usarBuffer(buffer) {
    this.descarregar();
    this.modo = 'buffer';
    this.buffer = buffer;
    this.duracao = buffer.duration;
    this.offset = 0;
  }

  // promessa resolvida quando os metadados chegam (duração real do arquivo)
  usarArquivo(url) {
    this.descarregar();
    this.modo = 'elemento';
    const el = new window.Audio();
    el.preload = 'auto';
    el.src = url;
    this.el = el;
    this.offset = 0;
    this.duracao = 0;
    const token = ++this._token;
    el.addEventListener('ended', () => { if (token === this._token) this.fim(); });
    return new Promise((ok, erro) => {
      el.addEventListener('loadedmetadata', () => { this.duracao = el.duration; ok(el.duration); }, { once: true });
      el.addEventListener('error', () => erro(new Error('não foi possível abrir o arquivo de áudio')), { once: true });
    });
  }

  descarregar() {
    this.pararFonte();
    this._token++;
    if (this.el) {
      this.el.pause();
      try { this.noEl && this.noEl.disconnect(); } catch { /* já desligado */ }
      this.el.removeAttribute('src');
      this.el.load();
    }
    this.el = null; this.noEl = null; this.buffer = null;
    this.modo = null;
    this.estado = 'parado';
    this.offset = 0;
  }

  // ---------- transporte ----------
  async tocar(desde = this.offset) {
    if (!this.ctx || !this.modo) return;
    if (this.ctx.state !== 'running') await this.ctx.resume();
    desde = Math.max(0, Math.min(desde, Math.max(0, this.duracao - 0.05)));
    this.pararFonte();
    const g = this.saida().gain, agora = this.ctx.currentTime;
    g.cancelScheduledValues(agora);
    g.setValueAtTime(0.0001, agora);
    g.exponentialRampToValueAtTime(1, agora + 0.03);
    if (this.modo === 'buffer') {
      const s = this.ctx.createBufferSource();
      s.buffer = this.buffer;
      s.connect(this.saida());
      const quando = agora + 0.02;
      s.start(quando, desde);
      this.t0 = quando - desde;
      const token = ++this._token;
      s.onended = () => { if (token === this._token && this.estado === 'tocando') this.fim(); };
      this.fonte = s;
    } else {
      if (!this.noEl) { this.noEl = this.ctx.createMediaElementSource(this.el); this.noEl.connect(this.saida()); }
      this.el.currentTime = desde;
      await this.el.play();
      this._relogio = null;
    }
    this.offset = desde;
    this._vis = desde - this.latencia;
    this.estado = 'tocando';
  }

  pausar() {
    if (this.estado !== 'tocando') return;
    this.offset = this.posicaoReproducao();
    this._vis = this.offset - this.latencia;
    this.suavizarSaida();
    this.pararFonte();
    this.estado = 'pausado';
  }

  retomar() { if (this.estado === 'pausado') return this.tocar(this.offset); }

  parar() {
    this.suavizarSaida();
    this.pararFonte();
    this.offset = 0;
    this._vis = 0;
    this.estado = 'parado';
  }

  buscar(t) {
    if (this.estado === 'tocando') return this.tocar(t);
    this.offset = Math.max(0, Math.min(t, this.duracao));
    this._vis = this.offset - this.latencia;
  }

  fim() {
    this.pararFonte();
    this.offset = 0;
    this._vis = 0;
    this.estado = 'parado';
    this.aoTerminar && this.aoTerminar();
  }

  suavizarSaida() {
    if (!this._saida) return;
    const g = this._saida.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.0001, t + 0.025);
  }

  pararFonte() {
    if (this.fonte) {
      this._token++;
      const f = this.fonte;
      this.fonte = null;
      try { f.stop(this.ctx.currentTime + 0.03); } catch { /* já parou */ }
    }
    if (this.el && !this.el.paused) this.el.pause();
  }

  // ---------- relógios ----------
  // instante do contexto que está soando agora no alto-falante
  agoraSaida() {
    const c = this.ctx;
    if (c.getOutputTimestamp) {
      const ts = c.getOutputTimestamp();
      if (ts && ts.contextTime > 0 && ts.performanceTime > 0) {
        return ts.contextTime + Math.max(0, performance.now() - ts.performanceTime) / 1000;
      }
    }
    return c.currentTime - (c.outputLatency || 0) - (c.baseLatency || 0);
  }

  // posição do áudio que está sendo entregue ao grafo (sem descontar latência)
  posicaoReproducao() {
    if (this.estado !== 'tocando') return this.offset;
    if (this.modo === 'buffer') return Math.max(0, this.ctx.currentTime - this.t0);
    return this.relogioElemento();
  }

  // el.currentTime pode andar em degraus: um relógio de parede corrige suavemente em direção a ele
  relogioElemento() {
    const el = this.el, agora = performance.now() / 1000;
    const bruto = el.currentTime;
    const r = this._relogio;
    if (!r || el.seeking) { this._relogio = { base: bruto, em: agora, bruto, brutoEm: agora }; return bruto; }
    if (bruto !== r.bruto) { r.bruto = bruto; r.brutoEm = agora; }
    const parado = el.paused || el.readyState < 3;
    const previsto = r.base + (parado ? 0 : agora - r.em);
    const alvo = parado ? bruto : r.bruto + (agora - r.brutoEm);
    const erro = alvo - previsto;
    r.base = Math.abs(erro) > 0.12 ? alvo : previsto + erro * 0.15;
    r.em = agora;
    return r.base;
  }

  // tempo da música que está saindo AGORA (para a dança)
  tempo() {
    if (!this.ctx) return 0;
    if (this.estado !== 'tocando') return this._vis;
    // latência de saída (média móvel; limitada a valores plausíveis)
    const lat = Math.max(0, Math.min(0.5, this.ctx.currentTime - this.agoraSaida()));
    this.latencia += (lat - this.latencia) * 0.05;
    let t;
    if (this.modo === 'buffer') t = this.agoraSaida() - this.t0;
    else t = this.relogioElemento() - this.latencia;
    // nunca anda para trás por ruído de medição (mas aceita buscas)
    if (t < this._vis && this._vis - t < 0.08) t = this._vis;
    this._vis = t;
    return t;
  }
}
