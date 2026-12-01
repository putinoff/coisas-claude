// Teclado, mouse e toque (joystick virtual no celular).
export class Entrada {
  constructor(canvas) {
    this.teclas = new Set();
    this.apertadas = new Set(); // só no quadro em que foram pressionadas
    this.mouse = { dx: 0, dy: 0, roda: 0, arrastando: false, clique: null };
    this.joy = { x: 0, y: 0, ativo: false };
    this.toqueOlhar = { dx: 0, dy: 0 };
    this.bloqueado = false; // quando um painel está aberto
    this.movel = matchMedia('(pointer: coarse)').matches;
    this.capturar = () => false; // o jogo diz quando as teclas são dele (fora do menu e dos painéis)

    addEventListener('keydown', (e) => {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      const k = e.code;
      // Enter/Espaço num botão focado já acionam o botão: não repassa ao jogo (evita ação dupla)
      if (e.target && e.target.tagName === 'BUTTON' && e.target.offsetParent !== null && ['Enter', 'NumpadEnter', 'Space'].includes(k)) return;
      // só toma Tab/Espaço/setas do navegador durante o jogo; no menu e nos painéis o teclado navega normalmente
      if (this.capturar() && ['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
      if (!this.teclas.has(k)) this.apertadas.add(k);
      this.teclas.add(k);
    });
    addEventListener('keyup', (e) => this.teclas.delete(e.code));
    addEventListener('blur', () => this.teclas.clear());

    let ultimo = null;
    const soltar = () => { this.mouse.arrastando = false; ultimo = null; };
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointercancel', soltar);
    canvas.addEventListener('lostpointercapture', soltar);
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return; // só o botão principal gira a câmera
      this.mouse.arrastando = true;
      ultimo = [e.clientX, e.clientY];
      this.mouse.inicio = [e.clientX, e.clientY];
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      if (!this.mouse.arrastando || !ultimo) return;
      this.mouse.dx += e.clientX - ultimo[0];
      this.mouse.dy += e.clientY - ultimo[1];
      ultimo = [e.clientX, e.clientY];
    });
    canvas.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      this.mouse.arrastando = false;
      const ini = this.mouse.inicio;
      if (ini && Math.hypot(e.clientX - ini[0], e.clientY - ini[1]) < 5) this.mouse.clique = [e.clientX, e.clientY];
      ultimo = null;
    });
    // zoom proporcional à intensidade (trackpad manda muitos deltas pequenos; roda manda ~100 por dente)
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
      this.mouse.roda += Math.max(-2, Math.min(2, px / 100));
    }, { passive: false });

    // toque: metade direita da tela gira a câmera; toque curto = clique
    const toques = new Map();
    canvas.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) toques.set(t.identifier, { x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, t0: performance.now() });
    }, { passive: true });
    canvas.addEventListener('touchmove', (e) => {
      if (toques.size === 2 && e.targetTouches.length === 2) {
        const [a, b] = [...e.targetTouches];
        const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (this.pinca) this.mouse.roda += (this.pinca - d) * 0.02;
        this.pinca = d;
        return;
      }
      for (const t of e.changedTouches) {
        const p = toques.get(t.identifier);
        if (!p) continue;
        this.toqueOlhar.dx += t.clientX - p.x;
        this.toqueOlhar.dy += t.clientY - p.y;
        p.x = t.clientX; p.y = t.clientY;
      }
    }, { passive: true });
    const fimToque = (e) => {
      this.pinca = null;
      for (const t of e.changedTouches) {
        const p = toques.get(t.identifier);
        if (p && performance.now() - p.t0 < 250 && Math.hypot(t.clientX - p.x0, t.clientY - p.y0) < 10) this.mouse.clique = [t.clientX, t.clientY];
        toques.delete(t.identifier);
      }
    };
    canvas.addEventListener('touchend', fimToque, { passive: true });
    canvas.addEventListener('touchcancel', (e) => { this.pinca = null; for (const t of e.changedTouches) toques.delete(t.identifier); }, { passive: true });
  }

  // joystick virtual
  ligarJoystick(el, botao) {
    let id = null, cx = 0, cy = 0;
    const raio = 46;
    const mover = (x, y) => {
      let dx = x - cx, dy = y - cy;
      const d = Math.hypot(dx, dy);
      if (d > raio) { dx *= raio / d; dy *= raio / d; }
      botao.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joy.x = dx / raio;
      this.joy.y = dy / raio;
    };
    el.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      id = t.identifier;
      const r = el.getBoundingClientRect();
      cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      this.joy.ativo = true;
      mover(t.clientX, t.clientY);
    }, { passive: false });
    el.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) if (t.identifier === id) mover(t.clientX, t.clientY);
    }, { passive: false });
    const fim = (e) => {
      for (const t of e.changedTouches) if (t.identifier === id) {
        id = null; this.joy.ativo = false; this.joy.x = this.joy.y = 0;
        botao.style.transform = '';
      }
    };
    el.addEventListener('touchend', fim);
    el.addEventListener('touchcancel', fim);
  }

  tecla(...codigos) { return !this.bloqueado && codigos.some((c) => this.teclas.has(c)); }
  apertou(...codigos) { return codigos.some((c) => this.apertadas.has(c)); }
  simular(codigo) { this.apertadas.add(codigo); }

  // vetor de movimento (x: direita, y: frente)
  movimento() {
    if (this.bloqueado) return { x: 0, y: 0, correr: false };
    let x = 0, y = 0;
    if (this.tecla('KeyW', 'ArrowUp')) y += 1;
    if (this.tecla('KeyS', 'ArrowDown')) y -= 1;
    if (this.tecla('KeyD', 'ArrowRight')) x += 1;
    if (this.tecla('KeyA', 'ArrowLeft')) x -= 1;
    if (this.joy.ativo) { x = this.joy.x; y = -this.joy.y; }
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    const correr = this.tecla('ShiftLeft', 'ShiftRight') || (this.joy.ativo && m > 0.92);
    return { x, y, correr };
  }

  fimDoQuadro() {
    this.apertadas.clear();
    this.mouse.dx = this.mouse.dy = this.mouse.roda = 0;
    this.toqueOlhar.dx = this.toqueOlhar.dy = 0;
    this.mouse.clique = null;
  }
}
