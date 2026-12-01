// Interface: menu inicial, HUD, dicas de interação, avisos, diálogos e painéis.
const $ = (id) => document.getElementById(id);

export class Interface {
  constructor() {
    this.el = {
      menu: $('menu'), barra: $('barra'), carregandoTexto: $('carregandoTexto'), carregando: $('carregando'), escolha: $('escolha'),
      hud: $('hud'), areaNome: $('areaNome'), areaHora: $('areaHora'), qtdEstrelas: $('qtdEstrelas'), qtdPresentes: $('qtdPresentes'),
      contPresentes: $('contPresentes'), dica: $('dica'), dicaTexto: $('dicaTexto'), avisos: $('avisos'), tituloArea: $('titulo-area'),
      dialogo: $('dialogo'), dialogoTitulo: $('dialogoTitulo'), dialogoTexto: $('dialogoTexto'), dialogoBotoes: $('dialogoBotoes'),
      painel: $('painel'), painelTitulo: $('painelTitulo'), painelCorpo: $('painelCorpo'), painelFechar: $('painelFechar'),
      jogoHud: $('jogoHud'), jogoNome: $('jogoNome'), jogoPontos: $('jogoPontos'), jogoTempo: $('jogoTempo'), jogoDica: $('jogoDica'),
      atalhos: $('atalhos'), foto: $('foto'), flash: $('flash'), carta: $('carta'), cartaTexto: $('cartaTexto'), cartaData: $('cartaData'),
    };
    this.quem = 'lucas';
    this.aoFecharPainel = null;
    this.painelAberto = false;
    this.dialogoAberto = false;
    this.el.painelFechar.addEventListener('click', () => this.fecharPainel());
    this.el.painel.addEventListener('click', (e) => { if (e.target === this.el.painel) this.fecharPainel(); });
    this.el.escolha.querySelectorAll('.opcao').forEach((b) => b.addEventListener('click', () => {
      this.el.escolha.querySelectorAll('.opcao').forEach((o) => { o.classList.toggle('ativa', o === b); o.setAttribute('aria-checked', o === b); });
      this.quem = b.dataset.quem;
      this.som && this.som('clique');
    }));
    this.el.dica.addEventListener('click', () => this.aoClicarDica && this.aoClicarDica());
  }

  // as dicas de teclas somem 35 s depois de o jogo começar (não do carregamento)
  agendarAtalhos() {
    clearTimeout(this._tAtalhos);
    this.el.atalhos.classList.remove('some');
    this._tAtalhos = setTimeout(() => this.el.atalhos.classList.add('some'), 35000);
  }

  carregamento(p, texto) {
    this.el.barra.style.width = `${Math.round(p * 100)}%`;
    if (texto) this.el.carregandoTexto.textContent = texto + '…';
  }

  mostrarEscolha(aoComecar) {
    this.el.carregando.classList.add('oculto');
    this.el.escolha.classList.remove('oculto');
    $('comecar').addEventListener('click', () => aoComecar(this.quem), { once: true });
    $('comecar').focus();
  }

  esconderMenu() {
    // tira o foco do botão do menu, senão Enter/Espaço continuariam indo para ele
    if (document.activeElement && this.el.menu.contains(document.activeElement)) document.activeElement.blur();
    this.el.menu.classList.add('saindo');
    setTimeout(() => this.el.menu.classList.add('oculto'), 900);
    this.el.hud.classList.remove('oculto');
  }

  area(nome, sub, anunciar = true) {
    this.el.areaNome.textContent = nome;
    if (!anunciar) return;
    const t = this.el.tituloArea;
    t.querySelector('p').textContent = nome;
    t.querySelector('span').textContent = sub;
    t.classList.add('mostra');
    clearTimeout(this._tArea);
    this._tArea = setTimeout(() => t.classList.remove('mostra'), 2800);
  }

  hora(texto) { if (this._hora !== texto) { this._hora = texto; this.el.areaHora.textContent = texto; } }

  estrelas(n, total) {
    this.el.qtdEstrelas.textContent = `${n}/${total}`;
    const c = this.el.qtdEstrelas.parentElement;
    c.classList.remove('pulsa'); void c.offsetWidth; c.classList.add('pulsa');
  }

  presentes(n, total, visivel) {
    this.el.contPresentes.classList.toggle('oculto', !visivel);
    document.body.classList.toggle('com-presentes', !!visivel);
    this.el.qtdPresentes.textContent = `${n}/${total}`;
    const c = this.el.contPresentes;
    c.classList.remove('pulsa'); void c.offsetWidth; c.classList.add('pulsa');
  }

  dica(texto, x, y) {
    const d = this.el.dica;
    if (!texto) { d.classList.add('oculto'); return; }
    d.classList.remove('oculto');
    if (this._dicaTxt !== texto) { this._dicaTxt = texto; this.el.dicaTexto.textContent = texto; }
    d.style.left = `${x}px`;
    d.style.top = `${y}px`;
  }

  aviso(html, ms = 3200) {
    const a = document.createElement('div');
    a.className = 'aviso';
    a.innerHTML = html;
    this.el.avisos.appendChild(a);
    while (this.el.avisos.children.length > 3) this.el.avisos.firstChild.remove();
    setTimeout(() => { a.classList.add('sai'); setTimeout(() => a.remove(), 400); }, ms);
  }

  dialogo(titulo, texto, botoes = [{ rotulo: 'Continuar', principal: true }]) {
    return new Promise((resolver) => {
      if (this.dialogoAberto) this.fecharDialogo();
      this.dialogoAberto = true;
      this._abertoEm = performance.now();
      this.el.dialogo.classList.remove('oculto');
      this.el.dialogoTitulo.textContent = titulo;
      this.el.dialogoTexto.textContent = texto;
      const cont = this.el.dialogoBotoes;
      cont.innerHTML = '';
      botoes.forEach((b, i) => {
        const bt = document.createElement('button');
        bt.className = `botao ${b.principal ? 'principal' : 'leve'}`;
        bt.innerHTML = b.rotulo + (b.principal ? ' <kbd>E</kbd>' : '');
        bt.addEventListener('click', () => { this._resolverDialogo = null; this.fecharDialogo(); this.som && this.som('clique'); resolver(b.valor ?? i); });
        cont.appendChild(bt);
        if (b.principal) this._botaoPrincipal = bt;
      });
      this._resolverDialogo = resolver;
    });
  }

  confirmarDialogo() { if (this.dialogoAberto && this._botaoPrincipal && performance.now() - this._abertoEm > 350) this._botaoPrincipal.click(); }

  fecharDialogo(valor = null) {
    if (this.el.dialogo.contains(document.activeElement)) document.activeElement.blur();
    this.dialogoAberto = false;
    this.el.dialogo.classList.add('oculto');
    const r = this._resolverDialogo;
    this._resolverDialogo = null;
    r && r(valor);
  }

  painel(titulo, conteudo, { lateral = false, aoFechar = null } = {}) {
    if (this.painelAberto) {
      // fecha o anterior direito (dispara o aoFechar dele) — exceto quando é a pausa por cima do decorar
      const antigo = this.aoFecharPainel;
      this.aoFecharPainel = null;
      if (!lateral && this.el.painel.classList.contains('lateral')) this._pendente = antigo;
      else antigo && antigo();
    }
    this.el.painelTitulo.textContent = titulo;
    const c = this.el.painelCorpo;
    c.innerHTML = '';
    if (typeof conteudo === 'string') c.innerHTML = conteudo; else c.appendChild(conteudo);
    this.el.painel.classList.toggle('lateral', lateral);
    this.el.painel.classList.remove('oculto');
    this.painelAberto = true;
    this.aoFecharPainel = aoFechar;
    this.som && this.som('abrir');
    return c;
  }

  fecharPainel() {
    if (!this.painelAberto) return;
    if (document.activeElement && document.activeElement !== document.body && !this.el.hud.contains(document.activeElement)) document.activeElement.blur();
    this.painelAberto = false;
    this.el.painel.classList.add('oculto');
    this.el.carta.classList.add('oculto');
    const f = this.aoFecharPainel;
    this.aoFecharPainel = null;
    f && f();
    // se havia um painel lateral (decorar) por baixo da pausa, encerra o minijogo também
    const p = this._pendente;
    this._pendente = null;
    p && p();
  }

  jogoHud(nome, pontos, tempo, dica, semTempo = false, rotulo = 'pontos') {
    this.el.jogoHud.classList.remove('oculto');
    document.body.classList.add('em-minijogo');
    this.el.jogoPontos.dataset.rotulo = rotulo;
    this.el.jogoNome.textContent = nome;
    this.el.jogoPontos.textContent = pontos;
    this.el.jogoTempo.textContent = tempo;
    this.el.jogoDica.textContent = dica || '';
    this.el.jogoTempo.parentElement.classList.toggle('sem-tempo', semTempo);
  }
  esconderJogoHud() { this.el.jogoHud.classList.add('oculto'); document.body.classList.remove('em-minijogo'); }

  modoFoto(sim) {
    this.el.foto.classList.toggle('oculto', !sim);
    this.el.hud.classList.toggle('oculto', sim);
    this.dica(null);
  }
  flash() {
    const f = this.el.flash;
    f.classList.add('ativo');
    requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('ativo')));
  }

  carta(paragrafos, data, aoFechar) {
    this.el.cartaData.textContent = data;
    this.el.cartaTexto.innerHTML = paragrafos.map((p) => `<p>${p}</p>`).join('');
    if (this.painelAberto) this.fecharPainel();
    this.el.carta.classList.remove('oculto');
    this.painelAberto = true;
    this.aoFecharPainel = () => { this.el.carta.classList.add('oculto'); aoFechar && aoFechar(); };
    $('cartaFechar').onclick = () => this.fecharPainel();
  }

  get ocupada() { return this.painelAberto || this.dialogoAberto; }
}

// pequenos construtores de HTML para os painéis
export function h(tag, attrs = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const f of filhos.flat()) if (f != null) e.append(f.nodeType ? f : document.createTextNode(f));
  return e;
}
