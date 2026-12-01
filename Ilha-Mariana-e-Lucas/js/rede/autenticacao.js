// Login anônimo do Supabase Auth — usado só quando REDE.canalPrivado = true.
// Cada aparelho recebe um usuário anônimo (sem e-mail nem senha) e um token de acesso curto (≈1 h),
// que o Realtime confere contra as políticas RLS de realtime.messages (veja MULTIPLAYER.md).
// O token fica no localStorage deste navegador e é renovado com o refresh_token.

const CHAVE = 'ilha-natal-rede-sessao-v1';

export class Autenticacao {
  constructor(url, chave) { this.url = url; this.chave = chave; this.sessao = this.ler(); }

  ler() { try { return JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch { return null; } }
  guardar(s) { this.sessao = s; try { localStorage.setItem(CHAVE, JSON.stringify(s)); } catch { /* sem espaço */ } }

  async pedir(caminho, corpo) {
    const r = await fetch(this.url + '/auth/v1' + caminho, {
      method: 'POST',
      headers: { apikey: this.chave, 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error(j.msg || j.error_description || j.message || `HTTP ${r.status}`);
    const s = { access_token: j.access_token, refresh_token: j.refresh_token, expira: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
    this.guardar(s);
    return s;
  }

  // token válido por pelo menos mais 2 minutos
  async token() {
    const s = this.sessao;
    if (s && s.access_token && s.expira - Date.now() > 120000) return s.access_token;
    if (s && s.refresh_token) {
      try { return (await this.pedir('/token?grant_type=refresh_token', { refresh_token: s.refresh_token })).access_token; } catch { /* refaz o login */ }
    }
    return (await this.pedir('/signup', { data: {} })).access_token;
  }

  get expiraEm() { return this.sessao?.expira || 0; }
}
