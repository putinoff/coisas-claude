# Jogar juntos (multiplayer online)

Cada jogador abre o jogo no próprio aparelho (computador, notebook, celular ou tablet) e os dois
ficam na mesma ilha: um controla o Lucas e o outro a Mariana.

O jogo continua sendo um site estático (GitHub Pages). O GitHub Pages só entrega arquivos e não
consegue repassar mensagens entre dois navegadores. Por isso a comunicação em tempo real passa
por um serviço externo: o **Supabase Realtime** (Broadcast + Presence). O plano gratuito atende
a um casal jogando. Sem essa configuração, o jogo funciona normalmente no modo solo e o menu avisa
que o online não está configurado.

## 1. Configurar o Supabase (uma vez, cerca de 5 minutos)

1. Crie uma conta em <https://supabase.com> e um projeto novo, no plano **Free**. Escolha a região
   mais próxima de vocês (por exemplo, *South America (São Paulo)*).
2. No painel do projeto, abra **Project Settings → API** (em versões mais novas: **Settings → API Keys**)
   e copie dois valores:
   - **Project URL**, por exemplo `https://abcdefghijkl.supabase.co`;
   - a chave **pública**: *Publishable key* (`sb_publishable_…`) ou a antiga *anon public*.
3. Cole os dois valores em `js/rede/config.js`:

   ```js
   export const REDE = {
     url: 'https://abcdefghijkl.supabase.co',
     chave: 'sb_publishable_xxxxxxxxxxxxxxxx',
     canalPrivado: false,
   };
   ```

4. Publique (commit + push). Pronto: no menu inicial aparece **Criar sala**.

> **Nunca** use a *secret key* / *service_role*. Ela dá acesso total ao projeto. O jogo recusa
> chaves que tenham cara de secretas, mas a responsabilidade de não publicá-las é sua.
> A chave pública foi feita para ficar no navegador: o que protege o projeto são as regras
> (RLS) e as configurações do Realtime.

Não é preciso criar tabelas nem escrever código no servidor. O Realtime já vem ligado em projetos
novos. Os limites do plano gratuito (conexões simultâneas, mensagens por segundo e por mês) e a
pausa de projetos gratuitos parados por muito tempo mudam com o tempo. Confira os valores atuais em
<https://supabase.com/docs/guides/realtime/limits> e <https://supabase.com/pricing>. Se o projeto
for pausado por inatividade, reative-o pelo painel.

### Opcional: canais privados (mais proteção)

Com `canalPrivado: false`, quem souber o **código da sala** e a chave pública consegue se conectar
ao canal (e a sala recusa um terceiro jogador). Para exigir login e regras no servidor:

1. **Authentication → Sign In / Providers**: ligue **Allow anonymous sign-ins**. Cada aparelho
   recebe um usuário anônimo, sem e-mail nem senha.
2. **Realtime → Settings**: desligue **Allow public access**, para aceitar só canais privados.
3. **SQL Editor**: rode as políticas abaixo. Elas permitem que usuários autenticados (inclusive os
   anônimos) usem Broadcast e Presence apenas nos canais do jogo.

   ```sql
   create policy "ilha: receber" on realtime.messages
     for select to authenticated
     using ( realtime.topic() like 'ilha-natal:%'
             and realtime.messages.extension in ('broadcast', 'presence') );

   create policy "ilha: enviar" on realtime.messages
     for insert to authenticated
     with check ( realtime.topic() like 'ilha-natal:%'
                  and realtime.messages.extension in ('broadcast', 'presence') );
   ```

4. Em `js/rede/config.js`, use `canalPrivado: true`.

> Este modo foi implementado conforme o código do cliente oficial (`@supabase/realtime-js` e
> `@supabase/auth-js`), mas **não foi testado contra um projeto Supabase real**: este ambiente de
> desenvolvimento não tinha acesso ao supabase.com. Confira as políticas na documentação atual
> (<https://supabase.com/docs/guides/realtime/authorization>) antes de usar.

## 2. Jogar

- **Criar sala**: no menu inicial, escolha o personagem e toque em **Criar sala**. Aparece um
  código de 8 caracteres (ex.: `K7QM-2XRP`) e um botão para copiar ou compartilhar o link.
- **Entrar**: abra o link recebido (o código já vem preenchido) ou digite o código e toque em
  **Entrar**. Se os dois escolherem o mesmo personagem, quem entrou depois fica com o outro.
- Dentro do jogo, o **ponto colorido** no alto da tela mostra o estado da sala (verde: juntos;
  amarelo: esperando; vermelho piscando: reconectando). Tocar nele abre o painel **Jogar juntos**,
  com o código, o link, *Ir até o par* e *Sair da sala*. O mesmo painel está no menu de pausa.
- O nome do par aparece sobre a cabeça dele. Quando ele está fora da tela, vira uma seta na borda
  indicando a direção e a distância.

### O que dá para fazer juntos

| Ação | Como |
|---|---|
| Gestos (acenar, dançar, comemorar) | teclas 1–3 ou botões: o outro vê na hora |
| Abraço | tecla 4 perto do par: chega um convite; quem aceita caminha até o outro |
| Trocar de personagem | Tab / ⇄: o outro precisa aceitar (vocês trocam de corpo) |
| Sentar no mesmo banco, coreto, mirante | cada um senta/dança no próprio lugar; lado a lado, ela encosta no ombro dele |
| Sino da capela | qualquer um toca; a hora do dia é a mesma para os dois |
| Dançar junto | aba de músicas → **Dançar com…** (veja abaixo) |
| Corrida, altinha, decoração | menu Minigames ou no próprio lugar: vira convite e, aceito, os dois entram |
| Caça aos presentes | o que um acha conta para os dois; ao entregar ao Noel, os dois ganham os gorros |

## 3. Como funciona (resumo técnico)

```
 aparelho A ──WebSocket──▶ Supabase Realtime (canal "ilha-natal:<código>") ◀──WebSocket── aparelho B
             Broadcast: mensagens do jogo   ·   Presence: quem está na sala
```

- **Cliente próprio, sem bibliotecas** (`js/rede/realtime.js`): fala o protocolo do Realtime
  (Phoenix, serializador JSON 1.0.0) direto sobre WebSocket, com batimento a cada 25 s,
  reconexão automática com espera crescente e reconexão imediata quando a aba volta a ficar visível
  ou a rede volta.
- **Sala** (`js/rede/sala.js`): a presença do canal diz quem está conectado. Os dois mais antigos
  são os membros (um terceiro recebe "sala cheia"), e o mais antigo é o **anfitrião**, que arbitra
  os minigames e a hora do dia. Se o par cai, o personagem dele fica parado com o aviso
  *reconectando…* por até **20 s**. Depois disso, o par volta a ser o acompanhante automático do
  modo solo. Recarregar a página oferece **Voltar para a sala**, com o mesmo personagem.
- **Movimento** (`js/rede/remoto.js`): cada aparelho manda o estado do próprio personagem
  (posição, direção, velocidade, animação): 10×/s em movimento e 1×/s parado. Quem recebe reproduz
  com um pequeno atraso adaptativo (100–400 ms) e **interpola** entre dois estados conhecidos. Saltos
  legítimos (início de minigame, banco, troca) aparecem direto; pequenas correções são absorvidas
  sem pulo.
- **Relógio comum** (`js/rede/relogio.js`): trocas ping/pong medem a diferença entre os relógios
  dos dois aparelhos (como o NTP, usando as amostras de menor ida-e-volta).
- **Danças** (`js/musica/dupla.js`): a coreografia é uma função do tempo da música. Por isso basta
  combinar *quando* a música começou, e não mandar poses. Quem dança anuncia a música, o mapa de
  batidas (uma vez) e o instante de início. O outro aparelho calcula a mesma pose no mesmo instante.
  Na **dança a dois**, os dois tocam a mesma música presa à mesma linha do tempo:
  *preparando* (os dois carregam) → *tocando* com início marcado para daqui a 0,7 s → pausa, troca de
  música e parada valem para os dois (vence a versão mais nova). A cada meio segundo, cada aparelho
  confere o próprio áudio contra a linha do tempo, já descontando a latência de saída (fone
  Bluetooth, etc.), e corrige desvios acima de 70 ms. A música é o **ensaio gerado pelo jogo**
  (idêntico nos dois aparelhos). Se os dois tiverem o próprio arquivo da mesma música (mesma duração),
  cada um toca o seu. As gravações nunca são enviadas pela rede.
- **Minigames**:
  - *Corrida em equipe*: arcos, presentes, pontos e tempo são da dupla. O anfitrião é o juiz e
    confere os pedidos do convidado com a posição dele antes de aceitar. A largada é marcada num
    instante combinado.
  - *Altinha a dois*: a bola é trocada de verdade. O voo é função do tempo combinado, e quem está
    na vez decide o próprio toque e manda o voo seguinte.
  - *Decoração juntos*: cada um com o próprio painel. O aro rosa mostra o gancho do outro. A árvore
    da sala é a do anfitrião (salva no aparelho dele), e a árvore salva do convidado volta quando a
    dupla acaba.
- **Segurança e estabilidade** (`js/rede/protocolo.js`): toda mensagem recebida é validada (tipos,
  faixas numéricas, listas de valores conhecidos, tamanho máximo) e descartada se não passar. Só
  mensagens de quem é membro da sala são aceitas, com limite de taxa por tipo. Pedidos do convidado
  nos minigames são conferidos pelo anfitrião. Códigos de sala usam `crypto.getRandomValues`
  (31⁸ ≈ 850 bilhões de combinações). Nenhum segredo fica no código.

### Limitações conhecidas

- Em canais públicos, o servidor não autentica quem envia: alguém que descubra o código da sala
  poderia se passar pelo outro jogador enquanto um dos lugares estiver livre. Ele também poderia
  mandar mensagens válidas, mas falsas, que só afetam o que aparece nas telas (nada fica salvo no
  servidor). Os canais privados (acima) reduzem isso, mas nenhuma configuração torna o sistema
  inviolável.
- O anfitrião é o juiz dos minigames. Se ele sair no meio, o minigame termina para o outro.
- Cada um guarda o próprio progresso (estrelas, recordes) no próprio navegador. Só a caça aos
  presentes e a árvore são compartilhadas durante a sessão.
- No plano gratuito, as cotas do Supabase limitam o tempo de jogo por mês. Uma dupla andando gasta
  cerca de 10 mensagens/s por aparelho, e parada bem menos. Confira as cotas atuais na página de
  preços.

## 4. Testar sem o Supabase (servidor local)

`ferramentas/servidor-local.mjs` serve o jogo **e** imita a parte do Supabase Realtime usada pelo
jogo. Ele não tem dependências (Node 18+):

```bash
# na pasta Ilha-Mariana-e-Lucas
node ferramentas/servidor-local.mjs --porta 5510
```

Abra `http://localhost:5510/?rede=local` em duas janelas (ou perfis) do navegador. Para testar pelo
celular na mesma rede Wi-Fi, abra `http://<IP-do-computador>:5510/?rede=local`. Para simular uma
rede ruim, use `--latencia 150 --variacao 120`. O `?rede=local` só é aceito quando a página vem de
`localhost` ou de um IP de rede doméstica. O servidor local é só para desenvolvimento: não o exponha
na internet.
