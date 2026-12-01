// Worker: sintetiza o ensaio instrumental fora da thread do jogo.
import { sintetizarEnsaio } from './ensaio.js';
self.onmessage = (e) => {
  const { id, musica } = e.data;
  try {
    let ultimo = 0;
    const res = sintetizarEnsaio(musica, (f) => { if (f - ultimo >= 0.05) { ultimo = f; self.postMessage({ id, progresso: f }); } });
    self.postMessage({ id, res }, [res.dados.buffer]);
  } catch (err) { self.postMessage({ id, erro: String(err && err.message || err) }); }
};
