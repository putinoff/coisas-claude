// Worker: sintetiza o ensaio instrumental fora da thread do jogo.
import { sintetizarEnsaio } from './ensaio.js';
self.onmessage = (e) => {
  const { id, musica } = e.data;
  try {
    const res = sintetizarEnsaio(musica);
    self.postMessage({ id, res }, [res.dados.buffer]);
  } catch (err) { self.postMessage({ id, erro: String(err && err.message || err) }); }
};
