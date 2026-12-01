// Progresso salvo no navegador: estrelas, presentes, recordes, decoração da árvore, segredos.
const CHAVE = 'ilha-natal-progresso-v1';

const INICIAL = {
  estrelas: [],           // ids das estrelas de palha encontradas
  presentes: [],          // ids dos presentes da caça
  cacaAtiva: false,
  cacaConcluida: false,
  recordes: { corrida: 0, altinha: 0 },
  arvore: [],             // enfeites colocados [{slot, tipo, cor}]
  lamparinas: [],         // segredo do bosque
  segredo: false,
  carta: false,
  fotos: 0,
  descobertas: [],        // áreas visitadas
  volumes: null,
  gorroLiberado: false,
};

export class Estado {
  constructor() {
    this.d = structuredClone(INICIAL);
    try {
      const s = JSON.parse(localStorage.getItem(CHAVE) || 'null');
      if (s) this.d = { ...this.d, ...s, recordes: { ...INICIAL.recordes, ...(s.recordes || {}) } };
    } catch { /* começa do zero */ }
  }
  salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(this.d)); } catch { /* sem espaço */ }
  }
  marcar(lista, id) {
    if (!this.d[lista].includes(id)) { this.d[lista].push(id); this.salvar(); return true; }
    return false;
  }
  tem(lista, id) { return this.d[lista].includes(id); }
  recorde(jogo, pontos) {
    if (pontos > (this.d.recordes[jogo] || 0)) { this.d.recordes[jogo] = pontos; this.salvar(); return true; }
    return false;
  }
  zerar() { this.d = structuredClone(INICIAL); this.salvar(); }
}
