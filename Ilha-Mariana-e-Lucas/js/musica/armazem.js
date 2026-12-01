// Guarda no próprio navegador os arquivos de música escolhidos pelo usuário e o mapa rítmico
// já analisado (IndexedDB). Nada sai do aparelho.
const BANCO = 'ilha-natal-musicas', LOJA = 'arquivos';

function abrir() {
  return new Promise((ok, erro) => {
    if (!('indexedDB' in window)) return erro(new Error('sem IndexedDB'));
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(LOJA, { keyPath: 'id' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
}
async function transacao(modo, f) {
  const db = await abrir();
  return new Promise((ok, erro) => {
    const tx = db.transaction(LOJA, modo);
    const res = f(tx.objectStore(LOJA));
    tx.oncomplete = () => { db.close(); ok(res && 'result' in res ? res.result : undefined); };
    tx.onerror = tx.onabort = () => { db.close(); erro(tx.error); };
  });
}
export const armazem = {
  salvar: (registro) => transacao('readwrite', (s) => s.put(registro)),
  ler: (id) => transacao('readonly', (s) => s.get(id)),
  todos: () => transacao('readonly', (s) => s.getAll()),
  apagar: (id) => transacao('readwrite', (s) => s.delete(id)),
  limpar: () => transacao('readwrite', (s) => s.clear()),
};
