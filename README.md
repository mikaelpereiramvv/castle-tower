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

## Colocar as artes do Gemini

Salve as imagens na pasta `assets/` com estes nomes exatos (PNG). O jogo remove sozinho o fundo magenta e recorta as bordas.
Qualquer imagem que faltar continua aparecendo como forma provisória.

| Tipo | Arquivos |
| --- | --- |
| Terreno | `tile_neve.png`, `tile_agua.png`, `tile_cais.png`, `tile_pedra.png` |
| Prédios | `casebre.png`, `casa.png`, `cais_pesca.png`, `serraria.png`, `feira.png`, `taverna.png`, `clinica.png`, `guarda.png`, `prefeitura_1.png`, `prefeitura_2.png`, `prefeitura_3.png`, `farol.png`, `obra.png` |
| Decoração | `arvore.png`, `lampiao.png` |
| Ícones | `icone_moeda.png`, `icone_gema.png`, `icone_populacao.png`, `icone_madeira.png`, `icone_peixe.png`, `icone_saude.png`, `icone_seguranca.png`, `icone_felicidade.png`, `icone_relogio.png` |

Dica: imagens do Gemini costumam ter 1–2 MB cada. Para o jogo carregar rápido no celular, reduza para ~512 px de largura antes de subir (ou me envie que eu otimizo).

## O que tem no protótipo

- Mapa isométrico com arrastar, pinça e zoom; neve caindo.
- 10 tipos de construção com timers, 2 construtores, melhorias até o nível 3 e Prefeitura até o nível 3.
- Produção acumulada: toque nos balões para coletar moedas, madeira e peixe.
- População, empregos, impostos (0–30%) e 5 indicadores: Economia, Saúde, Segurança, Felicidade e Ambiente.
- Clínicas e postos da guarda cobrem casas num raio de 6 tiles.
- Crises (epidemia, roubos, greve) e festival quando a cidade vai bem.
- 3 terrenos para explorar (expansão de território).
- Ranking contra cidades fictícias (Prosperidade, Riqueza, Segurança, Saúde).
- Loja de demonstração (sem compras reais), anúncio simulado e contratação de construtores com gemas.
- Funciona offline e salva o progresso no próprio aparelho; calcula a produção enquanto você está fora (até 8 h).
- **Modo teste**: em *Cidade → Velocidade*, acelere o tempo em 10× ou 60×.

## Limitações conhecidas (é um protótipo)

- O progresso fica salvo só no navegador do aparelho; limpar os dados do site apaga a cidade.
- Timers e economia rodam no aparelho, então dá para trapacear mudando o relógio. Na versão online isso vai para o servidor (Nakama).
- O ranking usa cidades fictícias.

## Estrutura

```
index.html            página e interface
style.css             estilos
js/data.js            balanceamento: prédios, custos, tempos, cidades do ranking
js/game.js            simulação, desenho, toques e telas
sw.js                 cache offline
manifest.webmanifest  dados do app instalável
icons/                ícones do app
assets/               artes do Gemini (opcional)
```

Para ajustar o balanceamento (custos, tempos, produção), edite `js/data.js`.
