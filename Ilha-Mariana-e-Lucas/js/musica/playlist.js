// Playlist da aba de músicas.
// As gravações originais são protegidas por direitos autorais e NÃO acompanham o jogo.
// O jogo toca o arquivo que você fornecer (pasta musicas/ ou "Escolher arquivos").
// Sem arquivo, toca um ENSAIO: instrumental original gerado pelo próprio jogo, que não é a música.
//
// duracaoRef: duração da gravação original segundo catálogos públicos (consultados em 12/2026);
//             só é mostrada como referência — com arquivo, vale a duração real do arquivo.
// bpmRef:     andamento publicado da gravação original (null quando não encontrei fonte confiável).
// ensaio:     andamento e estilo do instrumental gerado. Quando não há bpmRef, o andamento do
//             ensaio é uma aproximação do clima da música, não um dado da gravação.

export const PLAYLIST = [
  {
    id: 'church', titulo: 'Church', artista: 'Chase Atlantic', arquivo: 'church',
    duracaoRef: 220, fonteDuracao: 'Deezer, Last.fm, Amazon Music (3:40)',
    bpmRef: null, ensaio: { bpm: 70, estilo: 'church' },
    palavras: [['church']],
  },
  {
    id: 'angel', titulo: 'Angel', artista: 'Massive Attack', arquivo: 'angel',
    duracaoRef: 379, fonteDuracao: 'Wikipedia — versão do álbum Mezzanine (6:19; outras listagens 6:18–6:20)',
    bpmRef: 107, ensaio: { bpm: 107, estilo: 'angel' },
    palavras: [['angel', 'massive'], ['angel', 'mezzanine'], ['angel']],
  },
  {
    id: 'often', titulo: 'Often', artista: 'The Weeknd', arquivo: 'often',
    duracaoRef: 250, fonteDuracao: 'Wikipedia (4:10; algumas listagens 4:09)',
    bpmRef: 134, ensaio: { bpm: 67, estilo: 'often' },
    palavras: [['often']],
  },
  {
    id: 'heartburn', titulo: 'Heartburn', artista: 'Wafia', arquivo: 'heartburn',
    duracaoRef: 206, fonteDuracao: 'Apple Music, Deezer (3:26; algumas listagens 3:28)',
    bpmRef: null, ensaio: { bpm: 84, estilo: 'heartburn' },
    palavras: [['heartburn']],
  },
  {
    id: 'les', titulo: 'Les', artista: 'Childish Gambino', arquivo: 'les',
    duracaoRef: 319, fonteDuracao: 'Discogs — "L.E.S.", álbum Camp (5:19; outras edições 5:17–5:21)',
    bpmRef: 103, ensaio: { bpm: 103, estilo: 'les' },
    palavras: [['les'], ['l', 'e', 's'], ['gambino']],
  },
  {
    id: 'duro', titulo: 'Duro Igual Concreto', artista: '1Kilo', arquivo: 'duro-igual-concreto',
    duracaoRef: 305, fonteDuracao: 'Spotify, Deezer (5:05)',
    bpmRef: null, ensaio: { bpm: 80, estilo: 'duro' },
    palavras: [['duro', 'concreto'], ['concreto']],
  },
  {
    id: 'woo', titulo: 'Woo', artista: 'Rihanna', arquivo: 'woo',
    duracaoRef: 235, fonteDuracao: 'Deezer, CD original do álbum Anti (3:55; vinil 3:56)',
    bpmRef: null, ensaio: { bpm: 80, estilo: 'woo' },
    palavras: [['woo']],
  },
  {
    id: 'mercy', titulo: 'Mercy', artista: 'Shawn Mendes', arquivo: 'mercy',
    duracaoRef: 208, fonteDuracao: 'Wikipedia, Last.fm, Deezer (3:28)',
    bpmRef: 148, ensaio: { bpm: 148, estilo: 'mercy' },
    palavras: [['mercy', 'shawn'], ['mercy', 'mendes'], ['mercy']],
  },
  {
    id: 'side', titulo: 'Side to Side', artista: 'Ariana Grande', arquivo: 'side-to-side',
    duracaoRef: 226, fonteDuracao: 'Wikipedia, AcousticBrainz (3:46)',
    bpmRef: 159, ensaio: { bpm: 79.5, estilo: 'side' },
    palavras: [['side', 'to', 'side'], ['sidetoside']],
  },
  {
    id: 'heathens', titulo: 'Heathens', artista: 'Twenty One Pilots', arquivo: 'heathens',
    duracaoRef: 195, fonteDuracao: 'Wikipedia, AllMusic (3:15)',
    bpmRef: 90, ensaio: { bpm: 90, estilo: 'heathens' },
    palavras: [['heathens']],
  },
];

export const EXTENSOES = ['mp3', 'm4a', 'ogg', 'wav', 'flac', 'aac', 'opus', 'webm'];

export function formatarTempo(s) {
  if (!Number.isFinite(s) || s < 0) return '–:––';
  s = Math.round(s);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// associa um nome de arquivo a uma música da playlist (sem acentos, por palavras inteiras)
export function identificarArquivo(nome) {
  const limpo = nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\.[a-z0-9]+$/, '');
  const tokens = limpo.split(/[^a-z0-9]+/).filter(Boolean);
  const junto = tokens.join('');
  let melhor = null, pontos = 0;
  for (const m of PLAYLIST) {
    for (const grupo of m.palavras) {
      const ok = grupo.length === 1 && grupo[0].length > 4 ? junto.includes(grupo[0]) || tokens.includes(grupo[0]) : grupo.every((w) => tokens.includes(w));
      const contig = grupo.length > 1 && junto.includes(grupo.join(''));
      if ((ok || contig) && grupo.length + grupo.join('').length > pontos) { melhor = m; pontos = grupo.length + grupo.join('').length; }
    }
  }
  return melhor;
}
