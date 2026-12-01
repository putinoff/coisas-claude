// Aba de músicas e danças: interface, playlist, reprodução e a coreografia do personagem equipado.
// Integra-se ao jogo pelos mesmos caminhos que os gestos (Personagem.fazer / pararAcao), então
// andar, pular, interagir ou fazer outro gesto interrompe a dança naturalmente e o controle volta
// na hora. A dança é uma função do tempo da música (relógio de áudio), não do número de quadros.
import { h } from '../ui/interface.js';
import { PLAYLIST, EXTENSOES, formatarTempo, identificarArquivo } from './playlist.js';
import { COREOGRAFIAS, avaliarDanca, passoAtual } from './coreografias.js';
import { Ritmo, adaptarNivel } from './mapa.js';
import { Reprodutor } from './reprodutor.js';
import { gerarEnsaio, duracaoEnsaio, ensaioEmSegundoPlano } from './ensaio.js';
import { analisarAudio } from './analisador.js';
import { VERSAO_ANALISE } from './analise.js';
import { armazem } from './armazem.js';
import { amortecerAng } from '../nucleo/util.js';
import { DancaDupla } from './dupla.js';

const TAXA_FILTRO = 18;                 // mesma taxa do animador no estado 'coreografia'
// compensa o atraso do filtro de suavização da pose (≈ 1/taxa; medido: 45 ms a 60 quadros/s)
const ANTECIPACAO = 1 / TAXA_FILTRO - 0.01;
const $ = (id) => document.getElementById(id);

const ICONES = {
  tocar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pausar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
  parar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5h11v11h-11z"/></svg>',
  arquivo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h6l2 2h8v10H4z"/><path d="M12 12v5M9.5 14.5 12 12l2.5 2.5"/></svg>',
};

export class Pista {
  constructor(jogo) {
    this.jogo = jogo;
    this.ctx = jogo.ctx;
    this.rep = new Reprodutor(this.ctx.audio);
    this.rep.aoTerminar = () => this.aoFim();
    this.sel = 0;
    this.atual = null;            // { m, fonte, ritmo, coreo }
    this.arquivos = {};           // id -> { url, nome, origem: 'seu'|'pasta', duracao, mapa, tamanho }
    this.ensaios = new Map();     // id -> Promise<{ buffer, mapa }>
    this.carregando = {};         // id -> texto de estado
    this.pedido = 0;
    this.querDancar = true;
    this.dancarino = null;
    this.amp = 1;
    this.tFolga = 0;
    this.aberto = false;
    this.suspensa = false;
    this.motivo = '';
    this.tUI = 0;
    this.montarUI();
    this.carregarSalvos();
    this.dupla = new DancaDupla(this); // online: dança do parceiro e dança a dois
  }

  get emDupla() { return !!this.dupla && this.dupla.ativa; }

  // ======================= interface =======================
  montarUI() {
    this.el = {
      painel: $('musicas'), botao: $('btnMusica'), fechar: $('musFechar'), lista: $('musLista'),
      titulo: $('musTitulo'), artista: $('musArtista'), status: $('musStatus'), passo: $('musPasso'),
      agora: $('musAgora'), total: $('musTotal'), prog: $('musProgresso'), tocar: $('musTocar'), parar: $('musParar'),
      dancar: $('musDancar'), quem: $('musQuem'), arquivos: $('musArquivos'), entrada: $('musEntrada'), capa: $('musCapa'),
      esquecer: $('musEsquecer'), ajuste: $('musAjuste'), ajusteTexto: $('musAjusteTexto'), marcar: $('musMarcar'), desfazer: $('musDesfazer'),
      dupla: $('musDupla'), duplaTexto: $('musDuplaTexto'), duplaBt: $('musDuplaBt'),
    };
    const e = this.el;
    e.botao.addEventListener('click', () => { e.botao.blur(); this.alternar(); });
    e.fechar.addEventListener('click', () => this.fechar());
    e.tocar.addEventListener('click', () => this.botaoTocar());
    e.parar.addEventListener('click', () => (this.emDupla ? this.dupla.comandoParar() : this.interromper()));
    e.duplaBt.addEventListener('click', () => { e.duplaBt.blur(); this.emDupla ? this.dupla.sair() : this.dupla.convidar(); });
    e.dancar.addEventListener('click', () => this.alternarDanca());
    e.arquivos.addEventListener('click', () => { this.alvoArquivo = null; e.entrada.multiple = true; e.entrada.click(); });
    e.entrada.addEventListener('change', () => { this.receberArquivos([...e.entrada.files], this.alvoArquivo); e.entrada.value = ''; });
    e.esquecer.addEventListener('click', () => this.esquecerArquivos());
    e.marcar.addEventListener('click', () => this.marcarBatida());
    e.desfazer.addEventListener('click', () => this.desfazerAjuste());
    // barra de progresso: arrastar não briga com a atualização; soltar faz a busca
    e.prog.addEventListener('input', () => { this.arrastando = true; e.agora.textContent = formatarTempo((e.prog.value / 1000) * this.rep.duracao); });
    e.prog.addEventListener('change', () => {
      this.arrastando = false;
      if (!this.rep.duracao) return;
      const t = (e.prog.value / 1000) * this.rep.duracao;
      if (this.emDupla) this.dupla.comandoBuscar(t); else this.buscar(t);
    });
    e.painel.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); this.fechar(); } });
    this.itens = PLAYLIST.map((m, i) => {
      const dur = h('span', { class: 'mus-dur' });
      const eq = h('span', { class: 'mus-eq', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
      const bt = h('button', { class: 'mus-item', 'data-i': i, onclick: () => (this.emDupla ? this.dupla.comandoTocar(i) : this.selecionar(i, true)) },
        h('span', { class: 'mus-num' }, String(i + 1).padStart(2, '0')),
        h('span', { class: 'mus-txt' }, h('b', {}, m.titulo), h('small', {}, m.artista), dur),
        eq);
      const arq = h('button', { class: 'mus-arq', 'aria-label': `Escolher arquivo para ${m.titulo}`, title: 'Escolher o arquivo desta música', html: ICONES.arquivo,
        onclick: () => { this.alvoArquivo = m; e.entrada.multiple = false; e.entrada.click(); } });
      const li = h('li', {}, bt, arq);
      e.lista.appendChild(li);
      return { li, bt, dur, arq };
    });
    this.desenharLista();
    this.desenharTransporte();
  }

  desenharLista() {
    PLAYLIST.forEach((m, i) => {
      const it = this.itens[i], a = this.arquivos[m.id];
      const tocando = this.atual && this.atual.m === m && this.rep.estado !== 'parado';
      it.li.classList.toggle('selecionada', i === this.sel);
      it.li.classList.toggle('tocando', !!tocando && this.rep.estado === 'tocando');
      it.bt.setAttribute('aria-current', i === this.sel ? 'true' : 'false');
      it.arq.classList.toggle('tem', !!a);
      let txt;
      if (this.carregando[m.id]) txt = [formatarTempo(a?.duracao ?? m.duracaoRef), h('span', { class: 'mus-tag' }, this.carregando[m.id])];
      else if (a) txt = [formatarTempo(a.duracao ?? m.duracaoRef), h('span', { class: 'mus-tag seu' }, a.origem === 'pasta' ? 'pasta musicas/' : 'seu arquivo')];
      else txt = [formatarTempo(m.duracaoRef), h('span', { class: 'mus-tag' }, `ensaio ${formatarTempo(duracaoEnsaio(m))}`)];
      it.dur.replaceChildren(...txt);
      it.dur.title = a?.duracao ? `Duração do arquivo: ${formatarTempo(a.duracao)} · gravação original: ${formatarTempo(m.duracaoRef)}` : `Duração da gravação original: ${m.fonteDuracao}`;
    });
  }

  desenharTransporte() {
    const e = this.el, r = this.rep, m = PLAYLIST[this.sel];
    const tocando = r.estado === 'tocando';
    e.tocar.innerHTML = tocando ? ICONES.pausar : ICONES.tocar;
    e.tocar.setAttribute('aria-label', tocando ? 'Pausar' : r.estado === 'pausado' ? 'Retomar' : 'Tocar');
    e.tocar.title = e.tocar.getAttribute('aria-label');
    // carregando: o botão pulsa para mostrar que o toque foi recebido
    const aguardando = !tocando && !!this.carregando[m.id] && this.pedidoAtivo;
    e.tocar.classList.toggle('aguardando', aguardando);
    e.tocar.setAttribute('aria-busy', aguardando ? 'true' : 'false');
    e.parar.innerHTML = ICONES.parar;
    e.parar.disabled = r.estado === 'parado';
    e.dancar.setAttribute('aria-pressed', this.querDancar ? 'true' : 'false');
    e.dancar.textContent = this.querDancar ? 'Dançando' : 'Dançar';
    e.titulo.textContent = m.titulo;
    e.artista.textContent = m.artista;
    e.quem.innerHTML = `Quem dança: <b>${this.jogo.jog.nome}</b>`;
    this.el.painel.classList.toggle('com-musica', r.estado !== 'parado');
    // online: convite para dançar junto / sair da dança a dois
    const dupla = this.jogo.rede?.emDupla;
    e.dupla.classList.toggle('oculto', !dupla);
    if (dupla) {
      const par = this.jogo.par.nome;
      e.dupla.classList.toggle('ativa', this.emDupla);
      e.duplaTexto.innerHTML = this.emDupla ? `Dançando junto com <b>${par}</b>` : `${par} está na ilha com você`;
      e.duplaBt.textContent = this.emDupla ? 'Dançar sozinho' : `Dançar com ${par}`;
    }
  }

  status(txt) { if (this._status !== txt) { this._status = txt; this.el.status.textContent = txt; } }

  alternar() { this.aberto ? this.fechar() : this.abrir(); }
  abrir() {
    if (!this.jogo.iniciado || this.jogo.foto) return;
    this.aberto = true;
    this.el.painel.classList.remove('oculto');
    this.el.botao.setAttribute('aria-expanded', 'true');
    document.body.classList.add('com-musicas');
    this.ctx.audio.sfx('abrir');
    this.verificarPasta();
    this.adiantarEnsaio();
    this.desenharLista();
    this.desenharTransporte();
  }
  fechar() {
    if (!this.aberto) return;
    this.aberto = false;
    if (this.el.painel.contains(document.activeElement)) document.activeElement.blur();
    this.el.painel.classList.add('oculto');
    this.el.botao.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('com-musicas');
    this.limparDeslocamento();
  }

  // ======================= arquivos =======================
  async carregarSalvos() {
    try {
      const regs = await armazem.todos();
      for (const r of regs) {
        if (!r.blob || !PLAYLIST.some((m) => m.id === r.id)) continue;
        const valido = (m) => (m && m.v === VERSAO_ANALISE ? m : null);
        this.arquivos[r.id] = { url: URL.createObjectURL(r.blob), nome: r.nome, origem: 'seu', duracao: r.duracao, mapa: valido(r.mapa), mapaAuto: valido(r.mapaAuto), tamanho: r.blob.size, blob: r.blob };
      }
      this.desenharLista();
    } catch { /* navegador sem IndexedDB: os arquivos valem só nesta visita */ }
  }

  // pasta musicas/ opcional, descrita por musicas/musicas.json (veja musicas/LEIA-ME.txt)
  async verificarPasta() {
    if (this._pastaVista) return;
    this._pastaVista = true;
    try {
      const r = await fetch('musicas/musicas.json', { cache: 'no-cache' });
      if (!r.ok) return;
      const lista = await r.json();
      for (const m of PLAYLIST) {
        const nome = lista[m.id];
        if (!nome || this.arquivos[m.id]) continue;
        const ext = nome.split('.').pop().toLowerCase();
        if (!EXTENSOES.includes(ext)) continue;
        this.arquivos[m.id] = { url: 'musicas/' + encodeURIComponent(nome), nome, origem: 'pasta', duracao: null, mapa: null };
        this.lerDuracao(m.id);
      }
      this.desenharLista();
    } catch { /* sem pasta configurada */ }
  }

  lerDuracao(id) {
    const a = this.arquivos[id];
    const el = new window.Audio();
    el.preload = 'metadata';
    el.addEventListener('loadedmetadata', () => { a.duracao = el.duration; this.desenharLista(); el.removeAttribute('src'); }, { once: true });
    el.addEventListener('error', () => { delete this.arquivos[id]; this.desenharLista(); }, { once: true });
    el.src = a.url;
  }

  async receberArquivos(files, alvo) {
    const { ui } = this.ctx;
    const naoReconhecidos = [];
    for (const f of files) {
      const m = alvo || identificarArquivo(f.name);
      if (!m) { naoReconhecidos.push(f.name); continue; }
      if (!f.type.startsWith('audio/') && !EXTENSOES.includes(f.name.split('.').pop().toLowerCase())) { naoReconhecidos.push(f.name); continue; }
      const antigo = this.arquivos[m.id];
      if (antigo && antigo.origem === 'seu') URL.revokeObjectURL(antigo.url);
      const url = URL.createObjectURL(f);
      const reg = { url, nome: f.name, origem: 'seu', duracao: null, mapa: null, tamanho: f.size, blob: f };
      this.arquivos[m.id] = reg;
      // duração real do arquivo
      await new Promise((ok) => {
        const el = new window.Audio();
        el.preload = 'metadata';
        el.addEventListener('loadedmetadata', () => { reg.duracao = el.duration; ok(); }, { once: true });
        el.addEventListener('error', () => { ok(); }, { once: true });
        el.src = url;
      });
      if (!reg.duracao) { delete this.arquivos[m.id]; naoReconhecidos.push(f.name); continue; }
      try { await armazem.salvar({ id: m.id, blob: f, nome: f.name, duracao: reg.duracao, mapa: null }); } catch { /* sem espaço: vale só nesta visita */ }
      // se for a música tocando, passa a usar o arquivo
      if (this.atual && this.atual.m === m && this.rep.estado !== 'parado' && !this.emDupla) this.selecionar(PLAYLIST.indexOf(m), true);
    }
    this.desenharLista();
    this.dupla.enviarArquivos();
    if (naoReconhecidos.length) ui.aviso(`Não reconheci: <b>${naoReconhecidos.slice(0, 3).join(', ')}</b>${naoReconhecidos.length > 3 ? '…' : ''}. Use o botão de pasta ao lado da música.`, 5200);
    else if (files.length) ui.aviso(files.length === 1 ? 'Arquivo guardado neste navegador.' : `${files.length} arquivos guardados neste navegador.`, 2600);
  }

  async esquecerArquivos() {
    for (const [id, a] of Object.entries(this.arquivos)) if (a.origem === 'seu') { URL.revokeObjectURL(a.url); delete this.arquivos[id]; }
    try { await armazem.limpar(); } catch { /* nada salvo */ }
    if (this.atual && this.atual.fonte === 'seu') this.interromper();
    this.desenharLista();
    this.dupla.enviarArquivos();
    this.ctx.ui.aviso('Os arquivos de música foram apagados deste navegador.', 2600);
  }

  // ======================= reprodução =======================
  botaoTocar() {
    const r = this.rep;
    if (this.emDupla) {
      const s = this.dupla.sessao;
      if (s.est === 'tocando' || s.est === 'preparando') this.dupla.comandoPausar();
      else if (s.est === 'pausado' && s.id === PLAYLIST[this.sel].id) this.dupla.comandoRetomar();
      else this.dupla.comandoTocar(this.sel);
      return;
    }
    if (r.estado === 'tocando') { r.pausar(); this.desenharTransporte(); this.desenharLista(); return; }
    if (r.estado === 'pausado' && this.atual && this.atual.m === PLAYLIST[this.sel]) { this.querDancar = true; r.retomar().then(() => { this.desenharTransporte(); this.desenharLista(); }); return; }
    this.selecionar(this.sel, true);
  }

  // gera (ou reaproveita) o ensaio de uma música; o progresso aparece na lista e no status
  prepararEnsaio(m) {
    if (!this.ensaios.has(m.id)) {
      const ctxAudio = this.ctx.audio.ctx;
      const prom = gerarEnsaio(m, ctxAudio, (f) => {
        if (!this.carregando[m.id]) return;
        this.carregando[m.id] = `gerando ensaio ${Math.round(f * 100)}%`;
        if (this.aberto && (this._desenhoProg || 0) < performance.now() - 300) { this._desenhoProg = performance.now(); this.desenharLista(); }
      }).catch((e) => { this.ensaios.delete(m.id); throw e; });
      prom.then(() => { prom.pronto = true; }, () => { /* tratado em selecionar */ });
      this.ensaios.set(m.id, prom);
      // guarda só os dois ensaios mais recentes na memória
      const chaves = [...this.ensaios.keys()].filter((k) => k !== m.id);
      while (chaves.length > 1) this.ensaios.delete(chaves.shift());
    }
    return this.ensaios.get(m.id);
  }

  // adianta o ensaio da música selecionada (só quando a geração roda fora da thread do jogo)
  adiantarEnsaio() {
    const m = PLAYLIST[this.sel];
    if (this.arquivos[m.id] || this.ensaios.has(m.id) || !this.ctx.audio.ctx || !ensaioEmSegundoPlano()) return;
    this.prepararEnsaio(m).catch(() => { /* tenta de novo ao tocar */ });
  }

  // opcoes.aguardar: só carrega (a dança a dois decide quando tocar); opcoes.forcarEnsaio: ignora o arquivo
  async selecionar(i, tocar, opcoes = {}) {
    const m = PLAYLIST[i];
    const pedido = ++this.pedido;
    this.sel = i;
    this.toques = null;
    this.el.marcar.classList.remove('marcando'); this.el.marcar.textContent = 'Marcar batida';
    // troca limpa: para a fonte e a dança anteriores antes de qualquer coisa
    this.encerrarDanca();
    this.rep.parar();
    this.rep.descarregar();
    this.atual = null;
    this.querDancar = true;
    if (!tocar) { this.pedidoAtivo = false; this.desenharLista(); this.desenharTransporte(); return; }
    this.ctx.audio.iniciar();
    this.pedidoAtivo = true;
    // a trilha da ilha continua até a música estar pronta (senão o toque parece não fazer nada)
    const coreo = COREOGRAFIAS[m.id];
    const a = opcoes.forcarEnsaio ? null : this.arquivos[m.id];
    this.desenharTransporte();
    try {
      if (a) {
        this.carregando[m.id] = 'abrindo…';
        this.desenharLista();
        await this.rep.usarArquivo(a.url);
        if (pedido !== this.pedido) return;
        a.duracao = this.rep.duracao;
        this.atual = { m, fonte: a.origem, ritmo: a.mapa ? new Ritmo(adaptarNivel(a.mapa, coreo.bpm)) : null, coreo };
        delete this.carregando[m.id];
        this.ctx.audio.silenciarTrilha(true);
        if (!opcoes.aguardar) await this.rep.tocar(0);
        if (!a.mapa) this.analisar(m, a, pedido);
      } else {
        const pronto = this.ensaios.get(m.id);
        if (!pronto || !pronto.pronto) { this.carregando[m.id] = 'gerando ensaio…'; this.desenharLista(); this.desenharTransporte(); }
        const ens = await this.prepararEnsaio(m);
        delete this.carregando[m.id];
        if (pedido !== this.pedido) { this.desenharLista(); return; }
        this.rep.usarBuffer(ens.buffer);
        this.atual = { m, fonte: 'ensaio', ritmo: new Ritmo(adaptarNivel(ens.mapa, coreo.bpm)), coreo };
        this.ctx.audio.silenciarTrilha(true);
        if (!opcoes.aguardar) await this.rep.tocar(0);
      }
    } catch (err) {
      delete this.carregando[m.id];
      if (pedido !== this.pedido) return;
      console.warn(err);
      this.ctx.ui.aviso(`Não consegui tocar <b>${m.titulo}</b>: ${err.message || err}.`, 4200);
      this.rep.parar();
      this.ctx.audio.silenciarTrilha(false);
    }
    if (pedido !== this.pedido) return;
    this.pedidoAtivo = false;
    this.desenharLista();
    this.desenharTransporte();
  }

  async analisar(m, a, pedido) {
    this.carregando[m.id] = 'analisando ritmo…';
    this.desenharLista();
    try {
      const buf = a.blob ? await a.blob.arrayBuffer() : await (await fetch(a.url)).arrayBuffer();
      const opcoes = m.bpmRef ? { bpmCentro: m.bpmRef, largura: 0.35 } : { bpmCentro: COREOGRAFIAS[m.id].bpm, largura: 0.9 };
      const mapa = await analisarAudio(buf, opcoes);
      a.mapa = mapa;
      if (a.origem === 'seu') { try { await armazem.salvar({ id: m.id, blob: a.blob, nome: a.nome, duracao: a.duracao, mapa }); } catch { /* sem espaço */ } }
      if (this.atual && this.atual.m === m && pedido === this.pedido) this.atual.ritmo = new Ritmo(adaptarNivel(mapa, this.atual.coreo.bpm));
    } catch (err) {
      console.warn(err);
      this.ctx.ui.aviso(`Não consegui analisar o ritmo de <b>${m.titulo}</b>. A música toca, mas sem dança.`, 4200);
    }
    delete this.carregando[m.id];
    this.desenharLista();
  }

  buscar(t) { this.rep.buscar(t); this.desenharTransporte(); }

  // ======================= correção manual da batida =======================
  // Para arquivos analisados: o jogador toca no ritmo (começando no "1"). Com o andamento dos toques,
  // a análise roda de novo com preferência estreita; depois a fase (contratempo e cabeça de compasso)
  // é alinhada aos toques. O resultado fica salvo junto do arquivo.
  marcarBatida() {
    const at = this.atual, e = this.el;
    if (!at || at.fonte === 'ensaio' || this.rep.estado !== 'tocando') return;
    const t = this.rep.tempo();
    if (!this.toques) { this.toques = []; e.marcar.classList.add('marcando'); }
    this.toques.push(t);
    const faltam = 8 - this.toques.length;
    if (faltam > 0) { e.ajusteTexto.textContent = this.toques.length === 1 ? 'Continue tocando no ritmo…' : `Mais ${faltam} toques…`; e.marcar.textContent = 'Toque no ritmo'; return; }
    const toques = this.toques;
    this.toques = null;
    e.marcar.classList.remove('marcando');
    e.marcar.textContent = 'Marcar batida';
    this.aplicarToques(at, toques);
  }

  async aplicarToques(at, toques) {
    const { ui } = this.ctx;
    const iv = toques.slice(1).map((t, i) => t - toques[i]).sort((a, b) => a - b);
    const med = iv[Math.floor(iv.length / 2)];
    const bons = iv.filter((d) => d > med * 0.75 && d < med * 1.25);
    if (bons.length < 5 || med < 0.25 || med > 2) { ui.aviso('Os toques ficaram irregulares. Tente de novo, acompanhando a batida.', 3200); return; }
    const bpmToque = 60 / (bons.reduce((s, d) => s + d, 0) / bons.length);
    const a = this.arquivos[at.m.id];
    this.carregando[at.m.id] = 'ajustando ritmo…';
    this.desenharLista();
    try {
      const buf = a.blob ? await a.blob.arrayBuffer() : await (await fetch(a.url)).arrayBuffer();
      const novo = await analisarAudio(buf, { bpmCentro: bpmToque, largura: 0.08 });
      let mapa = adaptarNivel(novo, at.coreo.bpm);
      // contratempo: se os toques caem no meio das batidas, usa a grade deslocada de meio tempo
      let r = new Ritmo(mapa);
      const desvio = toques.map((t) => { const p = r.posicao(t); return Math.abs(p - Math.round(p)); }).sort((x, y) => x - y);
      if (desvio[Math.floor(desvio.length / 2)] > 0.3) {
        const b = mapa.batidas;
        mapa = { ...mapa, batidas: b.slice(1).map((t, i) => (t + b[i]) / 2) };
        r = new Ritmo(mapa);
      }
      // o primeiro toque é o "1" do compasso
      const k0 = Math.round(r.posicao(toques[0]));
      mapa = { ...mapa, fase: ((k0 % 4) + 4) % 4, manual: true };
      if (!a.mapaAuto) a.mapaAuto = a.mapa;
      a.mapa = mapa;
      if (a.origem === 'seu') { try { await armazem.salvar({ id: at.m.id, blob: a.blob, nome: a.nome, duracao: a.duracao, mapa, mapaAuto: a.mapaAuto }); } catch { /* sem espaço */ } }
      if (this.atual === at) at.ritmo = new Ritmo(adaptarNivel(mapa, at.coreo.bpm));
      ui.aviso(`Batida ajustada: <b>${Math.round(mapa.bpm)} bpm</b>.`, 2600);
    } catch (err) {
      console.warn(err);
      ui.aviso('Não consegui ajustar o ritmo deste arquivo.', 3000);
    }
    delete this.carregando[at.m.id];
    this.desenharLista();
  }

  async desfazerAjuste() {
    const at = this.atual;
    if (!at) return;
    const a = this.arquivos[at.m.id];
    if (!a || !a.mapaAuto) return;
    a.mapa = a.mapaAuto; a.mapaAuto = null;
    if (a.origem === 'seu') { try { await armazem.salvar({ id: at.m.id, blob: a.blob, nome: a.nome, duracao: a.duracao, mapa: a.mapa }); } catch { /* sem espaço */ } }
    at.ritmo = new Ritmo(adaptarNivel(a.mapa, at.coreo.bpm));
  }

  // daDupla: o estado compartilhado mandou parar (não sai da dança a dois)
  interromper(daDupla = false) {
    if (!daDupla && this.emDupla) this.dupla.sair();
    clearTimeout(this.dupla?.tInicio);
    this.pedido++;
    this.pedidoAtivo = false;
    this.encerrarDanca();
    this.rep.parar();
    this.atual = null;
    this.ctx.audio.silenciarTrilha(false);
    this.suspensa = false;
    this.desenharLista();
    this.desenharTransporte();
  }

  aoFim() {
    if (this.emDupla) this.dupla.fimLocal();
    this.encerrarDanca();
    this.atual = null;
    this.ctx.audio.silenciarTrilha(false);
    this.desenharLista();
    this.desenharTransporte();
  }

  alternarDanca() {
    this.querDancar = !this.querDancar;
    if (!this.querDancar) this.encerrarDanca();
    else if (this.rep.estado === 'parado') { if (this.emDupla) this.dupla.comandoTocar(this.sel); else this.selecionar(this.sel, true); }
    this.desenharTransporte();
  }

  // ======================= dança =======================
  // motivo para não dançar agora (null = pode)
  impedimento(d) {
    const j = this.jogo;
    if (!this.atual) return 'sem música';
    if (!this.atual.ritmo) return 'analisando o ritmo…';
    if (j.foto) return 'modo foto';
    if (j.cinematica) return 'cena';
    if (j.minijogo) return 'minigame';
    if (d.ocupado) return `${d.nome} precisa se levantar para dançar`;
    if (d.pos.y < 0.35 || d.superficie() === 'agua') return `${d.nome} dança quando sair da água`;
    if (!d.noChao) return 'no ar';
    return null;
  }

  dancando(d) { return !!d && d.acao === 'coreografia' && d.anim.estado === 'coreografia'; }

  iniciarDanca(d) {
    const atual = this.atual;
    const dancarino = d;
    this.dancarino = d;
    this.tDanca = 0;
    this.tFolga = 0;
    d.giro = 0;
    d.vel.set(0, 0);
    // vira de frente para a câmera (na dança a dois, com o parceiro perto: de frente para ele)
    const cam = this.ctx.camera.cam.position, par = this.jogo.par;
    const juntos = this.emDupla && Math.hypot(par.pos.x - d.pos.x, par.pos.z - d.pos.z) < 4;
    this.rumoAlvo = juntos ? Math.atan2(par.pos.x - d.pos.x, par.pos.z - d.pos.z) : Math.atan2(cam.x - d.pos.x, cam.z - d.pos.z);
    const fn = (p) => {
      if (this.atual !== atual || !atual.ritmo) return;
      const t = this.rep.tempo() + ANTECIPACAO;
      avaliarDanca(p, atual.coreo, atual.ritmo, t, { amp: this.amp });
      dancarino.giro = p.giro || 0;
      dancarino.raiz.rotation.y = dancarino.rumo + dancarino.giro;
      dancarino.anim.aux.olhosFechados = (p.olhos || 0) > 0.5;
      dancarino.anim.expressao = p.boca ? 'aberta' : 'sorriso';
    };
    d.fazer('coreografia', Infinity, { coreografia: fn });
  }

  encerrarDanca() {
    const d = this.dancarino;
    if (!d) return;
    // incorpora o giro ao rumo: sem "estalo" de rotação ao sair
    if (d.giro) { d.rumo += d.giro; d.giro = 0; d.raiz.rotation.y = d.rumo; }
    if (d.acao === 'coreografia') {
      // se outra pose já assumiu (foto, banco), só limpa a ação sem sobrescrever a pose
      if (d.anim.estado === 'coreografia') d.pararAcao();
      else { d.acaoTempo = 0; d.acao = null; }
    }
    d.anim.aux.coreografia = null;
    d.anim.aux.olhosFechados = false;
    d.anim.expressao = 'sorriso';
    this.liberarPar();
    this.dancarino = null;
  }

  liberarPar() {
    for (const pp of Object.values(this.jogo.p)) if (this.alvoPar && pp.alvoFixo === this.alvoPar) pp.alvoFixo = null;
    this.alvoPar = null;
  }

  // espaço livre em volta (m): testa círculos crescentes contra os colisores do mundo
  folga(d) {
    const col = this.ctx.col;
    for (const r of [0.95, 0.85, 0.75, 0.65, 0.55, 0.45]) {
      const [x, z] = col.resolver(d.pos.x, d.pos.z, r, null, d.pos.y);
      if (Math.hypot(x - d.pos.x, z - d.pos.z) < 0.004) return r;
    }
    return 0.35;
  }

  // o par se afasta um pouco e assiste (sem invadir o espaço dos braços)
  cuidarDoPar(d) {
    const par = d === this.jogo.jog && !this.jogo.dupla ? this.jogo.par : null; // online o par é do outro jogador
    if (!par || par.ocupado || (par.alvoFixo && par.alvoFixo !== this.alvoPar)) return;
    const dist = Math.hypot(par.pos.x - d.pos.x, par.pos.z - d.pos.z);
    if (this.alvoPar) {
      const a = this.alvoPar;
      a.rumo = Math.atan2(d.pos.x - a.x, d.pos.z - a.z);
      return;
    }
    if (dist >= 1.55) return;
    const col = this.ctx.col;
    const base = Math.atan2(par.pos.x - d.pos.x, par.pos.z - d.pos.z);
    for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, Math.PI]) {
      const ang = base + da, R = 1.8;
      const x = d.pos.x + Math.sin(ang) * R, z = d.pos.z + Math.cos(ang) * R;
      const [rx, rz] = col.resolver(x, z, par.raio);
      const y = col.alturaEm(rx, rz);
      if (Math.hypot(rx - x, rz - z) > 0.01 || y < col.limiteAgua + 0.4 || Math.abs(y - d.pos.y) > 0.6) continue;
      this.alvoPar = par.alvoFixo = { x: rx, z: rz, rumo: Math.atan2(d.pos.x - rx, d.pos.z - rz) };
      return;
    }
  }

  // ======================= laço =======================
  atualizar(dt) {
    const j = this.jogo, { entrada, ui } = this.ctx;
    if (!j.iniciado) return;
    if (entrada.apertou('KeyM') && !ui.ocupada && !j.foto && !j.minijogo) this.alternar();
    // alguns segundos depois de começar, prepara o ensaio da música selecionada em segundo plano
    if (!this._adiantou && this.ctx.audio.ativo && (this._tAdiantar = (this._tAdiantar || 0) + dt) > 6) { this._adiantou = true; this.adiantarEnsaio(); }
    if (this.aberto && (j.foto || j.minijogo)) this.fechar();
    if (this.el.botao.disabled !== !!j.minijogo) this.el.botao.disabled = !!j.minijogo;

    // pausa do jogo (menu) congela a música junto com o mundo
    if (j.pausaMundo && this.rep.estado === 'tocando') { this.rep.pausar(); this.suspensa = true; this.desenharTransporte(); }
    else if (!j.pausaMundo && this.suspensa) { this.suspensa = false; if (this.rep.estado === 'pausado') this.rep.retomar().then(() => this.desenharTransporte()); }

    // minigame tem trilha própria: a música da pista é interrompida
    if (j.minijogo && this.emDupla) this.dupla.sair();
    if (j.minijogo && (this.rep.estado !== 'parado' || this.atual)) {
      this.interromper();
      ui.aviso('A música da pista parou para o minigame.', 2600);
    }

    // ---- dança ----
    const d = j.jog;
    if (this.dancarino && this.dancarino !== d) this.encerrarDanca(); // trocou de personagem
    const motivo = this.impedimento(d);
    const dancando = this.dancando(d);
    if (this.dancarino === d && (!dancando || motivo)) {
      // interrompida por fora. Andar, pular, interagir ou fazer um gesto é escolha do jogador:
      // a dança fica desligada até ele pedir de novo. Água, foto, banco etc. só suspendem.
      const ambiental = motivo && motivo !== 'no ar';
      if (!ambiental) this.querDancar = false;
      this.encerrarDanca();
      this.desenharTransporte();
    } else if (dancando && (this.rep.estado === 'parado' || !this.querDancar)) {
      this.encerrarDanca();
    } else if (!dancando && !motivo && this.querDancar && this.rep.estado === 'tocando') {
      this.iniciarDanca(d);
    }
    if (this.dancando(d)) {
      this.tDanca += dt;
      if (this.tDanca < 1.2) d.rumo = amortecerAng(d.rumo, this.rumoAlvo, 5, dt);
      this.tFolga -= dt;
      if (this.tFolga <= 0) { this.tFolga = 0.25; this.ampAlvo = Math.max(0.3, Math.min(1, (this.folga(d) - 0.35) / 0.5)); this.cuidarDoPar(d); }
      this.amp += ((this.ampAlvo ?? 1) - this.amp) * Math.min(1, dt * 3);
    } else if (this.alvoPar) this.liberarPar();
    this.motivo = motivo;

    this.dupla.atualizar(dt);
    if (this._duplaUI !== `${!!j.rede.emDupla}${this.emDupla}${j.par.nome}`) { this._duplaUI = `${!!j.rede.emDupla}${this.emDupla}${j.par.nome}`; this.desenharTransporte(); }
    this.atualizarUI(dt);
    this.deslocarCamera();
  }

  // pose da coreografia do parceiro online (null = ainda sem dados: ele faz o gingado genérico)
  dancaRemota(pp) { return this.dupla.dancaRemota(pp); }

  atualizarUI(dt) {
    if (!this.aberto) return;
    const r = this.rep, e = this.el;
    const t = r.tempo();
    // indicador de batida (mesmo relógio da dança)
    const at = this.atual;
    if (at && at.ritmo && r.estado !== 'parado') {
      const pos = at.ritmo.posicao(t);
      const fracao = pos - Math.floor(pos);
      e.capa.style.setProperty('--batida', (1 - Math.min(1, fracao * 3)).toFixed(3));
      e.capa.dataset.tempo = String(((Math.floor(pos - at.ritmo.fase) % 4) + 4) % 4 + 1);
    } else e.capa.style.setProperty('--batida', '0');
    this.tUI -= dt;
    if (this.tUI > 0) return;
    this.tUI = 0.2;
    const msel = PLAYLIST[this.sel];
    const dur = r.modo ? r.duracao : 0;
    e.total.textContent = formatarTempo(dur || this.arquivos[msel.id]?.duracao || duracaoEnsaio(msel));
    if (!this.arrastando) {
      e.agora.textContent = formatarTempo(Math.max(0, t));
      e.prog.value = dur ? String(Math.round((Math.max(0, t) / dur) * 1000)) : '0';
    }
    e.prog.disabled = r.estado === 'parado';
    // estado
    const d = this.jogo.jog;
    let st;
    if (this.carregando[PLAYLIST[this.sel].id]) st = this.carregando[PLAYLIST[this.sel].id].replace('…', '') + '…';
    else if (!at) st = this.arquivos[PLAYLIST[this.sel].id] ? 'Pronta para tocar o seu arquivo.' : 'Sem arquivo: toca um ensaio instrumental gerado pelo jogo (não é a gravação original).';
    else if (r.estado === 'pausado') st = this.suspensa ? 'Pausada junto com o jogo.' : 'Pausada.';
    else if (!this.querDancar) st = `${d.nome} parou de dançar — toque em Dançar para voltar.`;
    else if (this.motivo && this.motivo !== 'sem música') st = this.motivo.charAt(0).toUpperCase() + this.motivo.slice(1) + '.';
    else st = at.fonte === 'ensaio' ? 'Ensaio instrumental gerado pelo jogo · batidas exatas.' : `Seu arquivo · ritmo analisado (${Math.round(at.ritmo.m.bpm)} bpm).`;
    this.status(st);
    const ajustavel = !!(at && at.fonte !== 'ensaio' && at.ritmo && r.estado === 'tocando') || !!this.toques;
    e.ajuste.classList.toggle('oculto', !ajustavel);
    if (ajustavel && !this.toques) {
      const a = this.arquivos[at.m.id];
      e.desfazer.classList.toggle('oculto', !(a && a.mapaAuto));
      e.ajusteTexto.textContent = a && a.mapaAuto ? 'Batida marcada por você.' : 'A dança está fora do ritmo?';
    }
    const passo = at && at.ritmo && this.dancando(d) ? `${at.coreo.nome} · ${passoAtual(at.coreo, at.ritmo, t)}${this.amp < 0.95 ? ' · pouco espaço' : ''}` : '';
    if (this._passo !== passo) { this._passo = passo; e.passo.textContent = passo; }
    if (this._quem !== d.nome) { this._quem = d.nome; this.desenharTransporte(); }
    const tocando = r.estado === 'tocando';
    if (this._tocando !== tocando) { this._tocando = tocando; this.desenharTransporte(); this.desenharLista(); }
  }

  // celular em pé: a folha de baixo cobre parte da tela, então a cena sobe para o personagem ficar visível
  deslocarCamera() {
    const cam = this.ctx.camera.cam;
    const folha = this.aberto && !this.jogo.foto && innerWidth <= 640 && innerHeight > innerWidth;
    if (!folha) { this.limparDeslocamento(); return; }
    const alt = this.el.painel.offsetHeight;
    const dy = Math.round(alt * 0.42);
    const v = cam.view;
    if (!v || !v.enabled || v.fullWidth !== innerWidth || v.fullHeight !== innerHeight || v.offsetY !== dy) {
      cam.setViewOffset(innerWidth, innerHeight, 0, dy, innerWidth, innerHeight);
    }
  }
  limparDeslocamento() {
    const cam = this.ctx.camera.cam;
    if (cam.view && cam.view.enabled) cam.clearViewOffset();
  }
}
