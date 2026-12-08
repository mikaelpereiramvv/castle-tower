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

-- 7) Contas (apelido + aniversário): quem está protegido, quantos aparelhos e se está bloqueado
select c.nome as cidade, c.apelido, (select count(*) from public.acessos a where a.cidade_id = c.id) as aparelhos,
       k.tentativas, k.bloqueado_ate, k.criado_em as conta_criada_em
  from public.cidades c
  left join public.contas k on k.cidade_id = c.id
 order by k.criado_em desc nulls last;

-- 8) Cidades sem conta e com o mesmo apelido (possíveis duplicadas)
select apelido, count(*) as vilas, string_agg(nome || ' (' || pop || ' moradores)', ', ') as quais
  from public.cidades c
 where not exists (select 1 from public.contas k where k.cidade_id = c.id)
 group by public.chave_apelido(apelido), apelido
having count(*) > 1;

-- 9) Desbloquear uma conta (troque o apelido)
update public.contas set tentativas = 0, bloqueios = 0, bloqueado_ate = null
 where apelido_chave = public.chave_apelido('Apelido do jogador');

-- 10) Apagar uma cidade pelo id (veja o id em Table Editor → cidades). Não tem volta!
-- delete from public.cidades where id = 'cole-o-id-aqui';

-- 8) Saldo de gemas de cada vila (o saldo agora fica no servidor)
select c.nome as cidade, c.apelido, w.gemas, w.atualizado_em
  from public.carteiras w
  join public.cidades c on c.id = w.cidade_id
 order by w.gemas desc;

-- 9) Extrato de gemas de uma vila (troque o nome)
select e.criado_em, e.qtd, e.motivo, e.saldo
  from public.gemas_extrato e
  join public.cidades c on c.id = e.cidade_id
 where lower(c.nome) = lower('Porto Seguro')
 order by e.criado_em desc
 limit 50;

-- 10) Vilas que perderam o nome (ficaram com o padrão) e possíveis duplicadas.
--     Nada é apagado: confira a lista e corrija à mão, se precisar. Exemplo de correção:
--     update public.cidades set nome = 'Porto Seguro', apelido = 'Mika' where id = 'COLE-O-ID-AQUI';
select c.id, c.nome, c.apelido, c.pop, c.nivel, c.criado_em, c.atualizado_em,
       (k.cidade_id is not null) as tem_conta, k.apelido_chave as apelido_da_conta
  from public.cidades c
  left join public.contas k on k.cidade_id = c.id
 where c.nome = 'Porto do Farol' or c.apelido = 'Intendente'
    or lower(c.nome) in (select lower(nome) from public.cidades group by lower(nome) having count(*) > 1)
 order by lower(c.nome), c.criado_em;

-- 11) Cópias de segurança de uma vila (troque o nome); a mais recente primeiro
select h.id, h.salvo_em at time zone 'America/Maceio' as salvo_em, h.pop, h.nivel,
       jsonb_array_length(h.estado -> 'predios') as predios
  from public.cidades_historico h
  join public.cidades c on c.id = h.cidade_id
 where lower(c.nome) = lower('Vila do Tcheetchee')
 order by h.criado_em desc;

-- 12) Restaurar uma vila para uma cópia (use o id da consulta 11)
-- select public.restaurar_vila(123);

-- 13) Dar recursos, Prefeitura, construtores ou terrenos (chegam como presente, mesmo com o jogo aberto)
-- select public.dar_recurso('Nome da Cidade', 'moedas', 40000, 'Ajuda para reconstruir');
-- select public.dar_recurso('Nome da Cidade', 'madeira', 8000);
-- select public.dar_recurso('Nome da Cidade', 'peixe', 3000);
-- select public.dar_recurso('Nome da Cidade', 'prefeitura', 3);   -- sobe até o nível 3
-- select public.dar_recurso('Nome da Cidade', 'construtores', 4); -- até 4 construtores
-- select public.dar_recurso('Nome da Cidade', 'terrenos', 1);     -- abre os 3 terrenos da ilha principal
