-- =====================================================================
-- Porto do Farol — banco de dados do protótipo online (Supabase)
-- Como usar: Supabase → SQL Editor → New query → cole TUDO → Run.
-- Pode rodar de novo sem problema (o script é idempotente).
-- =====================================================================

-- ---------- Cidades: uma por jogador ----------
create table if not exists public.cidades (
  id            uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nome          text not null check (char_length(nome) between 3 and 24),
  apelido       text not null check (char_length(apelido) between 2 and 20),
  estado        jsonb not null,
  pop           integer not null default 0 check (pop between 0 and 1000000),
  nivel         smallint not null default 1 check (nivel between 1 and 20),
  prosperidade  real not null default 0,
  riqueza       real not null default 0,
  seguranca     real not null default 0,
  saude         real not null default 0,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint estado_tamanho check (pg_column_size(estado) < 300000)
);

create index if not exists cidades_prosperidade on public.cidades (prosperidade desc);
create index if not exists cidades_riqueza      on public.cidades (riqueza desc);
create index if not exists cidades_seguranca    on public.cidades (seguranca desc);
create index if not exists cidades_saude        on public.cidades (saude desc);
create index if not exists cidades_atualizado   on public.cidades (atualizado_em desc);

alter table public.cidades enable row level security;

-- Permissões básicas (projetos novos do Supabase podem não expor tabelas automaticamente).
-- Quem pode ver/alterar cada linha continua definido pelas políticas (RLS) abaixo.
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.cidades to authenticated;

-- Qualquer jogador logado pode ver as cidades (ranking e visitas)
drop policy if exists "jogadores veem cidades" on public.cidades;
create policy "jogadores veem cidades" on public.cidades
  for select to authenticated using (true);

-- Cada jogador só cria e altera a própria cidade
drop policy if exists "jogador cria a propria cidade" on public.cidades;
create policy "jogador cria a propria cidade" on public.cidades
  for insert to authenticated with check (id = (select auth.uid()));

drop policy if exists "jogador altera a propria cidade" on public.cidades;
create policy "jogador altera a propria cidade" on public.cidades
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------- Navios: envio de recursos entre cidades ----------
create table if not exists public.envios (
  id         bigint generated always as identity primary key,
  de         uuid not null references public.cidades (id) on delete cascade,
  para       uuid not null references public.cidades (id) on delete cascade,
  recurso    text not null check (recurso in ('madeira', 'peixe', 'moedas')),
  qtd        integer not null check (qtd between 1 and 200),
  criado_em  timestamptz not null default now(),
  chega_em   timestamptz not null,
  recebido   boolean not null default false,
  constraint nao_envia_para_si check (de <> para)
);

create index if not exists envios_para on public.envios (para, recebido, chega_em);
create index if not exists envios_de   on public.envios (de, criado_em desc);

alter table public.envios enable row level security;
grant select on public.envios to authenticated;

-- Cada jogador vê só os navios que enviou ou que vai receber.
-- Não há política de insert/update: navios só são criados e recebidos pelas funções abaixo.
drop policy if exists "jogador ve seus navios" on public.envios;
create policy "jogador ve seus navios" on public.envios
  for select to authenticated
  using (de = (select auth.uid()) or para = (select auth.uid()));

-- Envia um navio: chega em 10 minutos, limite de 5 por dia por jogador
create or replace function public.enviar_navio(p_para uuid, p_recurso text, p_qtd integer)
returns public.envios
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_envio public.envios;
  v_hoje  integer;
begin
  if auth.uid() is null then
    raise exception 'não autenticado';
  end if;
  select count(*) into v_hoje
    from public.envios
   where de = auth.uid() and criado_em > now() - interval '1 day';
  if v_hoje >= 5 then
    raise exception 'limite de 5 navios por dia';
  end if;
  insert into public.envios (de, para, recurso, qtd, chega_em)
  values (auth.uid(), p_para, p_recurso, p_qtd, now() + interval '10 minutes')
  returning * into v_envio;
  return v_envio;
end;
$$;

-- Recebe os navios que já chegaram (cada navio só pode ser recebido uma vez)
create or replace function public.receber_navios()
returns setof public.envios
language sql
security definer
set search_path = ''
as $$
  update public.envios
     set recebido = true
   where para = auth.uid() and recebido = false and chega_em <= now()
  returning *;
$$;

revoke all on function public.enviar_navio(uuid, text, integer) from public, anon;
revoke all on function public.receber_navios() from public, anon;
grant execute on function public.enviar_navio(uuid, text, integer) to authenticated;
grant execute on function public.receber_navios() to authenticated;

-- ---------- Presentes de gemas (fundadores e envios do criador do jogo) ----------
create table if not exists public.presentes (
  id            bigint generated always as identity primary key,
  para          uuid not null references public.cidades (id) on delete cascade,
  gemas         integer not null check (gemas between 1 and 100000),
  motivo        text not null default 'Presente do criador do jogo',
  tipo          text not null default 'presente' check (tipo in ('fundador', 'presente')),
  criado_em     timestamptz not null default now(),
  resgatado_em  timestamptz
);
create index if not exists presentes_para on public.presentes (para) where resgatado_em is null;

-- Sem políticas: jogadores não leem nem escrevem direto; só resgatam pela função abaixo.
alter table public.presentes enable row level security;

-- As 5 primeiras cidades criadas ganham 1.000 gemas de fundador
create or replace function public.premiar_fundadores()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(424242); -- evita que 2 cadastros simultâneos passem do limite
  if (select count(*) from public.presentes where tipo = 'fundador') < 5 then
    insert into public.presentes (para, gemas, motivo, tipo)
    values (new.id, 1000, 'Você é um dos 5 primeiros fundadores do Porto do Farol!', 'fundador');
  end if;
  return new;
end;
$$;

drop trigger if exists premiar_fundadores on public.cidades;
create trigger premiar_fundadores
  after insert on public.cidades
  for each row execute function public.premiar_fundadores();

-- O jogo chama esta função para receber os presentes pendentes (cada um só uma vez)
create or replace function public.resgatar_presentes()
returns setof public.presentes
language sql
security definer
set search_path = ''
as $$
  update public.presentes
     set resgatado_em = now()
   where para = auth.uid() and resgatado_em is null
  returning *;
$$;

-- Só para o criador do jogo, pelo SQL Editor: dar gemas a uma cidade (pelo nome ou pelo id)
create or replace function public.dar_gemas(p_cidade text, p_gemas integer, p_motivo text default 'Presente do criador do jogo')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n  integer;
  v_id text;
begin
  select count(*), min(id::text) into v_n, v_id
    from public.cidades
   where lower(nome) = lower(trim(p_cidade)) or id::text = trim(p_cidade);
  if v_n = 0 then
    raise exception 'Nenhuma cidade encontrada com o nome "%"', p_cidade;
  elsif v_n > 1 then
    raise exception 'Há % cidades com esse nome. Use o id da cidade no lugar do nome.', v_n;
  end if;
  insert into public.presentes (para, gemas, motivo) values (v_id::uuid, p_gemas, p_motivo);
  return format('%s gemas enviadas para %s. Chegam na próxima vez que o jogador abrir o jogo (ou em até 1 minuto, se estiver jogando).', p_gemas, p_cidade);
end;
$$;

-- Só para o criador do jogo: dar gemas a todas as cidades
create or replace function public.dar_gemas_todos(p_gemas integer, p_motivo text default 'Presente do criador do jogo')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  insert into public.presentes (para, gemas, motivo)
  select id, p_gemas, p_motivo from public.cidades;
  get diagnostics v_n = row_count;
  return format('%s gemas enviadas para %s cidades.', p_gemas, v_n);
end;
$$;

revoke all on function public.premiar_fundadores() from public, anon, authenticated;
revoke all on function public.resgatar_presentes() from public, anon;
grant execute on function public.resgatar_presentes() to authenticated;
-- dar_gemas e dar_gemas_todos ficam bloqueadas para os jogadores
revoke all on function public.dar_gemas(text, integer, text) from public, anon, authenticated;
revoke all on function public.dar_gemas_todos(integer, text) from public, anon, authenticated;
