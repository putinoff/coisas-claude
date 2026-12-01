// Aparência dos personagens.
// ------------------------------------------------------------------
// Ajuste aqui para deixar Lucas e Mariana parecidos com as fotos.
// (Também dá para ajustar dentro do jogo, no Ateliê da Vila — fica salvo no navegador.)
// ------------------------------------------------------------------

export const OPCOES = {
  pele: ['#f6d7c3', '#eec3a4', '#e3b08c', '#d29a72', '#bf835c', '#a26a45', '#86532f', '#6a3f24', '#4e2d1a'],
  cabeloCor: ['#3a1816', '#5a2220', '#121010', '#2a1b14', '#3d2617', '#5a3a22', '#7a5233', '#a8783f', '#d2a764', '#8b3a22', '#6b6460'],
  olhos: ['#2a1a10', '#4a2e1a', '#5e4428', '#4f6a3a', '#3e6a8a', '#6d7d8a'],
  cabeloEstilo: [
    ['curto', 'Curto'],
    ['curto-texturizado', 'Curto com topete'],
    ['raspado', 'Raspado'],
    ['cacheado', 'Cacheado curto'],
    ['black', 'Black power'],
    ['chanel', 'Chanel'],
    ['longo-liso', 'Longo liso'],
    ['longo-ondulado', 'Longo ondulado'],
    ['cachos-longos', 'Cachos longos volumosos'],
    ['cacheado-degrade', 'Cacheado com degradê'],
    ['rabo-de-cavalo', 'Rabo de cavalo'],
    ['coque', 'Coque'],
  ],
  rosto: [['oval', 'Oval'], ['redondo', 'Redondo'], ['quadrado', 'Marcado'], ['coracao', 'Coração']],
  barba: [['nenhuma', 'Sem barba'], ['rala', 'Por fazer'], ['cheia', 'Cheia'], ['cavanhaque', 'Cavanhaque']],
  corpo: [['magro', 'Esguio'], ['medio', 'Médio'], ['forte', 'Largo']],
  roupaCor: ['#c85a3c', '#2f5a8f', '#2f6b52', '#e0a43a', '#f3ead8', '#e27d8e', '#3c3a44', '#b8312b'],
};

// nomes das cores (leitores de tela e dica ao passar o mouse)
const NOMES = {
  pele: ['Pele muito clara', 'Pele clara', 'Pele clara dourada', 'Pele média', 'Pele morena clara', 'Pele morena', 'Pele morena escura', 'Pele escura', 'Pele muito escura'],
  cabeloCor: ['Castanho-vinho', 'Ruivo-vinho', 'Preto', 'Castanho-escuro', 'Castanho', 'Castanho-médio', 'Castanho-claro', 'Loiro-escuro', 'Loiro', 'Acobreado', 'Grisalho'],
  olhos: ['Castanho-escuro', 'Castanho', 'Mel', 'Verde', 'Azul', 'Cinza'],
  roupaCor: ['Terracota', 'Anil', 'Verde', 'Ocre', 'Creme', 'Rosa', 'Grafite', 'Vermelho'],
};
export function nomeCor(chave, hex) {
  const i = (OPCOES[chave] || []).indexOf(hex);
  return (NOMES[chave] && NOMES[chave][i]) || hex;
}

export const PADRAO = {
  // Baseado nas fotos: cachos escuros no topo com degradê nas laterais, sobrancelhas
  // grossas e retas, rosto de queixo marcado, brinco de ponto e corrente prateada.
  lucas: {
    nome: 'Lucas',
    altura: 1.76,
    corpo: 'medio',
    pele: '#d09a74',
    rosto: 'quadrado',
    olhos: '#3a2414',
    sobrancelha: 'grossa',
    labios: '#b0705f',
    cabeloEstilo: 'cacheado-degrade',
    cabeloCor: '#161010',
    barba: 'nenhuma',
    oculos: false,
    fisico: 'atletico', // ombros largos, peitoral e abdômen definidos, braços fortes (das fotos)
    roupa: 'regata', // regata vinho + bermuda de moletom cinza (como nas fotos)
    roupaCor: '#5a1f2e',
    roupaCor2: '#55555c',
    calcado: '#f3efe6',
    acessorio: 'corrente', // corrente prateada com crucifixo + brinco
    bone: false,
    gorro: false,
  },
  // Baseado nas fotos: cabelo longo, volumoso e cacheado em castanho-vinho, lábios cheios,
  // cílios longos, colar fino com coração vermelho.
  mariana: {
    nome: 'Mariana',
    altura: 1.63,
    corpo: 'magro',
    pele: '#c48a63',
    rosto: 'redondo',
    olhos: '#2e1a10',
    sobrancelha: 'fina',
    labios: '#b56f6c',
    cabeloEstilo: 'cachos-longos',
    cabeloCor: '#3a1816',
    barba: 'nenhuma',
    oculos: false,
    roupa: 'vestido', // vestido tomara-que-caia de chita verde
    roupaCor: '#23463a',
    roupaCor2: '#23463a',
    calcado: '#b98a5e',
    acessorio: 'coracao', // colar com pingente de coração vermelho + flor no cabelo
    bone: false,
    gorro: false,
  },
};

const CHAVE = 'ilha-natal-aparencia-v3';

export function carregarAparencia() {
  const base = structuredClone(PADRAO);
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE) || 'null');
    if (salvo) for (const k of ['lucas', 'mariana']) Object.assign(base[k], salvo[k] || {});
  } catch { /* ignora */ }
  return base;
}

export function salvarAparencia(ap) {
  try { localStorage.setItem(CHAVE, JSON.stringify(ap)); } catch { /* ignora */ }
}
