# Porto do Farol — protótipo PWA

City-builder em pixel art isométrica: construa, colete, melhore, cuide dos indicadores da cidade e suba no ranking.
Feito em HTML + JavaScript puro (canvas 2D), sem dependências e sem etapa de build.

## Publicar no GitHub Pages

1. Crie um repositório no GitHub (ex.: `porto-do-farol`).
2. Envie **todo o conteúdo desta pasta** para a raiz do repositório (pode arrastar os arquivos em *Add file → Upload files*).
3. Vá em **Settings → Pages**, escolha *Deploy from a branch*, branch `main`, pasta `/ (root)` e salve.
4. Em 1–2 minutos o jogo estará em `https://SEU-USUARIO.github.io/porto-do-farol/`.
5. No celular, abra o link e use **Adicionar à tela inicial** para instalar como app.

Ao publicar uma versão nova, aumente `VERSAO` em `sw.js` (ex.: `porto-v2`) para os jogadores receberem a atualização.

## Modo online (Supabase)

O jogo já vem ligado ao projeto Supabase em `js/online.js`. Para funcionar, faça uma vez no painel do Supabase:

1. **SQL Editor → New query**: cole todo o conteúdo de `supabase/schema.sql` e clique em **Run**. Isso cria as tabelas de cidades, navios e presentes, com as regras de segurança.
2. **Authentication → Sign In / Providers**: ative **Allow anonymous sign-ins** (o jogador entra só com o nome da cidade, sem e-mail).

> Atualizou o jogo? Rode o `supabase/schema.sql` de novo **antes** de publicar a versão nova. Ele é idempotente e mantém as cidades que já existem.

### Conta com apelido + aniversário (sem e-mail)

- Ao fundar a vila, o jogador escolhe um **apelido único** e informa o **dia e mês do aniversário**, que funciona como senha.
- Em outro aparelho (app instalado, Safari, outro celular), ele toca em **Já tenho uma vila** e entra na **mesma vila**, sem criar outra.
- O aniversário fica guardado só como hash: nem o criador do jogo consegue ver a data.
- 5 erros seguidos bloqueiam a vila por 1 h, e cada novo bloqueio dobra o tempo (2 h, 4 h…).
- Na criação aparece um **código de recuperação** (`FAROL-XXXX-XXXX`) para quem esquecer a data (**Esqueci a data**).
- Quem já jogava antes vê a tela **Proteja sua vila** ao abrir o jogo. Se aquele aparelho tinha uma vila duplicada, o jogo mostra as duas lado a lado e apaga a que o jogador não escolher.

Com isso, os jogadores ganham:
- Cidade salva na nuvem a cada 30 s.
- Ranking real (Prosperidade, Riqueza, Segurança, Saúde).
- Aba **Vizinhos** para visitar outras cidades.
- **Navios**: enviar madeira, peixe ou moedas para outra cidade (precisa de um Cais de pesca; chega em 10 min; até 5 por dia).
- **Fundadores**: as 5 primeiras cidades ganham 1.000 gemas automaticamente, com um aviso de prêmio ao entrar.

### Gemas no servidor

O saldo de gemas de cada vila fica no Supabase (tabela `carteiras`), e não no aparelho. O jogador não consegue alterar o próprio saldo: gastar, ganhar por anúncio (até 8 por dia), o prêmio da Prefeitura (uma vez por nível) e os presentes passam por funções do servidor, e tudo fica registrado em `gemas_extrato`. Veja saldos e extratos com as consultas 8 e 9 de `supabase/painel.sql`.

### Painel do criador

Use as consultas de `supabase/painel.sql` no **SQL Editor**:
- Ver todos os jogadores e cidades, resumo de ativos e navios enviados.
- Dar gemas a um jogador: `select public.dar_gemas('Nome da Cidade', 500, 'Obrigado por testar!');`
- Dar gemas a todos: `select public.dar_gemas_todos(100, 'Presente de boas-vindas');`

O presente aparece para o jogador com uma janela de aviso na próxima vez que ele abrir o jogo (ou em até 1 minuto, se estiver jogando). Os jogadores não conseguem chamar essas funções.

Também dá para ver as contas em **Authentication → Users** e as cidades em **Table Editor → cidades**.

## Instalar na tela inicial

Nenhum navegador permite que um site se instale sozinho. O jogo faz o máximo possível:
- **Android (Chrome)**: aparece uma janela com o botão **Instalar agora** (um toque).
- **iPhone (Safari)**: aparece o passo a passo (Compartilhar → Adicionar à Tela de Início).
- O botão também fica em **🏛️ Cidade → Colocar o jogo na tela inicial**.

## Colocar as artes do Gemini

Salve as imagens na pasta `assets/` com estes nomes exatos (PNG). O jogo remove sozinho o fundo magenta e recorta as bordas.
Qualquer imagem que faltar continua aparecendo como forma provisória.

| Tipo | Arquivos |
| --- | --- |
| Terreno | `tile_neve.png`, `tile_agua.png`, `tile_cais.png`, `tile_pedra.png` |
| Prédios | `casebre.png`, `casa.png`, `cais_pesca.png`, `serraria.png`, `feira.png`, `moinho.png`, `estaleiro.png`, `taverna.png`, `clinica.png`, `guarda.png`, `igreja.png`, `pista_gelo.png`, `prefeitura_1.png`, `prefeitura_2.png`, `prefeitura_3.png`, `farol.png`, `obra.png` |
| Decoração | `arvore.png`, `lampiao.png`, `calcada.png`, `barris.png`, `corvo_cerca.png`, `boneco_neve.png`, `arvore_natal.png`, `criancas_neve.png`, `chafariz.png` |
| Moradores (andam pela vila) | `npc_lenhador.png`, `npc_pescadora.png`, `npc_pescador.png`, `npc_medica.png`, `npc_cachorro.png` — sem o bloco de neve embaixo dos pés |
| Ícones | `icone_moeda.png`, `icone_gema.png`, `icone_populacao.png`, `icone_madeira.png`, `icone_peixe.png`, `icone_saude.png`, `icone_seguranca.png`, `icone_felicidade.png`, `icone_relogio.png` |

Dica: imagens do Gemini costumam ter 1–2 MB cada. Para o jogo carregar rápido no celular, reduza para ~512 px de largura antes de subir (ou me envie que eu otimizo).

## O que tem no protótipo

- Mapa isométrico com arrastar, pinça e zoom; neve caindo.
- 21 construções (prédios e decorações) com timers, 2 construtores, melhorias até o nível 3 e Prefeitura até o nível 3.
- Produção acumulada: toque nos balões para coletar moedas, madeira e peixe.
- População, empregos, impostos (0–30%) e 5 indicadores: Economia, Saúde, Segurança, Felicidade e Ambiente.
- Clínicas e torres da guarda cobrem casas num raio de 6 tiles.
- Moinho reduz o consumo de peixe, estaleiro vende barcos, igreja e pista de patinação deixam a vila mais feliz.
- Moradores passeiam pela vila (preferem as calçadas): lenhador (serraria), pescadora (cais), pescador (estaleiro), médica (clínica) e um cachorro.
- Crises (epidemia, roubos, greve) e festival quando a cidade vai bem.
- 3 terrenos para explorar (expansão de território).
- Ranking real online (ou contra cidades fictícias no modo offline).
- Loja com preços "em breve" (compras ainda desligadas), anúncio simulado e contratação de construtores com gemas.
- **Mudar de lugar**: toque numa construção → ↔️ Mudar de lugar → toque no mapa → ✓ (grátis, também para decorações e obras em andamento).
- Funciona offline e salva o progresso no próprio aparelho; calcula a produção enquanto você está fora (até 8 h).

## Limitações conhecidas (é um protótipo)

- A conta é sem e-mail: se o jogador esquecer o aniversário que usou **e** perder o código de recuperação, só o criador consegue ajudar (pelo painel). Como só existem 366 datas possíveis, a proteção depende do bloqueio de tentativas.
- Jogar na mesma vila em dois aparelhos **ao mesmo tempo** não é recomendado: vale o que for salvo por último. Ao voltar para o app, o jogo carrega o progresso mais novo do outro aparelho.
- Timers e economia ainda rodam no aparelho, então um jogador experiente pode trapacear (inclusive nas notas do ranking). Na versão de lançamento isso passa a ser validado no servidor.

## Estrutura

```
index.html            página e interface
style.css             estilos
js/data.js            balanceamento: prédios, custos, tempos, cidades do ranking
js/game.js            simulação, desenho, toques e telas
js/online.js          conta, nuvem, ranking, visitas, navios e presentes (Supabase)
js/vendor/supabase.js biblioteca oficial do Supabase (v2.119.0)
supabase/schema.sql   banco de dados: rode uma vez no SQL Editor
supabase/painel.sql   consultas do criador: jogadores, navios, dar gemas
sw.js                 cache offline
manifest.webmanifest  dados do app instalável
icons/                ícones do app
assets/               artes do Gemini (opcional)
```

Para ajustar o balanceamento (custos, tempos, produção), edite `js/data.js`.
