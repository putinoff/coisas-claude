// Configuração do multiplayer online (Supabase Realtime).
// ------------------------------------------------------------------
// O jogo é estático (GitHub Pages): a comunicação em tempo real passa por um projeto Supabase.
// Veja MULTIPLAYER.md para criar o projeto (plano gratuito) e preencher os dois campos abaixo.
//
//  - url:   "Project URL", por exemplo https://abcdefghijkl.supabase.co
//  - chave: a chave PÚBLICA do projeto ("Publishable key" sb_publishable_… ou a antiga "anon public").
//           Ela foi feita para ficar no navegador e pode ser publicada.
//
// NUNCA coloque aqui a "secret key" / "service_role": ela dá acesso total ao projeto.
// ------------------------------------------------------------------
export const REDE = {
  url: '',
  chave: '',
  // true = canais privados (Realtime Authorization): exige "Anonymous sign-ins" ligado no projeto
  // e as políticas SQL de MULTIPLAYER.md. Com false, o acesso à sala depende só do código dela.
  canalPrivado: false,
};

// Servidor local de testes (ferramentas/servidor-local.mjs): abra o jogo por ele e acrescente
// ?rede=local ao endereço. Só vale quando a página foi servida por localhost ou por um IP de rede
// doméstica, para que nenhum link público consiga desviar a conexão para outro servidor.
export function configuracaoRede() {
  const p = new URLSearchParams(location.search);
  if (p.get('rede') === 'local' && /^(localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(location.hostname)) {
    return { url: location.origin, chave: 'local', canalPrivado: false, local: true };
  }
  const url = (REDE.url || '').trim(), chave = (REDE.chave || '').trim();
  if (!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+\/?$/i.test(url) || chave.length < 20) return null;
  if (/service_role|sb_secret_/i.test(chave) || papelDaChave(chave) === 'service_role') {
    console.error('[rede] A chave configurada parece ser secreta (service_role). Use a chave pública (anon/publishable).');
    return null;
  }
  return { url: url.replace(/\/+$/, ''), chave, canalPrivado: !!REDE.canalPrivado, local: false };
}

// papel de uma chave JWT antiga (anon/service_role), sem validar assinatura
function papelDaChave(chave) {
  try { return JSON.parse(atob(chave.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role || null; } catch { return null; }
}
