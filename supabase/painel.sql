-- =====================================================================
-- Consultas para acompanhar o jogo (Supabase → SQL Editor → cole → Run)
-- Dica: salve cada uma como "snippet" para rodar de novo com um clique.
-- =====================================================================

-- 1) Jogadores e cidades, das mais recentes para as mais antigas
select c.nome                as cidade,
       c.apelido,
       c.pop                 as populacao,
       c.nivel               as prefeitura,
       round(c.prosperidade::numeric) as prosperidade,
       u.is_anonymous        as conta_sem_email,
       c.criado_em,
       c.atualizado_em       as ultimo_acesso
  from public.cidades c
  join auth.users u on u.id = c.id
 order by c.criado_em desc;

-- 2) Resumo geral
select count(*)                                                         as jogadores,
       count(*) filter (where atualizado_em > now() - interval '1 day')  as ativos_24h,
       count(*) filter (where atualizado_em > now() - interval '7 days') as ativos_7d,
       round(avg(pop))                                                  as populacao_media,
       max(nivel)                                                       as maior_prefeitura
  from public.cidades;

-- 3) Navios enviados (comércio entre jogadores)
select o.nome as de, d.nome as para, e.recurso, e.qtd, e.criado_em, e.recebido
  from public.envios e
  join public.cidades o on o.id = e.de
  join public.cidades d on d.id = e.para
 order by e.criado_em desc
 limit 100;

-- 4) Dar gemas para uma cidade (troque o nome e a quantidade)
select public.dar_gemas('Nome da Cidade', 500, 'Obrigado por testar o jogo!');

-- 5) Dar gemas para todas as cidades
select public.dar_gemas_todos(100, 'Presente de boas-vindas da versão de teste');

-- 6) Presentes enviados e se já foram recebidos
select c.nome as cidade, p.gemas, p.motivo, p.tipo, p.criado_em, p.resgatado_em
  from public.presentes p
  join public.cidades c on c.id = p.para
 order by p.criado_em desc;
