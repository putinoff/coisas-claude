// Worker: roda a análise rítmica fora da thread do jogo (sem travar a ilha).
import { analisar } from './analise.js';
self.onmessage = (e) => {
  const { id, canais, sr, opcoes } = e.data;
  try { self.postMessage({ id, mapa: analisar(canais, sr, opcoes) }); }
  catch (err) { self.postMessage({ id, erro: String(err && err.message || err) }); }
};
