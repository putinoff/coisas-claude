// Relógio comum entre os dois aparelhos.
// Cada lado mede a diferença entre o seu relógio e o do parceiro com trocas ping/pong (como o NTP):
//   diferença = t1 − (t0 + t2)/2
// usando só as amostras de menor ida-e-volta, que são as menos afetadas por atrasos irregulares.
// Horários enviados pela rede vão no relógio de quem envia; quem recebe converte com paraLocal().
// Assim não existe "dono" do relógio que possa mudar no meio de uma dança.

export const agoraLocal = () => performance.timeOrigin + performance.now();

export class Relogio {
  constructor() { this.reiniciar(); }

  reiniciar() {
    this.amostras = [];
    this.diferenca = 0;   // relógio do parceiro − relógio local (ms)
    this.rtt = null;      // ida e volta típica (ms)
    this.confiavel = false;
  }

  paraLocal(tParceiro) { return tParceiro - this.diferenca; }
  paraParceiro(tLocal) { return tLocal + this.diferenca; }

  // t0: envio do ping (local), t1: relógio do parceiro ao responder, t2: chegada do pong (local)
  amostra(t0, t1, t2) {
    const rtt = t2 - t0;
    if (!(rtt >= 0 && rtt < 5000) || !Number.isFinite(t1)) return;
    this.amostras.push({ rtt, dif: t1 - (t0 + t2) / 2 });
    if (this.amostras.length > 16) this.amostras.shift(); // o relógio do aparelho pode derivar
    const boas = [...this.amostras].sort((a, b) => a.rtt - b.rtt).slice(0, Math.max(1, Math.ceil(this.amostras.length / 3)));
    const difs = boas.map((a) => a.dif).sort((a, b) => a - b);
    const nova = difs[Math.floor(difs.length / 2)];
    // mudanças pequenas entram suavemente (sem saltos na dança); grandes, de uma vez
    if (!this.confiavel || Math.abs(nova - this.diferenca) > 250) this.diferenca = nova;
    else this.diferenca += (nova - this.diferenca) * 0.3;
    const rtts = this.amostras.map((a) => a.rtt).sort((a, b) => a - b);
    this.rtt = rtts[Math.floor(rtts.length / 2)];
    if (this.amostras.length >= 3) this.confiavel = true;
  }
}
