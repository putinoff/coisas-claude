# Ilha de Natal — Lucas & Mariana

Uma pequena ilha 3D explorável: um Natal tropical, brasileiro, pé na areia.
Feita em Three.js puro, sem nenhum arquivo baixado da internet — personagens, casas,
árvores, texturas, música e efeitos sonoros são todos gerados por código.

## Como abrir

O jogo precisa ser servido por um servidor local (os navegadores bloqueiam módulos JavaScript abertos direto do disco).

```bash
# na pasta do repositório
py -m http.server 5510 --directory Ilha-Mariana-e-Lucas     # Windows
python3 -m http.server 5510 --directory Ilha-Mariana-e-Lucas  # macOS/Linux
```

Depois abra <http://localhost:5510>. Também funciona no GitHub Pages ou em qualquer hospedagem estática.

## Controles

| Teclado / mouse | Ação |
|---|---|
| WASD ou setas | andar (Shift corre) |
| Espaço | pular |
| Arrastar o mouse · roda | girar a câmera · zoom |
| E ou Enter | interagir (aparece uma dica quando dá) |
| Tab | trocar entre Lucas e Mariana (online: pede ao par) |
| 1 · 2 · 3 · 4 | acenar · dançar · comemorar · abraçar |
| M | aba de músicas e danças |
| F | modo foto (P troca a pose, Espaço fotografa) |
| Esc | pausa / sair |

No celular: joystick à esquerda, botões de ação à direita e arrastar a tela para girar a câmera.

## A ilha

- **Praça da Árvore das Fitas**: chão de pedra portuguesa em ondas e a árvore-símbolo da ilha, uma espiral de ripas pintadas com centenas de fitinhas do Bonfim e uma estrela de palha no topo. A praça também tem:
  - coreto com lambrequim, onde dá para dançar;
  - capela barroca com torre de azulejo, um relógio que marca a hora do jogo e um sino que adianta o tempo;
  - presépio de barro;
  - o banco de Lucas & Mariana.
- **Rua das Lapinhas**: casario colonial colorido, bandeirinhas cruzando a rua, Café Cajueiro, Padaria Estrela e o Ateliê da Dona Rosa, onde dá para trocar o visual. Também dá para bater nas portas.
- **Mercadinho do Caju**: barracas em roda de um cajueiro iluminado. Tem frutas, panetone e rabanada, doces, arte de barro, renda de bilro, cordel e flores.
- **Praia do Noel de Bermuda**: quiosque de sapê, guarda-sóis, píer iluminado, jangada, árvore de areia e a roda de altinha.
- **Bosque dos Vaga-lumes**: mata com ipês, flamboyants, bananeiras e bromélias, mais a lagoa com vitórias-régias e capivaras. Tem também borboletas-azuis e, à noite, vaga-lumes.
- **Mirante das Estrelas**: o topo do morro, com luneta e um banco para ver o céu e fazer um pedido.
- **Área secreta**: não vou contar onde fica 😉 (a pista está escrita numa pedra).

## Minigames

1. **Corrida dos Presentes**: arcos de luz pela praça e pela vila, presentes no caminho e poças que atrasam. É contra o tempo e contra o seu par.
2. **Decoração da Árvore**: pendure enfeites em 40 ganchos da espiral. Novos tipos de enfeite são liberados com as estrelas de palha. A decoração fica salva.
3. **Caça aos Presentes**: o Noel perdeu 8 presentes pela ilha. As pistas ficam no menu de pausa, e o presente brilha quando vocês chegam perto. Ao terminar, vocês ganham gorros de Noel e fogos.
4. **Desafio da Praia: Altinha**: não deixe a bola cair. Corra até o aro na areia e toque no tempo certo (de pé, joelho ou cabeça).

Além disso:
- 12 estrelas de palha estão escondidas pela ilha.
- Há fogos à meia-noite.
- Dá para tirar fotos com moldura de cartão-postal.
- Todo o progresso fica salvo no navegador.

## Pista de dança (aba de músicas)

O botão de nota musical no alto da tela (ou a tecla **M**) abre a playlist. O personagem equipado
dança uma coreografia própria para cada música, sincronizada com o áudio que está tocando:

Church · Angel · Often · Heartburn · Les · Duro Igual Concreto · Woo · Mercy · Side to Side · Heathens

- **As gravações originais não vêm com o jogo** (têm direitos autorais). Toque em *Escolher arquivos*
  e selecione arquivos seus, obtidos legalmente: eles ficam guardados só neste navegador. No
  computador também dá para usar a pasta `musicas/` (veja `musicas/LEIA-ME.txt`).
- **Sem arquivo**, a dança acontece sobre um *ensaio*: um instrumental original gerado pelo próprio
  jogo, no clima da música — não é a gravação. A lista mostra a duração da gravação original como
  referência e a duração do que vai tocar.
- Com arquivo, o jogo analisa o ritmo (batidas, compassos e trechos calmos/refrões). Se a dança
  parecer fora do ritmo, use **Marcar batida**: toque 8 vezes no ritmo, começando no "1".
- Andar, pular, interagir ou fazer um gesto interrompe a dança (o botão *Dançar* retoma). Na água,
  sentado ou no modo foto a dança espera; perto de paredes e árvores os braços se recolhem.

## Jogar juntos (online)

Cada um no seu aparelho, na mesma ilha: no menu inicial, **Criar sala** gera um código e um link;
o par abre o link (ou digita o código) e toca em **Entrar**. Um controla o Lucas, o outro a Mariana.
Dá para se ver andando pela ilha, trocar gestos e abraços, dançar juntos com a mesma música
(aba de músicas → *Dançar com…*), jogar a corrida em equipe, a altinha a dois e decorar a árvore
juntos, e a caça aos presentes vale para os dois.

O online usa o **Supabase Realtime** (plano gratuito), porque o GitHub Pages só serve arquivos.
A configuração leva poucos minutos e está em **[MULTIPLAYER.md](MULTIPLAYER.md)**: basta colar a
URL e a chave pública do projeto em `js/rede/config.js`. Para testar sem o Supabase, rode
`node ferramentas/servidor-local.mjs` e abra `http://localhost:5510/?rede=local` em duas janelas.

## Personalizar

- **Aparência dos personagens:** `js/personagens/config.js` (pele, cabelo, rosto, roupa, acessórios). Também dá para mudar dentro do jogo, no Ateliê da Dona Rosa.
- **Carta escondida na área secreta:** `js/carta.js`. Escreva ali a mensagem de vocês.

## Estrutura

```
index.html            interface (menu, HUD, painéis)
css/estilo.css        identidade visual: papel creme, tinta anil, faixa de azulejo
js/main.js            inicialização e laço principal
js/jogo.js            regras do jogo, interações, painéis, modo foto
js/nucleo/            motor gráfico, câmera, entrada, colisão, áudio procedural, progresso
js/mundo/             mapa e terreno, mar, céu e ciclo do dia, construções, vegetação, fauna
js/personagens/       modelagem, anatomia, animação procedural e controle
js/jogos/             corrida, decoração e altinha
js/musica/            aba de músicas: playlist, reprodução, análise rítmica, ensaios e as 10 coreografias
                      (dupla.js: dança do parceiro e dança a dois sincronizadas)
js/rede/              jogo online: cliente do Supabase Realtime, sala, relógio comum, validação,
                      personagem remoto e integração com o jogo (config.js: URL e chave pública)
ferramentas/          servidor-local.mjs: serve o jogo e imita o Realtime para testes
musicas/              (opcional) arquivos de áudio seus — ignorados pelo git
vendor/               Three.js r187 (licença MIT)
fontes/               Fraunces e Bricolage Grotesque (licença SIL OFL)
```
